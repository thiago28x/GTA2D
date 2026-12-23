import { activateMenuButton, routeMenuKey } from "../game3d/menu-keys.js";
import { garageMessage } from "../shared/garage-messages.js";
import { localizeShopPage, shopText as t, shopLanguage } from "../shared/auto-shop-i18n.js";
import { createPaintPicker } from "../game3d/respray-paint-menu.js";
import { CAMINBRO_RECIPES, CARS as models, liveRecord, isNewItem, DEPARTMENTS, SLOTS, STORAGE_KEY, allowed, caminbroRecipe, cleanPlate, displayOption, install, loadSave, money, quote, sanitize, slotName, stock, visibleOption, visibleSlot } from "./catalog.js";
import { dyno } from "./dyno.js";
import { checkoutDestination, checkoutRetryKey, clearCheckoutRetry, rememberCheckoutOrder, finishCheckoutOrder, currentHeatPack, paymentPollDelay, safeSessionStorage } from "../shared/showroom-client-state.js";
import { customsOrderFingerprint, confirmedCustomsOrder, confirmedCosmeticUnlock, terminalPaymentReceipt, readCustomsPending, saveCustomsPending } from "../shared/customs-client-state.js";
import { Garage } from "./garage.js";
import { afterhoursDecalThumb } from "../cars3d/afterhours-decal-painter.js";

const $=id=>document.getElementById(id);
localizeShopPage(document);
const historyLink = document.querySelector('a[href="/payments.html"]');
if (historyLink) historyLink.search = new URLSearchParams({lang:shopLanguage()}).toString();
const el=(tag,cls,text)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!==undefined)node.textContent=text;
  return node;
};
function button(cls,text){
  const node=el("button",cls,text);node.type="button";return node;
}
function optionCrown(){
  const ns="http://www.w3.org/2000/svg";
  const icon=document.createElementNS(ns,"svg"), mark=document.createElementNS(ns,"path");
  icon.setAttribute("class","premium-crown");
  icon.setAttribute("viewBox","0 0 20 16");
  icon.setAttribute("aria-hidden","true");
  mark.setAttribute("fill","currentColor");
  mark.setAttribute("d","M1 4l5 3 4-6 4 6 5-3-2 8H3zm2 9h14v2H3z");
  icon.append(mark);
  return icon;
}
const copy=setup=>structuredClone(setup);
const live=window.frameElement?.shop;
const CARS=live?models.filter(c=>c.id===live.vehicle.modelId).map(c=>({...c,livePaint:live.vehicle.upgrades?.build?.options?.paint && live.vehicle.upgrades.build.options.paint!=="stock" ? c.color : live.vehicle.paint||c.color})):models;
const liveSave=()=>({
  cash:live.wallet.cash,selected:live.vehicle.modelId,
  cars:{[live.vehicle.modelId]:liveRecord(CARS[0],live.vehicle,live.wallet.owned)}
});
let save=live?liveSave():loadSave({ getItem: key => window.localStorage.getItem(key) });
let previewDraft=null;
let car=CARS.find(c=>c.id===save.selected);
let department=DEPARTMENTS[0];
let slot=department.slots[0];
let garage=null, toastId=0, audio=null, animation=0;
let showingInstalled=false, night=false, lights=true, rendered="";
let purchaseBusy=false, walletRead=0, disposed=false;
const currentSession=()=>!disposed&&(!live||live.isCurrent?.()!==false);
const resultsCache=new Map();
const installed=()=>save.cars[car.id].installed;
// The working build follows the browser session, not the installed-car record.
function startPreview(setup=installed()){
  const intent=copy(setup);
  // A model that doesn't have this slot must not ask another car to remove it.
  for(const {id,options} of SLOTS){
    if(!options.some(o=>o.id!=="stock"&&allowed(car,id,o.id)))delete intent.options[id];
  }
  if(intent.plateText===stock(car).plateText)delete intent.plateText;
  return intent;
}
const editDraft=()=>previewDraft??=startPreview();
function draft(){
  const original=installed();
  if(!previewDraft)return original;
  const options={...original.options,...previewDraft.options};
  return sanitize(car,{
    ...previewDraft,options,
    // Stock colors and untouched plates still belong to the target car.
    baseColor:options.paint==="custom"?previewDraft.baseColor:original.baseColor,
    accentColor:options.accent==="custom"?previewDraft.accentColor:original.accentColor,
    plateText:previewDraft.plateText??original.plateText,
  });
}
const viewed=()=>showingInstalled?installed():draft();
function currentOrder(){
  const order=quote(car,save.cars[car.id],draft());
  order.changes = order.changes.map(change => ({
    ...change, name: t(change.name),
    // User-supplied plate text and other custom field values are kept verbatim.
    label: change.slot ? t(change.label) : change.label,
    before: change.slot ? t(change.before) : change.before,
  }));
  if(live){
    order.unlocks=[];
    for(const change of order.changes){
      const item=change.slot+":"+order.setup.options[change.slot];
      if(live.wallet.prices[item] && !live.wallet.owned.includes(item)){
        change.heat=live.wallet.prices[item];
        order.unlocks.push({item,label:change.label,heat:change.heat});
      }
    }
    order.previewOnly=false;
  }
  return order;
}

