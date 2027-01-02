import {
  CATCH_REGION, CATCH_ROUTE_KEY, catchBoatPoints, catchDistance, newCatchRoute, normalizeCatchRoute, readCatchRoute,
} from "../shared/catch-day-studio.js";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";
import { sameProjectionValues } from "./editor-projection-state.js";

const SVG="http://www.w3.org/2000/svg";
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const shape=(tag,attrs={})=>{const n=document.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
const labelFor=(kind,i,p)=>kind==="launch"?"Boat spawn":kind==="finish"?"Finish berth":
  kind==="drop"?"Splash "+(i+1):p.drop===undefined?"Plane waypoint "+(i+1):"Plane drop "+(p.drop+1);
const KEY=(kind,i)=>kind+":"+i;
const headingPoint=(p,length)=>({x:p.x+Math.sin(p.heading)*length,z:p.z+Math.cos(p.heading)*length});
const radiusPoint=p=>({x:p.x+p.radius,z:p.z});

export function createCatchRouteEditor({canvas,overlay,pointAt,focus,requestDraw,status,onToggle}) {
  const section=el("section",null,"story-mission-list story-catch-editor");
  const toggle=el("button","Catch of the Day","item story-list-mission catch-open");
  toggle.type="button";
  const badge=el("small","Studio draft");
  toggle.prepend(el("span","+","story-index"));
  toggle.append(badge);
  const form=el("div",null,"catch-form");
  const help=el("p","Drag a point, pickup radius or heading arrow on the map. This draft stays in this browser and is read by Mission Studio.","story-preview");
  const note=el("p",null,"story-preview catch-status");
  note.setAttribute("role","status");
  const tools=el("div",null,"row");
  const rows=el("div",null,"catch-point-list");
  const controls=el("div",null,"row");
  const properties=el("div",null,"fields");
  const addButton=(where,text,fn)=>{const b=el("button",text);b.type="button";b.onclick=fn;where.append(b);return b;};
  addButton(tools,"Fit route",()=>fit());
  const undoBtn=addButton(tools,"Undo",()=>undo());
  addButton(tools,"Restore starter",()=>{if(confirm("Replace the Catch of the Day draft with its starter route?"))commit(newCatchRoute());});
  addButton(controls,"Add plane waypoint",()=>{
    const i=selected.kind==="plane"?Math.min(selected.i,route.plane.length-2):0;
    commitEdit(next=>{
      const a=next.plane[i],b=next.plane[i+1];
      next.plane.splice(i+1,0,{x:(a.x+b.x)/2,z:(a.z+b.z)/2,altitude:(a.altitude+b.altitude)/2});
    },{kind:"plane",i:i+1});
  });
  const del=addButton(controls,"Remove waypoint",()=>{
    if(selected.kind!=="plane"||route.plane[selected.i].drop!==undefined||selected.i===0||selected.i===route.plane.length-1)return;
    commitEdit(next=>next.plane.splice(selected.i,1),{kind:"plane",i:selected.i-1});
  });
  const studio=el("a","Open Mission Studio");
  studio.href="/missions.html?mission=catch_of_the_day";
  studio.target="_blank";
  studio.rel="noopener";
  controls.append(studio);
  form.append(help,tools,rows,properties,controls,note);
  section.append(toggle,form);

  const svg=shape("svg",{"aria-hidden":"true",class:"catch-route-svg"});
  const defs=shape("defs");
  for(const type of ["water","air","warning"]){
    const marker=shape("marker",{id:"catch-route-"+type,markerWidth:7,markerHeight:7,viewBox:"0 0 10 10",refX:7,refY:5,orient:"auto"});
    marker.append(shape("path",{d:"M0 0 10 5 0 10Z",class:"catch-arrow-"+type}));
    defs.append(marker);
  }
  const lines=shape("g");
  svg.append(defs,lines);
  const pins=el("div",null,"story-map-labels catch-route-pins");
  overlay.append(svg,pins);

  let open=false,map=null,water=null,queryEpoch=0,route=readCatchRoute(localStorage),selectionKey="";
  let selected={kind:"launch",i:0},drag=null,preview=null,stamp=null,revision=0,notice="";
  let handles=[],legs=[],ring=null,guide=null;
  const undoStack=[];
  const item=(r,kind,i)=>kind==="plane"?r.plane[i]:kind==="drop"?r.drops[i]:r[kind];
  const activeRoute=()=>preview??route;
  const pick=(r)=>item(r,selected.kind,selected.i);
  const descriptors=r=>[{kind:"launch",i:0},...r.drops.map((p,i)=>({kind:"drop",i})),
    {kind:"finish",i:0},...r.plane.map((p,i)=>({kind:"plane",i}))];
  function warning(text){notice=text;refreshNote();}
  function refreshNote() {
    const r=activeRoute(), b=catchBoatPoints(r);
    const invalid=water?b.filter(p=>!water.clear(p.x,p.z)).length:0;
    const blocked=water?b.slice(1).filter((p,i)=>!water.clearLeg(b[i],p)).length:0;
    const length=Math.round(b.slice(1).reduce((n,p,i)=>n+catchDistance(b[i],p),0));
    const msg=water?(invalid||blocked?`${invalid} blocked points · ${blocked} blocked boat legs`:length+" m · Boat route clear"):"Checking water clearance…";
    note.textContent=[msg,notice].filter(Boolean).join(" · ");
    note.classList.toggle("story-warning",Boolean(invalid||blocked||notice.startsWith("Could not")));
  }
  function fit(){
    focus(null,[...catchBoatPoints(route),...route.plane].map(p=>[p.x,OCEAN_SURFACE_Y,p.z]));
  }
  function persist(next) {
    try { localStorage.setItem(CATCH_ROUTE_KEY,JSON.stringify(next)); warning("Draft saved"); }
    catch { warning("Could not save in this browser. Keep this tab open."); }
  }
  function commit(candidate,newSelection=selected,{undoable=true}={}) {
    const next=normalizeCatchRoute(candidate);
    if(!next){warning("Could not use that point or dimension.");return false;}
    if(JSON.stringify(next)===JSON.stringify(route))return false;
    if(undoable)undoStack.push(route);
    route=next;selected=newSelection;
    persist(next);
    rebuild();
    requestDraw();
    return true;
  }
  function commitEdit(fn,newSelection){
    const next=structuredClone(route);
    fn(next);
    return commit(next,newSelection);
  }
  function undo() {
    if(!open||!undoStack.length)return false;
    const previous=undoStack.pop();
    if(!item(previous,selected.kind,selected.i))selected={kind:"launch",i:0};
    return commit(previous,selected,{undoable:false});
  }
  function select(kind,i,center=false){
    selected={kind,i};
    if(center)focus(null,[[pick(route).x,OCEAN_SURFACE_Y,pick(route).z]]);
    if(selectionKey!==KEY(kind,i))rebuildSelection();
    requestDraw();
  }
  function setOpen(value) {
    if(value&&map?.regionId!==CATCH_REGION)return;
    if(open===value)return;
    open=value;
    cancel();
    toggle.setAttribute("aria-expanded",String(open));
    toggle.classList.toggle("selected",open);
    form.hidden=pins.hidden=!open;
    svg.style.display=open?"":"none";
    onToggle(open);
    if(open){rebuild();fit();setMap(map);}
    requestDraw();
  }
  toggle.onclick=()=>setOpen(!open);

  function resizeInput(label,p,key,min,max,step) {
    const l=el("label",label), n=el("input");
    n.type="number";n.min=min;n.max=max;n.step=step;n.value=p[key];
    n.onchange=()=>{
      if(!n.reportValidity()||!Number.isFinite(n.valueAsNumber)){n.value=p[key];return;}
      commitEdit(d=>{pick(d)[key]=n.valueAsNumber;});
    };
    l.append(n);properties.append(l);
  }
  function rebuildSelection(){
    selectionKey=KEY(selected.kind,selected.i);
    for(const row of rows.children)row.classList.toggle("selected",row.dataset.point===selectionKey);
    for(const {button,key,style} of handles)button.classList.toggle("selected",key===selectionKey&&style==="pin");
    const p=pick(route);
    properties.replaceChildren();
    if(p.radius!==undefined)resizeInput("Pickup radius (m)",p,"radius",1,25,.1);
    if(p.altitude!==undefined)resizeInput("Height above water (m)",p,"altitude",2,100,.5);
    del.hidden=selected.kind!=="plane"||p.drop!==undefined||selected.i===0||selected.i===route.plane.length-1;
    revision++;
  }

  function cancel(){
    const had=!!drag;
    drag=preview=null;
    if(had){revision++;refreshNote();requestDraw();}
    return had;
  }
  function bind(button,d,style) {
    button.addEventListener("pointerdown",event=>{
      if(event.button!==0||drag)return;
      event.stopPropagation();
      select(d.kind,d.i);
      button.setPointerCapture(event.pointerId);
      drag={...d,style,pointerId:event.pointerId,sx:event.clientX,sy:event.clientY};
    });
    button.addEventListener("pointermove",event=>{
      if(drag?.pointerId!==event.pointerId)return;
      event.stopPropagation();
      if(!preview&&Math.hypot(event.clientX-drag.sx,event.clientY-drag.sy)<3)return;
      const q=pointAt(event);
      if(!q)return;
      preview??=structuredClone(route);
      const p=item(preview,d.kind,d.i);
      if(style==="radius")p.radius=Math.max(1,Math.min(25,catchDistance(p,q)));
      else if(style==="heading")p.heading=Math.atan2(q.x-p.x,q.z-p.z);
      else {p.x=q.x;p.z=q.z;}
      revision++;
      refreshNote();
      requestDraw();
    });
    button.addEventListener("pointerup",event=>{
      if(drag?.pointerId!==event.pointerId)return;
      event.stopPropagation();
      const next=preview;
      cancel();
      if(next)commit(next);
    });
    button.addEventListener("lostpointercapture",cancel);
    button.addEventListener("keydown",event=>{
      if(event.key==="Enter"||event.key===" "){event.preventDefault();select(d.kind,d.i,true);}
    });
  }
  function makeHandle(d,p,style,text) {
    const key=KEY(d.kind,d.i);
    const label=labelFor(d.kind,d.i,p);
    const button=el("button",text,"story-map-pin is-route catch-handle "+style+" "+d.kind);
    button.type="button";button.title=style==="pin"?label:"Drag to change "+style+" for "+label;
    button.setAttribute("aria-label",button.title);
    pins.append(button);
    handles.push({button,d,key,style});
    bind(button,d,style);
  }
  function rebuild(){
    if(!open)return;
    pins.replaceChildren();rows.replaceChildren();lines.replaceChildren();
    handles=[];legs=[];
    for(const d of descriptors(route)){
      const p=item(route,d.kind,d.i);
      const label=labelFor(d.kind,d.i,p);
      const row=addButton(rows,label,()=>select(d.kind,d.i,true));
      row.dataset.point=KEY(d.kind,d.i);
      makeHandle(d,p,"pin",d.kind==="launch"?"S":d.kind==="finish"?"F":d.kind==="drop"?String(d.i+1):"✈");
      if(p.radius!==undefined)makeHandle(d,p,"radius","↔");
      if(p.heading!==undefined)makeHandle(d,p,"heading","↑");
    }
    for(const [type,points] of [["water",catchBoatPoints(route)],["air",route.plane]]){
      for(let i=1;i<points.length;i++){
        const n=shape("line",{class:"catch-leg "+type});
        legs.push({n,type,i});lines.append(n);
      }
    }
    ring=shape("polygon",{class:"catch-ring"});
    guide=shape("line",{class:"catch-guide","marker-end":"url(#catch-route-water)"});
    lines.append(ring,guide);
    undoBtn.disabled=!undoStack.length;
    undoBtn.title=undoStack.length?"Undo the latest draft edit":"No draft edits to undo yet";
    rebuildSelection();refreshNote();
  }
  function setMap(next) {
    map=next;
    section.hidden=next.regionId!==CATCH_REGION;
    if(section.hidden) {setOpen(false);return;}
    if(!open)return;
    const i=++queryEpoch;
    water=null;
    refreshNote();
    void import("../shared/boat-navigation.js").then(({createBoatClearance})=>{
      if(i!==queryEpoch||!open||map!==next)return;
      water=createBoatClearance(next);
      revision++;
      refreshNote();
      requestDraw();
    });
  }
  function update(project,epoch){
    if(!open||sameProjectionValues(stamp,[epoch,revision]))return;
    stamp=[epoch,revision];
    const r=activeRoute(), b=catchBoatPoints(r);
    const xy=p=>project(p.x,OCEAN_SURFACE_Y,p.z);
    const setLine=(n,a,b)=>{
      const p=xy(a),q=xy(b);
      n.setAttribute("x1",p.x);n.setAttribute("y1",p.y);
      n.setAttribute("x2",q.x);n.setAttribute("y2",q.y);
    };
    for(const {n,type,i} of legs){
      const points=type==="water"?b:r.plane, a=points[i-1],q=points[i];
      const blocked=type==="water"&&water&&!water.clearLeg(a,q);
      n.classList.toggle("blocked",Boolean(blocked));
      n.setAttribute("marker-end","url(#catch-route-"+(blocked?"warning":type)+")");
      setLine(n,a,q);
    }
    const p=pick(r);
    ring.style.display=p.radius?"":"none";
    if(p.radius)ring.setAttribute("points",Array.from({length:32},(_,i)=>{
      const a=i*Math.PI/16;
      const s=xy({x:p.x+Math.cos(a)*p.radius,z:p.z+Math.sin(a)*p.radius});
      return Math.round(s.x)+","+Math.round(s.y);
    }).join(" "));
    guide.style.display=p.heading!==undefined?"":"none";
    if(p.heading!==undefined)setLine(guide,p,headingPoint(p,8));
    for(const {button,d,key,style} of handles) {
      const point=item(r,d.kind,d.i);
      const s=xy(style==="radius"?radiusPoint(point):style==="heading"?headingPoint(point,8):point);
      button.hidden=!s.visible||(style!=="pin"&&key!==selectionKey);
      button.style.transform="translate("+Math.round(s.x)+"px,"+Math.round(s.y)+"px)";
      button.classList.toggle("blocked",d.kind!=="plane"&&Boolean(water&&!water.clear(point.x,point.z)));
    }
  }
  form.hidden=pins.hidden=true;
  svg.style.display="none";
  return {section,get open(){return open;},setOpen,setMap,update,cancel,undo};
}
