// A store click is a navigation hint, never a paint order or charge.
import {getResprayPaintById} from "../shared/respray-paints.js";
const key=id=>"tv-showroom-respray:"+id;
const maxAge=12*60*60*1000;
export function rememberResprayHint(storage,accountId,paintId,now=Date.now()){
 if(!accountId||!getResprayPaintById(paintId))return false;
 try{storage.setItem(key(accountId),JSON.stringify({paintId,at:now}));return true;}catch{return false;}
}
export function readResprayHint(storage,accountId,now=Date.now()){
 if(!accountId)return null;
 try{
  const raw=JSON.parse(storage.getItem(key(accountId))??"null");
  return raw&&getResprayPaintById(raw.paintId)&&Number.isFinite(raw.at)&&raw.at<=now+60000&&raw.at>=now-maxAge?{paintId:raw.paintId,at:raw.at}:null;
 }catch{return null;}
}
export function initResprayShowroomLink({accountId,garageLocation,getRegion,onWaypoint}){
 if(!accountId||!garageLocation)return;
 const check=()=>{
  if(document.hidden||getRegion()!=="vice-key-1")return;
  const hint=readResprayHint(localStorage,accountId);
  if(!hint)return;
  const {x,z}=garageLocation.approach;
  if(!Number.isFinite(x)||!Number.isFinite(z))return;
  onWaypoint({x,z,name:"Pay ’n Spray"});
  try{if(readResprayHint(localStorage,accountId)?.at===hint.at)localStorage.removeItem(key(accountId));}catch{}
 };
 window.addEventListener("focus",check);
 document.addEventListener("visibilitychange",check);
 window.addEventListener("storage",event=>{if(event.key===key(accountId))check()});
 check();
}