function buildCost(order){
  const heat=order.unlocks?.reduce((sum,item)=>sum+item.heat,0);
  return (heat?heat+" Heat + ":"")+money(order.total);
}

function requestExit(){
  if($("leaveDialog").open)return;
  if(purchaseBusy||startingCheckout){
    alertStatus("Please wait for the purchase to finish.");
    return;
  }
  const count=currentOrder().changes.length;
  if(!count)return live.close();
  $("leaveSummary").textContent=t(count===1
    ? "You have {count} uninstalled change on {car}. Leaving clears this preview. Your installed parts and permanent unlocks stay yours."
    : "You have {count} uninstalled changes on {car}. Leaving clears this preview. Your installed parts and permanent unlocks stay yours.",
    {count, car: car.name});
  $("leaveDialog").showModal();
}
$("keepEditing").onclick=()=>$("leaveDialog").close();
$("leaveShop").onclick=()=>{
  previewDraft=null;
  live.close();
};
window.addEventListener("beforeunload",event=>{
  if(!previewDraft || !currentOrder().changes.length)return;
  event.preventDefault();
  event.returnValue=true;
});

let compareAngle="wrap", comparisonFrame;
function compareImages(){
  cancelAnimationFrame(comparisonFrame);
  comparisonFrame=requestAnimationFrame(()=>{
    if(!$("compareDialog").open || !garage)return;
    try{
      garage.compare(car,installed(),draft(),compareAngle,$("beforeCar"),$("afterCar"));
    }catch(error){
      console.error(error);
      $("compareImages").hidden=$("compareViews").hidden=true;
    }
  });
}
$("compareViews").onclick=event=>{
  const view=event.target.closest("[data-angle]");
  if(!view)return;
  compareAngle=view.dataset.angle;
  for(const b of $("compareViews").children)b.setAttribute("aria-pressed",String(b===view));
  compareImages();
};
$("compareBuild").onclick=()=>{
  const order=currentOrder(), before=readout(installed()), after=readout(order.setup);
  $("compareTitle").textContent=car.name;
  $("compareCost").textContent=order.previewOnly?t("Premium preview only"):t("Build total · {cost}", {cost:buildCost(order)});
  const rows=$("differences");
  rows.replaceChildren();
  function row(name,oldValue,newValue){
    const tr=el("tr",oldValue!==newValue?"changed":"");
    tr.append(el("th","",name),el("td","",oldValue||"—"),el("td","",newValue||"—"));
    rows.append(tr);
  }
  for(const change of order.changes)row(change.name,change.before,change.label);
  for(const [key,label,places,unit] of [
    ["top","Top speed",0," mph"],["t60","0–60 mph",2," s"],["quarter","¼ mile",2," s"],
    ["braking","60–0 brake",1," m"],["grip","Corner grip",0,""],["hp","Durability",0," HP"],
  ]){
    const format=value=>value==null?"—":dec(value,places)+unit;
    row(t(label),format(before[key]),format(after[key]));
  }
  $("compareImages").hidden=$("compareViews").hidden=!garage;
  $("compareDialog").showModal();
  $("compareDialog").scrollTop=0;
  if(garage){
    garage.onArtReady=compareImages;
    $("compareViews").querySelector('[data-angle="'+compareAngle+'"]').click();
  }
};
$("backToBuild").onclick=()=>$("compareDialog").close();
$("compareDialog").onclose=()=>{
  if(garage)garage.onArtReady=null;
  for(const canvas of [$("beforeCar"),$("afterCar")])canvas.width=canvas.height=0;
};
window.addEventListener("resize",()=>{if($("compareDialog").open)compareImages();});

