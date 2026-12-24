// Local, disposable Chromium proof of naturally scheduled outdoor routines.
// CHROMIUM_BIN=/path/to/chromium bun scripts/audit-island-life-browser.mjs vice-key-1 [retail] [output.png]
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createGameServer } from "../server/index.js";

const cases={
  "vice-key-1":{kinds:["towel","beach"],pattern:"^life:sunbathe",hour:.51},
  "mangrove-bay-2":{kinds:["gear","bank"],pattern:"^life:(netmend|baitcheck|fish)$",hour:.49},
  "rust-harbor-3":{kinds:["industrial","bench"],pattern:"^life:(clipboard|inspect|lunchbox|benchchat|breaktime\\.seated)",hour:.52},
};
const [regionId,mode="default",output]=process.argv.slice(2);
if(!Object.hasOwn(cases,regionId)||!["default","retail"].includes(mode))throw Error("Usage: region-id [default|retail] [output.png]");
const plan=mode==="retail"?{kinds:["market"],pattern:"^life:(pricecheck|haggle)$",hour:.51,retail:true}:cases[regionId];
const chromeBin=process.env.CHROMIUM_BIN??Bun.which("chromium")??Bun.which("google-chrome");
if(!chromeBin)throw Error("Set CHROMIUM_BIN to your local Chromium executable.");

