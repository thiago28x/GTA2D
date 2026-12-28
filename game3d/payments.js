import { translationRow } from "../shared/translation-overrides.js";
import { API_URL, getToken } from "./auth.js";

import { ENTRY_LOCALES, entryLanguage, entryTranslator, entryUrl, translateEntryPage } from "../shared/entry-i18n.js";
import { SHOWROOM_COPY } from "../shared/showroom-copy.js";
import { seasonalCarOffer } from "../shared/seasonal-car-offers.js";
import {PAYMENT_ORDER_ID,finishCheckoutOrder,createPaymentReads,paymentPollDelay} from "../shared/showroom-client-state.js";

const language = entryLanguage();
const locale = ENTRY_LOCALES[language];
const t = entryTranslator("payments", language);
const st=(key,values={})=>translationRow("showroom", key, language, SHOWROOM_COPY[key]).replace(/\{(\w+)\}/g,(_,name)=>values[name]??"");
translateEntryPage(t, language);
document.querySelector("#backShowroom").href = entryUrl("/showroom.html#heat", language);
document.querySelector("#backLobby").href = entryUrl("/lobby.html", language);

const params = new URLSearchParams(location.search);
const order=params.get("order"),hasOrder=params.has("order"),validOrder=!hasOrder||PAYMENT_ORDER_ID.test(order??"");
const returnedBeforePayment=params.get("back")==="1";
// Only a known local seasonal SKU associated with this exact checkout is
// accepted. Payment receipts remain server-verified; this never buys a car.

let seasonalItem;
try { if (hasOrder&&validOrder) seasonalItem=sessionStorage.getItem("tv-seasonal-checkout-order:"+order); } catch {}
const selectedCar=seasonalCarOffer(seasonalItem);
let directItem=null;
try{
 const raw=hasOrder&&validOrder?JSON.parse(sessionStorage.getItem("tv-direct-checkout-order:"+order)||"null"):null;
 if(raw&&["home","cosmetic"].includes(raw.kind)&&/^[a-zA-Z0-9_:-]{1,100}$/.test(raw.id)&&typeof raw.name==="string"&&raw.name.length<=120)directItem=raw;
}catch{}
const selectedItem=selectedCar??directItem;
let gameSource=false;try{const at=Number(sessionStorage.getItem("tv-seasonal-source"));gameSource=at>0&&Date.now()-at<12*3600000;}catch{}
const seasonalReturn = selectedItem ? entryUrl("/showroom.html?item="+encodeURIComponent(selectedCar?seasonalItem:directItem.id)+(directItem&&!selectedCar?"&kind="+directItem.kind:"")+(gameSource?"&from=game":"")+(selectedCar?(selectedCar.endsAt===null?"#cars":"#christmas"):(directItem.kind==="home"?"#homes":"#customs")),language) : null;
if (seasonalReturn) {const back=document.querySelector("#backShowroom");back.href=seasonalReturn;back.textContent=st("holidayBackToCar",{name:selectedItem.name});}
const heading = document.querySelector("#heading");
const note = document.querySelector("#note");
const items = document.querySelector("#items");
const actions = document.querySelector("#actions");
const STATUSES = new Set(["paid", "pending", "expired", "refunded", "partial", "disputed"]);
const statusLabel = status => STATUSES.has(status) ? t(status) : t("unavailable");
const reads=createPaymentReads();
let timer=null,pendingSince=null,viewedToken=getToken();
const usd = cents => (cents / 100).toLocaleString(locale, {style:"currency",currency:"USD",currencyDisplay:"code"});

