import {interiorRoom} from "../shared/interiors.js";
import {homeSeatAt} from "../shared/home-seats.js";
import {homeSeatText} from "./home-seat-copy.js";

export function createHomeSeatController({visit,visual,send,notify,clock=()=>performance.now(),receipt=()=>crypto.randomUUID()}) {
  let pending=null,seated=null;
  function trySend(op,txId){try{return send(op,txId);}catch{return false;}}

  function request(op){
    const activeVisit=visit();
    if(!activeVisit?.visitId)return false;
    if(pending){
      if(pending.visitId===activeVisit.visitId && clock()-pending.at<2500)return false;
      invalidate();
    }
    const txId=receipt(),attempt=pending={txId,visitId:activeVisit.visitId,at:clock()};
    // Solo loopback may acknowledge during send.
    if(trySend(op,txId))return true;
    if(pending===attempt)pending=null;
    return false;
  }
  // Drop an unacknowledged seat at both ends. Standing is idempotent
  // and intentionally has no new pending request or movement lock.
  function invalidate(){
    const current=visit()?.visitId;
    const relevant=Boolean(current && (pending?.visitId===current || seated?.visitId===current));
    clear();
    if(relevant)trySend("stand",receipt());
  }
  function update({moving=false,jumping=false,interrupted=false,position=null}){
    const anchor=seated?.seat?.approach;
    const displaced=position && anchor && Math.hypot(position.x-anchor.x,position.z-anchor.z)>1.06;
    if((pending || seated) && (moving || jumping || interrupted || displaced ||
        (pending && clock()-pending.at>=2500)))invalidate();
  }
  function receive(result){
    if(!pending || result.txId!==pending.txId || pending.visitId!==visit()?.visitId ||
      result.visitId!==pending.visitId)return false;
    pending=null;
    if(result.ok){
      seated=result.seat?{seat:result.seat,visitId:result.visitId}:null;
      visual.set(result.seat??null);
    }
    else notify(homeSeatText(result.code));
    return true;
  }
  function prompt(position,{standOnly=false,touch=false,guestFixture=null}={}){
    const v=visit();
    if(v?.propertyAccess!=="owner" || v.property?.access!=="owner")return null;
    const label=homeSeatText(standOnly?"stand":"sit");
    const text=touch?label:"E · "+label;
    if(standOnly)return visual.active?{kind:"standHomeSeat",text,label}:null;
    const seat=homeSeatAt(v.type,position,{guestFixture,cast:v.cast});
    if(!seat)return null;
    const placement=interiorRoom(v.type).props[Number(seat.fixtureId.split(":")[1])];
    return {kind:"sitHomeSeat",placement,text,label};
  }
  function clear(){pending=null;seated=null;visual.clear();}
  return {request,update,receive,prompt,clear,invalidate};
}
