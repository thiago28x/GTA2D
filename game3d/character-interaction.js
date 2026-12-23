import * as THREE from "three";
import { createInteractionTree, partyInteractionTree } from "./interaction-tree.js";
import { isObjectVisible, projectOverlayPoint } from "./nametag.js";

// Slots clockwise around the center tile. Menus with >8 options fall back
// to a scrollable list instead of clipping choices off the screen.
const SLOTS=[2,6,9,8,7,4,1,3];
const TAP_SLOP=10;
const RANGE=4;

export function createCharacterInteraction({canvas,camera,getTarget,getOccluders,label,choiceLabel,onAction,onOpen}) {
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

  function current(id=null,includeBlocked=false) {
    const target=getTarget();
    if(!target?.root?.parent || !isObjectVisible(target.root) || (!includeBlocked && target.blocked) ||
      (id!==null && target.member.id!==id)) return null;
    target.root.getWorldPosition(position);
    if(Math.hypot(position.x-target.origin.x,position.z-target.origin.z)>RANGE) return null;
    return target;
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
  function cast(target,x,y) {
    const rect=canvas.getBoundingClientRect();
    if(!rect.width || !rect.height || x<rect.left || x>rect.right || y<rect.top || y>rect.bottom)return false;
    screen.set((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height);
    ray.far=Infinity;
    ray.setFromCamera(screen,camera());
    hits.length=0;
    target.root.updateWorldMatrix(true,true);
    ray.intersectObject(target.root,true,hits);
    const hit=hits.find(result=>selectableMesh(result.object) && opaqueHit(result));
    return Boolean(hit && !occluded(target,hit.distance));
  }
  function anchorPosition(target) {
    // Follow the body (not its nameplate) as the camera or companion moves.
    target.root.getWorldPosition(projected);
    projected.y+=target.seated ? .78 : 1.02;
    if(!projectOverlayPoint(projected,camera()) || Math.abs(projected.x)>1 || Math.abs(projected.y)>1)return null;
    const rect=canvas.getBoundingClientRect();
    return {x:rect.left+(projected.x+1)*rect.width/2,y:rect.top+(1-projected.y)*rect.height/2};
  }
  function clamp(value,min,max) {return max<min ? (min+max)/2 : Math.max(min,Math.min(max,value));}
  function place(point) {
    const width=Math.min(352,window.innerWidth-16);
    const height=Math.min(184,window.innerHeight-16);
    const x=clamp(point.x,8+width/2,window.innerWidth-8-width/2);
    const y=clamp(point.y,8+height/2,window.innerHeight-8-height/2);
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
    const sent=onAction(live.member.id,result.action,result.value);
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
    const title=document.createElement("strong");
    title.textContent=target.member.name;
    center.append(title);
    if(!target.touch) {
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
    tree.set(partyInteractionTree(target.member.actions,label,choiceLabel));
    if(!tree.choices().length){close();return;}
    place(point);
    render(target,root.contains(document.activeElement));
  }
  function pointerDown(event) {
    if(event.isPrimary===false || event.button!==0 || event.defaultPrevented)return false;
    if(openId!==null){close();return true;}
    const target=current(null,true);
    if(!target || !cast(target,event.clientX,event.clientY))return false;
    // A blocked menu (e.g. during a mission) must not turn a tap on your
    // nearby companion into an attack. Other world clicks are unchanged.
    pointer={id:event.pointerId,member:target.member.id,x:event.clientX,y:event.clientY,
      blocked:target.blocked || !partyInteractionTree(target.member.actions,label,choiceLabel).length};
    return true;
  }
  function openAt(target,point=anchorPosition(target)){
    const nodes=partyInteractionTree(target.member.actions,label,choiceLabel);
    if(!point || !nodes.length)return false;
    openId=target.member.id;anchor=target.root;selectedIndex=0;nextOcclusionCheck=performance.now()+400;
    tree.reset();tree.set(nodes);
    root.hidden=false;place(point);render(target,true);onOpen?.();
    return true;
  }
  function nearbyTarget(){
    const target=current();
    if(!target)return null;
    target.root.getWorldPosition(position);
    return Math.hypot(position.x-target.origin.x,position.z-target.origin.z)<=2.10 ? target : null;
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
    get nearby(){const t=nearbyTarget();return Boolean(t && anchorPosition(t));},cancelPointer:event=>{if(!event || pointer?.id===event.pointerId)pointer=null;},update,close,cycle,confirm,
    get open(){return openId!==null;},
    get waitingForTap(){return pointer!==null;},
  };
}
