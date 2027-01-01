import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { bagText, collectingItemName, collectionSinkName } from "./collecting-ui-copy.js";

const money = value => "$" + Number(value || 0).toLocaleString("en-US");
const int = value => Number.isSafeInteger(Number(value)) ? Number(value) : 0;
export function collectionXp(progress = {}) {
  const collector=int(progress.collectorXP ?? progress.collectorXp ?? progress.xp?.collector ?? progress.collector ?? 0);
  const mechanic=int(progress.mechanicXP ?? progress.mechanicXp ?? progress.xp?.mechanic ?? progress.mechanic ?? 0);
  const charisma=int(progress.charismaXP ?? progress.charismaXp ?? progress.xp?.charisma ?? progress.charisma ?? 0);
  const tier=(xp,thresholds,rank,next)=>{
    const fallback=thresholds.filter(n=>xp>=n).length;
    const index=Number.isSafeInteger(rank)&&rank>=1?rank:fallback;
    const nextXp=Number.isFinite(next)&&next>xp?next:thresholds.find(n=>n>xp);
    return bagText("levelShort")+" "+index+" · "+xp+(nextXp?"/"+nextXp:"")+" XP";
  };
  return {collector,mechanic,charisma,
    collectorText:tier(collector,[0,100,250,500,1000],progress.collectorRank,progress.collectorNextXP),
    mechanicText:tier(mechanic,[0,75,180,350,700],progress.mechanicRank,progress.mechanicNextXP),
    charismaText:tier(charisma,[0,80,200,400,800],progress.charismaRank,progress.charismaNextXP)};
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
.collection-overlay{position:fixed;inset:0;z-index:87;background:rgba(23,20,43,.45);display:grid;place-items:center;color:var(--th-ink);font:13px/1.35 var(--th-body);padding:16px;pointer-events:auto;box-sizing:border-box}
.collection-overlay[hidden],.collection-stats[hidden]{display:none!important}
.collection-panel,.collection-panel *{box-sizing:border-box}
.collection-panel{position:relative;width:min(600px,100%);max-height:min(650px,90dvh);height:auto;display:flex;flex-direction:column;background:var(--th-cream);border:3px solid var(--th-ink);overflow:hidden;box-shadow:var(--th-shadow);padding-top:8px}
.collection-panel::before{content:"";position:absolute;top:0;left:0;right:0;height:8px;background:var(--th-checker);border-bottom:2px solid var(--th-ink)}
.collection-head{padding:14px 16px 12px;border-bottom:2px solid var(--th-ink);display:flex;justify-content:space-between;align-items:center;gap:10px;flex:none}
.collection-head h2{font-family:var(--th-display);font-style:italic;text-transform:uppercase;font-size:23px;margin:0;color:var(--th-ink);line-height:1.1;text-shadow:2px 2px 0 var(--th-yellow)}
.collection-head p{margin:5px 0 0;color:var(--th-muted);font-size:12px;font-weight:800}
body.th-game .collection-panel button,.collection-panel button{clip-path:none;transform:none;box-shadow:none;text-transform:none;letter-spacing:normal;font:inherit;border:2px solid var(--th-ink);color:var(--th-ink);background:var(--th-white);border-radius:4px;cursor:pointer}
body.th-game .collection-panel .collection-close,.collection-close{background:var(--th-yellow);height:36px;width:36px;flex:none;padding:0;font-size:24px;font-weight:900;line-height:1;box-shadow:var(--th-shadow-sm)}
body.th-game .collection-panel .collection-close:hover,.collection-close:hover{background:var(--th-pink-soft)}
.collection-stats{padding:7px 16px;display:flex;flex-wrap:wrap;gap:6px;background:#f1e5d4;flex:none}
.collection-stats>span{display:flex;align-items:center;gap:6px;padding:4px 7px;background:var(--th-white);border:1.5px solid var(--th-ink);font-size:10px;font-weight:900;text-transform:uppercase;color:var(--th-muted)}
.collection-stats>span.is-xp{background:#d9f0e5}.collection-stats>span.is-cash{background:#ffebbc}
.collection-stats b{color:var(--th-ink);font-size:12px;font-weight:900;text-transform:none}
.collection-list{overflow:auto;overscroll-behavior:contain;padding:8px 16px;min-height:0;display:flex;flex-direction:column;gap:6px;scrollbar-width:thin;scrollbar-color:var(--th-pink) var(--th-paper)}
.collection-offer{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px;border:2px solid #d0c0a6;background:#f5ead9;border-radius:5px}
.collection-offer.available{background:var(--th-white);border-color:var(--th-ink);box-shadow:2px 2px 0 #d4c5ab}
.collection-icon{width:40px;height:40px;display:grid;place-items:center;border:1.5px solid #d0c0a6;border-radius:4px;background:#eee4d6;font-size:26px;line-height:1}
.collection-offer.available .collection-icon{border-color:var(--th-ink);background:#d9f0e5}
.collection-title{font-size:14px;font-weight:900;color:var(--th-ink);overflow-wrap:anywhere;line-height:1.2}
.collection-meta{font-size:11px;font-weight:600;color:var(--th-muted);margin-top:3px;line-height:1.3}
.collection-meta.is-commission{color:#a52b62;font-weight:900}
.collection-reward{font-size:13px;color:var(--th-teal-dark);font-weight:900;margin-top:4px;line-height:1.25}
.collection-actions{display:flex;align-items:center;gap:6px}
.collection-qty{display:flex;align-items:center;border:2px solid var(--th-ink);overflow:hidden;background:var(--th-white);border-radius:4px}
body.th-game .collection-qty button,.collection-qty button{height:34px;width:30px;padding:0;border:0;background:#f5e8d5;color:var(--th-ink);font-size:16px;font-weight:900;border-radius:0}
.collection-qty span{min-width:24px;text-align:center;font-weight:900;font-size:12px;border-inline:1px solid #d6c6af}
body.th-game .collection-panel button:disabled,.collection-panel button:disabled{background:#e9dece;color:#756b8c;border-color:#cbbda8;cursor:default;box-shadow:none;opacity:1}
body.th-game .collection-qty button:hover:not(:disabled){background:var(--th-teal)}
body.th-game .collection-panel .collection-action,.collection-action{background:var(--th-yellow);color:var(--th-ink);font-size:12px;min-width:74px;min-height:38px;font-family:var(--th-display);font-style:italic;text-transform:uppercase;font-weight:900;padding:6px 10px;box-shadow:var(--th-shadow-sm);white-space:nowrap}
body.th-game .collection-panel .collection-action:hover:not(:disabled),.collection-action:hover:not(:disabled){background:var(--th-pink-soft)}
.collection-offer:not(.available) .collection-title{color:#736987}
.collection-offer:not(.available) .collection-icon{opacity:.62}
.collection-offer:not(.available) .collection-reward{color:#726b82}
.collection-feedback{position:relative;display:flex;align-items:center;gap:9px;min-height:36px;border-top:2px dashed #cbbfa3;padding:9px 16px;color:var(--th-ink);background:var(--th-paper);font-weight:900;font-size:13px;flex:none}
.collection-feedback:empty{display:none}
.collection-feedback.success{color:var(--th-teal-dark);background:#d9f0e5}
.collection-feedback.success::before{content:"✓";width:24px;height:24px;border:2px solid var(--th-ink);background:var(--th-teal);color:var(--th-ink);display:grid;place-items:center;box-shadow:2px 2px 0 var(--th-ink)}
.collection-feedback.error{color:#9f254c;background:#fce0df}
.collection-empty{color:var(--th-muted);text-align:center;padding:16px 10px}
body.th-game.touch-device .collection-overlay{padding:max(var(--hud-edge),env(safe-area-inset-top)) max(var(--hud-edge),env(safe-area-inset-right)) max(var(--hud-edge),env(safe-area-inset-bottom)) max(var(--hud-edge),env(safe-area-inset-left))}
body.th-game.touch-device .collection-panel{max-height:100%;width:min(590px,100%)}
body.th-game.touch-device .collection-head{padding:var(--hud-pad)}
body.th-game.touch-device .collection-head h2{font-size:20px}
body.th-game.touch-device .collection-head p{font-size:11px;margin-top:2px}
body.th-game.touch-device .collection-panel .collection-close{height:32px;width:32px}
body.th-game.touch-device .collection-stats,body.th-game.touch-device .collection-list,body.th-game.touch-device .collection-feedback{padding:var(--hud-pad);gap:var(--hud-gap)}
body.th-game.touch-device .collection-offer{padding:var(--hud-pad-sm);gap:var(--hud-gap)}
body.th-game.touch-device .collection-stats>span{padding:2px var(--hud-pad-sm)}
body.th-game.touch-device .collection-icon{width:32px;height:32px;font-size:22px}
body.th-game.touch-device .collection-offer{grid-template-columns:32px minmax(0,1fr) auto}
body.th-game.touch-device .collection-panel .collection-action{min-height:34px;font-size:11px;padding:var(--hud-pad-sm)}
body.th-game.touch-device .collection-feedback{min-height:0}
body.th-game.touch-device .collection-reward,body.th-game.touch-device .collection-meta{margin-top:2px}
@media(max-width:480px) and (orientation:portrait){
  body.th-game.touch-device .collection-title{font-size:12px}
  body.th-game.touch-device .collection-panel .collection-actions{gap:3px}
  body.th-game.touch-device .collection-qty button{width:23px}
  body.th-game.touch-device .collection-qty span{min-width:19px}
  body.th-game.touch-device .collection-panel .collection-action{min-width:52px}
}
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
  const setFeedback = (message,error=false,success=false) => { feedback.textContent=message; feedback.classList.toggle("error",error); feedback.classList.toggle("success",success); };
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
    const sinkIds=context.sinkIds??[context.sinkId];
    const collector=sinkIds.some(id=>["museum","researcher","pawn"].includes(id));
    const mechanic=sinkIds.includes("mechanic");
    const sales=sinkIds.some(id=>!["juice","cook","clothes"].includes(id));
    const purchases=sinkIds.includes("clothes");
    for(const [label,val,cls] of [
      ...(collector?[[bagText("collector"),xp.collectorText,"is-xp"]]:[]),
      ...(mechanic?[[bagText("mechanicTrack"),xp.mechanicText,"is-xp"]]:[]),
      ...((sales||purchases)&&Number.isFinite(funds)?[[bagText("cash"),money(funds),"is-cash"]]:[]),
      ...(sales&&Number.isFinite(progress.dailyCap)?[[bagText("dailySales"),money(progress.dailyCash)+"/"+money(progress.dailyCap),""]]:[])
    ]){
      const span=node("span",cls,label);span.append(node("b","",String(val)));stats.append(span);
    }
    stats.hidden=!stats.childElementCount;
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
      if(commission)info.append(node("div","collection-meta is-commission",bagText("commission")+(!first?" · +"+Number(commission.bonusXP||0)+" XP":"")));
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
      const action=node("button","collection-action",bagText(offer.gift?"giftFind":offer.id==="cook"?"cook":buttonText[offer.kind]??"deliver"));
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
      const result=[r.receipt?.output?collectingItemName(r.receipt.output):itemId?collectingItemName(itemId):bagText("success"),amount>0?"+"+money(amount):"",awarded>0?"+"+awarded+" XP":""].filter(Boolean).join(" · ");
      setFeedback(result,false,true);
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
