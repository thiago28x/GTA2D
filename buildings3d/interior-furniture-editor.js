import * as THREE from "three";
import {homePropSpec} from "../shared/home-prop-catalog.js";
import {INTERIOR_FURNITURE_ROUTE,defaultFurnitureLayout,furnitureOffset,canPlaceInteriorFurniture,
  EMPTY_FURNITURE_OFFSET,sameFurnitureOffset,validFurnitureOffset} from "../shared/interior-furniture-layout.js";

// Editor-only: normal room rendering remains batched and unchanged.
export function createInteriorFurnitureEditor({canvas,renderer,rebuild,moveActor,tr}){
  const panel=document.getElementById("interiorFurnitureEditor");
  const toggle=document.getElementById("editInteriorFurniture");
  const controls=document.getElementById("interiorFurnitureControls");
  const list=document.getElementById("interiorFurnitureSelection");
  const reset=document.getElementById("resetInteriorFurniture");
  const undo=document.getElementById("undoInteriorFurniture");
  const retry=document.getElementById("retryInteriorFurniture");
  const discard=document.getElementById("discardInteriorFurniture");
  const status=document.getElementById("interiorFurnitureStatus");
  const hint=document.getElementById("interiorFurnitureHint");
  const local=["localhost","127.0.0.1","[::1]"].includes(location.hostname);
  const labels={
    edit:tr("Move furniture","Mover mobília","Mover muebles"),
    done:tr("Done moving furniture","Concluir edição","Terminar de mover"),
    pick:tr("Select furniture","Selecione a mobília","Selecciona un mueble"),
    saving:tr("Saving…","Salvando…","Guardando…"),
    saved:tr("Saved to interior layout.","Salvo no layout do interior.","Guardado en el interior."),
    bad:tr("That spot is blocked.","Esse local está bloqueado.","Ese lugar está bloqueado."),
    failed:tr("Not saved yet. Your move is kept in this tab.","Ainda não foi salvo. Sua mudança está nesta aba.","Sin guardar. Tu cambio sigue en esta pestaña."),
    conflict:tr("Changed in another tab. Reload before retrying.","Mudou em outra aba. Recarregue antes de tentar.","Cambió en otra pestaña. Recarga antes de reintentar."),
    retry:tr("Retry save","Tentar salvar de novo","Volver a guardar"),
    discard:tr("Discard unsaved move","Descartar mudança não salva","Descartar cambio sin guardar"),
    reset:tr("Reset selected","Restaurar selecionado","Restaurar selección"),
    undo:tr("Undo last move","Desfazer último movimento","Deshacer último movimiento"),
  };
  reset.textContent=labels.reset;
  undo.textContent=labels.undo;
  retry.textContent=labels.retry;
  discard.textContent=labels.discard;
  list.setAttribute("aria-label",labels.pick);
  hint.textContent=tr("Drag a piece to move it. Drag empty space to orbit. Changes save when you release.",
    "Arraste uma peça para movê-la. Arraste o espaço vazio para girar. A posição é salva ao soltar.",
    "Arrastra un mueble para moverlo. Arrastra un espacio vacío para girar. Se guarda al soltar.");
  let ready=false,layouts={},plan=null,active=false,meshBase={},drag=null,selected=null,saving=false,selectionBox=null;
  const meshes=new Map(),history=new Map(),pending=new Map();
  const draftKey="models.interiorFurniture.pending.v1";
  try{
    for(const [key,draft] of Object.entries(JSON.parse(sessionStorage.getItem(draftKey)??"{}")))
      if(draft&&typeof draft.id==="string"&&validFurnitureOffset(draft.offset)&&validFurnitureOffset(draft.expected))
        pending.set(key,draft);
  }catch{}
  function persistDraft(key,draft){
    if(draft)pending.set(key,draft);else pending.delete(key);
    try{sessionStorage.setItem(draftKey,JSON.stringify(Object.fromEntries(pending)));}catch{}
  }
  const currentDraft=()=>pending.get(plan?.furnitureLayoutId);
  const ray=new THREE.Raycaster(),cursor=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  const hit=new THREE.Vector3();
  const at=(id)=>furnitureOffset(plan.furnitureLayoutId,id,layouts[plan.furnitureLayoutId]);
  const roomOffsets=p=>layouts[p.furnitureLayoutId]??defaultFurnitureLayout(p.furnitureLayoutId);
  const showStatus=(text,invalid=false)=>{status.textContent=text;status.dataset.error=invalid?"true":"false";};
  function sync(){
    panel.hidden=!ready||!plan?.furnitureLayoutId;
    controls.hidden=!active;
    toggle.textContent=active?labels.done:labels.edit;
    toggle.setAttribute("aria-pressed",String(active));
    toggle.disabled=saving;
    list.disabled=saving;
    const draft=currentDraft();
    reset.disabled=saving||Boolean(draft)||!selected||sameFurnitureOffset(at(selected),EMPTY_FURNITURE_OFFSET);
    undo.disabled=saving||Boolean(draft)||!history.get(plan?.furnitureLayoutId)?.length;
    retry.hidden=discard.hidden=!draft;
    retry.disabled=discard.disabled=saving;
    list.value=selected??"";
  }
  function clearBox(){
    if(!selectionBox)return;
    selectionBox.removeFromParent();
    selectionBox.geometry.dispose();
    selectionBox.material.dispose();
    selectionBox=null;
  }
  function select(id){
    clearBox();
    selected=meshes.has(id)?id:null;
    if(selected){
      selectionBox=new THREE.BoxHelper(meshes.get(selected),0x76eab1);
      selectionBox.name="Furniture selection";
      selectionBox.material.depthTest=false;
      selectionBox.renderOrder=80;
      renderer.scene.add(selectionBox);
    }
    sync();
    renderer.render();
  }
  function moveMesh(id,offset){
    const mesh=meshes.get(id);
    const base=furnitureOffset(plan.furnitureLayoutId,id,meshBase);
    const dx=offset[0]-base[0],dz=offset[1]-base[1];
    mesh?.position.set(dx,0,dz);
    moveActor(id,dx,dz);
    if(selected===id)selectionBox?.update();
    renderer.render();
  }
  function captureRay(event){
    const r=canvas.getBoundingClientRect();
    cursor.set((event.clientX-r.left)*2/r.width-1,1-(event.clientY-r.top)*2/r.height);
    renderer.camera.updateMatrixWorld();
    ray.setFromCamera(cursor,renderer.camera);
  }
  function consume(event){event.preventDefault();event.stopImmediatePropagation();}
  function cancelDrag(){
    if(!drag)return;
    const {id,pointer}=drag;
    drag=null;
    moveMesh(id,at(id));
    if(canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
  }
  async function save(id,offset,record=true,retryDraft=null){
    if(saving||!plan||(!retryDraft&&currentDraft()))return;
    const key=plan.furnitureLayoutId,expected=retryDraft?.expected??at(id);
    if(!retryDraft&&sameFurnitureOffset(offset,expected)){showStatus("");return;}
    if(!retryDraft&&!canPlaceInteriorFurniture(plan,id,offset,roomOffsets(plan))){
      moveMesh(id,expected);showStatus(labels.bad,true);
      return;
    }
    persistDraft(key,{id,offset,expected,record});
    saving=true;
    sync();showStatus(labels.saving);
    try {
      const response=await fetch(INTERIOR_FURNITURE_ROUTE,{
        method:"PUT",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({layout:key,id,offset,expected}),
      });
      if(!response.ok)throw Error(String(response.status));
      const data=await response.json();
      if(!data.ok)throw Error("Not saved");
      layouts[key]={...(layouts[key]??{}),[id]:offset};
      persistDraft(key,null);
      const trail=history.get(key)??[];
      if(record){trail.push({id,expected});if(trail.length>25)trail.shift();}
      else trail.pop();
      history.set(key,trail);
      showStatus(labels.saved);
    } catch (error) {
      if(plan?.furnitureLayoutId===key){
        showStatus(error.message==="422"?labels.bad:error.message==="409"?labels.conflict:labels.failed,true);
      }
    } finally {
      saving=false;
      sync();
    }
  }
  function leave(rebuildRoom){
    cancelDrag();
    clearBox();
    selected=null;
    active=false;
    if(rebuildRoom&&plan)rebuild(plan.withFurnitureOffsets(roomOffsets(plan)),null);
    meshes.clear();
    canvas.classList.remove("moving-interior-furniture");
    sync();
  }
  toggle.onclick=()=>{
    if(!ready||!plan?.furnitureLayoutId||saving)return;
    if(active)return leave(true);
    active=true;
    canvas.classList.add("moving-interior-furniture");
    meshBase={...roomOffsets(plan)};
    rebuild(plan.withFurnitureOffsets(meshBase),meshes);
    const options=[new Option(labels.pick,"")];
    const counts=new Map();
    for(const p of plan.furnitureSource)if(meshes.has(p.editId)){
      const name=homePropSpec(p).label;
      const number=(counts.get(name)??0)+1;
      counts.set(name,number);
      options.push(new Option(number===1?name:name+" "+number,p.editId));
    }
    list.replaceChildren(...options);
    const draft=currentDraft();
    if(draft&&meshes.has(draft.id)&&!sameFurnitureOffset(at(draft.id),draft.offset)){
      select(draft.id);
      moveMesh(draft.id,draft.offset);
      showStatus(labels.failed,true);
    }else{
      if(draft)persistDraft(plan.furnitureLayoutId,null);
      showStatus("");
    }
    sync();
  };
  list.onchange=()=>select(list.value);
  retry.onclick=()=>{
    const draft=currentDraft();
    if(draft)void save(draft.id,draft.offset,draft.record,draft);
  };
  discard.onclick=()=>{
    const draft=currentDraft();
    if(!draft||saving)return;
    moveMesh(draft.id,at(draft.id));
    persistDraft(plan.furnitureLayoutId,null);
    showStatus("");
    sync();
  };
  reset.onclick=()=>{
    if(!selected||saving)return;
    moveMesh(selected,EMPTY_FURNITURE_OFFSET);
    void save(selected,EMPTY_FURNITURE_OFFSET);
  };
  undo.onclick=()=>{
    if(saving||!active)return;
    const last=history.get(plan.furnitureLayoutId)?.at(-1);
    if(!last)return;
    select(last.id);moveMesh(last.id,last.expected);
    void save(last.id,last.expected,false);
  };
  canvas.addEventListener("pointerdown",event=>{
    if(!active||event.button!==0||event.shiftKey||saving||drag||currentDraft())return;
    captureRay(event);
    const picked=ray.intersectObjects([...meshes.values()],false)[0];
    if(!picked){select(null);return;}
    const id=[...meshes].find(([,mesh])=>mesh===picked.object)?.[0];
    if(!id)return;
    consume(event);
    select(id);
    plane.constant=-picked.point.y;
    drag={id,pointer:event.pointerId,x:picked.point.x,z:picked.point.z,offset:at(id),candidate:at(id)};
    canvas.setPointerCapture(event.pointerId);
  },true);
  canvas.addEventListener("pointermove",event=>{
    if(drag?.pointer!==event.pointerId)return;
    consume(event);
    captureRay(event);
    if(!ray.ray.intersectPlane(plane,hit))return;
    const d=drag;
    d.candidate=[Math.round((d.offset[0]+hit.x-d.x)*100)/100,Math.round((d.offset[1]+hit.z-d.z)*100)/100];
    moveMesh(d.id,d.candidate);
    const valid=canPlaceInteriorFurniture(plan,d.id,d.candidate,roomOffsets(plan));
    selectionBox?.material.color.setHex(valid?0x76eab1:0xff726a);
  },true);
  canvas.addEventListener("pointerup",event=>{
    if(drag?.pointer!==event.pointerId)return;
    consume(event);
    const {id,candidate}=drag;
    drag=null;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    if(selectionBox)selectionBox.material.color.setHex(0x76eab1);
    void save(id,candidate);
  },true);
  for(const name of ["pointercancel","lostpointercapture"])canvas.addEventListener(name,event=>{
    if(drag?.pointer===event.pointerId)cancelDrag();
  },true);
  window.addEventListener("blur",cancelDrag);
  window.addEventListener("keydown",e=>{
    if(active&&e.code==="Escape"&&drag){consume(e);cancelDrag();}
  },true);
  window.addEventListener("beforeunload",e=>{if(saving){e.preventDefault();e.returnValue="";}});
  if(local)fetch(INTERIOR_FURNITURE_ROUTE,{cache:"no-store"}).then(res=>res.ok?res.json():null).then(data=>{
    if(!data?.ok)return;
    layouts=data.layouts;
    ready=true;
    sync();
  }).catch(()=>{});
  sync();
  return {
    configure(next){
      if(active)leave(false);
      plan=next?.furnitureLayoutId?next:null;
      showStatus("");
      sync();
    },
    preview(p){return p?.furnitureLayoutId&&ready?p.withFurnitureOffsets(roomOffsets(p)):p;},
    get active(){return active;},
  };
}
