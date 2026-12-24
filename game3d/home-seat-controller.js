import {interiorRoom} from "../shared/interiors.js";
import {homeSeatAt} from "../shared/home-seats.js";
import {homeSeatText} from "./home-seat-copy.js";

export function createHomeSeatController({visit,visual,send,notify,clock=()=>performance.now(),receipt=()=>crypto.randomUUID()}) {
  let pending=null;
  function request(op){
    const activeVisit=visit();
    if(!activeVisit?.visitId || pending && clock()-pending.at<2500)return false;
    const txId=receipt(),attempt=pending={txId,visitId:activeVisit.visitId,at:clock()};
    // Solo loopback may acknowledge during send.
    if(send(op,txId))return true;
    if(pending===attempt)pending=null;
    return false;
  }
  function update({moving=false,jumping=false,interrupted=false}){
    if(moving && (pending || visual.active)){
      pending=null;
      visual.clear();
    }else if((jumping || interrupted) && visual.active && !pending){
      if(request("stand"))visual.stand();
    }
  }
  function receive(result){
    if(!pending || result.txId!==pending.txId || pending.visitId!==visit()?.visitId ||
      result.visitId!==pending.visitId)return false;
    pending=null;
    if(result.ok)visual.set(result.seat??null);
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
  function clear(){pending=null;visual.clear();}
  return {request,update,receive,prompt,clear};
}
