import * as THREE from "three";
import {homePropSpec} from "../shared/home-prop-catalog.js";
import {furnitureOffset,furnitureRotY,normalizeFurnitureOffset,canPlaceInteriorFurniture,furniturePlacementCheck,
  EMPTY_FURNITURE_OFFSET,sameFurnitureOffset,baseFurnitureId,nextFurnitureDupId,
  parseFurnitureDupId} from "../shared/interior-furniture-layout.js";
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
  hint.textContent=tr("M moves. R rotates. Q/R turn selected 15° (Shift 5°). D duplicates. Drag to save. Esc cancels.",
    "M move. R gira. Q/R giram seleção 15° (Shift 5°). D duplica. Arraste para salvar. Esc cancela.",
    "M mueve. R gira. Q/R giran selección 15° (Mayús 5°). D duplica. Arrastra para guardar. Esc cancela.");
  let ready=false,plan=null,room=null,active=false,tool="move",meshBase={},drag=null,selected=null,selectionBox=null;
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
  const toolColor=()=>tool==="rotate"?0xffd27a:0x76eab1;
  function sync(blocked=false){
    panel.hidden=!local||!plan;
    controls.hidden=!active;
    toggle.textContent=!active?labels.edit:tool==="rotate"
      ?tr("Done rotating (R)","Concluir rotação (R)","Terminar giro (R)")
      :labels.done;
    toggle.setAttribute("aria-pressed",String(active));
    toggle.disabled=!ready;
    if(selectionBox&&!drag)selectionBox.material.color.setHex(toolColor());
    if(!room)return;
    reset.disabled=!selected||sameFurnitureOffset(at(selected),EMPTY_FURNITURE_OFFSET);
    reset.textContent=selected&&parseFurnitureDupId(selected)
      ?tr("Delete copy","Excluir cópia","Eliminar copia")
      :tr("Reset piece","Restaurar peça","Restaurar mueble");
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
      selectionBox=new THREE.BoxHelper(meshes.get(selected),toolColor());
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
    const dr=furnitureRotY(offset)-furnitureRotY(base);
    mesh?.position.set(dx,0,dz);
    if(mesh)mesh.rotation.y=dr;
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
    if(selectionBox)selectionBox.material.color.setHex(toolColor());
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
  function refreshRoomMeshes(selectId=selected){
    meshBase={...room.offsets};
    meshes.clear();
    rebuild(plan.withFurnitureOffsets(meshBase),meshes);
    const options=[new Option(labels.pick,"")];
    const counts=new Map();
    for(const p of plan.furnitureSource)if(meshes.has(p.editId)){
      const name=homePropSpec(p).label;
      const number=(counts.get(name)??0)+1;
      counts.set(name,number);
      options.push(new Option(number===1?name:name+" "+number,p.editId));
    }
    for(const id of Object.keys(room.offsets)){
      const dup=parseFurnitureDupId(id);
      if(!dup||!meshes.has(id))continue;
      const src=plan.furnitureSource.find(p=>p.editId===dup.sourceId);
      const name=src?homePropSpec(src).label:dup.sourceId;
      options.push(new Option(name+" #"+dup.index,id));
    }
    list.replaceChildren(...options);
    select(selectId&&meshes.has(selectId)?selectId:null);
  }
  function duplicateSelected(){
    if(!active||drag||!selected||!room)return;
    const sourceId=baseFurnitureId(selected);
    if(!plan.furnitureSource.some(p=>p.editId===sourceId))return;
    const existing=new Set([...meshes.keys(),...Object.keys(room.offsets)]);
    const newId=nextFurnitureDupId(sourceId,existing);
    const current=at(selected);
    const [cx,cz]=current,rot=furnitureRotY(current);
    const check=furniturePlacementCheck(plan,newId,room.offsets);
    const tries=[[0.6,0],[0,0.6],[-0.6,0],[0,-0.6],[0.6,0.6],[-0.6,0.6],[0.6,-0.6],[-0.6,-0.6],[1.1,0],[0,1.1],[-1.1,0],[0,-1.1],[0,0]];
    let target=null;
    for(const [dx,dz] of tries){
      const cand=normalizeFurnitureOffset(cx+dx,cz+dz,rot);
      if(check(cand)){target=cand;break;}
    }
    if(!target){sync(true);return;}
    room.history.push({id:newId,expected:EMPTY_FURNITURE_OFFSET,offset:target});
    if(room.history.length>100)room.history.shift();
    room.redo.length=0;
    saves.enqueue(room,newId,target);
    refreshRoomMeshes(newId);
  }
  function replay(forward){
    if(!active||drag)return;
    const from=forward?room.redo:room.history,to=forward?room.history:room.redo;
    const move=from.at(-1);
    if(!move)return;
    const {id}=move,offset=forward?move.offset:move.expected;
    const deletingDup=Boolean(parseFurnitureDupId(id))&&sameFurnitureOffset(offset,EMPTY_FURNITURE_OFFSET);
    if(!deletingDup&&!allowed(id,offset)){select(id);sync(true);return;}
    to.push(from.pop());
    saves.enqueue(room,id,offset);
    if(parseFurnitureDupId(id))refreshRoomMeshes(deletingDup?null:id);
    else{select(id);moveMesh(id,offset);}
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
    refreshRoomMeshes(null);
  };
  list.onchange=()=>{select(list.value);list.blur();};
  retry.onclick=()=>void saves.recover(room,false);
  discard.onclick=()=>void saves.recover(room,true);
  reset.onclick=()=>{
    if(!selected||drag)return;
    const id=selected;
    if(parseFurnitureDupId(id)){
      const expected=at(id);
      room.history.push({id,expected,offset:EMPTY_FURNITURE_OFFSET});
      if(room.history.length>100)room.history.shift();
      room.redo.length=0;
      saves.enqueue(room,id,EMPTY_FURNITURE_OFFSET);
      refreshRoomMeshes(null);
      return;
    }
    commit(id,EMPTY_FURNITURE_OFFSET);
  };
  undo.onclick=()=>replay(false);
  redo.onclick=()=>replay(true);
  canvas.addEventListener("pointerdown",event=>{
    if(!active||event.button!==0||event.shiftKey||drag)return;
    captureRay(event);
    const picked=ray.intersectObjects([...meshes.values()],false)[0];
    if(!picked){
      if(tool==="rotate"&&selected){
        consume(event);
        list.blur();
        drag={id:selected,pointer:event.pointerId,mode:"rotate",startX:event.clientX,x:0,z:0,offset:at(selected),candidate:at(selected),
          allowed:furniturePlacementCheck(plan,selected,room.offsets)};
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      select(null);return;
    }
    const id=[...meshes].find(([,mesh])=>mesh===picked.object)?.[0];
    if(!id)return;
    consume(event);
    list.blur();
    select(id);
    plane.constant=-picked.point.y;
    drag={id,pointer:event.pointerId,mode:tool,startX:event.clientX,x:picked.point.x,z:picked.point.z,offset:at(id),candidate:at(id),
      allowed:furniturePlacementCheck(plan,id,room.offsets)};
    canvas.setPointerCapture(event.pointerId);
  },true);
  canvas.addEventListener("pointermove",event=>{
    if(drag?.pointer!==event.pointerId)return;
    consume(event);
    const d=drag;
    let target;
    if(d.mode==="rotate"){
      let rot=furnitureRotY(d.offset)+(event.clientX-d.startX)*0.01;
      if(event.shiftKey){const snap=Math.PI/12;rot=Math.round(rot/snap)*snap;}
      target=normalizeFurnitureOffset(d.offset[0],d.offset[1],rot);
    }else{
      captureRay(event);
      if(!ray.ray.intersectPlane(plane,hit))return;
      target=normalizeFurnitureOffset(d.offset[0]+hit.x-d.x,d.offset[1]+hit.z-d.z,furnitureRotY(d.offset));
    }
    const valid=d.allowed(target);
    if(valid)d.candidate=target;
    else if(d.mode!=="rotate") {
      // Keep the piece at the closest clear edge along this pointer step.
      // A clear target on the far side of another piece is always reachable.
      let outside=target;
      for(let i=0;i<8;i++){
        const mid=normalizeFurnitureOffset((outside[0]+d.candidate[0])/2,(outside[1]+d.candidate[1])/2,furnitureRotY(d.offset));
        if(sameFurnitureOffset(mid,d.candidate)||sameFurnitureOffset(mid,outside))break;
        if(d.allowed(mid))d.candidate=mid;
        else outside=mid;
      }
    }
    selectionBox.material.color.setHex(valid?toolColor():0xffbc63);
    moveMesh(d.id,d.candidate);
  },true);
  canvas.addEventListener("pointerup",event=>{
    if(drag?.pointer!==event.pointerId)return;
    consume(event);
    const {id,candidate}=drag;
    drag=null;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    if(selectionBox)selectionBox.material.color.setHex(toolColor());
    commit(id,candidate);
  },true);
  for(const name of ["pointercancel","lostpointercapture"])canvas.addEventListener(name,event=>{
    if(drag?.pointer===event.pointerId)cancelDrag();
  },true);
  window.addEventListener("blur",cancelDrag);
  const cm=n=>Math.round(n*100)/100;
  const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  window.addEventListener("keydown",e=>{
    const typing=e.target.isContentEditable||e.target.matches?.("input,textarea,select");
    if(!typing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!panel.hidden&&!toggle.disabled){
      if(!e.repeat&&e.code==="KeyM"){
        consume(e);
        if(!active){tool="move";toggle.click();}
        else if(tool!=="move"){tool="move";sync();renderer.render();}
        else leave(true);
        return;
      }
      if(e.code==="KeyR"&&active&&!selected){
        if(!e.repeat){
          consume(e);
          tool=tool==="rotate"?"move":"rotate";
          sync();renderer.render();
        }
        return;
      }
    }
    if(!active)return;
    if(e.code==="Escape"&&drag){consume(e);cancelDrag();return;}
    if(drag||e.altKey||typing)return;
    if(e.ctrlKey||e.metaKey){
      if(e.code==="KeyZ"||e.code==="KeyY"){consume(e);replay(e.shiftKey||e.code==="KeyY");}
      return;
    }
    if(selected&&(e.code==="KeyQ"||e.code==="KeyR")){
      consume(e);
      if(tool!=="rotate"){tool="rotate";sync();}
      const current=at(selected),step=e.shiftKey?Math.PI/36:Math.PI/12;
      commit(selected,normalizeFurnitureOffset(current[0],current[1],furnitureRotY(current)+(e.code==="KeyQ"?-step:step)),e);
      return;
    }
    if(e.code==="KeyD"&&!e.repeat&&selected){
      consume(e);duplicateSelected();return;
    }
    if(!selected||!arrows[e.code])return;
    consume(e);
    const current=at(selected);
    if(tool==="rotate"){
      const [x]=arrows[e.code];
      if(!x)return;
      const step=e.shiftKey?Math.PI/12:Math.PI/36;
      commit(selected,normalizeFurnitureOffset(current[0],current[1],furnitureRotY(current)+x*step),e);
      return;
    }
    const [x,z]=arrows[e.code],step=e.shiftKey ? .1 : .01;
    const c=Math.cos(renderer.azimuth),s=Math.sin(renderer.azimuth);
    commit(selected,normalizeFurnitureOffset(current[0]+step*(x*c+z*s),current[1]+step*(z*c-x*s),furnitureRotY(current)),e);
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
