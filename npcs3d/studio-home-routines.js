import * as THREE from "three";
import {applyHomeActivityPose,clearHomeAccessories} from "../game3d/home-activity-pose.js";
import {buildHomeInterior} from "../game3d/home-interior.js";
import {interiorRoom} from "../shared/interiors.js";
import {HOME_ACTIONS,homeFurnitureSites,homeFixtureId} from "../shared/home-routines.js";
import {currentLanguage,makeUiTranslator} from "../shared/ui-locale.js";

const translate=makeUiTranslator([
  ["Home life (visual preview)","Em casa (prévia visual)","Vida en casa (vista previa)","Vita in casa (anteprima)"],
  ["Open fridge and sip","Abrir a geladeira e beber","Abrir la nevera y beber","Apri il frigo e bevi"],
  ["Stir at the stove","Mexer a panela no fogão","Remover la olla","Mescola ai fornelli"],
  ["Turn a page","Virar a página","Pasar la página","Gira la pagina"],
  ["Put the TV on","Ligar a TV","Encender la tele","Accendi la TV"],
  ["Settle onto the couch","Relaxar no sofá","Acomodarse en el sofá","Accomodati sul divano"],
  ["Lie down for a nap","Deitar para uma soneca","Tumbarse a dormir","Sdraiati per un pisolino"],
  ["Look through the wardrobe","Olhar o guarda-roupa","Revisar el armario","Guarda nel guardaroba"],
  ["Take a shower","Tomar banho","Ducharse","Fai la doccia"],
  ["Bathroom break","Usar o banheiro","Ir al baño","Pausa in bagno"],
  ["Wash face","Lavar o rosto","Lavarse la cara","Lavati il viso"],
  ["Water the plant","Regar a planta","Regar la planta","Annaffia la pianta"],
  ["Wipe the table","Limpar a mesa","Limpiar la mesa","Pulisci il tavolo"],
]);
export const HOME_STUDIO_CLIPS=[
  ["fridge","trailer_gulfstream","Open fridge and sip",5],
  ["cook","kingfisher_split","Stir at the stove",7.6],
  ["read","trailer_gulfstream","Turn a page",6],
  ["watch","biscayne_l_wing","Put the TV on",7.1],
  ["relax","palm_bend_garage_house","Settle onto the couch",6.3],
  ["wipe","palm_bend_garage_house","Wipe the table",5.7],
  ["sleep","palm_bend_garage_house","Lie down for a nap",8],
  ["wardrobe","kingfisher_split","Look through the wardrobe",7],
  ["shower","palm_bend_garage_house","Take a shower",7],
  ["toilet","kingfisher_split","Bathroom break",5],
  ["washFace","palm_bend_garage_house","Wash face",7],
  ["water","kingfisher_split","Water the plant",6],
].map(([routine,type,label,duration])=>Object.freeze({id:"home:"+routine,homePreview:true,routine,type,label,duration}));
const byId=new Map(HOME_STUDIO_CLIPS.map(clip=>[clip.id,clip]));
export const studioHomeClip=id=>byId.get(id)??null;

export function addStudioHomeOptions(select,language=currentLanguage()) {
  const group=select.ownerDocument.createElement("optgroup");
  group.label=translate("Home life (visual preview)",language);
  for(const clip of HOME_STUDIO_CLIPS) {
    const option=select.ownerDocument.createElement("option");
    option.value=clip.id;
    option.textContent=translate(clip.label,language);
    group.append(option);
  }
  select.append(group);
}

// A two-prop stage uses the authored furniture and real visit pose but has
// no doors, ownership, room server, or inventory. Only mounted in single view.
function makeStage(entry,clip) {
  const plan=interiorRoom(clip.type);
  const site=homeFurnitureSites(clip.type).find(site=>site.action.id===clip.routine);
  if(!site)return null;
  const toIndex=id=>Number(id.split(":")[1]);
  const first=site.approach[0];
  const position=site.seat??{...first,heading:Math.atan2(site.target.x-first.x,site.target.z-first.z)};
  const origin=entry.npc.group.position.clone(),root=entry.npc.group.parent;
  if(!root)return null;
  // Rotate the complete working pair so the default camera sees the hands
  // and the face of each cabinet rather than its solid back.
  const heading=entry.npc.group.rotation.y;
  if(["wardrobe","washFace","cook","fridge","water"].includes(clip.routine))entry.npc.group.rotation.y+=2.36;
  const angle=position.heading-entry.npc.group.rotation.y,cos=Math.cos(angle),sin=Math.sin(angle);
  const toStage=({x,z})=>{
    const dx=x-position.x,dz=z-position.z;
    return {x:dx*cos-dz*sin,z:dx*sin+dz*cos};
  };
  const indices=[...new Set([toIndex(site.fixtureId),toIndex(site.triggers)])];
  const props=indices.map(index=>{
    const prop=plan.props[index];
    return {...prop,...toStage(prop),heading:(prop.heading??0)-angle};
  });
  const range=props.reduce((m,p)=>Math.max(m,Math.hypot(p.x,p.z)),.65);
  const span=Math.max(2.65,range*1.7+.6);
  const stage=buildHomeInterior({...plan,label:"Home pose preview",rooms:null,walls:[],props,
    floors:[{x:0,z:.32,finish:"wood",w:span,d:span}]},root);
  stage.group.position.copy(origin);
  const bagPoint={x:origin.x+.57,y:origin.y,z:origin.z+.25,heading:.23};
  const fixtureId=homeFixtureId(indices.indexOf(toIndex(site.triggers)));
  // Match the pan placed on this stage, not the original house coordinates.
  // The arm solver consumes a world point; furniture is baked in stage space.
  let workPoint;
  if(site.workPoint){
    const {x,z}=toStage(site.workPoint);
    workPoint=stage.group.localToWorld(new THREE.Vector3(x,site.workPoint.y,z));
  }
  const state={built:entry.npc,actor:{seat:position.seat??0,homeRoutine:{
    id:clip.routine,fixtureId,ms:HOME_ACTIONS[clip.routine].ms,bagPoint,...(workPoint?{workPoint}:{}),
  }}};
  return {clip,stage,origin,heading,state,seat:position.seat??0,span};
}

export function clearStudioHome(entry) {
  const preview=entry.homeStudio;
  if(!preview)return;
  clearHomeAccessories(preview.state);
  preview.stage.dispose();
  entry.npc.group.position.copy(preview.origin);
  entry.npc.group.rotation.y=preview.heading;
  entry.homeStudio=null;
}
export function applyStudioHome(entry,clip,elapsed,dt=0) {
  if(entry.homeStudio?.clip!==clip){
    clearStudioHome(entry);
    entry.homeStudio=makeStage(entry,clip);
  }
  const preview=entry.homeStudio;
  if(!preview)return null;
  if(elapsed<(preview.lastElapsed??0)){
    preview.stage.furnitureMotion.reset();
    clearHomeAccessories(preview.state);
    preview.state.homeBagChecked=false;
  }
  preview.lastElapsed=elapsed;
  // Show a brief settle before the authored clip, without running a private
  // guest scheduler or moving the camera every frame.
  const amount=THREE.MathUtils.smoothstep(elapsed,0,.43);
  entry.npc.group.position.y=preview.origin.y+preview.seat*amount;
  entry.npc.setPose("idle",elapsed);
  applyHomeActivityPose(preview.state,elapsed,amount);
  preview.stage.furnitureMotion.tick(Math.min(.15,Math.max(0,dt)),{...preview.state.actor.homeRoutine,age:elapsed});
  return preview;
}
