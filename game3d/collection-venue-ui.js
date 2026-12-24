import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { bagText, collectingItemName, collectionSinkName } from "./collecting-ui-copy.js";

const money = value => "$" + Number(value || 0).toLocaleString("en-US");
const int = value => Number.isSafeInteger(Number(value)) ? Number(value) : 0;
export function collectionXp(progress = {}) {
  const collector=int(progress.collectorXP ?? progress.collectorXp ?? progress.xp?.collector ?? progress.collector ?? 0);
  const mechanic=int(progress.mechanicXP ?? progress.mechanicXp ?? progress.xp?.mechanic ?? progress.mechanic ?? 0);
  const tier=(xp,thresholds,rank,next)=>{
    const fallback=thresholds.filter(n=>xp>=n).length;
    const index=Number.isSafeInteger(rank)&&rank>=1?rank:fallback;
    const nextXp=Number.isFinite(next)&&next>xp?next:thresholds.find(n=>n>xp);
    return bagText("levelShort")+" "+index+" · "+xp+(nextXp?"/"+nextXp:"")+" XP";
  };
  return {collector,mechanic,
    collectorText:tier(collector,[0,100,250,500,1000],progress.collectorRank,progress.collectorNextXP),
    mechanicText:tier(mechanic,[0,75,180,350,700],progress.mechanicRank,progress.mechanicNextXP)};
}
export function collectionDiscoveries(progress = {}) {
  const source = progress.discoveries ?? progress.discovered ?? progress.discoveredItems ?? progress.items ?? [];
  return new Set(source instanceof Set ? source : Array.isArray(source) ? source.map(v => typeof v === "string" ? v : v.itemId ?? v.id).filter(Boolean) :
    Object.keys(source).filter(id => source[id]));
}
export function collectionOwned(progress = {}) {
  const source = progress.ownedOutfits ?? progress.wardrobe ?? progress.ownedClothes ?? [];
  return new Set(Array.isArray(source) ? source.map(v => typeof v === "string" ? v : v.outfitId ?? v.itemId ?? v.id).filter(Boolean) :
    source instanceof Set ? source : Object.keys(source).filter(id => source[id]));
}
export function collectionDelivered(progress = {}, sinkId, itemId) {
  const source = progress.delivered ?? progress.deliveries ?? progress.firstDeliveries ?? {};
  const key = sinkId + ":" + itemId;
  if (Array.isArray(source)) return source.some(v => v === key || (v?.sinkId === sinkId && v?.itemId === itemId));
  if (source instanceof Set) return source.has(key);
  return Boolean(source[key] ?? source[sinkId]?.[itemId] ?? source[itemId]?.[sinkId]);
}
const buttonText = { sale:"sell", donation:"deliver", recipe:"juice", wardrobe:"get" };
function node(tag, className, text = "") {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}
const CSS = `
.collection-overlay{position:fixed;inset:0;z-index:87;background:rgba(5,10,15,.67);display:grid;place-items:center;color:#faf5e8;font:14px/1.35 system-ui,sans-serif;padding:12px;pointer-events:auto}
.collection-overlay[hidden]{display:none!important}
.collection-panel{width:min(590px,100%);max-height:min(680px,90dvh);height:auto;display:flex;flex-direction:column;background:#101b25;border:1px solid #526876;border-radius:16px;overflow:hidden;box-shadow:0 16px 52px #05090edb}
.collection-head{padding:15px 18px 11px;border-bottom:1px solid #32434b;display:flex;justify-content:space-between;align-items:center;gap:12px}
.collection-head h2{font-size:22px;margin:0;color:#f7e7c2;line-height:1.2}
.collection-head p{margin:3px 0 0;color:#b9c6c5;font-size:13px}
.collection-panel button{clip-path:none;transform:none;box-shadow:none;text-transform:none;letter-spacing:normal}
body.th-game .collection-panel button{clip-path:none;transform:none;box-shadow:none;text-transform:none;letter-spacing:normal;font-family:system-ui,sans-serif}
body.th-game .collection-close,.collection-close{border:1px solid #546772;background:#263540;color:#fff;border-radius:8px;height:40px;min-width:40px;font-size:23px;cursor:pointer}
.collection-stats{padding:11px 18px;display:flex;flex-wrap:wrap;column-gap:18px;row-gap:4px;background:#192934;font-size:12px;color:#afc5ca}
.collection-stats b{color:#84ead4}
.collection-list{overflow:auto;overscroll-behavior:contain;padding:6px 18px;min-height:48px}
.collection-offer{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:9px;align-items:center;padding:10px 0;border-bottom:1px solid #2e424b}
.collection-offer:last-child{border-bottom:0}
.collection-icon{width:36px;height:36px;display:grid;place-items:center;border-radius:6px;background:#263743;font-size:25px}
.collection-title{font-size:14px;font-weight:750;color:#f7f0dd;overflow-wrap:anywhere}
.collection-meta{font-size:11px;color:#aababe;margin-top:2px}
.collection-reward{font-size:12px;color:#73e5c6;font-weight:700;margin-top:3px}
.collection-actions{display:flex;align-items:center;gap:6px}
.collection-qty{display:flex;align-items:center;border:1px solid #4c6571;border-radius:7px;overflow:hidden;background:#131f28}
body.th-game .collection-qty button,.collection-qty button{height:34px;width:28px;border:none;background:#293d48;color:#fff;font-size:17px;cursor:pointer}
.collection-qty span{width:22px;text-align:center;font-weight:700;font-size:12px}
.collection-qty button:disabled,.collection-action:disabled{opacity:.43;cursor:default}
body.th-game .collection-action,.collection-action{border:1px solid #42b49d;background:#1f775f;color:#fff;border-radius:8px;font-size:13px;min-width:74px;min-height:38px;font-weight:800;cursor:pointer;padding:7px 9px}
.collection-offer:not(.available) .collection-icon{opacity:.45}
.collection-offer:not(.available) .collection-title{color:#aab6b5}
.collection-feedback{min-height:40px;border-top:1px solid #32434b;padding:10px 18px;color:#a1e7d6;font-size:13px;flex:none}
.collection-feedback.error{color:#ffaea4}
.collection-empty{color:#b9c6c5;text-align:center;padding:24px 10px}
@media(max-width:560px){.collection-overlay{padding:8px}.collection-panel{max-height:94dvh}.collection-head{padding:11px 12px}.collection-head h2{font-size:19px}.collection-stats,.collection-feedback{padding:8px 12px}.collection-list{padding:4px 12px}.collection-offer{grid-template-columns:29px 1fr auto;gap:5px}.collection-icon{width:29px;height:29px;font-size:21px}.collection-actions{gap:4px}.collection-action{min-width:56px;padding:5px;font-size:12px}.collection-qty button{width:23px}.collection-qty span{width:18px}}
@media(max-height:480px){.collection-head{padding-block:8px}.collection-head h2{font-size:18px}.collection-head p{font-size:11px}.collection-stats{padding-block:5px}.collection-feedback{min-height:30px;padding-block:5px}.collection-offer{padding-block:6px}}
`;
let styled = false;
function installStyle() {
  if (styled) return;
  styled = true;
  const style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);
}
export function createCollectionVenueUI({send = () => {}, onClose = () => {}, canOpen = () => true} = {}) {
  installStyle();
  const root = node("div", "collection-overlay");
  root.hidden = true;
  root.setAttribute("role","presentation");
  const panel = node("section", "collection-panel"); panel.setAttribute("role","dialog");
  panel.setAttribute("aria-modal","true"); panel.setAttribute("aria-label", bagText("collection"));
  root.append(panel);
  const head = node("header","collection-head"), titleBox = node("div"), title = node("h2"), byline = node("p");
  titleBox.append(title,byline);
  const closeBtn = node("button","collection-close","×"); closeBtn.type="button"; closeBtn.setAttribute("aria-label", bagText("close"));
  head.append(titleBox,closeBtn);
  const stats = node("div","collection-stats"), list = node("div","collection-list"), feedback = node("div","collection-feedback");
  feedback.setAttribute("role","status"); feedback.setAttribute("aria-live","polite");
  panel.append(head,stats,list,feedback); document.body.append(root);
  let context = null, pending = null, timer = null, retries = new Map(), progress = {}, funds = null, current = new Map(), selections = new Map();
  const setFeedback = (message,error=false) => { feedback.textContent=message; feedback.classList.toggle("error",error); };
  const setInventory = rows => {
    current = new Map((rows ?? []).filter(row=>typeof row?.itemId==="string" && int(row.quantity)>0).map(row=>[row.itemId,int(row.quantity)]));
  };
  const setProgress = p => { if(p && typeof p==="object")progress=p; };
  function close() {
    if(root.hidden) return;
    root.hidden=true; context=null; selections.clear(); onClose();
  }
  closeBtn.addEventListener("click",close);
  root.addEventListener("click",e=>{ if(e.target===root)close(); });
  root.addEventListener("keydown",e=>{ if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); close(); } });
  function openAt(value = {}) {
    if(!value.sinkId || !canOpen()) return false;
    context={...value};
    if(Array.isArray(value.inventory))setInventory(value.inventory);
    setProgress(value.progress); if(Number.isFinite(value.money))funds=value.money;
    selections.clear(); root.hidden=false; setFeedback(""); render(); closeBtn.focus({preventScroll:true}); return true;
  }
  function render() {
    if(root.hidden || !context)return;
    title.textContent=context.label || collectionSinkName(context.sinkId);
    byline.textContent=context.actorName || context.actor?.name || collectionSinkName(context.sinkId);
    closeBtn.setAttribute("aria-label", bagText("close"));
    stats.replaceChildren();
    const xp=collectionXp(progress);
    for(const [label,val] of [[bagText("collector"),xp.collectorText],[bagText("mechanicTrack"),xp.mechanicText],...(Number.isFinite(funds)?[[bagText("cash"),money(funds)]]:[]),...(Number.isFinite(progress.dailyCap)&&context.sinkId!=="juice"&&context.sinkId!=="clothes"?[[bagText("dailySales"),money(progress.dailyCash)+"/"+money(progress.dailyCap)]]:[])]){
      const span=node("span","",label+": ");span.append(node("b","",String(val)));stats.append(span);
    }
    const offered = Object.entries(COLLECTING_ITEMS).flatMap(([id,item])=>{
      return (item.sinks??[]).filter(v=>(context.sinkIds??[context.sinkId]).includes(v.id)).map(offer=>({id,item,offer}));
    });
    const owned = collectionOwned(progress);
    const offers=offered.filter(({offer,item,id})=> !item.previewOnly && (offer.kind!=="wardrobe" || !item.observationOnly)).map(row=>{
      const {id,item,offer}=row, wardrobe=offer.kind==="wardrobe", qty=current.get(id)||0;
      const inputQty=offer.kind==="recipe"?(offer.inputQty??(item.family==="fruit"?2:1)):1;
      const paidSale=offer.kind==="sale"||offer.kind==="donation";
      const remainingUnits=(offer.id==="beachCollector"?8:16)-(progress.dailyUnits?.[offer.id]??0);
      const remainingCash=Number.isFinite(progress.dailyCap)&&offer.price>0 ? Math.floor((progress.dailyCap-int(progress.dailyCash))/offer.price):8;
      const allowed=paidSale?Math.max(0,Math.min(8,remainingUnits,remainingCash)):8;
      const enough=wardrobe ? !owned.has(id) && (funds==null || funds>=offer.price) : qty>=inputQty&&allowed>=inputQty;
      return {...row,qty,wardrobe,enough,inputQty,allowed};
    }).sort((a,b)=>Number(b.enough)-Number(a.enough)||collectingItemName(a.id).localeCompare(collectingItemName(b.id)));
    list.replaceChildren();
    if(!offers.length){list.append(node("p","collection-empty",bagText("noOffers")));return;}
    for(const {id,item,offer,qty,wardrobe,enough,inputQty,allowed} of offers){
      const row=node("article","collection-offer"+(enough?" available":""));
      row.dataset.itemId=id;
      row.append(node("div","collection-icon",item.icon || "◆"));
      const info=node("div"), name=node("div","collection-title",collectingItemName(id));
      const meta=node("div","collection-meta",wardrobe?(owned.has(id)?bagText("owned"):bagText("wardrobe")):
        (bagText("inBag")+" "+qty+" · "+(offer.kind==="recipe"?(inputQty===2?bagText("twoFruit"):bagText("oneIngredient")):(item.sourceLabel || bagText(item.rarity)||""))));
      info.append(name,meta);
      const commission=(progress.commissions??[]).find(c=>c.sinkId===offer.id&&c.itemId===id&&!c.complete);
      const first=!collectionDelivered(progress,offer.id,id);
      const xp=first?Number(offer.xp||0):Number(commission?.bonusXP||0);
      if(commission)info.append(node("div","collection-meta",bagText("commission")+(!first?" · +"+Number(commission.bonusXP||0)+" XP":"")));
      if(!allowed&&qty>0)info.append(node("div","collection-meta",bagText("limitReached")));
      const max=wardrobe || offer.kind==="recipe" ? 1 : Math.max(1,Math.min(qty,offer.maxQty ?? 8,allowed));
      const quantity=offer.kind==="recipe"?inputQty:Math.max(1,Math.min(max,selections.get(id) || 1));
      selections.set(id,quantity);
      const reward=offer.kind==="recipe" ? (offer.output ? collectingItemName(offer.output) : bagText("freshJuice")) :
        (offer.price?money(offer.price*quantity):"")+
        (xp?((offer.price?" · ":"")+"+"+xp+" "+bagText(offer.id==="mechanic"?"mechanicXp":"collectorXp")):"");
      info.append(node("div","collection-reward",reward || (offer.xp?bagText("alreadyDelivered"):"")));
      row.append(info);
      const actions=node("div","collection-actions");
      if(max>1 && enough){
        const q=node("div","collection-qty"), minus=node("button","","−"), count=node("span","",String(quantity)), plus=node("button","","+");
        minus.type=plus.type="button";minus.setAttribute("aria-label",bagText("less"));plus.setAttribute("aria-label",bagText("more"));
        minus.disabled=Boolean(pending)||quantity<=1;plus.disabled=Boolean(pending)||quantity>=max;
        minus.onclick=()=>{selections.set(id,quantity-1);render();};plus.onclick=()=>{selections.set(id,quantity+1);render();};
        q.append(minus,count,plus);actions.append(q);
      }
      const action=node("button","collection-action",bagText(offer.id==="cook"?"cook":buttonText[offer.kind]??"deliver"));
      action.type="button";action.disabled=!enough||Boolean(pending);
      action.onclick=()=>submit(id,offer,quantity);
      actions.append(action);row.append(actions);list.append(row);
    }
  }
  function submit(itemId,offer,qty) {
    if(!context||pending)return;
    const sinkId=offer.id, action=offer.kind;
    const retryKey=[sinkId,itemId,qty,action].join("|");
    const nonce=retries.get(retryKey) || (globalThis.crypto?.randomUUID?.() ?? "collect-"+Date.now()+"-"+Math.random().toString(36).slice(2,13));
    retries.set(retryKey,nonce);
    // Reuse the nonce if an acknowledgement is lost, instead of spending twice.
    pending={nonce,sinkId,itemId,qty,action,retryKey};setFeedback(bagText("pending"));render();
    timer=setTimeout(()=>{ pending=null; setFeedback(bagText("retry"),true);render(); },7000);
    try { if(send({sinkId,itemId,qty,action,nonce})===false)throw new Error("send failed"); }
    catch {clearTimeout(timer);pending=null;setFeedback(bagText("retry"),true);render();}
  }
  function handleReceipt(receipt = {}) {
    const r=receipt.result && typeof receipt.result==="object" ? {...receipt,...receipt.result} : receipt;
    const nonce=r.nonce ?? r.txId ?? r.receipt?.nonce;
    // A late result may arrive after a timeout. Retire its retry nonce even
    // when the original pending timer has cleared.
    if(nonce&&(r.ok===true||r.ok===false))for(const [key,value] of retries)if(value===nonce)retries.delete(key);
    const matched=Boolean(pending && (!nonce || nonce===pending.nonce));
    const itemId=r.itemId ?? r.receipt?.itemId ?? (matched?pending.itemId:null);
    if(matched){
      clearTimeout(timer);
      if (r.ok===true || r.ok===false) retries.delete(pending.retryKey);
      pending=null;
    }
    if(r.ok){
      const rows=r.inventory??r.bagInventory;
      if(Array.isArray(rows))setInventory(rows);
      else if(itemId && Number.isSafeInteger(r.quantity ?? r.itemQuantity)) {
        const qty=r.quantity ?? r.itemQuantity;if(qty>0)current.set(itemId,qty);else current.delete(itemId);
      }
      setProgress(r.progress??r.collection);
      if(Number.isFinite(r.money)) funds=r.money;
      const amount=r.amount ?? r.cash ?? r.receipt?.cash ?? r.reward ?? r.receipt?.amount ?? 0;
      const awarded=r.xp ?? r.xpAwarded ?? r.receipt?.xp ?? 0;
      const result=[bagText("success"),r.receipt?.output?collectingItemName(r.receipt.output):"",amount>0?"+"+money(amount):"",awarded>0?"+"+awarded+" XP":""].filter(Boolean).join(" · ");
      setFeedback(result);
    }else if(matched){
      const code=r.code??r.error;
      setFeedback(bagText(({BAG_FULL:"full",INSUFFICIENT_FUNDS:"notEnoughCash",NOT_ENOUGH_ITEMS:"notEnoughItems",INSUFFICIENT_ITEMS:"notEnoughItems",TOO_FAR:"tooFar",DAILY_LIMIT:"limitReached",LIMIT_REACHED:"limitReached",ALREADY_OWNED:"owned",COLLECTION_SINK_DAILY_LIMIT:"limitReached",COLLECTION_CASH_DAILY_LIMIT:"limitReached",INVALID_RECIPE_QUANTITY:"twoFruit"})[code]??"deliveryFailed"),true);
    }
    render();
    return Boolean(r.ok);
  }
  const api={
    openAt,close,handleReceipt,
    syncInventory(rows){setInventory(rows);render();},
    syncProgress(p){setProgress(p);render();},
    syncMoney(n){if(Number.isFinite(n)){funds=n;render();}},
    get open(){return !root.hidden;}
  };
  window.addEventListener("turbo-language-change",render);
  return api;
}
