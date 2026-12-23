import {spawn} from "node:child_process";
import {mkdir,rm,mkdtemp} from "node:fs/promises";
import {resolve,join} from "node:path";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
// Run: bun scripts/check-waifu-smoke.mjs (isolated database/profile; provider mock).
const root=resolve(import.meta.dir,".."), out=process.env.WAIFU_SMOKE_OUT||join(tmpdir(),"gta2d-waifu-smoke");await mkdir(out,{recursive:true});
const chromeBin=process.env.CHROME_BIN||["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium"].find(existsSync);
if(!chromeBin)throw Error("Set CHROME_BIN to Chrome/Chromium");
const {startDisposablePostgres}=await import(root+"/server/test/helpers/disposable-postgres.js");
const {createGameServer}=await import(root+"/server/index.js");
const pg=await startDisposablePostgres();
for(const key of Object.keys(process.env))if(key.startsWith("WAIFU_")||key.startsWith("STRIPE_"))delete process.env[key];
Object.assign(process.env,{WAIFU_ENABLED:"1",WAIFU_OPENROUTER_KEY:"isolated-mock-key",WAIFU_OPENROUTER_MODEL:"mock/test",WAIFU_OPENROUTER_PROVIDERS:"Mock",WAIFU_ZDR_ONLY_CONFIRMED:"1",WAIFU_DAILY_BUDGET_USD:"100"});
const originalFetch=globalThis.fetch;let calls=0,failProvider=false;
globalThis.fetch=async (input,options)=>{
 if(String(input)==="https://openrouter.ai/api/v1/chat/completions"){calls++;await Bun.sleep(700);if(failProvider)return new Response("mock unavailable",{status:503});return Response.json({choices:[{finish_reason:"stop",message:{content:"Hi from the isolated Waifu test!"}}]})}
 if(String(input).includes("stripe.com"))throw Error("External Stripe call disabled in test");return originalFetch(input,options);
};
const srv=await createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,serveStatic:true,devMode:true,trafficCount:0,liveViceKeyStory:false});
const email="waifuqa@test.dev",password="Password123!";
const {user,token}=await (await fetch(srv.url+"/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,username:"WaifuQA"})})).json();
await srv.store.sql`UPDATE players SET onboarded=true WHERE id=${user.id}`;
const {defaultNpcState}=await import(root+"/shared/npc-relationship.js");
const contact={...defaultNpcState("companion:kandy"),npcId:"companion:kandy",affection:20,trust:10,talkCount:1,flags:{companionRide:true,companionMemory:"first_ride"}};
await srv.store.saveNpcState(user.id,contact);
const profile=await mkdtemp(join(tmpdir(),"tv-seasonal-game-chrome-"));
const chrome=spawn(chromeBin,["--headless=new","--enable-unsafe-swiftshader","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
let ws;
try{
 let target;for(let i=0;i<100&&!target;i++){try{const port=(await Bun.file(profile+"/DevToolsActivePort").text()).split("\n")[0];target=(await(await fetch("http://127.0.0.1:"+port+"/json")).json()).find(t=>t.type==="page");}catch{}await Bun.sleep(100)}
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});
 let seq=0;const pending=new Map(), faults=[];
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id)}
 if(m.method==="Runtime.exceptionThrown")faults.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
 };
 const call=(method,params={})=>new Promise((ok,no)=>{const id=++seq;const timer=setTimeout(()=>no(Error(method+" timeout")),15000);pending.set(id,x=>{clearTimeout(timer);x.error?no(Error(x.error.message)):ok(x.result)});ws.send(JSON.stringify({id,method,params}))});
 const evalJS=async expression=>{const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 const wait=async(expr,label)=>{for(let i=0;i<240;i++){try{if(await evalJS(expr))return;}catch{}await Bun.sleep(100)}throw Error(label+" timed out "+JSON.stringify(faults))};
 const expect=(value,label)=>{if(!value)throw Error(label);console.log("PASS",label)};
 const open=path=>call("Page.navigate",{url:srv.url+path});
 const shot=async name=>{const r=await call("Page.captureScreenshot",{format:"png"});await Bun.write(out+"/"+name+".png",Buffer.from(r.data,"base64"));console.log("Screenshot",name)};
 const size=(width,height,mobile=false)=>call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
 await call("Runtime.enable");await call("Page.enable");await size(1366,900);
 await open("/landing.html?lang=en");await wait("!!document.querySelector('#authModal')","landing");
 await evalJS(`localStorage.setItem("vk_token",${JSON.stringify(token)})`);
 await open("/game.html?regionId=vice-key-1&lang=en");
 await wait("!!document.querySelector('#gameCanvas')","game canvas");
 for(let i=0;i<100&&!srv.room.players.has(user.id);i++)await Bun.sleep(100);
 if(!srv.room.players.has(user.id))throw Error("No player joined");await Bun.sleep(800);
 await evalJS("document.getElementById('contactsButton').click()");
 await wait("document.querySelector('.waifu-contact-text')","earned rider Text action");
 expect(await evalJS("document.querySelectorAll('.waifu-contact-text').length===1 && document.querySelector('.waifu-contact-text').closest('.contact-card').textContent.includes('Kandy') && document.querySelector('.waifu-contact-text').closest('.contact-card').textContent.includes('Trust 10/100')"),"first earned ride Text with unchanged relationship details");await shot("contacts");
 await evalJS("document.querySelector('.waifu-contact-text').click()");
 await wait("document.querySelector('.waifu-app')?.textContent.includes('Allow AI chat')","private phone opens consent");
 expect(await evalJS("document.querySelector('#settingsOverlay').hidden && !document.querySelector('#vice-key-phone').hidden && document.querySelector('.waifu-app').textContent.includes('OpenRouter')"),"phone closes profile and discloses provider");await shot("consent");
 await evalJS("Array.from(document.querySelectorAll('.waifu-app button')).find(b=>b.textContent==='Allow AI chat').click()");
 await wait("!!document.querySelector('.waifu-draft')","consent enables compose");
 const send=async text=>evalJS(`(()=>{const a=document.querySelector('.waifu-draft');a.value=${JSON.stringify('PLACEHOLDER')};a.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.waifu-compose button').click()})()`.replace('PLACEHOLDER',text));
 await send("Hello Kandy");await wait("document.querySelector('.waifu-app').textContent.includes('Waiting for a reply')","pending indicator");await shot("pending");
 await wait("document.querySelector('.waifu-messages').textContent.includes('Hi from the isolated Waifu test!')&&document.querySelector('.waifu-app').textContent.includes('9/10')","real persisted reply and shared allowance");expect(calls===1,"one mock provider call");await shot("reply");
 failProvider=true;await send("Try this again");await wait("document.querySelector('.waifu-app').textContent.includes('temporarily unavailable') && !document.querySelector('.waifu-compose button').disabled","failure retains draft and allows retry");
 expect(await evalJS("document.querySelector('.waifu-draft').value==='Try this again' && document.querySelector('.waifu-app').textContent.includes('9/10')"),"failed reply retains text and doesn't use demo");await shot("failure");
 failProvider=false;await evalJS("document.querySelector('.waifu-compose button').click()");await wait("document.querySelector('.waifu-app').textContent.includes('8/10')","retry successfully persists reply");
 // Drive the real account to trial exhaustion, then re-open phone and paywall.
 await srv.store.sql`UPDATE waifu_accounts SET trial_used=10 WHERE player_id=${user.id}`;
 await evalJS("document.querySelector('#vice-key-phone .dockside-icon-button').click()");
 await evalJS("document.getElementById('contactsButton').click()");
 await wait("!!document.querySelector('.waifu-contact-text')","contact still exists");
 await evalJS("document.querySelector('.waifu-contact-text').click()");
 await wait("document.querySelector('.waifu-app').textContent.includes('0/10') && !document.querySelector('.waifu-draft')","demo exhaustion blocks send");await shot("paywall");
 // Subscription provider is intentionally not configured on the test server;
 // mock status readiness + POST only to validate frontend API method without
 // making an external payment request.
 await evalJS(`{const orig=fetch;window.fetch=async function(input,options){if(String(input).includes('/api/waifus/checkout')){window.testBillingMethod=options?.method;return new Response(JSON.stringify({error:'WAIFU_BILLING_UNAVAILABLE'}),{status:503})}const r=await orig(input,options);if(String(input).includes('/api/waifus/status')&&r.ok){const j=await r.json();j.billingReady=true;return Response.json(j)}return r}}`);
 await evalJS("document.querySelector('#vice-key-phone .dockside-icon-button').click()");await evalJS("document.getElementById('contactsButton').click()");await wait("!!document.querySelector('.waifu-contact-text')","reopen contact");await evalJS("document.querySelector('.waifu-contact-text').click()");
 await wait("Array.from(document.querySelectorAll('.waifu-app button')).some(b=>b.textContent==='Subscribe')","configured paywall shows subscribe");
 await evalJS("Array.from(document.querySelectorAll('.waifu-app button')).find(b=>b.textContent==='Subscribe').click()");
 await wait("window.testBillingMethod==='POST' && document.querySelector('.waifu-app').textContent.includes('Subscription checkout is unavailable')","billing POST and explicit failure");await shot("billing");
 await evalJS("Array.from(document.querySelectorAll('.waifu-app button')).find(b=>b.textContent==='Back to Waifus').click()");
 await wait("document.querySelector('.waifu-app .dockside-list')?.textContent.includes('Kandy')","inbox contains earned contact");await shot("inbox");
 await evalJS("Array.from(document.querySelectorAll('#vice-key-phone .dockside-tabs button')).find(b=>b.textContent==='Missions').click()");
 await wait("!document.querySelector('.waifu-app') && document.querySelector('#vice-key-phone .dockside-body').textContent.includes('MISSION LOG')","existing missions tab replaces chat");
 await evalJS("Array.from(document.querySelectorAll('#vice-key-phone .dockside-tabs button')).find(b=>b.textContent==='Messages').click()");
 await wait("document.querySelector('#vice-key-phone .dockside-body').textContent.includes('Waifus')","mission inbox and waifu link coexist");await shot("messages");
 expect(!faults.length,"no browser exceptions: "+faults.join(";"));
}finally{ws?.close();chrome.kill();await Bun.sleep(150);await rm(profile,{recursive:true,force:true});await srv.stop();await pg.stop()}
