import {currentLanguage} from "../shared/ui-locale.js";
import {COLLECTING_ITEMS} from "../shared/collecting-items.js";
import {collectingItemName} from "./collecting-ui-copy.js";

const copy={
  title:["Fridge","Geladeira","Nevera","Frigorifero"],
  open:["Open fridge","Abrir geladeira","Abrir nevera","Apri il frigo"],
  bag:["Your bag","Sua mochila","Tu mochila","La tua borsa"],
  stored:["In the fridge","Na geladeira","En la nevera","Nel frigo"],
  emptyBag:["No food to store.","Nenhum alimento pra guardar.","No tienes comida para guardar.","Non hai cibo da riporre."],
  empty:["Empty.","Vazia.","Vacía.","Vuoto."],
  unavailableStored:["Unavailable slots: {count}. Contents kept.","Espaços indisponíveis: {count}. Itens guardados.","Espacios no disponibles: {count}. Contenido guardado.","Spazi non disponibili: {count}. Contenuto conservato."],
  put:["Store","Guardar","Guardar","Riponi"],
  take:["Take","Pegar","Sacar","Prendi"],
  slots:["slots","espaços","espacios","spazi"],
  close:["Close","Fechar","Cerrar","Chiudi"],
  reload:["Refresh","Atualizar","Actualizar","Aggiorna"],
  retry:["Check that move","Conferir a mudança","Comprobar el traslado","Verifica il trasferimento"],
  waiting:["One moment…","Um momento…","Un momento…","Un momento…"],
  yielding:["She’s moving out of the way…","Ela tá dando espaço…","Se está apartando…","Si sta spostando…"],
  help:["Q Select · E Move · Esc Close","Q Selecionar · E Mover · Esc Fechar","Q Elegir · E Mover · Esc Cerrar","Q Seleziona · E Sposta · Esc Chiudi"],
  generic:["Couldn't open the fridge. Try again.","Não deu pra abrir a geladeira. Tente de novo.","No se pudo abrir la nevera. Inténtalo de nuevo.","Non riesco ad aprire il frigo. Riprova."],
  FRIDGE_IN_USE:["She's using the fridge right now.","Ela tá usando a geladeira agora.","Ahora mismo está usando la nevera.","Sta usando il frigo."],
  FRIDGE_TOO_FAR:["Step closer to the fridge.","Chegue mais perto da geladeira.","Acércate a la nevera.","Avvicinati al frigo."],
  FRIDGE_OWNERS_ONLY:["Only the homeowner can use this fridge.","Só o dono da casa pode usar esta geladeira.","Solo el dueño de la casa puede usar esta nevera.","Solo il proprietario può usare questo frigo."],
  BAG_FULL:["Your bag is full.","Sua mochila tá cheia.","Tu mochila está llena.","La tua borsa è piena."],
  FRIDGE_FULL:["The fridge is full.","A geladeira tá cheia.","La nevera está llena.","Il frigo è pieno."],
  FRIDGE_MISSING_ITEM:["There's none left to move.","Não sobrou nenhum pra mover.","Ya no queda para mover.","Non ne è rimasto da spostare."],
  timeOut:["Couldn't confirm the move. Check again to avoid moving it twice.","Não deu pra confirmar. Confira de novo pra não mover duas vezes.","No se pudo confirmar. Compruébalo para no mover el objeto dos veces.","Trasferimento non confermato. Verifica per non spostarlo due volte."],
  RATE_LIMITED:["Give it a moment and try again.","Espere um instante e tente de novo.","Espera un momento y vuelve a intentarlo.","Aspetta un momento e riprova."],
};
export function fridgeText(key,locale=currentLanguage()){
  const row=copy[key]??copy.generic;
  return row[["en","pt","es","it"].indexOf(String(locale).toLowerCase().split("-")[0])]??row[0];
}

