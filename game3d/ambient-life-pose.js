import * as THREE from "three";
import { TOWEL_SETTLE_SECONDS } from "../shared/ambient-towel.js";
import { ambientBenchPose, BENCH_SETTLE_SECONDS } from "../shared/ambient-bench.js";
import { createDockRoutineProp, updateDockRoutineProp } from "./ambient-dock-props.js";
import { makeIslandRoutineProp, updateIslandRoutinePose } from "./ambient-island-small-props.js";
import { ambientColoredBoxes } from "./ambient-colored-boxes.js";
import { applyAmbientBenchSeat } from "./ambient-bench-pose.js";
import { retainFurnitureFeet } from "./furniture-seat-pose.js";
import { createNpcFishingRod, settleNpcFishingLine } from "./npc-fishing-prop.js";
import { AMBIENT_ACTIVITY_BY_POSE } from "../shared/ambient-life-activities.js";

const lerp=(a,b,t)=>a+(b-a)*t;
const eased=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
const pulse=(seconds,period,start,end)=>{
  const x=seconds%period;
  return x>start&&x<end?Math.sin(Math.PI*(x-start)/(end-start))**2:0;
};

function box(group,coords,size,color){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshStandardMaterial({color,roughness:.87}));
  mesh.position.set(...coords);group.add(mesh);return mesh;
}

const tossStart=1.63,tossEnd=2.45;
const tossArm=t=>-.31-1.27*pulse(t,6,1.08,1.94)-1.03*pulse(t,6,2.08,2.9)-.86*pulse(t,6,2.8,5.1);
const wristPoint = new THREE.Vector3();
const wristFrame = new THREE.Quaternion(), rigFrame = new THREE.Quaternion();
function wristInRig(built,out){
  const {rightHandMount:wrist}=built.parts;
  wrist.localToWorld(out.set(0,.026,.039));
  return built.group.worldToLocal(out);
}

