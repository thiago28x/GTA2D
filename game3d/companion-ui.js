import { COMPANION_UI_COPY } from "../shared/companion-ui-copy.js";
import { translationText, translationRow } from "../shared/translation-overrides.js";
export { COMPANION_UI_COPY };
import { currentLanguage } from "../shared/ui-locale.js";
import { gameText as t } from "./game-ui-locale.js";
import {DATE_SOCIAL_ACTIONS} from "../shared/date-social.js";
import {WORLD_SOCIAL_UI_COPY} from "../shared/world-social.js";
import { createPartyHud } from "./party-hud.js";
import { companionProfile } from "../shared/companions.js";
import { COMPANION_LINES } from "../shared/companion-copy.js";

export const companionText = (key, language = null) =>
  translationRow("companions", key, language ?? currentLanguage(),
    COMPANION_UI_COPY[key] ?? WORLD_SOCIAL_UI_COPY[key] ?? (typeof key === "string" && key.startsWith("social_")
      ? DATE_SOCIAL_ACTIONS[key.slice(7)]?.copy : null)) ?? "";
export function companionActionLabel(item,offer,language=null) {
  const label=key=>companionText(key,language);
  const k=item.action==="order"?item.value+"_order"
    : ["date","meet"].includes(item.action)?item.action+"_"+item.value:item.value??item.action;
  let text=label(k);
  if(!text && offer?.label)text=label("two_orders").replace("{item}",t(offer.label,language??currentLanguage()));
  if(!text && ["date","meet"].includes(item.action))
    text=label(item.action==="date"?"go_together":"meet_there")+" · "+label("party_"+item.value);
  return text+(offer?.price?" · $"+offer.price:"")+(offer?.preferred?" · "+label("her_pick"):"");
}
export const companionLine = id => translationRow("game", COMPANION_LINES[id]?.[0], currentLanguage(), COMPANION_LINES[id]);

