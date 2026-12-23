import {safeSessionStorage} from "../shared/showroom-client-state.js";
// Existing inventory only: HEAT cosmetic entitlements and mapped housing deeds.
// Prices, eligibility, ownership and receipts come from their existing services.
// This module never changes the server's housing or payment activation gates.
const COPY={
 get:["Get","Obter","Obtener","Ottieni"],owned:["Owned · View","Comprado · Ver","Comprado · Ver","Acquistato · Vedi"],signIn:["Sign in","Entrar","Iniciar sesión","Accedi"],
 close:["Close","Fechar","Cerrar","Chiudi"],cancel:["Cancel","Cancelar","Cancelar","Annulla"],done:["Done","Concluir","Listo","Fatto"],
 checking:["Checking account and availability…","Verificando conta e disponibilidade…","Comprobando cuenta y disponibilidad…","Verifica account e disponibilità…"],
 confirm:["Get {name}","Obter {name}","Obtener {name}","Ottieni {name}"],busy:["Purchasing…","Comprando…","Comprando…","Acquisto in corso…"],
 account:["Account: {name}","Conta: {name}","Cuenta: {name}","Account: {name}"],
 unavailable:["This item is not available for purchase.","Este item não está disponível para compra.","Este artículo no está disponible para comprar.","Questo articolo non è disponibile per l’acquisto."],
 cannotVerify:["Could not verify your account. Retry before purchasing.","Não foi possível verificar sua conta. Tente novamente antes de comprar.","No se pudo verificar tu cuenta. Reintenta antes de comprar.","Impossibile verificare il tuo account. Riprova prima dell’acquisto."],
 retry:["Retry","Tentar novamente","Reintentar","Riprova"],refresh:["Refresh balance","Atualizar saldo","Actualizar saldo","Aggiorna saldo"],
 heatBalance:["Balance: {heat} HEAT","Saldo: {heat} HEAT","Saldo: {heat} HEAT","Saldo: {heat} HEAT"],
 balances:["Balance: {cash} · {heat} HEAT","Saldo: {cash} · {heat} HEAT","Saldo: {cash} · {heat} HEAT","Saldo: {cash} · {heat} HEAT"],
 cashBalance:["Balance: {cash}","Saldo: {cash}","Saldo: {cash}","Saldo: {cash}"],
 heatRemaining:["Balance after purchase: {heat} HEAT","Saldo após a compra: {heat} HEAT","Saldo después de comprar: {heat} HEAT","Saldo dopo l’acquisto: {heat} HEAT"],
 remaining:["Balance after purchase: {cash} · {heat} HEAT","Saldo após a compra: {cash} · {heat} HEAT","Saldo después de comprar: {cash} · {heat} HEAT","Saldo dopo l’acquisto: {cash} · {heat} HEAT"],
 cashRemaining:["Balance after purchase: {cash}","Saldo após a compra: {cash}","Saldo después de comprar: {cash}","Saldo dopo l’acquisto: {cash}"],
 heatShort:["You need {heat} more HEAT.","Você precisa de mais {heat} HEAT.","Te faltan {heat} HEAT.","Ti servono altri {heat} HEAT."],
 cashShort:["You need {cash} more cash.","Você precisa de mais {cash}.","Te faltan {cash}.","Ti servono altri {cash}."],
 topup:["Get {heat} HEAT · {price}","Obter {heat} HEAT · {price}","Obtener {heat} HEAT · {price}","Ottieni {heat} HEAT · {price}"],
 topupUnavailable:["HEAT packs are unavailable at the moment.","Os pacotes HEAT estão indisponíveis no momento.","Los paquetes HEAT no están disponibles por el momento.","I pacchetti HEAT non sono disponibili al momento."],
 cosmeticTerms:["Permanent unlock for compatible vehicles.","Desbloqueio permanente para veículos compatíveis.","Desbloqueo permanente para vehículos compatibles.","Sblocco permanente per i veicoli compatibili."],
 homeTerms:["Permanent private home and parking access.","Casa particular e acesso à garagem permanentes.","Vivienda privada y acceso al garaje permanentes.","Casa privata e accesso al garage permanenti."],
 garageOne:["1 garage space","1 vaga de garagem","1 plaza de garaje","1 posto auto"],
 garageMany:["{count} garage spaces","{count} vagas de garagem","{count} plazas de garaje","{count} posti auto"],
 outdoorOne:["1 outdoor parking space","1 vaga externa","1 plaza exterior","1 posto auto esterno"],
 outdoorMany:["{count} outdoor parking spaces","{count} vagas externas","{count} plazas exteriores","{count} posti auto esterni"],
 purchased:["Purchased successfully","Compra concluída","Compra completada","Acquisto completato"],
 alreadyOwned:["Already owned","Já é seu","Ya es tuyo","Già acquistato"],
 paid:["Paid: {price}","Pago: {price}","Pagado: {price}","Pagato: {price}"],
 useCosmetic:["In Vice Key, visit Afterhours Customs in a compatible vehicle to install your new style.","Em Vice Key, vá à Afterhours Customs em um veículo compatível para instalar seu novo estilo.","En Vice Key, visita Afterhours Customs en un vehículo compatible para instalar tu nuevo estilo.","A Vice Key, visita Afterhours Customs con un veicolo compatibile per installare il nuovo stile."],
 useHome:["In Vice Key, open Phone → Homes → My homes to find your address and garage.","Em Vice Key, abra Celular → Imóveis → Meus imóveis para localizar seu endereço e garagem.","En Vice Key, abre Teléfono → Viviendas → Mis viviendas para localizar tu dirección y garaje.","A Vice Key, apri Telefono → Case → Le mie case per trovare il tuo indirizzo e garage."],
 play:["Open game","Abrir jogo","Abrir juego","Apri gioco"],
 expired:["Session expired. Sign in to continue.","Sessão expirada. Entre para continuar.","Sesión caducada. Inicia sesión para continuar.","Sessione scaduta. Accedi per continuare."],
 accountRequired:["Sign in to keep purchases on your account.","Entre para vincular as compras à sua conta.","Inicia sesión para guardar compras en tu cuenta.","Accedi per salvare gli acquisti sul tuo account."],
 priceChanged:["Price changed. Review the current price before purchasing.","O preço mudou. Confira o preço atual antes de comprar.","Cambió el precio. Revisa el precio actual antes de comprar.","Il prezzo è cambiato. Controlla il prezzo attuale prima dell’acquisto."],
 uncertain:["Could not confirm the purchase. Check ownership and retry safely if needed.","Não foi possível confirmar a compra. Verifique a propriedade e tente novamente se necessário.","No se pudo confirmar la compra. Comprueba la propiedad y vuelve a intentarlo si es necesario.","Impossibile confermare l’acquisto. Verifica la proprietà e riprova se necessario."],
};
const REGION="vice-key-1";
const integer=n=>Number.isSafeInteger(n)&&n>=0;
export const directItemText=(lang,key,values={})=>COPY[key][{en:0,pt:1,es:2,it:3}[lang]??0].replace(/\{(\w+)\}/g,(_,name)=>values[name]??"");
export function chooseDirectHeatPack(packs,shortfall){
 return integer(shortfall)&&shortfall>0?(packs??[]).filter(p=>integer(p.heat)&&integer(p.cents)&&p.heat>=shortfall).sort((a,b)=>a.cents-b.cents||a.heat-b.heat)[0]??null:null;
}
// A new key follows the server's quote revision, not a client-supplied price.
// Same key survives a lost HTTP response and account switches in this tab.
export function directPropertyKey(accountId,id,quoteVersion,storage=safeSessionStorage(),cache=new Map()){
 const storageKey="tv-showroom-property:"+JSON.stringify([accountId,id,quoteVersion]);
 let value=cache.get(storageKey);try{value??=storage?.getItem(storageKey)}catch{}
 value??=crypto.randomUUID();cache.set(storageKey,value);try{storage?.setItem(storageKey,value)}catch{}
 return value;
}
// Cosmetic service uses a deterministic player/item ledger key; property
// service uses an explicit idempotency key and a fresh authoritative quote.
export function directPurchaseRequest(kind,item,{accountId,quoteVersion,heatPrice,storage,cache}={}){
 if(kind==="cosmetic"){
  if(!item?.id||!integer(heatPrice)||heatPrice===0)throw Error("Invalid cosmetic quote");
  return {path:"/api/shop/buy",body:{itemId:item.id,expectedHeat:heatPrice}};
 }
 if(kind!=="home"||!item?.id||typeof quoteVersion!=="string"||!quoteVersion||!accountId)throw Error("Invalid property quote");
 return {path:"/api/properties/buy",body:{regionId:REGION,propertyId:item.id,quoteVersion,idempotencyKey:directPropertyKey(accountId,item.id,quoteVersion,storage,cache)}};
}

