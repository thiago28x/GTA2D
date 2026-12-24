// Live addresses are quoted by the server. Model asking prices must never be used to buy.
import { homeStorageKind } from "../shared/trailer-parking.js";
import { HOME_LISTINGS, homeListingImage } from "../shared/home-listings.js";
import { createAccountRequestScope, createLatestAccountRead } from "./account-request-state.js";
import { matchingPropertyQuote, indexPropertyMarket, PropertyPurchaseIntents, validPropertyMarketStatus, propertyWalletKnown } from "./property-market-state.js";

const COPY = {
  addresses:["Addresses","Endereços","Direcciones","Indirizzi"],
  models:["Model catalog","Modelos","Modelos","Modelli"],
  backAddresses:["Back to addresses","Voltar aos endereços","Volver a las direcciones","Torna agli indirizzi"],
  deeds:["My homes","Meus imóveis","Mis viviendas","Le mie case"],
  available:["For sale","À venda","En venta","In vendita"],
  owned:["Owned","Seu imóvel","En propiedad","Di proprietà"],
  story:["Story reward","Recompensa da história","Recompensa de historia","Ricompensa storia"],
  preview:["Preview only","Só visualização","Solo vista previa","Solo anteprima"],
  loading:["Loading addresses…","Carregando endereços…","Cargando direcciones…","Caricamento indirizzi…"],
  offline:["Live listings are unavailable. You can still browse models.","Anúncios ao vivo indisponíveis. Você ainda pode ver os modelos.","Anuncios en vivo no disponibles. Puedes ver los modelos.","Annunci non disponibili. Puoi sfogliare i modelli."],
  empty:["No homes for sale on this island yet.","Ainda não há imóveis à venda nesta ilha.","Aún no hay viviendas en venta en esta isla.","Nessuna casa in vendita su quest'isola."],
  noDeeds:["No deeds yet. Browse addresses or earn the Oyster Mill story trailer.","Nenhuma escritura. Veja os endereços ou conquiste o trailer de Oyster Mill.","Aún no tienes escrituras. Mira las direcciones o gana el remolque de Oyster Mill.","Ancora nessun atto. Esplora gli indirizzi o ottieni il rimorchio di Oyster Mill."],
  garage:["Car storage","Vagas para carros","Plazas para coches","Posti auto"],
  bay:["parking space","vaga","plaza","posto auto"],
  bays:["parking spaces","vagas","plazas","posti auto"],
  outdoorBay:["outdoor parking space","vaga externa","plaza exterior","posto auto scoperto"],
  outdoorBays:["outdoor parking spaces","vagas externas","plazas exteriores","posti auto scoperti"],
  enclosedBay:["garage bay","vaga de garagem","plaza de garaje","posto in garage"],
  enclosedBays:["garage bays","vagas de garagem","plazas de garaje","posti in garage"],
  public:["public","públicas","públicas","pubblici"], homes:["at home","em casa","en casa","a casa"],
  free:["free", "livres", "libres", "liberi"],
  used:["occupied","ocupadas","ocupadas","occupati"], wallet:["Wallet","Carteira","Cartera","Portafoglio"],
  review:["Review purchase","Revisar compra","Revisar compra","Riepilogo acquisto"],
  confirm:["Confirm purchase","Confirmar compra","Confirmar compra","Conferma acquisto"],
  cancel:["Cancel","Cancelar","Cancelar","Annulla"], refresh:["Refresh","Atualizar","Actualizar","Aggiorna"],
  route:["Set waypoint","Marcar no mapa","Marcar en el mapa","Segna sulla mappa"],
  balanceAfter:["Balance after purchase","Saldo após a compra","Saldo después de comprar","Saldo dopo l'acquisto"],
  after:["Storage after purchase","Vagas após a compra","Plazas después de comprar","Posti dopo l'acquisto"],
  totalPrice:["Total price","Preço total","Precio total","Prezzo totale"],
  recorded:["Deed recorded. Your car storage is ready.","Escritura registrada. Sua vaga está pronta.","Escritura registrada. Tu plaza está lista.","Atto registrato. Il tuo posto auto è pronto."],
  verified:["Ownership verified. Your car storage is ready.","Propriedade confirmada. Sua vaga está pronta.","Propiedad confirmada. Tu plaza está lista.","Proprietà verificata. Il tuo posto auto è pronto."],
  closed:["Purchasing is currently unavailable.","As compras estão indisponíveis no momento.","Las compras no están disponibles ahora.","Gli acquisti non sono al momento disponibili."],
  funds:["Not enough cash","Dinheiro insuficiente","Efectivo insuficiente","Contanti insufficienti"],
  heat:["Not enough HEAT","HEAT insuficiente","HEAT insuficiente","HEAT insufficiente"],
  stale:["Listing changed. Review the updated price.","Anúncio alterado. Confira o novo preço.","El anuncio cambió. Revisa el precio actualizado.","Annuncio aggiornato. Controlla il nuovo prezzo."],
  failed:["Purchase not confirmed. Refresh your deeds before retrying.","Compra não confirmada. Atualize suas escrituras antes de tentar de novo.","Compra no confirmada. Actualiza tus escrituras antes de reintentar.","Acquisto non confermato. Aggiorna gli atti prima di riprovare."],
  busy:["Recording deed…","Registrando escritura…","Registrando escritura…","Registrazione atto…"],
};
const models = new Map(HOME_LISTINGS.map(x=>[x.id,x]));
const moneyFormatter = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
const money = n => moneyFormatter.format(n);
const price = p => money(p.cashPrice) + (p.heatPrice ? " + " + p.heatPrice.toLocaleString("en-US") + " HEAT" : "");
const newKey = () => globalThis.crypto?.randomUUID?.() ?? `home-${Date.now()}-${Math.random().toString(36).slice(2)}`;