export function createCompanionUi({send,getContext,showLine,onActor,onPose,onScene,onEmote,onCash,onResult,onCarRefusal,getPortrait,onPartyStarted}) {
  const panel=document.createElement("aside");
  panel.id="companionPanel";
  panel.hidden=true;
  panel.setAttribute("aria-label",companionText("title"));
  document.body.append(panel);
  let state=null,signature="",candidate=null,requestedUntil=0,lastAction=null,dismissed=null;
  let members=[],lastRefusal=null,choiceIndex=0;
  const nearSpot=c=>!state?.spot || Math.hypot(c.position.x-state.spot.x,c.position.z-state.spot.z)<=state.spot.radius;
  const seen=new Set();
  const partyHud=createPartyHud(document.getElementById("partyHud"),{
    label:companionText,choiceLabel:key=>companionText("party_"+key),getPortrait,
    onAction:(member,sub,value)=>partyAction(member.id,sub,value),
  });
  const context=()=>getContext();
  const close=()=>{dismissed=state?.stage;signature="";update();};
  function button(label,callback,primary=false){
    const b=document.createElement("button");
    b.type="button";b.textContent=label;
    if(primary)b.className="companion-primary";
    b.onclick=callback;
    return b;
  }
  function availableChoices(){
    if(panel.hidden || !state || dismissed===state.stage || !context().canUse) return [];
    return Array.from(panel.querySelectorAll(".companion-primary:not(:disabled)"));
  }
  function highlightChoice(){
    const choices=availableChoices();
    if(!choices.length)return;
    choiceIndex=Math.min(choiceIndex,choices.length-1);
    choices.forEach((b,i)=>b.classList.toggle("companion-selected",i===choiceIndex));
  }
  function cycleChoice(){
    const choices=availableChoices();
    if(choices.length<2)return false;
    choiceIndex=(choiceIndex+1)%choices.length;
    highlightChoice();return true;
  }
  function confirmChoice(){
    const choices=availableChoices();
    if(!choices.length)return false;
    choices[Math.min(choiceIndex,choices.length-1)].click();return true;
  }
  function action(sub,value) {
    const c=context();
    const npcId=state?.npcId??candidate?.wireId;
    const requestKey=sub+"|"+(npcId??"")+"|"+(value??"")+"|"+(c.interior?.visitId??"")+"|"+(state?.dateId??"");
    if(requestKey===lastAction && performance.now()<requestedUntil) return false;
    if(!c.canUse)return false;
    const ok=send(sub,npcId,
      {value,sessionId:state?.id,dateId:state?.dateId,visitId:c.interior?.visitId});
    if(ok){lastAction=requestKey;requestedUntil=performance.now()+220;}
    return ok;
  }
  function partyAction(id,sub,value) {
    const member=members.find(item=>item.id===id);
    const allowed=member?.actions?.find(item=>item.id===sub);
    if(!allowed || (allowed.choices && !allowed.choices.includes(value)))return false;
    return action(sub==="party_activity"?"party_date":sub,value);
  }
  function update(){
    const c=context();
    partyHud.update(members,c.canUse);
    candidate=members.length ? null : c.candidate ?? null;
    if(state?.stage==="offer" && (!candidate || candidate.problem || state.npcId!==candidate.wireId)) {
      state=null;signature="";
    }
    const near=nearSpot(c);
    const active=state && state.stage!=="closed";
    const passiveParty=members.length && ["following","waiting","riding","boarding","alighting","home_arrival","home_guest","home_leaving"].includes(state?.stage) && !state?.target;
    if (c.canUse && candidate?.problem && !active) {
      if (lastRefusal?.id!==candidate.id || lastRefusal?.problem!==candidate.problem) {
        lastRefusal={id:candidate.id,problem:candidate.problem};
        onCarRefusal?.(candidate.wireId,candidate.problem,{explicit:false});
      }
    } else lastRefusal=null;
    const shouldShow=c.canUse && Boolean((active && !passiveParty) || candidate && !candidate.problem);
    if(!shouldShow){panel.hidden=true;return;}
    panel.hidden=false;
    const distance=state?.target && !c.interior ? Math.round(Math.hypot(c.position.x-state.target.x,c.position.z-state.target.z)) : null;
    const key=String(state?.messageId ?? state?.id ?? "")+"|"+candidate?.id+"|"+candidate?.problem+"|"+near+"|"+distance+"|"+currentLanguage()+"|"+dismissed;
    if(key===signature)return;
    signature=key;panel.replaceChildren();
    if(!active){
      const name = candidate.name || companionProfile(candidate.companionId)?.name || companionText("role");
      panel.append(button((c.touch ? "" : "[E] ") + name + " · " + companionText("open"),
        ()=>action("ride"),true));
      return;
    }
    if(dismissed===state.stage){
      panel.append(button(state.name+" · "+companionText("title"),()=>{dismissed=null;signature="";update();}));
      return;
    }
    const head=document.createElement("div");
    head.className="companion-head";
    const label=document.createElement("strong");
    label.textContent=state.name;
    const x=button("×",close);
    x.title=x.ariaLabel=companionText("close");
    head.append(label,x);panel.append(head);
    const note=document.createElement("p");
    const stageCopy=state.stage==="activity" && state.scene?.dance?"dance_floor"
      :state.stage==="finish"?"completed_hint":!near && ["table","ordered","talked"].includes(state.stage)?"go_to_seats":state.stage;
    note.textContent=companionText(state.problem??stageCopy)||companionText("title");
    if(state.target)note.textContent+=" · "+t(state.target.name)+(distance==null?"":" · "+distance+" m");
    if(state.stage==="offer")note.textContent+=" · "+companionText("affection")+" "+state.affection+" · "+companionText("trust")+" "+state.trust;
    panel.append(note);
    const actions=state.actions??[];
    for(const item of actions){
      const offer=state.itemOptions?.find(o=>o.id===item.value);
      const b=button(companionActionLabel(item,offer),()=>action(item.action,item.value),true);
      b.disabled=!near;panel.append(b);
    }
    if(c.interior && state.dateId && state.stage!=="finish"){
      const cancel=button(companionText("party_end_date"),()=>action("party_end_date"),near && actions.length>0);
      cancel.classList.add("companion-end-outing");panel.append(cancel);
    }
    if(!c.touch && actions.length>0){
      const hint=document.createElement("small");
      hint.className="companion-key-hint";
      hint.textContent=companionText("keyboard_select")+(availableChoices().length>1?"  |  "+companionText("keyboard_cycle"):"");
      panel.append(hint);
      highlightChoice();
    }

  }
  function receive(msg){
    if(msg.partyPose){onPose?.(msg.partyPose);return;}
    if(Array.isArray(msg.party)){
      if(!members.length && msg.party.length)onPartyStarted?.();
      members=msg.party;
    }
    if(Number.isFinite(msg.money))onCash?.(msg.money);
    const carRefusal=msg.carRefusal || (msg.stage==="closed" && typeof msg.problem==="string" &&
      (msg.problem.startsWith("reject_") || ["ride_unavailable","unsupported_car","pull_over"].includes(msg.problem)));
    if(carRefusal)onCarRefusal?.(msg.npcId,msg.problem,{explicit:true});
    if(!carRefusal && msg.stage!=="closed" && (msg.delta || msg.reason || msg.problem))onResult?.(msg);
    if(msg.actor || msg.removedActor)onActor?.(msg);
    if(Object.hasOwn(msg,"scene"))onScene?.(msg.scene);
    if(msg.emote)onEmote?.(msg.emote);
    if(msg.stage==="closed"){
      requestedUntil=0;
      state=null;dismissed=null;
      if(!carRefusal && (msg.delta || msg.problem || msg.reason))onResult?.(msg);
    }else{
      if(state?.stage!==msg.stage){dismissed=null;choiceIndex=0;}
      state=msg;
    }
    if(!carRefusal && msg.lineId && msg.messageId && !seen.has(msg.messageId)){
      seen.add(msg.messageId);
      if(seen.size>48)seen.delete(seen.values().next().value);
      const text=companionLine(msg.lineId);
      if(text)showLine?.(msg,text);
    }
    signature="";
    update();
  }
  return {receive,update,close,
    reset(){state=null;candidate=null;signature="";dismissed=null;choiceIndex=0;seen.clear();members=[];lastRefusal=null;partyHud.update([],false);panel.hidden=true;},
    closePartyMenu:partyHud.close,
    confirmPartyMenu:partyHud.confirm,
    cyclePartyMenu:partyHud.cycle,
    get actionMenuOpen(){return availableChoices().length>0;},
    get indoorContextReady(){
      const c=context();
      return c.canUse && c.interior && state?.visitId===c.interior.visitId &&
        nearSpot(c) && (state.actions?.length??0)>0;
    },
    confirmChoice,cycleChoice,
    contextualTalk(){return members.length>0 && action("party_talk");},
    get hasParty(){return members.length>0;},
    get activeMember(){return members.find(member=>member.memberType==="npc")??null;},
    partyAction,
    get partyMenuOpen(){return partyHud.opened;},
    get destination(){return state?.target ?? null;},
    get spot(){return state?.spot ?? null;},
    contextual(){
      const c=context();
      if(!c.canUse) return false;
      if (!state && c.candidate && !c.candidate.problem) {candidate=c.candidate;action("ride");return true;}
      if(state?.stage==="offer" && c.candidate && !c.candidate.problem){candidate=c.candidate;action("ride");return true;}
      if(c.interior && state?.visitId===c.interior.visitId && nearSpot(c) && (state.actions?.length??0)>0){
        if(dismissed===state.stage){dismissed=null;signature="";update();return true;}
        if(c.touch && state.actions.length>1){
          panel.querySelector(".companion-primary:not(:disabled)")?.focus();return true;
        }
        return confirmChoice();
      }
      return false;
    },
    get active(){return !!state;},
    get dismissible(){return !panel.hidden && !!state && dismissed!==state.stage;}
  };
}