function item(built,id,addSceneryProp,role) {
  const root=new THREE.Group();
  root.name="AmbientProp:"+id;
  const right=built.parts.rightHandMount,left=built.parts.leftHandMount;
  switch(id){
    case "sunblock":
    case "swat":
    case "lunchbox":
      return makeIslandRoutineProp(id,built);
    case "sunbathe":
      if(role==="towel")return null; // The world already has the cloth mesh.
      root.add(ambientColoredBoxes([
        [0,-.048,.04,1.02,.016,2.69,"#e7cab0"],
        ...[-1.09,-.92,.96,1.13].map(z=>[0,-.036,z,1.02,.008,.078,"#db6557"]),
      ]));
      built.group.add(root);return root;
    case "fish":
      return addSceneryProp(built,"rod");
    case "seasnap":
      box(root,[0,0,.034],[.092,.139,.023],"#251b2d");
      box(root,[0,0,.049],[.073,.108,.009],"#5ea9ad");
      right.add(root);return root;
    case "shop":
      box(root,[0,-.095,.022],[.21,.26,.105],"#be8957");
      box(root,[0,-.144,.079],[.17,.026,.008],"#ddba7b");
      for(const x of [-.058,.058])box(root,[x,.055,.022],[.023,.071,.025],"#67422d");
      left.add(root);return root;
    case "pricecheck":
    case "haggle":{
      if(role==="consider")return null;
      root.add(ambientColoredBoxes([
        [0,.090,.073,.178,.237,.023,"#f4e9bc"],
        [0,.155,.087,.145,.043,.007,"#d75c56"],
        ...[.041,.073,.107].map(y=>[0,y,.087,.115,.010,.006,"#625544"]),
        [0,-.011,.087,.133,.013,.006,"#567f6d"],
      ]));
      right.add(root);return root;
    }
    case "snack":
    case "benchchat":
    case "breaktime":{
      const cup=new THREE.Mesh(new THREE.CylinderGeometry(.056,.046,.157,6),new THREE.MeshStandardMaterial({color:id==="snack"?"#dd7560":"#e2d0a7",roughness:.84}));
      cup.position.set(0,.066,.028);root.add(cup);
      const lid=new THREE.Mesh(new THREE.CylinderGeometry(.061,.061,.022,6),new THREE.MeshStandardMaterial({color:"#301f26",roughness:.8}));
      lid.position.set(0,.155,.028);root.add(lid);
      right.add(root);return root;
    }
    case "smoke": {
      // A tiny cigarette held in the right hand, with an ember and two
      // low-cost translucent wisps. Only active smoking poses create it.
      root.add(ambientColoredBoxes([
        [.022,.03,.06,.021,.021,.107,"#f1e9d5"],
        [.022,.03,.012,.022,.022,.035,"#ac7a4d"],
        [.022,.03,.118,.025,.025,.019,"#e66b36"],
      ]));
      const puffs=[];
      for(let i=0;i<2;i++){
        const puff=new THREE.Mesh(new THREE.BoxGeometry(.055,.055,.055),
          new THREE.MeshBasicMaterial({color:"#bfcbd2",transparent:true,opacity:0,depthWrite:false}));
        root.add(puff);puffs.push(puff);
      }
      root.userData.puffs=puffs;right.add(root);return root;
    }
    case "clipboard":
      root.add(ambientColoredBoxes([
        [0,.103,.088,.275,.35,.041,"#956947"],
        [0,.103,.109,.237,.298,.014,"#f7e5b5"],
        ...[.019,.077,.134].map(y=>[0,y,.118,.171,.012,.005,"#437477"]),
        [0,.267,.115,.103,.034,.022,"#e0be73"],
      ]));
      root.position.set(.046,.014,.072);
      left.add(root);return root;
    case "birdwatch":
      for(const x of [-.047,.047]){
        const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.036,.038,.104,6),new THREE.MeshStandardMaterial({color:"#4e5146",roughness:.85}));
        barrel.rotation.x=Math.PI/2;barrel.position.set(x,.057,.042);root.add(barrel);
        box(root,[x,.057,.099],[.047,.044,.009],"#6ea0a6");
      }
      box(root,[0,.055,.04],[.13,.029,.035],"#333c38");
      right.add(root);return root;
    case "baitcheck":
    case "netmend":
      return createDockRoutineProp(id,built);
    case "inspect":
    case "nightshift":
      box(root,[0,.025,.037],[.067,.07,.174],"#5b6155");
      box(root,[0,.025,.139],[.076,.08,.038],id==="nightshift"?"#fff3b1":"#c0b18e");
      right.add(root);return root;
    case "lantern":{
      box(root,[0,-.220,.027],[.217,.248,.190],"#4d504b");
      for(const [x,z,w,d] of [[0,.125,.175,.014],[0,-.071,.175,.014],[.111,.027,.014,.163],[-.111,.027,.014,.163]]){
        const pane=box(root,[x,-.219,z],[w,.161,d],"#ffdb8a");
        pane.material.emissive.set("#efb369");
        pane.material.emissiveIntensity=1.26;
      }
      const cap=box(root,[0,-.082,.027],[.158,.030,.144],"#c09959");
      cap.material.emissive.set("#9b5d2b");cap.material.emissiveIntensity=.27;
      for(const x of [-.073,.073])box(root,[x,-.024,.027],[.025,.141,.030],"#6b6b60");
      box(root,[0,.046,.027],[.168,.029,.032],"#6b6b60");
      right.add(root);return root;
    }
    case "coinflip": {
      if(role==="watch")return null;
      // Calibrate the small airborne arc to the actual closed-hand
      // anatomy of this preset, including body scale. No visible coin
      // should first appear in midair or sit well beyond the catching hand.
      const rightArm=built.parts.rightArmPivot;
      built.setPose("idle",0);
      rightArm.rotation.set(tossArm(tossStart),.21,-.25);
      const from=wristInRig(built,new THREE.Vector3());
      rightArm.rotation.set(tossArm(tossEnd),.21,-.25);
      const to=wristInRig(built,new THREE.Vector3());
      root.userData.flight={from,to};
      const coin=new THREE.Mesh(new THREE.CylinderGeometry(.070,.070,.022,8),
        new THREE.MeshStandardMaterial({color:"#ffc855",metalness:.14,roughness:.64,emissive:"#9c4f0c",emissiveIntensity:.23}));
      root.add(coin);built.group.add(root);return root;
    }
    default:return null;
  }
}

