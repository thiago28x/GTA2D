// Live addresses are quoted by the server. Model asking prices must never be used to buy.
import { homeStorageKind } from "../shared/trailer-parking.js";
import { HOME_LISTINGS, homeListingImage } from "../shared/home-listings.js";

const COPY = {
  addresses:["Addresses","Endereços","Direcciones","Indirizzi"],
  models:["Model catalog","Modelos","Modelos","Modelli"],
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
const money = n => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(n);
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
  async function request(path, options) {
    const token = getToken();
    if (!token) throw Error("UNAUTHORIZED");
    const res = await fetch(apiUrl + path, { ...options, cache:"no-store", headers:{
      Authorization:"Bearer "+token, ...(options?.body ? {"Content-Type":"application/json"} : {}),
    }});
    const data = await res.json();
    if (!res.ok || data?.ok === false) throw Error(data?.error || "FAILED");
    return data;
  }
  return {
    regionId,
    load:() => request("/api/properties?regionId="+encodeURIComponent(regionId)),
    buy:(p,key) => request("/api/properties/buy", {method:"POST",body:JSON.stringify({
      regionId, propertyId:p.id, quoteVersion:p.quoteVersion, idempotencyKey:key,
    })}),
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
  let tab = "addresses", data = null, pendingRead = 0, mounted = false, loading = false;
  let unavailable = false, feedbackKey = "", reviewing = null, writing = false;
  let focusOnRender = null, scopeModel = "", uncertainIntent = null;
  const intents = new Map();
  const choices = {};
  const control = (cl,label,click) => {const b = button(cl,label); b.onclick=click;return b;};
  function choose(next) {
    if (writing) return;
    tab = next; scopeModel = ""; reviewing = null; feedbackKey = "";
    onView(tab); render();
  }
  for(const id of ["addresses","deeds","models"]) {
    choices[id] = control("vice-property-tab", t(id),()=>choose(id));
    nav.append(choices[id]);
  }
  function messageFor(err) {
    return ({INSUFFICIENT_FUNDS:"funds",INSUFFICIENT_CASH:"funds",INSUFFICIENT_HEAT:"heat",
      PROPERTY_ALREADY_OWNED:"owned", STORY_PROPERTY:"story", PURCHASES_DISABLED:"closed", PREMIUM_DISABLED:"closed",
      UNKNOWN_PROPERTY:"stale", PRICE_CHANGED:"stale",QUOTE_CHANGED:"stale",STALE_QUOTE:"stale"})[err?.message] || "failed";
  }
  async function refresh() {
    if (!mounted) return;
    const seq = ++pendingRead;
    loading = true; unavailable = false;
    render();
    try {
      const next = await client.load();
      if (!mounted || seq !== pendingRead) return;
      if (!Array.isArray(next?.properties) || !Array.isArray(next.deeds)) throw Error("INVALID_STATUS");
      data=next;
      // A dropped POST response is ambiguous: only the fresh server deed proves ownership.
      const recovered=uncertainIntent && next.deeds.find(d=>d.propertyId===uncertainIntent.propertyId);
      if (recovered) {
        intents.delete(uncertainIntent.id); uncertainIntent=null; reviewing=null;
        tab="deeds"; scopeModel=""; feedbackKey="verified"; onView(tab);
        client.onPurchase?.({money:next.money,heat:next.heat,deed:recovered});
      }
      if (reviewing && !next.properties.some(p=>p.id===reviewing.id && !p.owned &&
        p.quoteVersion===reviewing.quoteVersion && p.cashPrice===reviewing.cashPrice && p.heatPrice===reviewing.heatPrice)) {
        reviewing=null;
        if (!feedbackKey) feedbackKey="stale";
      }
    } catch {
      if (!mounted || seq !== pendingRead) return;
      data=null; reviewing=null; unavailable=true;
    } finally {
      if (mounted && seq===pendingRead) { loading=false; render(); }
    }
  }
  const blocked = p => propertyPurchaseBlock(p, data);
  async function purchase() {
    if (writing || loading || !reviewing || !data || blocked(reviewing)) return;
    const p=reviewing, id=p.id+"@"+p.quoteVersion;
    const key=intents.get(id) || newKey();
    intents.set(id,key);
    writing=true; feedbackKey="busy"; render();
    try {
      const res=await client.buy(p,key);
      if (res?.ok!==true || !res.deed) throw Error("FAILED");
      intents.delete(id); uncertainIntent=null; feedbackKey="recorded"; tab="deeds"; scopeModel="";
      client.onPurchase?.(res);
    } catch(err) {
      feedbackKey=messageFor(err);
      if (feedbackKey==="failed" || feedbackKey==="owned") uncertainIntent={id,propertyId:p.id};
      else { uncertainIntent=null; intents.delete(id); }
    } finally {
      writing=false; reviewing=null; onView(tab);
      if (mounted) await refresh();
    }
  }
  function summary() {
    const wrap=el("div","vice-property-wallet");
    wrap.append(el("span","",t("wallet")),el("strong","",money(data.money)+" · "+data.heat.toLocaleString("en-US")+" HEAT"),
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
    desc.append(el("small","",t(isOwned?"owned":p.storyOnly?"story":data.purchaseEnabled && (!p.heatPrice || data.premiumEnabled)?"available":"preview")),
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
        const b=control("vice-property-review",t("review"),()=>{
          if (writing || loading || !data) return;
          reviewing={...p}; feedbackKey=""; focusOnRender=".vice-property-cancel"; render();
        });
        b.disabled=loading || writing; row.append(b);
      } else if (reason!=="preview") row.append(el("span","vice-property-unavailable",t(reason)));
    }
    if (client.onWaypoint && client.regionId===p.regionId && Number.isFinite(p.x) && Number.isFinite(p.z)) row.append(control("vice-property-route",t("route"),()=>client.onWaypoint(p)));
    if (row.childNodes.length) wrap.append(row);
    return wrap;
  }
  function render() {
    for (const [key,b] of Object.entries(choices)) {
      b.textContent=t(key); b.setAttribute("aria-pressed",String(key===tab)); b.disabled=writing;
    }
    panel.hidden=tab==="models";
    feedback.textContent=feedbackKey?t(feedbackKey):"";
    contents.replaceChildren();
    if (tab==="models") return;
    if (!data) {
      contents.append(el("p","vice-homes-empty",t(unavailable?"offline":"loading")));
      if (unavailable) contents.append(control("vice-property-refresh",t("refresh"),refresh));
      return;
    }
    if (reviewing) {
      const p=reviewing;
      const review=el("section","vice-property-confirmation");
      const heading=el("h3","",p.name);
      const quote=el("dl","vice-property-quote");
      const fact=(label,val)=>quote.append(el("dt","",t(label)),el("dd","",val));
      fact("totalPrice",money(p.cashPrice)+" + "+p.heatPrice+" HEAT");
      fact("after",data.totalCapacity+" → "+(data.totalCapacity+p.capacity)+" (+"+p.capacity+")");
      fact("balanceAfter",money(data.money-p.cashPrice)+" · "+(data.heat-p.heatPrice)+" HEAT");
      const yes=control("vice-property-confirm",t("confirm"),purchase);
      const no=control("vice-property-cancel",t("cancel"),()=>{
        reviewing=null; render(); choices.addresses.focus({preventScroll:true});
      });
      yes.disabled=writing || loading || !!blocked(p); no.disabled=writing;
      review.append(el("small","",t("review")),heading,quote,no,yes); contents.append(review);
    } else {
      contents.append(summary());
      const rows=tab==="deeds" ? data.deeds.map(d=>{
        const p=data.properties.find(x=>x.id===d.propertyId);
        return card({...d,...p},d);
      }) : data.properties.filter(p=>!scopeModel || p.modelId===scopeModel)
        .slice().sort((a,b)=>Number(a.storyOnly)-Number(b.storyOnly)||a.cashPrice-b.cashPrice||a.name.localeCompare(b.name))
        .map(p=>card(p));
      contents.append(...(rows.length?rows:[el("p","vice-homes-empty",t(tab==="deeds"?"noDeeds":"empty"))]));
      const reload=control("vice-property-refresh",t("refresh"),refresh);
      reload.disabled=loading || writing; contents.append(reload);
    }
    if (focusOnRender) { contents.querySelector(focusOnRender)?.focus({preventScroll:true}); focusOnRender=null; }
  }
  const onResume=()=>{ if (mounted && !writing && !document.hidden) refresh(); };
  return {
    nav,panel, get tab(){return tab;},
    mount(){mounted=true; onView(tab); document.addEventListener("visibilitychange",onResume); window.addEventListener("online",onResume); refresh();},
    unmount(){mounted=false; pendingRead++; data=null; reviewing=null; feedbackKey=""; document.removeEventListener("visibilitychange",onResume); window.removeEventListener("online",onResume);},
    onResume,
    hasModel(id){return !!data?.properties.some(p=>p.modelId===id);},
    showModel(id){choose("addresses"); scopeModel=id;render();},
    back(){if (writing) return true; if(!reviewing) return false; reviewing=null;render();choices.addresses.focus({preventScroll:true});return true;},
    setLanguage(next){locale=next;render();},
  };
}