function persist(){
  if(live)return;
  try { localStorage.setItem(STORAGE_KEY,JSON.stringify(save)); }
  catch { alertStatus("Local saving unavailable. This session still works."); }
}
function alertStatus(text){
  const toast=$("toast");clearTimeout(toastId);toast.hidden=false;toast.textContent=t(text);
  toastId=setTimeout(()=>{toast.hidden=true;},4200);
}
function roster(){
  $("rosterCount").textContent = CARS.length===1?t("1 CAR"):t("{count} CARS", {count:CARS.length});
  $("roster").replaceChildren(...CARS.map((c,index)=>{
    const b=button("car-row"+(car===c?" active":""));
    b.dataset.car=c.id;b.style.setProperty("--car",c.color);
    b.setAttribute("aria-pressed",String(car===c));
    const content=el("span");content.append(el("strong","",c.name),el("small","",t(c.role).toUpperCase()));
    const marker=c.premiumOnly?optionCrown():el("i","sw");
    if(c.premiumOnly){
      marker.style.color="#ffcf78";
      content.lastElementChild.textContent+=" · PREMIUM";
    }
    b.append(el("span","index",String(index+1).padStart(2,"0")),content,marker);
    return b;
  }));
}
function hasNewParts(slot){
  return slot.options.some(o=>allowed(car,slot.id,o.id)&&isNewItem(slot.id,o.id));
}
function browse(){
  $("departments").replaceChildren(...DEPARTMENTS.map(d=>{
    const b=button(d===department?"active":"");b.dataset.department=d.id;
    b.setAttribute("aria-pressed",String(d===department));
    b.append(el("span","",d.badge),document.createTextNode(t(d.name)));
    if(d.slots.some(hasNewParts))b.append(el("b","badge-new",t("NEW")));
    return b;
  }));
  $("departmentDesc").textContent=t(department.detail);
  updateSlots();
}
function updateSlots(){
  const selected=document.activeElement?.dataset.slot, setup=draft(), original=installed();
  $("slots").replaceChildren(...department.slots.filter(s=>visibleSlot(car,s.id)).map(s=>{
    const b=button("slot"+(s===slot?" active":"")+(setup.options[s.id]!==original.options[s.id]?" pending":""),t(slotName(car,s.id)));
    if(hasNewParts(s))b.append(el("b","badge-new",t("NEW")));
    b.dataset.slot=s.id;b.setAttribute("aria-pressed",String(s===slot));return b;
  }));
  if(selected)$("slots").querySelector('[data-slot="'+selected+'"]')?.focus();
}
function showParts(resetScroll=false){
  const target=$("chooser"), scroll=target.scrollTop, focused=document.activeElement?.dataset.option;
  const s=draft();
  const options=slot.options.filter(o=>visibleOption(car,slot.id,o.id));
  const title=el("div","chooser-heading");title.append(el("strong","",t(slotName(car,slot.id))),el("small","",t("{count} OPTIONS", {count:options.length})));
  const parts=options.map(option=>{
    const o=displayOption(car,slot.id,option);
    const b=button("part"+(s.options[slot.id]===o.id?" active":""));b.dataset.option=o.id;
    const compatible=allowed(car,slot.id,o.id), owned=save.cars[car.id].owned[slot.id].includes(o.id), isInstalled=installed().options[slot.id]===o.id;
    b.disabled=!compatible;b.setAttribute("aria-pressed",String(s.options[slot.id]===o.id));
    const name=el("span","part-title");
    if(o.color){const sw=el("i",o.swatch?"effect-swatch":"");sw.style.background=o.swatch??o.color;name.append(sw);}
    if(o.sprite) name.append(afterhoursDecalThumb(o.sprite,"pixel-decal-thumb"));
    name.append(document.createTextNode(t(o.label)));
    if(isNewItem(slot.id,o.id))name.append(el("span","badge-new",t("NEW")));
    const acquired=owned && o.id!=="stock" && (o.premium || o.price>0);
    if(isInstalled && acquired)name.append(el("span","badge-installed",t("INSTALLED")));
    const price=el("span","price"+(o.premium?" premium":"")+(isInstalled?" installed":"")+(!compatible?" locked":""),
      !compatible?t("LOWRIDER ONLY"):o.previewOnly&&!live?t("PREMIUM PREVIEW"):acquired?t("✓ OWNED"):isInstalled?t("✓ INSTALLED"):owned?t("FREE"):o.premium?live.wallet.prices[slot.id+":"+o.id]+" HEAT":o.price?money(o.price):t("FREE"));
    if(acquired){
      price.classList.add("owned");
      price.title=t(o.premium?"Unlocked for all compatible cars":"Owned on this car");
    }else if(o.premium)price.prepend(optionCrown());
    b.append(name,price,el("span","part-desc",t(o.desc)));return b;
  });
  target.replaceChildren(title,...parts);
  if(slot.id==="paint"&&s.options.paint==="custom")addField("Custom paint mix","color","baseColor",s.baseColor);
  if(slot.id==="accent"&&s.options.accent==="custom")addField(car.id === "elCamino" ? "Custom stripe color" : "Custom accent","color","accentColor",s.accentColor);
  if(slot.id==="vinyl"&&["checker","afterhours"].includes(s.options.vinyl))addField("Race number","number","number",s.number);
  if(slot.id==="plate")addField("Vanity lettering","text","plateText",s.plateText);
  target.scrollTop=resetScroll?0:scroll;
  if(focused)target.querySelector('[data-option="'+focused+'"]')?.focus({preventScroll:true});
}
function addField(label,type,key,value){
  label = t(label);
  const form=el("div","part-fields"), l=el("label","",label), input=type==="color" ? createPaintPicker(document,{color:value,label}) : el("input");
  input.type=type;input.id="detail-"+key;input.value=value;
  if(type==="number"){input.min=0;input.max=99;input.step=1;}
  if(type==="text"){input.maxLength=8;input.autocomplete="off";}
  input.addEventListener("input",()=>{
    const intent=editDraft();
    intent[key]=type==="number"?Math.max(0,Math.min(99,input.valueAsNumber||0)):type==="text"?cleanPlate(input.value):input.value;
    if(type==="text")input.value=intent[key];
    showingInstalled=false;queuePreview();
  });
  l.append(input);form.append(l);$("chooser").append(form);
}

