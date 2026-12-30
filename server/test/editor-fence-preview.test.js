import { test, expect, mock } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {createFenceEditor}=await import("../../game3d/editor-fences.js");
const {EditorPointerSamples}=await import("../../game3d/editor-pointer-samples.js");
const {mergeWidePromenadeWalks, WIDE_PROMENADE_WIDTH, DEFAULT_WALK_WIDTH}=await import("../../shared/island-walks.js");

function domFixture(){
  const nodes=new Map(), zero=()=>{};
  const make=()=>{
    const children=[],classes=new Set();
    return {children,style:{},classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name),contains:name=>classes.has(name)},append:el=>children.push(el),prepend:el=>children.unshift(el),
      querySelectorAll:()=>[],getContext:()=>new Proxy({}, {get:()=>zero})};
  };
  const get=id=>{ if(!nodes.has(id)) nodes.set(id,make());return nodes.get(id); };
  return {document:{getElementById:get,createElement:make},get,make};
}

test("rapid fence samples clip one accepted endpoint, snapped repeats skip work, and actual release commits exact geometry",()=>{
  const dom=domFixture(), old=globalThis.document;
  globalThis.document=dom.document;
  const canvas={...dom.make(),clientWidth:600,clientHeight:400};
  const camera=new THREE.OrthographicCamera(-25,25,20,-20,.1,200);
  camera.position.set(40,40,40);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const accepted=[],writes=[];
  const terrain={polygon:[[-30,-30],[30,-30],[30,30],[-30,30]]};
  const ground={fenceRuns:[],authoredFences:[],clipFenceLine:(a,b)=>{accepted.push(b);return [{a,b}];}};
  const readMap=()=>({regionId:"vice-key-1", terrain, ground:{fenceLines:[]}});
  const e=(x,id=4)=>({clientX:x,clientY:3,pointerId:id});
  try{
    const editor=createFenceEditor({canvas,camera,groundPoint:event=>({x:event.clientX,z:event.clientY}),
      snapValue:Math.round,records:new Map(),readMap,readGround:()=>ground,commit:settings=>writes.push(settings)});
    editor.setActive(true);
    dom.get("fenceDraw").onclick();
    editor.down(e(0));
    const scope=editor.dragging,pointers=new EditorPointerSamples();
    for(let n=0;n<100;n++)pointers.offer(scope,e(n/10));
    expect(pointers.offer(scope,e(100,7))).toBe(false);
    expect(pointers.drain(scope,event=>editor.move(event))).toBe(true);
    expect(accepted).toEqual([[10,3]]);
    expect(editor.move(e(10.03))).toBe(false);
    expect(editor.move(e(13,7))).toBe(false);
    expect(accepted).toEqual([[10,3]]);
    editor.up(e(13.4));
    expect(accepted.at(-1)).toEqual([13,3]);
    expect(writes[0].fenceLines).toEqual([{a:[0,3],b:[13,3],kind:"picket"}]);
    dom.get("fenceDraw").onclick();editor.down(e(0));editor.move(e(2));
    expect(editor.cancelPress(4)).toBe(true);
    editor.up(e(6));
    expect(writes.length).toBe(1);
  }finally{globalThis.document=old;}
});

