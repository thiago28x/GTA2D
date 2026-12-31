import * as THREE from "three";
import {homePropSpec} from "../shared/home-prop-catalog.js";
import {furnitureOffset,canPlaceInteriorFurniture,furniturePlacementCheck,
  EMPTY_FURNITURE_OFFSET,sameFurnitureOffset} from "../shared/interior-furniture-layout.js";
import {createFurnitureSaves} from "./interior-furniture-saves.js";

// Editor-only: normal room rendering remains batched and unchanged.
export function createInteriorFurnitureEditor({canvas,renderer,rebuild,moveActor,topView,tr}){
  const panel=document.getElementById("interiorFurnitureEditor");
  const toggle=document.getElementById("editInteriorFurniture");
  const controls=document.getElementById("interiorFurnitureControls");
  const list=document.getElementById("interiorFurnitureSelection");
  const reset=document.getElementById("resetInteriorFurniture");
  const undo=document.getElementById("undoInteriorFurniture");
  const redo=document.getElementById("redoInteriorFurniture");
  const top=document.getElementById("topInteriorFurniture");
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
    saved:tr("Saved as the game layout.","Salvo como layout do jogo.","Guardado como diseño del juego."),
    bad:tr("That spot is blocked.","Esse local está bloqueado.","Ese lugar está bloqueado."),
    failed:tr("Unsaved moves in this tab.","Movimentos não salvos nesta aba.","Cambios sin guardar en esta pestaña."),
    conflict:tr("Another tab moved this piece.","Outra aba moveu esta peça.","Otra pestaña movió este mueble."),
  };
  top.textContent=tr("Top view","Vista superior","Vista superior");
  top.onclick=topView;
  reset.textContent=tr("Reset piece","Restaurar peça","Restaurar mueble");
  reset.title=tr("Restore built-in placement","Restaurar posição inicial","Restaurar posición inicial");
  undo.textContent=tr("Undo","Desfazer","Deshacer");
  redo.textContent=tr("Redo","Refazer","Rehacer");
  retry.textContent=tr("Retry save","Tentar salvar de novo","Volver a guardar");
  discard.textContent=tr("Use saved position","Usar posição salva","Usar posición guardada");
  list.setAttribute("aria-label",labels.pick);
  hint.textContent=tr("Drag to move. Release to save. Arrows move 1 cm, Shift + arrows 10 cm. Esc cancels a drag.",
    "Arraste e solte para salvar. Setas movem 1 cm, Shift + setas 10 cm. Esc cancela.",
    "Arrastra y suelta para guardar. Flechas mueven 1 cm, Mayús + flechas 10 cm. Esc cancela.");
  let ready=false,plan=null,room=null,active=false,meshBase={},drag=null,selected=null,selectionBox=null;
  const meshes=new Map();
  const saves=createFurnitureSaves((changed,refresh)=>{
    if(changed!==room)return;
    if(refresh){
      cancelDrag();
      if(active)for(const id of meshes.keys())moveMesh(id,at(id));
      else rebuild(plan.withFurnitureOffsets(room.offsets),null);
    }
    sync();
  });
  const ray=new THREE.Raycaster(),cursor=new THREE.Vector2(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  const hit=new THREE.Vector3();
  const at=id=>furnitureOffset(room.key,id,room.offsets);
  const allowed=(id,offset)=>canPlaceInteriorFurniture(plan,id,offset,room.offsets);
  function sync(blocked=false){
    panel.hidden=!local||!plan;
    controls.hidden=!active;
    toggle.textContent=active?labels.done:labels.edit;
    toggle.setAttribute("aria-pressed",String(active));
    toggle.disabled=!ready;
    if(!room)return;
    reset.disabled=!selected||sameFurnitureOffset(at(selected),EMPTY_FURNITURE_OFFSET);
    undo.disabled=!room.history.length;
    redo.disabled=!room.redo.length;
    retry.hidden=!room.error||room.error===409||room.error===422;
    discard.hidden=!room.error;
    retry.disabled=discard.disabled=room.busy;
    list.value=selected??"";
    const problem=room.error===409?labels.conflict:room.error===422?labels.bad:labels.failed;
    status.dataset.error=String(Boolean(room.error||blocked));
    status.textContent=room.error?problem+" "+room.queue[0].id:
      blocked?labels.bad:room.queue.length?labels.saving:room.savedOnce?labels.saved:"";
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
    if(selectionBox)selectionBox.material.color.setHex(0x76eab1);
    moveMesh(id,at(id));
    if(canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
  }
  function commit(id,offset,keyEvent=null){
    const expected=at(id);
    if(sameFurnitureOffset(offset,expected))return;
    if(!allowed(id,offset)){moveMesh(id,expected);sync(true);return;}
    const last=room.history.at(-1);
    if(keyEvent?.repeat&&last?.id===id)last.offset=offset;
    else room.history.push({id,expected,offset});
    if(room.history.length>100)room.history.shift();
    room.redo.length=0;
    moveMesh(id,offset);
    saves.enqueue(room,id,offset,Boolean(keyEvent));
  }
  function replay(forward){
    if(!active||drag)return;
    const from=forward?room.redo:room.history,to=forward?room.history:room.redo;
    const move=from.at(-1);
    if(!move)return;
    const {id}=move,offset=forward?move.offset:move.expected;
    select(id);
    if(!allowed(id,offset)){sync(true);return;}
    to.push(from.pop());
    moveMesh(id,offset);
    saves.enqueue(room,id,offset);
  }
  function leave(rebuildRoom){
    cancelDrag();
    clearBox();
    selected=null;
    active=false;
    if(rebuildRoom&&plan)rebuild(plan.withFurnitureOffsets(room.offsets),null);
    meshes.clear();
    canvas.classList.remove("moving-interior-furniture");
    sync();
  }
  toggle.onclick=()=>{
    if(!ready||!plan?.furnitureLayoutId)return;
    if(active)return leave(true);
    active=true;
    canvas.classList.add("moving-interior-furniture");
    meshBase={...room.offsets};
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
    sync();
  };
  list.onchange=()=>{select(list.value);list.blur();};
  retry.onclick=()=>void saves.recover(room,false);
  discard.onclick=()=>void saves.recover(room,true);
  reset.onclick=()=>{if(selected&&!drag)commit(selected,EMPTY_FURNITURE_OFFSET);};
  undo.onclick=()=>replay(false);
  redo.onclick=()=>replay(true);
  canvas.addEventListener("pointerdown",event=>{
    if(!active||event.button!==0||event.shiftKey||drag)return;
    captureRay(event);
    const picked=ray.intersectObjects([...meshes.values()],false)[0];
    if(!picked){select(null);return;}
    const id=[...meshes].find(([,mesh])=>mesh===picked.object)?.[0];
    if(!id)return;
    consume(event);
    list.blur();
    select(id);
    plane.constant=-picked.point.y;
    drag={id,pointer:event.pointerId,x:picked.point.x,z:picked.point.z,offset:at(id),candidate:at(id),
      allowed:furniturePlacementCheck(plan,id,room.offsets)};
    canvas.setPointerCapture(event.pointerId);
  },true);
  canvas.addEventListener("pointermove",event=>{
    if(drag?.pointer!==event.pointerId)return;
    consume(event);
    captureRay(event);
    if(!ray.ray.intersectPlane(plane,hit))return;
    const d=drag;
    const target=[cm(d.offset[0]+hit.x-d.x),cm(d.offset[1]+hit.z-d.z)];
    const valid=d.allowed(target);
    if(valid)d.candidate=target;
    else {
      // Keep the piece at the closest clear edge along this pointer step.
      // A clear target on the far side of another piece is always reachable.
      let outside=target;
      for(let i=0;i<8;i++){
        const mid=[cm((outside[0]+d.candidate[0])/2),cm((outside[1]+d.candidate[1])/2)];
        if(sameFurnitureOffset(mid,d.candidate)||sameFurnitureOffset(mid,outside))break;
        if(d.allowed(mid))d.candidate=mid;
        else outside=mid;
      }
    }
    selectionBox.material.color.setHex(valid?0x76eab1:0xffbc63);
    moveMesh(d.id,d.candidate);
  },true);
  canvas.addEventListener("pointerup",event=>{
    if(drag?.pointer!==event.pointerId)return;
    consume(event);
    const {id,candidate}=drag;
    drag=null;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    if(selectionBox)selectionBox.material.color.setHex(0x76eab1);
    commit(id,candidate);
  },true);
  for(const name of ["pointercancel","lostpointercapture"])canvas.addEventListener(name,event=>{
    if(drag?.pointer===event.pointerId)cancelDrag();
  },true);
  window.addEventListener("blur",cancelDrag);
  const cm=n=>Math.round(n*100)/100;
  const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  window.addEventListener("keydown",e=>{
    if(!active)return;
    if(e.code==="Escape"&&drag){consume(e);cancelDrag();return;}
    if(drag||e.altKey||e.target.isContentEditable||e.target.matches?.("input,textarea,select"))return;
    if(e.ctrlKey||e.metaKey){
      if(e.code==="KeyZ"||e.code==="KeyY"){consume(e);replay(e.shiftKey||e.code==="KeyY");}
      return;
    }
    if(!selected||!arrows[e.code])return;
    consume(e);
    const [x,z]=arrows[e.code],step=e.shiftKey ? .1 : .01;
    const c=Math.cos(renderer.azimuth),s=Math.sin(renderer.azimuth),[dx,dz]=at(selected);
    commit(selected,[cm(dx+step*(x*c+z*s)),cm(dz+step*(z*c-x*s))],e);
  },true);
  window.addEventListener("beforeunload",e=>{if(saves.pending()){e.preventDefault();e.returnValue="";}});
  if(local)void saves.load().then(()=>{
    ready=true;
    if(plan){
      room=saves.open(plan);
      if(plan.props.some(p=>p.editId&&!sameFurnitureOffset(at(p.editId),furnitureOffset(room.key,p.editId))))
        rebuild(plan.withFurnitureOffsets(room.offsets),null);
    }
    sync();
  });
  sync();
  return {
    configure(next){
      if(active)leave(false);
      plan=next?.furnitureLayoutId?next:null;
      room=plan&&ready?saves.open(plan):null;
      sync();
    },
    preview(p){return p?.furnitureLayoutId&&ready?p.withFurnitureOffsets(saves.open(p).offsets):p;},
    get active(){return active;},
  };
}