const css=`
  dialog.home-fridge{margin:auto;width:min(470px,calc(100vw - 20px));max-height:calc(100dvh - 20px);padding:0;border:3px solid var(--th-ink,#19152a);background:var(--th-cream,#fff1d7);color:var(--th-ink,#19152a);box-shadow:6px 6px #19152a75;font:700 clamp(12px,2.65vh,15px) system-ui}
  dialog.home-fridge::backdrop{background:#15142470}
  .home-fridge header{display:flex;align-items:center;justify-content:space-between;background:var(--th-yellow,#ffd35d);padding:5px 12px;border-bottom:2px solid var(--th-ink,#19152a)}
  .home-fridge h2,.home-fridge h3,.home-fridge p{margin:0}
  .home-fridge h2{font-size:1.28em;font-style:italic;text-transform:uppercase}
  .home-fridge .fridge-grid{display:grid;grid-template-columns:1fr 1fr;padding:8px;gap:7px}
  .home-fridge .fridge-shelf{padding:7px 5px;min-width:0;background:#c8dcd7;border:1px solid #433e58}
  .home-fridge .fridge-shelf:first-child{background:#eadcbd}
  .home-fridge .fridge-shelf h3{padding:0 2px 5px;font-size:1em;line-height:1.2}
  .home-fridge .fridge-shelf small{color:#40394e;display:block;font-size:.86em}
  .home-fridge .fridge-rows{display:grid;gap:3px;max-height:min(43dvh,280px);overflow-y:auto}
  body.th-game dialog.home-fridge button,.home-fridge button{clip-path:none;transform:none;font-family:inherit;min-height:30px;padding:4px 7px;cursor:pointer}
  body.th-game dialog.home-fridge .fridge-row,.home-fridge .fridge-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px;text-align:left;color:#fff2dc;background:#473a57;font-size:.91em;line-height:1.12;border:1px solid #807190;text-transform:none}
  body.th-game dialog.home-fridge button.is-selected,.home-fridge button.is-selected{background:#754b60;outline:2px solid #ffcd73;outline-offset:-2px}
  .home-fridge .fridge-row span{overflow-wrap:anywhere}
  .home-fridge .fridge-row small{color:#ffe4a1;font-weight:800;white-space:nowrap}
  .home-fridge footer{padding:3px 10px 8px;color:#4c3b55}
  .home-fridge footer [data-status]{min-height:1.25em}
  .home-fridge [data-retry]{margin-top:4px}
  .touch-device .home-fridge [data-help]{display:none}
  body.touch-device dialog.home-fridge .fridge-row,body.touch-device dialog.home-fridge [data-close]{min-height:44px}
  body.touch-device dialog.home-fridge [data-close]{min-width:44px}
`;

