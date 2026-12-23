import { portraitElement } from "./npc-ui.js";
import { createInteractionTree, partyInteractionTree } from "./interaction-tree.js";

// Generic party display: the caller supplies member records and valid actions.
// The initial server source is an NPC companion; player/crew cards can use
// the same id, name, status, portrait and action contract later.
export function createPartyHud(root,{label,choiceLabel,getPortrait,onAction}) {
  let members=[], selected=null, signature="", visible=true, languageKey=null;
  const tree=createInteractionTree();
  const portraits=new Map();
  root.addEventListener("pointerdown",event=>event.stopPropagation());
  function close() { if(selected===null)return; selected=null;tree.reset();render(); }
  function button(text,click,className="") {
    const el=document.createElement("button");
    el.type="button";
    if(className)el.className=className;
    if(text)el.textContent=text;
    el.addEventListener("click",event=>{event.stopPropagation();click();});
    return el;
  }
  function focusChoice(node) {
    if(!node)return;
    node.focus({preventScroll:true});
    if(node.parentElement?.scrollHeight>node.parentElement?.clientHeight)
      node.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  function render(){
    root.hidden=!visible || !members.length;
    if(root.hidden)return;
    const current=members.find(member=>member.id===selected);
    tree.set(partyInteractionTree(current?.actions,label,choiceLabel));
    const key=JSON.stringify([members,selected,tree.depth,tree.choices(),label("party_following")]);
    if(key===signature)return;
    signature=key;
    root.replaceChildren();
    for(const member of members){
      const card=button(null,()=>{
        if(selected===member.id){close();return;}
        selected=member.id;tree.reset();render();
        focusChoice(root.querySelector(".party-hud-menu button"));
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
      const focusFirst=()=>focusChoice(root.querySelector(".party-hud-menu button"));
      for(const choice of tree.choices()) {
        menu.append(button(choice.label,()=>{
          const next=tree.select(choice.id);
          if(next?.branch){render();focusFirst();}
          else if(next && onAction(member,next.action,next.value))close();
        }));
      }
      if(tree.depth)menu.append(button(label("party_back"),()=>{tree.back();render();focusFirst();}));
      const keys=document.createElement("small");
      keys.className="companion-key-hint";
      keys.textContent=label("keyboard_select")+"  |  "+label("keyboard_cycle");
      menu.append(keys);
      root.append(menu);
    }
  }
  return {update(next,enabled){
    const copy=label("party_following");
    // The client replaces the array on a new party snapshot. Frame polling
    // shouldn't rebuild or serialize the same interaction tree at 60 Hz.
    if(next===members && enabled===visible && copy===languageKey)return;
    members=next;visible=enabled;languageKey=copy;
    if(!members.some(m=>m.id===selected) || !visible){selected=null;tree.reset();}
    render();
  },close,cycle(){
    const choices=Array.from(root.querySelectorAll(".party-hud-menu button:not(:disabled)"));
    if(choices.length<2)return false;
    const index=choices.indexOf(document.activeElement);
    focusChoice(choices[(index+1)%choices.length]);
    return true;
  },confirm(){
    const menu=root.querySelector(".party-hud-menu");
    const active=document.activeElement;
    (menu?.contains(active) && active.matches("button") ? active : menu?.querySelector("button"))?.click();
  },get opened(){return selected!==null&&!root.hidden;}};
}

