// One ordered write chain. Keep only the latest queued snapshot per resource;
// never mark a signature committed until its exact server request succeeds.
export function createStudioSaveQueue(send){
  const queued=new Map(),desired=new Map(),confirmed=new Map(),failures=new Map();
  let running=null;
  async function drain(){
    if(running)return;
    while(queued.size){
      const [key,task]=queued.entries().next().value;queued.delete(key);running=task;
      let result;
      try{
        if(!task.force&&confirmed.get(key)===task.signature)result={ok:true,skipped:true};
        else {
          const value=await send(task.payload,task.meta,key);
          confirmed.set(key,task.signature);result={ok:true,value};
        }
        failures.delete(key);
      }catch(error){confirmed.delete(key);failures.set(key,error);result={ok:false,error};}
      const superseded=desired.get(key)!==task;
      if(!superseded)desired.delete(key);
      running=null;
      task.resolve({...result,superseded});
    }
  }
  return {
    enqueue(key,payload,meta,{force=false}={}){
      const snapshot=structuredClone(payload),signature=JSON.stringify(snapshot);
      const previous=queued.get(key);
      if(previous)previous.resolve({ok:false,superseded:true,coalesced:true});
      let resolve;
      const promise=new Promise(r=>{resolve=r;});
      const task={payload:snapshot,meta,signature,force,resolve};
      desired.set(key,task);queued.set(key,task);void drain();
      return promise;
    },
    get pending(){return queued.size+(running?1:0);},
    get failed(){return failures.size;},
    hasPending(key){return desired.has(key);},
    forget(key){if(!desired.has(key)){confirmed.delete(key);failures.delete(key);}},
  };
}
