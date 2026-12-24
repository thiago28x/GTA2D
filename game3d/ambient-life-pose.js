import * as THREE from "three";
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

function item(built,id,addSceneryProp) {
  const root=new THREE.Group();
  root.name="AmbientProp:"+id;
  const right=built.parts.rightHandMount,left=built.parts.leftHandMount;
  switch(id){
    case "sunbathe":
      box(root,[0,-.048,.04],[1.02,.016,2.69],"#e7cab0");
      for(const z of [-1.09,-.92,.96,1.13])box(root,[0,-.036,z],[1.02,.008,.078],"#db6557");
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
    case "snack":
    case "breaktime":{
      const cup=new THREE.Mesh(new THREE.CylinderGeometry(.056,.046,.157,6),new THREE.MeshStandardMaterial({color:id==="snack"?"#dd7560":"#e2d0a7",roughness:.84}));
      cup.position.set(0,.066,.028);root.add(cup);
      const lid=new THREE.Mesh(new THREE.CylinderGeometry(.061,.061,.022,6),new THREE.MeshStandardMaterial({color:"#301f26",roughness:.8}));
      lid.position.set(0,.155,.028);root.add(lid);
      right.add(root);return root;
    }
    case "clipboard":
      box(root,[0,.06,.042],[.182,.251,.029],"#875742");
      box(root,[0,.06,.062],[.153,.202,.013],"#e5d7b9");
      for(const y of [.01,.052,.09])box(root,[0,y,.071],[.111,.008,.004],"#638682");
      box(root,[0,.174,.071],[.071,.025,.014],"#b3aa94");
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
    case "netmend": {
      const bound=new THREE.Mesh(new THREE.TorusGeometry(.074,.025,4,9),new THREE.MeshStandardMaterial({color:(id==="baitcheck"?"#bd8f56":"#afbc97"),roughness:.93}));
      bound.position.set(0,0,.04);root.add(bound);
      left.add(root);return root;
    }
    case "inspect":
    case "nightshift":
      box(root,[0,.025,.037],[.067,.07,.174],"#5b6155");
      box(root,[0,.025,.139],[.076,.08,.038],id==="nightshift"?"#fff3b1":"#c0b18e");
      right.add(root);return root;
    case "coinflip": {
      const coin=new THREE.Mesh(new THREE.CylinderGeometry(.059,.059,.019,8),
        new THREE.MeshStandardMaterial({color:"#ffc855",metalness:.27,roughness:.64}));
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

export function applyAmbientLifePose(entry,npc,addSceneryProp) {
  const activity=AMBIENT_ACTIVITY_BY_POSE[npc.pose];
  if(!activity){clearAmbientLifePose(entry);return false;}
  const {id}=activity,built=entry.built;
  const role=npc.pose.split(".")[1];
  if(entry.ambient?.id!==id){
    clearAmbientLifePose(entry);
    entry.ambient={id,prop:item(built,id,addSceneryProp)};
  }
  const age=Number.isFinite(npc.animPhase)?npc.animPhase:0;
  if(age>=0)entry.ambient.lastPhase=age;
  const t=age<0?(entry.ambient.lastPhase??.6):age;
  const amount=eased(Math.abs(age)/(id==="sunbathe"?.78:.48));
  const {bodyPivot:h,headPivot:head,leftArmPivot:l,rightArmPivot:r,leftLegPivot:ll,rightLegPivot:rl,hipY}=built.parts;
  const prop=entry.ambient.prop;
  if(prop)prop.visible=amount>.17;
  built.setPose(id==="fish"?"fish":"idle",t);
  const sway=Math.sin(t*2.2), other=Math.sin(t*1.17);
  const arm=(a,x,y=0,z=0)=>a.rotation.set(x*amount,y*amount,z*amount);
  switch(id){
    case "sunbathe":{
      // Half-second physical settle and rise. Rotate the modular body
      // as one hinge; head, torso and boots stay above the towel.
      const angle=-Math.PI/2*amount;
      h.rotation.x=angle;
      h.position.y=Math.max(.28+.011*sway,hipY*Math.cos(angle)+.038*amount);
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
    case "snack":
    case "breaktime":{
      const sip=pulse(t,5.8,.8,3.6);
      arm(r,-.62-1.37*sip,.19*sip,-.09);
      arm(l,-.18,0,.14);head.rotation.x=(-.16*sip+.07*other)*amount;
      h.rotation.z=.055*amount;break;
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
      break;
    }
    case "birdwatch":{
      const up=.6+.4*pulse(t,7,.3,4.7);
      arm(r,-1.17-.89*up,.03,-.11);arm(l,-1.19-.88*up,-.18,.15);
      head.rotation.set((-.12+.1*sway)*amount,.32*other*amount,.03*amount);break;
    }
    case "baitcheck":
    case "netmend":{
      const pull=pulse(t,4.2,.5,3.65);
      arm(l,-1.03-.19*pull,-.16,.12);
      arm(r,-.96-.31*pull,.35+.30*sway,-.09);
      h.rotation.x=.12*pull*amount; head.rotation.x=(.25+.12*pull)*amount;break;
    }
    case "clipboard":{
      const note=pulse(t,4.2,.7,3.4);
      arm(l,-1.16,-.22,.16);
      arm(r,-.46-.88*note,.43*note,-.15);
      head.rotation.set((.37-.17*other)*amount,.22*other*amount,.05*amount);break;
    }
    case "doze":{
      const nod=pulse(t,8,.5,5.05), snap=pulse(t,8,5,5.8);
      arm(l,-.63,-.41,.24);arm(r,-.59,.37,-.16);
      head.rotation.set((.68*nod-.39*snap)*amount,.10*other*amount,.13*nod*amount);
      h.rotation.x=.16*nod*amount;h.rotation.z=(.05+.09*nod)*amount;
      break;
    }
    case "coinflip":{
      const seconds=t%6, focus=pulse(t,6,1,4.8);
      if(role==="watch"){
        arm(r,-.17-.65*pulse(t,6,3.65,5.25),.32,-.28);arm(l,-.61,-.16,.18);
        head.rotation.set((.12*focus-.28*pulse(t,6,1.4,2.2))*amount,0,-.15*focus*amount);
        h.rotation.x=.16*focus*amount;
      }else{
        const throwUp=pulse(t,6,1.08,1.94), catchIt=pulse(t,6,2.08,2.9), show=pulse(t,6,2.8,5.1);
        arm(r,-.31-1.27*throwUp-1.03*catchIt-.86*show,.21,-.25);arm(l,-.18-.42*show,-.33,.17);
        head.rotation.set((.22*show-.33*throwUp)*amount,.1*other*amount,0);
        if(prop){
          const flight=Math.max(0,Math.min(1,(seconds-1.61)/.83));
          prop.visible=amount>.6&&seconds>=1.61&&seconds<2.44;
          prop.position.set(-.35,hipY+1.18+.88*4*flight*(1-flight),.22+.40*flight);
          prop.rotation.set(flight*7*Math.PI,.17,flight*2);
        }
      }
      if(role==="watch"&&prop)prop.visible=false;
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
  return true;
}
