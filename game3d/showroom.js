import { translationRow } from "../shared/translation-overrides.js";
import { API_URL, getToken } from "./auth.js";
import { ENTRY_LOCALES, entryLanguage, entryUrl, translateEntryPage } from "../shared/entry-i18n.js";
import { HOLIDAY_2026_SHOWROOM } from "../shared/holiday-2026-catalog.js";
import { SEASONAL_CAR_OFFERS, SHOWROOM_CAR_OFFERS } from "../shared/seasonal-car-offers.js";
import { SHOWROOM_COPY } from "../shared/showroom-copy.js";
import { RESPRAY_PAINTS } from "../shared/respray-paints.js";
import { rememberResprayHint } from "./respray-showroom-link.js";
import { createDirectItemShop } from "./showroom-direct-items.js";
import {accountStillMatches,currentHeatPack,checkoutRetryKey,clearCheckoutRetry,rememberCheckoutOrder,checkoutDestination,createShowroomRenderCache} from "../shared/showroom-client-state.js";

const lang=entryLanguage(), locale=ENTRY_LOCALES[lang];
const t=(key,values={})=>translationRow("showroom", key, lang, SHOWROOM_COPY[key]).replace(/\{(\w+)\}/g,(_,name)=>values[name]??"");
translateEntryPage(t,lang);
const $=id=>document.getElementById(id);
$("homeLink").href=entryUrl("/landing.html",lang);
$("playLink").href=entryUrl("/landing.html",lang);
$("historyLink").href=entryUrl("/payments.html",lang);
for (const id of ["previewClose","checkoutClose","seasonalClose"]) $(id).setAttribute("aria-label",t("close"));
const fmt=new Intl.NumberFormat(locale);
const cash=n=>"$"+fmt.format(n);
const usdFormat=new Intl.NumberFormat(locale,{style:"currency",currency:"USD",currencyDisplay:"code"});
const usd=n=>usdFormat.format(n/100);
const el=(tag,cls="",text="")=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
function button(text,cls,fn){const b=el("button",cls,text);b.type="button";b.onclick=fn;return b}
function link(text,cls,href){const a=el("a",cls,text);a.href=href;return a}
function art(src,alt,loading="lazy"){
 const i=el("img");i.src=src;i.alt=alt;i.loading=loading;i.decoding="async";return i;
}
const imageDir="/assets/showroom/";
const homeImage=id=>"/assets/real-estate/"+encodeURIComponent(id)+".webp";
const carImage=id=>imageDir+"photos/"+encodeURIComponent(id)+".webp";
const studioCarImage=id=>imageDir+encodeURIComponent(id)+".webp";
const interiorImage=id=>imageDir+encodeURIComponent(id)+"-interior.webp";
const loginUrl=entryUrl("/landing.html?return=showroom",lang);
const customImage=id=>imageDir+"customs/"+encodeURIComponent(id.replace(":","-"))+".webp";
let directShop;
const renderCache=createShowroomRenderCache();
let catalogFresh=false,catalog, wallet=null, account=null, walletToken="", walletRequest=0, allStyles=false, allPaints=false, catalogLoading=false;
let seasonalState=null, seasonalBusy=false, selectedSeasonal=null;
let accountStatus=getToken()?"checking":"guest",walletPending=null,walletVerified=false;
const gameSourceKey="tv-seasonal-source";
let openedFromGame=new URLSearchParams(location.search).get("from")==="game";
try{
 if(openedFromGame)sessionStorage.setItem(gameSourceKey,String(Date.now()));
 else {const at=Number(sessionStorage.getItem(gameSourceKey));openedFromGame=Number.isFinite(at)&&at>0&&Date.now()-at<12*3600000;}
}catch{}
const seasonalOfferFallback=new Map([...SEASONAL_CAR_OFFERS,...SHOWROOM_CAR_OFFERS].map(offer=>[offer.id,offer]));
const seasonalLoginUrl=id=>entryUrl("/landing.html?return=showroom&item="+encodeURIComponent(id)+(openedFromGame?"&from=game":""),lang);
async function api(path,options={}){
 const token=getToken(),timeout=AbortSignal.timeout(options.method==="POST"?30000:12000);
 const signal=options.signal?AbortSignal.any([options.signal,timeout]):timeout;
 const res=await fetch(API_URL+path,{...options,signal,cache:"no-store",headers:{...(token?{Authorization:"Bearer "+token}:{}),...(options.body?{"Content-Type":"application/json"}:{}),...(options.headers??{})}});
 let data;try{data=await res.json()}catch(e){if(res.ok)throw e;data={};}
 if(token!==getToken()){const error=Error("Account changed");error.code="ACCOUNT_CHANGED";throw error;}
 if(!res.ok){const error=Error("HTTP "+res.status);error.status=res.status;error.code=data?.error;throw error;}
 if(!data||typeof data!=="object"||Array.isArray(data))throw Error("Invalid API response");
 return data;
}
function card(media,name,status,statusClass){
 const root=el("article","card"), pic=el("div","card-media"), body=el("div","card-copy");
 if(status)pic.append(el("span","tag "+statusClass,status));
 pic.append(media);body.append(el("h3","",name));root.append(pic,body);return {root,pic,body};
}
function replaceGrid(grid,nodes){
 const active=grid.contains(document.activeElement)?document.activeElement:null;
 const owner=active&&[...grid.children].find(child=>child.contains(active));
 const itemId=owner&&(owner.dataset.carId??owner.dataset.homeId??owner.dataset.cosmeticId??owner.dataset.holidayId??owner.dataset.packHeat);
 const controlIndex=owner?[...owner.querySelectorAll("button,a")].indexOf(active):-1;
 grid.replaceChildren(...nodes);
 if(itemId!=null&&controlIndex>=0){
  const next=nodes.find(child=>(child.dataset.carId??child.dataset.homeId??child.dataset.cosmeticId??child.dataset.holidayId??child.dataset.packHeat)===itemId);
  const control=next?.querySelectorAll("button,a")[controlIndex];if(control&&!control.disabled)control.focus({preventScroll:true});
 }
}
function offerViewKey(id){
 const offer=seasonalOffer(id),owned=seasonalOwned(id);
 return [id,offer?.heatPrice,offer?.available,offer?.unavailable,offer?.quoteVersion,Boolean(owned),owned?.garageId??null];
}
const accountViewKey=()=>[catalogFresh,accountStatus,Boolean(getToken()),purchaseReady()];
const cosmeticPrice=item=>walletVerified?wallet?.prices?.[item.id]??item.heatPrice:item.heatPrice;
function propertyPrice(p) {
 const price=el("div","price",cash(p.cashPrice));
 if(p.heatPrice)price.append(el("span","heat-price"," + "+fmt.format(p.heatPrice)+" HEAT"));
 return price;
}
const storageLabel=p=>t(p.storageKind==="outdoor"?"outdoors":p.capacity===1?"bay":"bays",{n:p.capacity});
function showCarGrid(){
 const cars=catalog.cars.filter(c=>c.available||seasonalOwned(c.id));
 if(!renderCache.changed("cars",[accountViewKey(),cars.map(c=>[offerViewKey(c.id),c.name,c.color,c.speed,c.acceleration])]))return;
 replaceGrid($("carGrid"),cars.map(c=>{
  const owned=seasonalOwned(c.id);
  const img=art(carImage(c.id),c.name), {root,pic,body}=card(img,c.name,owned?t("holidayOwned"):null,"available");
  root.dataset.carId=c.id;pic.classList.add("car");
  img.onerror=()=>{img.onerror=()=>{img.remove();pic.append(el("span","muted",c.name));};img.src=studioCarImage(c.id);};
  img.onclick=()=>openCar(c);
  body.append(el("div","price store-price","◈ "+fmt.format(c.heatPrice)+" HEAT"));
  body.append(el("div","meta",fmt.format(c.speed)+" km/h  ·  "+fmt.format(c.acceleration)+" m/s²"),holidayBuyControl({...c,kind:"car"},false,"primary store-get"),button(t("preview"),"outline",()=>openCar(c)));
  return root;
 }));
 $("cars").hidden=!cars.length; $("carsNav").hidden=!cars.length; $("carsQuick").hidden=!cars.length;document.querySelector(".hero-actions a[href=\"#cars\"]").hidden=!cars.length;
 const heroCar=cars.find(c=>c.id==="testarossaVice")??cars[0];
 $("heroVisual").hidden=!heroCar;
 if(heroCar){
  if($("heroCarImage").getAttribute("src")!==carImage(heroCar.id))$("heroCarImage").src=carImage(heroCar.id);
  $("heroCarImage").alt=heroCar.name;
  $("heroCarName").textContent=heroCar.name;
  $("heroCarPrice").textContent="◈ "+fmt.format(heroCar.heatPrice)+" HEAT";
  $("heroCarAction").replaceChildren(holidayBuyControl({...heroCar,kind:"car"},false,"primary store-get"));
 }
}
function showHomeGrid(){
 const homes=catalog.homes.filter(p=>p.available||directShop.isOwned("home",p.id));
 if(!renderCache.changed("homes",[catalogFresh,homes.map(p=>[p.id,p.modelId,p.name,p.cashPrice,p.heatPrice,p.capacity,p.storageKind,p.available,directShop.controlState("home",p.id)])]))return;
 replaceGrid($("homeGrid"),homes.map(p=>{
  const {root,body}=card(art(homeImage(p.modelId),p.name),p.name,t(directShop.isOwned("home",p.id)?"holidayOwned":"available"),"available");
  root.dataset.homeId=p.id;body.append(propertyPrice(p),el("span","meta",storageLabel(p)),directShop.control("home",p),button(t("interior"),"outline",()=>openHome(p)));
  return root;
 }));
 $("homes").hidden=!homes.length; $("homesNav").hidden=!homes.length; $("homesQuick").hidden=!homes.length;
}
function showCustomGrid(){
 const enabled=catalog.commerceReady!==false; $("customs").hidden=!enabled; $("customsNav").hidden=!enabled; $("customsQuick").hidden=!enabled;
 if(!enabled){if(renderCache.changed("customs",[false]))$("customGrid").replaceChildren();return;}
 const featured=["vinyl:itasha-ember","vinyl:tora-tiger","vinyl:sakura-wink","vinyl:teal-diva","vinyl:ghost-maid","vinyl:plasma-surge","vinyl:straw-captain","neon:prism-pulse","decal:vice-flamingo"];
 const items=allStyles?catalog.cosmetics:featured.map(id=>catalog.cosmetics.find(c=>c.id===id)).filter(Boolean);
 const owned=walletVerified&&sameAccount()?new Set(wallet?.owned??[]):new Set();
 if(!renderCache.changed("customs",[true,catalogFresh,allStyles,catalog.cosmetics.length,items.map(c=>[c.id,c.name,c.description,cosmeticPrice(c),owned.has(c.id),directShop.controlState("cosmetic",c.id)])]))return;
 const nodes=items.map(c=>{
  const photo=button("","photo-inspect",()=>openCosmetic(c));photo.setAttribute("aria-label",c.name+" · "+t("viewPhoto"));photo.append(art(customImage(c.id),c.name));
  const {root,pic,body}=card(photo,c.name,owned.has(c.id)?t("owned"):null,"available");pic.classList.add("custom-photo");
  root.dataset.cosmeticId=c.id;body.append(el("div","price store-price","◈ "+fmt.format(cosmeticPrice(c))+" HEAT"),el("span","meta",c.description),directShop.control("cosmetic",c));
  return root;
 });
 replaceGrid($("customGrid"),nodes);
 let control=$("allStyles");
 if(!control){control=button(t("allCustoms"),"outline",()=>{allStyles=true;showCustomGrid()});control.id="allStyles";control.style.marginTop="12px";$("customGrid").after(control);}
 control.hidden=allStyles||catalog.cosmetics.length<=items.length;
}
function showPaintGrid(){
 const picks=["pink","yellow","violet","petrol","pearl-sunset","metallic-lagoon","metallic-cherry","show-chrome"];
 const paints=allPaints?RESPRAY_PAINTS:picks.map(id=>RESPRAY_PAINTS.find(p=>p.id===id)).filter(Boolean);
 $("paintGrid").replaceChildren(...paints.map(p=>{
  const photo=button("","photo-inspect",()=>openPaint(p));photo.setAttribute("aria-label",p.name+" · "+t("viewPhoto"));photo.append(art(customImage("paint-"+p.id),p.name));
  const {root,pic,body}=card(photo,p.name,null,"available");pic.classList.add("custom-photo");root.dataset.paintId=p.id;
  body.append(el("div","price",cash(p.price)),button(t("holidayBuy"),"primary store-get",()=>openPaint(p)));
  return root;
 }));
 $("allPaints").hidden=allPaints||paints.length===RESPRAY_PAINTS.length;
}
function openCosmetic(c){
 disposePreview();$("previewTitle").textContent=c.name;
 previewBody.append(art(customImage(c.id),c.name,"eager"),el("div","price store-price","◈ "+fmt.format(cosmeticPrice(c))+" HEAT"),el("p","muted",c.description),directShop.control("cosmetic",c,{beforeOpen:()=>previewDialog.close()}));
 previewDialog.showModal();
}
function openPaint(p){
 disposePreview();$("previewTitle").textContent=p.name;
 previewBody.append(art(customImage("paint-"+p.id),p.name,"eager"),el("div","price",cash(p.price)),el("p","muted",t("paintAtShop")));
 const action=button(t("holidayGetProduct",{name:p.name}),"primary store-get",()=>{
  const signedIn=sameAccount();
  const saved=signedIn&&rememberResprayHint(localStorage,account.id,p.id);
  const lobby=entryUrl("/lobby.html?regionId=vice-key-1",lang);
  if(saved&&openedFromGame){
   action.replaceWith(el("p","muted",t("paintRouteReady")),link(t("holidayOpenGame"),"outline",lobby));
  }else location.assign(lobby);
 });
 previewBody.append(action);previewDialog.showModal();
}
$("allPaints").onclick=()=>{allPaints=true;showPaintGrid()};
let preview=null,previewGeneration=0;
const previewDialog=$("previewDialog"), previewBody=$("previewBody");
function disposePreview(){previewGeneration++;preview?.dispose();preview=null;previewBody.replaceChildren()}
previewDialog.addEventListener("close",disposePreview);$("previewClose").onclick=()=>previewDialog.close();
function openHome(p){
 disposePreview();$("previewTitle").textContent=p.name;
 const id=p.modelId||p.id;
 previewBody.append(art(homeImage(id),p.name,"eager"));
 {
  previewBody.append(propertyPrice(p),el("p","muted",storageLabel(p)),directShop.control("home",p,{beforeOpen:()=>previewDialog.close()}),el("h3","subhead",t("garageInside")));
  const inside=art(interiorImage(id),p.name+" – "+t("garageInside"),"eager");inside.onerror=()=>{inside.previousElementSibling?.remove();inside.remove()};
  previewBody.append(inside);
 }
 previewDialog.showModal();
}
async function openCar(c){
 disposePreview();const generation=previewGeneration;$("previewTitle").textContent=c.name;
 const canvas=el("canvas"), controls=el("div","modal-actions");
 canvas.setAttribute("aria-label",c.name+" – "+t("rotation"));
 const fallback=art(carImage(c.id),c.name,"eager");
 previewBody.append(fallback,el("p","muted",t("rotation")),controls);
 const purchase=el("div","holiday-modal-purchase");purchase.dataset.offerKey=JSON.stringify([offerViewKey(c.id),accountViewKey()]);purchase.append(holidayPrice(c),holidayBuyControl({...c,kind:"car"},true,"primary store-get"));previewBody.append(purchase,el("p","muted",t("permanentCarTerms")));
 previewDialog.showModal();
 try{
  const {dealerPreview}=await import("./dealer-preview.js");
  if(!previewDialog.open||generation!==previewGeneration)return;
  fallback.replaceWith(canvas);
  preview=dealerPreview(canvas);preview.show(c.id,c.color);
  const left=button("↶","outline",()=>preview?.rotate(-.4)),right=button("↷","outline",()=>preview?.rotate(.4));left.setAttribute("aria-label",t("holidayRotateLeft"));right.setAttribute("aria-label",t("holidayRotateRight"));controls.append(left,right);
 }catch{
  if(generation!==previewGeneration)return;
  preview?.dispose();preview=null;
  if(canvas.isConnected)canvas.replaceWith(fallback);
 }
}
// Public artwork and local price definitions are available even during a fetch
// failure; an actual purchase is enabled only by the authoritative server offer.
const holidayImage=id=>seasonalOfferFallback.has(id)?carImage(id):studioCarImage(id);
const catalogCarOffer=id=>catalog?.seasonalCars?.find(item=>item.id===id)??catalog?.cars?.find(item=>item.id===id);
const seasonalLiveOffer=id=>catalogFresh?catalogCarOffer(id):null;
const isHolidayCar=id=>SEASONAL_CAR_OFFERS.some(o=>o.id===id);
const carItem=id=>HOLIDAY_2026_SHOWROOM.find(a=>a.id===id&&a.kind==="car")??(seasonalOfferFallback.has(id)?{id,name:seasonalOffer(id).name,kind:"car"}:null);
const seasonalOffer=id=>catalogCarOffer(id)??seasonalOfferFallback.get(id);
const sameAccount=()=>Boolean(getToken()&&walletToken===getToken()&&account?.id);
const purchaseReady=()=>sameAccount()&&accountStatus==="ready"&&walletVerified&&Number.isFinite(wallet?.balance)&&Array.isArray(seasonalState?.owned)&&Array.isArray(seasonalState?.garages);
const seasonalOwned=id=>sameAccount()?seasonalState?.owned?.find(item=>item.id===id):null;
const availableGarages=()=>seasonalState?.garages?.filter(garage=>garage.free>0)??[];
const heatBalance=()=>wallet?.balance??seasonalState?.balance??0;
const holidayDateFmt=new Intl.DateTimeFormat(locale,{month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"UTC",hourCycle:"h23"});
let holidayRowBound=false;
function holidayPrice(item) {
 const offer=seasonalOffer(item.id),price=el("div","holiday-price");
 if(offer){price.textContent="◈ "+fmt.format(offer.heatPrice);price.append(el("span","","HEAT"));}
 else {price.classList.add("pending");price.textContent=t("holidayPaused")}
 return price;
}
function holidayBuyControl(item,fromPreview=false,cls="holiday-buy"){
 const owned=seasonalOwned(item.id),offer=seasonalLiveOffer(item.id);
 const action=()=>{if(fromPreview)previewDialog.close();openSeasonal(item.id)};
 let label=owned?(owned.garageId?"holidayOwnedView":"holidayReservedView"):item.kind==="dress"?"holidayDressSoon":"holidayBuy";
 let disabled=false,signin=false;
 if(owned){/* receipt remains accessible after the sale */}
 else if(item.kind==="dress")disabled=true;
 else if(!offer?.available){label=offer?.unavailable==="SEASON_ENDED"?"holidayEnded":"holidayPaused";disabled=true;}
 else if(!getToken()||accountStatus==="expired"||accountStatus==="guest"){label="holidaySignIn";signin=true;}
 else if(!purchaseReady()){
  label=accountStatus==="checking"?"holidayVerify":"holidayWalletRetry";disabled=accountStatus==="checking";
 }
 const b=button(t(label),cls,signin?()=>location.assign(seasonalLoginUrl(item.id)):action);
 b.dataset.holidayBuy=item.id;b.dataset.purchaseState=owned?"owned":signin?"signin":disabled?"unavailable":purchaseReady()?"buy":"retry";
 b.disabled=disabled;
 if(owned?.garageId)b.classList.add("is-owned");
 if(signin)b.setAttribute("aria-label",t("holidaySignIn")+" · "+item.name);
 else if(!owned&&item.kind==="car"&&purchaseReady()&&offer?.available)b.setAttribute("aria-label",t("holidayGetProduct",{name:item.name})+" · "+fmt.format(offer.heatPrice)+" HEAT");
 return b;
}
function showHolidayRow(){
 const row=$("holidayRow"),scrollLeft=row.scrollLeft;
 const items=HOLIDAY_2026_SHOWROOM.filter(item=>item.kind==="car"&&(!catalog||catalogCarOffer(item.id)?.available||seasonalOwned(item.id)));
 $("christmas").hidden=!!catalog&&!items.length;document.querySelector(".holiday-nav").hidden=$("christmas").hidden;
 if(renderCache.changed("holiday",[accountViewKey(),items.map(item=>offerViewKey(item.id))])){
 replaceGrid(row,items.map(item=>{
  const root=el("article","holiday-card");
  const kind=t(item.kind==="car"?"holidayCar":"holidayDress");
  const media=button("","holiday-art",()=>openHoliday(item));
  media.setAttribute("aria-label",item.name+" – "+t("preview"));
  const photo=art(holidayImage(item.id),item.name);photo.onerror=()=>{photo.onerror=null;photo.src=studioCarImage(item.id)};media.append(photo);
  root.append(el("span","holiday-kind",kind),media,el("h3","",item.name),holidayPrice(item),holidayBuyControl(item),button(t("preview"),"holiday-inspect",()=>openHoliday(item)));
  root.dataset.holidayId=item.id;if(seasonalOwned(item.id))root.dataset.holidayOwned="true";
  return root;
 }));
 row.scrollLeft=scrollLeft;
 }
 const prev=$("holidayPrev"),next=$("holidayNext");
 const update=()=>{prev.disabled=row.scrollLeft<=1;next.disabled=row.scrollLeft+row.clientWidth>=row.scrollWidth-1};
 if(!holidayRowBound){
  holidayRowBound=true;
  prev.setAttribute("aria-label",t("holidayPrevious"));next.setAttribute("aria-label",t("holidayNext"));
  const scroll=direction=>row.firstElementChild&&row.scrollBy({left:direction*(row.firstElementChild.offsetWidth+12)*Math.max(1,Math.floor(row.clientWidth/row.firstElementChild.offsetWidth)),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  prev.onclick=()=>scroll(-1);next.onclick=()=>scroll(1);
  row.addEventListener("scroll",update,{passive:true});window.addEventListener("resize",update);
 }
 update();
 const active=catalogFresh&&catalog?.seasonalCars?.find(offer=>offer.available);
 $("seasonalSaleState").textContent=active?t("holidayDate",{date:holidayDateFmt.format(new Date(active.endsAt))}):t(catalog?.seasonalCars?.some(offer=>offer.unavailable==="SEASON_ENDED")?"holidayEnded":"holidayPreview");
 $("seasonalBalance").hidden=!getToken()&&accountStatus!=="expired";
 if(!$("seasonalBalance").hidden)$("seasonalBalance").textContent=purchaseReady()?t("holidayWallet",{n:fmt.format(heatBalance())}):t(accountStatus==="checking"?"holidayVerify":accountStatus==="expired"?"holidaySessionExpired":"holidayBalanceUnavailable");
}
async function openHoliday(item){
 disposePreview();const generation=previewGeneration;
 $("previewTitle").textContent=item.name;
 const fallback=art(holidayImage(item.id),item.name,"eager");fallback.className="holiday-fallback";
 const canvas=el("canvas","holiday-canvas"), controls=el("div","modal-actions holiday-modal-controls");
 canvas.setAttribute("aria-label",item.name+" – "+t("rotation"));
 previewBody.append(fallback,controls);
 if(item.kind==="car"){
  const purchase=el("div","holiday-modal-purchase");purchase.dataset.offerKey=JSON.stringify([offerViewKey(item.id),accountViewKey()]);purchase.append(holidayPrice(item),holidayBuyControl(item,true));previewBody.append(purchase,el("p","holiday-modal-note",t("holidayPreviewTerms")));
 }else previewBody.append(el("p","holiday-modal-note",t("holidayPreviewOnly")));
 previewDialog.showModal();
 let instance;
 try{
  const {createHolidayPreview}=await import("./holiday-showroom-preview.js");
  if(!previewDialog.open||generation!==previewGeneration)return;
  fallback.replaceWith(canvas);
  instance=await createHolidayPreview(canvas,item);
  if(!previewDialog.open||generation!==previewGeneration){instance.dispose();return;}
  preview=instance;
  for(const [label,delta,key] of [["↶",-.4,"holidayRotateLeft"],["↷",.4,"holidayRotateRight"]]){
   const control=button(label,"outline",()=>preview?.rotate(delta));control.setAttribute("aria-label",t(key));controls.append(control);
  }
  controls.prepend(el("span","muted",t("rotation")));
 }catch{
  instance?.dispose();
  if(generation===previewGeneration&&canvas.isConnected)canvas.replaceWith(fallback);
 }
}
const seasonalDialog=$("seasonalDialog"),seasonalBody=$("seasonalDialogBody"),seasonalStatus=$("seasonalDialogStatus");
function seasonalActions(...controls){const actions=el("div","modal-actions");actions.append(...controls);seasonalBody.append(actions);return actions}
function closeSeasonal(){if(!seasonalBusy)seasonalDialog.close()}
$("seasonalClose").onclick=closeSeasonal;
seasonalDialog.addEventListener("cancel",e=>{if(seasonalBusy)e.preventDefault()});
function seasonalButton(key,fn){return button(t(key),"primary",fn)}
function seasonalCancel(key="cancel"){return button(t(key),"outline",closeSeasonal)}
function setSeasonalBusy(value){
 seasonalBusy=value;$("seasonalClose").disabled=value;
 seasonalBody.querySelectorAll("button,select").forEach(node=>node.disabled=value);
}
function accountCurrent(selection){return accountStillMatches(selection,{token:getToken(),accountId:account?.id,walletToken});}
function rememberReceipt(selection,owned){
 if(!accountCurrent(selection)||!owned?.id)return;
 try{localStorage.setItem("tv-seasonal-receipt:"+selection.accountId,JSON.stringify({sku:owned.id,at:Date.now()}))}catch{}
}
function findOwnedCar(owned){
 if(!sameAccount()||!owned.garageId)return;
 let saved=false;try{localStorage.setItem("tv-seasonal-delivery:"+account.id,JSON.stringify({sku:owned.id,at:Date.now()}));saved=true}catch{}
 const lobby=entryUrl("/lobby.html?regionId=vice-key-1",lang);
 if(openedFromGame){
  seasonalStatus.replaceChildren(el("span","",t(saved?"holidayReturnGame":"holidayIntentError")+" "),link(t("holidayOpenGame"),"seasonal-game-link",lobby));
  try{window.opener?.focus()}catch{}
 }else location.assign(lobby);
}
function garageLabel(id){return seasonalState?.garages?.find(garage=>garage.id===id)?.label??t("holidayGarageFallback")}
function topupPack(shortfall){return (wallet?.packs??catalog?.packs??[]).filter(pack=>pack.heat>=shortfall).sort((a,b)=>a.cents-b.cents||a.heat-b.heat)[0]}
function renderSeasonalDialog(id,{success=false,claimed=false,message="",receipt=null}={}){
 const item=carItem(id);if(!item)return;
 const offer=seasonalOffer(id),owned=seasonalOwned(id)??receipt;
 const selectedGarage=selectedSeasonal?.id===id&&accountCurrent(selectedSeasonal)?seasonalBody.querySelector(".garage-choice")?.value:null;
 selectedSeasonal={id,token:walletToken,accountId:account?.id,quoteVersion:seasonalLiveOffer(id)?.quoteVersion};
 $("seasonalDialogTitle").textContent=item.name;
 seasonalBody.replaceChildren(art(holidayImage(id),item.name,"eager"));seasonalBody.firstChild.className="purchase-art";
 seasonalStatus.textContent=message;
 if(owned){
  seasonalBody.append(el("strong","cost-hero",claimed?t("holidayClaimed"):success?t("holidayPurchased"):t("holidayOwned")));
  if(Number.isFinite(owned.heatPaid))seasonalBody.append(el("p","purchase-account",t("holidayPaid",{n:fmt.format(owned.heatPaid)})));
  if(owned.garageId){
   const garage=garageLabel(owned.garageId);
   seasonalBody.append(el("p","delivery-location",t("holidayDelivered",{garage})),el("p","purchase-copy",t("holidayRetrieve",{garage})));
   if(sameAccount())seasonalActions(seasonalCancel("holidayDone"),seasonalButton("holidayFind",()=>findOwnedCar(owned)));else seasonalActions(seasonalCancel("holidayDone"));
  }else{
   seasonalBody.append(el("p","purchase-copy",t("holidayClaimLater")));
   const garages=purchaseReady()?availableGarages():[];
   if(garages.length){
    const choice=el("select","garage-choice");choice.setAttribute("aria-label",t("holidayClaim"));
    const lostSelection=selectedGarage&&!garages.some(g=>g.id===selectedGarage);
    if(lostSelection){const option=el("option","",t("holidayClaim"));option.value="";option.disabled=true;option.selected=true;choice.append(option);}
    for(const garage of garages){const option=el("option","",garage.label+" · "+t("holidayFree",{n:fmt.format(garage.free)}));option.value=garage.id;option.selected=garage.id===selectedGarage;choice.append(option)}
    if(lostSelection)choice.value="";
    const assign=seasonalButton("holidayAssign",()=>claimSeasonal(choice.value));assign.disabled=!choice.value;
    choice.onchange=()=>{assign.disabled=!choice.value;};
    seasonalBody.append(choice,el("p","purchase-copy",t("holidayClaimInstructions")));seasonalActions(seasonalCancel("holidayDone"),assign);
   }else{
    seasonalBody.append(el("p","purchase-copy",t(purchaseReady()?"holidayNoSpace":accountStatus==="checking"?"holidayVerify":"holidayWalletError")),el("p","purchase-copy",t("holidayClaimInstructions")));
    seasonalActions(seasonalCancel("holidayDone"),seasonalButton("holidayRefresh",async()=>{await refreshWallet();if(seasonalDialog.open)renderSeasonalDialog(id)}));
   }
  }
  return;
 }
 seasonalBody.append(el("strong","cost-hero","◈ "+fmt.format(offer.heatPrice)+" HEAT"));
 if(!seasonalLiveOffer(id)?.available){seasonalBody.append(el("p","purchase-copy",t(offer.unavailable==="SEASON_ENDED"?"holidayEnded":"holidayPaused")));seasonalActions(seasonalCancel("holidayDone"));return}
 if(!purchaseReady()){
  if(!getToken()||accountStatus==="expired"||accountStatus==="guest"){
   seasonalBody.append(el("p","purchase-copy",t(accountStatus==="expired"?"holidaySessionExpired":"holidayAccountRequired")));if(accountStatus==="expired")seasonalStatus.textContent="";seasonalActions(seasonalCancel(),link(t("holidaySignIn"),"primary",seasonalLoginUrl(id)));
  }else if(accountStatus==="checking")seasonalBody.append(el("p","purchase-copy",t("holidayVerify")));
  else {seasonalBody.append(el("p","purchase-copy",t("holidayWalletError")));seasonalActions(seasonalCancel(),seasonalButton("holidayRefresh",async()=>{await refreshWallet();if(seasonalDialog.open)renderSeasonalDialog(id)}));}
  return;
 }
 seasonalBody.append(el("p","purchase-account",t("account",{name:account.username})+" · "+t("holidayWallet",{n:fmt.format(heatBalance())})),el("p","purchase-copy",t(isHolidayCar(id)?"holidayLimitedTerms":"permanentCarTerms")));
 const missing=Math.max(0,offer.heatPrice-heatBalance());
 if(missing){
  seasonalBody.append(el("p","purchase-copy",t("holidayShortfall",{n:fmt.format(missing)})));
  const pack=topupPack(missing);
  if(pack&&wallet.checkoutEnabled){
   const get=button(t("holidayTopup",{n:fmt.format(pack.heat),price:usd(pack.cents)}),"primary",()=>{if(!purchaseReady())return;seasonalDialog.close();openCheckout(pack,id)});
   seasonalActions(seasonalCancel(),get);
  }else{
   seasonalBody.append(el("p","purchase-copy",t("holidayTopupUnavailable")));seasonalActions(seasonalCancel(),seasonalButton("holidayRefresh",async()=>{await refreshWallet();if(seasonalDialog.open)renderSeasonalDialog(id)}));
  }
 }else{
  seasonalBody.append(el("p","purchase-copy",t(availableGarages().length?"holidayDeliveryNext":"holidayFullReserve")),el("p","purchase-copy",t("holidayRemaining",{n:fmt.format(heatBalance()-offer.heatPrice)})));
  seasonalActions(seasonalCancel(),button(t("holidayGetProduct",{name:item.name}),"primary",buySeasonal));
 }
}
function openSeasonal(id,verified=false){
 if(seasonalBusy||!seasonalOfferFallback.has(id))return;
 if(!seasonalOwned(id)&&seasonalLiveOffer(id)?.available&&(!getToken()||accountStatus==="expired")){location.assign(seasonalLoginUrl(id));return}
 if(getToken()&&!verified){
  // Do not offer a debit while checking a potentially expired session or a
  // balance/ownership change from another tab. Show the same item immediately.
  accountStatus="checking";renderSeasonalDialog(id);
  if(!seasonalDialog.open)seasonalDialog.showModal();
  refreshWallet().then(()=>{if(seasonalDialog.open&&!seasonalBusy&&selectedSeasonal?.id===id)renderSeasonalDialog(id)});
 }else{renderSeasonalDialog(id);if(!seasonalDialog.open)seasonalDialog.showModal()}
}
const purchaseKeys=new Map();
function purchaseKey(selection){
 const key="tv-seasonal-buy:"+selection.accountId+":"+selection.id+":"+selection.quoteVersion;
 let value;try{value=sessionStorage.getItem(key)}catch{}
 value??=purchaseKeys.get(key)??crypto.randomUUID();purchaseKeys.set(key,value);
 try{sessionStorage.setItem(key,value)}catch{}
 return value;
}
function mergeSeasonalResult(result){
 // A committed receipt is authoritative; invalidate earlier in-flight wallet
 // reads, then refresh balances/garage counts without optimistic debits.
 ++walletRequest;walletPending=null;
 if(Number.isFinite(result.balance)){if(wallet)wallet={...wallet,balance:result.balance};if(seasonalState)seasonalState={...seasonalState,balance:result.balance}}
 if(result.owned&&seasonalState){seasonalState={...seasonalState,owned:[...(seasonalState.owned??[]).filter(owned=>owned.id!==result.owned.id),result.owned]}}
 showHolidayRow();if(catalog){showPacks();showCustomGrid();showCarGrid()}
}
async function buySeasonal(){
 if(seasonalBusy||!purchaseReady()||!accountCurrent(selectedSeasonal)||!selectedSeasonal.quoteVersion)return;
 const selection={...selectedSeasonal},offer=seasonalLiveOffer(selection.id);
 if(!offer?.available||offer.quoteVersion!==selection.quoteVersion){renderSeasonalDialog(selection.id,{message:t("holidayPriceChanged")});return;}
 setSeasonalBusy(true);seasonalStatus.textContent=t("holidayBuying");
 let receipt=null,message="",expired=false;
 try{
  const result=await api("/api/shop/seasonal/buy",{method:"POST",body:JSON.stringify({sku:selection.id,quoteVersion:selection.quoteVersion,idempotencyKey:purchaseKey(selection)})});
  if(!accountCurrent(selection))return;
  if(!result.ok||result.owned?.id!==selection.id)throw Error("Missing purchase receipt");
  receipt=result.owned;rememberReceipt(selection,receipt);mergeSeasonalResult(result);$("seasonalNotice").textContent=t("holidayPurchased")+" · "+$("seasonalDialogTitle").textContent;
 }catch(error){
  if(error.code==="PRICE_CHANGED"){message=t("holidayPriceChanged");await reloadSeasonalCatalog();}
  else if(error.code==="SEASON_ENDED"||error.code==="SALES_PAUSED"){message=t(error.code==="SEASON_ENDED"?"holidayEnded":"holidayPaused");await reloadSeasonalCatalog();}
  else if(error.status===401){expired=true;message=t("holidaySessionExpired");expireSession(selection.token);}
  else if(error.code!=="INSUFFICIENT_HEAT")message=t("holidayAmbiguous");
 }finally{
  try{if(!expired)await refreshWallet();}catch{}
  setSeasonalBusy(false);
  const recovered=accountCurrent(selection)&&seasonalOwned(selection.id);
  // A transport failure after commit must show the recovered receipt; it is
  // safe to retry the same idempotency key if still unresolved.
  if(recovered&&!receipt)rememberReceipt(selection,recovered);
  if(seasonalDialog.open&&selectedSeasonal?.id===selection.id&&accountCurrent(selection))renderSeasonalDialog(selection.id,{success:Boolean(receipt||recovered),message:receipt||recovered?"":message,receipt});
  else if(seasonalDialog.open&&selectedSeasonal?.id===selection.id)closeSeasonal();
 }
}
async function claimSeasonal(garageId){
 if(seasonalBusy||!purchaseReady()||!accountCurrent(selectedSeasonal)||!garageId)return;
 const selection={...selectedSeasonal};
 if(!availableGarages().some(g=>g.id===garageId)){renderSeasonalDialog(selection.id,{message:t("holidayGarageUnavailable")});return;}
 setSeasonalBusy(true);seasonalStatus.textContent=t("holidayAssign");
 let message="",receipt=null,expired=false;
 try{
  const result=await api("/api/shop/seasonal/claim",{method:"POST",body:JSON.stringify({sku:selection.id,garageId})});
  if(!accountCurrent(selection))return;
  if(!result.ok||result.owned?.id!==selection.id)throw Error("Missing delivery receipt");receipt=result.owned;rememberReceipt(selection,receipt);mergeSeasonalResult(result);
 }catch(error){if(error.status===401){expired=true;expireSession(selection.token);message=t("holidaySessionExpired")}else message=t(["GARAGE_FULL","GARAGE_NOT_OWNED","GARAGE_NOT_FOUND"].includes(error.code)?"holidayGarageUnavailable":"holidayAmbiguous")}
 finally{
  try{if(!expired)await refreshWallet();}catch{}
  setSeasonalBusy(false);
  const recovered=accountCurrent(selection)&&seasonalOwned(selection.id);
  const assigned=receipt?.garageId===garageId||recovered?.garageId===garageId;
  if(seasonalDialog.open&&selectedSeasonal?.id===selection.id&&accountCurrent(selection))renderSeasonalDialog(selection.id,{message:assigned?"":message||(!assigned&&receipt?t("holidayGarageUnavailable"):""),claimed:assigned,receipt});
  else if(seasonalDialog.open&&selectedSeasonal?.id===selection.id)closeSeasonal();
 }
}
let catalogRefresh=null;
async function fetchPublicCatalog(){
 const res=await fetch(API_URL+"/api/shop/showroom",{cache:"no-store",signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error("Showroom unavailable");
 const next=await res.json();
 if(!next||!["cars","seasonalCars","homes","cosmetics","packs"].every(key=>Array.isArray(next[key])))throw Error("Invalid catalog");
 return next;
}
function renderCatalogViews(){
 showCarGrid();showHomeGrid();showCustomGrid();showPacks();showHolidayRow();
 $("dailyCopy").textContent=t("daily",{n:catalog.dailyHeat});
}
async function reloadSeasonalCatalog(){
 if(!catalog)return;
 if(catalogRefresh)return catalogRefresh;
 const initial=catalog;
 const run=(async()=>{
  try{
   const next=await fetchPublicCatalog();if(catalog!==initial)return;
   catalog=next;catalogFresh=true;$("catalogStatus").textContent="";
  }catch{
   if(catalog!==initial)return;
   catalogFresh=false;
   $("catalogStatus").replaceChildren(el("span","",t("catalogStale")+" "),button(t("retry"),"outline",()=>refreshOnReturn()));
  }
  renderCatalogViews();
 })();
 catalogRefresh=run;try{await run;}finally{if(catalogRefresh===run)catalogRefresh=null;}
}

showHolidayRow();
const checkoutDialog=$("checkoutDialog");
let selectedPack=null,busy=false;
function showPacks(){
 const packs=walletVerified?wallet?.packs??catalog.packs:catalog.packs;
 $("walletAmount").textContent=walletVerified&&wallet?fmt.format(wallet.balance)+" HEAT":"—";
 $("walletAccount").textContent=account?t("account",{name:account.username}):"";
 $("walletTop").hidden=!walletVerified||!wallet;
 $("walletTop").textContent=walletVerified&&wallet?fmt.format(wallet.balance)+" HEAT":"";
 $("packGrid").hidden=!(wallet?.checkoutEnabled??catalog.checkoutEnabled);
 if(renderCache.changed("packs",[packs,Boolean(wallet),walletVerified,sameAccount(),busy,Boolean(wallet?.checkoutEnabled),Boolean(catalog.checkoutEnabled),Boolean(getToken())])){
 replaceGrid($("packGrid"),packs.map(({heat,cents})=>{
  const pack=el("article","pack"), coins=el("div","coins","◈ ◈");pack.dataset.packHeat=String(heat);
  pack.append(coins,el("strong","",fmt.format(heat)+" HEAT"),el("small","",usd(cents)));
  if(!wallet && catalog.checkoutEnabled) pack.append(link(t("login"),"primary",entryUrl("/landing.html?return=showroom&pack="+heat+(openedFromGame?"&from=game":""),lang)));
  else {
   const buy=button(t("buy"),"primary",()=>openCheckout({heat,cents}));
   buy.disabled=!wallet?.checkoutEnabled||!walletVerified||!sameAccount()||busy;pack.append(buy);
  }return pack;
 }));
 }
 $("walletStatus").textContent=accountStatus==="expired"?t("holidaySessionExpired"):getToken()&&!walletVerified?t("walletOff"):!(wallet?.checkoutEnabled??catalog.checkoutEnabled)?t("checkoutOff"):wallet?"":t("walletGuest");
}
function clearAccount(status){
 wallet=null;account=null;walletToken="";seasonalState=null;accountStatus=status;walletVerified=false;$("seasonalNotice").textContent="";
}
function expireSession(token){
 if(getToken()!==token)return;
 try{localStorage.removeItem("vk_token")}catch{}
 ++walletRequest;walletPending=null;clearAccount("expired");invalidateAccountDialogs();
 if(catalog){showPacks();showCustomGrid();showHolidayRow();showCarGrid();showHomeGrid()}
}
async function refreshWallet(){
 if(!catalog)return;
 const token=getToken();
 if(walletPending?.token===token)return walletPending.promise;
 const request=++walletRequest;
 if(!token){const hadAccount=Boolean(account||walletToken);clearAccount(accountStatus==="expired"?"expired":"guest");if(hadAccount)invalidateAccountDialogs();showPacks();showCustomGrid();showHolidayRow();showCarGrid();showHomeGrid();return;}
 if(token!==walletToken){const hadAccount=Boolean(account||walletToken);clearAccount("checking");if(hadAccount)invalidateAccountDialogs();showPacks();showHolidayRow();showCarGrid();showHomeGrid();showCustomGrid()}
 const run=async()=>{
  const [next,me,seasonal]=await Promise.allSettled([api("/api/shop/wallet"),api("/me"),api("/api/shop/seasonal/owned")]);
  if(request!==walletRequest||token!==getToken())return;
  const unauthorized=[next,me,seasonal].some(result=>result.status==="rejected"&&result.reason?.status===401);
  if(unauthorized){expireSession(token);return;}
  if(me.status==="fulfilled"&&me.value.user){
   account=me.value.user;walletToken=token;
   // Failed reads must never leave a previously confirmed Buy button enabled.
   walletVerified=next.status==="fulfilled"&&Number.isSafeInteger(next.value.balance)&&next.value.balance>=0&&Array.isArray(next.value.packs)&&Array.isArray(next.value.owned);
   if(walletVerified)wallet=next.value;
   if(seasonal.status==="fulfilled")seasonalState=seasonal.value;
   accountStatus=walletVerified&&seasonal.status==="fulfilled"&&Array.isArray(seasonal.value.owned)&&Array.isArray(seasonal.value.garages)?"ready":"wallet-error";
  }else if(token===walletToken&&account){accountStatus="wallet-error";walletVerified=false;}
  else clearAccount("wallet-error");
  showPacks();showCustomGrid();showHolidayRow();showCarGrid();
 };
 const pending={token,promise:run()};walletPending=pending;
 try{await pending.promise}finally{if(walletPending===pending)walletPending=null;}
}
function openCheckout(pack,selection=null){
 const seasonalId=typeof selection==="string"?selection:null,directItem=selection&&typeof selection==="object"?selection:null;
 if(!wallet?.checkoutEnabled||!walletVerified||!sameAccount()||busy||(seasonalId&&!purchaseReady()))return false;
 const current=currentHeatPack(pack,wallet.packs);
 if(!current){$("walletStatus").textContent=t("checkoutPriceChanged");void refreshWallet();if(seasonalId)openSeasonal(seasonalId);else if(directItem)resumeDirect(directItem.kind,directItem.id);return false;}
 selectedPack={...current,token:walletToken,accountId:account.id,seasonalId,directItem};
 $("checkoutSummary").textContent=fmt.format(current.heat)+" HEAT · "+usd(current.cents);
 $("checkoutAccount").textContent=t("account",{name:account.username});
 $("checkoutReturnNote").hidden=!seasonalId&&!directItem;
 if(seasonalId||directItem)$("checkoutReturnNote").textContent=t("holidayCheckoutReturn",{name:directItem?.name??seasonalOffer(seasonalId).name});
 $("checkoutStatus").textContent="";
 if(!checkoutDialog.open)checkoutDialog.showModal();
 $("confirmCheckout").disabled=false;
 return true;
}
function closeCheckout(){if(!busy)checkoutDialog.close();}
$("checkoutClose").onclick=closeCheckout;$("cancelCheckout").onclick=closeCheckout;
checkoutDialog.addEventListener("cancel",e=>{if(busy)e.preventDefault()});
checkoutDialog.addEventListener("close",()=>{const pack=selectedPack;selectedPack=null;if(pack?.token!==getToken()||pack?.accountId!==account?.id)return;if(pack.seasonalId&&!seasonalDialog.open)openSeasonal(pack.seasonalId);else if(pack.directItem)resumeDirect(pack.directItem.kind,pack.directItem.id)});
const checkoutKeys=new Map();
$("confirmCheckout").onclick=async()=>{
 if(busy||!selectedPack||!wallet?.checkoutEnabled||!walletVerified||!sameAccount()||(selectedPack.seasonalId&&!purchaseReady()))return;
 const selection={...selectedPack};
 if(!accountCurrent(selection)){checkoutDialog.close();void refreshWallet();return;}
 if(!currentHeatPack(selection,wallet.packs)){$("checkoutStatus").textContent=t("checkoutPriceChanged");$("confirmCheckout").disabled=true;return;}
 const {heat,accountId,seasonalId,directItem,token}=selection;
 busy=true;$("confirmCheckout").disabled=$("cancelCheckout").disabled=$("checkoutClose").disabled=true;
 $("checkoutStatus").textContent=t("opening");
 let key,navigating=false;
 try{
  key=checkoutRetryKey(accountId,heat,checkoutKeys);
  const result=await api("/api/shop/checkout",{method:"POST",body:JSON.stringify({heat,idempotencyKey:key})});
  // Account can switch while the POST/Stripe call is running. Never send
  // the current browser into an old account's checkout or expose its receipt.
  if(!accountCurrent(selection)||selectedPack?.token!==token||selectedPack?.accountId!==accountId)return;
  const url=checkoutDestination(result);
  rememberCheckoutOrder(result.orderId,{accountId,heat,key});
  try{
   sessionStorage.removeItem("tv-seasonal-checkout-order:"+result.orderId);
   sessionStorage.removeItem("tv-direct-checkout-order:"+result.orderId);
   if(seasonalId)sessionStorage.setItem("tv-seasonal-checkout-order:"+result.orderId,seasonalId);
   if(directItem)sessionStorage.setItem("tv-direct-checkout-order:"+result.orderId,JSON.stringify(directItem));
  }catch{}
  // Keep the key until the exact payment order is terminal. A canceled or
  // ambiguous checkout can resume the same session rather than create another.
  if(!accountCurrent(selection))return;
  location.assign(url.href);navigating=true;
 }catch(error){
  if(error.status===401){expireSession(token);return;}
  if(error.code==="ORDER_CLOSED"&&key)clearCheckoutRetry(accountId,heat,key,checkoutKeys);
  if(accountCurrent(selection)&&checkoutDialog.open)$("checkoutStatus").textContent=t("checkoutFailed");
 }finally{
  busy=false;
  $("confirmCheckout").disabled=$("cancelCheckout").disabled=$("checkoutClose").disabled=false;
  if(!navigating){
   if(!accountCurrent(selection)&&checkoutDialog.open){selectedPack=null;checkoutDialog.close();}
   if(catalog)showPacks();
  }
 }
};
function invalidateAccountDialogs(){
 // An in-flight mutation remains fenced by its captured account and key.
 // Clear old private content immediately; do not cancel a committed debit.
 selectedSeasonal=null;if(seasonalDialog.open)seasonalDialog.close();seasonalBody.replaceChildren();seasonalStatus.textContent="";
 selectedPack=null;if(checkoutDialog.open)checkoutDialog.close();
 $("checkoutSummary").textContent=$("checkoutAccount").textContent=$("checkoutStatus").textContent="";
 if(previewDialog.open)previewDialog.close();
 directShop?.invalidateAccount();
}
function directLoginUrl({kind,id}){
 return entryUrl("/landing.html?return=showroom&kind="+encodeURIComponent(kind)+"&item="+encodeURIComponent(id)+(openedFromGame?"&from=game":""),lang);
}
function resumeDirect(kind,id){
 const item=(kind==="home"?catalog?.homes?.filter(p=>p.available||directShop.isOwned("home",p.id)):kind==="cosmetic"?catalog?.cosmetics:[])?.find(p=>p.id===id);
 if(item)directShop.open(kind,item);
}
directShop=createDirectItemShop({api,lang,fmt,cash,usd,getContext:()=>({token:getToken(),walletToken,account,wallet,walletVerified,accountStatus,catalog,catalogFresh}),onRefresh:refreshWallet,onTopup:(pack,selection)=>{directShop.close();openCheckout(pack,selection)},loginUrl:directLoginUrl,playUrl:entryUrl("/lobby.html?regionId=vice-key-1",lang),el,button,link,onChange:()=>{if(catalog){showHomeGrid();showCustomGrid()}}});
async function load(){
 if(catalogLoading)return;catalogLoading=true;
 $("catalogStatus").textContent=t("loading");
 try{
  // Intentionally no authorization: the same catalog is visible to everyone.
  catalog=await fetchPublicCatalog();catalogFresh=true;
  renderCatalogViews();showPaintGrid();
  $("catalogStatus").textContent="";
  await refreshWallet();await directShop.refresh();showHomeGrid();showCustomGrid();
  const returnUrl=new URL(location.href),selectedId=returnUrl.searchParams.get("item");
  const kind=returnUrl.searchParams.get("kind");
  if(selectedId&&["home","cosmetic"].includes(kind)){returnUrl.searchParams.delete("item");returnUrl.searchParams.delete("kind");history.replaceState(null,"",returnUrl.href);resumeDirect(kind,selectedId);}
  else if(selectedId&&seasonalOfferFallback.has(selectedId)){
   returnUrl.searchParams.delete("item");history.replaceState(null,"",returnUrl.href);
   (isHolidayCar(selectedId)?$("holidayRow").querySelector(`[data-holiday-id="${selectedId}"]`):$("carGrid").querySelector(`[data-car-id="${selectedId}"]`))?.scrollIntoView({block:"nearest",inline:"center"});
   if(getToken())openSeasonal(selectedId,true);else{renderSeasonalDialog(selectedId);if(!seasonalDialog.open)seasonalDialog.showModal()}
  }else if(returnUrl.searchParams.has("pack")){
   const amount=Number(returnUrl.searchParams.get("pack")),pack=(wallet?.packs??catalog.packs).find(p=>p.heat===amount);returnUrl.searchParams.delete("pack");history.replaceState(null,"",returnUrl.href);if(pack&&getToken())openCheckout(pack);
  }
 }catch{
  $("catalogStatus").replaceChildren(el("span","",t("failed")+" "),button(t("retry"),"outline",load));
 }finally{catalogLoading=false;}
}
let returnRefresh=null;
async function refreshOnReturn(){
 if(!catalog||catalogLoading||document.hidden)return;
 const token=getToken();
 if(returnRefresh?.token===token)return returnRefresh.promise;
 const id=selectedSeasonal?.id,generation=previewGeneration;
 const run=(async()=>{
  await Promise.allSettled([refreshWallet(),reloadSeasonalCatalog()]);
  if(token!==getToken())return;
  await directShop.refresh();
  if(token!==getToken())return;
  showHomeGrid();showCustomGrid();
  if(seasonalDialog.open&&!seasonalBusy&&selectedSeasonal?.id===id&&id)renderSeasonalDialog(id);
  if(previewDialog.open&&generation===previewGeneration){
   const purchase=previewBody.querySelector(".holiday-modal-purchase"),sku=purchase?.querySelector("[data-holiday-buy]")?.dataset.holidayBuy;
   const item=carItem(sku);
   if(purchase&&item){
    const next=JSON.stringify([offerViewKey(sku),accountViewKey()]);
    if(purchase.dataset.offerKey!==next){purchase.dataset.offerKey=next;purchase.replaceChildren(holidayPrice(item),holidayBuyControl(item,true,isHolidayCar(sku)?"holiday-buy":"primary store-get"));}
   }
  }
 })();
 const pending={token,promise:run};returnRefresh=pending;
 try{await run;}catch{if(token===getToken())$("walletStatus").textContent=t("walletOff");}finally{if(returnRefresh===pending)returnRefresh=null;}
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshOnReturn()});
window.addEventListener("pageshow",event=>{if(event.persisted)refreshOnReturn()});
window.addEventListener("storage",event=>{if(event.key==="vk_token"){
 ++walletRequest;walletPending=null;clearAccount(getToken()?"checking":"guest");
 invalidateAccountDialogs();
 if(catalog){showPacks();showCustomGrid();showHolidayRow();showCarGrid();showHomeGrid()}refreshWallet().then(async()=>{await directShop.refresh();if(catalog){showHomeGrid();showCustomGrid()}});
}});

// Discord join reward banner (HEAT section). Server verifies membership via
// OAuth guilds.join and credits once per account; this only renders state.
async function initDiscordReward(){
 const box=$("discordReward");if(!box)return;
 const result=new URLSearchParams(location.search).get("discord");
 let status;
 try{status=await api("/api/discord/status");}catch{return;}
 if(!status.configured)return;
 const n=fmt.format(status.amount);
 $("discordTitle").textContent=t("discordTitle",{n});
 $("discordLead").textContent=t("discordLead");
 const note=$("discordStatus"),action=$("discordAction");
 if(result==="rewarded")note.textContent=t("discordRewarded",{n});
 else if(result==="already")note.textContent=t("discordAlready");
 else if(result==="conflict")note.textContent=t("discordConflict");
 else if(result==="error")note.textContent=t("discordError");
 if(result){const clean=new URL(location.href);clean.searchParams.delete("discord");history.replaceState(null,"",clean.href);}
 if(status.linked||result==="rewarded"||result==="already"){
  action.replaceChildren(link("Discord ↗","outline",status.inviteUrl));
  if(!note.textContent)note.textContent=t("discordDone");
 }else if(!getToken()){
  action.replaceChildren(link(t("login"),"primary",loginUrl));
 }else{
  const join=button(t("discordJoin",{n}),"primary",async()=>{
   join.disabled=true;
   try{const started=await api("/api/discord/start",{method:"POST",body:"{}"});location.href=started.url;}
   catch{join.disabled=false;note.textContent=t("discordError");}
  });
  action.replaceChildren(join);
 }
 box.hidden=false;
}
initDiscordReward();
load();
