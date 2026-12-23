import { portraitElement } from "./npc-ui.js";

// Generic party display: the caller supplies member records and valid actions.
// The initial server source is an NPC companion; player/crew cards can use
// the same id, name, status, portrait and action contract later.
export function createPartyHud(root,{label,choiceLabel,getPortrait,onAction}) {
  let members=[], selected=null, showChoices=false, signature="", visible=true;
  const portraits=new Map();
  root.addEventListener("pointerdown",event=>event.stopPropagation());
  function close() { if(selected===null)return; selected=null;showChoices=false;render(); }
  function button(text,click,className="") {
    const el=document.createElement("button");
    el.type="button";
    if(className)el.className=className;
    if(text)el.textContent=text;
    el.addEventListener("click",event=>{event.stopPropagation();click();});
    return el;
  }
  function render(){
    root.hidden=!visible || !members.length;
    if(root.hidden)return;
    const key=JSON.stringify([members,selected,showChoices,label("party_following")]);
    if(key===signature)return;
    signature=key;
    root.replaceChildren();
    for(const member of members){
      const card=button(null,()=>{
        if(selected===member.id){close();return;}
        selected=member.id;showChoices=false;render();
        root.querySelector(".party-hud-menu button")?.focus();
      },"party-hud-member");
      const status=label("party_"+member.status);
      card.setAttribute("aria-expanded",String(member.id===selected));
      card.setAttribute("aria-label",member.name+" · "+status);
      const portraitKey=member.id+":"+member.presetId+":"+member.portrait;
      let portrait=portraits.get(portraitKey);
      if(!portrait){
        portrait=portraitElement(member,"party-hud-portrait",null,()=>getPortrait?.(member));
        portraits.set(portraitKey,portrait);
        if(portraits.size>24)portraits.delete(portraits.keys().next().value);
      }
      const text=document.createElement("span");
      text.className="party-hud-label";
      const name=document.createElement("strong"), state=document.createElement("small");
      name.textContent=member.name;state.textContent=status;
      text.append(name,state);
      card.append(portrait,text);
      root.append(card);
      if(member.id!==selected)continue;
      const menu=document.createElement("div");
      menu.className="party-hud-menu";
      menu.setAttribute("aria-label",member.name);
      const choiceAction=member.actions?.find(a=>a.choices?.length);
      if(showChoices && choiceAction){
        for(const option of choiceAction.choices){
          menu.append(button(choiceLabel(option),()=>{onAction(member,choiceAction.id,option);close();}));
        }
        menu.append(button(label("party_back"),()=>{showChoices=false;render();}));
      }else{
        for(const action of member.actions??[]){
          menu.append(button(label(action.id),()=>{
            if(action.choices?.length){showChoices=true;render();root.querySelector(".party-hud-menu button")?.focus();}
            else {onAction(member,action.id);close();}
          }));
        }
      }
      const keys=document.createElement("small");
      keys.className="companion-key-hint";
      keys.textContent=label("keyboard_select")+"  |  "+label("keyboard_cycle");
      menu.append(keys);
      root.append(menu);
    }
  }
  return {update(next,enabled){
    members=next;visible=enabled;
    if(!members.some(m=>m.id===selected) || !visible){selected=null;showChoices=false;}
    render();
  },close,cycle(){
    const choices=Array.from(root.querySelectorAll(".party-hud-menu button:not(:disabled)"));
    if(choices.length<2)return false;
    const index=choices.indexOf(document.activeElement);
    choices[(index+1)%choices.length].focus({preventScroll:true});
    return true;
  },confirm(){
    const menu=root.querySelector(".party-hud-menu");
    const active=document.activeElement;
    (menu?.contains(active) && active.matches("button") ? active : menu?.querySelector("button"))?.click();
  },get opened(){return selected!==null&&!root.hidden;}};
}

