// Run bun scripts/check-holiday-car-runtime.mjs. Isolated production-mode game entry and browser profile. No live economy.
import {spawn} from "node:child_process";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
const root=resolve(import.meta.dir,".."),out=process.env.HOLIDAY_ROAD_REVIEW_OUT || join(tmpdir(),"gta2d-holiday-road-qa");
const chromeBin=process.env.CHROME_BIN || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium",process.env.PROGRAMFILES && join(process.env.PROGRAMFILES,"Google/Chrome/Application/chrome.exe")].filter(Boolean).find(existsSync);
if(!chromeBin)throw Error("Set CHROME_BIN to Chrome/Chromium.");
await mkdir(out,{recursive:true});
const {createGameServer}=await import(root+"/server/index.js");
const server=await createGameServer({databaseUrl:"",host:"127.0.0.1",port:0,devMode:false,serveStatic:true,trafficCount:0,liveViceKeyStory:false});
const profile=await mkdtemp(join(tmpdir(),"tv-xmas-road-qa-"));
const chrome=spawn(chromeBin,["--headless=new","--enable-unsafe-swiftshader","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
let ws;
try{
 let target;for(let i=0;i<140&&!target;i++){try{const port=(await Bun.file(profile+"/DevToolsActivePort").text()).split("\n")[0];target=(await(await fetch("http://127.0.0.1:"+port+"/json")).json()).find(x=>x.type==="page")}catch{}await Bun.sleep(100)}
 if(!target)throw Error("Chrome debugging port unavailable");
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});
 let seq=0;const waits=new Map(),faults=[];
 ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){waits.get(m.id)?.(m);waits.delete(m.id)}if(m.method==="Runtime.exceptionThrown")faults.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)};
 const call=(method,params={})=>new Promise((ok,no)=>{const id=++seq;const timer=setTimeout(()=>no(Error(method+" timeout")),40000);waits.set(id,x=>{clearTimeout(timer);x.error?no(Error(x.error.message)):ok(x.result)});ws.send(JSON.stringify({id,method,params}))});
 const evalJS=async expression=>{const r=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 await call("Runtime.enable");await call("Page.enable");await call("Emulation.setDeviceMetricsOverride",{width:1360,height:950,deviceScaleFactor:1,mobile:false});
 await call("Page.navigate",{url:server.url+"/game.html?offline=1&regionId=vice-key-1"});
 await Bun.sleep(1000);
 const report=await evalJS(`(async()=>{
  const THREE=await import("three");
  const {WorldVehiclesManager}=await import("/game3d/world-vehicles.js");
  const {NightLighting}=await import("/game3d/night-lights.js");
  const {HOLIDAY_CAR_MODELS}=await import("/shared/holiday-car-models.js");
  const {buildHoliday2026Mesh}=await import("/game3d/holiday-2026-meshes.js");
  const {fitCompanionSeat}=await import("/cars3d/passenger-seat.js");
  const {CAR_CATALOG,buildCar}=await import("/cars3d/builders.js");
  document.body.replaceChildren();document.body.style.cssText="margin:0;background:#19272b;color:white;font:16px sans-serif;display:grid;grid-template-columns:repeat(2,1fr);";
  const info=[];
  for(const [i,entry] of Object.values(HOLIDAY_CAR_MODELS).entries()){
    const section=document.createElement("section"), label=document.createElement("h2"), canvas=document.createElement("canvas");section.append(label,canvas);document.body.append(section);canvas.style.cssText="width:670px;height:400px;image-rendering:pixelated";
    const renderer=new THREE.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true});renderer.setSize(335,200,false);renderer.setClearColor("#44605f");
    const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight("#eef9f0","#ac8c7c",2.25));for(const [c,x,y,z,p] of [["#fff1db",5,7,4,2.8],["#dfedff",-2,4,-1,1.4]]){const l=new THREE.DirectionalLight(c,p);l.position.set(x,y,z);scene.add(l);}
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(25,25),new THREE.MeshLambertMaterial({color:"#53706d"}));floor.rotation.x=-Math.PI/2;floor.position.y=.02;scene.add(floor);
    const world=new WorldVehiclesManager(scene);
    const id=i+1;world.applyMetaList([{n:id,model:entry.id,color:entry.color,ownedVehicleId:"test-"+id,upgrades:{}}]);
    world.updateInterest([{n:id,x:0,z:0,h:.2,s:0}],[]);
    const v=world.get(id), m=v.group.userData.carMeta;
    if(!v || v.carId!==entry.id || v.spec.id!==entry.id || m.id!==entry.id || !CAR_CATALOG.some(c=>c.id===entry.id) || v.wheels.length!==4 || !v.modelLights)throw Error("Runtime contract "+entry.id);
    const roles=v.wheels.map(w=>[w.isFront,w.radius]);if(roles.filter(w=>w[0]).length!==2)throw Error("Axles "+entry.id);
    const spin=v.wheels[0].mesh.rotation.z;v.suspension.steerVisual=.6;v.suspension.animateWheels(v.wheels,6,.04);
    if(v.wheels[0].mesh.rotation.z===spin||!v.wheels.some(w=>w.isFront&&w.pivot.rotation.y!==0))throw Error("Animated wheels "+entry.id);
    v.modelLights(true,true);
    const seat=fitCompanionSeat(entry.id,null,m);if(!seat||Math.abs(seat.x)>m.length/2||Math.abs(seat.z)>m.width/2||seat.y>m.height)throw Error("Seat "+entry.id);
    const box=new THREE.Box3().setFromObject(v.group,true), b=box.getSize(new THREE.Vector3());
    const exact=buildCar(entry.id,{forwardAxis:"x"});const d=new THREE.Box3().setFromObject(exact.group,true).getSize(new THREE.Vector3());exact.dispose();
    if(d.x>m.length+.02||d.z>m.width+.02||d.y>m.height+.02)throw Error("Metadata footprint discrepancy "+entry.id+" "+d.toArray()+" vs "+[m.length,m.height,m.width]);
    const count=group=>{let n=0,c=0;group.traverse(o=>{if(o.isMesh){n+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;c++;}});return {n,c};};
    const road=count(v.group), show=await buildHoliday2026Mesh(entry.id), hi=count(show.group);show.dispose();
    if(!(road.n<hi.n*.75))throw Error("Insufficient road reduction "+entry.id+" "+road.n+" "+hi.n);
    const lighting={beamTex:new THREE.Texture(),glowTex:new THREE.Texture(),time:.15};
    const rig=NightLighting.prototype._buildCarRig.call(lighting,v);
    for(const child of rig.bodyRig.children)if([rig.lensMat,rig.brakeMat,rig.indicatorMat,rig.reverseMat].includes(child.material))throw Error("Duplicate generic lamp "+entry.id);
    if(rig.headGlows.length!==2)throw Error("Missing road lamp glows "+entry.id);
    NightLighting.prototype._updateCar.call(lighting,rig,v,{dt:.15,headlightFactor:1,engineOn:true,braking:true,reversing:true,indicating:true});
    if(!rig.rig.visible||!rig.bodyRig.visible)throw Error("Night lamps not active "+entry.id);
    rig.rig.removeFromParent();rig.bodyRig.removeFromParent();v.modelLights(true,false,{blink:false,reverse:false});
    const camera=new THREE.PerspectiveCamera(31,335/200,.1,50);camera.position.set(5.7,4.1,7.9);camera.lookAt(0,.62,0);
    renderer.render(scene,camera);label.textContent=entry.name+" • "+Math.round(road.n).toLocaleString()+" triangles (was "+Math.round(hi.n).toLocaleString()+")";
    info.push({id:entry.id,road,show:hi,bounds:d.toArray(),meta:[m.length,m.height,m.width],seat,renderCalls:renderer.info.render.calls});
  }
  return info;
 })()`);
 console.log(JSON.stringify(report,null,2));await Bun.write(out+"/stats.json",JSON.stringify(report,null,2));
 const screenshot=await call("Page.captureScreenshot",{format:"png"});await Bun.write(out+"/runtime.png",Buffer.from(screenshot.data,"base64"));
 if(faults.length)throw Error("Browser exceptions: "+JSON.stringify(faults));
}finally{ws?.close();chrome.kill();await Bun.sleep(200);await rm(profile,{recursive:true,force:true});await server.stop()}
