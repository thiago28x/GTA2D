import * as THREE from "three";
import { COLLECTION_BIRDS,COLLECTION_FISH,PHOTO_RANGE,PHOTO_HALF_ANGLE,FISH_RANGE,FISH_CAST_MS,FISH_WINDOW_MS } from "../shared/collection-wildlife-catalog.js";
import { createFishingPresentation,FISH_TROPHY_MS } from "./fishing-presentation.js";
import { bagText } from "./collecting-ui-copy.js";
import { collectionBirdMotion } from "../shared/collection-bird-motion.js";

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
.collection-camera{position:fixed;inset:0;z-index:85;pointer-events:none;font:600 15px/1.35 var(--th-body,system-ui);color:var(--th-ink,#23203a)}
.collection-camera[hidden],.collection-fishing[hidden],.collection-fishing [hidden]{display:none!important}
.collection-camera .viewfinder{position:absolute;left:18%;right:18%;top:22%;bottom:22%;border:2px solid var(--th-cream,#fff6e5);border-radius:5px;box-shadow:0 0 0 100vmax #23203a35;display:grid;place-items:center}
.collection-camera .viewfinder::before{content:"+";font:200 27px/1 system-ui;color:var(--th-cream,#fff6e5);text-shadow:0 1px 4px #23203a}
.collection-camera.target .viewfinder{border-color:var(--th-teal,#12b5a5)}
.collection-camera .subject-marker{position:absolute;width:30px;height:30px;transform:translate(-50%,-50%);border:2px dashed var(--th-teal,#12b5a5);border-radius:4px;box-shadow:0 0 3px #23203a;pointer-events:none}.collection-camera .subject-marker[hidden]{display:none}
.collection-camera .camera-copy{position:absolute;top:11%;left:50%;transform:translateX(-50%);padding:8px 13px;background:var(--th-cream,#fff6e5);border:2px solid var(--th-ink,#23203a);box-shadow:var(--th-shadow-sm,3px 3px #23203a);text-align:center;max-width:80vw;white-space:nowrap}
.collection-camera .camera-controls{position:absolute;bottom:max(9%,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;gap:12px;align-items:center}
body.th-game .collection-camera button,body.th-game .collection-fishing button,.collection-camera button,.collection-fishing button{pointer-events:auto;color:var(--th-ink,#23203a);border:2px solid var(--th-ink,#23203a);border-radius:3px;background:var(--th-cream,#fff6e5);padding:7px 13px;font:800 13px var(--th-body,system-ui);text-transform:none;clip-path:none;transform:none;box-shadow:var(--th-shadow-sm,3px 3px #23203a);cursor:pointer;min-height:42px;white-space:nowrap}
body.th-game .collection-camera .shutter,.collection-camera .shutter{background:var(--th-yellow,#ffc61a);min-width:88px}
.collection-camera .shutter:disabled,.collection-fishing button:disabled{opacity:.55;cursor:default}
.collection-camera .flash{position:absolute;inset:0;background:white;opacity:0;transition:opacity .20s}.collection-camera .flash.on{opacity:.8;transition:none}
.collection-fishing{position:static;align-self:flex-end;z-index:75;width:min(256px,calc(100vw - 24px));background:var(--th-cream,#fff6e5);color:var(--th-ink,#23203a);border:2px solid var(--th-ink,#23203a);box-shadow:var(--th-shadow-sm,3px 3px #23203a);font:700 13px/1.25 var(--th-body,Verdana);pointer-events:none;overflow:hidden}
.collection-fishing .fish-stripe{height:6px;background:var(--th-checker,repeating-linear-gradient(90deg,#f43f7f 0 12px,#12b5a5 12px 24px))}
.collection-fishing .fish-body{display:grid;grid-template-columns:1fr auto;gap:6px 9px;padding:10px;align-items:center}
.collection-fishing .fish-title{font:italic 900 17px/1.1 var(--th-display,Arial Black);text-transform:uppercase;letter-spacing:-.02em;color:var(--th-ink,#23203a);grid-column:1/-1}
.collection-fishing .fish-copy{font-size:12px;color:var(--th-muted,#6f6890);min-width:0}
.collection-fishing .fish-meter{grid-column:1/-1;background:#e9dfd1;height:7px;overflow:hidden;border:1px solid var(--th-ink,#23203a);border-radius:2px}.collection-fishing .fish-meter i{display:block;height:100%;width:100%;transform-origin:left;background:var(--th-teal,#12b5a5)}
.collection-fishing.ready .fish-title{color:var(--th-teal-dark,#0b7c74)}.collection-fishing.ready button,body.th-game .collection-fishing.ready button{background:var(--th-yellow,#ffc61a);animation:fish-bite .55s ease-in-out 2}
.collection-fishing.ready .fish-meter i{background:var(--th-yellow,#ffc61a)}
.collection-fishing.caught .fish-title{color:var(--th-pink,#f43f7f);font-size:19px}.collection-fishing.caught .fish-copy{font-size:14px;font-weight:900;color:var(--th-ink,#23203a);grid-column:1/-1}.collection-fishing .fish-result{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:6px;padding-top:6px;border-top:1px dashed #b8a8a4;color:var(--th-teal-dark,#0b7c74);font-size:11px}.collection-fishing .fish-rarity{padding:3px 5px;background:#d5efe5;color:#145849;font-weight:900;text-transform:uppercase}.collection-fishing .fish-rarity[data-rarity=uncommon]{background:#fee6b1;color:#965e11}.collection-fishing .fish-rarity[data-rarity=rare]{background:#ffd6e4;color:#a32e64}
.collection-fishing.caught .fish-body{animation:fish-catch .24s ease-out}.collection-fishing.missed .fish-title{color:var(--th-red,#e83a2a)}
@keyframes fish-bite{50%{box-shadow:0 0 0 3px #f43f7f}}@keyframes fish-catch{from{transform:translateY(5px);opacity:.4}to{transform:none;opacity:1}}
@media(max-width:650px){.collection-camera .viewfinder{left:11%;right:11%;top:18%;bottom:20%}.collection-camera .camera-copy{top:6%}.collection-camera .camera-controls{bottom:5%}}
body.touch-device .collection-fishing{position:fixed;top:calc(env(safe-area-inset-top,0px) + var(--touch-map-width,216px) * .452 + 8px);left:max(var(--hud-edge,6px),env(safe-area-inset-left));right:auto;width:min(220px,30vw)}body.touch-device .collection-fishing .fish-body{padding:var(--hud-pad,6px);gap:var(--hud-pad-sm,4px)}body.touch-device .collection-fishing .fish-title{font-size:14px}body.touch-device .collection-fishing button{padding:5px 7px;min-height:38px}
body.touch-device.collection-fishing-active #mobileFire,body.touch-device.collection-fishing-active .mobile-aim-reticle,body.touch-device.collection-catch-showcase #mobileAction{visibility:hidden!important}
.collection-fishing.is-undocked{position:fixed;top:150px;right:16px}
`;

export function createCollectionWildlifeView({scene,camera,player,onPhoto,onFish,captureImage,saveImage,onStatus=()=>{}}){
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
    const def=COLLECTION_BIRDS[b.speciesId],g=new THREE.Group(),body=new THREE.Group(),wingJoints=[],legs=[];
    g.name=`Bird ${def.name}`;g.add(body);
    const wader=def.shape==="wader",song=def.shape==="songbird",s=def.size;
    const bodyY=wader?.48:song?.38:.30;
    part(body,ellipsoid,def.body,0,bodyY,0,.19,.22,.36,-.1);
    for(const side of [-1,1]){
      const joint=new THREE.Group();joint.position.set(side*.11,bodyY+.05,-.035);body.add(joint);
      part(joint,ellipsoid,def.wing,side*.075,-.02,-.085,.12,.065,.31,-.10,-side*.20);
      part(joint,box,def.head,side*.12,-.025,-.15,.07,.04,.16);wingJoints.push({joint,side});
      const h=wader?.36:.13,leg=new THREE.Group(),foot=new THREE.Group(),color=wader?"#c9a786":"#9b8066";
      leg.position.set(side*.083,h,.06);g.add(leg);
      part(leg,cylinder,color,0,-h*.5,0,.016,h,.016);
      foot.position.set(0,-h,0);leg.add(foot);part(foot,box,color,0,.014,.045,.060,.025,.105);
      legs.push({leg,foot,side});
    }
    const headY=wader?.94:bodyY+(song?.22:.15),headZ=wader?.22:song?.24:.26;
    const head=new THREE.Group();head.position.set(0,headY,headZ);body.add(head);
    if(wader){
      part(body,ellipsoid,def.body,0,.70,.15,.09,.28,.11,.16);
      part(head,ellipsoid,def.head,0,0,0,.11,.10,.14);
      const beakLen=b.speciesId==="roseate-spoonbill"?.31:.28;
      part(head,cone,def.beak,0,-.02,.01+beakLen*.72,.042,beakLen,.042,Math.PI/2);
      if(b.speciesId==="roseate-spoonbill")part(head,ellipsoid,def.beak,0,-.02,.01+beakLen*1.13,.055,.025,.055);
    }else{
      part(head,ellipsoid,def.head,0,0,0,song?.15:.13,song?.16:.13,.15);
      const beakLen=song?.105:b.speciesId==="brown-pelican"?.38:.22;
      part(head,cone,def.beak,0,-.025,.10+beakLen*.5,song?.045:.05,beakLen,.045,Math.PI/2);
      if(b.speciesId==="brown-pelican")part(head,ellipsoid,"#d9baa0",0,-.12,.17,.095,.08,.20);
      if(b.speciesId==="northern-cardinal"||b.speciesId==="blue-jay")part(head,cone,def.head,0,.16,-.03,.10,.15,.09,-.25);
      if(b.speciesId==="eastern-screech-owl")for(const side of [-1,1])part(head,cone,def.head,side*.09,.14,-.02,.06,.14,.065);
    }
    const eyeY=wader?.96:bodyY+(song?.24:.18),eyeZ=wader?.28:(song?.29:.31);
    for(const side of [-1,1])part(head,ellipsoid,"#272522",side*(wader?.089:.113),eyeY-headY,eyeZ-headZ,.018,.018,.018);
    part(body,box,def.wing,0,bodyY-.02,-.40,.18,.045,song?.38:.29,-.22);
    g.position.set(b.x,b.y,b.z);g.rotation.y=b.heading;g.scale.setScalar(song?s*1.25:s);g.visible=false;root.add(g);
    return {b,mesh:g,body,head,wingJoints,legs,wader,song};
  }
  const style=el("style");style.textContent=css;document.head.append(style);
  const overlay=el("section","collection-camera");overlay.hidden=true;overlay.setAttribute("aria-label","Wildlife camera");
  const marker=el("div","subject-marker");marker.hidden=true;
  const frame=el("div","viewfinder"),copy=el("div","camera-copy","Find a bird · face the subject");
  const controls=el("div","camera-controls"),capture=el("button","shutter","Capture"),close=el("button","","Close");
  capture.type=close.type="button";capture.disabled=true;
  controls.append(close,capture);const flash=el("div","flash"); overlay.append(frame,marker,copy,controls,flash);document.body.append(overlay);
  const fishPanel=el("div","collection-fishing"),fishStripe=el("div","fish-stripe"),fishBody=el("div","fish-body"),fishTitle=el("strong","fish-title","Fishing"),fishCopy=el("span","fish-copy","Casting…"),fishButton=el("button","","Reel in");
  const meter=el("div","fish-meter"),meterFill=el("i");meter.append(meterFill);
  const fishResult=el("div","fish-result"),fishRarity=el("span","fish-rarity"),fishBag=el("span","","+1 in bag");fishResult.append(fishRarity,fishBag);fishResult.hidden=true;
  fishPanel.hidden=true;fishPanel.setAttribute("role","status");fishButton.type="button";fishButton.disabled=true;fishBody.append(fishTitle,fishCopy,fishButton,meter,fishResult);fishPanel.append(fishStripe,fishBody);const hudDock=document.querySelector(".hud-top-right");if(hudDock)hudDock.append(fishPanel);else{fishPanel.classList.add("is-undocked");document.body.append(fishPanel);}
  const presentation=createFishingPresentation(root);
  const project=new THREE.Vector3();
  let birds=[],spots=[],worldTime=0,cameraOpen=false,interior=false,selected=null,photoPending=false,photoTimeout=0,fishSession=null,fishPending=false,fishTimeout=0,caught=null,noticeUntil=0,noticeMode=null,pendingSpot=null;
  const getPlayer=()=>typeof player==="function"?player():player;
  const getCamera=()=>typeof camera==="function"?camera():camera;
  const usable=()=>{const p=getPlayer();return p&&!interior&&!p.isSwimming&&!p.isInVehicle&&(p.mode==null||p.mode==="foot");};
  let clock=0,clockAt=performance.now();
  function syncClock(time,receivedAt=performance.now()){if(Number.isFinite(time)){clock=time;clockAt=receivedAt;}}
  const roomTime=()=>clock+Math.min(350,Math.max(0,performance.now()-clockAt));
  function sync(snapshot={},time){
    syncClock(time);
    if(fishSession||fishPending||caught||noticeMode)endFish();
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
    const time=roomTime();
    for(const b of birds){
      if(!active(b,worldTime))continue;
      const pose=collectionBirdMotion(b,time),d=dist(p,pose);
      if(d<.65||d>PHOTO_RANGE||angleDiff(p.heading,Math.atan2(pose.x-p.x,pose.z-p.z))>PHOTO_HALF_ANGLE)continue;
      const def=COLLECTION_BIRDS[b.speciesId];
      project.set(pose.x,pose.y+pose.hop+def.size*(def.shape==="wader"?.63:.42),pose.z).project(cam);
      // Exactly the displayed viewfinder (with a slight safety inset).
      if(!Number.isFinite(project.x)||project.z< -1||project.z>1||Math.abs(project.x)>.61||Math.abs(project.y)>.53)continue;
      const score=Math.hypot(project.x,project.y)+d*.009;
      if(!best||score<best.score)best={b,score,screenX:(project.x+1)*50,screenY:(1-project.y)*50};
    }
    if(best){marker.style.left=best.screenX+"%";marker.style.top=best.screenY+"%";}
    return best?.b??null;
  }
  function openCamera(){
    if(!usable()||fishSession||fishPending||caught)return false;
    cameraOpen=true;overlay.hidden=false;return true;
  }
  function closeCamera(){cameraOpen=false;overlay.hidden=true;selected=null;return true;}
  let pendingImage=null;
  function capturePhoto(){
    if(!cameraOpen||photoPending)return false;
    const subject=targetBird();if(!subject)return false;
    photoPending=true;capture.disabled=true;photoTimeout=performance.now()+4500;
    const takenAt=Date.now(),nonce=crypto.randomUUID();
    try{pendingImage={nonce,takenAt,itemId:subject.itemId,image:Promise.resolve(captureImage?.()).catch(()=>null)};}
    catch{pendingImage={nonce,takenAt,itemId:subject.itemId,image:Promise.resolve(null)};}
    flash.classList.add("on");setTimeout(()=>flash.classList.remove("on"),90);
    try{const sent=onPhoto?.({birdId:subject.id,nonce});if(sent===false)photoResult({ok:false,code:"UNAVAILABLE"});}
    catch{photoResult({ok:false,code:"UNAVAILABLE"});}
    return true;
  }
  function photoResult(result={}){
    if(result.nonce&&result.nonce!==pendingImage?.nonce)return;
    const image=pendingImage;pendingImage=null;
    photoPending=false;
    if(result.ok!==false&&result.itemId===image?.itemId&&image){
      image.image.then(blob=>{
        if(!blob)throw new Error("Capture unavailable");
        return saveImage?.({blob,itemId:result.itemId,takenAt:image.takenAt});
      }).catch(()=>onStatus("Photo recorded, but the image could not be saved on this device"));
    }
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
  function showFishState(mode,title,copy){
    if(fishPanel.dataset.state!==mode){fishPanel.dataset.state=mode;fishPanel.className="collection-fishing "+mode;document.body.classList.toggle("collection-fishing-active",mode!=="missed");document.body.classList.toggle("collection-catch-showcase",mode==="caught");}
    fishPanel.hidden=false;if(fishTitle.textContent!==title)fishTitle.textContent=title;if(fishCopy.textContent!==copy)fishCopy.textContent=copy;
    fishButton.hidden=mode!=="casting"&&mode!=="ready"&&mode!=="reeling";
    fishButton.disabled=mode!=="ready";meter.hidden=mode==="caught"||mode==="missed";
    fishResult.hidden=mode!=="caught";
  }
  function setMeter(value){const transform=`scaleX(${Math.round(Math.max(0,Math.min(1,value))*100)/100})`;if(meterFill.style.transform!==transform)meterFill.style.transform=transform;}
  function endFish(){fishSession=null;fishPending=false;pendingSpot=null;caught=null;noticeUntil=0;noticeMode=null;fishPanel.hidden=true;delete fishPanel.dataset.state;document.body.classList.remove("collection-fishing-active","collection-catch-showcase");presentation.stop();}
  function failFish(message){endFish();noticeMode="missed";noticeUntil=performance.now()+1900;showFishState("missed",message,"");}
  function fishAtNearest(){
    if(caught||fishPending)return true;
    const spot=nearFishingSpot();
    if(!spot)return false;
    if(fishSession){
      const now=performance.now();
      if(spot.id!==fishSession.spot.id||now<fishSession.ready||now>fishSession.expires)return true;
      fishPending=true;fishTimeout=now+5000;showFishState("reeling","Reeling in…","Hold tight");
      try{const sent=onFish?.({action:"finish",token:fishSession.token});if(sent===false)failFish("Fishing unavailable");}catch{failFish("Fishing unavailable");}
      return true;
    }
    noticeMode=null;noticeUntil=0;pendingSpot=spot;fishPending=true;fishTimeout=performance.now()+5000;
    showFishState("casting","Casting…","Sending the line");setMeter(0);
    try{const sent=onFish?.({action:"start",spotId:spot.id});if(sent===false){endFish();return false;}}
    catch{endFish();return false;}
    return true;
  }
  function fishingResult(result={}){
    fishPending=false;
    if(!result.ok){
      if(result.code==="WAIT"&&fishSession)return;
      failFish({BAG_FULL:"Bag full",WAIT:"Wait a moment",MISSED:"The fish got away",UNAVAILABLE:"Fishing unavailable"}[result.code]??"Fishing unavailable");return;
    }
    if(result.token&&!result.itemId){
      const spot=pendingSpot??nearFishingSpot();pendingSpot=null;if(!spot||!usable())return endFish();
      const readyMs=Number.isFinite(result.serverNow)&&Number.isFinite(result.readyAt)?Math.max(0,result.readyAt-result.serverNow):FISH_CAST_MS;
      const duration=Number.isFinite(result.expiresAt)&&Number.isFinite(result.readyAt)?Math.max(0,result.expiresAt-result.readyAt):FISH_WINDOW_MS;
      const now=performance.now();
      fishSession={token:result.token,spot,started:now,ready:now+readyMs,expires:now+readyMs+duration};
      showFishState("casting","Fishing","Waiting for a bite…");setMeter(0);return;
    }
    if(result.itemId){
      const id=result.itemId.replace(/^fish-/,""),def=COLLECTION_FISH[id],spot=fishSession?.spot;
      if(result.idempotentReplay||!def){endFish();return;}
      fishSession=null;pendingSpot=null;
      if(!usable()){endFish();onStatus("Caught "+def.name);return;}
      caught={id,def,spot,start:performance.now()};
      showFishState("caught","Catch secured!",def.name);fishRarity.textContent=bagText(def.rarity);fishRarity.dataset.rarity=def.rarity;
      return;
    }
    endFish();
  }
  fishButton.onclick=fishAtNearest;
  function update(args={}){
    if(Number.isFinite(args.worldTime))worldTime=args.worldTime;
    interior=Boolean(args.interior);
    const p=getPlayer(),now=performance.now();
    const allowed=Boolean(p&&!interior);
    root.visible=allowed;
    const birdTime=roomTime();
    for(const b of birds){
      const show=allowed&&active(b,worldTime)&&dist(p,b)<34;
      let rig=rigs.get(b.id);
      if(show&&!rig){rig=makeBird(b);rigs.set(b.id,rig);}
      if(!rig)continue;
      rig.mesh.visible=show;
      if(show){
        const pose=collectionBirdMotion(b,birdTime),beat=pose.stepPhase;
        rig.mesh.position.set(pose.x,pose.y+pose.hop,pose.z);rig.mesh.rotation.y=pose.heading;
        rig.body.position.y=pose.bob;rig.body.rotation.x=pose.peck*(rig.wader?.13:.30)+Math.sin(beat*2)*pose.gait*.035;
        rig.body.rotation.z=rig.song?0:Math.sin(beat)*pose.gait*.045;
        rig.head.rotation.x=pose.peck*(rig.wader?.48:.34)-Math.sin(beat*2)*pose.gait*.08;
        rig.head.rotation.y=(1-pose.gait)*.12*Math.sin(birdTime*.002+b.heading);
        for(const {leg,foot,side} of rig.legs){
          const swing=rig.song?Math.sin(beat*2)*.20:Math.sin(beat)*side*(rig.wader?.46:.58);
          leg.rotation.x=swing*pose.gait;foot.rotation.x=-leg.rotation.x*.75;
        }
        for(const {joint,side} of rig.wingJoints)joint.rotation.z=side*(pose.wing+pose.gait*.045*Math.sin(beat)+.10*Math.pow(Math.max(0,Math.sin(birdTime*.0008+b.heading)),8)*Math.sin(birdTime*.012));
      }
    }
    if(cameraOpen&&!usable())closeCamera();
    if(photoPending&&now>photoTimeout)photoResult({ok:false});
    if(fishPending&&now>fishTimeout)failFish("Fishing timed out");
    if(cameraOpen){
      selected=targetBird();
      overlay.classList.toggle("target",Boolean(selected));marker.hidden=!selected;
      capture.disabled=photoPending||!selected;
      copy.textContent=photoPending?"Capturing…":selected?"Bird in frame":"Find a bird · face the subject";
    }
    if(caught){
      if(!usable()||args.blocked||p.speed>.6||p.isJumping||now-caught.start>=FISH_TROPHY_MS){endFish();return;}
      presentation.celebrate(p,caught,now,getCamera());return;
    }
    if(noticeMode&&now>=noticeUntil){noticeMode=null;fishPanel.hidden=true;}
    if(fishSession){
      const spot=fishSession.spot;
      if(!usable()||args.blocked||dist(p,spot)>FISH_RANGE+.12||p.speed>.6||p.isJumping){endFish();return;}
      if(now>fishSession.expires&&!fishPending){failFish("The fish got away");return;}
      const ready=now>=fishSession.ready;
      if(fishPending){showFishState("reeling","Reeling in…","Hold tight");setMeter(1);}
      else if(ready){showFishState("ready","Fish on the line!","Reel in before it escapes");setMeter((fishSession.expires-now)/(fishSession.expires-fishSession.ready));}
      else{showFishState("casting",now-fishSession.started<720?"Casting…":"Fishing","Waiting for a bite…");setMeter((now-fishSession.started)/Math.max(1,fishSession.ready-fishSession.started));}
      presentation.casting(p,fishSession,now,fishPending);
    }
  }
  function dispose(){closeCamera();endFish();root.removeFromParent();presentation.dispose();for(const geo of [ellipsoid,box,cone,cylinder])geo.dispose();for(const mat of materials.values())mat.dispose();overlay.remove();fishPanel.remove();style.remove();rigs.clear();}
  return {sync,syncClock,update,openCamera,closeCamera,get cameraOpen(){return cameraOpen;},get fishing(){return Boolean(fishSession||fishPending||caught);},get fishingPrompt(){return fishSession&&!fishPending&&performance.now()>=fishSession.ready?"Reel in":fishSession||fishPending||caught?null:"Fish";},cancelFishing:endFish,capturePhoto,photoResult,nearFishingSpot,fishAtNearest,fishingResult,dispose};
}