function readout(setup){
  const key=car.id+JSON.stringify(setup.options);
  if(!resultsCache.has(key)){
    if(resultsCache.size>=80)resultsCache.delete(resultsCache.keys().next().value);
    resultsCache.set(key,dyno(car,setup));
  }
  return resultsCache.get(key);
}
const dec=(n,d)=>n===null?"—":n.toFixed(d);
function metrics(){
  const r=readout(viewed()), base=readout(stock(car));
  const specs=[
    ["TOP SPEED",r.top," mph",base.top,0,1],
    ["0–60 MPH",r.t60," s",base.t60,2,-1],
    ["¼ MILE",r.quarter," s",base.quarter,2,-1],
    ["60–0 BRAKE",r.braking," m",base.braking,1,-1],
    ["CORNER GRIP",r.grip,"",base.grip,0,1],
    ["DURABILITY",r.hp," HP",base.hp,0,1],
  ];
  $("stats").replaceChildren(...specs.map(([label,value,unit,baseline,places,sign])=>{
    const d=value!==null&&baseline!==null?Number((value-baseline).toFixed(places)):0;
    const tile=el("div","metric");tile.append(el("small","",t(label)),el("strong","",dec(value,places)+(value!==null?unit:"")),
      el("em",d*sign>0?"good":d*sign<0?"bad":"",d?(d>0?"+":"−")+Math.abs(d).toFixed(places):t("Factory match")));
    return tile;
  }));
}
function updateAll(){
  const i=CARS.indexOf(car);
  $("bay").textContent=t("BAY / {number}", {number:String(i+1).padStart(2,"0")});
  $("carName").textContent=car.name;
  $("carRole").textContent=t(car.role).toUpperCase()+"  /  "+(car.premiumOnly?t("PREMIUM ONLY"):t("{price} FACTORY", {price:money(car.base.price)}));
  const q=currentOrder();
  $("cash").textContent=money(save.cash);
  $("cartCount").textContent=q.changes.length?t(q.changes.length===1?"{count} PENDING CHANGE":"{count} PENDING CHANGES", {count:q.changes.length}):t("NO CHANGES");
  $("total").textContent=buildCost(q);
  $("compareBuild").disabled=!q.changes.length;
  $("discard").disabled=!previewDraft;
  const unlock=q.unlocks?.[0];
  if(live)$("heat").textContent=live.wallet.balance+" HEAT +";
  $("checkout").disabled=car.premiumOnly||(!unlock&&(q.previewOnly||!q.changes.length||q.total>save.cash));
  $("checkout").firstChild.textContent=unlock
    ? (live.wallet.balance<unlock.heat?t("Get Heat"):t("Unlock for {heat} Heat", {heat:unlock.heat}))+" · "+unlock.label+" "
    : t(car.premiumOnly?"Premium car · preview only":q.previewOnly?"Premium preview only":q.total>save.cash?"Not enough shop credits":q.changes.length?"Install on this car":"Installed")+" ";
  $("previewState").textContent=t(showingInstalled||!q.changes.length?(car.premiumOnly?"FACTORY PREVIEW":"INSTALLED BUILD"):"UNINSTALLED PREVIEW");
  if(car.id==="elCamino"){
    const shown=JSON.stringify(viewed());
    for(const b of $("recipeButtons").children){
      b.setAttribute("aria-pressed",String(shown===JSON.stringify(caminbroRecipe(car,b.dataset.recipe))));
    }
  }
  $("compare").setAttribute("aria-pressed",String(showingInstalled));
  $("compare").textContent=t(showingInstalled?"Show preview":car.premiumOnly?"Show factory":"Show installed");
  $("bounce").hidden=viewed().options.hydraulics!=="low";
  const key=car.id+JSON.stringify(viewed());
  if(garage&&rendered!==key){rendered=key;garage.setCar(car,viewed());}
  metrics();
}
let queued=0;
function queuePreview(){
  cancelAnimationFrame(queued);
  queued=requestAnimationFrame(()=>{try { updateAll(); } catch(err){showRenderError(err);}});
}
function showRecipes() {
  const panel=$("recipes");
  panel.hidden=car.id!=="elCamino";
  if(panel.hidden)return;
  $("recipeButtons").replaceChildren(...CAMINBRO_RECIPES.map(recipe=>{
    const b=button("outline",recipe.name);
    b.dataset.recipe=recipe.id;
    const swatch=el("i");swatch.setAttribute("aria-hidden","true");
    swatch.style.background="linear-gradient(135deg,"+recipe.colors[0]+" 50%,"+recipe.colors[1]+" 50%)";
    b.prepend(swatch);
    return b;
  }));
}
$("recipeButtons").addEventListener("click",e=>{
  const setup=caminbroRecipe(car,e.target.closest("[data-recipe]")?.dataset.recipe);
  if(!setup)return;
  previewDraft=startPreview(setup);
  showingInstalled=false;
  showParts();updateSlots();queuePreview();
});
function selectCar(c){
  car=c;save.selected=c.id;showingInstalled=false;persist();
  if(!visibleSlot(car,slot.id))slot=department.slots[0];
  roster();showRecipes();updateSlots();showParts(true);queuePreview();
}
$("roster").addEventListener("click",e=>{
  const c=CARS.find(c=>c.id===e.target.closest("[data-car]")?.dataset.car);
  if(c)selectCar(c);
});
$("departments").addEventListener("click",e=>{
  const d=DEPARTMENTS.find(x=>x.id===e.target.closest("[data-department]")?.dataset.department);
  if(d){department=d;slot=d.slots[0];browse();showParts(true);$("departments").querySelector(".active").focus();}
});
$("slots").addEventListener("click",e=>{
  const s=department.slots.find(x=>x.id===e.target.closest("[data-slot]")?.dataset.slot);
  if(s){
    slot=s;updateSlots();showParts(true);
    if(slot.id==="vinyl") document.querySelector('[data-view="wrap"]')?.click();
    if(slot.id==="decal") document.querySelector('[data-view="side"]')?.click();
    if(slot.id==="neon") document.querySelector('[data-view="glow"]')?.click();
  }
});
$("chooser").addEventListener("click",e=>{
  const id=e.target.closest("[data-option]")?.dataset.option;
  if(!allowed(car,slot.id,id))return;
  editDraft().options[slot.id]=id;showingInstalled=false;
  updateSlots();showParts();queuePreview();
});
$("compare").addEventListener("click",()=>{showingInstalled=!showingInstalled;queuePreview();});
$("blackout").addEventListener("click",()=>{night=!night;$("blackout").setAttribute("aria-pressed",String(night));garage?.setLights(night,lights);});
$("lights").addEventListener("click",()=>{lights=!lights;$("lights").setAttribute("aria-pressed",String(lights));garage?.setLights(night,lights);});
$("bounce").addEventListener("click",()=>garage?.bounce());
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{
  document.querySelectorAll("[data-view]").forEach(x=>x.classList.toggle("active",x===b));garage?.angle(b.dataset.view);
}));
$("discard").addEventListener("click",()=>{
  previewDraft=null;showingInstalled=false;showParts();updateSlots();queuePreview();alertStatus("Preview discarded. Installed parts kept.");
});
$("checkout").addEventListener("click",()=>{
  const order=currentOrder();
  if(order.unlocks?.length){
    const {item,label,heat}=order.unlocks[0];
    if(heat>live.wallet.balance){showPacks();return;}
    $("unlockName").textContent=label;
    $("unlockCost").textContent=t("{heat} Heat • {remaining} remaining", {heat,remaining:live.wallet.balance-heat});
    $("unlockDialog").showModal();
    $("unlockItem").onclick=async()=>{
      if(purchaseBusy||!currentSession())return;
      if(!confirmedCosmeticUnlock(currentOrder(),item,heat,live.wallet.balance)){$("unlockDialog").close();alertStatus(garageMessage("PRICE_CHANGED"));return;}
      purchaseBusy=true;walletRead++;$("unlockItem").disabled=true;
      try{
        const result=await live.api("/api/shop/buy",{method:"POST",body:JSON.stringify({itemId:item,expectedHeat:heat})});
        if(!currentSession())return;
        live.wallet.balance=result.balance;
        if(!live.wallet.owned.includes(item))live.wallet.owned.push(item);
        save=liveSave();
        showParts();
        alertStatus(t("✓ {item} owned on all compatible cars. Install to apply it here.", {item:label}));
      }catch(error){alertStatus(garageMessage(error.code));}
      finally{
        purchaseBusy=false;$("unlockItem").disabled=false;
        $("unlockDialog").close();
        updateAll();
      }
    };
    return;
  }
  if(order.previewOnly || !order.changes.length || order.total>save.cash)return;
  $("order").replaceChildren(...order.changes.map(c=>{
    const r=el("div","order-row"), left=el("div");
    left.append(el("small","",c.name),el("strong","",c.label));
    r.append(left,el("span","order-price",c.price?money(c.price):t("No charge")));return r;
  }));
  $("installScope").textContent=t("Apply these changes to {car} only.", {car:car.name})+(live?" "+t("Installation uses in-game cash. Already unlocked cosmetics cost no extra Heat."):"");
  confirmedOrder=orderFingerprint(order);
  $("orderTotal").textContent=money(order.total);
  $("installDialog").showModal();
});
let pendingInstall,confirmedOrder;
function orderFingerprint(order){return customsOrderFingerprint(live?.vehicle.id??car.id,order);}
$("install").addEventListener("click",async ()=>{
  if(purchaseBusy||!currentSession())return;
  const order=currentOrder(), fingerprint=orderFingerprint(order);
  if(!confirmedCustomsOrder(live?.vehicle.id??car.id,order,confirmedOrder,save.cash)){$("installDialog").close();alertStatus(garageMessage("PRICE_CHANGED"));return;}
  if(live){
    if(pendingInstall?.fingerprint!==fingerprint)pendingInstall={fingerprint,key:crypto.randomUUID()};
    purchaseBusy=true;walletRead++;$("install").disabled=true;
    try{
      const result=await live.install(order.setup,order.total,pendingInstall.key);
      if(!currentSession())return;
      if(result.vehicle?.id!==live.vehicle.id||result.vehicle?.modelId!==live.vehicle.modelId)throw Object.assign(Error("Vehicle changed"),{code:"UNKNOWN"});
      pendingInstall=null;
      live.vehicle=result.vehicle;
      live.wallet.cash=result.money;
      save=liveSave();
      previewDraft=null;
      showingInstalled=false;
      showParts();updateSlots();queuePreview();
      alertStatus(t("Build installed")+" • "+money(order.total));
    }catch(e){
      if(e.status<500)pendingInstall=null;
      alertStatus(garageMessage(e.code));
    }finally{
      purchaseBusy=false;$("installDialog").close();
      $("install").disabled=false;
    }
    return;
  }
  const result=install(save,car,draft());
  if(!result.ok){alertStatus(result.reason);return;}
  showingInstalled=false;persist();
  $("installDialog").close();showParts();updateSlots();queuePreview();
  alertStatus(t("Build installed")+" · "+(result.total?money(result.total):t("no charge")));
});
$("settings").addEventListener("click",()=>{
  if(live){requestExit();return;}
  $("confirmReset").checked=false;$("resetGarage").disabled=true;$("settingsDialog").showModal();
});
$("confirmReset").addEventListener("change",()=>{$("resetGarage").disabled=!$("confirmReset").checked;});
$("resetGarage").addEventListener("click",()=>{
  if(!$("confirmReset").checked)return;
  try {localStorage.removeItem(STORAGE_KEY);}catch{}
  save=loadSave({getItem:()=>null});previewDraft=null;
  $("settingsDialog").close();selectCar(CARS[0]);alertStatus("Garage reset to factory.");
});
const horns={
  stock:[[315,0,.30],[401,0,.30]], euro:[[485,0,.12],[576,0,.12],[485,.185,.12],[576,.185,.12]],
  freight:[[112,0,.55],[146,0,.55]], arcade:[[523,0,.11],[659,.11,.11],[784,.22,.12],[1046,.34,.26]],
  synth:[[196,0,.60],[294,.06,.49],[392,.12,.46],[587,.25,.35]],
};
$("horn").addEventListener("click",async()=>{
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    audio??=new Audio();
    await audio.resume();
    for(const [freq,start,len] of horns[viewed().options.horn]){
      const osc=audio.createOscillator(),vol=audio.createGain(),t=audio.currentTime+start;
      osc.type=viewed().options.horn==="arcade"?"square":"triangle";osc.frequency.value=freq;
      vol.gain.setValueAtTime(.001,t);vol.gain.exponentialRampToValueAtTime(.045,t+.035);
      vol.gain.exponentialRampToValueAtTime(.001,t+len);
      osc.connect(vol).connect(audio.destination);osc.start(t);osc.stop(t+len+.004);
    }
  }catch{alertStatus("Audio is unavailable in this browser.");}
});

