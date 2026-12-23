// One owning pointer and one pending preview sample per animation frame.
// Pointer cancel/lost capture never commits an accidental edit.
export function createStudioPointerDrag({requestFrame=requestAnimationFrame,cancelFrame=cancelAnimationFrame}={}){
  let current=null,frame=0,sample=null;
  function flush(){
    frame=0;
    if(current&&sample!==null){const x=sample;sample=null;current.apply(x);}
  }
  function cancel(){
    if(!current)return false;
    const drag=current;current=null;
    if(frame)cancelFrame(frame);
    frame=0;sample=null;drag.rollback();drag.release?.();
    return true;
  }
  return {
    get active(){return Boolean(current);},
    start({pointerId,clientX,apply,commit,rollback,release}){
      if(current)return false;
      current={pointerId,apply,commit,rollback,release};apply(clientX);return true;
    },
    move(pointerId,clientX){
      if(current?.pointerId!==pointerId)return false;
      sample=clientX;if(!frame)frame=requestFrame(flush);return true;
    },
    end(pointerId,clientX){
      if(current?.pointerId!==pointerId)return false;
      const drag=current;if(frame)cancelFrame(frame);frame=0;sample=null;
      drag.apply(clientX);current=null;drag.release?.();drag.commit();return true;
    },
    cancelPointer(pointerId){return current?.pointerId===pointerId?cancel():false;},
    cancel,
  };
}