export function createDirectItemShop({api,lang="en",fmt=new Intl.NumberFormat(lang),cash=n=>"$"+fmt.format(n),usd=n=>new Intl.NumberFormat(lang,{style:"currency",currency:"USD",currencyDisplay:"code"}).format(n/100),
 getContext,onRefresh,onTopup,loginUrl,playUrl,el,button,link,onChange=()=>{}}){
 const t=(key,values)=>directItemText(lang,key,values);
 const dialog=el("dialog","modal direct-item-dialog");dialog.id="directItemDialog";dialog.setAttribute("aria-labelledby","directItemTitle");
 const head=el("div","modal-head"),title=el("h2","");title.id="directItemTitle";
 const closeButton=button("×","close",()=>close());closeButton.setAttribute("aria-label",t("close"));
 head.append(title,closeButton);
 const body=el("div","direct-item-body");body.id="directItemBody";
 const status=el("p","status");status.id="directItemStatus";status.setAttribute("role","status");
 dialog.append(head,body,status);document.body.append(dialog);
 const propertyKeys=new Map();
 let selected=null,housing=null,housingAccount=null,housingRequest=0,housingPending=null,busy=false,generation=0;
 let propertyIndex=new Map(),deedIndex=new Map(),ownedIndex=new Set(),ownedRef=null,ownedLength=-1;
 const ctx=()=>getContext()??{};
 function accountReady(c=ctx()){return Boolean(c.token&&c.account?.id&&c.token===c.walletToken);}
 function current(s,c=ctx()){return Boolean(s?.token&&s?.accountId&&s.token===c.token&&s.accountId===c.account?.id&&c.walletToken===s.token);}
 function sameHousing(c=ctx()){return accountReady(c)&&housingAccount?.token===c.token&&housingAccount?.id===c.account.id;}
 function getProperty(id,c=ctx()){return sameHousing(c)?propertyIndex.get(id)??null:null;}
 function isOwned(kind,id){
  const c=ctx();
  if(kind==="cosmetic"){
   if(!accountReady(c)||!c.walletVerified||!Array.isArray(c.wallet?.owned))return false;
   const owned=c.wallet.owned;
   if(owned!==ownedRef||owned.length!==ownedLength){ownedRef=owned;ownedLength=owned.length;ownedIndex=new Set(owned);}
   return ownedIndex.has(id);
  }
  return Boolean(getProperty(id,c)?.owned);
 }
 function receiptFor(kind,id){return kind==="home"&&sameHousing()?deedIndex.get(id)??null:null}
 function updateSelection(){if(dialog.open&&!busy&&selected)render();}
 function notifyChange(){onChange();}
 // Only read housing when the public shop has actual homes to purchase. A
 // private account's previous deed data must never survive auth or failed reads.
 async function refresh(){
  const c=ctx();
  if(!accountReady(c)||!c.catalog?.homes?.some(p=>p.available)){
   const changed=Boolean(housing||housingAccount);housing=null;housingAccount=null;propertyIndex.clear();deedIndex.clear();++housingRequest;housingPending=null;if(changed)notifyChange();updateSelection();return;
  }
  const key=JSON.stringify([c.token,c.account.id]);
  if(housingPending?.key===key)return housingPending.promise;
  const request=++housingRequest;
  const token=c.token,id=c.account.id;
  const run=async()=>{
   try{
    const data=await api("/api/properties?regionId="+REGION);
    if(request!==housingRequest||!current({token,accountId:id}))return;
    if(!Array.isArray(data.properties)||!Array.isArray(data.deeds)||!integer(data.money))throw Error("Invalid property account");
    housing=data;housingAccount={token,id};
    propertyIndex=new Map(data.properties.filter(p=>!p.storyOnly&&p.regionId===REGION).map(p=>[p.id,p]));
    deedIndex=new Map(data.deeds.map(d=>[d.propertyId,d]));
   }catch{
    if(request!==housingRequest||!current({token,accountId:id}))return;
    housing=null;housingAccount=null;propertyIndex.clear();deedIndex.clear();
   }finally{
    if(request===housingRequest&&current({token,accountId:id})){notifyChange();updateSelection();}
   }
  };
  const pending={key,promise:run()};housingPending=pending;
  try{await pending.promise}finally{if(housingPending===pending)housingPending=null;}
 }
 function close(){
  if(busy)return;
  ++generation;selected=null;
  if(dialog.open)dialog.close();
 }
 dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();else {++generation;selected=null;}});
 dialog.addEventListener("close",()=>{if(!dialog.open&&!busy)selected=null;});
 function actions(...nodes){const bar=el("div","modal-actions");bar.append(...nodes);body.append(bar);}
 function action(key,fn,values){return button(t(key,values),"primary",fn)}
 function cancel(key="cancel"){return button(t(key),"outline",close)}
 const put=(key,values,cls="purchase-copy")=>body.append(el("p",cls,t(key,values)));
 const currency=(cashPrice,heatPrice)=>[cashPrice?cash(cashPrice):null,heatPrice?fmt.format(heatPrice)+" HEAT":null].filter(Boolean).join(" · ");
 function capacityCopy(property){
  if(!integer(property.capacity)||property.capacity<1)return;
  const outdoors=property.storageKind==="outdoor";
  put(outdoors?property.capacity===1?"outdoorOne":"outdoorMany":property.capacity===1?"garageOne":"garageMany",{count:fmt.format(property.capacity)});
 }
 function offer(s,c=ctx()){
  if(c.catalogFresh===false)return null;
  const item=s.kind==="home"?c.catalog?.homes?.find(p=>p.id===s.id):c.catalog?.cosmetics?.find(p=>p.id===s.id);
  if(s.kind==="home")return item?.available?item:null;
  return item&&integer(item.heatPrice)&&item.heatPrice>0?item:null;
 }
 function render({message="",success=false,receipt=null,checking=false}={}){
  const s=selected;if(!s)return;
  const c=ctx(),item=offer(s,c)??s.item,home=s.kind==="home",property=getProperty(s.id,c);
  title.textContent=item.name;body.replaceChildren();status.textContent=message;
  if(!home){const photo=el("img","direct-item-photo");photo.src="/assets/showroom/customs/"+encodeURIComponent(item.id.replace(":","-"))+".webp";photo.alt=item.name;photo.onerror=()=>photo.remove?.();body.append(photo);}
  const owned=isOwned(s.kind,s.id);
  // An explicit matching purchase response is sufficient to report the result;
  // never display another account's receipt after the token changes.
  if((owned||receipt)&&current(s,c)){
   body.append(el("strong","cost-hero",t(success?"purchased":"alreadyOwned")));
   const deed=home?(receipt??receiptFor("home",s.id)):null;
   if(home&&deed&&integer(deed.cashPaid)&&integer(deed.heatPaid))put("paid",{price:currency(deed.cashPaid,deed.heatPaid)},"purchase-account");
   if(home)capacityCopy(property??deed??item);
   put(home?"useHome":"useCosmetic");
   actions(cancel("done"),link(t("play"),"primary",playUrl));return;
  }
  const live=offer(s,c);
  const cashPrice=home?(property?.cashPrice??item.cashPrice):0;
  const walletPrice=c.walletVerified?c.wallet?.prices?.[s.id]:null;
  const heatPrice=home?(property?.heatPrice??item.heatPrice??0):(integer(walletPrice)?walletPrice:item.heatPrice);
  body.append(el("strong","cost-hero",currency(cashPrice,heatPrice)));
  if(!live){put("unavailable");actions(cancel("done"));return}
  if(!c.token||c.accountStatus==="expired"||c.accountStatus==="guest"){
   put(c.accountStatus==="expired"?"expired":"accountRequired");actions(cancel(),link(t("signIn"),"primary",loginUrl({kind:s.kind,id:s.id})));return;
  }
  if(checking){put("checking");actions(cancel());return}
  if(!accountReady(c)||!current(s,c)||(!home&&(!c.walletVerified||!Array.isArray(c.wallet?.owned)))||(home&&(!sameHousing(c)||!property))){
   put("cannotVerify");actions(cancel(),action("retry",()=>recheck()));return;
  }
  // Never trust the public/decorative price for a real charge. Home quote,
  // availability and balances come from the property account; cosmetic price
  // and wallet ownership come from the account's verified wallet response.
  if(home&&(!housing.purchaseEnabled||(heatPrice>0&&!housing.premiumEnabled)||!integer(cashPrice)||!integer(heatPrice)||typeof property.quoteVersion!=="string")){
   put("unavailable");actions(cancel("done"));return;
  }
  if(!home&&(!integer(walletPrice)||walletPrice===0)){
   put("unavailable");actions(cancel("done"));return;
  }
  const money=home?housing.money:c.wallet?.cash;
  const heat=home?housing.heat:c.wallet?.balance;
  if(!integer(heatPrice)||(!home&&!integer(heat))||(home&&(!integer(money)||(heatPrice>0&&!integer(heat))))){
   put("cannotVerify");actions(cancel(),action("retry",()=>recheck()));return;
  }
  put("account",{name:c.account.username},"purchase-account");
  const haveHeat=integer(heat)?heat:0,cashGap=home?Math.max(0,cashPrice-money):0,heatGap=Math.max(0,heatPrice-haveHeat);
  put(home?(heatPrice?"balances":"cashBalance"):"heatBalance",{cash:cash(integer(money)?money:0),heat:fmt.format(haveHeat)},"purchase-account");
  put(home?"homeTerms":"cosmeticTerms");if(home)capacityCopy(property);
  if(cashGap||heatGap){
   if(cashGap)put("cashShort",{cash:cash(cashGap)},"delivery-location");
   if(heatGap)put("heatShort",{heat:fmt.format(heatGap)},"delivery-location");
   // A HEAT top-up cannot resolve a cash shortfall. Do not encourage a card
   // charge for an item that still cannot be bought for the available cash.
   if(cashGap){actions(cancel(),link(t("play"),"primary",playUrl));return}
   const pack=chooseDirectHeatPack(c.wallet?.packs??c.catalog?.packs,heatGap);
   if(pack&&c.walletVerified&&c.wallet?.checkoutEnabled){
    actions(cancel(),action("topup",()=>{if(!current(s)||busy)return;close();onTopup(pack,{kind:s.kind,id:s.id,name:item.name});},{heat:fmt.format(pack.heat),price:usd(pack.cents)}));
   }else{put("topupUnavailable");actions(cancel(),action("refresh",()=>recheck()));}
   return;
  }
  const quote={...s,token:c.token,accountId:c.account.id,heatPrice,quoteVersion:property?.quoteVersion,cashPrice};
  put(home?(heatPrice?"remaining":"cashRemaining"):"heatRemaining",{cash:cash((integer(money)?money:0)-cashPrice),heat:fmt.format(haveHeat-heatPrice)});
  actions(cancel(),action("confirm",()=>buy(quote),{name:item.name}));
 }
 function adoptAccount(s){
  const c=ctx();
  if(accountReady(c)){s.token=c.token;s.accountId=c.account.id;}
 }
 async function recheck(){
  const s=selected;if(!s||busy)return;
  const ticket=++generation,token=ctx().token;render({checking:true});
  try{await onRefresh();}catch{}
  if(ticket!==generation||selected!==s||!dialog.open)return;
  if(ctx().token!==token){if(!ctx().token)render();else close();return;}
  adoptAccount(s);await refresh();
  if(ticket===generation&&selected===s&&dialog.open)render();
 }
 function open(kind,item){
  if(busy||!item?.id||!(kind==="home"||kind==="cosmetic"))return;
  if(!ctx().token&&offer({kind,id:item.id})){location.assign(loginUrl({kind,id:item.id}));return}
  ++generation;selected={kind,id:item.id,item,token:ctx().token,accountId:ctx().account?.id};adoptAccount(selected);
  render({checking:!!ctx().token});if(!dialog.open)dialog.showModal();
  if(ctx().token)void recheck();
 }
 async function buy(quote){
  if(busy||!selected||selected.id!==quote.id||selected.kind!==quote.kind||!current(quote))return;
  const c=ctx(),home=quote.kind==="home",p=getProperty(quote.id,c);
  // Stale account, wallet response or quote invalidates the button.
  if(!offer(quote,c)|| (home?(!p||p.owned||!housing.purchaseEnabled||(p.heatPrice>0&&!housing.premiumEnabled)||p.quoteVersion!==quote.quoteVersion||p.cashPrice!==quote.cashPrice||p.heatPrice!==quote.heatPrice||housing.money<quote.cashPrice||(quote.heatPrice>0&&housing.heat<quote.heatPrice)):(!c.walletVerified||!Array.isArray(c.wallet?.owned)||c.wallet?.prices?.[quote.id]!==quote.heatPrice||c.wallet.balance<quote.heatPrice||c.wallet.owned.includes(quote.id)))){
   await recheck();return;
  }
  busy=true;closeButton.disabled=true;body.querySelectorAll("button,a").forEach(node=>{if(node.tagName==="BUTTON")node.disabled=true;else node.removeAttribute("href");});
  status.textContent=t("busy");
  let receipt=null,message="",acknowledged=false;
  try{
   const {path,body:payload}=directPurchaseRequest(quote.kind,quote.item,{accountId:quote.accountId,quoteVersion:quote.quoteVersion,heatPrice:quote.heatPrice,cache:propertyKeys});
   const result=await api(path,{method:"POST",body:JSON.stringify(payload)});
   if(!current(quote))return;
   if(home){
    if(!result.ok||result.deed?.propertyId!==quote.id)throw Error("Missing property receipt");
    receipt=result.deed;acknowledged=true;
   }else{
    if(result.itemId!==quote.id||!integer(result.balance))throw Error("Missing cosmetic receipt");
    receipt={id:quote.id};acknowledged=true;
   }
  }catch(error){
   message=t(error.status===401?"expired":error.code==="PRICE_CHANGED"?"priceChanged":["INSUFFICIENT_HEAT","INSUFFICIENT_FUNDS","PROPERTY_ALREADY_OWNED"].includes(error.code)?"retry":["PURCHASES_DISABLED","PREMIUM_DISABLED","UNKNOWN_PROPERTY","UNKNOWN_HEAT_ITEM","IMPERSONATION_FORBIDDEN"].includes(error.code)?"unavailable":"uncertain");
  }finally{
   // Never optimistically debit. Verify private ownership and all balances
   // after success or ambiguous transport failure.
   try{await onRefresh();await refresh();}catch{}
   busy=false;closeButton.disabled=false;
   if(!dialog.open||selected?.id!==quote.id||selected?.kind!==quote.kind)return;
   if(!current(quote)){if(!ctx().token)render({message:t("expired")});else close();return}
   const recovered=isOwned(quote.kind,quote.id);
   notifyChange();
   render({message:acknowledged||recovered?"":message,success:acknowledged||recovered,receipt});
  }
 }
 function controlState(kind,id){
  const c=ctx(),owned=isOwned(kind,id);
  return {owned,guest:!c.token,disabled:busy&&selected?.kind===kind&&selected?.id===id||!owned&&c.catalogFresh===false};
 }
 function control(kind,item,{beforeOpen}={}){
  const {owned,guest,disabled}=controlState(kind,item.id);
  const b=button(t(owned?"owned":guest?"signIn":"get"),"primary",()=>{beforeOpen?.();open(kind,item)});
  b.dataset.directItem=item.id;b.dataset.directKind=kind;
  b.setAttribute("aria-label",t(owned?"alreadyOwned":"confirm",{name:item.name}));
  b.disabled=Boolean(disabled);
  return b;
 }
 function invalidateAccount(){
  ++generation;++housingRequest;selected=null;housing=null;housingAccount=null;housingPending=null;
  propertyIndex.clear();deedIndex.clear();ownedIndex.clear();ownedRef=null;ownedLength=-1;
  if(dialog.open)dialog.close();title.textContent="";body.replaceChildren();status.textContent="";
 }
 return {control,controlState,open,refresh,isOwned,close,invalidateAccount};
}
