import {spawn} from "node:child_process";
import {mkdir,rm,mkdtemp} from "node:fs/promises";
import {resolve,join} from "node:path";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
// Run: bun scripts/check-showroom-navigation.mjs (isolated database/profile).
const root=resolve(import.meta.dir,".."), out=process.env.SHOWROOM_NAV_OUT||join(tmpdir(),"gta2d-showroom-nav-qa");await mkdir(out,{recursive:true});
const chromeBin=process.env.CHROME_BIN||["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium"].find(existsSync);
if(!chromeBin)throw Error("Set CHROME_BIN to Chrome/Chromium");
const {startDisposablePostgres}=await import(root+"/server/test/helpers/disposable-postgres.js");
const {createGameServer}=await import(root+"/server/index.js");
const pg=await startDisposablePostgres();
let now=Date.parse("2026-12-23T03:00:00Z");
const srv=await createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,serveStatic:true,devMode:true,trafficCount:0,liveViceKeyStory:false,seasonalClock:()=>now});
const email="showroomqa@test.dev",password="Password123!";
const {user,token}=await (await fetch(srv.url+"/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,username:"ShowroomQA"})})).json();
await srv.store.sql`UPDATE players SET onboarded=true WHERE id=${user.id}`;
const {grantHeat}=await import(root+"/server/db/heat.js");
await grantHeat(srv.store.sql,user.id,user.id,6000,"seasonal-browser-fixture");
const callApi=async (path,body)=>{const r=await fetch(srv.url+path,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},...(body?{body:JSON.stringify(body)}:{})});const value=await r.json();if(!r.ok)throw Error(JSON.stringify(value));return value};
const catalog=await callApi("/api/shop/showroom");
const offer=catalog.seasonalCars.find(o=>o.id==="xmas-santas-getaway");
const car=(await callApi("/api/shop/seasonal/buy",{sku:offer.id,quoteVersion:offer.quoteVersion,idempotencyKey:"navigation-first"})).owned;
const state=await callApi("/api/vehicles?regionId=vice-key-1"),garage=state.garages.find(g=>g.id===car.garageId);
await srv.store.savePlayerCheckpoint(user.id,{regionId:"vice-key-1",x:garage.x,z:garage.z,heading:0});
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
 await open("/landing.html?lang=en");
 await wait("!document.querySelector('#seasonalEntry').hidden","homepage seasonal link");
 expect(await evalJS("document.querySelector('#seasonalEntry').href.includes('showroom.html') && document.querySelector('#seasonalEntryPrice').textContent.includes('500 HEAT')"),"home shows active collection price and link");
 expect(await evalJS("document.querySelector('#authCommerceBack').hidden"),"no irrelevant auth link on homepage");
 await shot("homepage");
 await size(390,844,true);await Bun.sleep(350);await shot("homepage-mobile");
 expect(await evalJS("document.documentElement.scrollWidth<=innerWidth"),"mobile homepage no overflow");
 await evalJS("document.querySelector('#seasonalEntry').click()");
 await wait("location.pathname==='/showroom.html'&&document.querySelectorAll('[data-holiday-id]').length===4","home opens showroom");
 await size(1366,900);
 const order="12345678-abcd-4321-abcd-123456789abc";
 await open("/landing.html?return=payment&order="+order+"&back=1&lang=en");
 await wait("document.querySelector('#authModal').classList.contains('open') && document.querySelector('#authHint').textContent.includes('payment receipt')","payment-specific sign-in");
 await evalJS(`localStorage.setItem("vk_token",${JSON.stringify(token)})`);
 await open("/game.html?regionId=vice-key-1&lang=en");
 await wait("!!document.querySelector('#gameCanvas')","game canvas");
 for(let i=0;i<100&&!srv.room.players.has(user.id);i++)await Bun.sleep(100);
 if(!srv.room.players.has(user.id))throw Error("No player joined");
 await Bun.sleep(1500);
 await call("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
 await call("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
 await wait("!document.querySelector('#settingsOverlay').hidden && document.querySelector('[data-collector-id=xmas-santas-getaway]')","Profile shows purchased car");
 expect(await evalJS("document.querySelector('#gameShowroomLink').getBoundingClientRect().width>0 && document.querySelector('[data-collector-id=xmas-santas-getaway]').textContent.includes('Public Garage')"),"game menu link and actual named garage");
 await shot("game-profile");
 const r=await evalJS("(()=>{const r=document.querySelector('#gameShowroomLink').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
 await call("Input.dispatchMouseEvent",{type:"mousePressed",...r,button:"left",clickCount:1});
 await call("Input.dispatchMouseEvent",{type:"mouseReleased",...r,button:"left",clickCount:1});
 let showroomTab;
 for(let i=0;i<40&&!showroomTab;i++){showroomTab=(await call("Target.getTargets")).targetInfos.find(t=>t.type==="page"&&t.url.includes("/showroom.html")&&t.url.includes("from=game"));if(!showroomTab)await Bun.sleep(150)}

 expect(!!showroomTab,"game link opens showroom in separate tab");
 expect(await evalJS("location.pathname==='/game.html'"),"existing game preserved");
 // Perform the real second purchase from the new tab's account, then write the
 // same explicit localStorage receipt + delivery handoff as the showroom.
 const second=catalog.cars.find(o=>o.id==="redWedgeSuper");
 const bought=(await callApi("/api/shop/seasonal/buy",{sku:second.id,quoteVersion:second.quoteVersion,idempotencyKey:"navigation-second"})).owned;
 expect(!!bought.garageId,"second purchase while game active");
 const port=(await Bun.file(profile+"/DevToolsActivePort").text()).split("\n")[0];
 const otherTarget=(await(await fetch("http://127.0.0.1:"+port+"/json")).json()).find(t=>t.id===showroomTab.targetId);
 const secondWs=new WebSocket(otherTarget.webSocketDebuggerUrl);
 await new Promise((ok,no)=>{secondWs.onopen=ok;secondWs.onerror=no});
 const handoff=`for(const key of ["tv-seasonal-receipt:","tv-seasonal-delivery:"])localStorage.setItem(key+${JSON.stringify(user.id)},JSON.stringify({sku:${JSON.stringify(bought.id)},at:Date.now()}));true`;
 await new Promise((resolve,reject)=>{secondWs.onmessage=({data})=>{const reply=JSON.parse(data);if(reply.id===1){reply.error?reject(Error(reply.error.message)):resolve()}};secondWs.send(JSON.stringify({id:1,method:"Runtime.evaluate",params:{expression:handoff,returnByValue:true}}))});
 secondWs.close();
 await call("Target.activateTarget",{targetId:target.id});
 await call("Page.bringToFront");
 await wait(`!localStorage.getItem("tv-seasonal-delivery:"+${JSON.stringify(user.id)}) && !localStorage.getItem("tv-seasonal-receipt:"+${JSON.stringify(user.id)})`,"server-confirmed receipt and waypoint");
 expect(await evalJS("!!document.querySelector('[data-collector-id=redWedgeSuper]') && document.querySelector('#collectorGarageStatus').textContent.includes('Retrieve & drive')"),"purchased car and instructions arrive in game");
 await shot("game-purchase-handoff");
 await evalJS("document.querySelector('[data-collector-id=redWedgeSuper] button').click()");
 expect(await evalJS("document.querySelector('#settingsOverlay').hidden"),"explicit route closes settings for navigation");
 // Real paint card action routes the existing game to the authored paint shop.
 const paintWs=new WebSocket(otherTarget.webSocketDebuggerUrl);await new Promise((ok,no)=>{paintWs.onopen=ok;paintWs.onerror=no});
 let paintSeq=0;const paintPending=new Map();paintWs.onmessage=({data})=>{const m=JSON.parse(data);paintPending.get(m.id)?.(m);paintPending.delete(m.id)};
 const paintEval=expression=>new Promise((ok,no)=>{const id=++paintSeq;paintPending.set(id,m=>m.error||m.result?.exceptionDetails?no(Error(JSON.stringify(m))):ok(m.result.result.value));paintWs.send(JSON.stringify({id,method:"Runtime.evaluate",params:{expression,returnByValue:true,awaitPromise:true}}))});
 await call("Target.activateTarget",{targetId:showroomTab.targetId});
 for(let i=0;i<90;i++){if(await paintEval("!!document.querySelector('[data-paint-id=pink]')&&!document.querySelector('#walletTop').hidden"))break;await Bun.sleep(100)}
 await paintEval("document.querySelector('[data-paint-id=pink] button.store-get').click();document.querySelector('#previewBody button.store-get').click()");
 expect(await paintEval("document.querySelector('#previewBody').textContent.includes('Pay ’n Spray waypoint')"),"paint action explains route, not a web charge");
 paintWs.close();
 await call("Target.activateTarget",{targetId:target.id});await call("Page.bringToFront");
 await wait(`!localStorage.getItem("tv-showroom-respray:"+${JSON.stringify(user.id)})`,"paint navigation hint consumed by existing game");
 expect(await evalJS("location.pathname==='/game.html'"),"existing gameplay preserved by paint action");
 await call("Target.closeTarget",{targetId:showroomTab.targetId});
 // Start a true touch viewport so the mobile game mounts its landscape frame.
 await call("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
 await size(844,390,true);
 await open("/game.html?regionId=vice-key-1&lang=en");
 await wait("(()=>{const d=document.getElementById('landscapeGame')?.contentDocument??document;return !!d.querySelector('#gameCanvas') && d.querySelector('#loadingScreen')?.hidden && !d.querySelector('#mobileControls')?.hidden && !!d.querySelector('#mobileMenu')})()","touch game");
 await Bun.sleep(1400);
 await evalJS("(()=>{const d=document.getElementById('landscapeGame')?.contentDocument??document;d.querySelector('#mobileMenu').click()})()");
 await wait("(()=>{const d=document.getElementById('landscapeGame')?.contentDocument??document;return !d.querySelector('#settingsOverlay').hidden && !!d.querySelector('[data-collector-id=xmas-santas-getaway]')})()","mobile owned cars");
 expect(await evalJS("(()=>{const d=document.getElementById('landscapeGame')?.contentDocument??document,p=d.querySelector('#collectorGaragePanel'),b=d.querySelector('[data-collector-id] button');return p.scrollWidth<=p.clientWidth+1 && b.getBoundingClientRect().height>=44 && d.querySelector('#gameShowroomLink').getBoundingClientRect().height>=44})()"),"mobile game access, touch targets and no overflow");
 await shot("game-mobile-profile");
 now=Date.parse("2027-01-01T00:00:00Z");
 await open("/landing.html?lang=en");
 await Bun.sleep(500);
 expect(await evalJS("document.querySelector('#seasonalEntry').hidden && !!document.querySelector('a[data-i18n=navShowroom]')"),"expired promotion removed; normal showroom remains reachable");
 expect(!faults.length,"no browser exceptions: "+faults.join(";"));
}finally{ws?.close();chrome.kill();await Bun.sleep(150);await rm(profile,{recursive:true,force:true});await srv.stop();await pg.stop()}
