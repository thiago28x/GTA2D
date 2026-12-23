import * as THREE from "three";
import { POPULATION_CELL, MAX_POPULATION_ANCHORS, MAX_POPULATION_CELLS, MAX_AUTHORED_PEOPLE, MAX_WILDLIFE,
  POPULATION_PRESETS, POPULATION_MIXES, WILDLIFE, emptyPopulation, populationName,
  paintPopulation, populationCellCenter, isWildlife } from "../shared/population-authoring.js";
import { surfaceHeight, isOnLandOrBridge, OCEAN_SURFACE_Y } from "../shared/island-math.js";
const $=id=>document.getElementById(id);
const clamp=(x,min,max,fallback)=>Number.isFinite(x)?Math.max(min,Math.min(max,x)):fallback;
const deg=r=>Math.round(((r*180/Math.PI)%360+360)%360);
const copy=v=>structuredClone(v??emptyPopulation());

export class EditorPopulationAuthoring{
  constructor(scene,{read,write,commit,heightMap,redraw,status,validateActor}){
    Object.assign(this,{read,write,commit,heightMap,redraw,status,validateActor});
    this.group=new THREE.Group();this.group.name="Population authoring";scene.add(this.group);this.group.visible=false;
    this.active=false;this.tab="road";this.action="select";this.selected=null;this.stroke=null;
    this.overlayFrame=0;this.seq=0;
    this.resizeObserver=new ResizeObserver(()=>this.layout());
    this.resizeObserver.observe($("topbar"));
    const preset=$("popPreset");
    const add=(label,items)=>{const group=document.createElement("optgroup");group.label=label;for(const [id,name] of items)group.append(new Option(name,id));preset.append(group);};
    add("Population mixes",Object.entries(POPULATION_MIXES).map(([id,p])=>[id,p.name]));
    add("People",POPULATION_PRESETS.map(p=>[p.id,p.name]).sort((a,b)=>a[1].localeCompare(b[1])));
    add("Wildlife",Object.entries(WILDLIFE).map(([id,p])=>[id,p.name]));
    preset.value="bouncer_club";
    for(const button of document.querySelectorAll("[data-pop-tab]"))button.onclick=()=>this.setTab(button.dataset.popTab);
    $("popNew").onclick=()=>{this.selected=null;this.action="place";this.refresh();this.status("Click the map to place an actor. Click Select to edit existing placements.");};
    $("popSelect").onclick=()=>{this.action="select";this.refresh();};
    $("popMove").onclick=()=>{if(this.selected){this.action="move";this.refresh();this.status("Click a new position for the selected actor.");}};
    $("popDelete").onclick=()=>{if(!this.selected)return;const data=copy(this.read());data.anchors=data.anchors.filter(a=>a.id!==this.selected);this.selected=null;this.action="select";this.write(data);this.changed("Removed population placement.");};
    $("popAnchorList").onchange=()=>this.select($("popAnchorList").value||null);
    $("popErase").onclick=()=>{this.action=this.action==="erase"?"paint":"erase";this.refresh();};
    for(const id of ["popPreset","popSchedule","popBehavior","popHeading"]){
      $(id).onchange=()=>{
        if(this.tab==="place"&&this.selected&&this.action!=="place"){
          const data=copy(this.read()),a=data.anchors.find(a=>a.id===this.selected);
          if(a){Object.assign(a,this.style(),{heading:this.heading()});this.write(data);this.changed("Updated population placement.");}
        }else this.refresh();
      };
    }
    $("popCount").oninput=()=>{this.refresh();};
    $("popRadius").oninput=()=>{$("popRadiusValue").textContent=$("popRadius").value+" m";};
    $("popOverlay").onchange=()=>this.queueOverlay();
    this.setTab("road");
  }
  layout(){
    if(this.active)$("pedPanel").style.setProperty("--pop-panel-top",Math.ceil($("topbar").getBoundingClientRect().bottom+8)+"px");
  }
  style(){return {preset:$("popPreset").value,schedule:$("popSchedule").value,behavior:$("popBehavior").value};}
  heading(){return clamp($("popHeading").valueAsNumber,0,360,0)*Math.PI/180;}
  layer(){return isWildlife(this.style().preset)?"wildlife":"humans";}
  setActive(active){
    if(this.active===active)return;
    this.finish();this.active=active;this.group.visible=active;
    if(active){this.refresh();this.layout();this.queueOverlay();}
    else{this.action="select";this.selected=null;this.clearOverlay();}
  }
  reset(){this.stroke=null;this.selected=null;this.action=this.tab==="paint"?"paint":"select";if(this.active){this.refresh();this.queueOverlay();}}
  setTab(tab){
    this.finish();this.tab=tab;this.selected=null;
    this.action=tab==="paint"?"paint":"select";
    for(const b of document.querySelectorAll("[data-pop-tab]")){
      const yes=b.dataset.popTab===tab;b.classList.toggle("active",yes);b.setAttribute("aria-pressed",String(yes));
    }
    $("popRoadControls").hidden=tab!=="road";
    $("popStyleFields").hidden=tab==="road";
    $("popPlaceControls").hidden=tab!=="place";
    $("popPaintControls").hidden=tab!=="paint";
    $("popHeadingField").hidden=tab!=="place";
    if(tab==="paint")$("popBehavior").value="wander";
    if(tab==="place")$("popBehavior").value="stand";
    this.refresh();this.queueOverlay();
  }
  select(id){
    const a=this.read()?.anchors?.find(a=>a.id===id);
    this.selected=a?.id??null;this.action="select";
    if(a){$("popPreset").value=a.preset;$("popSchedule").value=a.schedule;$("popBehavior").value=a.behavior;$("popHeading").value=deg(a.heading);}
    this.refresh();this.queueOverlay();
  }
  refresh(){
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
    $("popPlaceHint").textContent=this.action==="place"?"Click map to add; repeat for multiple actors.":this.action==="move"?"Click new position.":"Click a pin or choose an existing actor to edit.";
    if(this.active)this.redraw();
  }
  changed(message){this.refresh();this.queueOverlay();this.commit();if(message)this.status(message);}
  hit(x,z){let best=null,d=3;for(const a of this.read()?.anchors??[]){const v=Math.hypot(a.x-x,a.z-z);if(v<d){d=v;best=a;}}return best;}
  down(e,p){
    if(!this.active||this.tab==="road"||!p)return false;
    if(this.tab==="place"){
      if(this.action==="select"){this.select(this.hit(p.x,p.z)?.id);return true;}
      const data=copy(this.read()),heading=this.heading(),style=this.style();
      if(style.preset!=="wildlife_alligator"&&!isOnLandOrBridge(p.x,p.z,.4,this.heightMap())){this.status("Place this actor on land.");return true;}
      if(this.validateActor&&!this.validateActor(p.x,p.z,style.preset)){this.status("Blocked location. Choose clear ground outside buildings.");return true;}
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
    if(!this.active||this.tab!=="paint"||!p)return false;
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
    const st=this.stroke;if(!st||(pointerId!=null&&st.pointerId!==pointerId))return false;
    this.stroke=null;if(st.changed)this.changed(st.erase?"Population area erased.":"Population area painted.");
    return true;
  }
  leave(){this.cursor=null;this.queueOverlay();}
  queueOverlay(){
    if(!this.active||this.overlayFrame)return;
    this.overlayFrame=requestAnimationFrame(()=>{this.overlayFrame=0;if(this.active)this.buildOverlay();});
  }
  clearOverlay(){
    for(const m of [...this.group.children]){m.removeFromParent();m.geometry.dispose();m.material.dispose();}
    this.redraw();
  }
  buildOverlay(){
    this.clearOverlay();if(!$("popOverlay").checked)return;
    const data=this.read()??emptyPopulation(),map=this.heightMap(),positions=[],colors=[];
    const y=(x,z)=>isOnLandOrBridge(x,z,0,map)?surfaceHeight(x,z,map)+.45:OCEAN_SURFACE_Y+.45;
    const segment=(x,z,x2,z2,color)=>{positions.push(x,y(x,z),z,x2,y(x2,z2),z2);for(let i=0;i<2;i++)colors.push(color.r,color.g,color.b);};
    for(const [layer,base] of [["humans",0xffb45d],["wildlife",0x94e18e]]){
      for(const [key,c] of Object.entries(data[layer])){
        const [x,z]=populationCellCenter(key),h=POPULATION_CELL/2-(layer==="wildlife"?1.5:.35);
        const color=new THREE.Color(c.count===0?0xc5cbd3:base);
        segment(x-h,z-h,x+h,z-h,color);segment(x+h,z-h,x+h,z+h,color);
        segment(x+h,z+h,x-h,z+h,color);segment(x-h,z+h,x-h,z-h,color);
        for(let i=0;i<c.count;i++){const px=x+(i-(c.count-1)*.5)*3;segment(px,z-1.3,px,z+1.3,color);}
      }
    }
    const pointPositions=[],pointColors=[];
    for(const a of data.anchors){
      const c=new THREE.Color(a.id===this.selected?0xffffff:isWildlife(a.preset)?0x94e18e:0xffb45d);
      pointPositions.push(a.x,y(a.x,a.z)+.3,a.z);pointColors.push(c.r,c.g,c.b);
      const sx=Math.sin(a.heading),sz=Math.cos(a.heading),tipX=a.x+sx*4,tipZ=a.z+sz*4;
      segment(a.x,a.z,tipX,tipZ,c);segment(tipX,tipZ,tipX-sx*1.8+sz,tipZ-sz*1.8-sx,c);segment(tipX,tipZ,tipX-sx*1.8-sz,tipZ-sz*1.8+sx,c);
    }
    if(this.cursor&&this.tab==="paint"){
      const {x,z}=this.cursor,r=+$("popRadius").value,c=new THREE.Color(this.action==="erase"?0xffffff:this.layer()==="wildlife"?0x94e18e:0xffb45d);
      for(let i=0;i<32;i++){const a=i*Math.PI/16,b=(i+1)*Math.PI/16;segment(x+Math.sin(a)*r,z+Math.cos(a)*r,x+Math.sin(b)*r,z+Math.cos(b)*r,c);}
    }
    if(positions.length){
      const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
      const m=new THREE.LineSegments(g,new THREE.LineBasicMaterial({vertexColors:true,depthTest:false,depthWrite:false,toneMapped:false}));m.renderOrder=110;this.group.add(m);
    }
    if(pointPositions.length){
      const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pointPositions,3));g.setAttribute("color",new THREE.Float32BufferAttribute(pointColors,3));
      const m=new THREE.Points(g,new THREE.PointsMaterial({size:4,sizeAttenuation:false,vertexColors:true,depthTest:false,depthWrite:false,toneMapped:false}));m.renderOrder=111;this.group.add(m);
    }
    this.redraw();
  }
}
