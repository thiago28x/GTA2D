import {homeTelevisionAt} from "../shared/home-tv.js";
import {currentLanguage} from "../shared/ui-locale.js";

const copy={
  on:["Turn on TV","Ligar a TV","Encender la tele","Accendi la TV"],
  off:["Turn off TV","Desligar a TV","Apagar la tele","Spegni la TV"],
  HOME_TV_OWNERS_ONLY:["Only the homeowner can use the TV.","Só o dono da casa pode usar a TV.","Solo el dueño de la casa puede usar la tele.","Solo il proprietario può usare la TV."],
  HOME_TV_TOO_FAR:["Step closer to the TV.","Chegue mais perto da TV.","Acércate a la tele.","Avvicinati alla TV."],
  HOME_TV_UNAVAILABLE:["The TV isn't available right now.","A TV não tá disponível agora.","La tele no está disponible ahora.","La TV non è disponibile adesso."],
};
export function homeTvText(key,locale=currentLanguage()){
  const row=Object.hasOwn(copy,key)?copy[key]:copy.HOME_TV_UNAVAILABLE;
  return row[["en","pt","es","it"].indexOf(String(locale).toLowerCase().split("-")[0])]??row[0];
}
export function homeTvPrompt(visit,position,settings,guestAction,{touch=false}={}){
  if(visit?.propertyAccess!=="owner" || visit.property?.access!=="owner")return null;
  const tv=homeTelevisionAt(visit.type,position);
  if(!tv)return null;
  const automatic=guestAction?.id==="watch" && guestAction.fixtureId===tv.fixtureId;
  const enabled=!(settings.get(tv.fixtureId)??automatic);
  const label=homeTvText(enabled?"on":"off");
  return {kind:"homeTV",fixtureId:tv.fixtureId,placement:tv.placement,enabled,label,text:touch?label:"E · "+label};
}

export function createHomeTvController({visit,settings,send,notify,clock=()=>performance.now(),receipt=()=>crypto.randomUUID()}){
  let pending=null;
  function request({fixtureId,enabled}){
    const visitId=visit()?.visitId;
    if(!visitId || pending?.visitId===visitId && clock()-pending.at<1800)return false;
    const txId=receipt(),attempt=pending={visitId,fixtureId,enabled,txId,at:clock()};
    try{if(send({fixtureId,enabled},txId))return true;}catch{}
    if(pending===attempt)pending=null;
    return false;
  }
  function receive(result){
    if(!pending || result.txId!==pending.txId || result.visitId!==pending.visitId ||
      result.visitId!==visit()?.visitId)return false;
    const {fixtureId,enabled}=pending;
    pending=null;
    if(result.ok && result.fixtureId===fixtureId && result.enabled===enabled)settings.set(fixtureId,enabled);
    else notify(homeTvText(result.code));
    return true;
  }
  return {request,receive,clear:()=>{pending=null;settings.clear();}};
}