test("the dashed fence guide follows clipped segments rather than the full dragged span",()=>{
  const dom=domFixture(), old=globalThis.document;
  globalThis.document=dom.document;
  const strokes=[], zero=()=>{};
  let dash=[];
  const ctx={setLineDash:d=>{dash=d;},clearRect:zero,beginPath:zero,moveTo:zero,lineTo:zero,stroke:zero,arc:zero,fill:zero};
  dom.get("fenceOverlay").getContext=()=>ctx;
  ctx.beginPath=()=>{ctx.from=ctx.to=null;};
  ctx.moveTo=(x,y)=>{ctx.from=[x,y];};
  ctx.lineTo=(x,y)=>{ctx.to=[x,y];};
  ctx.stroke=()=>strokes.push({from:ctx.from,to:ctx.to,color:ctx.strokeStyle,dash:[...dash]});
  const canvas={...dom.make(),clientWidth:600,clientHeight:400};
  const camera=new THREE.OrthographicCamera(-25,25,20,-20,.1,200);
  camera.position.set(40,40,40);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const terrain={polygon:[[-30,-30],[30,-30],[30,30],[-30,30]]};
  const ground={fenceRuns:[],authoredFences:[],clipFenceLine:(a,b)=>[{a,b:[b[0]/2,b[1]]}]};
  try{
    const editor=createFenceEditor({canvas,camera,groundPoint:event=>({x:event.clientX,z:event.clientY}),
      snapValue:Math.round,records:new Map(),
      readMap:()=>({regionId:"vice-key-1",terrain,ground:{fenceLines:[]}}),
      readGround:()=>ground,commit:()=>{}});
    editor.setActive(true);
    dom.get("fenceDraw").onclick();
    editor.down({clientX:0,clientY:3,pointerId:4});
    editor.move({clientX:20,clientY:3,pointerId:4});
    editor.render();
    const guides=strokes.filter(s=>s.color==="#ff856e"&&s.dash.length);
    expect(guides.length).toBe(1);
    const solid=strokes.filter(s=>s.color==="#ffd15a");
    expect(solid.length).toBe(1);
    expect(guides[0].to).toEqual(solid[0].to);
  }finally{globalThis.document=old;}
});

test("new fences and paths snap their ends onto nearby existing ends",()=>{
  const dom=domFixture(), old=globalThis.document;
  globalThis.document=dom.document;
  const canvas={...dom.make(),clientWidth:600,clientHeight:400};
  const camera=new THREE.OrthographicCamera(-25,25,20,-20,.1,200);
  camera.position.set(40,40,40);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const point=new THREE.Vector3();
  const screen=(x,z,dx=0,dz=0)=>{
    point.set(x,0,z).project(camera);
    return {clientX:(1+point.x)*600/2+dx,clientY:(1-point.y)*400/2+dz,pointerId:4};
  };
  const terrain={polygon:[[-30,-30],[30,-30],[30,30],[-30,30]]};
  const ground={
    fenceRuns:[
      {a:[0,3],b:[8,3],segments:[{a:[0,3],b:[8,3]}]},
      {a:[16,3],b:[24,3],segments:[{a:[16,3],b:[24,3]}]},
    ],
    authoredFences:[],clipFenceLine:(a,b)=>[{a,b}],
  };
  const writes=[],pathWrites=[];
  try{
    const editor=createFenceEditor({canvas,camera,groundPoint:event=>({x:event.clientX,z:event.clientY}),
      snapValue:Math.round,records:new Map(),
      readMap:()=>({regionId:"vice-key-1",terrain,ground:{fenceLines:[]}}),
      readGround:()=>ground,commit:settings=>writes.push(settings),
      commitPaths:walks=>pathWrites.push(walks)});
    editor.setActive(true);
    dom.get("fenceDraw").onclick();
    editor.down(screen(8,3,3,-3));
    editor.move(screen(16,3,3,3));
    editor.up(screen(16,3,3,3));
    expect(writes[0].fenceLines).toEqual([{a:[8,3],b:[16,3],kind:"picket"}]);

    editor.setActive(true);
    dom.get("pathDraw").onclick();
    editor.down(screen(8,3,-4,3));
    editor.move(screen(16,3,-3,-3));
    editor.up(screen(16,3,-3,-3));
    expect(pathWrites[0][0].points[0]).toEqual([8,3]);
    expect(pathWrites[0][0].points.at(-1)).toEqual([16,3]);
  }finally{globalThis.document=old;}
});


