import { test, expect, mock } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three",()=>THREE);
const {createFenceEditor}=await import("../../game3d/editor-fences.js");
const {EditorPointerSamples}=await import("../../game3d/editor-pointer-samples.js");

function domFixture(){
  const nodes=new Map(), zero=()=>{};
  const make=()=>{
    const children=[];
    return {children,style:{},classList:{toggle:zero},append:el=>children.push(el),prepend:el=>children.unshift(el),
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
