import * as THREE from "three";
import { COLLECTION_BIRDS,COLLECTION_FISH,PHOTO_RANGE,PHOTO_HALF_ANGLE,FISH_RANGE,FISH_CAST_MS,FISH_WINDOW_MS } from "../shared/collection-wildlife-catalog.js";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";

const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!=null)node.textContent=text;return node;};
const angleDiff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const active=(b,time)=>{
  const hours=b.hours??COLLECTION_BIRDS[b.speciesId]?.hours;
  if(!hours)return false;
  const h=((time%1+1)%1)*24,[s,e]=hours;
  return s<e?h>=s&&h<e:h>=s||h<e;
};
const css=`
.collection-camera{position:fixed;inset:0;z-index:85;pointer-events:none;font:600 15px/1.35 system-ui,sans-serif;color:#fff}
.collection-camera[hidden],.collection-fishing[hidden]{display:none}
.collection-camera .viewfinder{position:absolute;left:18%;right:18%;top:22%;bottom:22%;border:2px solid rgba(255,255,255,.76);border-radius:14px;box-shadow:0 0 0 100vmax #05161f33;display:grid;place-items:center}
.collection-camera .viewfinder::before{content:"+";font:200 27px/1 system-ui;color:#eaf9ffba;text-shadow:0 1px 4px #000}
.collection-camera.target .viewfinder{border-color:#a9ffd9}
.collection-camera .subject-marker{position:absolute;width:30px;height:30px;transform:translate(-50%,-50%);border:1.5px dashed #a9ffd9;border-radius:5px;box-shadow:0 0 3px #142a32;pointer-events:none}.collection-camera .subject-marker[hidden]{display:none}
.collection-camera .camera-copy{position:absolute;top:11%;left:50%;transform:translateX(-50%);padding:8px 13px;border-radius:8px;background:#102028d9;text-align:center;max-width:80vw;white-space:nowrap}
.collection-camera .camera-controls{position:absolute;bottom:max(9%,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;gap:12px;align-items:center}
.collection-camera button,.collection-fishing button{pointer-events:auto;color:#fff;border:1px solid #a6e8e4;border-radius:22px;background:#132b35ed;padding:10px 17px;font:650 14px system-ui;cursor:pointer;min-height:44px}
.collection-camera .shutter{background:#ecf9f0;color:#1a3032;min-width:88px;border:3px solid #99d5c4}
.collection-camera .shutter:disabled{opacity:.55}
.collection-camera .flash{position:absolute;inset:0;background:white;opacity:0;transition:opacity .20s}
.collection-camera .flash.on{opacity:.8;transition:none}
.collection-fishing{position:fixed;bottom:max(13%,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:75;display:flex;gap:10px;align-items:center;padding:10px 15px;background:#122731ed;color:#fff;border:1px solid #527f81;border-radius:10px;font:600 14px system-ui;pointer-events:none;white-space:nowrap}
.collection-fishing button:disabled{opacity:.6}
.collection-fishing.ready{border-color:#9ff2c3}
@media(max-width:650px){.collection-camera .viewfinder{left:11%;right:11%;top:18%;bottom:20%}.collection-camera .camera-copy{top:6%}.collection-camera .camera-controls{bottom:5%}.collection-fishing{bottom:17%;max-width:90vw}}
`;