// UX only: the authoritative server repeats every check inside its transaction.
export function propertyPurchaseBlock(p, data) {
  if (p.owned) return "owned";
  if (p.storyOnly) return "story";
  if (data?.purchaseEnabled!==true || (p.heatPrice>0 && data.premiumEnabled!==true)) return "preview";
  if (![p.cashPrice,p.heatPrice,p.capacity,data.money,data.heat].every(x=>Number.isSafeInteger(x) && x>=0) || !p.quoteVersion) return "preview";
  if (data.money < p.cashPrice) return "funds";
  if (data.heat < p.heatPrice) return "heat";
  return "";
}

export function propertyClient({ apiUrl, getToken, regionId, onPurchase, onWaypoint }) {
  const sessions=createAccountRequestScope(getToken);
  const sessionScope=()=>sessions.sync().scope;
  async function request(path, options={}, owner=sessionScope()) {
    if (!owner.token || !sessions.isCurrent(owner)) throw Error("UNAUTHORIZED");
    const res = await fetch(apiUrl + path, { ...options, cache:"no-store",
      signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000),
      headers:{Authorization:"Bearer "+owner.token,...(options.body?{"Content-Type":"application/json"}:{})}});
    const data = await res.json();
    if(!sessions.isCurrent(owner))throw Error("UNAUTHORIZED");
    if (!res.ok || !data || data?.ok === false) throw Error(data?.error || "FAILED");
    return data;
  }
  return {
    regionId,sessionScope,
    isSessionCurrent:owner=>sessions.isCurrent(owner),
    load:(owner,signal) => request("/api/properties?regionId="+encodeURIComponent(regionId),{signal},owner),
    buy:(p,key,owner) => request("/api/properties/buy", {method:"POST",body:JSON.stringify({
      regionId, propertyId:p.id, quoteVersion:p.quoteVersion, idempotencyKey:key,
    })},owner),
    onPurchase, onWaypoint,
  };
}

