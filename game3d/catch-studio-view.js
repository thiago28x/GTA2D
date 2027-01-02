import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { CATCH_PLANE } from "../shared/catch-day-studio.js";
import { resolveMissionNpc } from "../shared/npc-registry.js";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";
import { openPassengerSeat } from "../shared/rider-config.js";
import { buildWorldNpc } from "./world-npc-look.js";
import { crateMesh } from "./mission-world.js";
import { evaluateOceanWave } from "./water-waves.js";

export function createCatchStudioView({scene,vehicleById,camera}) {
  let layer=null,plane=null,actor=null,ring=null,marker=null,crate=null,stowed=[],hud=null,objective=null,radio=null,bubble=null;
  let state=null,elapsed=0,speechUntil=0,lineId=null,lastLabel=null,firstPose=true;
  const seatPoint=new THREE.Vector3(),hand=new THREE.Vector3(),onScreen=new THREE.Vector3();
  const wave={h:0,dhdx:0,dhdz:0,dhdt:0};
  const setText=(e,text)=>{if(e.textContent!==text)e.textContent=text;};
  function build(){
    const style=document.createElement("style");
    style.textContent=`
      .catch-studio-hud{position:fixed;z-index:60;top:14px;left:50%;transform:translateX(-50%);max-width:min(330px,55vw);display:grid;gap:5px;pointer-events:none}
      .catch-studio-hud strong,.catch-studio-radio,.catch-studio-bubble{padding:6px 9px;background:#102731ee;border:1px solid #8bdcc8;color:#ecfff6;font:700 12px/1.35 system-ui;box-shadow:0 2px 0 #0211198a}
      .catch-studio-hud strong{white-space:normal;text-align:center}
      .catch-studio-radio{background:#202b49e8;border-color:#a8bfff}
      .catch-studio-bubble{position:fixed;z-index:60;max-width:200px;transform:translate(-50%,-100%);text-align:center;pointer-events:none}
      .catch-studio-bubble[hidden],.catch-studio-radio[hidden],.catch-studio-hud[hidden],body.catch-studio-active .dockside-replay-pill{display:none}`;
    document.head.append(style);
    hud=document.createElement("div");hud.className="catch-studio-hud";
    objective=document.createElement("strong");
    radio=document.createElement("span");radio.className="catch-studio-radio";radio.hidden=true;
    bubble=document.createElement("div");bubble.className="catch-studio-bubble";bubble.hidden=true;
    hud.append(objective,radio);document.body.append(hud,bubble);
    layer=new THREE.Group();layer.name="Catch of the Day Studio";
    plane=buildCar(CATCH_PLANE,{forwardAxis:"z",color:0xffcc80});
    actor=buildWorldNpc(resolveMissionNpc({npcId:"luana-caminos"}).presetId,{articulated:true});
    crate=crateMesh(.66);
    stowed=Array.from({length:3},()=>crateMesh(.44));
    ring=new THREE.Mesh(new THREE.RingGeometry(.92,1,32),
      new THREE.MeshBasicMaterial({color:0x83ffcb,side:THREE.DoubleSide,transparent:true,opacity:.83,depthWrite:false,toneMapped:false}));
    ring.rotation.x=-Math.PI/2;
    marker=new THREE.Mesh(new THREE.ConeGeometry(.34,.58,4),ring.material);
    marker.rotation.z=Math.PI;
    layer.add(plane.group,actor.group,crate,ring,marker,...stowed);
    scene.add(layer);
  }
  function receive(next) {
    document.body.classList.toggle("catch-studio-active",Boolean(next));
    if(!next){
      state=null;
      if(layer){layer.visible=false;hud.hidden=true;bubble.hidden=true;}
      return;
    }
    if(!layer)build();
    const changed=state?.id!==next.id;
    if(changed||state?.stepIndex!==next.stepIndex)firstPose=true;
    state=next;elapsed=0;
    layer.visible=true;hud.hidden=false;
    if(changed){lineId=null;speechUntil=0;radio.hidden=bubble.hidden=true;}
    if(next.line&&lineId!==next.line.serial){
      lineId=next.line.serial;speechUntil=performance.now()+4200;
      if(next.line.speaker==="travis-philips") {
        setText(radio,"TRAVIS · RADIO  "+next.line.text); radio.hidden=false;bubble.hidden=true;
      } else {
        setText(bubble,next.line.text);radio.hidden=true;
      }
    }
    const label=next.status==="succeeded"?"Catch of the Day complete":
      next.status==="abandoned"?"Run abandoned":next.status==="failed"?next.phase:next.phase;
    const amount=next.cargo+" / 3 parcels";
    if(label!==lastLabel||objective.dataset.cargo!==amount){
      lastLabel=label;objective.dataset.cargo=amount;setText(objective,label+" · "+amount);
    }
  }
  function update(dt,now,waveTime,visible) {
    if(!state||!layer)return;
    const s=state;
    elapsed+=dt;
    layer.visible=visible&&s.status!=="abandoned";
    if(!visible){bubble.hidden=true;return;}
    const lerp=Math.min(1,dt*9);
    const v=vehicleById(s.boatId),p=s.plane;
    if(p){
      const g=plane.group;
      g.visible=s.status!=="abandoned";
      const forecast=p.done&&s.aboard?Math.min(.28,elapsed)*19:0;
      const x=p.x+Math.sin(p.heading)*forecast,z=p.z+Math.cos(p.heading)*forecast;
      if(firstPose){g.position.set(x,p.altitude+OCEAN_SURFACE_Y,z);g.rotation.y=p.heading;}
      else {
        g.position.x+=(x-g.position.x)*lerp;g.position.z+=(z-g.position.z)*lerp;
        g.position.y+=(p.altitude+OCEAN_SURFACE_Y-g.position.y)*lerp;
        const turn=Math.atan2(Math.sin(p.heading-g.rotation.y),Math.cos(p.heading-g.rotation.y));
        g.rotation.y+=turn*lerp;
        g.rotation.z=Math.max(-.28,Math.min(.28,turn*.32));
      }
      firstPose=false;
      if(plane.propeller)plane.propeller.rotation.x+=dt*30;
    }
    const q=s.parcel,t= q?Math.min(1,(q.age+(s.aboard?elapsed:0))/q.fall):0;
    const progress=q&&q.pickup>0?Math.min(1,q.pickup+elapsed/.65):0;
    const actorGroup=actor.group;
    actorGroup.visible=Boolean(v)&&s.status!=="failed";
    if(v){
      const seat=openPassengerSeat(v);
      const body=v.bodyGroup;
      if(seat){
        if(body)body.localToWorld(seatPoint.set(seat.x,seat.y,seat.z));
        else v.group.localToWorld(seatPoint.set(-seat.z,seat.y,seat.x));
        actorGroup.position.copy(seatPoint);
        actorGroup.rotation.order="YXZ";
        actorGroup.rotation.set(-(v.suspension?.pitch||0)+(v.wavePitch||0),v.heading,
          -(v.suspension?.roll||0)+(v.waveRoll||0));
        actor.setPose("sit_companion",now*.001);
        const reach=Math.sin(progress*Math.PI);
        if(progress>0){
          actor.parts.bodyPivot.rotation.z+=reach*.54;
          actor.parts.rightArmPivot.rotation.z-=reach*.94;
          actor.parts.rightArmPivot.rotation.x-=reach*.36;
          if(actor.parts.rightElbow)actor.parts.rightElbow.rotation.x-=progress*.46;
        }
        for(let i=0;i<stowed.length;i++){
          const prop=stowed[i];
          prop.visible=i<s.cargo;
          if(prop.visible){
            if(body)body.localToWorld(prop.position.set(-.78,.79+(i===2?.31:0),i===1?-.3:.19));
            else v.group.localToWorld(prop.position.set(i===1?.3:-.19,.79+(i===2?.31:0),-.78));
            prop.rotation.y=v.heading;
          }
        }
      }
    } else for(const prop of stowed)prop.visible=false;
    crate.visible=Boolean(q)&&s.status==="active";
    if(q){
      const floatY=OCEAN_SURFACE_Y+evaluateOceanWave(q.x,q.z,waveTime,1,wave).h+.22;
      const w=t*t;
      crate.position.set(q.release.x+(q.x-q.release.x)*t,
        (q.release.altitude+OCEAN_SURFACE_Y)*(1-w)+floatY*w,q.release.z+(q.z-q.release.z)*t);
      crate.rotation.set((1-t)*2.5,t<1?t*4:Math.sin(now*.002)*.18, (1-t)*.85);
      if(progress>0&&actorGroup.visible){
        actor.parts.rightHandMount.getWorldPosition(hand);
        crate.position.lerp(hand,progress);
      }
    }
    const target=s.target;
    marker.visible=ring.visible=Boolean(target)&&s.status==="active";
    if(target){
      const radius=q&&q.age>=q.fall?q.radius:Math.min(target.radius??2,3);
      ring.position.set(target.x,OCEAN_SURFACE_Y+.72,target.z);
      marker.position.set(target.x,OCEAN_SURFACE_Y+1.15+Math.sin(now*.004)*.14,target.z);
      ring.scale.set(radius,radius,1);
      ring.material.opacity=.55+.28*Math.sin(now*.004);
    }
    radio.hidden=now>speechUntil||s.line?.speaker!=="travis-philips";
    bubble.hidden=now>speechUntil||s.line?.speaker!=="luana-caminos"||!actorGroup.visible;
    if(!bubble.hidden){
      const cam=camera();
      onScreen.copy(actorGroup.position);onScreen.y+=.98;onScreen.project(cam);
      if(Math.max(Math.abs(onScreen.x),Math.abs(onScreen.y))>1||Math.abs(onScreen.z)>1)bubble.hidden=true;
      else {
        bubble.style.left=(onScreen.x*.5+.5)*100+"%";
        bubble.style.top=(.5-onScreen.y*.5)*100+"%";
      }
    }
  }
  return {receive,update,get active(){return Boolean(state);}};
}
