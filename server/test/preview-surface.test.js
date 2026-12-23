import {test,expect} from "bun:test";
import {createPreviewSurface,previewModelKey} from "../../game3d/preview-surface.js";
class Target{
 listeners=new Map();
 addEventListener(name,fn){let set=this.listeners.get(name);if(!set){set=new Set();this.listeners.set(name,set);}set.add(fn);}
 removeEventListener(name,fn){this.listeners.get(name)?.delete(fn);}
 fire(name,event={}){for(const fn of this.listeners.get(name)??[])fn(event);}
 count(){return [...this.listeners.values()].reduce((n,set)=>n+set.size,0);}
}
function fixture({failRender=false}={}){
 const canvas=Object.assign(new Target(),{clientWidth:320,clientHeight:240,isConnected:true,captured:null,
  setPointerCapture(id){this.captured=id;},hasPointerCapture(id){return this.captured===id;},releasePointerCapture(id){if(this.captured===id)this.captured=null;}});
 const doc=Object.assign(new Target(),{hidden:false});
 let resize,ratio=1,id=0,disconnects=0;
 const frames=new Map(),sizes=[],ratios=[],draws=[],drags=[],errors=[];
 const renderer={setSize(...args){sizes.push(args)},setPixelRatio(v){ratios.push(v)}};
 class Observer{constructor(fn){resize=fn;}observe(){}disconnect(){disconnects++;}}
 const surface=createPreviewSurface(canvas,renderer,info=>{draws.push(info);if(failRender)throw Error("GPU unavailable");},{
  pixelRatio:()=>ratio,onDrag:dx=>drags.push(dx),onError:e=>errors.push(e.message),doc,
  requestFrame:fn=>{frames.set(++id,fn);return id;},cancelFrame:key=>frames.delete(key),ResizeObserverClass:Observer,
 });
 return {canvas,doc,surface,frames,sizes,ratios,draws,drags,errors,get disconnects(){return disconnects;},setRatio:v=>ratio=v,resize:()=>resize(),
  flush(){const list=[...frames.values()];frames.clear();for(const fn of list)fn(0);}};
}
const pointer=(pointerId,clientX)=>({pointerId,clientX,isPrimary:true,button:0});
test("unchanged preview frames never resize the drawing buffer repeatedly",()=>{
 const f=fixture();
 for(let i=0;i<100;i++)expect(f.surface.draw()).toBe(true);
 expect(f.draws).toHaveLength(100);expect(f.sizes).toEqual([[320,240,false]]);expect(f.ratios).toEqual([1]);
 f.canvas.clientWidth=480;f.surface.draw();expect(f.sizes).toHaveLength(2);expect(f.draws.at(-1).resized).toBe(true);
 f.setRatio(2);f.surface.draw();expect(f.ratios).toEqual([1,2]);expect(f.sizes).toHaveLength(2);expect(f.draws.at(-1).resized).toBe(false);
 f.surface.dispose();
});
test("pointer ownership batches many motions in one frame; cancel, capture loss and disposal clean up",()=>{
 const f=fixture();
 f.canvas.fire("pointerdown",pointer(1,10));
 f.canvas.fire("pointerdown",pointer(2,10));
 for(let x=11;x<=50;x++)f.canvas.fire("pointermove",pointer(1,x));
 f.canvas.fire("pointermove",pointer(2,99));
 expect(f.drags.reduce((a,b)=>a+b,0)).toBe(40);expect(f.frames.size).toBe(1);
 f.flush();expect(f.draws).toHaveLength(1);
 f.canvas.fire("pointercancel",pointer(1,50));
 f.canvas.fire("pointermove",pointer(1,70));expect(f.frames.size).toBe(0);
 f.canvas.fire("pointerdown",pointer(3,0));f.canvas.fire("pointermove",pointer(3,5));
 f.resize();f.resize();expect(f.frames.size).toBe(1);
 f.surface.dispose();f.surface.dispose();
 expect(f.frames.size).toBe(0);expect(f.canvas.count()).toBe(0);expect(f.doc.count()).toBe(0);
 expect(f.disconnects).toBe(1);expect(f.canvas.captured).toBeNull();expect(f.surface.draw()).toBe(false);
});
test("hidden/context-lost surface cancels work and restores size once on recovery",()=>{
 const f=fixture();f.surface.draw();f.resize();expect(f.frames.size).toBe(1);
 let prevented=false;f.canvas.fire("webglcontextlost",{preventDefault(){prevented=true;}});
 expect(prevented).toBe(true);expect(f.frames.size).toBe(0);expect(f.surface.draw()).toBe(false);
 f.canvas.fire("webglcontextrestored");expect(f.frames.size).toBe(1);f.flush();expect(f.sizes).toHaveLength(2);
 f.doc.hidden=true;f.doc.fire("visibilitychange");f.resize();expect(f.frames.size).toBe(0);
 f.doc.hidden=false;f.doc.fire("visibilitychange");f.flush();expect(f.draws).toHaveLength(3);
 f.canvas.isConnected=false;expect(f.surface.draw()).toBe(false);f.surface.dispose();
});
test("scheduled GPU exception reports once, exact model identity ignores equivalent paint formatting",()=>{
 const f=fixture({failRender:true});f.resize();f.flush();expect(f.errors).toEqual(["GPU unavailable"]);
 f.resize();expect(f.frames.size).toBe(0);f.surface.dispose();
 expect(previewModelKey("car","#FF0000",true)).toBe(previewModelKey("car","#ff0000",true));
 expect(previewModelKey("car","#ff0000",true)).not.toBe(previewModelKey("car","#ff0000",false));
});