function node(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function button(text, handler) {
  const control = node("button", text);
  control.onclick = handler;
  actions.append(control);
}

function receipt(payment) {
  const row = node("article", "");
  const line = node("div", "");
  line.className = "line";
  line.append(node("strong", payment.heat.toLocaleString(locale) + " Heat"), node("strong", usd(payment.cents)));
  row.append(line, node("b", (payment.test ? t("test") : "") + statusLabel(payment.status)));
  if (payment.reversedCents) row.append(node("div", t("reversed", {amount: usd(payment.reversedCents)})));
  row.append(node("small", new Date(payment.date).toLocaleString(locale)), node("small", t("orderNumber", {id: payment.id})));
  if (!hasOrder) {
    const link = node("a", t(payment.status === "pending" ? "checkStatus" : "receipt"));
    link.href = entryUrl("/payments.html?order=" + encodeURIComponent(payment.id), language);
    row.append(link);
  }
  items.append(row);
}

function showSignIn(){
  heading.textContent=t("signInHeading");note.textContent=t("signInNote");items.replaceChildren();
  const loginPath=hasOrder&&validOrder?"/landing.html?return=payment&order="+encodeURIComponent(order)+(params.get("back")==="1"?"&back=1":""):"/landing.html";
  actions.replaceChildren(Object.assign(node("a",t("signIn")),{href:entryUrl(loginPath,language)}));
}
function clearTimer(){if(timer!==null){clearTimeout(timer);timer=null;}}
function validPayment(payment){
  return PAYMENT_ORDER_ID.test(payment?.id??"")&&Number.isSafeInteger(payment.heat)&&payment.heat>=0&&Number.isSafeInteger(payment.cents)&&payment.cents>=0&&STATUSES.has(payment.status)&&Number.isFinite(Date.parse(payment.date));
}
function showUnavailable(){
  heading.textContent=t("unavailable");note.textContent=t("accountNote");items.replaceChildren();
  actions.replaceChildren(Object.assign(node("a",t("all")),{href:entryUrl("/payments.html",language)}));
}
async function refresh(target=reads.page){
  if(document.hidden||reads.pending)return;
  clearTimer();
  if(!validOrder){showUnavailable();return;}
  const token=getToken();
  if(token!==viewedToken){viewedToken=token;reads.invalidate({resetPage:true});target=0;pendingSince=null;items.replaceChildren();actions.replaceChildren();}
  if(!token){showSignIn();return;}
  const request=reads.begin(token,target);
  if(!request)return;
  for(const control of actions.querySelectorAll("button"))control.disabled=true;
  try{
    const query=new URLSearchParams(hasOrder?{order}:{page:request.page});
    const signal=AbortSignal.any([request.signal,AbortSignal.timeout(12000)]);
    const res=await fetch(API_URL+"/api/shop/payments?"+query,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal});
    if(!reads.current(request,getToken()))return;
    if(res.status===401){
      try{if(getToken()===token)localStorage.removeItem("vk_token");}catch{}
      reads.invalidate({resetPage:true});showSignIn();return;
    }
    if(!res.ok)throw Error("Payment status unavailable");
    const data=await res.json(),payments=data?.payments;
    if(!reads.current(request,getToken()))return;
    if(!Array.isArray(payments)||!payments.every(validPayment)||hasOrder&&payments.some(payment=>payment.id.toLowerCase()!==order.toLowerCase()))throw Error("Unexpected payment response");
    if(!reads.commit(request,getToken()))return;
    items.replaceChildren();actions.replaceChildren();
    for(const payment of payments)finishCheckoutOrder(payment.id,payment.status);
    if(hasOrder){
      const payment=payments[0],status=payment?.status;
      if(status==="paid"&&seasonalReturn&&!returnedBeforePayment){
        // Only a verified receipt for this exact order/account may return
        // the player to their selection. No purchase is performed there.
        heading.textContent=t("paid");note.textContent=st("holidayPaymentReady",{name:selectedItem.name});payments.forEach(receipt);
        await new Promise(resolve=>setTimeout(resolve,600));
        if(reads.current(request,getToken())&&!document.hidden){
          try{sessionStorage.removeItem("tv-seasonal-checkout-order:"+order);sessionStorage.removeItem("tv-direct-checkout-order:"+order);}catch{}
          location.replace(seasonalReturn);
        }
        return;
      }
      heading.textContent=status==="pending"&&returnedBeforePayment?t("stopped"):statusLabel(status);
      note.textContent={
        paid:t("paidNote"),pending:t(returnedBeforePayment?"pendingBack":"pendingNote"),expired:t("expiredNote"),
        refunded:t("refundedNote"),partial:t("partialNote"),disputed:t("disputedNote"),
      }[status]||t("accountNote");
      if(seasonalReturn&&status==="pending"&&!returnedBeforePayment)note.textContent=st("holidayPaymentPending",{name:selectedItem.name});
      if(seasonalReturn&&status!=="pending")actions.append(Object.assign(node("a",st("holidayBackToCar",{name:selectedItem.name})),{href:seasonalReturn}));
      actions.append(Object.assign(node("a",t("all")),{href:entryUrl("/payments.html",language)}));
      if(status==="paid")button(t("close"),()=>window.close());
      if(status==="pending"){
        pendingSince??=Date.now();
        if(!document.hidden)timer=setTimeout(()=>refresh(),paymentPollDelay(Date.now(),pendingSince));
      }else pendingSince=null;
    }else{
      heading.textContent=t("history");note.textContent=t(payments.length?"historyNote":"empty");
      if(reads.page)button(t("newer"),()=>refresh(reads.page-1));
      if(data.more)button(t("older"),()=>refresh(reads.page+1));
      button(t("refresh"),()=>refresh());
    }
    payments.forEach(receipt);
  }catch{
    if(!reads.current(request,getToken()))return;
    heading.textContent=t("failed");note.textContent=t("failedNote");items.replaceChildren();actions.replaceChildren();
    button(t("retry"),()=>refresh(target));
  }finally{reads.end(request);}
}
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){clearTimer();reads.invalidate();}
  else refresh();
});
window.addEventListener("storage",event=>{
  if(event.key!=="vk_token")return;
  clearTimer();reads.invalidate({resetPage:true});pendingSince=null;viewedToken=getToken();
  items.replaceChildren();actions.replaceChildren();heading.textContent=t("checking");note.textContent="";
  if(!getToken())showSignIn();else if(!document.hidden)refresh();
});
window.addEventListener("pagehide",()=>{clearTimer();reads.invalidate();});
window.addEventListener("pageshow",event=>{if(event.persisted){items.replaceChildren();actions.replaceChildren();refresh();}});
refresh();