test("visible path badges identify the exact surface and selecting one seeds the draw picker",()=>{
  const dom=domFixture(), old=globalThis.document;
  globalThis.document=dom.document;
  const labels=[], zero=()=>{};
  const ctx={setLineDash:zero,clearRect:()=>{labels.length=0;},beginPath:zero,moveTo:zero,lineTo:zero,stroke:zero,arc:zero,fill:zero,fillRect:zero,strokeRect:zero,
    measureText:text=>({width:text.length*7}),fillText:(text,x,y)=>labels.push({text,x,y})};
  dom.get("fenceOverlay").getContext=()=>ctx;
  const canvas={...dom.make(),clientWidth:600,clientHeight:400};
  const camera=new THREE.OrthographicCamera(-25,25,20,-20,.1,200);
  camera.position.set(40,40,40);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const terrain={polygon:[[-30,-30],[30,-30],[30,30],[-30,30]],walkways:[
    {id:"boardwalk-a",name:"Beach walk",width:1.65,surface:"boardwalk",color:"Sand",points:[[-15,-10],[-6,-8]]},
    {id:"gravel-b",name:"Footpath",width:1.65,surface:"gravel",points:[[6,7],[15,9]]}
  ]};
  const written=[];
  const ground={fenceRuns:[],authoredFences:[]};
  try{
    const editor=createFenceEditor({canvas,camera,groundPoint:event=>({x:event.clientX/20,z:event.clientY/20}),
      snapValue:Math.round,records:new Map(),readMap:()=>({regionId:"vice-key-1",terrain,ground:{}}),readGround:()=>ground,
      commit:()=>{},commitPaths:walks=>{written.push(walks);terrain.walkways=walks;}});
    editor.setActive(true);editor.render();
    expect(labels.map(l=>l.text).sort()).toEqual(["Boardwalk · Sand","Gravel"]);
    const badge=labels.find(l=>l.text.startsWith("Boardwalk"));
    editor.down({clientX:badge.x,clientY:badge.y,pointerId:4});
    expect(dom.get("pathStyles").hidden).toBe(false);
    expect(dom.get("pathPatterns").children.find(b=>b.classList.contains("active")).value).toBe("boardwalk");
    expect(dom.get("pathColors").children.find(b=>b.classList.contains("active")).value).toBe("Sand");
    expect(written.length).toBe(0);
    dom.get("pathDraw").onclick();
    expect(dom.get("pathPatterns").children.find(b=>b.classList.contains("active")).value).toBe("boardwalk");
    editor.down({clientX:20,clientY:30,pointerId:4});
    editor.move({clientX:100,clientY:40,pointerId:4});
    editor.up({clientX:100,clientY:40,pointerId:4});
    expect(written[0].at(-1)).toMatchObject({surface:"boardwalk",color:"Sand"});
  }finally{globalThis.document=old;}
});

test("wide promenade pattern matches existing 4.2m promenades, seeds new draws, and converts paths cleanly",()=>{
  const dom=domFixture(), old=globalThis.document;
  globalThis.document=dom.document;
  const labels=[], zero=()=>{};
  const ctx={setLineDash:zero,clearRect:()=>{labels.length=0;},beginPath:zero,moveTo:zero,lineTo:zero,stroke:zero,arc:zero,fill:zero,fillRect:zero,strokeRect:zero,
    measureText:text=>({width:text.length*7}),fillText:(text,x,y)=>labels.push({text,x,y})};
  dom.get("fenceOverlay").getContext=()=>ctx;
  const canvas={...dom.make(),clientWidth:600,clientHeight:400};
  const camera=new THREE.OrthographicCamera(-25,25,20,-20,.1,200);
  camera.position.set(40,40,40);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const terrain={polygon:[[-30,-30],[30,-30],[30,30],[-30,30]],walkways:[
    {id:"seagrape",name:"Seagrape Ocean Promenade",width:4.2,surface:"promenade",points:[[-15,-10],[-4,-8]]},
    {id:"access",name:"Access Walk",width:2.15,surface:"promenade",points:[[6,-10],[14,-8]]},
    {id:"narrow",name:"Footpath",width:1.65,surface:"promenade",color:"Ivory",points:[[6,8],[15,10]]},
  ]};
  const written=[];
  const ground={fenceRuns:[],authoredFences:[]};
  try{
    const editor=createFenceEditor({canvas,camera,groundPoint:event=>({x:event.clientX/20,z:event.clientY/20}),
      snapValue:Math.round,records:new Map(),readMap:()=>({regionId:"vice-key-1",terrain,ground:{}}),readGround:()=>ground,
      commit:()=>{},commitPaths:walks=>{written.push(walks);terrain.walkways=walks;}});
    editor.setActive(true);editor.render();
    expect(labels.map(l=>l.text).sort()).toEqual(["Promenade","Promenade · Ivory","Wide promenade"]);

    // Selecting the existing wide promenade activates Wide promenade + Natural and seeds Draw path.
    const wideBadge=labels.find(l=>l.text==="Wide promenade");
    editor.down({clientX:wideBadge.x,clientY:wideBadge.y,pointerId:4});
    expect(dom.get("pathPatterns").children.find(b=>b.classList.contains("active")).value).toBe("wide-promenade");
    expect(dom.get("pathColors").children.find(b=>b.classList.contains("active")).value).toBe("");
    dom.get("pathDraw").onclick();
    editor.down({clientX:20,clientY:40,pointerId:4});
    editor.move({clientX:120,clientY:60,pointerId:4});
    editor.up({clientX:120,clientY:60,pointerId:4});
    const drawn=written.at(-1).at(-1);
    expect(drawn).toMatchObject({surface:"promenade",width:WIDE_PROMENADE_WIDTH});
    expect(drawn.color).toBeUndefined();

    // Selecting a narrow path and switching to Wide promenade upgrades width to 4.2m; switching back resets to 1.65m.
    editor.render();
    const narrowBadge=labels.find(l=>l.text==="Promenade · Ivory");
    editor.down({clientX:narrowBadge.x,clientY:narrowBadge.y,pointerId:4});
    const wideBtn=dom.get("pathPatterns").children.find(b=>b.value==="wide-promenade");
    const narrowBtn=dom.get("pathPatterns").children.find(b=>b.value==="promenade");
    wideBtn.onclick();
    expect(terrain.walkways.find(w=>w.id==="narrow")).toMatchObject({surface:"promenade",width:WIDE_PROMENADE_WIDTH,color:"Ivory"});
    narrowBtn.onclick();
    expect(terrain.walkways.find(w=>w.id==="narrow")).toMatchObject({surface:"promenade",width:DEFAULT_WALK_WIDTH,color:"Ivory"});

    // Recoloring a custom-width 2.15m access promenade preserves its authored width.
    editor.render();
    const accessBadge=labels.find(l=>l.text==="Promenade");
    editor.down({clientX:accessBadge.x,clientY:accessBadge.y,pointerId:4});
    dom.get("pathColors").children.find(b=>b.value==="Sand").onclick();
    expect(terrain.walkways.find(w=>w.id==="access")).toMatchObject({surface:"promenade",width:2.15,color:"Sand"});
  }finally{globalThis.document=old;}
});