export function createCollectionWildlifeView({scene,camera,player,onPhoto,onFish,onStatus=()=>{}}){
  const root=new THREE.Group();root.name="Collection wildlife";scene.add(root);
  const rigs=new Map(),materials=new Map();
  const ellipsoid=new THREE.SphereGeometry(1,7,5),box=new THREE.BoxGeometry(1,1,1),cone=new THREE.ConeGeometry(1,1,5,1),cylinder=new THREE.CylinderGeometry(1,1,1,5);
  const material=color=>{
    if(!materials.has(color))materials.set(color,new THREE.MeshLambertMaterial({color,flatShading:true}));
    return materials.get(color);
  };
  function part(g,geo,color,x,y,z,sx,sy,sz,rotX=0,rotZ=0) {
    const m=new THREE.Mesh(geo,material(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(rotX,0,rotZ);g.add(m);return m;
  }
  function makeBird(b){
    const def=COLLECTION_BIRDS[b.speciesId],g=new THREE.Group(),wingJoints=[];
    const wader=def.shape==="wader",song=def.shape==="songbird",s=def.size;
    const bodyY=wader?.48:song?.38:.30;
    part(g,ellipsoid,def.body,0,bodyY,0,.19,.22,.36,-.1);
    for(const side of [-1,1]){
      const joint=new THREE.Group();joint.position.set(side*.11,bodyY+.05,-.035);g.add(joint);
      part(joint,ellipsoid,def.wing,side*.075,-.02,-.085,.12,.065,.31,-.10,-side*.20);
      wingJoints.push({joint,side});
      // Alternating primary wing colors read well at pixel scale.
      part(joint,box,def.head,side*.12,-.025,-.15,.07,.04,.16);
      const legHeight=wader?.36:.13;
      part(g,cylinder,wader?"#c9a786":"#9b8066",side*.083,legHeight*.5,.06,.016,legHeight,.016);
      part(g,box,wader?"#c9a786":"#9b8066",side*.083,.014,.105,.060,.025,.105);
    }
    if(wader){
      part(g,ellipsoid,def.body,0,.70,.15,.09,.28,.11,.16);
      part(g,ellipsoid,def.head,0,.94,.22,.11,.10,.14);
      const beakLen=b.speciesId==="roseate-spoonbill"?.31:.28;
      part(g,cone,def.beak,0,.92,.23+beakLen*.72,.042,beakLen,.042,Math.PI/2);
      if(b.speciesId==="roseate-spoonbill")part(g,ellipsoid,def.beak,0,.92,.23+beakLen*1.13,.055,.025,.055);
    }else{
      const headY=bodyY+(song?.22:.15),headZ=song?.24:.26;
      part(g,ellipsoid,def.head,0,headY,headZ,song?.15:.13,song?.16:.13,.15);
      const beakLen=song?.105:b.speciesId==="brown-pelican"?.38:.22;
      part(g,cone,def.beak,0,headY-.025,headZ+.10+beakLen*.5,song?.045:.05,beakLen,.045,Math.PI/2);
      if(b.speciesId==="brown-pelican")part(g,ellipsoid,"#d9baa0",0,headY-.12,headZ+.17,.095,.08,.20);
      if(b.speciesId==="northern-cardinal"||b.speciesId==="blue-jay")part(g,cone,def.head,0,headY+.16,headZ-.03,.10,.15,.09,-.25);
      if(b.speciesId==="eastern-screech-owl")for(const side of [-1,1])part(g,cone,def.head,side*.09,headY+.14,headZ,.06,.14,.065);
    }
    const eyeY=wader?.96:bodyY+(song?.24:.18),eyeZ=wader?.28:(song?.29:.31);
    for(const side of [-1,1])part(g,ellipsoid,"#272522",side*(wader?.089:.113),eyeY,eyeZ,.018,.018,.018);
    part(g,box,def.wing,0,bodyY-.02,-.40,.18,.045,song?.38:.29,-.22);
    g.position.set(b.x,b.y,b.z);g.rotation.y=b.heading;g.scale.setScalar(song?s*1.25:s);g.visible=false;root.add(g);
    return {b,mesh:g,wingJoints};
  }
  const style=el("style");style.textContent=css;document.head.append(style);
  const overlay=el("section","collection-camera");overlay.hidden=true;overlay.setAttribute("aria-label","Wildlife camera");
  const marker=el("div","subject-marker");marker.hidden=true;
  const frame=el("div","viewfinder"),copy=el("div","camera-copy","Find a bird · face the subject");
  const controls=el("div","camera-controls"),capture=el("button","shutter","Capture"),close=el("button","","Close");
  capture.type=close.type="button";capture.disabled=true;
  controls.append(close,capture);const flash=el("div","flash"); overlay.append(frame,marker,copy,controls,flash);document.body.append(overlay);
  const fishPanel=el("div","collection-fishing"),fishCopy=el("span","","Casting…"),fishButton=el("button","","Reel in");
  fishPanel.hidden=true;fishButton.type="button";fishButton.disabled=true;fishPanel.append(fishCopy,fishButton);document.body.append(fishPanel);

  // Physical fishing rod, line and float exist only while the current player
  // is casting. No per-site geometry or idle scene cost.
  const rod=new THREE.Group(),rodStick=part(rod,cylinder,"#695442",0,.55,0,.021,1.10,.021);
  rodStick.rotation.x=.55;rodStick.position.z=.29;
  part(rod,ellipsoid,"#6a7c76",0,.20,.08,.055,.065,.04);
  rod.visible=false;root.add(rod);
  const lineGeometry=new THREE.BufferGeometry(),linePositions=new Float32Array(9);
  lineGeometry.setAttribute("position",new THREE.BufferAttribute(linePositions,3));
  const lineMat=new THREE.LineBasicMaterial({color:0xcdd8d7,transparent:true,opacity:.86});
  const line=new THREE.Line(lineGeometry,lineMat);line.frustumCulled=false;line.visible=false;root.add(line);
  const float=part(root,ellipsoid,"#df634f",0,0,0,.055,.09,.055);float.visible=false;
  const project=new THREE.Vector3();
  let birds=[],spots=[],worldTime=0,cameraOpen=false,interior=false,selected=null,photoPending=false,photoTimeout=0,fishSession=null,fishPending=false,fishTimeout=0;
  const getPlayer=()=>typeof player==="function"?player():player;
  const getCamera=()=>typeof camera==="function"?camera():camera;
  const usable=()=>{const p=getPlayer();return p&&!interior&&!p.isSwimming&&!p.isInVehicle&&(p.mode==null||p.mode==="foot");};
  function sync(snapshot={}){
    birds=(snapshot.birds??[]).filter(b=>COLLECTION_BIRDS[b.speciesId]&&[b.x,b.y,b.z,b.heading].every(Number.isFinite));
    spots=(snapshot.fishingSpots??[]).filter(s=>typeof s.id==="string"&&[s.x,s.z,s.y,s.heading,s.waterX,s.waterZ].every(Number.isFinite));
    const ids=new Set(birds.map(b=>b.id));
    for(const [id,rig] of rigs)if(!ids.has(id)){rig.mesh.removeFromParent();rigs.delete(id);}
    for(const b of birds){const rig=rigs.get(b.id);if(rig){rig.b=b;rig.mesh.position.set(b.x,b.y,b.z);rig.mesh.rotation.y=b.heading;}}
  }
  function targetBird(){
    const p=getPlayer(),cam=getCamera();if(!usable()||!cam)return null;
    cam.updateMatrixWorld?.();
    let best=null;
    for(const b of birds){
      const d=dist(p,b);
      if(d<.65||d>PHOTO_RANGE||!active(b,worldTime)||angleDiff(p.heading,Math.atan2(b.x-p.x,b.z-p.z))>PHOTO_HALF_ANGLE)continue;
      const def=COLLECTION_BIRDS[b.speciesId];
      project.set(b.x,b.y+def.size*(def.shape==="wader"?.63:.42),b.z).project(cam);
      // Exactly the displayed viewfinder (with a slight safety inset).
      if(!Number.isFinite(project.x)||project.z< -1||project.z>1||Math.abs(project.x)>.61||Math.abs(project.y)>.53)continue;
      const score=Math.hypot(project.x,project.y)+d*.009;
      if(!best||score<best.score)best={b,score,screenX:(project.x+1)*50,screenY:(1-project.y)*50};
    }
    if(best){marker.style.left=best.screenX+"%";marker.style.top=best.screenY+"%";}
    return best?.b??null;
  }
  function openCamera(){
    if(!usable()||fishSession||fishPending)return false;
    cameraOpen=true;overlay.hidden=false;return true;
  }
  function closeCamera(){cameraOpen=false;overlay.hidden=true;selected=null;return true;}
  function capturePhoto(){
    if(!cameraOpen||photoPending)return false;
    const subject=targetBird();if(!subject)return false;
    photoPending=true;capture.disabled=true;photoTimeout=performance.now()+4500;
    flash.classList.add("on");setTimeout(()=>flash.classList.remove("on"),90);
    try{const sent=onPhoto?.({birdId:subject.id});if(sent===false)photoResult({ok:false,code:"UNAVAILABLE"});}
    catch{photoResult({ok:false,code:"UNAVAILABLE"});}
    return true;
  }
  function photoResult(result={}){
    photoPending=false;
    if(result.ok===false)onStatus(result.code==="BAG_FULL"?"Bag full":"Couldn't capture the photograph");
    else if(result.itemId)onStatus((COLLECTION_BIRDS[result.itemId.replace(/^birdPhoto-/,"")]?.name??"Bird")+" photographed");
  }
  close.onclick=closeCamera;capture.onclick=capturePhoto;
  function nearFishingSpot(){
    if(!usable()||cameraOpen)return null;
    const p=getPlayer();let closest=null,d=FISH_RANGE;
    for(const s of spots){const delta=dist(p,s);if(delta<=d){d=delta;closest=s;}}
    return closest;
  }
  function endFish(){
    fishSession=null;fishPending=false;fishPanel.hidden=true;rod.visible=line.visible=float.visible=false;
  }
  function fishAtNearest(){
    const spot=nearFishingSpot();
    if(!spot||fishPending)return false;
    if(fishSession){
      if(spot.id!==fishSession.spot.id||performance.now()<fishSession.ready||performance.now()>fishSession.expires)return false;
      fishPending=true;fishTimeout=performance.now()+5000;fishButton.disabled=true;
      try{const sent=onFish?.({action:"finish",token:fishSession.token});if(sent===false)endFish();}catch{endFish();}
      return true;
    }
    fishPending=true;fishTimeout=performance.now()+5000;
    try{const sent=onFish?.({action:"start",spotId:spot.id});if(sent===false){fishPending=false;return false;}}
    catch{fishPending=false;return false;}
    return true;
  }
  function fishingResult(result={}){
    fishPending=false;
    if(!result.ok){
      const msg={BAG_FULL:"Bag full",WAIT:"Wait for a bite",MISSED:"The fish got away",UNAVAILABLE:"Fishing unavailable"}[result.code]??"Fishing unavailable";
      onStatus(msg);if(result.code!=="WAIT")endFish();return;
    }
    if(result.token&&!result.itemId){
      const spot=nearFishingSpot();if(!spot)return;
      const readyMs=Number.isFinite(result.serverNow)&&Number.isFinite(result.readyAt)?Math.max(0,result.readyAt-result.serverNow):FISH_CAST_MS;
      const duration=Number.isFinite(result.expiresAt)&&Number.isFinite(result.readyAt)?Math.max(0,result.expiresAt-result.readyAt):FISH_WINDOW_MS;
      const now=performance.now();
      fishSession={token:result.token,spot,ready:now+readyMs,expires:now+readyMs+duration};
      fishPanel.hidden=false;fishButton.disabled=true;return;
    }
    if(result.itemId)onStatus("Caught "+(COLLECTION_FISH[result.itemId.replace(/^fish-/,"")]?.name??"a fish"));
    endFish();
  }
  fishButton.onclick=fishAtNearest;
  function update(args={}){
    if(Number.isFinite(args.worldTime))worldTime=args.worldTime;
    interior=Boolean(args.interior);
    const p=getPlayer(),now=performance.now();
    const allowed=Boolean(p&&!interior);
    root.visible=allowed;
    for(const b of birds){
      const show=allowed&&active(b,worldTime)&&dist(p,b)<32;
      let rig=rigs.get(b.id);
      if(show&&!rig){rig=makeBird(b);rigs.set(b.id,rig);}
      if(!rig)continue;
      rig.mesh.visible=show;
      if(show){const phase=now*.001+b.heading*8;
        rig.mesh.position.y=b.y+.01*Math.sin(phase*2.4);
        rig.mesh.rotation.y=b.heading+.09*Math.sin(phase*.7);
        for(const {joint,side} of rig.wingJoints)joint.rotation.z=side*.12*Math.pow(Math.max(0,Math.sin(phase*.45)),8)*Math.sin(phase*10);
      }
    }
    if(cameraOpen&&!usable())closeCamera();
    if(photoPending&&now>photoTimeout)photoResult({ok:false});
    if(fishPending&&now>fishTimeout){endFish();onStatus("Fishing timed out");}
    if(cameraOpen){
      selected=targetBird();
      overlay.classList.toggle("target",Boolean(selected));marker.hidden=!selected;
      capture.disabled=photoPending||!selected;
      copy.textContent=photoPending?"Capturing…":selected?"Bird in frame":"Find a bird · face the subject";
    }
    if(fishSession){
      const spot=fishSession.spot;
      if(!usable()||dist(p,spot)>FISH_RANGE+.12||now>fishSession.expires){endFish();onStatus("Cast cancelled");return;}
      const ready=now>=fishSession.ready;
      fishPanel.classList.toggle("ready",ready);
      fishCopy.textContent=fishPending?"Reeling in…":ready?"Fish on the line!":"Waiting for a bite…";
      fishButton.disabled=!ready||fishPending;
      const y=Number.isFinite(p.group?.position?.y)?p.group.position.y:spot.y;
      const sn=Math.sin(spot.heading),cs=Math.cos(spot.heading);
      rod.position.set(p.x+sn*.20,y+.64,p.z+cs*.20);rod.rotation.y=spot.heading;
      const bob=OCEAN_SURFACE_Y+.08+Math.sin(now*.007)*.025+(ready?Math.sin(now*.021)*.065:0);
      linePositions.set([p.x+sn*.78,y+1.62,p.z+cs*.78,(p.x+spot.waterX)/2,y+.52,(p.z+spot.waterZ)/2,spot.waterX,bob,spot.waterZ]);
      lineGeometry.attributes.position.needsUpdate=true;
      float.position.set(spot.waterX,bob,spot.waterZ);
      rod.visible=line.visible=float.visible=true;
    }
  }
  function dispose(){closeCamera();endFish();root.removeFromParent();for(const geo of [ellipsoid,box,cone,cylinder,lineGeometry])geo.dispose();for(const mat of materials.values())mat.dispose();lineMat.dispose();overlay.remove();fishPanel.remove();style.remove();rigs.clear();}
  return {sync,update,openCamera,closeCamera,get cameraOpen(){return cameraOpen;},get fishing(){return Boolean(fishSession||fishPending);},capturePhoto,photoResult,nearFishingSpot,fishAtNearest,fishingResult,dispose};
}