async function inPage(plan,regionId){
  const debug=window.__TV_DEBUG__;
  if(!debug?.net?.soloRoom)throw Error("Local Solo room did not boot");
  const {net,renderer}=debug, room=net.soloRoom;
  const player=room.players.get(net.playerId), manager=room.police.people;
  const mounts=Array.from(document.scripts).map(s=>s.src).join("\n");
  const prefix=mounts.match(/\/game-ui\/[a-f0-9]{40}/)?.[0]??"";
  const {createAmbientHabitats}=await import(prefix+"/shared/ambient-life-habitats.js");
  const {canPlayerMoveTo}=await import(prefix+"/shared/player-physics.js");
  const THREE=await import("three");
  const geometry=createAmbientHabitats({map:room.map,colliders:room.colliders,doors:room.doors,
    buildingAnchors:room.buildingAnchors,beaches:manager.beachFindRoutes.filter(r=>r.at(-1).distance>=10),
    population:manager.authoredPopulation,authoredPeople:manager.authoredPlan.people});
  if(!geometry||!manager.ambientLife)throw Error("Room does not have the live ambient director");
  const visualTime=document.getElementById("worldTimeSelect");
  visualTime.value="0.5";
  visualTime.dispatchEvent(new Event("change"));
  room.getWorldTime=()=>plan.hour;
  clearInterval(room._tickTimer);
  clearInterval(room._snapshotTimer);
  const considered=[],observed=new Set(), pattern=new RegExp(plan.pattern);
  const poseAt=(site,angle,d)=>({angle,x:site.x+Math.sin(angle)*d,z:site.z+Math.cos(angle)*d});

  for(const kind of plan.kinds){
    const sites=geometry.sites.filter(s=>s.kind===kind&&(!plan.retail||s.retailTheme));
    const nearby=site=>manager.npcs.filter(n=>Math.hypot(n.x-site.x,n.z-site.z)<12).length;
    sites.sort((a,b)=>nearby(b)-nearby(a));
    for(const site of sites){
      const angles=[site.heading,site.heading+.6,site.heading-.6,site.heading+Math.PI/2,site.heading-Math.PI/2,site.heading+Math.PI];
      const probe=angles.map(angle=>poseAt(site,angle,4.8)).find(p=>geometry.canWalk(p.x,p.z));
      if(!probe)continue;
      debug.teleport(probe.x,probe.z,probe.angle+Math.PI);
      considered.push(site.id);
      for(let i=0;i<(plan.retail?2400:1100);i++){
        room.step(.05);
        if(i%4)continue;
        const scenes=manager.ambientLife.inspect().scenes.filter(s=>s.stage==="perform");
        for(const s of scenes)observed.add(s.activity);
        const actor=manager.npcs.find(n=>pattern.test(n.pose)&&n.animPhase>2.1&&n.animPhase<3.5&&
          Math.hypot(n.x-player.x,n.z-player.z)<17);
        if(!actor)continue;
        const scene=scenes.find(s=>s.actors.includes(actor.id));
        const actual=geometry.sites.find(s=>s.id===scene?.site)??site;
        const fromProbe=Math.atan2(probe.x-actor.x,probe.z-actor.z);
        const bearings=regionId==="mangrove-bay-2"?[-1.57,1.57,-2.29,2.29,Math.PI]:[1.01,-1.01,1.57,-1.57];
        const candidates=bearings.map(b=>actor.heading+b).concat(fromProbe+.50,fromProbe-.5);
        const viewpoints=candidates.flatMap(angle=>(plan.retail?[2.7,3.7,5.2]:[3.6,5.2]).map(d=>poseAt(actor,angle,d))).filter(v=>
          plan.retail?canPlayerMoveTo(v.x,v.z,room.colliders,[],.43,.7,{map:room.map}):
            geometry.canWalk(v.x,v.z)&&geometry.routeBetween(v,actual,{bends:false}));
        viewpoints.push({...probe,angle:fromProbe});
        async function aim(viewpoint,offset=.50){
          debug.teleport(viewpoint.x,viewpoint.z,viewpoint.angle+Math.PI);
          renderer.azimuth=viewpoint.angle+offset;
          renderer.elevation=.38;
          renderer.isOrbiting=true;
          renderer.zoom=1.45;
          player.nextPoliceTick=null;room.broadcastSnapshots();
          await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
        }

        // Observe the real nearby payload sent to the existing Solo network
        // adapter, not just the director's own inspection object.
        const original=player.sendFn;
        let wireConfirmed=false;
        player.sendFn=raw=>{
          const {police}=JSON.parse(raw);
          if(police?.people?.some(r=>r[0]===actor.id&&r[5]===actor.pose))wireConfirmed=true;
          original(raw);
        };
        try{await aim(viewpoints[0]);}
        finally{player.sendFn=original;}
        if(!wireConfirmed)throw Error("The local Solo snapshot did not carry the observed pose");
        const visible=renderer.scene.getObjectByName("NPCs").children;
        const rendered=visible.filter(g=>g.visible&&g.name==="NPC_"+actor.presetId)
          .sort((a,b)=>Math.hypot(a.position.x-actor.x,a.position.z-actor.z)-Math.hypot(b.position.x-actor.x,b.position.z-actor.z))[0];
        if(!rendered||Math.hypot(rendered.position.x-actor.x,rendered.position.z-actor.z)>1)throw Error("Observed pose has no rendered actor");
        let sightScore=null;
        if(plan.retail){
          // Make a receipt screenshot legible, not merely in-frustum.
          // The game uses the normal camera clipper while we inspect a few
          // actual walk-up viewpoints around the selected actor.
          const ray=new THREE.Raycaster(), direction=new THREE.Vector3();
          const receipt=rendered.getObjectByName("AmbientProp:"+actor.pose.slice(5));
          const receiptCenter=receipt?new THREE.Box3().setFromObject(receipt).getCenter(new THREE.Vector3()):null;
          const crest=rendered.position.clone().add(new THREE.Vector3(0,1.5,0));
          const visibleLeaf=o=>{
            for(let n=o;n;n=n.parent)if(!n.visible)return false;
            return true;
          };
          const memberOf=(o,root)=>{
            for(let n=o;n;n=n.parent)if(n===root)return true;
            return false;
          };
          const canSee=(point,root)=>{
            const projected=point.clone().project(renderer.camera);
            if(Math.abs(projected.x)>.85||Math.abs(projected.y)>.88)return 0;
            const dist=direction.copy(point).sub(renderer.camera.position).length();
            ray.set(renderer.camera.position,direction.normalize());
            ray.far=dist+.04;
            const hit=ray.intersectObjects(renderer.scene.children,true).find(h=>visibleLeaf(h.object));
            return hit&&memberOf(hit.object,root)?1:0;
          };
          let best={point:null,offset:0,score:-1};
          for(const v of viewpoints.slice(0,14)){
            for(const offset of [.50,-.44]){
              await aim(v,offset);
              const score=canSee(crest,rendered)+(receiptCenter?2*canSee(receiptCenter,receipt):0);
              if(score>best.score)best={point:v,offset,score};
              if(score===3)break;
            }
            if(best.score===3)break;
          }
          if(best.point)await aim(best.point,best.offset);
          sightScore=best.score;
        }
        const projection=rendered.position.clone();
        projection.y+=actor.pose.startsWith("life:sunbathe")?.28:1;
        projection.project(renderer.camera);
        return {regionId,pose:actor.pose,preset:actor.presetId,site:scene?.site,
          paired:scene?.actors.length===2,visibleInFrame:Math.abs(projection.x)<.97&&Math.abs(projection.y)<.97,
          wireConfirmed,sightScore,considered,observed:[...observed]};
      }
    }
  }
  return {regionId,considered,observed:[...observed],noMatch:true};
}

