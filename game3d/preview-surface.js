// Shared render-on-demand canvas lifecycle for dealer/holiday previews.
// The caller owns its model and renderer; this owns only size, input,
// observer, frame and context-loss listeners. No world tick or Three import.
export function createPreviewSurface(canvas,renderer,drawFrame,{
  pixelRatio=()=>Math.min(globalThis.devicePixelRatio||1,2),
  onDrag=()=>{},onError=error=>console.warn("[preview]",error),
  requestFrame=cb=>globalThis.requestAnimationFrame(cb),
  cancelFrame=id=>globalThis.cancelAnimationFrame(id),
  ResizeObserverClass=globalThis.ResizeObserver,
  viewport=globalThis.window,doc=globalThis.document,
}={}){
  let disposed=false,lost=false,failed=false,frame=null,observer=null;
  let width=0,height=0,ratio=0,pointer=null;
  const listeners=[];
  function listen(target,name,fn,options){
    if(!target?.addEventListener)return;
    target.addEventListener(name,fn,options);listeners.push(()=>target.removeEventListener(name,fn,options));
  }
  function cancelScheduled(){if(frame!==null){cancelFrame(frame);frame=null;}}
  function draw(){
    cancelScheduled();
    if(disposed||lost||failed||canvas.isConnected===false)return false;
    const w=canvas.clientWidth,h=canvas.clientHeight,d=Number(pixelRatio());
    if(!(w>0&&h>0&&Number.isFinite(d)&&d>0))return false;
    const resized=w!==width||h!==height;
    if(d!==ratio){renderer.setPixelRatio(d);ratio=d;}
    if(resized){renderer.setSize(w,h,false);width=w;height=h;}
    drawFrame({width:w,height:h,resized});return true;
  }
  function requestDraw(){
    if(disposed||lost||failed||frame!==null||doc?.hidden)return;
    frame=requestFrame(()=>{
      frame=null;
      try{draw();}catch(error){failed=true;onError(error);}
    });
  }
  function begin(event){
    if(disposed||lost||pointer||event.isPrimary===false||event.button!==0)return;
    pointer={id:event.pointerId,lastX:event.clientX};
    try{canvas.setPointerCapture?.(event.pointerId);}catch{}
  }
  function move(event){
    if(!pointer||pointer.id!==event.pointerId||disposed||lost)return;
    const dx=event.clientX-pointer.lastX;pointer.lastX=event.clientX;
    if(Number.isFinite(dx)&&dx!==0){onDrag(dx);requestDraw();}
  }
  function end(event){if(pointer?.id===event.pointerId)pointer=null;}
  function dispose(){
    if(disposed)return;
    disposed=true;cancelScheduled();
    if(pointer){try{if(canvas.hasPointerCapture?.(pointer.id))canvas.releasePointerCapture?.(pointer.id);}catch{}pointer=null;}
    observer?.disconnect();observer=null;
    for(const remove of listeners.splice(0))remove();
  }
  try{
    listen(canvas,"pointerdown",begin);
    listen(canvas,"pointermove",move);
    listen(canvas,"pointerup",end);listen(canvas,"pointercancel",end);listen(canvas,"lostpointercapture",end);
    listen(canvas,"pointerleave",event=>{if(pointer?.id===event.pointerId&&!canvas.hasPointerCapture?.(event.pointerId))end(event);});
    listen(canvas,"webglcontextlost",event=>{event.preventDefault();lost=true;pointer=null;cancelScheduled();});
    listen(canvas,"webglcontextrestored",()=>{if(disposed)return;lost=failed=false;width=height=ratio=0;requestDraw();});
    listen(doc,"visibilitychange",()=>{if(doc.hidden){pointer=null;cancelScheduled();}else requestDraw();});
    if(typeof ResizeObserverClass==="function"){observer=new ResizeObserverClass(requestDraw);observer.observe(canvas);}
    else listen(viewport,"resize",requestDraw);
  }catch(error){dispose();throw error;}
  return {draw,requestDraw,dispose,get disposed(){return disposed;}};
}

export const previewModelKey=(id,color,detailed)=>JSON.stringify([id,typeof color==="string"?color.toLowerCase():color,Boolean(detailed)]);
