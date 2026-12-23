import {spawn} from "node:child_process";
import {mkdir,rm,mkdtemp} from "node:fs/promises";
import {resolve,join} from "node:path";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
// Run: bun scripts/check-seasonal-car-gameplay.mjs (isolated database/profile).
const root=resolve(import.meta.dir,".."), out=process.env.SEASONAL_GAME_OUT||join(tmpdir(),"gta2d-seasonal-game-qa");await mkdir(out,{recursive:true});
const chromeBin=process.env.CHROME_BIN||["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium"].find(existsSync);
if(!chromeBin)throw Error("Set CHROME_BIN to Chrome/Chromium");
const {startDisposablePostgres}=await import(root+"/server/test/helpers/disposable-postgres.js");
const {createGameServer}=await import(root+"/server/index.js");
const pg=await startDisposablePostgres();
const srv=await createGameServer({databaseUrl:pg.databaseUrl,host:"127.0.0.1",port:0,serveStatic:true,devMode:true,trafficCount:0,liveViceKeyStory:false,seasonalClock:()=>Date.parse("2026-12-23T03:00:00Z")});
const email="showroomqa@test.dev",password="Password123!";
const {user,token}=await (await fetch(srv.url+"/auth/signup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,username:"ShowroomQA"})})).json();
await srv.store.sql`UPDATE players SET onboarded=true WHERE id=${user.id}`;
const {grantHeat}=await import(root+"/server/db/heat.js");
await grantHeat(srv.store.sql,user.id,user.id,6000,"seasonal-browser-fixture");
const callApi=async (path,body)=>{const r=await fetch(srv.url+path,{method:body?"POST":"GET",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},...(body?{body:JSON.stringify(body)}:{})});const value=await r.json();if(!r.ok)throw Error(JSON.stringify(value));return value};
const catalog=await callApi("/api/shop/showroom");
const cars=[];
for(const entry of catalog.seasonalCars){
 const r=await callApi("/api/shop/seasonal/buy",{sku:entry.id,quoteVersion:entry.quoteVersion,idempotencyKey:"browser-"+entry.id});
 cars.push(r.owned);
}
const state=await callApi("/api/vehicles?regionId=vice-key-1"),garage=state.garages.find(g=>g.id===cars[0].garageId);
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
 const wait=async(expr,label)=>{for(let i=0;i<150;i++){try{if(await evalJS(expr))return;}catch{}await Bun.sleep(100)}throw Error(label+" timed out "+JSON.stringify(faults))};
 const expect=(value,label)=>{if(!value)throw Error(label);console.log("PASS",label)};
 const open=path=>call("Page.navigate",{url:srv.url+path});
 const shot=async name=>{const r=await call("Page.captureScreenshot",{format:"png"});await Bun.write(out+"/"+name+".png",Buffer.from(r.data,"base64"));console.log("Screenshot",name)};
 const size=(width,height,mobile=false)=>call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
 await call("Runtime.enable");await call("Page.enable");await size(1366,900);
 await call("Page.addScriptToEvaluateOnNewDocument",{source:`localStorage.setItem("vk_token",${JSON.stringify(token)})`});
 await open("/game.html?regionId=vice-key-1&lang=en");
 await wait("!!document.querySelector('#gameCanvas')","game canvas");
 for(let i=0;i<100&&!srv.room.players.has(user.id);i++)await Bun.sleep(100);
 if(!srv.room.players.has(user.id))throw Error("No player joined");
 await Bun.sleep(1700);
 for(const identity of cars){
   const player=srv.room.players.get(user.id);
   player.x=garage.x;player.z=garage.z;
   const path="/api/garages/"+encodeURIComponent(garage.id);
   const result=await callApi(path+"/retrieve",{vehicleId:identity.vehicleId,recall:true});
   expect(result.vehicle.modelId===identity.id,"server retrieves "+identity.id);
   await Bun.sleep(1000);
   await call("Input.dispatchKeyEvent",{type:"keyDown",key:"w",code:"KeyW",windowsVirtualKeyCode:87});await Bun.sleep(600);
   const speed=srv.room.getOwnedVehicleEntity(identity.vehicleId)?.speed;
   await call("Input.dispatchKeyEvent",{type:"keyUp",key:"w",code:"KeyW",windowsVirtualKeyCode:87});
   expect(speed>0.1,"driving "+identity.id+" speed "+speed);
   await shot(identity.id+"-road");
   const live=srv.room.getOwnedVehicleEntity(identity.vehicleId);srv.room.handleVehicleExit(user.id);live.x=garage.x;live.z=garage.z;player.x=garage.x;player.z=garage.z;
   await callApi(path+"/store",{vehicleId:identity.vehicleId});await Bun.sleep(250);
 }
 expect(!faults.length,"no runtime browser exceptions: "+faults.join(";"));
}finally{ws?.close();chrome.kill();await Bun.sleep(150);await rm(profile,{recursive:true,force:true});await srv.stop();await pg.stop()}
