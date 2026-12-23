import { API_URL, getToken } from "./auth.js";
import { ENTRY_LOCALES, entryLanguage, entryUrl, translateEntryPage } from "../shared/entry-i18n.js";
import { HOLIDAY_2026_SHOWROOM } from "../shared/holiday-2026-catalog.js";
import { SHOWROOM_COPY } from "../shared/showroom-copy.js";

const lang=entryLanguage(), locale=ENTRY_LOCALES[lang], col={en:0,pt:1,es:2,it:3}[lang]??0;
const t=(key,values={})=>SHOWROOM_COPY[key][col].replace(/\{(\w+)\}/g,(_,name)=>values[name]??"");
translateEntryPage(t,lang);
const $=id=>document.getElementById(id);
$("homeLink").href=entryUrl("/landing.html",lang);
$("playLink").href=entryUrl("/landing.html",lang);
$("historyLink").href=entryUrl("/payments.html",lang);
for (const id of ["previewClose","checkoutClose"]) $(id).setAttribute("aria-label",t("close"));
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
// Independent of the account/catalog API: the seasonal collection is public
// artwork only. A single WebGL context is created on demand inside the modal.
const holidayImage=id=>imageDir+id+".webp";
function showHolidayRow(){
 const row=$("holidayRow");
 row.replaceChildren(...HOLIDAY_2026_SHOWROOM.map(item=>{
  const root=el("article","holiday-card");
  const kind=t(item.kind==="car"?"holidayCar":"holidayDress");
  const media=button("","holiday-art",()=>openHoliday(item));
  media.setAttribute("aria-label",item.name+" – "+t("preview"));
  media.append(art(holidayImage(item.id),item.name));
  root.append(el("span","holiday-kind",kind),media,el("h3","",item.name),button(t("preview"),"holiday-inspect",()=>openHoliday(item)));
  root.dataset.holidayId=item.id;
  return root;
 }));
 const prev=$("holidayPrev"),next=$("holidayNext");
 prev.setAttribute("aria-label",t("holidayPrevious"));next.setAttribute("aria-label",t("holidayNext"));
 const update=()=>{prev.disabled=row.scrollLeft<=1;next.disabled=row.scrollLeft+row.clientWidth>=row.scrollWidth-1};
 const scroll=direction=>row.scrollBy({left:direction*(row.firstElementChild.offsetWidth+12)*Math.max(1,Math.floor(row.clientWidth/row.firstElementChild.offsetWidth)),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
 prev.onclick=()=>scroll(-1);next.onclick=()=>scroll(1);
 row.addEventListener("scroll",update,{passive:true});window.addEventListener("resize",update);update();
}
async function openHoliday(item){
 disposePreview();const generation=previewGeneration;
 $("previewTitle").textContent=item.name;
 const fallback=art(holidayImage(item.id),item.name,"eager");fallback.className="holiday-fallback";
 const canvas=el("canvas","holiday-canvas"), controls=el("div","modal-actions holiday-modal-controls");
 canvas.setAttribute("aria-label",item.name+" – "+t("rotation"));
 previewBody.append(fallback,el("p","muted",item.line),el("p","holiday-modal-note",t("holidayNote")),controls);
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
 if(!token){wallet=null;account=null;walletToken="";showPacks();showCustomGrid();return;}
 if(token!==walletToken){wallet=null;account=null;walletToken="";showPacks();}
 try{
  const [next,me]=await Promise.all([api("/api/shop/wallet"),api("/me")]);
  if(request!==walletRequest||token!==getToken())return;
  wallet=next;account=me.user;walletToken=token;
 }catch{
  if(request!==walletRequest)return;
  wallet=null;account=null;walletToken="";
 }
 showPacks();showCustomGrid();
}
function openCheckout(pack){
 if(!wallet?.checkoutEnabled||!account||busy)return;
 selectedPack={...pack,token:walletToken,accountId:account.id};
 $("checkoutSummary").textContent=fmt.format(pack.heat)+" HEAT · "+usd(pack.cents);
 $("checkoutAccount").textContent=t("account",{name:account.username});
 $("checkoutStatus").textContent="";
 checkoutDialog.showModal();
}
function closeCheckout(){if(!busy)checkoutDialog.close();}
$("checkoutClose").onclick=closeCheckout;$("cancelCheckout").onclick=closeCheckout;
checkoutDialog.addEventListener("cancel",e=>{if(busy)e.preventDefault()});
const checkoutKey=(accountId,heat)=>"tv-showroom-checkout:"+accountId+":"+heat;
$("confirmCheckout").onclick=async()=>{
 if(busy||!selectedPack||!wallet?.checkoutEnabled)return;
 if(selectedPack.token!==getToken()||selectedPack.accountId!==account?.id){checkoutDialog.close();refreshWallet();return;}
 const {heat,accountId}=selectedPack;
 busy=true;$("confirmCheckout").disabled=$("cancelCheckout").disabled=$("checkoutClose").disabled=true;
 $("checkoutStatus").textContent=t("opening");
 let key;try{key=sessionStorage.getItem(checkoutKey(accountId,heat));}catch{}
 key??=crypto.randomUUID();
 try{sessionStorage.setItem(checkoutKey(accountId,heat),key)}catch{}
 try{
  const result=await api("/api/shop/checkout",{method:"POST",body:JSON.stringify({heat,idempotencyKey:key})});
  const url=new URL(result.url);
  if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw Error("Unexpected checkout destination");
  try{sessionStorage.removeItem(checkoutKey(accountId,heat))}catch{}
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
  showCarGrid();showHomeGrid();showCustomGrid();showPacks();
  $("dailyCopy").textContent=t("daily",{n:catalog.dailyHeat});
  $("catalogStatus").textContent="";
  await refreshWallet();
 }catch{
  $("catalogStatus").replaceChildren(el("span","",t("failed")+" "),button(t("retry"),"outline",load));
 }finally{catalogLoading=false;}
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshWallet()});
window.addEventListener("pageshow",event=>{if(event.persisted)refreshWallet()});
load();
