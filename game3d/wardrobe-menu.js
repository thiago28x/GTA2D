import { gameText as t, GAME_LANGUAGE } from "./game-ui-locale.js";
import {CompanionWardrobeMenu} from "./companion-wardrobe-menu.js";
import { entryUrl } from "../shared/entry-i18n.js";
import { isValidMesh } from "../data/player-meshes.js";
import { WARDROBE_DEFAULT_LOOK } from "../shared/home-wardrobe.js";

const channel = "tv-wardrobe-setup";
const messages = {
  TOO_FAR:"Move closer to the wardrobe.", PROPERTY_TOUR_READ_ONLY:"Wardrobe available to the homeowner.",
  RATE_LIMITED:"One moment, please.", STALE_VISIT:"Re-enter the home.",
  TX_FAILED:"Could not change outfit. Try again.", INVALID_TRANSACTION:"Could not change outfit. Try again.", OUTFIT_NOT_OWNED:"Get this outfit from the clothing shop first.",
};

export class WardrobeMenu {
  constructor({getLook, send,sendCompanion,activeContact,getCollectionProgress=()=>null}) {
    this.getLook = getLook;
    this.getCollectionProgress=getCollectionProgress;
    this.send = send;
    this.element = document.createElement("dialog");
    this.element.className = "wardrobe-menu";
    this.element.setAttribute("aria-label",t("Wardrobe"));
    this.element.innerHTML = '<header><h2></h2><button type="button" class="wardrobe-close">×</button></header><div class="wardrobe-frame"></div>';
    this.element.querySelector("h2").textContent=t("Wardrobe");
    this.closeButton=this.element.querySelector(".wardrobe-close");
    this.closeButton.setAttribute("aria-label",t("Close"));
    this.closeButton.onclick=()=>this.close();
    this.frameHost=this.element.querySelector(".wardrobe-frame");
    this.tabs=document.createElement("nav");
    this.tabs.className="wardrobe-tabs";
    this.tabs.innerHTML='<button type="button" data-wardrobe-tab="self"></button><button type="button" data-wardrobe-tab="companions"></button>';
    this.closeButton.before(this.tabs);
    const host=document.createElement("section");
    host.className="wardrobe-companions";
    this.element.append(host);
    this.companions=new CompanionWardrobeMenu(host,sendCompanion,activeContact);
    for(const tab of this.tabs.children)tab.onclick=()=>this.switchTab(tab.dataset.wardrobeTab==="companions");
    this.element.addEventListener("cancel",e=>{e.preventDefault();this.close();});
    document.body.append(this.element);
    window.addEventListener("message",e=>this.onMessage(e));
    const css=document.createElement("style");
    css.textContent=`
      dialog.wardrobe-menu{position:fixed;inset:0;margin:auto;width:min(820px,calc(100vw - 24px));height:min(620px,calc(100dvh - 24px));max-width:100%;max-height:100%;padding:0;border:3px solid var(--th-ink,#14142b);border-radius:0;background:var(--th-cream,#f5e8cc);color:var(--th-ink,#14142b);box-shadow:6px 6px 0 #14142b80;overflow:hidden}
      dialog.wardrobe-menu[open]{display:grid;grid-template-rows:auto minmax(0,1fr)}
      dialog.wardrobe-menu::backdrop{background:#11121c80}
      .wardrobe-menu header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 12px;border-bottom:3px solid var(--th-ink,#14142b);background:var(--th-yellow,#ffd669)}
      .wardrobe-menu h2{font-family:var(--th-display,system-ui);font-style:italic;font-size:20px;text-transform:uppercase;margin:0}
      body.th-game dialog.wardrobe-menu .wardrobe-close{clip-path:none;transform:none;font-size:23px;line-height:1;min-width:34px;min-height:34px;padding:0 5px}
      .wardrobe-menu [hidden]{display:none!important}
      .wardrobe-tabs{display:flex;gap:var(--hud-gap,8px);margin-left:auto}
      body.th-game .wardrobe-menu .wardrobe-tabs button,body.th-game .wardrobe-menu .wardrobe-companions button{
        transform:none;clip-path:none;box-shadow:none;background:#fff5da;color:#1c1934;border:2px solid #1c1934;padding:7px 12px;
        font:700 14px/1.2 system-ui;letter-spacing:normal;text-transform:none;min-height:36px;cursor:pointer}
      body.th-game .wardrobe-menu button[aria-pressed=true]{background:#242039;color:#ffdf79}
      .wardrobe-companions{display:grid;grid-template-columns:1fr 1.15fr;min-height:0;background:#fff1d4;font:600 15px/1.35 system-ui;color:#242039}
      .wardrobe-stage{display:grid;place-items:center;min-height:0;min-width:0;overflow:hidden;background:radial-gradient(ellipse at 50% 30%,#508e87,#193448);border-right:3px solid #1c1934;color:white}
      .wardrobe-stage canvas{width:100%;height:100%;min-width:0;min-height:0;touch-action:none;cursor:grab}
      .wardrobe-options,.wardrobe-outfits,.wardrobe-message{display:flex;flex-direction:column;gap:var(--hud-gap,12px)}
      .wardrobe-options{padding:var(--hud-pad,24px);margin-block:auto;overflow:auto;max-height:100%;box-sizing:border-box;min-width:0}
      .wardrobe-contact{width:100%;padding:var(--hud-pad,10px);font:700 18px system-ui;background:white;color:#242039;border:2px solid #242039;min-height:42px}
      .wardrobe-message{grid-column:1/-1;align-self:center;justify-self:center;text-align:center;padding:var(--hud-pad,14px)}
      body.th-game .wardrobe-menu .wardrobe-companions .wardrobe-outfit{display:flex;align-items:center;justify-content:space-between;gap:var(--hud-gap,8px);min-height:54px;text-align:left}
      body.th-game .wardrobe-menu .wardrobe-companions .wardrobe-outfit[aria-pressed=true]{background:#242039;color:#ffdf79}
      .wardrobe-outfit small{font-weight:600;white-space:nowrap}
      body.th-game .wardrobe-menu .wardrobe-companions .wardrobe-apply{background:#ffce50;min-height:46px}
      body.th-game .wardrobe-menu .wardrobe-companions button:disabled{opacity:.62;cursor:default}
      body.th-game.touch-device .wardrobe-menu .wardrobe-tabs button,body.th-game.touch-device .wardrobe-menu .wardrobe-companions button{padding:var(--hud-pad-sm) var(--hud-pad);font-size:12px}
      body.th-game.touch-device .wardrobe-menu .wardrobe-companions .wardrobe-outfit{min-height:44px}
      @media(max-width:560px){.wardrobe-menu h2{display:none}.wardrobe-tabs{margin:0}.wardrobe-companions{grid-template-columns:1fr;grid-template-rows:minmax(80px,1fr) auto}.wardrobe-stage{border-right:0}.wardrobe-options{margin:0}}
      .wardrobe-frame,.wardrobe-frame iframe{width:100%;height:100%;min-width:0;min-height:0;border:0;display:block}
      body.touch-device dialog.wardrobe-menu{width:calc(100vw - var(--hud-edge,6px)*2);height:calc(100dvh - var(--hud-edge,6px)*2)}
      body.touch-device .wardrobe-menu header{padding:var(--hud-pad-sm,4px) var(--hud-pad,6px)}
      body.touch-device .wardrobe-menu h2{font-size:15px}
      body.th-game.touch-device dialog.wardrobe-menu .wardrobe-close{min-width:30px;min-height:30px;font-size:20px}
    `;
    document.head.append(css);
  }
  get open(){return this.element.open;}
  switchTab(companion){
    if(this.pending || this.companions.pending)return;
    this.frameHost.hidden=companion;
    for(const tab of this.tabs.children){
      const self=tab.dataset.wardrobeTab==="self";
      tab.textContent=t(self?"My outfit":"Waifus");
      tab.setAttribute("aria-pressed",String(self!==companion));
    }
    if(companion)this.companions.show();
    else this.companions.close();
  }
  // The actual setup page owns all customization controls, rendering and
  // selection state. This host only bridges the private, in-game save.
  show(){
    if(this.open)return;
    this.pending=null;
    this.closeButton.disabled=false;
    this.element.showModal();
    this.switchTab(false);
    const url=new URL(entryUrl("setup.html",GAME_LANGUAGE));
    url.searchParams.set("wardrobe","1");
    const frame=document.createElement("iframe");
    frame.title=t("Wardrobe");
    this.frame=frame;
    frame.src=url.href;
    this.frameHost.replaceChildren(frame);
  }
  post(type,extra={}){
    this.frame?.contentWindow?.postMessage({channel,type,...extra},location.origin);
  }
  onMessage(event){
    if(!this.open||this.frameHost.hidden||!this.frame||event.origin!==location.origin||event.source!==this.frame.contentWindow||event.data?.channel!==channel)return;
    const {type,playerMesh}=event.data;
    if(type==="ready"){
      this.post("init",{playerMesh:this.getLook()||WARDROBE_DEFAULT_LOOK,ownedClothes:this.getCollectionProgress()?.ownedClothes??[]});
    }else if(type==="cancel"){
      this.close();
    }else if(type==="save"){
      if(this.pending)return;
      if(!isValidMesh(playerMesh)){this.post("result",{ok:false,message:t(messages.INVALID_TRANSACTION)});return;}
      const txId=crypto.randomUUID();
      this.pending=txId;
      this.closeButton.disabled=true;
      this.timer=setTimeout(()=>this.receive({txId,ok:false,code:"TX_FAILED"}),8000);
      try{if(!this.send(txId,playerMesh))this.receive({txId,ok:false,code:"TX_FAILED"});}
      catch{this.receive({txId,ok:false,code:"TX_FAILED"});}
    }
  }
  close(force=false){
    if(this.pending&&!force)return false;
    clearTimeout(this.timer);
    this.pending=null;
    this.companions?.close();
    this.frame?.remove();
    this.frame=null;
    if(this.open)this.element.close();
    return true;
  }
  confirm(){
    if(!this.open||this.pending)return false;
    if(this.frameHost.hidden)return this.companions.confirm();
    this.post("confirm");
    return true;
  }
  receive(result){
    if(!this.open||!this.pending||result.txId!==this.pending)return;
    clearTimeout(this.timer);
    this.pending=null;
    if(result.ok){this.close(true);return;}
    this.closeButton.disabled=false;
    this.post("result",{ok:false,message:t(messages[result.code]??messages.TX_FAILED)});
  }
}
