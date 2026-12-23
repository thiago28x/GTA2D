// Run: bun scripts/render-showroom-photos.mjs
// Local offline Vice Key fixture only; no production code hooks, network checkout or account access.
// Outputs 960x540 WebP photos of actual game close-up models in authored locations.
import {mkdtemp,rm,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
import {seasonalCarOffer} from "../shared/seasonal-car-offers.js";
import {heatCatalog} from "../server/services/heat-catalog.js";
import {getResprayPaintById,canBuyResprayPaint} from "../shared/respray-paints.js";
import {CARS,allowed} from "../auto-shop/catalog.js";
import {supportsLiveAfterhoursDecal} from "../shared/afterhours-decals.js";
const root=resolve(import.meta.dir,".."),custom=process.argv[2]==="--customs",out=process.env.PHOTO_OUT||join(root,"assets","showroom",custom?"customs":"photos");
await mkdir(out,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),"tv-photo-"));
const types={js:"text/javascript",mjs:"text/javascript",html:"text/html",json:"application/json",css:"text/css",png:"image/png",webp:"image/webp",jpg:"image/jpeg",svg:"image/svg+xml",mp3:"audio/mpeg",ogg:"audio/ogg",woff2:"font/woff2"};
const inject="\n("+function(){
 let photo=null,model=null,keyLight=null,fillLight=null;
 const old=renderer.updateCamera.bind(renderer);
 renderer.updateCamera=(x,z,dt,...args)=>{
  if(!photo)return old(x,z,dt,...args);
  renderer.target.set(photo.x,1,photo.z);
  old(photo.x,photo.z,0,...args);
  renderer.target.set(photo.x,1,photo.z);
  renderer.desiredTarget.copy(renderer.target);
  renderer.camera.position.set(photo.x+photo.offset[0],photo.offset[1],photo.z+photo.offset[2]);
  renderer.camera.fov=photo.fov||49;renderer.camera.updateProjectionMatrix();
  renderer.camera.lookAt(photo.x+(photo.lookX||0),photo.lookY??1.25,photo.z+(photo.lookZ||0));
 };
 window.photoReady=gameReady.then(async()=>{
  const {buildCar}=await import("../cars3d/builders.js");
  const {buildStockShowCar}=await import("../cars3d/show-models/coachwork.js");
  const {buildRoadCustoms}=await import("../auto-shop/garage.js");
  const {CARS,stock}=await import("../auto-shop/catalog.js");
  // Wait for all real authored image vinyls before taking any photos.
  await Promise.all(["itasha-ember-vinyl","tora-tiger-vinyl","plasma-surge-vinyl","sakura-wink-vinyl","teal-diva-vinyl","ghost-maid-vinyl","straw-captain-hood"].map(async id=>{const i=new Image();i.src="/auto-shop/"+id+".webp";await i.decode();}));
  const THREE=await import("three");
  const {ContactShadows}=await import("./contact-shadows.js");
  const shadows=new ContactShadows(renderer.scene);
  const change=(id,value,event="change")=>{const n=document.getElementById(id);if(!n)return;if(typeof value==="boolean")n.checked=value;else n.value=value;n.dispatchEvent(new Event(event,{bubbles:true}));};
  change("autoDrawDistance",false);change("autoGraphicsQuality",false);change("graphicsQuality","balanced");change("shadowMode","sun");change("drawDistance","4","input");
  renderer.setPixelScale(2);
  keyLight=new THREE.PointLight(0xffe7d9,0,15,2);fillLight=new THREE.PointLight(0x95beff,0,14,2);
  renderer.scene.add(keyLight,fillLight);
  const canvas=document.querySelector("#gameCanvas");
  canvas.parentElement.querySelectorAll(":scope > :not(#gameCanvas)").forEach(e=>{if(!["SCRIPT","STYLE"].includes(e.tagName))e.style.setProperty("visibility","hidden","important")});
  canvas.style.setProperty("visibility","visible","important");
  window.takePhoto=async shot=>{
   if(model){model.group.removeFromParent();model.dispose?.();}
   photo=shot;dayNight.setManualOverride(shot.hour/24);
   // Stock close-ups are the same built-in near-camera models the game uses.
   if(shot.cosmetic){const [slot,item]=shot.cosmetic.split(":");const car=CARS.find(c=>c.id===shot.id);const setup=stock(car);setup.options[slot]=item;setup.options.paint="custom";setup.baseColor=shot.color;model=buildRoadCustoms(shot.id,setup,shot.color);}
   else model=buildStockShowCar(shot.id,{color:shot.color,coating:shot.finish??"stock",lights:shot.hour<6||shot.hour>19});
   if(!model)model=buildCar(shot.id,{color:shot.color,forwardAxis:"x"});
   model.group.rotation.y=shot.yaw;
   renderer.scene.add(model.group);
   model.group.updateMatrixWorld(true);
   const box=new THREE.Box3().setFromObject(model.group);
   model.group.position.set(shot.x,.075-box.min.y,shot.z);
   // A local photographic fill, not a change to the world lighting.
   keyLight.position.set(shot.x+shot.offset[0]*.45,3.25,shot.z+shot.offset[2]*.45);
   fillLight.position.set(shot.x-shot.offset[0]*.42,2.9,shot.z-shot.offset[2]*.42);
   keyLight.intensity=shot.fill??(shot.hour<6||shot.hour>19?34:14);
   fillLight.intensity=shot.fill??(shot.hour<6||shot.hour>19?16:6);
   window.__TV_DEBUG__.teleport(shot.x+25,shot.z+25);
   await new Promise(r=>setTimeout(r,650));
   // Keep the car itself cleanly framed without editing any authored objects.
   for(const v of worldVehicles.list)if(v.group&&Math.hypot(v.group.position.x-shot.x,v.group.position.z-shot.z)<10)v.group.visible=false;
   for(const n of npcRenderer.entries.values()){const g=n.built?.group??n.group??n.mesh;if(g?.position&&Math.hypot(g.position.x-shot.x,g.position.z-shot.z)<8)g.visible=false;}
   renderer.updateCamera(shot.x,shot.z,0);
   shadows.target=renderer.target;shadows.mesh.count=0;
   shadows.add(model.group,.02,(model.width??1.85)*1.18,(model.length??4.6)*1.13,shot.yaw+Math.PI/2);
   shadows.mesh.visible=true;shadows.mesh.instanceMatrix.needsUpdate=true;
   renderer.render();
   const output=document.createElement("canvas");output.width=960;output.height=540;output.getContext("2d").drawImage(canvas,0,0,960,540);return output.toDataURL("image/webp",.91);
  };
 });
}.toString()+")();";
const server=Bun.serve({hostname:"127.0.0.1",port:0,async fetch(req){
 let p=decodeURIComponent(new URL(req.url).pathname);if(p.startsWith("/customs/"))p=p.replace("/customs/","/auto-shop/");
 const file=resolve(root,"."+p);if(!file.startsWith(root+"/")||p.includes("/.")||p.includes("node_modules"))return new Response("",{status:404});
 const f=Bun.file(file);if(!await f.exists())return new Response("",{status:404});
 const headers={"Content-Type":types[p.split(".").at(-1)]||f.type||"application/octet-stream"};
 if(p==="/game3d/main.js")return new Response((await f.text())+inject,{headers});
 return new Response(f,{headers});
}});
const chrome=Bun.spawn([process.env.CHROME_BIN||"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","--headless=new","--remote-debugging-port=0","--user-data-dir="+profile,"--disable-background-networking","--enable-unsafe-swiftshader","about:blank"],{stderr:"ignore",stdout:"ignore"});
let ws;
try {
 let target;for(let i=0;i<140&&!target;i++){try{const port=(await Bun.file(join(profile,"DevToolsActivePort")).text()).split("\n")[0];target=(await(await fetch("http://127.0.0.1:"+port+"/json")).json()).find(t=>t.type==="page")}catch{}await Bun.sleep(150)}
 if(!target)throw Error("Chrome not ready");ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});
 let seq=0;const pending=new Map(),errors=[];ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id)}if(m.method==="Runtime.exceptionThrown")errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};
 const call=(method,params={})=>new Promise((ok,no)=>{const id=++seq,t=setTimeout(()=>no(Error(method+" timeout")),30000);pending.set(id,m=>{clearTimeout(t);m.error?no(Error(m.error.message)):ok(m.result)});ws.send(JSON.stringify({id,method,params}))});
 const ev=async expression=>{const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 await call("Runtime.enable");await call("Page.enable");await call("Emulation.setDeviceMetricsOverride",{width:1440,height:810,deviceScaleFactor:1,mobile:false});
 await call("Page.navigate",{url:`http://127.0.0.1:${server.port}/game.html?offline=1&debug=1&regionId=vice-key-1`});
 let ready=false;for(let i=0;i<200;i++){await Bun.sleep(250);try{ready=await ev("typeof window.takePhoto==='function'")}catch{}if(ready)break}if(!ready)throw Error(JSON.stringify(errors));
 const shots=JSON.parse(await Bun.file(custom?join(import.meta.dir,"showroom-custom-photo-shots.json"):process.argv[2]||join(import.meta.dir,"showroom-photo-shots.json")).text());
 for(const shot of shots){
  if(!/^[a-zA-Z0-9_-]+$/.test(shot.name))throw Error("Invalid output name");
  if(shot.cosmetic){
   const [slot,item]=shot.cosmetic.split(":");const car=CARS.find(c=>c.id===shot.id);
   if(!car||!heatCatalog.has(shot.cosmetic)||!allowed(car,slot,item)||(slot==="decal"&&!supportsLiveAfterhoursDecal(shot.id))||!/^#[a-f0-9]{6}$/i.test(shot.color))throw Error("Invalid customization "+shot.cosmetic);
  }else if(shot.paint){
   const paint=getResprayPaintById(shot.paint);
   if(!canBuyResprayPaint(paint,false,shot.id)||!seasonalCarOffer(shot.id))throw Error("Invalid paint "+shot.paint);
   shot.color=paint.color;shot.finish=paint.finish;
  }else{const offer=seasonalCarOffer(shot.id);if(!offer)throw Error("Unknown showroom offer "+shot.id);shot.color=offer.paint;}
 }
 for(const shot of shots){const data=await ev("takePhoto("+JSON.stringify(shot)+")");if(!data?.startsWith("data:image/webp;base64,"))throw Error("Photo export failed "+shot.name);await Bun.write(join(out,shot.name+".webp"),Buffer.from(data.split(",")[1],"base64"));console.log(shot.name);}
 if(errors.length)throw Error(JSON.stringify(errors));console.log("DONE",shots.length,"photos");
}finally{ws?.close();chrome.kill();server.stop(true);await Bun.sleep(200);await rm(profile,{recursive:true,force:true})}