export function clearAmbientLifePose(entry) {
  if(!entry.ambient)return;
  const prop=entry.ambient.prop;
  if(prop){
    prop.removeFromParent();
    prop.traverse(child=>{child.geometry?.dispose();child.material?.dispose();});
  }
  entry.ambient=null;
}

export function applyAmbientLifePose(entry,npc,addSceneryProp=createNpcFishingRod,fixtureY,benchEdge) {
  const activity=AMBIENT_ACTIVITY_BY_POSE[npc.pose];
  if(!activity){clearAmbientLifePose(entry);return false;}
  const {id}=activity,built=entry.built;
  const role=npc.pose.split(".")[1];
  const actualTowel=role==="towel";
  if(entry.ambient?.id!==id||entry.ambient.actualTowel!==actualTowel){
    clearAmbientLifePose(entry);
    entry.ambient={id,actualTowel,prop:item(built,id,addSceneryProp,role)};
  }
  const age=Number.isFinite(npc.animPhase)?npc.animPhase:0;
  if(age>=0)entry.ambient.lastPhase=age;
  const t=age<0?(entry.ambient.lastPhase??.6):age;
  const usesBench=ambientBenchPose(npc.pose);
  const amount=eased(Math.abs(age)/(usesBench?BENCH_SETTLE_SECONDS:id==="sunbathe"?TOWEL_SETTLE_SECONDS:.48));
  const {bodyPivot:h,headPivot:head,leftArmPivot:l,rightArmPivot:r,leftLegPivot:ll,rightLegPivot:rl,hipY}=built.parts;
  const prop=entry.ambient.prop;
  if(prop)prop.visible=amount>.17;
  if(role==="exit"){
    built.setPose("walk",age);
    built.parts.leftArmPivot.rotation.x=-.16+.17*Math.sin(age);
    built.parts.leftArmPivot.rotation.z=.18;
    if(prop)prop.visible=true;
    return true;
  }
  built.setPose(id==="fish"?"fish":"idle",t);
  const seated=usesBench&&applyAmbientBenchSeat(built,fixtureY,amount,benchEdge);
  const sway=Math.sin(t*2.2), other=Math.sin(t*1.17);
  const arm=(a,x,y=0,z=0)=>a.rotation.set(x*amount,y*amount,z*amount);
  switch(id){
    case "sunblock":
    case "swat":
    case "lunchbox":{
      updateIslandRoutinePose(id,built,prop,t,amount);
      break;
    }
    case "sunbathe":{
      // Half-second physical settle and rise. Rotate the modular body
      // as one hinge; head, torso and boots stay above the towel.
      const angle=-Math.PI/2*amount;
      h.rotation.x=angle;
      const restHip=(built.config.body==="woman"||built.config.body==="glam")?.329:.28;
      h.position.y=Math.max(restHip+.007*sway,hipY*Math.cos(angle)+.038*amount);
      if(actualTowel&&Number.isFinite(fixtureY)){
        const scale=built.group.scale.y;
        const actualSurface=(fixtureY-built.group.position.y)/scale;
        // Own towels top out at local y=-.032. Match that same contact
        // relationship on the authored cloth, including its true scale.
        h.position.y+=amount*Math.max(-.04,Math.min(.24,actualSurface+.032));
      }
      h.rotation.z=.018*other*amount;
      head.rotation.set(.084*amount,.09*other*amount,0);
      arm(l,-.12,0,.31);arm(r,.10,0,-.28);
      ll.rotation.x=.04*amount;rl.rotation.x=-.08*amount;
      ll.rotation.z=.11*amount;rl.rotation.z=-.09*amount;
      break;
    }
    case "stretch":{
      const side=other<0?-1:1, hold=.81+.19*Math.cos(t*1.6);
      arm(l,-2.74*hold,.11,.28);arm(r,-2.66*hold,-.11,-.25);
      h.rotation.z=side*.15*hold*amount;h.rotation.x=.06*sway*amount;
      head.rotation.x=-.15*amount;break;
    }
    case "seasnap":{
      const frame=pulse(t,7,.32,2.95), review=pulse(t,7,3.05,4.9), retake=pulse(t,7,4.85,6.65);
      const take=Math.max(frame,retake);
      arm(r,-.72-1.28*take-.4*review,.17*retake,-.13-.28*retake);
      arm(l,-.17-.64*review,-.2,.16);
      head.rotation.set((-.13*take+.39*review)*amount,.24*other*amount,(-.07-.22*retake)*amount);
      h.rotation.z=.14*retake*amount;break;
    }
    case "shop":{
      const squint=pulse(t,8,.58,2.95), read=pulse(t,8,2.25,5.35), nope=pulse(t,8,5.25,7.9);
      arm(l,-.16-.13*nope,.03,.12+.22*nope);
      arm(r,-.2-1.19*read-.45*nope,.37*read,-.17-.28*nope);
      head.rotation.set((.33*squint-.16*read)*amount,(.22*other+.35*nope*Math.sin(t*7.5))*amount,.08*nope*amount);
      h.rotation.x=(.18*squint-.055*nope)*amount;break;
    }
    case "pricecheck":
    case "haggle":{
      const beat=t%9;
      const compare=pulse(beat,9,.30,2.62);
      const point=pulse(beat,9,2.2,4.86);
      const disbelief=pulse(beat,9,4.51,7.51);
      if(role==="consider"){
        arm(l,-.24-.57*point,-.42*point,.24+.39*disbelief);
        arm(r,-.27-.57*disbelief,.07,-.20-.30*disbelief);
        head.rotation.set((.34*point-.16*disbelief)*amount,.28*Math.sin(beat*8)*disbelief*amount,.16*compare*amount);
        h.rotation.x=(.20*point-.06*disbelief)*amount;
      }else{
        arm(r,-.75-.60*compare-.55*point+.32*disbelief,.20*point,-.16-.26*disbelief);
        arm(l,-.22-.61*point-.61*disbelief,-.23,.15+.30*disbelief);
        head.rotation.set((.34*compare-.17*disbelief-(id==="pricecheck"?.24*point:0))*amount,-.14*point*amount,.12*disbelief*amount);
        h.rotation.z=.075*point*amount;
      }
      break;
    }
    case "snack":
    case "breaktime":{
      const sip=pulse(t,5.8,.8,3.6);
      arm(r,seated?-.42-.88*sip:-.62-1.37*sip,.19*sip,-.09);
      arm(l,-.18,0,.14);head.rotation.x=(-.16*sip+.07*other)*amount;
      if(seated)built.parts.rightElbow.rotation.x=(-.31-1.13*sip)*amount;
      h.rotation.z=.055*amount;break;
    }
    case "benchchat":{
      const inward=role==="right"?-1:1, turn=t+(inward<0?4.3:0);
      const talk=pulse(turn,8.6,.12,3.76);
      const sip=pulse(turn,8.6,5.12,7.47);
      const chuckle=pulse(turn,8.6,4.04,5.06);
      arm(l,-.27-.52*talk,-.17,.25+.14*talk);
      arm(r,-.34-.87*sip,.17,-.21);
      if(seated){
        built.parts.leftElbow.rotation.x=(-.62-.48*talk)*amount;
        built.parts.rightElbow.rotation.x=(-.43-1.12*sip)*amount;
      }
      head.rotation.set((-.14*sip+.22*Math.sin(t*7.4)*chuckle)*amount,inward*(.32+.31*talk)*amount,-.16*chuckle*amount);
      h.rotation.z=-inward*.045*talk*amount;
      break;
    }
    case "smoke":{
      const inhale=pulse(t,8.8,1.1,4.0), exhale=pulse(t,8.8,4.1,6.8);
      arm(r,-.34-1.03*inhale,.22*inhale,-.13-.16*inhale);
      arm(l,-.12,.04,.15);head.rotation.x=(-.11*inhale+.07*other)*amount;
      if(built.parts.rightElbow)built.parts.rightElbow.rotation.x=(-.25-.98*inhale)*amount;
      if(prop?.userData.puffs)for(const [i,puff] of prop.userData.puffs.entries()){
        const age=Math.max(0,Math.min(1,(t%8.8-4.1-i*.38)/2.7));
        puff.position.set(.022+age*.08,.03+age*.25,.13+age*.06);
        puff.scale.setScalar(.7+age*1.6);puff.material.opacity=exhale*(1-age)*.29;
      }
      break;
    }
    case "gossip":{
      if(role==="listen"){
        const react=pulse(t,4.9,2.1,4.2);
        arm(r,-.25-.36*react,.14,-.16);arm(l,-.40,-.18,.16);
        head.rotation.set(.20*Math.sin(t*7.1)*react*amount,.09*other*amount,.14*amount);
        h.rotation.x=.06*amount;break;
      }
      const talk=pulse(t,4.9,.1,4.75), point=Math.sin(t*5);
      arm(r,-.26-(.79+.20*point)*talk,.23*talk,-.10-.2*talk);
      arm(l,-.18-.52*talk,-.12,.12+.20*talk);
      head.rotation.set(.16*Math.sin(t*6.4)*talk*amount,.12*other*amount,.16*talk*amount);
      h.rotation.z=.07*other*amount;break;
    }
    case "grumble":{
      if(role==="listen"){
        const sigh=pulse(t,4.9,2.8,4.7);
        arm(r,-.71,.25,-.1);arm(l,-.74,-.25,.1);
        head.rotation.set((.22*sigh-.11)*amount,.28*sigh*amount,-.10*amount);
        h.rotation.z=-.08*sigh*amount;break;
      }
      const rant=pulse(t,4.9,.25,4.5);
      arm(r,-.18-1.08*rant,.18,-.25-.31*rant);
      arm(l,-.16-1.02*rant,-.16,.25+.26*rant);
      head.rotation.set(.14*sway*amount,.21*other*amount,.05*rant*amount);
      h.rotation.x=.17*rant*amount;h.rotation.z=.07*other*amount;break;
    }
    case "danceoff":{
      const beat=Math.sin(t*6.9), kick=Math.cos(t*6.9);
      arm(l,-1.68+.66*beat,-.16,.41);arm(r,-1.68-.61*beat,.19,-.45);
      h.rotation.z=.16*kick*amount;h.rotation.y=.28*beat*amount;
      h.position.y=hipY+.12*Math.abs(beat)*amount;
      ll.rotation.x=.38*beat*amount;rl.rotation.x=-.38*beat*amount;
      head.rotation.x=.17*kick*amount;break;
    }
    case "fish":{
      // Familiar fishing grip plus short intermittent tugs; no spawned
      // catch, hook, or earnable items.
      const tug=pulse(t,7.9,2.2,4.2);
      r.rotation.x=lerp(0,r.rotation.x-.35*tug,amount);
      l.rotation.x=lerp(0,l.rotation.x-.23*tug,amount);
      h.rotation.x=-.06*tug*amount;
      if(prop?.visible)settleNpcFishingLine(prop,built,t,tug,npc.previewWaterY);
      break;
    }
    case "birdwatch":{
      const up=.6+.4*pulse(t,7,.3,4.7);
      arm(r,-1.17-.89*up,.03,-.11);arm(l,-1.19-.88*up,-.18,.15);
      head.rotation.set((-.12+.1*sway)*amount,.32*other*amount,.03*amount);break;
    }
    case "baitcheck":{
      const lid=pulse(t,6.7,.55,4.66), sniff=pulse(t,6.7,2.27,3.74), nope=pulse(t,6.7,3.42,5.02);
      arm(l,-.71-.48*lid,-.1,-.10);arm(r,-.36-.76*lid,.21,.10+.28*nope);
      head.rotation.set((.44*sniff-.40*nope)*amount,.35*nope*amount,.08*other*amount);
      h.rotation.x=(.18*sniff-.13*nope)*amount;
      updateDockRoutineProp(id,prop,built,lid*amount);
      break;
    }
    case "netmend":{
      const tug=pulse(t,5.6,1,4.20), finish=pulse(t,5.6,4.02,5.36);
      arm(l,-.86-.15*finish,-.08,-.15);arm(r,-.96-.43*tug,.28,.17-.54*tug);
      head.rotation.set((.27+.11*finish)*amount,.17*other*amount,.07*finish*amount);
      h.rotation.z=-.06*tug*amount;
      updateDockRoutineProp(id,prop,built,tug*amount);
      break;
    }
    case "clipboard":{
      const note=pulse(t,4.2,.7,3.4);
      arm(l,-1.15,-.13,-.28);
      arm(r,-.54-.74*note,.16,.24+.25*note);
      head.rotation.set((.37-.17*other)*amount,.22*other*amount,.05*amount);break;
    }
    case "doze":{
      const nod=pulse(t,8,.5,5.05), snap=pulse(t,8,5,5.8);
      if(seated){
        arm(l,-.26,-.06,.07);arm(r,-.24,.08,-.07);
        built.parts.leftElbow.rotation.x=built.parts.rightElbow.rotation.x=-.43*amount;
      }else{arm(l,-.63,-.41,.24);arm(r,-.59,.37,-.16);}
      head.rotation.set((.68*nod-.39*snap)*amount,.10*other*amount,.13*nod*amount);
      h.rotation.x=.16*nod*amount;h.rotation.z=(.05+.09*nod)*amount;
      break;
    }
    case "coinflip":{
      const seconds=t%6, focus=pulse(t,6,1,4.8);
      if(role==="watch"){
        const sky=pulse(t,6,1.32,2.79), react=pulse(t,6,3.27,5.24);
        arm(r,-.26-.81*sky-.43*react,.37,-.23);arm(l,-.31-.56*react,-.23,.30);
        head.rotation.set((.17*focus-.63*sky)*amount,.10*react*amount,-.17*focus*amount);
        h.rotation.x=(.17*focus-.18*sky)*amount;
      }else{
        const throwUp=pulse(t,6,1.08,1.94), show=pulse(t,6,2.8,5.1);
        arm(r,tossArm(t),.21,-.25);arm(l,-.18-.42*show,-.33,.17);
        head.rotation.set((.22*show-.33*throwUp)*amount,.1*other*amount,0);
        if(prop){
          const inAir=seconds>=tossStart&&seconds<tossEnd;
          const flight=(seconds-tossStart)/(tossEnd-tossStart);
          prop.visible=amount>.6&&seconds>=.95&&seconds<5.04;
          if(inAir){
            const {from,to}=prop.userData.flight;
            prop.position.lerpVectors(from,to,flight);
            prop.position.y+=1.20*4*flight*(1-flight);
            prop.rotation.set(flight*6*Math.PI,.17,flight*.5);
          }else if(prop.visible){
            prop.position.copy(wristInRig(built,wristPoint));
            prop.rotation.set(Math.PI/2,0,0);
          }
        }
      }
      if(role==="watch"&&prop)prop.visible=false;
      break;
    }
    case "lantern":{
      const peek=pulse(t,8,1.7,6.5), bug=pulse(t,8,5.9,7.55);
      arm(r,-.75-1.29*peek,.19*peek,-.20);
      arm(l,-.20-(.84+.39*Math.sin(t*14))*bug,-.26,.21+.17*bug);
      head.rotation.set((-.09*peek+.15*bug)*amount,.48*other*peek*amount,.06*amount);
      if(prop?.visible){
        // The handle follows the wrist, but a hanging lantern remains
        // upright as the actor lifts it and looks over the water.
        built.parts.rightHandMount.getWorldQuaternion(wristFrame);
        built.group.getWorldQuaternion(rigFrame);
        prop.quaternion.copy(wristFrame.invert().multiply(rigFrame));
      }
      break;
    }
    case "nightshift":{
      const check=pulse(t,7,.44,4.6), wake=pulse(t,7,4.55,6.4);
      arm(r,-.28-1.15*check,.47*Math.sin(t*1.2)*check,-.18);
      arm(l,-.3-.71*wake,-.22,.17);
      head.rotation.set((.17*check-.14*wake)*amount,.42*other*check*amount,.08*amount);
      h.rotation.x=.11*check*amount;break;
    }
    case "inspect":{
      const check=pulse(t,5.4,.5,3.65);
      arm(l,-.25,0,.17);arm(r,-.67-.47*check,.16,-.14);
      h.rotation.x=.23*check*amount;head.rotation.x=.32*check*amount;
      ll.rotation.x=-.14*check*amount;rl.rotation.x=-.14*check*amount;break;
    }
    case "lookwater":{
      const shade=pulse(t,7,2,5.3);
      arm(r,-2.13*shade,.07,-.11);arm(l,-.15,-.1,.12);
      head.rotation.set(-.09*shade*amount,.30*other*amount,.02*amount);break;
    }
  }
  if(seated)retainFurnitureFeet(built.parts);
  return true;
}
