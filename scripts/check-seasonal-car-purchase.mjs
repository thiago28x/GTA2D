// Run: bun scripts/check-seasonal-car-purchase.mjs
// Production-mode browser against disposable Postgres; uses only local accounts
// and test HEAT. No Stripe API is called.
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
const root=resolve(import.meta.dir,".."),out=process.env.HOLIDAY_REVIEW_OUT || join(tmpdir(),"gta2d-seasonal-purchase-qa");
const chromeBin=process.env.CHROME_BIN || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium",process.env.PROGRAMFILES && join(process.env.PROGRAMFILES,"Google/Chrome/Application/chrome.exe")].filter(Boolean).find(existsSync);
if(!chromeBin)throw Error("Set CHROME_BIN to a Chrome/Chromium executable.");
await mkdir(out,{recursive:true});
const {HOLIDAY_2026_SHOWROOM}=await import(root+"/shared/holiday-2026-catalog.js");
const {createGameServer}=await import(root+"/server/index.js");
const {startDisposablePostgres}=await import(root+"/server/test/helpers/disposable-postgres.js");
for(const key of ["STRIPE_SECRET_KEY","STRIPE_WEBHOOK_SECRET","HEAT_PUBLIC_ORIGIN","SEASONAL_CARS_PAUSED"])delete process.env[key];
const pg=await startDisposablePostgres();
const server=await createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,devMode:false,serveStatic:true,trafficCount:0,liveViceKeyStory:false,adminEmails:["seasonadmin@test.dev"],seasonalClock:()=>Date.parse("2026-12-24T12:00:00Z")});
const post=async(path,body,token)=>{const res=await fetch(server.url+path,{method:"POST",body:JSON.stringify(body),headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})}});const data=await res.json();if(!res.ok)throw Error(path+": "+JSON.stringify(data));return data};
const signup=name=>post("/auth/signup",{email:name+"@test.dev",password:"Password123!",username:name});
const admin=await signup("seasonadmin"),player=await signup("seasonplayer");
await post("/api/shop/grant",{playerId:player.user.id,amount:3290,idempotencyKey:"seasonal-browser-grant"},admin.token);
const state=async()=>{const r=await fetch(server.url+"/api/shop/seasonal/owned",{headers:{Authorization:"Bearer "+player.token}});return r.json()};
const profile=await mkdtemp(join(tmpdir(),"tv-xmas-review-"));
const chrome=spawn(chromeBin,["--headless=new","--enable-unsafe-swiftshader","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
let ws;
try{
 let target;for(let i=0;i<140&&!target;i++){try{const port=(await Bun.file(profile+"/DevToolsActivePort").text()).split("\n")[0];target=(await(await fetch("http://127.0.0.1:"+port+"/json")).json()).find(x=>x.type==="page")}catch{}await Bun.sleep(100)}
 if(!target)throw Error("Chrome debugging port unavailable");
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});
 let seq=0;const waits=new Map(),faults=[];
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){waits.get(m.id)?.(m);waits.delete(m.id)}if(m.method==="Runtime.exceptionThrown")faults.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
 if(m.method==="Fetch.requestPaused")void call("Fetch.fulfillRequest",{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:"Content-Type",value:"text/html"}],body:Buffer.from("<title>Mock Stripe</title>").toString("base64")});};
 const call=(method,params={})=>new Promise((ok,no)=>{const id=++seq;const timer=setTimeout(()=>no(Error(method+" timeout")),20000);waits.set(id,x=>{clearTimeout(timer);x.error?no(Error(x.error.message)):ok(x.result)});ws.send(JSON.stringify({id,method,params}))});
 const evalJS=async expression=>{const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 const wait=async(expr,label)=>{for(let i=0;i<120;i++){try{if(await evalJS(expr))return}catch{}await Bun.sleep(150)}throw Error(label+" not ready: "+JSON.stringify(faults)+" status="+await evalJS("location.href+' | '+(document.querySelector('#seasonalDialogBody')?.textContent||document.querySelector('#authMsg')?.textContent||document.body.innerText.slice(0,200))"))};
 const size=(width,height,mobile=false)=>call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
 const shot=async(name)=>{const res=await call("Page.captureScreenshot",{format:"png"});await Bun.write(out+"/"+name+".png",Buffer.from(res.data,"base64"))};
 const expect=(value,label)=>{if(!value)throw Error(label);console.log("PASS",label)};
 await call("Runtime.enable");await call("Page.enable");await size(1366,900);
 await call("Page.navigate",{url:server.url+"/showroom.html?lang=en#christmas"});
 await wait("document.querySelectorAll('.holiday-buy:not(:disabled)').length===4","active offers");
 await wait("[...document.querySelectorAll('.holiday-art img')].every(i=>i.complete&&i.naturalWidth>0)","thumbnail loads");
 expect(await evalJS("[...document.querySelectorAll('.holiday-price')].slice(0,4).map(x=>x.textContent.trim()).join(',')==='◈ 2,800HEAT,◈ 1,200HEAT,◈ 800HEAT,◈ 500HEAT'"),"four price tags");
 expect(await evalJS("document.querySelector('#holidayRow').scrollWidth<=document.querySelector('#holidayRow').clientWidth+1"),"all seven desktop cards fit");
 await shot("desktop-guest");
 await evalJS("document.querySelector('[data-holiday-buy=xmas-santas-getaway]').click()");
 await wait("location.pathname==='/landing.html'&&location.search.includes('xmas-santas-getaway')&&document.querySelector('#authEmail')","specific login return");
 await Bun.sleep(600);
 await evalJS("document.querySelector('#authEmail').value='seasonplayer@test.dev';document.querySelector('#authPassword').value='Password123!';document.querySelector('#authForm').requestSubmit()");
 await wait("location.pathname==='/showroom.html'&&document.querySelector('#seasonalDialog')?.open&&document.querySelector('#seasonalDialogTitle').textContent.includes('Santa')","selected car confirmation after login");
 expect((await state()).owned.length===0,"no automatic purchase after authentication");
 await shot("purchase-confirmation");
 await evalJS("document.querySelector('#seasonalDialogBody .primary').click()");
 await wait("document.querySelector('#seasonalDialogBody').textContent.includes('Purchased successfully')","real committed purchase receipt");
 let owned=await state();expect(owned.owned.length===1&&owned.owned[0].garageId&&owned.balance===2800,"one debit and actual garage delivery");
 await shot("purchased");
 await evalJS("document.querySelector('#seasonalClose').click()");
 await wait("document.querySelector('[data-holiday-buy=xmas-santas-getaway]').disabled","owned card");
 // Exercise full capacity without spending real money or deleting real cars.
 for(const garage of owned.garages){for(let i=0;i<garage.free;i++)await server.store.sql`INSERT INTO owned_vehicles(owner_player_id,vehicle_model,status,garage_id) VALUES (${player.user.id},'redHatchback','stored',${garage.id})`;}
 await call("Page.navigate",{url:server.url+"/showroom.html?lang=en#christmas"});
 await wait("document.querySelector('[data-holiday-buy=xmas-santas-getaway]')?.disabled&&document.querySelector('#seasonalBalance')?.textContent.includes('2,800')","ownership after reload");
 await evalJS("document.querySelector('[data-holiday-buy=xmas-countash-noel]').click()");
 await wait("document.querySelector('#seasonalDialogBody').textContent.includes('garages are full')","clear full garage reservation");
 await evalJS("document.querySelector('#seasonalDialogBody .primary').click()");
 await wait("document.querySelector('#seasonalDialogBody').textContent.includes('Purchased successfully')","reserved receipt");
 owned=await state();expect(owned.balance===0&&owned.owned.length===2&&owned.owned.some(x=>x.id==='xmas-countash-noel'&&!x.garageId),"pending car permanently owned after full garage purchase");
 await shot("reserved");
 await evalJS("document.querySelector('#seasonalClose').click()");
 await server.store.sql`DELETE FROM owned_vehicles WHERE owner_player_id=${player.user.id} AND vehicle_model='redHatchback' AND id=(SELECT id FROM owned_vehicles WHERE owner_player_id=${player.user.id} AND vehicle_model='redHatchback' LIMIT 1)`;
 expect((await state()).garages.some(g=>g.free>0),"fixture releases one bay");
 await call("Page.navigate",{url:server.url+"/showroom.html?lang=en#christmas"});
 await wait("document.querySelector('[data-holiday-buy=xmas-countash-noel]')?.textContent==='Choose garage'","claim from owned card");
 await evalJS("document.querySelector('[data-holiday-buy=xmas-countash-noel]').click()");
 await wait("document.querySelector('#seasonalDialogBody select')?.options.length>0","choose available garage");
 await shot("claim");
 await evalJS("document.querySelector('#seasonalDialogBody .primary').click()");
 await wait("document.querySelector('#seasonalDialogBody').textContent.includes('Your car is in')","car delivered");
 owned=await state();expect(owned.balance===0&&owned.owned.every(x=>x.garageId),"claim idempotently delivers without additional debit");
 await evalJS("document.querySelector('#seasonalClose').click()");
 await evalJS("document.querySelector('[data-holiday-buy=xmas-skyline-arctic]').click()");
 await wait("document.querySelector('#seasonalDialogBody').textContent.includes('more HEAT')","insufficient wallet disclosure");
 expect(await evalJS("document.querySelector('#seasonalDialogBody').textContent.includes('1,200 more HEAT')"),"accurate shortfall");
 await evalJS("document.querySelector('#seasonalClose').click()");
 // Simulate only that checkout is configured for a visual test. Do not request a Stripe URL.
 await call("Page.addScriptToEvaluateOnNewDocument",{source:`{const original=fetch;window.fetch=async function(input,options){const r=await original(input,options);if(String(input).endsWith('/api/shop/wallet')&&r.ok){const j=await r.json();j.checkoutEnabled=true;return new Response(JSON.stringify(j),{status:200,headers:{'Content-Type':'application/json'}})}return r}}`});
 await call("Page.navigate",{url:server.url+"/showroom.html?lang=en&item=xmas-skyline-arctic#christmas"});
 await wait("document.querySelector('#seasonalDialogBody .primary')?.textContent.includes('1,200 HEAT')","smallest suitable pack");
 await shot("topup-offer");
 await evalJS("document.querySelector('#seasonalDialogBody .primary').click()");
 await wait("document.querySelector('#checkoutDialog').open","existing checkout confirmation");
 expect(await evalJS("document.querySelector('#checkoutSummary').textContent.includes('1,200 HEAT')&&document.querySelector('#checkoutReturnNote').textContent.includes('Skyline Arctic')"),"pack and selected car in checkout");
 await shot("topup-checkout");
 await evalJS("document.querySelector('#cancelCheckout').click()");
 await wait("document.querySelector('#seasonalDialog').open","cancel returns to exact car");
 await evalJS("document.querySelector('#seasonalClose').click()");
 expect((await state()).owned.length===2,"checkout and cancellation didn't buy anything");
 // Mock the provider without any external requests, but persist a real pending
 // order and reconcile it using the production HEAT payment service. Chrome
 // intercepts the fake Stripe document before it can reach network.
 const {checkout:makeOrder,processEvent}=await import(root+"/server/services/heat-payments.js");
 const mockSession={id:"cs_test_seasonal_browser",url:"https://checkout.stripe.com/c/pay/cs_test_seasonal_browser",expires_at:Math.floor(Date.now()/1000)+3600,livemode:false};
 const mockOrder=await makeOrder(server.store.sql,{origin:server.url,stripe:{checkout:{sessions:{create:async()=>mockSession}}}},player.user.id,1200,"seasonal-browser-mock-stripe");
 await call("Fetch.enable",{patterns:[{urlPattern:mockSession.url,requestStage:"Request"}]});
 await call("Page.addScriptToEvaluateOnNewDocument",{source:`{const original=fetch;window.fetch=async function(input,options){if(String(input).endsWith('/api/shop/checkout'))return new Response(JSON.stringify(${JSON.stringify(mockOrder)}),{status:200,headers:{'Content-Type':'application/json'}});return original(input,options)}}`});
 await call("Page.navigate",{url:server.url+"/showroom.html?lang=en&item=xmas-skyline-arctic#christmas"});
 await wait("document.querySelector('#seasonalDialogBody .primary')?.textContent.includes('1,200 HEAT')","topup again");
 await evalJS("document.querySelector('#seasonalDialogBody .primary').click()");
 await wait("document.querySelector('#checkoutDialog').open","mock checkout confirmation");
 await evalJS("document.querySelector('#confirmCheckout').click()");
 await wait("document.title==='Mock Stripe'","mock Stripe navigation intercepted");
 await call("Page.navigate",{url:server.url+"/payments.html?order="+mockOrder.orderId});
 await wait("document.querySelector('#backShowroom')?.href.includes('item=xmas-skyline-arctic')","receipt retains selected car");
 await Bun.sleep(350);
 expect(await evalJS("location.pathname==='/payments.html'"),"pending receipt does not redirect before credit");
 expect((await state()).balance===0,"no HEAT from pending order");
 await processEvent(server.store.sql,{}, {id:"evt_test_seasonal_browser",type:"checkout.session.completed",data:{object:{id:mockSession.id,metadata:{heat_order:mockOrder.orderId},payment_status:"paid",amount_total:999,currency:"usd",mode:"payment",payment_intent:"pi_test_seasonal_browser",livemode:false}}});
 await wait("location.pathname==='/showroom.html'&&document.querySelector('#seasonalDialog')?.open&&document.querySelector('#seasonalDialogBody .primary')?.textContent.includes('Buy for 1,200 HEAT')","verified receipt returns to exact purchase confirmation");
 let afterTopup=await state();expect(afterTopup.balance===1200&&afterTopup.owned.length===2,"verified HEAT credited but not spent automatically");
 await shot("topup-return");
 await evalJS("document.querySelector('#seasonalDialogBody .primary').click()");
 await wait("document.querySelector('#seasonalDialogBody').textContent.includes('Purchased successfully')","explicit buy after topup");
 afterTopup=await state();expect(afterTopup.balance===0&&afterTopup.owned.length===3,"explicit purchase spends the verified topup once");
 await evalJS("document.querySelector('#seasonalClose').click()");
 await size(390,844,true);await evalJS("document.querySelector('#christmas').scrollIntoView({block:'start',behavior:'instant'})");await Bun.sleep(350);await shot("mobile");
 expect(await evalJS("document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#holidayRow').scrollWidth>document.querySelector('#holidayRow').clientWidth"),"mobile overflow confined to carousel");
 await evalJS("document.querySelector('#holidayNext').click()");await Bun.sleep(400);expect(await evalJS("document.querySelector('#holidayRow').scrollLeft>0"),"mobile shelf scroll");
 for(const lang of ["pt","es","it"]){await call("Page.navigate",{url:server.url+"/showroom.html?lang="+lang+"#christmas"});await wait("document.querySelector('[data-holiday-buy=xmas-countash-noel]')?.disabled","owned in "+lang);expect(await evalJS("document.documentElement.scrollWidth<=innerWidth"),"no overflow "+lang)}
 expect(faults.length===0,"no browser exceptions: "+JSON.stringify(faults));
}finally{ws?.close();chrome.kill();await Bun.sleep(200);await rm(profile,{recursive:true,force:true});await server.stop();await pg.stop()}