const profile=await mkdtemp(tmpdir()+"/turbo-vice-island-browser-");
let server, chrome, socket;
try{
  server=await createGameServer({host:"127.0.0.1",port:0,databaseUrl:"",devMode:true,serveStatic:true,
    trustProxy:false,apiUrl:"",googleClientId:"",metaPixelId:""});
  const args=["--headless=new","--mute-audio","--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader",
    "--in-process-gpu","--disable-dev-shm-usage","--disable-background-networking","--no-first-run",
    "--remote-debugging-port=0","--user-data-dir="+profile];
  if(process.env.CHROMIUM_NO_SANDBOX==="1")args.push("--no-sandbox");
  chrome=spawn(chromeBin,[...args,"about:blank"],{stdio:"ignore"});
  let launchError;
  chrome.on("error",error=>launchError=error);
  let target;
  for(let i=0;i<160&&!target;i++){
    if(launchError)throw launchError;
    if(chrome.exitCode!==null)throw Error("Chromium exited before establishing a local DevTools target");
    try{
      const [port]=(await Bun.file(profile+"/DevToolsActivePort").text()).split("\n");
      target=(await(await fetch("http://127.0.0.1:"+port+"/json")).json()).find(x=>x.type==="page");
    }catch{}
    if(!target)await Bun.sleep(100);
  }
  if(!target)throw Error("No disposable Chromium page found");
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
  const pending=new Map(),exceptions=[],failures=[];let counter=0;
  socket.onmessage=({data})=>{
    const m=JSON.parse(data);
    if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
    if(m.method==="Runtime.exceptionThrown")exceptions.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
    if(m.method==="Network.loadingFailed"&&!m.params.canceled)failures.push(m.params.errorText);
  };
  const cdp=(method,params={})=>new Promise((ok,no)=>{
    const id=++counter,t=setTimeout(()=>no(Error(method+" timed out")),90000);
    pending.set(id,m=>{clearTimeout(t);m.error?no(Error(m.error.message)):ok(m.result);});
    socket.send(JSON.stringify({id,method,params}));
  });
  const js=async expression=>{
    const result=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    return result.result.value;
  };
  for(const method of ["Runtime.enable","Page.enable","Network.enable"])await cdp(method);
  await cdp("Emulation.setDeviceMetricsOverride",{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  await cdp("Page.navigate",{url:server.url+"/game.html?offline=1&debug=1&regionId="+regionId});
  let booted=false;
  for(let i=0;i<250&&!booted;i++){
    if(exceptions.length)throw Error(exceptions.join("\n"));
    await Bun.sleep(150);
    booted=await js("Boolean(window.__TV_DEBUG__ && document.querySelector('#loadingScreen')?.classList.contains('done'))");
  }
  if(!booted)throw Error("Real game.html did not finish loading");
  const result=await js("("+inPage.toString()+")("+JSON.stringify(plan)+","+JSON.stringify(regionId)+")");
  console.log(JSON.stringify({...result,exceptions,failedRequests:failures}));
  if(result.noMatch||!result.visibleInFrame||result.sightScore===0||exceptions.length||failures.length)process.exitCode=1;
  else if(output){
    const screenshot=await cdp("Page.captureScreenshot",{format:"png"});
    await Bun.write(output,Buffer.from(screenshot.data,"base64"));
  }
}finally{
  socket?.close();
  chrome?.kill();
  await Bun.sleep(200);
  await rm(profile,{recursive:true,force:true});
  await server?.stop();
}
