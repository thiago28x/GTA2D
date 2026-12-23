import { gameText as t } from "./game-ui-locale.js";
import { decodePlayerLook, withOutfitLook, TOP_STYLES, BOTTOM_STYLES, TOP_COLORS, BOTTOM_COLORS } from "../shared/player-look.js";
import { WARDROBE_DEFAULT_LOOK } from "../shared/home-wardrobe.js";

const fields = ["topStyle", "bottomStyle", "topColor", "bottomColor"];
const messages = {
  TOO_FAR:"Move closer to the wardrobe.", PROPERTY_TOUR_READ_ONLY:"Wardrobe available to the homeowner.",
  RATE_LIMITED:"One moment, please.", STALE_VISIT:"Re-enter the home.",
  TX_FAILED:"Could not change outfit. Try again.", INVALID_TRANSACTION:"Could not change outfit. Try again.",
};

export class WardrobeMenu {
  constructor({getLook, renderPreview, send}) {
    this.getLook = getLook;
    this.renderPreview = renderPreview;
    this.send = send;
    this.element = document.createElement("dialog");
    this.element.className = "wardrobe-menu";
    this.element.setAttribute("aria-label",t("Wardrobe"));
    this.element.innerHTML = '<header><h2></h2><button type="button" class="wardrobe-close">×</button></header><div class="wardrobe-body"><div class="wardrobe-preview"><img alt=""></div><section></section></div><footer><span role="status"></span><button type="button" class="wardrobe-apply"></button></footer>';
    this.element.querySelector("h2").textContent=t("Wardrobe");
    this.closeButton=this.element.querySelector(".wardrobe-close");
    this.closeButton.setAttribute("aria-label",t("Close"));
    this.closeButton.onclick=()=>this.close();
    this.applyButton=this.element.querySelector(".wardrobe-apply");
    this.applyButton.textContent=t("Wear outfit");
    this.applyButton.onclick=()=>this.confirm();
    this.fieldsEl=this.element.querySelector("section");
    this.img=this.element.querySelector("img");
    this.status=this.element.querySelector("[role=status]");
    this.element.addEventListener("cancel",e=>{e.preventDefault();this.close();});
    document.body.append(this.element);
    const css=document.createElement("style");
    css.textContent=`
      .wardrobe-menu, .wardrobe-menu *{box-sizing:border-box}
      dialog.wardrobe-menu{position:fixed;inset:0;margin:auto;width:min(620px,calc(100vw - 24px));max-width:100%;max-height:calc(100dvh - 24px);padding:16px;border:1px solid #776397;border-radius:12px;background:#1b1b2d;color:#f4eadc;font:14px/1.3 system-ui,sans-serif;overflow:auto}
      dialog.wardrobe-menu::backdrop{background:#11121c66}
      .wardrobe-menu header,.wardrobe-menu footer{display:flex;align-items:center;justify-content:space-between;gap:12px}
      .wardrobe-menu h2{font-size:20px;margin:0 0 8px}
      body.th-game dialog.wardrobe-menu button,body.th-game dialog.wardrobe-menu select{clip-path:none;transform:none;background:#322d48;border:1px solid #625578;border-radius:6px;color:#f4eadc;padding:6px 9px;font:inherit;cursor:pointer;text-transform:none;letter-spacing:normal;box-shadow:none}
      body.th-game dialog.wardrobe-menu button:disabled,body.th-game dialog.wardrobe-menu select:disabled{opacity:.5;cursor:default}
      body.th-game dialog.wardrobe-menu .wardrobe-close{font-size:22px;line-height:1;min-width:34px;min-height:34px}
      .wardrobe-menu .wardrobe-body{display:grid;grid-template-columns:minmax(110px,2fr) minmax(175px,3fr);align-items:start;gap:16px;margin:8px 0 12px}
      .wardrobe-menu .wardrobe-preview{position:sticky;top:0;display:grid;place-items:center;min-height:200px;aspect-ratio:1;background:radial-gradient(ellipse at 50% 50%,#42586b,#23273b 68%);border:1px solid #504c68;border-radius:8px;overflow:hidden}
      .wardrobe-menu img{width:100%;height:100%;object-fit:contain;image-rendering:pixelated}
      .wardrobe-menu label,.wardrobe-menu .wardrobe-label{display:block;color:#c9bbd6;font-size:12px;margin:0 0 5px}
      body.th-game dialog.wardrobe-menu select{display:block;width:100%;margin-bottom:10px;min-height:34px;appearance:auto;color-scheme:dark}
      .wardrobe-menu .wardrobe-swatches{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
      body.th-game dialog.wardrobe-menu .wardrobe-swatch{height:29px;width:29px;min-width:29px;padding:0;border:2px solid #625578}
      body.th-game dialog.wardrobe-menu .wardrobe-swatch[aria-pressed=true]{border-color:#fff3d7;outline:2px solid #55cdbf;outline-offset:1px}
      body.th-game dialog.wardrobe-menu button.wardrobe-apply{background:#56c6b7;color:#112d30;font-weight:800;min-height:38px}
      .wardrobe-menu [role=status]{font-size:12px;color:#f3ca78}
      body.touch-device dialog.wardrobe-menu{width:min(690px,calc(100vw - var(--hud-edge,6px)*2));max-height:calc(100dvh - var(--hud-edge,6px)*2);padding:var(--hud-pad,6px)}
      body.touch-device .wardrobe-menu .wardrobe-body{gap:var(--hud-gap,6px);margin:var(--hud-gap,6px) 0;grid-template-columns:minmax(80px,28%) minmax(140px,1fr)}
      body.touch-device .wardrobe-menu .wardrobe-preview{min-height:0}
      body.touch-device .wardrobe-menu h2{margin:0}
      body.touch-device .wardrobe-menu footer{position:sticky;bottom:calc(-1 * var(--hud-pad,6px));padding:var(--hud-pad-sm,4px) 0;background:#1b1b2d}
      body.th-game.touch-device dialog.wardrobe-menu select{margin-bottom:var(--hud-pad,6px)}
      body.touch-device .wardrobe-menu .wardrobe-swatches{gap:var(--hud-pad-sm,4px);margin-bottom:var(--hud-pad,6px)}
      body.th-game.touch-device dialog.wardrobe-menu button.wardrobe-apply,body.th-game.touch-device dialog.wardrobe-menu select{min-height:36px}
      body.th-game.touch-device dialog.wardrobe-menu .wardrobe-swatch{height:31px;width:31px}
    `;
    document.head.append(css);
  }
  get open(){return this.element.open;}
  show(){
    if(this.open)return;
    this.base=this.getLook() || WARDROBE_DEFAULT_LOOK;
    const look=decodePlayerLook(this.base);
    if(!look)return;
    this.pick=Object.fromEntries(fields.map(field=>[field,look[field]]));
    this.pending=null;
    this.status.textContent="";
    this.element.showModal();
    this.render();
  }
  close(force=false){
    if(this.pending&&!force)return false;
    clearTimeout(this.timer);
    this.pending=null;
    if(this.open)this.element.close();
    this.img.removeAttribute("src");
    return true;
  }
  change(field,value){
    if(this.pending)return;
    this.pick[field]=value;
    if(field==="topStyle"&&value==="shirtless")this.pick.topColor=null;
    this.status.textContent="";
    this.render();
  }
  render(){
    const next=withOutfitLook(this.base,this.pick);
    const image=next&&this.renderPreview(next);
    if(image)this.img.src=image;
    const nodes=[];
    const options=(field,label,list)=>{
      const l=document.createElement("label");
      l.textContent=t(label);
      const sel=document.createElement("select");
      sel.disabled=Boolean(this.pending);
      for(const [id,title] of [[null,"Default"],...list]){
        const option=new Option(t(title),id??"");
        sel.append(option);
      }
      sel.value=this.pick[field]??"";
      sel.onchange=()=>this.change(field,sel.value||null);
      l.append(sel);
      nodes.push(l);
    };
    const swatches=(field,label,list)=>{
      const l=document.createElement("div");
      l.className="wardrobe-label";l.textContent=t(label);
      const row=document.createElement("div");row.className="wardrobe-swatches";
      for(const color of [null,...list]){
        const b=document.createElement("button");b.type="button";b.className="wardrobe-swatch";
        b.textContent=color?"":"↺";if(color)b.style.backgroundColor=color;
        b.setAttribute("aria-label",color?label+" "+color:t("Default"));
        b.title=color??t("Default");b.setAttribute("aria-pressed",String(this.pick[field]===color));
        b.disabled=Boolean(this.pending)||(field==="topColor"&&this.pick.topStyle==="shirtless");
        b.onclick=()=>this.change(field,color);row.append(b);
      }
      nodes.push(l,row);
    };
    options("topStyle","Top style",TOP_STYLES);
    options("bottomStyle","Bottom style",BOTTOM_STYLES);
    swatches("topColor","Top color",TOP_COLORS);
    swatches("bottomColor","Bottom color",BOTTOM_COLORS);
    this.fieldsEl.replaceChildren(...nodes);
    this.applyButton.disabled=Boolean(this.pending)||!next||next===this.base;
    this.closeButton.disabled=Boolean(this.pending);
  }
  confirm(){
    if(!this.open||this.applyButton.disabled||this.pending)return false;
    const txId=crypto.randomUUID();
    this.pending=txId;
    this.status.textContent=t("One moment…");
    this.render();
    this.timer=setTimeout(()=>this.receive({txId,ok:false,code:"TX_FAILED"}),8000);
    try {if(!this.send(txId,this.pick))this.receive({txId,ok:false,code:"TX_FAILED"});}
    catch {this.receive({txId,ok:false,code:"TX_FAILED"});}
    return true;
  }
  receive(result){
    if(!this.open||!this.pending||result.txId!==this.pending)return;
    clearTimeout(this.timer);
    this.pending=null;
    if(result.ok){this.close(true);return;}
    this.status.textContent=t(messages[result.code]??messages.TX_FAILED);
    this.render();
  }
}
