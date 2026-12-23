import { API_URL, getToken } from "./auth.js";
import { ENTRY_LOCALES, entryLanguage, entryUrl, translateEntryPage } from "../shared/entry-i18n.js";
import { HOLIDAY_2026_SHOWROOM } from "../shared/holiday-2026-catalog.js";
import { SEASONAL_CAR_OFFERS } from "../shared/seasonal-car-offers.js";
import { SHOWROOM_COPY } from "../shared/showroom-copy.js";

const lang=entryLanguage(), locale=ENTRY_LOCALES[lang], col={en:0,pt:1,es:2,it:3}[lang]??0;
const t=(key,values={})=>SHOWROOM_COPY[key][col].replace(/\{(\w+)\}/g,(_,name)=>values[name]??"");
translateEntryPage(t,lang);
const $=id=>document.getElementById(id);
$("homeLink").href=entryUrl("/landing.html",lang);
$("playLink").href=entryUrl("/landing.html",lang);
$("historyLink").href=entryUrl("/payments.html",lang);
for (const id of ["previewClose","checkoutClose","seasonalClose"]) $(id).setAttribute("aria-label",t("close"));
const fmt=new Intl.NumberFormat(locale);
const cash=n=>"$"+fmt.format(n);
const usd=n=>new Intl.NumberFormat(locale,{style:"currency",currency:"USD",currencyDisplay:"code"}).format(n/100);
const el=(tag,cls="",text="")=>Object.assign(document.createElement(tag),{className:cls,textContent:text});
function button(text,cls,fn){const b=el("button",cls,text);b.type="button";b.onclick=fn;return b}
function link(text,cls,href){const a=el("a",cls,text);a.href=href;return a}
function art(src,alt,loading="lazy"){
 const i=el("img");i.src=src;i.alt=alt;i.loading=loading;i.decoding="async";return i;
}
const imageDir="/assets/showroom/";
const homeImage=id=>"/assets/real-estate/"+encodeURIComponent(id)+".webp";
const carImage=id=>imageDir+encodeURIComponent(id)+".webp";
const interiorImage=id=>imageDir+encodeURIComponent(id)+"-interior.webp";
const loginUrl=entryUrl("/landing.html?return=showroom",lang);
const cosmeticsArt={"vinyl:itasha-ember":"itasha-ember-vinyl.webp","vinyl:tora-tiger":"tora-tiger-vinyl.webp","vinyl:plasma-surge":"plasma-surge-vinyl.webp","vinyl:sakura-wink":"sakura-wink-vinyl.webp","vinyl:teal-diva":"teal-diva-vinyl.webp","vinyl:ghost-maid":"ghost-maid-vinyl.webp","vinyl:straw-captain":"straw-captain-hood.webp"};
let catalog, wallet=null, account=null, walletToken="", walletRequest=0, allStyles=false, catalogLoading=false;
let seasonalState=null, seasonalBusy=false, selectedSeasonal=null;
const seasonalOfferFallback=new Map(SEASONAL_CAR_OFFERS.map(offer=>[offer.id,offer]));
const seasonalLoginUrl=id=>entryUrl("/landing.html?return=showroom&item="+encodeURIComponent(id),lang);
async function api(path,options={}){
 const token=getToken();
 const res=await fetch(API_URL+path,{...options,cache:"no-store",headers:{...(token?{Authorization:"Bearer "+token}:{}),...(options.body?{"Content-Type":"application/json"}:{})}});
 if(!res.ok){const error=Error("HTTP "+res.status);error.status=res.status;try{error.code=(await res.json()).error}catch{}throw error;}
 return res.json();
}
function card(media,name,status,statusClass){
 const root=el("article","card"), pic=el("div","card-media"), body=el("div","card-copy");
 if(status)pic.append(el("span","tag "+statusClass,status));
 pic.append(media);body.append(el("h3","",name));root.append(pic,body);return {root,pic,body};
}
function propertyPrice(p) {
 const price=el("div","price",cash(p.cashPrice));
 if(p.heatPrice)price.append(el("span","heat-price"," + "+fmt.format(p.heatPrice)+" HEAT"));
 return price;
}
const storageLabel=p=>t(p.storageKind==="outdoor"?"outdoors":p.capacity===1?"bay":"bays",{n:p.capacity});
function showCarGrid(){
 $("carGrid").replaceChildren(...catalog.cars.map(c=>{
  const img=art(carImage(c.id),c.name), {root,pic,body}=card(img,c.name,c.cashPrice!==null?t("available"):t("showcase"),c.cashPrice!==null?"available":"showcase");
  pic.classList.add("car");
  img.onerror=()=>{img.remove();pic.append(el("span","muted",c.name));};
  if(c.cashPrice!==null)body.append(el("div","price",cash(c.cashPrice)),el("span","meta",t("cash")+" · "+c.dealer));
  else body.append(el("span","meta",t("showcase")));
  body.append(el("div","meta",fmt.format(c.speed)+" km/h  ·  "+fmt.format(c.acceleration)+" m/s²"),button(t("preview"),"outline",()=>openCar(c)));
  return root;
 }));
}
function showHomeGrid(){
 $("homeGrid").replaceChildren(...catalog.homes.map(p=>{
  const {root,body}=card(art(homeImage(p.modelId),p.name),p.name,t(p.available?"available":"unavailable"),p.available?"available":"planned");
  body.append(propertyPrice(p),el("span","meta",t("cash")+" · "+storageLabel(p)),button(t("interior"),"outline",()=>openHome(p)));
  return root;
 }));
 $("estateGrid").replaceChildren(...catalog.estates.map(p=>{
  const {root,body}=card(art(homeImage(p.id),p.name),p.name,t("showcase"),"showcase");
  body.append(el("p","meta",p.description),button(t("view"),"outline",()=>openHome(p,true)));return root;
 }));
}
function showCustomGrid(){
 const featured=["decal:vice-flamingo","vinyl:itasha-ember","vinyl:tora-tiger","neon:prism-pulse","vinyl:plasma-surge","vinyl:sakura-wink","vinyl:teal-diva","vinyl:ghost-maid"];
 const items=allStyles?catalog.cosmetics:featured.map(id=>catalog.cosmetics.find(c=>c.id===id)).filter(Boolean);
 const owned=new Set(wallet?.owned??[]);
 const nodes=items.map(c=>{
  const swatch=cosmeticsArt[c.id]?art("/customs/"+cosmeticsArt[c.id],c.name):el("div","swatch",c.kind==="decal"?"✦":"◈");
  if(!cosmeticsArt[c.id])swatch.style.background=c.swatch||("radial-gradient(ellipse,"+(c.color||"#ff719e")+", #2b1b3a)");
  const {root,body}=card(swatch,c.name,owned.has(c.id)?t("owned"):c.kind,owned.has(c.id)?"available":"showcase");
  body.append(el("div","price",fmt.format(wallet?.prices?.[c.id]??c.heatPrice)+" HEAT"),el("span","meta",c.description));
  return root;
 });
 $("customGrid").replaceChildren(...nodes);
 let control=$("allStyles");
 if(!control){control=button(t("allCustoms"),"outline",()=>{allStyles=true;showCustomGrid()});control.id="allStyles";control.style.marginTop="12px";$("customGrid").after(control);}
 control.hidden=allStyles||catalog.cosmetics.length<=items.length;
}
let preview=null,previewGeneration=0;
const previewDialog=$("previewDialog"), previewBody=$("previewBody");
function disposePreview(){previewGeneration++;preview?.dispose();preview=null;previewBody.replaceChildren()}
previewDialog.addEventListener("close",disposePreview);$("previewClose").onclick=()=>previewDialog.close();
function openHome(p,estate=false){
 disposePreview();$("previewTitle").textContent=p.name;
 const id=p.modelId||p.id;
 previewBody.append(art(homeImage(id),p.name,"eager"));
 if(!estate){
  previewBody.append(propertyPrice(p),el("p","muted",storageLabel(p)+" · "+t("phoneNote")),el("h3","subhead",t("garageInside")));
  const inside=art(interiorImage(id),p.name+" – "+t("garageInside"),"eager");inside.onerror=()=>{inside.previousElementSibling?.remove();inside.remove()};
  previewBody.append(inside);
 }else previewBody.append(el("p","muted",t("estateLead")));
 previewDialog.showModal();
}
async function openCar(c){
 disposePreview();const generation=previewGeneration;$("previewTitle").textContent=c.name;
 const canvas=el("canvas"), controls=el("div","modal-actions");
 canvas.setAttribute("aria-label",c.name+" – "+t("rotation"));
 const fallback=art(carImage(c.id),c.name,"eager");
 previewBody.append(fallback,el("p","muted",t("rotation")),controls);
 if(c.cashPrice!==null)previewBody.append(el("p","muted",cash(c.cashPrice)+" · "+c.dealer));
 else previewBody.append(el("p","muted",t("showcase")));
 previewDialog.showModal();
 try{
  const {dealerPreview}=await import("./dealer-preview.js");
  if(!previewDialog.open||generation!==previewGeneration)return;
  fallback.replaceWith(canvas);
  preview=dealerPreview(canvas);preview.show(c.id,c.color);
  const left=button("↶","outline",()=>preview?.rotate(-.4)),right=button("↷","outline",()=>preview?.rotate(.4));left.setAttribute("aria-label","Rotate left");right.setAttribute("aria-label","Rotate right");controls.append(left,right);
 }catch{
  if(generation!==previewGeneration)return;
  preview?.dispose();preview=null;
  if(canvas.isConnected)canvas.replaceWith(fallback);
 }
}
// Public artwork and local price definitions are available even during a fetch
// failure; an actual purchase is enabled only by the authoritative server offer.
const holidayImage=id=>imageDir+id+".webp";
const seasonalLiveOffer=id=>catalog?.seasonalCars?.find(item=>item.id===id);
const seasonalOffer=id=>seasonalLiveOffer(id)??seasonalOfferFallback.get(id);
const seasonalOwned=id=>seasonalState?.owned?.find(item=>item.id===id);
const availableGarages=()=>seasonalState?.garages?.filter(garage=>garage.free>0)??[];
const heatBalance=()=>wallet?.balance??seasonalState?.balance??0;
const holidayDateFmt=new Intl.DateTimeFormat(locale,{month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"UTC",hourCycle:"h23"});
let holidayRowBound=false;
function holidayPrice(item) {
 const offer=seasonalOffer(item.id),price=el("div","holiday-price");
 if(offer){price.textContent="◈ "+fmt.format(offer.heatPrice);price.append(el("span","","HEAT"));}
 else {price.classList.add("pending");price.textContent=t("showcase")}
 return price;
}
function holidayBuyControl(item,fromPreview=false){
 const owned=seasonalOwned(item.id),offer=seasonalLiveOffer(item.id);
 const action=()=>{if(fromPreview)previewDialog.close();openSeasonal(item.id)};
 const b=button(t(owned?(owned.garageId?"holidayOwned":"holidayClaim"):item.kind==="dress"?"holidayDressSoon":"holidayBuy"),"holiday-buy",action);
 b.dataset.holidayBuy=item.id;
 if(owned?.garageId){b.classList.add("is-owned");b.disabled=true}
 else if(item.kind==="dress"||(!owned&&!offer?.available)){b.disabled=true;if(item.kind!=="dress")b.textContent=t(offer?.unavailable==="SEASON_ENDED"?"holidayEnded":"holidayPaused")}
 else if(!owned&&!getToken()){
  b.onclick=()=>location.assign(seasonalLoginUrl(item.id));b.setAttribute("aria-label",t("login")+" · "+item.name);
 } else if(!owned) b.setAttribute("aria-label",t("holidayBuyFor",{n:fmt.format(offer.heatPrice)})+" · "+item.name);
 return b;
}
function showHolidayRow(){
 const row=$("holidayRow"),scrollLeft=row.scrollLeft;
 row.replaceChildren(...HOLIDAY_2026_SHOWROOM.map(item=>{
  const root=el("article","holiday-card");
  const kind=t(item.kind==="car"?"holidayCar":"holidayDress");
  const media=button("","holiday-art",()=>openHoliday(item));
  media.setAttribute("aria-label",item.name+" – "+t("preview"));
  media.append(art(holidayImage(item.id),item.name));
  root.append(el("span","holiday-kind",kind),media,el("h3","",item.name),holidayPrice(item),holidayBuyControl(item),button(t("preview"),"holiday-inspect",()=>openHoliday(item)));
  root.dataset.holidayId=item.id;
  return root;
 }));
 row.scrollLeft=scrollLeft;
 const prev=$("holidayPrev"),next=$("holidayNext");
 const update=()=>{prev.disabled=row.scrollLeft<=1;next.disabled=row.scrollLeft+row.clientWidth>=row.scrollWidth-1};
 if(!holidayRowBound){
  holidayRowBound=true;
  prev.setAttribute("aria-label",t("holidayPrevious"));next.setAttribute("aria-label",t("holidayNext"));
  const scroll=direction=>row.scrollBy({left:direction*(row.firstElementChild.offsetWidth+12)*Math.max(1,Math.floor(row.clientWidth/row.firstElementChild.offsetWidth)),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  prev.onclick=()=>scroll(-1);next.onclick=()=>scroll(1);
  row.addEventListener("scroll",update,{passive:true});window.addEventListener("resize",update);
 }
 update();
 const active=catalog?.seasonalCars?.find(offer=>offer.available);
 $("seasonalSaleState").textContent=active?t("holidayDate",{date:holidayDateFmt.format(new Date(active.endsAt))}):t(catalog?.seasonalCars?.some(offer=>offer.unavailable==="SEASON_ENDED")?"holidayEnded":"holidayPreview");
 $("seasonalBalance").hidden=!wallet&&!seasonalState;
 if(!$("seasonalBalance").hidden)$("seasonalBalance").textContent=t("holidayWallet",{n:fmt.format(heatBalance())});
}
async function openHoliday(item){
 disposePreview();const generation=previewGeneration;
 $("previewTitle").textContent=item.name;
 const fallback=art(holidayImage(item.id),item.name,"eager");fallback.className="holiday-fallback";
 const canvas=el("canvas","holiday-canvas"), controls=el("div","modal-actions holiday-modal-controls");
 canvas.setAttribute("aria-label",item.name+" – "+t("rotation"));
 previewBody.append(fallback,controls);
 if(item.kind==="car"){
  const purchase=el("div","holiday-modal-purchase");purchase.append(holidayPrice(item),holidayBuyControl(item,true));previewBody.append(purchase);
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
function accountCurrent(selection){return selection?.token===getToken()&&selection?.accountId===account?.id}
function garageLabel(id){return seasonalState?.garages?.find(garage=>garage.id===id)?.label??t("holidayGarageFallback")}
function topupPack(shortfall){return (wallet?.packs??catalog?.packs??[]).filter(pack=>pack.heat>=shortfall).sort((a,b)=>a.cents-b.cents||a.heat-b.heat)[0]}
function renderSeasonalDialog(id,{success=false,message=""}={}){
 const item=HOLIDAY_2026_SHOWROOM.find(asset=>asset.id===id&&asset.kind==="car");if(!item)return;
 const offer=seasonalOffer(id),owned=seasonalOwned(id);
 selectedSeasonal={id,token:walletToken,accountId:account?.id,quoteVersion:seasonalLiveOffer(id)?.quoteVersion};
 $("seasonalDialogTitle").textContent=item.name;
 seasonalBody.replaceChildren(art(holidayImage(id),item.name,"eager"));seasonalBody.firstChild.className="purchase-art";
 seasonalStatus.textContent=message;
 if(owned){
  seasonalBody.append(el("strong","cost-hero",success?t("holidayPurchased"):t("holidayOwned")));
  if(owned.garageId){
   seasonalBody.append(el("p","purchase-copy",t("holidayDelivered",{garage:garageLabel(owned.garageId)})));
   seasonalActions(seasonalButton("holidayDone",closeSeasonal));
  }else{
   seasonalBody.append(el("p","purchase-copy",t("holidayClaimLater")));
   const garages=availableGarages();
   if(garages.length){
    const choice=el("select","garage-choice");choice.setAttribute("aria-label",t("holidayClaim"));
    for(const garage of garages){const option=el("option","",garage.label+" · "+t("holidayFree",{n:fmt.format(garage.free)}));option.value=garage.id;choice.append(option)}
    seasonalBody.append(choice);seasonalActions(seasonalCancel("holidayDone"),seasonalButton("holidayAssign",()=>claimSeasonal(choice.value)));
   }else{
    seasonalBody.append(el("p","purchase-copy",t("holidayNoSpace")));
    seasonalActions(seasonalCancel("holidayDone"),seasonalButton("holidayRefresh",async()=>{await refreshWallet();if(seasonalDialog.open)renderSeasonalDialog(id)}));
   }
  }
  return;
 }
 seasonalBody.append(el("strong","cost-hero","◈ "+fmt.format(offer.heatPrice)+" HEAT"));
 if(!seasonalLiveOffer(id)?.available){seasonalBody.append(el("p","purchase-copy",t(offer.unavailable==="SEASON_ENDED"?"holidayEnded":"holidayPaused")));seasonalActions(seasonalCancel("holidayDone"));return}
 if(!account||!wallet||!seasonalState){
  if(!getToken()||!account){seasonalActions(link(t("login"),"primary",seasonalLoginUrl(id)));}
  else {seasonalBody.append(el("p","purchase-copy",t("walletOff")));seasonalActions(seasonalCancel(),seasonalButton("holidayRefresh",async()=>{await refreshWallet();if(seasonalDialog.open)renderSeasonalDialog(id)}));}
  return;
 }
 seasonalBody.append(el("p","purchase-account",t("account",{name:account.username})+" · "+t("holidayWallet",{n:fmt.format(heatBalance())})));
 const missing=Math.max(0,offer.heatPrice-heatBalance());
 if(missing){
  seasonalBody.append(el("p","purchase-copy",t("holidayShortfall",{n:fmt.format(missing)})));
  const pack=topupPack(missing);
  if(pack&&wallet.checkoutEnabled){
   const get=button(t("holidayTopup",{n:fmt.format(pack.heat),price:usd(pack.cents)}),"primary",()=>{seasonalDialog.close();openCheckout(pack,id)});
   seasonalActions(seasonalCancel(),get);
  }else{
   seasonalBody.append(el("p","purchase-copy",t("holidayTopupUnavailable")));seasonalActions(seasonalCancel(),seasonalButton("holidayRefresh",async()=>{await refreshWallet();if(seasonalDialog.open)renderSeasonalDialog(id)}));
  }
 }else{
  seasonalBody.append(el("p","purchase-copy",t("holidayPermanent")),el("p","purchase-copy",t("holidayRemaining",{n:fmt.format(heatBalance()-offer.heatPrice)})));
  if(!availableGarages().length)seasonalBody.append(el("p","purchase-copy",t("holidayFullReserve")));
  seasonalActions(seasonalCancel(),button(t("holidayBuyFor",{n:fmt.format(offer.heatPrice)}),"primary",buySeasonal));
 }
}
function openSeasonal(id){
 if(seasonalBusy||!seasonalOfferFallback.has(id))return;
 if(!seasonalOwned(id)&&seasonalLiveOffer(id)?.available&&!getToken()){location.assign(seasonalLoginUrl(id));return}
 renderSeasonalDialog(id);
 if(!seasonalDialog.open)seasonalDialog.showModal();
 // Garage capacity and owned items can change in a separate game/tab. Refresh
 // on each open rather than requiring a manual page reload before delivery.
 if(getToken())refreshWallet().then(()=>{
  if(seasonalDialog.open&&!seasonalBusy&&selectedSeasonal?.id===id)renderSeasonalDialog(id);
 });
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
 ++walletRequest;
 if(Number.isFinite(result.balance)){if(wallet)wallet={...wallet,balance:result.balance};if(seasonalState)seasonalState={...seasonalState,balance:result.balance}}
 if(result.owned&&seasonalState){seasonalState={...seasonalState,owned:[...(seasonalState.owned??[]).filter(owned=>owned.id!==result.owned.id),result.owned]}}
 showHolidayRow();if(catalog){showPacks();showCustomGrid()}
}
async function buySeasonal(){
 if(seasonalBusy||!selectedSeasonal||!accountCurrent(selectedSeasonal)||!selectedSeasonal.quoteVersion)return;
 const selection={...selectedSeasonal};setSeasonalBusy(true);seasonalStatus.textContent=t("holidayBuying");
 let success=false,message="";
 try{
  const result=await api("/api/shop/seasonal/buy",{method:"POST",body:JSON.stringify({sku:selection.id,quoteVersion:selection.quoteVersion,idempotencyKey:purchaseKey(selection)})});
  if(!accountCurrent(selection))return;
  if(!result.ok||!result.owned)throw Error("Missing purchase receipt");
  mergeSeasonalResult(result);success=true;$("seasonalNotice").textContent=t("holidayPurchased")+" · "+$("seasonalDialogTitle").textContent;
 }catch(error){
  if(error.code==="PRICE_CHANGED"){message=t("holidayPriceChanged");await reloadSeasonalCatalog();}
  else if(error.code==="SEASON_ENDED"||error.code==="SALES_PAUSED"){message=t(error.code==="SEASON_ENDED"?"holidayEnded":"holidayPaused");await reloadSeasonalCatalog();}
  else if(error.code!=="INSUFFICIENT_HEAT")message=t("holidayError");
 }finally{
  setSeasonalBusy(false);
  await refreshWallet();
  if(seasonalDialog.open&&accountCurrent(selection))renderSeasonalDialog(selection.id,{success:success||Boolean(seasonalOwned(selection.id)),message:seasonalOwned(selection.id)?"":message});
  else if(seasonalDialog.open)closeSeasonal();
 }
}
async function claimSeasonal(garageId){
 if(seasonalBusy||!selectedSeasonal||!accountCurrent(selectedSeasonal)||!garageId)return;
 const selection={...selectedSeasonal};setSeasonalBusy(true);seasonalStatus.textContent=t("holidayBuying");
 let message="";
 try{
  const result=await api("/api/shop/seasonal/claim",{method:"POST",body:JSON.stringify({sku:selection.id,garageId})});
  if(!accountCurrent(selection))return;
  if(!result.ok||!result.owned)throw Error("Missing delivery receipt");mergeSeasonalResult(result);
 }catch(error){message=t(["GARAGE_FULL","GARAGE_NOT_OWNED","GARAGE_NOT_FOUND"].includes(error.code)?"holidayGarageUnavailable":"holidayError")}
 finally{setSeasonalBusy(false);await refreshWallet();if(seasonalDialog.open&&accountCurrent(selection))renderSeasonalDialog(selection.id,{message});else if(seasonalDialog.open)closeSeasonal()}
}
async function reloadSeasonalCatalog(){
 try{const res=await fetch(API_URL+"/api/shop/showroom",{cache:"no-store"});if(!res.ok)throw Error();const next=await res.json();catalog.seasonalCars=next.seasonalCars;}
 catch{if(catalog)catalog.seasonalCars=[];}
 showHolidayRow();
}
showHolidayRow();
const checkoutDialog=$("checkoutDialog");
let selectedPack=null,busy=false;
function showPacks(){
 const packs=wallet?.packs??catalog.packs;
 $("walletAmount").textContent=wallet?fmt.format(wallet.balance)+" HEAT":"—";
 $("walletAccount").textContent=account?t("account",{name:account.username}):"";
 $("walletTop").hidden=!wallet;
 $("walletTop").textContent=wallet?fmt.format(wallet.balance)+" HEAT":"";
 $("packGrid").replaceChildren(...packs.map(({heat,cents})=>{
  const pack=el("article","pack"), coins=el("div","coins","◈ ◈");
  pack.append(coins,el("strong","",fmt.format(heat)+" HEAT"),el("small","",usd(cents)));
  if(!wallet && catalog.checkoutEnabled) pack.append(link(t("login"),"primary",loginUrl));
  else {
   const buy=button(t("buy"),"primary",()=>openCheckout({heat,cents}));
   buy.disabled=!wallet?.checkoutEnabled||!account||busy;pack.append(buy);
  }return pack;
 }));
 $("walletStatus").textContent=!(wallet?.checkoutEnabled??catalog.checkoutEnabled)?t("checkoutOff"):wallet?"":getToken()?t("walletOff"):t("walletGuest");
}
async function refreshWallet(){
 if(!catalog)return;
 const token=getToken(), request=++walletRequest;
 if(!token){wallet=null;account=null;walletToken="";seasonalState=null;showPacks();showCustomGrid();showHolidayRow();return;}
 if(token!==walletToken){wallet=null;account=null;seasonalState=null;walletToken="";showPacks();showHolidayRow()}
 const [next,me,seasonal]=await Promise.allSettled([api("/api/shop/wallet"),api("/me"),api("/api/shop/seasonal/owned")]);
 if(request!==walletRequest||token!==getToken())return;
 if(me.status==="fulfilled"&&me.value.user){
  account=me.value.user;walletToken=token;
  if(next.status==="fulfilled")wallet=next.value;
  if(seasonal.status==="fulfilled")seasonalState=seasonal.value;
 }else{wallet=null;account=null;walletToken="";seasonalState=null;}
 showPacks();showCustomGrid();showHolidayRow();
}
function openCheckout(pack,seasonalId=null){
 if(!wallet?.checkoutEnabled||!account||busy)return;
 selectedPack={...pack,token:walletToken,accountId:account.id,seasonalId};
 $("checkoutSummary").textContent=fmt.format(pack.heat)+" HEAT · "+usd(pack.cents);
 $("checkoutAccount").textContent=t("account",{name:account.username});
 $("checkoutReturnNote").hidden=!seasonalId;
 if(seasonalId)$("checkoutReturnNote").textContent=t("holidayCheckoutReturn",{name:seasonalOffer(seasonalId).name});
 $("checkoutStatus").textContent="";
 checkoutDialog.showModal();
}
function closeCheckout(){if(!busy)checkoutDialog.close();}
$("checkoutClose").onclick=closeCheckout;$("cancelCheckout").onclick=closeCheckout;
checkoutDialog.addEventListener("cancel",e=>{if(busy)e.preventDefault()});
checkoutDialog.addEventListener("close",()=>{const pack=selectedPack;selectedPack=null;if(pack?.seasonalId&&pack.token===getToken()&&pack.accountId===account?.id&&!seasonalDialog.open)openSeasonal(pack.seasonalId)});
const checkoutKey=(accountId,heat)=>"tv-showroom-checkout:"+accountId+":"+heat;
$("confirmCheckout").onclick=async()=>{
 if(busy||!selectedPack||!wallet?.checkoutEnabled)return;
 if(selectedPack.token!==getToken()||selectedPack.accountId!==account?.id){checkoutDialog.close();refreshWallet();return;}
 const {heat,accountId,seasonalId}=selectedPack;
 busy=true;$("confirmCheckout").disabled=$("cancelCheckout").disabled=$("checkoutClose").disabled=true;
 $("checkoutStatus").textContent=t("opening");
 let key;try{key=sessionStorage.getItem(checkoutKey(accountId,heat));}catch{}
 key??=crypto.randomUUID();
 try{sessionStorage.setItem(checkoutKey(accountId,heat),key)}catch{}
 try{
  const result=await api("/api/shop/checkout",{method:"POST",body:JSON.stringify({heat,idempotencyKey:key})});
  const url=new URL(result.url);
  if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw Error("Unexpected checkout destination");
  try{sessionStorage.removeItem(checkoutKey(accountId,heat));if(seasonalId&&result.orderId)sessionStorage.setItem("tv-seasonal-checkout-order:"+result.orderId,seasonalId)}catch{}
  location.assign(url.href);
 }catch(error){
  if(error.code==="ORDER_CLOSED"){try{sessionStorage.removeItem(checkoutKey(accountId,heat))}catch{}}
  // Retain the same idempotency key after ambiguous failures. Reopening
  // cannot generate another order unless the prior attempt was known closed.
  $("checkoutStatus").textContent=t("checkoutFailed");
 }finally{
  busy=false;$("confirmCheckout").disabled=$("cancelCheckout").disabled=$("checkoutClose").disabled=false;
 }
};
async function load(){
 if(catalogLoading)return;catalogLoading=true;
 $("catalogStatus").textContent=t("loading");
 try{
  // Intentionally no authorization: the same catalog is visible to everyone.
  const res=await fetch(API_URL+"/api/shop/showroom",{cache:"no-store"});
  if(!res.ok)throw Error();
  catalog=await res.json();
  showCarGrid();showHomeGrid();showCustomGrid();showPacks();showHolidayRow();
  $("dailyCopy").textContent=t("daily",{n:catalog.dailyHeat});
  $("catalogStatus").textContent="";
  await refreshWallet();
  const returnUrl=new URL(location.href),selectedId=returnUrl.searchParams.get("item");
  if(selectedId&&seasonalOfferFallback.has(selectedId)&&getToken()){
   returnUrl.searchParams.delete("item");history.replaceState(null,"",returnUrl.href);
   $("holidayRow").querySelector(`[data-holiday-id="${selectedId}"]`)?.scrollIntoView({block:"nearest",inline:"center"});openSeasonal(selectedId);
  }
 }catch{
  $("catalogStatus").replaceChildren(el("span","",t("failed")+" "),button(t("retry"),"outline",load));
 }finally{catalogLoading=false;}
}
function refreshOnReturn(){refreshWallet();if(catalog)reloadSeasonalCatalog()}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshOnReturn()});
window.addEventListener("pageshow",event=>{if(event.persisted)refreshOnReturn()});
window.addEventListener("storage",event=>{if(event.key==="vk_token"){if(seasonalDialog.open&&!seasonalBusy)closeSeasonal();if(checkoutDialog.open&&!busy)closeCheckout();refreshWallet()}});
load();