export class HomeFridgeMenu {
  constructor({send,onFixture}) {
    this.send=send;
    this.onFixture=onFixture;
    this.element=document.createElement("dialog");
    this.element.className="home-fridge";
    this.element.innerHTML='<header><h2></h2><button type="button" data-close>×</button></header><div class="fridge-grid"></div><footer><p data-status role="status"></p><button data-retry type="button" hidden></button><small data-help></small></footer>';
    this.heading=this.element.querySelector("h2");
    this.grid=this.element.querySelector(".fridge-grid");
    this.status=this.element.querySelector("[data-status]");
    this.closeButton=this.element.querySelector("[data-close]");
    this.closeButton.onclick=()=>this.close();
    this.retryButton=this.element.querySelector("[data-retry]");
    this.retryButton.onclick=()=>this.check();
    this.help=this.element.querySelector("[data-help]");
    this.element.addEventListener("cancel",e=>{e.preventDefault();this.close();});
    document.body.append(this.element);
    const sheet=document.createElement("style");
    sheet.textContent=css;
    document.head.append(sheet);
    this.cursor=0;
  }
  get open(){return this.element.open;}
  refreshCopy(){
    const title=fridgeText("title");
    const close=fridgeText("close");
    this.heading.textContent=title;
    this.element.setAttribute("aria-label",title);
    this.closeButton.setAttribute("aria-label",close);
    this.help.textContent=fridgeText("help");
  }
  show(visitId,{guestHere=false}={}) {
    if(this.open || !visitId)return;
    // Settings can change the language without restarting the game or
    // recreating this panel. Refresh its persistent controls as well as rows.
    this.refreshCopy();
    this.visitId=visitId;
    this.snapshot=null;
    this.cursor=0;
    this.grid.replaceChildren();
    this.element.showModal();
    this.request("list");
    if(guestHere && this.pending?.op==="list")this.paintState("yielding");
  }
  close(force=false) {
    if(this.pending && this.pending.op!=="list" && !force)return false;
    clearTimeout(this.timer);
    this.visitId=this.pending=this.retry=this.snapshot=null;
    this.onFixture(null);
    if(this.open)this.element.close();
    return true;
  }
  request(op,itemId=null,txId=crypto.randomUUID()) {
    if(!this.open || this.pending)return false;
    this.pending={op,itemId,txId};
    this.retry=null;
    this.paintState("waiting");
    // If a write's response is lost, retry the exact same receipt.
    this.timer=setTimeout(()=>{
      this.retry=this.pending;
      this.pending=null;
      this.paintState("timeOut");
    },6500);
    try{if(this.send(op,itemId,txId))return true;}catch{}
    this.receive({txId,visitId:this.visitId,ok:false,code:"FRIDGE_UNAVAILABLE"});
    return false;
  }
  check(){
    return this.retry?this.request(this.retry.op,this.retry.itemId,this.retry.txId):this.request("list");
  }
  receive(result) {
    if(!this.open || result.visitId!==this.visitId || result.txId!==this.pending?.txId)return;
    clearTimeout(this.timer);
    this.pending=null;
    if(result.ok){
      this.snapshot=result;
      this.onFixture(result.fixtureId);
      this.draw();
    }else this.paintState(result.code);
  }
  paintState(message=null) {
    this.statusKey=message;
    const suspended=Boolean(this.pending || this.retry);
    this.closeButton.disabled=Boolean(this.pending && this.pending.op!=="list");
    this.retryButton.hidden=Boolean(this.pending) || (!message && !this.retry);
    this.retryButton.textContent=fridgeText(this.retry?"retry":"reload");
    this.status.textContent=message?fridgeText(message):"";
    this.status.hidden=!message;
    const buttons=[...this.grid.querySelectorAll("button")];
    this.cursor=Math.min(this.cursor,Math.max(0,buttons.length-1));
    for(const [i,button] of buttons.entries()){
      button.disabled=suspended;
      button.classList.toggle("is-selected",i===this.cursor);
    }
  }
  draw() {
    const s=this.snapshot;
    this.grid.replaceChildren();
    for(const [rows,op,title,used,capacity,empty] of [
      [s.bag,"put","bag",s.bagSlots,s.bagCapacity,"emptyBag"],
      [s.stored,"take","stored",s.fridgeSlots,s.fridgeCapacity,"empty"],
    ]){
      const pane=document.createElement("section");
      pane.className="fridge-shelf";
      const heading=document.createElement("h3"),slots=document.createElement("small");
      heading.textContent=fridgeText(title);
      slots.textContent=used+"/"+capacity+" "+fridgeText("slots");
      heading.append(slots);
      const list=document.createElement("div");
      list.className="fridge-rows";
      if(!rows.length && !(op==="take" && s.unavailableStored>0)){
        const label=document.createElement("small");
        label.textContent=fridgeText(empty);
        list.append(label);
      }
      for(const {itemId,quantity} of rows){
        if(!Object.hasOwn(COLLECTING_ITEMS,itemId))continue;
        const item=COLLECTING_ITEMS[itemId],button=document.createElement("button");
        const label=document.createElement("span"),verb=document.createElement("small");
        button.type="button";
        button.className="fridge-row";
        label.textContent=item.icon+" "+collectingItemName(itemId)+" ×"+quantity;
        verb.textContent=fridgeText(op);
        button.setAttribute("aria-label",verb.textContent+": "+label.textContent);
        button.append(label,verb);
        button.onclick=()=>this.request(op,itemId);
        button.onfocus=()=>{
          this.cursor=[...this.grid.querySelectorAll("button")].indexOf(button);
          this.paintState(this.statusKey);
        };
        list.append(button);
      }
      pane.append(heading,list);
      if(op==="take" && s.unavailableStored>0){
        const unavailable=document.createElement("small");
        unavailable.textContent=fridgeText("unavailableStored").replace("{count}",String(s.unavailableStored));
        pane.append(unavailable);
      }
      this.grid.append(pane);
    }
    this.paintState();
  }
  confirm(){
    if(this.pending)return false;
    if(this.retry || !this.snapshot)return this.check();
    const b=this.grid.querySelectorAll("button")[this.cursor];
    if(!b || b.disabled)return false;
    b.click();return true;
  }
  cycle(){
    const rows=[...this.grid.querySelectorAll("button:not(:disabled)")];
    if(rows.length<2)return false;
    this.cursor=(this.cursor+1)%rows.length;
    rows[this.cursor].focus();
    return true;
  }
}