function resultGrid(r,base){
  const blocks=[["0–60 MPH",dec(r.t60,2)+" s",dec(base.t60,2)+" s"],["¼ MILE",dec(r.quarter,2)+" s",dec(base.quarter,2)+" s"],
    ["TRAP SPEED",dec(r.trap,0)+" mph",dec(base.trap,0)+" mph"]];
  $("dynoResults").replaceChildren(...blocks.map(([name,value,stockVal])=>{
    const d=el("div");d.append(el("small","",t(name)),el("strong","",value),el("small","",t("{value} factory", {value:stockVal})));return d;
  }));
}
function sample(trace,t){
  const i=Math.min(trace.length-1,Math.floor(t*10)),a=trace[i],b=trace[i+1]??a;
  const k=b.t===a.t?0:Math.max(0,Math.min(1,(t-a.t)/(b.t-a.t)));
  return {distance:a.distance+(b.distance-a.distance)*k,speed:a.speed+(b.speed-a.speed)*k,gear:a.gear};
}
function drawRun(r,base,time){
  const a=sample(r.trace,time),b=sample(base.trace,time);
  $("dynoRead").querySelector("b").textContent=Math.round(a.speed);
  $("dynoRead").querySelector("span").textContent=t("{time} s · GEAR {gear}", {time:time.toFixed(2),gear:a.gear});
  $("trackCar").style.left=Math.min(95,a.distance/402.336*95)+"%";
  $("stockCar").style.left=Math.min(95,b.distance/402.336*95)+"%";
}
$("openDyno").addEventListener("click",()=>{
  const r=readout(viewed()),base=readout(stock(car));
  $("dynoResults").replaceChildren();
  drawRun(r,base,0);$("dynoDialog").showModal();
});
$("runDyno").addEventListener("click",()=>{
  cancelAnimationFrame(animation);
  const r=readout(viewed()),base=readout(stock(car)),duration=Math.max(r.quarter??r.trace.at(-1).t,base.quarter??base.trace.at(-1).t);
  const timer=performance.now();
  $("runDyno").textContent=t("Running…");$("runDyno").disabled=true;
  $("dynoResults").replaceChildren();
  const tick=now=>{
    const time=Math.min(duration,(now-timer)/1000*3.5);
    drawRun(r,base,time);
    if(time<duration)animation=requestAnimationFrame(tick);
    else{resultGrid(r,base);$("runDyno").disabled=false;$("runDyno").textContent=t("Run again");}
  };
  animation=requestAnimationFrame(tick);
});
$("dynoDialog").addEventListener("close",()=>{
  cancelAnimationFrame(animation);$("runDyno").textContent=t("Run test");$("runDyno").disabled=false;
});

