import { gameText as t, GAME_LANGUAGE } from "./game-ui-locale.js";
import { entryUrl } from "../shared/entry-i18n.js";
import { isValidMesh } from "../data/player-meshes.js";
import { WARDROBE_DEFAULT_LOOK } from "../shared/home-wardrobe.js";

const channel = "tv-wardrobe-setup";
const messages = {
  TOO_FAR:"Move closer to the wardrobe.", PROPERTY_TOUR_READ_ONLY:"Wardrobe available to the homeowner.",
  RATE_LIMITED:"One moment, please.", STALE_VISIT:"Re-enter the home.",
  TX_FAILED:"Could not change outfit. Try again.", INVALID_TRANSACTION:"Could not change outfit. Try again.",
};

export class WardrobeMenu {
  constructor({getLook, send}) {
    this.getLook = getLook;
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
      .wardrobe-frame,.wardrobe-frame iframe{width:100%;height:100%;min-width:0;min-height:0;border:0;display:block}
      body.touch-device dialog.wardrobe-menu{width:calc(100vw - var(--hud-edge,6px)*2);height:calc(100dvh - var(--hud-edge,6px)*2)}
      body.touch-device .wardrobe-menu header{padding:var(--hud-pad-sm,4px) var(--hud-pad,6px)}
      body.touch-device .wardrobe-menu h2{font-size:15px}
      body.th-game.touch-device dialog.wardrobe-menu .wardrobe-close{min-width:30px;min-height:30px;font-size:20px}
    `;
    document.head.append(css);
  }
  get open(){return this.element.open;}
  // The actual setup page owns all customization controls, rendering and
  // selection state. This host only bridges the private, in-game save.
  show(){
    if(this.open)return;
    this.pending=null;
    this.closeButton.disabled=false;
    this.element.showModal();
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
    if(!this.open||!this.frame||event.origin!==location.origin||event.source!==this.frame.contentWindow||event.data?.channel!==channel)return;
    const {type,playerMesh}=event.data;
    if(type==="ready"){
      this.post("init",{playerMesh:this.getLook()||WARDROBE_DEFAULT_LOOK});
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
    this.frame?.remove();
    this.frame=null;
    if(this.open)this.element.close();
    return true;
  }
  confirm(){
    if(!this.open||this.pending)return false;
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
