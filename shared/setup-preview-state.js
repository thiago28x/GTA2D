// Small DOM-free controls used by the character picker. Pointer capture is
// managed by the view; this tracks only the owning pointer and tap/drag.
export function createSetupGesture(slop=8){
  let current=null;
  function advance(id,x,y){
    if(!current||current.id!==id)return null;
    const wasDragging=current.dragging;
    const distance=Math.hypot(x-current.startX,y-current.startY);
    if(distance>=slop)current.dragging=true;
    const deltaX=current.dragging?(wasDragging?x-current.lastX:x-current.startX):0;
    current.lastX=x;current.lastY=y;
    return {dragging:current.dragging,deltaX};
  }
  return {
    get active(){return current!==null;},
    start(id,x,y){if(current)return false;current={id,startX:x,startY:y,lastX:x,lastY:y,dragging:false};return true;},
    move:advance,
    end(id,x,y){const result=advance(id,x,y);if(!result)return null;current=null;return {...result,tap:!result.dragging};},
    cancel(id){if(!current||current.id!==id)return false;current=null;return true;},
    reset(){current=null;},
  };
}

// Auto-spin uses <=~30 paints/sec, but paints user interaction and resize
// changes immediately. When static, tell the view when it next needs a
// frame rather than running an empty animation callback every refresh.
export function setupPreviewFrame({now,lastPaint,lastInteract,pointerActive,hasModel,dirty,visible,reducedMotion,idleDelay=2500}){
  if(!visible)return {paint:false,spin:false,deltaSec:0,idleWait:null};
  const spin=Boolean(hasModel&&!pointerActive&&!reducedMotion&&now-lastInteract>=idleDelay);
  const elapsed=now-lastPaint;
  const paint=Boolean(dirty||spin&&elapsed>=1000/30-1);
  const deltaSec=spin&&paint&&Number.isFinite(elapsed)?Math.max(0,Math.min(0.05,elapsed/1000)):0;
  const idleWait=!spin&&hasModel&&!pointerActive&&!reducedMotion?Math.max(1,idleDelay-(now-lastInteract)):null;
  return {paint,spin,deltaSec,idleWait};
}
