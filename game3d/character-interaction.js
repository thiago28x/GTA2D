import * as THREE from "three";
import { createInteractionTree, partyInteractionTree } from "./interaction-tree.js";
import { worldSocialInteractionTree } from "../shared/world-social.js";
import { isObjectVisible, projectOverlayPoint } from "./nametag.js";

// Slots clockwise around the center tile. Menus with >8 options fall back
// to a scrollable list instead of clipping choices off the screen.
const SLOTS=[2,6,9,8,7,4,1,3];
const TAP_SLOP=10;
const RANGE=4;

export function createCharacterInteraction({canvas,camera,getTarget,getTargets,getOccluders,label,choiceLabel,onAction,onDirectTalk,onOpen}) {
  const root=document.createElement("div");
  root.className="character-interaction-menu";
  root.id="characterInteractionMenu";
  root.setAttribute("role","group");
  root.hidden=true;
  root.addEventListener("pointerdown",event=>event.stopPropagation());
  root.addEventListener("contextmenu",event=>event.preventDefault());
  document.body.append(root);
  const tree=createInteractionTree(), ray=new THREE.Raycaster();
  const projected=new THREE.Vector3(), position=new THREE.Vector3(), screen=new THREE.Vector2();
  const hits=[];
  let openId=null, anchor=null, pointer=null, menuKey="", selectedIndex=0;
  let nextOcclusionCheck=0;

  function listTargets(includeBlocked=false) {
    const raw = getTargets ? (getTargets() ?? []) : (getTarget ? [getTarget()].filter(Boolean) : []);
    const valid = [];
    for (const target of raw) {
      if (!target?.root?.parent || !isObjectVisible(target.root) || (!includeBlocked && target.blocked)) continue;
      target.root.getWorldPosition(position);
      const dist = Math.hypot(position.x - target.origin.x, position.z - target.origin.z);
      if (dist > RANGE) continue;
      valid.push({ ...target, _dist: dist });
    }
    return valid;
  }

  function current(id=null,includeBlocked=false) {
    const targets = listTargets(includeBlocked);
    if (id !== null) return targets.find(t => t.member.id === id) ?? null;
    return targets[0] ?? null;
  }

  function nodesForTarget(target) {
    if (!target || target.kind === "short_text") return [];
    if (target.kind === "world_social") {
      return worldSocialInteractionTree(target.context, label, {
        npc: target.actor,
        state: target.encounterState,
      });
    }
    return partyInteractionTree(target.member.actions, label, choiceLabel);
  }

  function selectableMesh(mesh) {
    return mesh.isMesh && mesh.visible && isObjectVisible(mesh);
  }
  function opaqueHit(hit) {
    const mesh=hit.object;
    const material=Array.isArray(mesh.material) ? mesh.material[hit.face?.materialIndex??0] : mesh.material;
    return material?.visible!==false && material?.depthTest!==false && material?.colorWrite!==false &&
      (!material?.transparent || material.opacity>=.95);
  }
  function contains(parent,node) {
    for(let item=node;item;item=item.parent)if(item===parent)return true;
    return false;
  }
  function occluded(target,max) {
    const far=ray.far;
    ray.far=Math.max(0,max-.035);
    let blocked=false;
    for(const group of getOccluders()??[]) {
      if(!group || !isObjectVisible(group) || group===target.root) continue;
      group.traverseVisible(mesh=>{
        if(blocked || !mesh.isMesh || contains(target.root,mesh))return;
        // Skip shadow planes, decals and translucent overlays before casting.
        const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
        if(!materials.some(material=>material && material.visible!==false && material.depthTest!==false &&
          material.colorWrite!==false && (!material.transparent || material.opacity>=.95)))return;
        hits.length=0;
        ray.intersectObject(mesh,false,hits);
        if(hits.some(opaqueHit))blocked=true;
      });
      if(blocked)break;
    }
    ray.far=far;
    return blocked;
  }
  function castHit(target,x,y) {
    const rect=canvas.getBoundingClientRect();
    if(!rect.width || !rect.height || x<rect.left || x>rect.right || y<rect.top || y>rect.bottom)return null;
    screen.set((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height);
    ray.far=Infinity;
    ray.setFromCamera(screen,camera());
    hits.length=0;
    target.root.updateWorldMatrix(true,true);
    ray.intersectObject(target.root,true,hits);
    const hit=hits.find(result=>selectableMesh(result.object) && opaqueHit(result));
    return hit && !occluded(target,hit.distance) ? hit.distance : null;
  }
  function cast(target,x,y) {
    return castHit(target,x,y) !== null;
  }
  function pickClickedTarget(x,y,includeBlocked=true) {
    let best=null, bestDist=Infinity;
    for(const target of listTargets(includeBlocked)){
      const dist=castHit(target,x,y);
      if(dist!==null && dist<bestDist){best=target;bestDist=dist;}
    }
    return best;
  }
  function anchorPosition(target) {
    // Follow the body (not its nameplate) as the camera or companion moves.
    target.root.getWorldPosition(projected);
    projected.y+=target.seated ? .78 : 1.02;
    if(!projectOverlayPoint(projected,camera()) || Math.abs(projected.x)>1 || Math.abs(projected.y)>1)return null;
    const rect=canvas.getBoundingClientRect();
    return {x:rect.left+(projected.x+1)*rect.width/2,y:rect.top+(1-projected.y)*rect.height/2,rect};
  }
  function clamp(value,min,max) {return max<min ? (min+max)/2 : Math.max(min,Math.min(max,value));}
  function place(point,target) {
    // Keep picking and occlusion aimed at the torso. Only the menu follows the head.
    target.root.getWorldPosition(projected);
    projected.y+=target.seated ? 1.55 : 2.05;
    const headY=projectOverlayPoint(projected,camera())
      ? point.rect.top+(1-projected.y)*point.rect.height/2 : point.y;
    const width=Math.min(352,window.innerWidth-16);
    const height=Math.min(184,window.innerHeight-16);
    let x=clamp(point.x,8+width/2,window.innerWidth-8-width/2);
    const y=clamp(headY-10-height/2,8+height/2,window.innerHeight-8-height/2);
    if(headY<height+18){
      if(point.x+56+width<=window.innerWidth-8)x=point.x+56+width/2;
      else if(point.x-56-width>=8)x=point.x-56-width/2;
    }
    root.style.transform="translate3d("+Math.round(x)+"px,"+Math.round(y)+"px,0) translate(-50%,-50%)";
  }
  function close(focus=true) {
    if(openId===null)return;
    const owned=root.contains(document.activeElement);
    openId=null;anchor=null;pointer=null;menuKey="";tree.reset();root.hidden=true;root.replaceChildren();
    if(focus && owned)canvas.focus({preventScroll:true});
  }
  function switchNode(id) {
    const live=current(openId);
    if(!live){close();return false;}
    const point=anchorPosition(live);
    if(!point || (anchor!==live.root && !cast(live,point.x,point.y))){
      close();return false;
    }
    if(id==="__back"){
      if(!tree.back()){close();return true;}
      selectedIndex=0;render(live,true);return true;
    }
    const result=tree.select(id);
    if(!result)return false;
    if(result.branch){selectedIndex=0;render(live,true);return true;}
    // Re-check the actual body as well as authoritative action availability.
    // The earlier pointer hit still counts if the pose moves its chest off
    // the anchor center; the camera ray below independently checks walls.
    if(!visibleFromCamera(live)){close();return false;}
    const sent=onAction(live.member.id,result.action,result.value,live);
    if(sent)close();
    return Boolean(sent);
  }
  function visibleFromCamera(target) {
    const point=anchorPosition(target);
    if(!point)return false;
    const rect=canvas.getBoundingClientRect();
    screen.set((point.x-rect.left)*2/rect.width-1,1-(point.y-rect.top)*2/rect.height);
    ray.setFromCamera(screen,camera());
    target.root.getWorldPosition(position);
    position.y+=target.seated ? .78 : 1.02;
    const depth=position.sub(ray.ray.origin).dot(ray.ray.direction);
    return depth>0 && !occluded(target,depth-.24);
  }
  function render(target,focus=false) {
    const choices=tree.choices(), depth=tree.depth;
    const options=[...choices,{id:"__back",label:label(depth?"party_back":"close")}];
    const key=JSON.stringify([depth,target.member.name,options]);
    if(key===menuKey)return;
    menuKey=key;
    root.replaceChildren();
    root.setAttribute("aria-label",target.member.name);
    root.classList.toggle("is-list",options.length>SLOTS.length);
    const center=document.createElement("div");
    center.className="character-interaction-center";
    if(target.tone)center.dataset.tone=target.tone;
    const title=document.createElement("strong");
    title.textContent=target.member.name;
    center.append(title);
    if(target.subtitle){
      const sub=document.createElement("small");
      sub.textContent=target.subtitle;
      center.append(sub);
    } else if(!target.touch) {
      const hint=document.createElement("small");
      hint.textContent=label("keyboard_select")+" · "+label("keyboard_cycle");
      center.append(hint);
    }
    root.append(center);
    options.forEach((option,i)=>{
      const node=document.createElement("button");
      node.type="button";
      node.className="character-interaction-choice";
      node.textContent=option.label;
      if(option.category)node.dataset.category=option.category;
      if(option.children)node.classList.add("is-branch");
      if(option.id==="__back")node.classList.add("is-back");
      const slot=SLOTS[i];
      if(slot) {node.style.setProperty("--column",String((slot-1)%3+1));node.style.setProperty("--row",String(Math.floor((slot-1)/3)+1));}
      node.addEventListener("click",()=>switchNode(option.id));
      node.addEventListener("focus",()=>{selectedIndex=i;});
      root.append(node);
    });
    if(focus && !target.touch)focusChoice(buttons()[Math.min(selectedIndex,options.length-1)]);
  }
  const buttons=()=>[...root.querySelectorAll("button:not(:disabled)")];
  function focusChoice(node){
    if(!node)return;
    node.focus({preventScroll:true});
    if(root.classList.contains("is-list"))node.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  function update(now=performance.now()) {
    if(openId===null)return;
    const target=current(openId);
    if(!target || anchor!==target.root){close();return;}
    const point=anchorPosition(target);
    if(!point){close();return;}
    if(now>=nextOcclusionCheck) {
      nextOcclusionCheck=now+400;
      if(!visibleFromCamera(target)){close();return;}
    }
    tree.set(nodesForTarget(target));
    if(!tree.choices().length){close();return;}
    place(point,target);
    render(target,root.contains(document.activeElement));
  }
  function pointerDown(event) {
    if(event.isPrimary===false || event.button!==0 || event.defaultPrevented)return false;
    if(openId!==null){close();return true;}
    const target=pickClickedTarget(event.clientX,event.clientY,true);
    if(!target)return false;
    // A blocked menu (e.g. during a mission) must not turn a tap on your
    // nearby companion into an attack. Other world clicks are unchanged.
    const playable = target.kind === "short_text" || nodesForTarget(target).length > 0;
    pointer={id:event.pointerId,member:target.member.id,kind:target.kind??"companion",x:event.clientX,y:event.clientY,
      blocked:target.blocked || !playable};
    return true;
  }
  function openAt(target,point=anchorPosition(target)){
    if(target.kind==="short_text"){
      return Boolean(onDirectTalk?.(target));
    }
    const nodes=nodesForTarget(target);
    if(!point || !nodes.length)return false;
    openId=target.member.id;anchor=target.root;selectedIndex=0;nextOcclusionCheck=performance.now()+400;
    tree.reset();tree.set(nodes);
    root.hidden=false;place(point,target);render(target,true);onOpen?.();
    return true;
  }
  function nearbyTarget(kindFilter=null){
    let best=null;
    for(const target of listTargets(false)){
      if(kindFilter && (target.kind??"companion")!==kindFilter)continue;
      if(target.kind==="short_text")continue;
      if(target._dist>2.15)continue;
      // Prioritize active party companion over ambient world_social NPCs.
      if(!best || ((target.kind??"companion")==="companion" && (best.kind??"companion")!=="companion") ||
        ((target.kind??"companion")===(best.kind??"companion") && target._dist<best._dist)){
        best=target;
      }
    }
    return best;
  }
  function openNearby(){
    const target=nearbyTarget();
    return Boolean(target && visibleFromCamera(target) && openAt(target));
  }
  function pointerUp(event) {
    if(pointer?.id!==event.pointerId)return false;
    const start=pointer;
    pointer=null;
    if(start.blocked || Math.hypot(event.clientX-start.x,event.clientY-start.y)>TAP_SLOP)return true;
    const target=current(start.member);
    if(!target || !cast(target,event.clientX,event.clientY))return true;
    openAt(target);
    return true;
  }
  function cycle(){
    const options=buttons();
    if(options.length<2)return false;
    const index=options.indexOf(document.activeElement);
    focusChoice(options[(index+1)%options.length]);
    return true;
  }
  function confirm(){
    const options=buttons();
    const selected=options.includes(document.activeElement)?document.activeElement:options[selectedIndex]??options[0];
    if(!selected)return false;
    selected.click();return true;
  }
  return {pointerDown,pointerUp,openNearby,
    get nearby(){const t=nearbyTarget();return Boolean(t && anchorPosition(t));},
    get nearbyKind(){const t=nearbyTarget();return t && anchorPosition(t) ? (t.kind ?? "companion") : null;},
    cancelPointer:event=>{if(!event || pointer?.id===event.pointerId)pointer=null;},update,close,cycle,confirm,
    get open(){return openId!==null;},
    get waitingForTap(){return pointer!==null;},
  };
}
