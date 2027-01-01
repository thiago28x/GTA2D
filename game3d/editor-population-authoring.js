import * as THREE from "three";
import { EditorPirates } from "./editor-pirates.js";
import { POPULATION_CELL, MAX_POPULATION_ANCHORS, MAX_POPULATION_CELLS, MAX_AUTHORED_PEOPLE, MAX_WILDLIFE,
  POPULATION_PRESETS, POPULATION_MIXES, WILDLIFE, emptyPopulation, populationName,
  paintPopulation, populationCellCenter, isWildlife } from "../shared/population-authoring.js";
import { surfaceHeight, isOnLandOrBridge, OCEAN_SURFACE_Y } from "../shared/island-math.js";
const $=id=>document.getElementById(id);
const clamp=(x,min,max,fallback)=>Number.isFinite(x)?Math.max(min,Math.min(max,x)):fallback;
const deg=r=>Math.round(((r*180/Math.PI)%360+360)%360);
const copy=v=>structuredClone(v??emptyPopulation());

export class EditorPopulationAuthoring{
  constructor(scene,{read,write,commit,heightMap,redraw,status,validateActor,actorPosition,previewActor,screenPoint,setCursor,readPirates,writePirates,pirateLayout}){
    Object.assign(this,{read,write,commit,heightMap,redraw,status,validateActor,actorPosition,previewActor,screenPoint,setCursor});
    this.group=new THREE.Group();this.group.name="Population authoring";scene.add(this.group);this.group.visible=false;
    this.active=false;this.tab="place";this.action="select";this.selected=null;this.stroke=null;this.dragActor=null;
    this.overlayFrame=0;this.seq=0;
    this.pirates=new EditorPirates(scene,{read:readPirates,write:writePirates,commit,heightMap,
      layout:pirateLayout,redraw,status,setCursor});
    this.resizeObserver=new ResizeObserver(()=>this.layout());
    this.resizeObserver.observe($("topbar"));
    const preset=$("popPreset");
    const add=(label,items)=>{const group=document.createElement("optgroup");group.label=label;for(const [id,name] of items)group.append(new Option(name,id));preset.append(group);};
    add("Population mixes",Object.entries(POPULATION_MIXES).map(([id,p])=>[id,p.name]));
    add("People",POPULATION_PRESETS.map(p=>[p.id,p.name]).sort((a,b)=>a[1].localeCompare(b[1])));
    add("Wildlife",Object.entries(WILDLIFE).map(([id,p])=>[id,p.name]));
    preset.value="bouncer_club";
    for(const button of document.querySelectorAll("[data-pop-tab]"))button.onclick=()=>this.setTab(button.dataset.popTab);
    $("popNew").onclick=()=>{this.selected=null;this.action="place";this.refresh();this.status("Click clear ground to add an actor. Drag an existing actor to move it.");};
    $("popSelect").onclick=()=>{this.action="select";this.refresh();};
    $("popMove").onclick=()=>{if(this.selected){this.action="move";this.refresh();this.status("Click a new position for the selected actor.");}};
    $("popDelete").onclick=()=>this.deleteSelected();
    $("popAnchorList").onchange=()=>this.select($("popAnchorList").value||null);
    $("popErase").onclick=()=>{this.action=this.action==="erase"?"paint":"erase";this.refresh();};
    for(const id of ["popPreset","popSchedule","popBehavior","popHeading"]){
      $(id).onchange=()=>{
        if(this.tab==="place"&&this.selected&&this.action!=="place"){
          const data=copy(this.read()),a=data.anchors.find(a=>a.id===this.selected);
          if(a){Object.assign(a,this.style(),{heading:this.heading()});this.write(data);this.changed("Updated population placement.");}
        }else {this.style();this.refresh();}
      };
    }
    $("popCount").oninput=()=>{this.refresh();};
    $("popRadius").oninput=()=>{$("popRadiusValue").textContent=$("popRadius").value+" m";};
    $("popOverlay").onchange=()=>this.queueOverlay();
    this.setTab("place");
  }
  layout(){
    if(this.active)$("pedPanel").style.setProperty("--pop-panel-top",Math.ceil($("topbar").getBoundingClientRect().bottom+8)+"px");
  }
  style(){
    const preset=$("popPreset").value, input=$("popBehavior"), basic=this.tab==="paint"||isWildlife(preset);
    for(const option of input.options)option.disabled=basic&&!["stand","wander"].includes(option.value);
    if(input.selectedOptions[0]?.disabled)input.value=this.tab==="paint"?"wander":"stand";
    return {preset,schedule:$("popSchedule").value,behavior:input.value};
  }
  heading(){return clamp($("popHeading").valueAsNumber,0,360,0)*Math.PI/180;}
  layer(){return isWildlife(this.style().preset)?"wildlife":"humans";}
  setActive(active){
    if(this.active===active)return;
    this.cancelDrag();this.finish();this.active=active;this.group.visible=active&&this.tab!=="pirates";
    this.pirates.setActive(active&&this.tab==="pirates");
    if(active){this.refresh();this.layout();this.queueOverlay();}
    else{this.action="select";this.selected=null;this.cursor=null;this.setCursor?.("");this.clearOverlay();}
  }
  reset(){this.pirates.reset();this.cancelDrag();this.stroke=null;this.selected=null;this.action=this.tab==="paint"?"paint":"select";if(this.active){this.refresh();this.queueOverlay();}}
  setTab(tab){
    this.cancelDrag();this.finish();this.tab=tab;this.selected=null;this.cursor=null;
    this.action=tab==="paint"?"paint":"select";
    for(const b of document.querySelectorAll("[data-pop-tab]")){
      const yes=b.dataset.popTab===tab;b.classList.toggle("active",yes);b.setAttribute("aria-pressed",String(yes));
    }
    const pirates=tab==="pirates";
    $("popStyleFields").hidden=pirates;
    $("popPirateControls").hidden=!pirates;
    $("popBudget").hidden=pirates;
    document.querySelector("#pedPanel .population-preview").hidden=pirates;
    this.group.visible=this.active&&!pirates;
    this.pirates.setActive(this.active&&pirates);
    $("popPlaceControls").hidden=tab!=="place";
    $("popPaintControls").hidden=tab!=="paint";
    $("popHeadingField").hidden=tab!=="place";
    if(tab==="paint")$("popBehavior").value="wander";
    if(tab==="place")$("popBehavior").value="stand";
    this.style();this.refresh();this.queueOverlay();
  }
  select(id){
    const a=this.read()?.anchors?.find(a=>a.id===id);
    this.selected=a?.id??null;this.action="select";
    if(a){$("popPreset").value=a.preset;$("popSchedule").value=a.schedule;$("popBehavior").value=a.behavior;$("popHeading").value=deg(a.heading);}
    this.style();this.refresh();this.queueOverlay();
  }
  refresh(){
    if(this.tab==="pirates"){this.pirates.refresh();return;}
    const data=this.read()??emptyPopulation();
    let people=0,animals=0;for(const a of data.anchors)isWildlife(a.preset)?animals++:people++;
    for(const c of Object.values(data.humans))people+=c.count;
    for(const c of Object.values(data.wildlife))animals+=c.count;
    $("popCounts").textContent=people+" people · "+animals+" wildlife";
    $("popBudget").textContent="Authored limits: "+MAX_AUTHORED_PEOPLE+" people / "+MAX_WILDLIFE+" wildlife"+(people>MAX_AUTHORED_PEOPLE||animals>MAX_WILDLIFE?" · Over budget; excess sites skipped.":"");
    const selected=data.anchors.find(a=>a.id===this.selected);
    const list=$("popAnchorList"),stamp=data.anchors.map(a=>a.id+":"+a.preset+":"+a.x+":"+a.z).join("|");
    if(stamp!==this.listStamp){
      this.listStamp=stamp;list.replaceChildren(new Option("Select existing actor ("+data.anchors.length+")",""));
      for(const a of data.anchors)list.add(new Option(populationName(a.preset)+" · "+a.x.toFixed(1)+", "+a.z.toFixed(1),a.id));
    }
    list.value=selected?.id??"";
    $("popMove").disabled=!selected;$("popDelete").disabled=!selected;
    $("popNew").disabled=data.anchors.length>=MAX_POPULATION_ANCHORS;
    $("popNew").classList.toggle("active",this.action==="place");
    $("popSelect").classList.toggle("active",this.action==="select");
    $("popMove").classList.toggle("active",this.action==="move");
    $("popErase").classList.toggle("active",this.action==="erase");
    $("popPaintLayer").textContent=this.layer()==="wildlife"?"Wildlife layer · independent budget":"People layer · replaces road & beach spawns";
    $("popCount").min=this.layer()==="wildlife"?"1":"0";
    if(this.layer()==="wildlife"&&+$("popCount").value===0)$("popCount").value=1;
    $("popCountValue").textContent=$("popCount").value+" / cell";
    $("popPlaceHint").textContent=this.action==="place"?"Click open ground to add. Drag an existing actor to move.":this.action==="move"?"Click a new position or drag the actor.":"Click any actor to select. Drag to move; Delete removes it.";
    if(this.active)this.redraw();
  }
  changed(message){this.refresh();this.queueOverlay();this.commit();if(message)this.status(message);}
  // Screen-space hit testing matches the visible character, rather than a
  // fixed 3 m ground radius that was ambiguous at different camera zooms.
  hit(e,p){
    let best=null,distance=Infinity;
    const map=this.heightMap();
    const pointDistance=(a,b)=>{
      const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
      const t=den?Math.max(0,Math.min(1,((e.clientX-a.x)*dx+(e.clientY-a.y)*dy)/den)):0;
      return Math.hypot(e.clientX-a.x-t*dx,e.clientY-a.y-t*dy);
    };
    for(const anchor of this.read()?.anchors??[]){
      const actual=this.actorPosition?.(anchor.id);
      const positions=actual?[actual,{...anchor,presetId:anchor.preset}]:[{...anchor,presetId:anchor.preset}];
      for(const display of positions){
        const {x,z,heading}=display,animal=isWildlife(display.presetId);
        const floor=animal&&display.presetId==="wildlife_alligator"&&!isOnLandOrBridge(x,z,0,map)?OCEAN_SURFACE_Y-.17:surfaceHeight(x,z,map);
        if(!this.screenPoint){
          const v=Math.hypot(p.x-x,p.z-z);if(v<distance&&v<1.5){distance=v;best={anchor,display};}continue;
        }
        const sx=Math.sin(heading),sz=Math.cos(heading);
        const a=animal?this.screenPoint(x-sx*(display.presetId==="wildlife_alligator"?2.2:1),floor+.35,z-sz*(display.presetId==="wildlife_alligator"?2.2:1)):this.screenPoint(x,floor,z);
        const b=animal?this.screenPoint(x+sx*1.3,floor+.55,z+sz*1.3):this.screenPoint(x,floor+1.75,z);
        if(!a.visible&&!b.visible)continue;
        const edge=this.screenPoint(x+.5,floor,z),foot=this.screenPoint(x,floor,z);
        const radius=Math.max(8,Math.min(24,Math.hypot(edge.x-foot.x,edge.y-foot.y)+3));
        const v=pointDistance(a,b);
        if(v<=radius&&v<distance){distance=v;best={anchor,display};}
      }
    }
    return best;
  }
  validPosition(x,z,preset,ignoreId=null){
    if(preset!=="wildlife_alligator"&&!isOnLandOrBridge(x,z,.4,this.heightMap())){this.status("Place this actor on land.");return false;}
    if(this.validateActor&&!this.validateActor(x,z,preset)){this.status("Blocked location. Choose clear ground outside buildings.");return false;}
    const animal=isWildlife(preset),spacing=animal?2.2:1.2;
    if((this.read()?.anchors??[]).some(a=>a.id!==ignoreId&&isWildlife(a.preset)===animal&&Math.hypot(a.x-x,a.z-z)<spacing)){
      this.status("Too close to another placed actor.");return false;
    }
    return true;
  }
  deleteSelected(){
    if(this.tab==="pirates")return this.pirates.delete();
    if(!this.selected)return false;
    this.cancelDrag();
    const data=copy(this.read());data.anchors=data.anchors.filter(a=>a.id!==this.selected);
    this.selected=null;this.action="select";this.write(data);this.changed("Removed population placement.");
    return true;
  }
  escape(){
    if(this.tab==="pirates")return this.pirates.escape();
    if(this.cancelDrag())return true;
    if(this.tab==="place"&&(this.selected||this.action!=="select")){this.select(null);return true;}
    return false;
  }
  beginActorDrag(e,p,hit){
    if(this.tab!=="place")this.setTab("place");
    this.select(hit.anchor.id);
    this.dragActor={pointerId:e.pointerId,id:hit.anchor.id,anchor:hit.anchor,display:hit.display,
      startX:e.clientX,startY:e.clientY,groundX:p.x,groundZ:p.z,next:null};
    this.setCursor?.("grabbing");
  }
  cancelDrag(pointerId){
    const d=this.dragActor;
    if(!d||(pointerId!=null&&d.pointerId!==pointerId))return false;
    this.dragActor=null;this.previewActor?.(d.id,null);this.setCursor?.("");
    this.queueOverlay();this.redraw();return true;
  }
  down(e,p){
    if(!this.active||!p)return false;
    if(this.tab==="pirates")return this.pirates.down(p);
    if(this.tab==="place"||(this.tab==="paint"&&e.altKey)){
      const hit=this.hit(e,p);
      if(hit&&!(this.action==="move"&&hit.anchor.id!==this.selected)){
        this.beginActorDrag(e,p,hit);return true;
      }
      if(this.tab==="paint")return true;
      if(this.action==="select"){this.select(null);return true;}
      const data=copy(this.read()),heading=this.heading(),style=this.style();
      if(!this.validPosition(p.x,p.z,style.preset,this.action==="move"?this.selected:null))return true;
      if(this.action==="move"){
        const a=data.anchors.find(a=>a.id===this.selected);
        if(a){a.x=p.x;a.z=p.z;this.action="select";this.write(data);this.changed("Actor moved.");}
      }else if(data.anchors.length<MAX_POPULATION_ANCHORS){
        const id="pop-"+Date.now().toString(36)+"-"+(++this.seq).toString(36);
        data.anchors.push({id,x:p.x,z:p.z,heading,...style});
        this.write(data);this.changed("Actor placed.");
      }
      return true;
    }
    this.stroke={pointerId:e.pointerId,data:copy(this.read()),last:null,changed:false,layer:this.layer(),style:{...this.style(),count:+$("popCount").value},radius:+$("popRadius").value,erase:e.shiftKey||this.action==="erase"};
    this.move(e,p);return true;
  }
  move(e,p){
    if(!this.active||!p)return false;
    if(this.tab==="pirates")return this.pirates.move();
    const drag=this.dragActor;
    if(drag){
      if(drag.pointerId!==e.pointerId)return false;
      if(!drag.next&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<3)return true;
      const x=drag.display.x+p.x-drag.groundX,z=drag.display.z+p.z-drag.groundZ;
      drag.next={x,z,presetId:drag.display.presetId,heading:drag.anchor.heading};
      this.previewActor?.(drag.id,drag.next);
      this.queueOverlay();return true;
    }
    if(this.tab==="place"){
      const hit=this.hit(e,p);
      this.setCursor?.(hit?"grab":this.action==="place"||this.action==="move"?"crosshair":"");
      return true;
    }
    this.cursor=p;const st=this.stroke;
    if(st&&st.pointerId===e.pointerId){
      const old=st.last??p,d=Math.hypot(p.x-old.x,p.z-old.z),n=Math.max(1,Math.ceil(d/Math.max(4,st.radius*.5)));
      for(let i=1;i<=n;i++){
        const x=old.x+(p.x-old.x)*i/n,z=old.z+(p.z-old.z)*i/n;
        st.changed=paintPopulation(st.data,x,z,st.radius,st.layer,st.erase?null:st.style)||st.changed;
      }
      st.last=p;
      if(st.changed)this.write(st.data);
    }
    this.queueOverlay();return true;
  }
  finish(pointerId){
    const drag=this.dragActor;
    if(drag&&(pointerId==null||drag.pointerId===pointerId)){
      const {id,next,anchor}=drag;this.cancelDrag(pointerId);
      if(next&&Math.hypot(next.x-anchor.x,next.z-anchor.z)>.02&&this.validPosition(next.x,next.z,anchor.preset,id)){
        const data=copy(this.read()),a=data.anchors.find(a=>a.id===id);
        if(a){a.x=next.x;a.z=next.z;this.write(data);this.changed("Actor moved.");}
      }
      return true;
    }
    const st=this.stroke;if(!st||(pointerId!=null&&st.pointerId!==pointerId))return false;
    this.stroke=null;if(st.changed)this.changed(st.erase?"Population area erased.":"Population area painted.");
    return true;
  }
  leave(){this.cursor=null;if(!this.dragActor)this.setCursor?.("");this.queueOverlay();}
  queueOverlay(){
    if(!this.active||this.tab==="pirates"||this.overlayFrame)return;
    this.overlayFrame=requestAnimationFrame(()=>{this.overlayFrame=0;if(this.active&&this.tab!=="pirates")this.buildOverlay();});
  }
  clearOverlay(){
    for(const m of [...this.group.children]){m.removeFromParent();m.geometry.dispose();m.material.dispose();}
    this.redraw();
  }
  buildOverlay(){
    this.clearOverlay();const showAll=$("popOverlay").checked;
    const data=this.read()??emptyPopulation(),map=this.heightMap(),positions=[],colors=[];
    const y=(x,z)=>isOnLandOrBridge(x,z,0,map)?surfaceHeight(x,z,map)+.45:OCEAN_SURFACE_Y+.45;
    const segment=(x,z,x2,z2,color)=>{positions.push(x,y(x,z),z,x2,y(x2,z2),z2);for(let i=0;i<2;i++)colors.push(color.r,color.g,color.b);};
    if(showAll)for(const [layer,base] of [["humans",0xffb45d],["wildlife",0x94e18e]]){
      for(const [key,c] of Object.entries(data[layer])){
        const [x,z]=populationCellCenter(key),h=POPULATION_CELL/2-(layer==="wildlife"?1.5:.35);
        const color=new THREE.Color(c.count===0?0xc5cbd3:base);
        segment(x-h,z-h,x+h,z-h,color);segment(x+h,z-h,x+h,z+h,color);
        segment(x+h,z+h,x-h,z+h,color);segment(x-h,z+h,x-h,z-h,color);
        for(let i=0;i<c.count;i++){const px=x+(i-(c.count-1)*.5)*3;segment(px,z-1.3,px,z+1.3,color);}
      }
    }
    for(const anchor of data.anchors){
      if(!showAll&&anchor.id!==this.selected)continue;
      const a=this.dragActor?.id===anchor.id&&this.dragActor.next?{...anchor,...this.dragActor.next}:anchor;
      const c=new THREE.Color(a.id===this.selected?0xffffff:isWildlife(a.preset)?0x94e18e:0xffb45d);
      // An open ring around the actor leaves the actual mesh readable at
      // every zoom. Only the selected placement needs a facing arrow.
      const r=isWildlife(a.preset)?1.35:.85;
      for(let i=0;i<20;i++){const t=i*Math.PI/10,u=(i+1)*Math.PI/10;segment(a.x+Math.sin(t)*r,a.z+Math.cos(t)*r,a.x+Math.sin(u)*r,a.z+Math.cos(u)*r,c);}
      if(a.id===this.selected){
        const sx=Math.sin(a.heading),sz=Math.cos(a.heading),tipX=a.x+sx*3,tipZ=a.z+sz*3;
        segment(a.x+sx*r,a.z+sz*r,tipX,tipZ,c);
        segment(tipX,tipZ,tipX-sx*1.1+sz*.6,tipZ-sz*1.1-sx*.6,c);
        segment(tipX,tipZ,tipX-sx*1.1-sz*.6,tipZ-sz*1.1+sx*.6,c);
      }
    }
    if(showAll&&this.cursor&&this.tab==="paint"){
      const {x,z}=this.cursor,r=+$("popRadius").value,c=new THREE.Color(this.action==="erase"?0xffffff:this.layer()==="wildlife"?0x94e18e:0xffb45d);
      for(let i=0;i<32;i++){const a=i*Math.PI/16,b=(i+1)*Math.PI/16;segment(x+Math.sin(a)*r,z+Math.cos(a)*r,x+Math.sin(b)*r,z+Math.cos(b)*r,c);}
    }
    if(positions.length){
      const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
      const m=new THREE.LineSegments(g,new THREE.LineBasicMaterial({vertexColors:true,depthTest:false,depthWrite:false,toneMapped:false}));m.renderOrder=110;this.group.add(m);
    }
    this.redraw();
  }
}
