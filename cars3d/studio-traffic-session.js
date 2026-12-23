import { createStudioSaveQueue } from "./studio-save-queue.js";
import { MAX_TRAFFIC_WEIGHT } from "../shared/traffic-population.js";

const revisionPattern=/^[a-f0-9]{64}$/i;
export function trafficDraftSignature(overrides){
  return JSON.stringify(Object.entries(overrides).sort(([a],[b])=>a.localeCompare(b))
    .map(([id,value])=>[id,value.weight,value.traffic===true]));
}
function checkedState(value){
  if(value?.ok!==true||typeof value.revision!=="string"||!revisionPattern.test(value.revision)||
    !value.overrides||typeof value.overrides!=="object"||Array.isArray(value.overrides))throw Error("Invalid traffic source receipt.");
  for(const [id,override] of Object.entries(value.overrides)){
    if(["__proto__","constructor","prototype"].includes(id)||!override||typeof override!=="object"||
      !Number.isFinite(override.weight)||override.weight<0||override.weight>MAX_TRAFFIC_WEIGHT||
      (Object.hasOwn(override,"traffic")&&typeof override.traffic!=="boolean"))
      throw Error("Invalid traffic source overrides.");
  }
  return {revision:value.revision,overrides:structuredClone(value.overrides)};
}
export function createTrafficAuthoringSession(initial,{read,write}){
  let draft=structuredClone(initial),savedSignature=trafficDraftSignature(draft),revision=null;
  let writable=false,conflict=false,error=null,loading=null;
  const writes=createStudioSaveQueue(async payload=>{
    if(!writable||!revision)throw Error("Reload current traffic overrides before saving.");
    try{
      const result=checkedState(await write({...payload,expectedRevision:revision}));
      if(trafficDraftSignature(result.overrides)!==trafficDraftSignature(payload.overrides)){
        writable=false;throw Error("Traffic save did not confirm the exact draft. Reload saved overrides.");
      }
      revision=result.revision;savedSignature=trafficDraftSignature(result.overrides);error=null;
      return result;
    }catch(cause){
      error=cause;
      if(cause.code==="revision_conflict"){writable=false;conflict=true;}
      throw cause;
    }
  });
  const dirty=()=>trafficDraftSignature(draft)!==savedSignature;
  return {
    get draft(){return draft;},
    get dirty(){return dirty();},
    get writable(){return writable&&!loading;},
    get conflict(){return conflict;},
    get error(){return error;},
    get loading(){return !!loading;},
    get pending(){return writes.pending;},
    get revision(){return revision;},
    async refresh({discard=false}={}){
      if(loading)return loading;
      if(writes.pending)return {busy:true};
      writable=false;
      loading=Promise.resolve().then(async()=>{
        try{
          const result=checkedState(await read()),signature=trafficDraftSignature(result.overrides);
          // On an ambiguous response the saved file may already contain our
          // draft. Accept that exact state instead of treating it as conflict.
          if(discard||!dirty()||signature===trafficDraftSignature(draft)){
            draft=result.overrides;savedSignature=signature;revision=result.revision;
            conflict=false;error=null;writable=true;writes.forget("traffic");
            return {ok:true};
          }
          if(revision===result.revision){
            savedSignature=signature;conflict=false;error=null;writable=true;writes.forget("traffic");
            return {ok:true,retainedDraft:true};
          }
          conflict=true;error=Error("Saved traffic changed elsewhere. Reload saved overrides before editing.");
          return {ok:false,conflict:true};
        }catch(cause){error=cause;return {ok:false,error:cause};}
        finally{loading=null;}
      });
      return loading;
    },
    resetDraft(){if(writable&&!loading)draft={};},
    async save(){
      if(!writable||!revision||loading)return {ok:false,error:error??Error("Load current traffic overrides before saving.")};
      if(!dirty()&&!writes.pending)return {ok:true,skipped:true};
      return writes.enqueue("traffic",{overrides:structuredClone(draft)});
    },
  };
}