test("mergeWidePromenadeWalks joins snapped matching wide promenades in either orientation and preserves junctions",()=>{
  const a={id:"a",name:"Main",width:4.2,surface:"promenade",points:[[0,0],[10,0]]};
  const bReversed={id:"b",name:"Ext",width:4.2,surface:"promenade",points:[[20,5],[15,4],[10,0]]};
  const narrow={id:"c",name:"Gate",width:2.15,surface:"promenade",points:[[10,0],[10,-8]]};
  const colored={id:"d",name:"Tinted",width:4.2,surface:"promenade",color:"Sand",points:[[20,5],[28,6]]};

  const merged=mergeWidePromenadeWalks([a,bReversed,narrow,colored]);
  expect(merged).toHaveLength(3);
  expect(merged[0].points).toEqual([[0,0],[10,0],[15,4],[20,5]]);
  expect(merged[1]).toBe(narrow);
  expect(merged[2]).toBe(colored);

  // 3-way T-junction of wide promenades stays unmerged so no branch is dropped.
  const t1={id:"t1",name:"T1",width:4.2,surface:"promenade",points:[[0,0],[10,0]]};
  const t2={id:"t2",name:"T2",width:4.2,surface:"promenade",points:[[10,0],[20,0]]};
  const t3={id:"t3",name:"T3",width:4.2,surface:"promenade",points:[[10,0],[10,10]]};
  expect(mergeWidePromenadeWalks([t1,t2,t3])).toHaveLength(3);

  // Closed loop terminates cleanly without losing segments.
  const l1={id:"l1",name:"L1",width:4.2,surface:"promenade",points:[[0,0],[10,0]]};
  const l2={id:"l2",name:"L2",width:4.2,surface:"promenade",points:[[10,0],[10,10]]};
  const l3={id:"l3",name:"L3",width:4.2,surface:"promenade",points:[[10,10],[0,0]]};
  const loop=mergeWidePromenadeWalks([l1,l2,l3]);
  expect(loop).toHaveLength(1);
  expect(loop[0].points).toEqual([[0,0],[10,0],[10,10],[0,0]]);
});