export function createPropertyMarket({ el, button, client, onView, locale }) {
  const t = k => COPY[k][({pt:1,es:2,it:3})[locale] || 0];
  const nav = el("nav","vice-property-nav");
  const panel = el("section","vice-property-panel");
  const feedback = el("p","vice-property-feedback");
  feedback.setAttribute("role","status");
  const contents = el("div","vice-property-contents");
  panel.append(feedback,contents);
  let tab="addresses",data=null,dataIndex=null,dataSignature="",mounted=false,loading=false;
  let unavailable=false,feedbackKey="",reviewing=null,write=null;
  let focusOnRender=null,scopeModel="",scopeAddress="",reviewReturn=null;
  const reads=createLatestAccountRead(),intents=new PropertyPurchaseIntents(),choices={};
  const localScope=Object.freeze({});
  let marketScope=client.sessionScope?.()??localScope;
  const writing=()=>!!write;
  function syncScope(){
    const next=client.sessionScope?.()??localScope;
    if(next!==marketScope){
      marketScope=next;reads.clear();intents.clear();write=null;
      data=null;dataIndex=null;dataSignature="";reviewing=null;loading=false;
      unavailable=false;feedbackKey="";reviewReturn=null;focusOnRender=null;scopeModel="";scopeAddress="";tab="addresses";
      if(mounted){onView(tab);render();}
    }
    return marketScope;
  }
  function currentScope(owner){return syncScope()===owner&&(client.isSessionCurrent?.(owner)??true);}
  const control=(cl,label,click,focusKey=null,owner=null)=>{
    const b=button(cl,label);
    if(focusKey)b.dataset.propertyAction=focusKey;
    b.onclick=event=>{if(!owner||currentScope(owner))click(event);};
    return b;
  };
  function choose(next) {
    syncScope();
    if (writing()) return;
    tab = next; scopeModel = ""; scopeAddress = ""; reviewing = null; reviewReturn=null; feedbackKey = "";
    if(mounted)onView(tab); render();
  }
  for(const id of ["addresses","deeds","models"]) {
    choices[id] = control("vice-property-tab", t(id),()=>choose(id));
    nav.append(choices[id]);
  }
  function messageFor(err) {
    return ({INSUFFICIENT_FUNDS:"funds",INSUFFICIENT_CASH:"funds",INSUFFICIENT_HEAT:"heat",
      PROPERTY_ALREADY_OWNED:"owned", STORY_PROPERTY:"story", PURCHASES_DISABLED:"closed", PREMIUM_DISABLED:"closed",
      UNKNOWN_PROPERTY:"stale", PRICE_CHANGED:"stale",QUOTE_CHANGED:"stale",STALE_QUOTE:"stale",IDEMPOTENCY_CONFLICT:"stale"})[err?.message] || "failed";
  }
  function notifyPurchase(result,owner){
    if(!currentScope(owner))return;
    // Wallet/world UI notification is not the transaction receipt.
    try{client.onPurchase?.(result);}catch(error){console.warn("[property market] purchase notification failed",error);}
  }
  function refresh(force=false) {
    const owner=syncScope();
    if (!mounted) return Promise.resolve(null);
    const {read,reused}=reads.begin(owner,force===true);
    if(reused)return read.promise;
    const focusKey=document.activeElement?.dataset.propertyAction;
    loading=true;
    if(data)updateControlState();else render();
    read.promise=(async()=>{
      let rebuild=false;
      try {
        const next=await client.load(owner,read.controller.signal);
        if(!mounted||!currentScope(owner)||!reads.current(read))return;
        if(!validPropertyMarketStatus(next))throw Error("INVALID_STATUS");
        const nextSignature=JSON.stringify(next);
        rebuild=nextSignature!==dataSignature||unavailable||!data;
        if(nextSignature!==dataSignature||!data){data=next;dataIndex=indexPropertyMarket(next);dataSignature=nextSignature;}
        unavailable=false;
        const recovered=intents.recover(next.deeds);
        if(recovered.length){
          reviewing=null;reviewReturn=null;tab="deeds";scopeModel="";scopeAddress="";feedbackKey="verified";onView(tab);rebuild=true;
          for(const deed of recovered)notifyPurchase({money:next.money,heat:next.heat,deed},owner);
        }
        if(reviewing&&!matchingPropertyQuote(reviewing,next)){
          reviewing=null;reviewReturn=null;rebuild=true;
          if(!feedbackKey)feedbackKey="stale";
        }
      }catch{
        if(!mounted||!currentScope(owner)||!reads.current(read))return;
        // Keep last known addresses readable, but never enable purchases on a
        // stale wallet/quote when the live status request failed.
        reviewing=null;reviewReturn=null;unavailable=true;rebuild=true;
      }finally{
        if(mounted&&currentScope(owner)&&reads.finish(read)){
          loading=false;
          if(rebuild||!data)render();else updateControlState();
          if(focusKey&&(!document.activeElement||document.activeElement===document.body)) {
            [...contents.querySelectorAll("[data-property-action]")].find(b=>b.dataset.propertyAction===focusKey&&!b.disabled)?.focus({preventScroll:true});
          }
        }
      }
    })();
    return read.promise;
  }
  const blocked=p=>unavailable?"preview":propertyPurchaseBlock(p,data);
  async function purchase(){
    const owner=syncScope();
    if(writing()||loading||!reviewing||!data||blocked(reviewing))return;
    const p=matchingPropertyQuote(reviewing,data);
    if(!p){reviewing=null;reviewReturn=null;feedbackKey="stale";render();return;}
    const intent=intents.begin(p,newKey),operation={owner,intent},returnTo=reviewReturn;
    let confirmed=false;
    write=operation;feedbackKey="busy";render();
    try {
      const res=await client.buy(p,intent.key,owner);
      if(!currentScope(owner)||write!==operation)return;
      if(res?.ok!==true||res.deed?.propertyId!==p.id)throw Error("FAILED");
      confirmed=true;intents.clearEntry(intent);feedbackKey="recorded";tab="deeds";scopeModel="";scopeAddress="";
      // The old wallet and capacity are now known stale. Reload exact deeds.
      data=null;dataIndex=null;dataSignature="";unavailable=false;
      notifyPurchase(res,owner);
    }catch(err){
      if(!currentScope(owner)||write!==operation)return;
      feedbackKey=messageFor(err);
      if(feedbackKey==="failed"||feedbackKey==="owned"){intents.uncertain(intent);unavailable=true;}
      else intents.clearEntry(intent);
    }finally{
      if(currentScope(owner)&&write===operation){
        write=null;reviewing=null;reviewReturn=null;
        // Closing the phone during an in-flight purchase must not navigate
        // a different app. The confirmed wallet/deed callback still runs.
        if(mounted){
          if(confirmed)onView(tab);
          render();
          if(!confirmed&&returnTo){const scroll=panel.closest(".dockside-body");if(scroll)scroll.scrollTop=returnTo.top;}
          await refresh(true);
        }
      }
    }
  }
  function summary() {
    const wrap=el("div","vice-property-wallet");
    const walletText=propertyWalletKnown(data)?money(data.money)+" · "+data.heat.toLocaleString("en-US")+" HEAT":t("preview");
    wrap.append(el("span","",t("wallet")),el("strong","",walletText),
      el("span","",t("garage")),el("strong","",data.totalCapacity+" ("+data.publicCapacity+" "+t("public")+" + "+(data.totalCapacity-data.publicCapacity)+" "+t("homes")+")"));
    return wrap;
  }
  function card(p, deed) {
    const wrap=el("article","vice-property-card");
    const model=models.get(p.modelId), isOwned=!!deed || p.owned;
    const img=el("img","vice-property-thumb");
    if(model) {
      img.src=homeListingImage(model.id); img.alt=""; img.loading="lazy"; img.width=112; img.height=63; wrap.append(img);
    }
    const desc=el("div","vice-property-info");
    desc.append(el("small","",t(isOwned?"owned":p.storyOnly?"story":!unavailable && data.purchaseEnabled && (!p.heatPrice || data.premiumEnabled)?"available":"preview")),
      el("strong","",p.name || p.propertyId || p.id));
    if(model) desc.append(el("span","",model.name));
    const occupied=deed?.used ?? p.used;
    const spaceKind=(p.storageKind??homeStorageKind(p.modelId))==="outdoor"?"outdoor":"enclosed";
    desc.append(el("span","",p.capacity+" "+t(spaceKind+(p.capacity===1?"Bay":"Bays"))+(isOwned && Number.isInteger(occupied) ? " · "+occupied+" "+t("used")+" · "+Math.max(0,p.capacity-occupied)+" "+t("free") : "")));
    wrap.append(desc);
    const row=el("div","vice-property-actions");
    if (!isOwned && !p.storyOnly) {
      row.append(el("strong","vice-property-price",price(p)));
      const reason=blocked(p);
      if (!reason) {
        const owner=marketScope;
        const b=control("vice-property-review",t("review"),()=>{
          if(writing()||loading||unavailable||!data)return;
          const live=matchingPropertyQuote(p,data);
          if(!live){feedbackKey="stale";render();return;}
          reviewReturn={top:panel.closest(".dockside-body")?.scrollTop??0,key:"review:"+p.id};
          reviewing={...live};feedbackKey="";focusOnRender=".vice-property-cancel";render();
        },"review:"+p.id,owner);
        b.disabled=loading||writing();row.append(b);
      } else if (reason!=="preview") row.append(el("span","vice-property-unavailable",t(reason)));
    }
    if (client.onWaypoint && client.regionId===p.regionId && Number.isFinite(p.x) && Number.isFinite(p.z)) row.append(control("vice-property-route",t("route"),()=>client.onWaypoint(p),"route:"+(p.id||p.propertyId),marketScope));
    if (row.childNodes.length) wrap.append(row);
    return wrap;
  }
  function updateControlState(){
    for(const [key,b] of Object.entries(choices)){
      b.textContent=t(key);b.setAttribute("aria-pressed",String(key===tab));b.disabled=writing();
    }
    for(const b of contents.querySelectorAll(".vice-property-review"))b.disabled=loading||writing()||unavailable;
    for(const b of contents.querySelectorAll(".vice-property-confirm"))b.disabled=writing()||loading||!!reviewing&&!!blocked(reviewing);
    for(const b of contents.querySelectorAll(".vice-property-cancel"))b.disabled=writing();
    for(const b of contents.querySelectorAll(".vice-property-refresh"))b.disabled=loading||writing();
  }
  function cancelReview(){
    if(writing()||!reviewing)return false;
    const previous=reviewReturn;reviewing=null;reviewReturn=null;render();
    const scroll=panel.closest(".dockside-body");
    if(previous&&scroll)scroll.scrollTop=previous.top;
    const control=previous&&[...contents.querySelectorAll("[data-property-action]")].find(b=>b.dataset.propertyAction===previous.key);
    (control||choices.addresses).focus({preventScroll:true});
    return true;
  }
  function render() {
    const scroll=panel.closest(".dockside-body"),top=scroll?.scrollTop??0;
    const active=document.activeElement?.dataset.propertyAction;
    panel.hidden=tab==="models";
    feedback.textContent=feedbackKey?t(feedbackKey):"";
    contents.replaceChildren();
    if(tab==="models"){updateControlState();return;}
    if(!data){
      contents.append(el("p","vice-homes-empty",t(unavailable?"offline":"loading")));
      if(unavailable)contents.append(control("vice-property-refresh",t("refresh"),()=>refresh(true),"refresh",marketScope));
      updateControlState();return;
    }
    if(unavailable)contents.append(el("p","vice-homes-empty",t("offline")));
    if(reviewing){
      const p=reviewing,review=el("section","vice-property-confirmation"),heading=el("h3","",p.name);
      const quote=el("dl","vice-property-quote");
      const fact=(label,val)=>quote.append(el("dt","",t(label)),el("dd","",val));
      fact("totalPrice",money(p.cashPrice)+" + "+p.heatPrice+" HEAT");
      fact("after",data.totalCapacity+" → "+(data.totalCapacity+p.capacity)+" (+"+p.capacity+")");
      fact("balanceAfter",money(data.money-p.cashPrice)+" · "+(data.heat-p.heatPrice)+" HEAT");
      const yes=control("vice-property-confirm",t("confirm"),purchase,"confirm",marketScope);
      const no=control("vice-property-cancel",t("cancel"),cancelReview,"cancel",marketScope);
      review.append(el("small","",t("review")),heading,quote,no,yes);contents.append(review);
    }else{
      contents.append(summary());
      if(scopeAddress)contents.prepend(control("vice-property-route",t("backAddresses"),()=>choose("addresses"),"back:addresses",marketScope));
      const rows=tab==="deeds"?data.deeds.map(d=>card({...d,...dataIndex.byId.get(d.propertyId)},d)):
        dataIndex.byAddress.filter(p=>(!scopeModel||p.modelId===scopeModel)&&(!scopeAddress||p.id===scopeAddress)).map(p=>card(p));
      contents.append(...(rows.length?rows:[el("p","vice-homes-empty",t(tab==="deeds"?"noDeeds":"empty"))]));
      contents.append(control("vice-property-refresh",t("refresh"),()=>refresh(true),"refresh",marketScope));
    }
    updateControlState();
    if(focusOnRender){
      if(scroll)scroll.scrollTop=0;
      contents.querySelector(focusOnRender)?.focus({preventScroll:true});focusOnRender=null;
    }else{
      if(scroll)scroll.scrollTop=top;
      if(active)[...contents.querySelectorAll("[data-property-action]")].find(b=>b.dataset.propertyAction===active&&!b.disabled)?.focus({preventScroll:true});
    }
  }
  const onResume=()=>{syncScope();if(mounted&&!writing()&&!document.hidden)void refresh();};
  const onStorage=()=>{const before=marketScope;if(syncScope()!==before&&mounted&&!document.hidden)void refresh(true);};
  return {
    nav,panel,get tab(){return tab;},
    mount(){
      syncScope();if(mounted){void refresh();return;}
      mounted=true;onView(tab);
      document.addEventListener("visibilitychange",onResume);window.addEventListener("online",onResume);window.addEventListener("storage",onStorage);
      void refresh();
    },
    unmount(){
      mounted=false;reads.clear();data=null;dataIndex=null;dataSignature="";loading=false;
      reviewing=null;reviewReturn=null;focusOnRender=null;feedbackKey="";unavailable=false;scopeAddress="";
      contents.replaceChildren();feedback.textContent="";
      document.removeEventListener("visibilitychange",onResume);window.removeEventListener("online",onResume);window.removeEventListener("storage",onStorage);
    },
    onResume,
    hasModel(id){syncScope();return !!dataIndex?.byAddress.some(p=>p.modelId===id);},
    showModel(id){syncScope();if(writing())return;choose("addresses");scopeModel=id;render();},
    showAddress(id){
      syncScope();if(writing()||typeof id!=="string"||!id.startsWith(client.regionId+":"))return false;
      choose("addresses");scopeAddress=id;render();return true;
    },
    back(){syncScope();if(writing()||cancelReview())return true;if(!scopeAddress)return false;choose("addresses");return true;},
    setLanguage(next){syncScope();if(locale!==next){locale=next;if(mounted)render();}},
  };
}