function showRenderError(e){
  console.error(e);
  garage?.dispose?.();garage=null;$("renderError").hidden=false;updateAll();
}
let poll,checkoutTab,startingCheckout=false,paymentRead=false;
const checkoutStorage=safeSessionStorage();
let pendingOrder=readCustomsPending(live?.accountId,checkoutStorage);
const retryKeys=new Map();
function paymentTimer(){
  clearTimeout(poll);
  if(pendingOrder&&!disposed) poll=setTimeout(()=>{if(!document.hidden)checkPayment();else paymentTimer();},paymentPollDelay(Date.now(),pendingOrder.since));
}
async function checkPayment(){
  const order=pendingOrder;
  if(!order||paymentRead||!currentSession())return;
  paymentRead=true;
  try{
    const {payments}=await live.api("/api/shop/payments?order="+encodeURIComponent(order.id));
    if(!currentSession()||pendingOrder!==order)return;
    const receipt=terminalPaymentReceipt(payments,order.id);
    if(!receipt)return;
    finishCheckoutOrder(order.id,receipt.status);
    clearCheckoutRetry(live.accountId,order.heat,order.key,retryKeys);
    pendingOrder=null;saveCustomsPending(live.accountId,checkoutStorage,null);
    $("heatStatus").textContent=receipt.status==="paid" ? t("Payment confirmed • {heat} Heat added.", {heat:receipt.heat})
      : t("Checkout updated. See payment history for details.");
    await refreshWallet();
    if($("heatDialog").open) renderPacks(false);
  }catch{
    if(currentSession())$("heatStatus").textContent=t("Unable to check payment. Check payment history before trying again.");
  }finally{paymentRead=false;paymentTimer();}
}
async function refreshWallet(){
  if(!currentSession()||purchaseBusy)return;
  const request=++walletRead;
  try{
    const wallet=await live.api("/api/shop/wallet");
    if(!currentSession()||request!==walletRead||purchaseBusy)return;
    live.wallet=wallet;
    save=liveSave();
    $("heatBalance").textContent=wallet.balance+" Heat";
    showParts();updateAll();
  }catch(error){if(currentSession()&&request===walletRead)alertStatus(garageMessage(error.code));}
}
function renderPacks(status=true){
  $("heatBalance").textContent=live.wallet.balance+" Heat";
  if(status)$("heatStatus").textContent=t(pendingOrder?"Awaiting confirmation. Check payment history before trying again.":live.wallet.checkoutEnabled?"Stripe card checkout opens in a new tab. Prices in USD.":"Card checkout is currently unavailable.");
  $("packs").replaceChildren(...live.wallet.packs.map(pack=>{
    const {heat,cents}=pack;
    const b=button("outline",heat+" Heat  ·  US"+(cents/100).toLocaleString("en-US",{style:"currency",currency:"USD"}));
    b.disabled=!live.wallet.checkoutEnabled||!live.accountId||startingCheckout||!!pendingOrder;
    b.onclick=async()=>{
      if(startingCheckout||pendingOrder||!currentSession()||!live.accountId)return;
      if(!live.wallet.checkoutEnabled||!currentHeatPack(pack,live.wallet.packs)){renderPacks();alertStatus(garageMessage("PRICE_CHANGED"));return;}
      const tab=window.open("about:blank","_blank");
      if(!tab){$("heatStatus").textContent=t("Allow pop-ups to open Stripe.");return;}
      checkoutTab=tab;tab.opener=null;startingCheckout=true;renderPacks(false);
      try{
        const key=checkoutRetryKey(live.accountId,heat,retryKeys);
        const result=await live.api("/api/shop/checkout",{method:"POST",body:JSON.stringify({heat,expectedCents:cents,idempotencyKey:key})});
        const destination=checkoutDestination(result);
        if(!currentSession()){tab.close();return;}
        pendingOrder={id:result.orderId,heat,key,since:Date.now()};
        rememberCheckoutOrder(result.orderId,{accountId:live.accountId,heat,key});
        saveCustomsPending(live.accountId,checkoutStorage,pendingOrder);
        if(!tab.closed)tab.location.replace(destination.href);
        $("heatStatus").textContent=t("Waiting for payment confirmation…");
        paymentTimer();
      }catch(error){
        tab.close();
        if(currentSession())$("heatStatus").textContent=t(garageMessage(error.code));
        if(error.code==="PRICE_CHANGED"){await refreshWallet();}
        // Keep the exact retry key on ambiguous failures. A receipt determines terminal state.
      }finally{startingCheckout=false;if(currentSession()&&$("heatDialog").open)renderPacks(false);}
    };
    return b;
  }));
}
function showPacks(){
  if(!currentSession())return;
  renderPacks();
  if(!$("heatDialog").open)$("heatDialog").showModal();
  if(pendingOrder)checkPayment();
}
function disposeShop(){
  if(disposed)return;
  disposed=true;
  clearTimeout(poll);clearTimeout(toastId);cancelAnimationFrame(animation);cancelAnimationFrame(queued);
  if(startingCheckout&&!pendingOrder)checkoutTab?.close();
  audio?.close().catch(()=>{});
  garage?.dispose?.();garage=null;
}
window.addEventListener("pagehide",event=>{if(!event.persisted)disposeShop();});

if(live){
  document.body.classList.add("live");
  document.querySelector(".mark").removeAttribute("href");
  document.querySelector(".brand small").textContent=t("TURBO VICE • CUSTOMS");
  document.querySelector(".wallet small").textContent=t("CASH");
  const heat=button("outline");heat.id="heat";heat.onclick=showPacks;
  document.querySelector(".shop-state").replaceWith(heat);
  $("settings").textContent="×";$("settings").title=t("Exit shop");
  $("settings").setAttribute("aria-label",t("Exit shop"));
  live.requestExit=requestExit;
  live.dispose=disposeShop;
  window.addEventListener("focus",()=>{refreshWallet();if(pendingOrder)checkPayment();});
  if(pendingOrder)checkPayment();
}
// Native dialogs are top-layer surfaces. Only explicitly designated actions
// can be confirmed with E; never choose a Heat pack or reset the garage.
const dialogConfirm = {installDialog: "install", unlockDialog: "unlockItem", dynoDialog: "runDyno"};
const dialogBusy = {installDialog: "install", unlockDialog: "unlockItem"};
for (const [dialog, control] of Object.entries(dialogBusy)) {
  $(dialog).addEventListener("cancel", event => { if ($(control).disabled) event.preventDefault(); });
}
window.addEventListener("keydown", event => {
  if (!["e", "escape"].includes(event.key.toLowerCase())) return;
  const activeDialog = document.activeElement?.closest("dialog[open]") ?? document.querySelector("dialog[open]");
  const actionId = activeDialog ? dialogConfirm[activeDialog.id] : null;
  const busyId = activeDialog ? dialogBusy[activeDialog.id] : null;
  routeMenuKey(event, activeDialog ? [{
    open: () => true,
    close: () => { if (!busyId || !$(busyId).disabled) activeDialog.close(); },
    confirm: () => { if (actionId) activateMenuButton($(actionId)); },
  }] : [{open: () => Boolean(live), close: requestExit, confirm: () => activateMenuButton($("checkout"))}]);
}, true);
roster();browse();showRecipes();showParts(true);
try {garage=new Garage($("garage"));updateAll();}
catch(e){showRenderError(e);}
