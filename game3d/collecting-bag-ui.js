import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { bagCapacity, bagSlots, bagStackSize } from "../shared/collecting-bag.js";
import { collectionIds, collectionLevel, collectionLevelFloor, MAX_RANK, nextRotation, rankOf, upgradeCost, upgrades } from "../shared/collection-progression.js";
import { initialCollection,sanitizeCollection,collectionXpValue } from "../shared/collection-state.js";
import { bagText as t, collectingItemName as name } from "./collecting-ui-copy.js";

const ICONS={endurance:"🏃",luck:"🍀",motorhead:"🔧",capacity:"🎒",swimming:"🌊",detection:"🔎"};
const style=`
.collection-overlay{position:fixed;inset:0;z-index:85;background:#030813b8;display:none;align-items:center;justify-content:center;font-family:system-ui,sans-serif;color:#eceef7}
.collection-panel{width:min(780px,94vw);height:min(650px,90vh);display:flex;flex-direction:column;background:linear-gradient(145deg,#142439,#0a1523);border:1px solid #465365;border-radius:17px;box-shadow:0 18px 80px #000a;overflow:hidden}
.collection-head{display:flex;align-items:center;gap:16px;padding:16px 20px 12px}
.collection-head h2{margin:0;font-size:21px;font-weight:900;letter-spacing:0.01em}
.collection-level{flex:1;max-width:250px;margin-left:auto}
.collection-level-label{display:flex;justify-content:space-between;gap:7px;font-size:11px;color:#b2c0d4;font-weight:700}
.collection-meter{background:#26394e;height:5px;border-radius:4px;overflow:hidden;margin-top:5px}
.collection-meter i{display:block;height:100%;background:linear-gradient(90deg,#1fd4b0,#baf5d4)}
.collection-close{background:#ffffff0d;border:1px solid #ffffff20;color:white;border-radius:9px;width:38px;height:38px;font-size:24px;line-height:1;cursor:pointer}
.collection-subhead{padding:0 20px 12px;display:flex;justify-content:space-between;font-size:12px;color:#b0c1d5;gap:8px}
.collection-tabs{display:flex;gap:4px;background:#07111e99;padding:5px 10px;border-block:1px solid #ffffff12}
.collection-tabs button{flex:1;background:transparent;color:#9babc2;border:0;padding:9px 4px;border-radius:8px;cursor:pointer;font-weight:750;font-size:13px}
.collection-tabs button[aria-selected=true]{color:#f1fff9;background:#21534d}
.collection-body{overflow:auto;flex:1;min-height:0;padding:14px 18px;scrollbar-color:#45617a #101c2b}
.collection-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}
.collection-card{border:1px solid #ffffff1c;border-radius:11px;background:#ffffff07;min-height:94px;color:#f1f5fa;padding:9px 5px;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:4px;text-align:center;cursor:pointer;font-size:12px;font-weight:700}
.collection-card[data-selected=true]{border-color:#70eacb;background:#23453f}
.collection-card[data-rarity=rare]{border-color:#b6914c}
.collection-card[data-rarity=uncommon]{border-color:#647eb9}
.collection-card[data-locked=true]{color:#8795a8;background:#0a1420}
.collection-card[data-locked=true] .collection-icon{filter:grayscale(1) brightness(.45);opacity:.8}
.collection-icon{font-size:31px;line-height:1.1}
.collection-label{font-size:11px;line-height:1.2}
.collection-quantity{color:#91e2d4;font-weight:850}
.collection-rare{font-size:10px;color:#a4b4c6}.collection-card[data-rarity=rare] .collection-rare{color:#f2d185}.collection-card[data-rarity=uncommon] .collection-rare{color:#a4c3fa}
.collection-group{margin:12px 0 7px;font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:#b1c5db;display:flex;justify-content:space-between}
.collection-detail{margin-top:12px;border:1px solid #3c4f64;border-radius:11px;padding:12px;background:#152638}
.collection-detail h3{margin:0 0 5px;font-size:16px}
.collection-detail p{margin:5px 0;color:#aebdd1;font-size:12px}
.collection-action,.collection-option{border:1px solid #54a89a;background:#1a6157;color:#fafffd;padding:8px 13px;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer}
.collection-action:disabled,.collection-option:disabled{opacity:.45;cursor:default}
.collection-action.secondary{background:#26374b;border-color:#516278}
.collection-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center}
.collection-upgrade-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.collection-upgrade{background:#ffffff06;border:1px solid #ffffff1d;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:7px}
.collection-upgrade h3{font-size:15px;margin:0;display:flex;justify-content:space-between;align-items:center;gap:4px}
.collection-upgrade h3 small{font-size:11px;color:#8ad9c7}
.collection-effect{font-size:12px;color:#acc2d7}
.collection-effect strong{color:#82e5cb}
.collection-recipe{display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:6px 0;border-top:1px solid #ffffff0e}
.collection-mat{font-size:11px;background:#ffffff0a;border-radius:6px;padding:4px;color:#d3e3e9}
.collection-mat.missing{color:#ffb8a4}
.collection-recipe .collection-action{margin-left:auto}
.collection-panel button.collection-card,.collection-panel button.collection-action,.collection-panel button.collection-option,.collection-panel button.collection-close{clip-path:none;text-transform:none;letter-spacing:0;transform:none;font-family:system-ui,sans-serif}
.collection-panel button.collection-card{background:linear-gradient(145deg,#ffffff08,color-mix(in srgb,var(--item-color,#7894b0) 12%,#122236));border:1px solid #3b4a5c}
.collection-panel button.collection-card[data-rarity=rare]{border-color:#bc9848}
.collection-panel button.collection-card[data-rarity=uncommon]{border-color:#647eb9}
.collection-panel button.collection-card[data-selected=true]{border-color:#65e4cc;box-shadow:inset 0 0 0 1px #65e4cc}
.collection-panel button.collection-card[data-locked=true]{background:#0c1725;border-color:#27384b}
.collection-panel button.collection-card[data-locked=true] .collection-quantity{display:none}
.collection-panel .collection-action{background:#1e655a;border:1px solid #4ca99c}
.collection-panel .collection-action:disabled{background:#26384a;border:1px solid #3b4b5a;color:#a8b2be;opacity:.7}
.collection-empty{min-height:94px;display:grid;place-items:center;border:1px dashed #37485b;border-radius:10px;color:#61768e;font-size:21px;background:#0b152115}
.collection-options{display:flex;gap:4px}.collection-panel .collection-option{padding:5px 8px;flex:1;background:#24364c;border:1px solid #42566b;font-size:11px;color:#bed0e0}
.collection-panel .collection-option[data-current=true]{background:#28574f;border-color:#6ac7b7;color:#e5fff6}
.collection-panel .collection-option[data-ready=true]:not([data-current=true]){border-color:#79af91}
.collection-effect{min-height:32px}.collection-recipe{border:0;min-height:64px;align-content:flex-start;gap:4px}
.collection-recipe .collection-action{width:100%;margin-top:3px}

.collection-status{min-height:27px;padding:5px 18px;font-size:12px;color:#9be2cb;border-top:1px solid #ffffff0d}
.collection-game-button{position:fixed;right:14px;bottom:96px;z-index:60;width:48px;height:48px;border-radius:50%;border:1px solid #ffffff66;background:#0a121dcc;font-size:22px;cursor:pointer}
body.touch-device .collection-panel{width:min(700px,calc(100vw - var(--hud-edge,6px)*2));height:min(650px,calc(100dvh - var(--hud-edge,6px)*2));border-radius:10px}
body.touch-device .collection-head{padding:var(--hud-pad,6px);gap:8px}
body.touch-device .collection-subhead{padding:0 var(--hud-pad,6px) var(--hud-pad-sm,4px)}
body.touch-device .collection-body{padding:var(--hud-pad,6px)}
body.touch-device .collection-tabs{padding:3px;gap:3px}
body.touch-device .collection-tabs button{padding:8px 2px}
body.touch-device .collection-card{min-height:75px;padding:5px}
body.touch-device .collection-icon{font-size:25px}
body.touch-device .collection-grid{grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:5px}
body.touch-device .collection-upgrade-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}body.touch-device .collection-upgrade{padding:var(--hud-pad,6px);gap:5px}body.touch-device .collection-panel .collection-option{min-height:32px}body.touch-device .collection-panel .collection-action{min-height:36px}body.touch-device .collection-empty{min-height:75px}
body.touch-device .collection-status{padding:4px var(--hud-pad,6px);min-height:20px}
@media(max-width:600px){.collection-upgrade-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:470px){.collection-upgrade-grid,body.touch-device .collection-upgrade-grid{grid-template-columns:1fr}.collection-head h2{font-size:17px}.collection-level-label{font-size:10px}.collection-grid{grid-template-columns:repeat(auto-fill,minmax(84px,1fr))}}
`;
const itemMarkup=(id,quantity,selected,locked=false)=>{const item=COLLECTING_ITEMS[id];return `<button class="collection-card" type="button" data-item="${id}" data-selected="${selected}" data-locked="${locked}" data-rarity="${locked?"":item.rarity}" style="--item-color:${item.color??"#7894b0"}" aria-label="${locked?t("unknown"):name(id)}"><div class="collection-icon">${item.icon}</div><span class="collection-label">${locked?"???":name(id)}</span><span class="collection-quantity">${locked?"":quantity>0?"×"+quantity:"✓"}</span><span class="collection-rare">${t(item.rarity)}</span></button>`;};
const displayEffect=(key,rank)=>key==="capacity"?"+"+rank*upgrades[key].step:"+"+Math.round(rank*upgrades[key].step*100)+"%";

export function createCollectingBag({sendAction=()=>false,onOpen=()=>{},onClose=()=>{},canOpen=()=>true,onState=()=>{}}={}) {
  const inventory=new Map(), recipeChoices=new Map();
  let state=initialCollection({}), tab="inventory", selected=null, isOpen=false, pending=null, confirming=false, status="", clockOffset=0, timer=null;
  const styleTag=document.createElement("style");styleTag.textContent=style;document.head.append(styleTag);
  const root=document.createElement("div");root.className="collection-overlay";
  root.innerHTML=`<section class="collection-panel" role="dialog" aria-modal="true" aria-label="${t("bag")}"><header class="collection-head"><h2>🎒 ${t("bag")}</h2><div class="collection-level"><div class="collection-level-label"><span data-level></span><span data-xp></span></div><div class="collection-meter"><i data-meter></i></div></div><button class="collection-close" type="button" aria-label="${t("close")}" data-close>×</button></header><div class="collection-subhead"><span data-slots></span><span data-clock></span></div><nav class="collection-tabs" role="tablist">${["inventory","compendium","upgrades"].map(key=>`<button type="button" role="tab" data-tab="${key}">${t(key)}</button>`).join("")}</nav><div class="collection-body" data-body></div><footer class="collection-status" aria-live="polite" data-status></footer></section>`;
  document.body.append(root);
  const body=root.querySelector("[data-body]");
  const bagButton=document.createElement("button");bagButton.type="button";bagButton.textContent="🎒";bagButton.title=t("bag")+" (B)";bagButton.setAttribute("aria-label",t("bag"));bagButton.className="collection-game-button";document.body.append(bagButton);

  function clock(){const ms=Math.max(0,nextRotation(Date.now()+clockOffset)-(Date.now()+clockOffset));const sec=Math.ceil(ms/1000);root.querySelector("[data-clock]").textContent=t("rotation")+" "+[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,"0")).join(":");}
  function setState(next,time,force=false){
    if(Number.isFinite(time))clockOffset=time-Date.now();
    const parsed=sanitizeCollection(next);
    if(parsed && (force||parsed.revision>=state.revision)){state=parsed;onState(state);}
  }
  function syncInventory(rows=[],next,time){inventory.clear();for(const {itemId,quantity} of rows)if(bagStackSize(itemId)&&Number.isSafeInteger(quantity)&&quantity>0)inventory.set(itemId,quantity);setState(next,time,true);pending=null;confirming=false;if(isOpen)render();}
  function setItemQuantity(id,quantity,next,time){if(bagStackSize(id)&&Number.isSafeInteger(quantity)&&quantity>=0){if(quantity)inventory.set(id,quantity);else inventory.delete(id);}setState(next,time);if(isOpen)render();}
  function receive(message){
    if(message.collection && message.collection.revision>=state.revision){
      if(Array.isArray(message.bagInventory)){inventory.clear();for(const row of message.bagInventory)if(bagStackSize(row.itemId)&&row.quantity>0)inventory.set(row.itemId,row.quantity);}
      setState(message.collection,message.collectionServerTime);
    }
    if(pending?.requestId===message.requestId){pending=null;confirming=false;status=t(message.ok?"success":"failed");}
    if(isOpen)render();
  }
  function renderDetail(){
    if(!selected||!collectionIds.includes(selected))return "";
    const id=selected,n=inventory.get(id)||0,discovered=state.found.includes(id),known=discovered||n>0;
    if(!known)return "";
    const uses=Object.keys(upgrades).filter(key=>upgrades[key].recipes.some(recipe=>Object.hasOwn(recipe,id)));
    const xp=id==="honeycomb"&&!(state.earnedHoney>0)?0:collectionXpValue(id);
    const duplicates=Math.max(0,n-1),bulkXp=id==="honeycomb"?Math.min(duplicates,state.earnedHoney??0)*collectionXpValue(id):duplicates*xp;
    return `<div class="collection-detail"><h3>${COLLECTING_ITEMS[id].icon} ${name(id)} · ×${n}</h3><p>${t("uses")}: ${uses.map(t).join(" · ")||t("noUses")}</p>${n>0?`<div class="collection-actions">${confirming?`<span>${t("last")}</span><button class="collection-action" data-convert="confirm" ${pending?"disabled":""}>${t("confirm")}</button><button class="collection-action secondary" data-cancel>${t("cancel")}</button>`:`<button class="collection-action" data-convert="start" ${pending?"disabled":""}>${t(xp?"convert":"discard")} 1${xp?" · +"+xp+" XP":""}</button>${duplicates>1?`<button class="collection-action secondary" data-convert="duplicates" ${pending?"disabled":""}>${t(bulkXp?"convert":"discard")} ${duplicates}${bulkXp?" · +"+bulkXp+" XP":""}</button>`:""}`}</div>`:""}</div>`;
  }
  function render(){
    const level=collectionLevel(state.xp),floor=collectionLevelFloor(level),next=collectionLevelFloor(level+1);
    root.querySelector("[data-level]").textContent=t("level")+" "+level;
    root.querySelector("[data-xp]").textContent=state.xp+" / "+next+" XP";
    root.querySelector("[data-meter]").style.width=(100*(state.xp-floor)/(next-floor))+"%";
    root.querySelector("[data-slots]").textContent=bagSlots([...inventory].map(([itemId,quantity])=>({itemId,quantity})))+" / "+bagCapacity(state.ranks)+" "+t("slots")+"  ·  "+state.found.length+"/"+collectionIds.length+" "+t("discoveries");
    for(const button of root.querySelectorAll("[data-tab]"))button.setAttribute("aria-selected",String(button.dataset.tab===tab));
    root.querySelector("[data-status]").textContent=pending?t("pending"):status;
    const scroll=body.scrollTop;
    if(tab==="inventory"){
      const ids=collectionIds.filter(id=>inventory.has(id));
      const used=bagSlots([...inventory].map(([itemId,quantity])=>({itemId,quantity})));
      const empty=Math.max(0,bagCapacity(state.ranks)-used);
      const stacks=ids.flatMap(id=>{const size=bagStackSize(id), cards=[];for(let remaining=inventory.get(id);remaining>0&&cards.length<bagCapacity(state.ranks);remaining-=size)cards.push(itemMarkup(id,Math.min(size,remaining),id===selected));return cards;});
      body.innerHTML=`<div class="collection-grid">${stacks.join("")}${Array.from({length:empty},()=>'<div class="collection-empty" aria-hidden="true">+</div>').join("")}</div>`+(!ids.length?`<p>${t("empty")}</p>`:"")+renderDetail();
    } else if(tab==="compendium"){
      const families=[...new Set(collectionIds.map(id=>COLLECTING_ITEMS[id].family))];
      body.innerHTML=families.map(family=>{const ids=collectionIds.filter(id=>COLLECTING_ITEMS[id].family===family);return `<h3 class="collection-group"><span>${t(family)}</span><span>${ids.filter(id=>state.found.includes(id)).length}/${ids.length}</span></h3><div class="collection-grid">${ids.map(id=>itemMarkup(id,inventory.get(id)||0,id===selected,!state.found.includes(id))).join("")}</div>`;}).join("")+renderDetail();
    } else {
      body.innerHTML=`<div class="collection-upgrade-grid">${Object.keys(upgrades).map(key=>{
        const rank=rankOf(state.ranks,key), costs=upgrades[key].recipes.map((_,index)=>upgradeCost(key,rank,index));
        const ready=costs.map(cost=>cost&&Object.entries(cost).every(([id,n])=>(inventory.get(id)||0)>=n));
        const best=ready.indexOf(true), choice=recipeChoices.get(key)??(best>=0?best:0), cost=costs[choice];
        return `<article class="collection-upgrade"><h3><span>${ICONS[key]} ${t(key)}</span><small>${rank}/${MAX_RANK}</small></h3><div class="collection-effect">${t(key+"Effect")} <strong>${displayEffect(key,rank)}${rank<MAX_RANK?" → "+displayEffect(key,rank+1):""}</strong></div><div class="collection-meter"><i style="width:${rank/MAX_RANK*100}%"></i></div>${rank===MAX_RANK?`<div>${t("max")}</div>`:`<div class="collection-options" aria-label="${t("alternatives")}">${costs.map((_,index)=>`<button class="collection-option" data-choose-recipe="${key}" data-recipe="${index}" data-current="${choice===index}" data-ready="${Boolean(ready[index])}" aria-label="${t("recipe")} ${index+1}">${t("recipe")} ${index+1}</button>`).join("")}</div><div class="collection-recipe">${Object.entries(cost).map(([id,n])=>`<span class="collection-mat ${(inventory.get(id)||0)<n?"missing":""}" title="${name(id)}">${COLLECTING_ITEMS[id].icon} ${name(id)} ${inventory.get(id)||0}/${n}</span>`).join("")}<button class="collection-action" data-upgrade="${key}" data-recipe="${choice}" ${!ready[choice]||pending?"disabled":""}>${t(ready[choice]?"unlock":"missing")}</button></div>`}</article>`;
      }).join("")}</div>`;
    }
    body.scrollTop=scroll;clock();
  }
  function submit(request){if(pending)return;const action={...request,revision:state.revision,requestId:crypto.randomUUID()};pending=action;status="";if(!sendAction(action)){pending=null;status=t("failed");}else setTimeout(()=>{if(pending===action){pending=null;status=t("failed");if(isOpen)render();}},7000);if(isOpen)render();}
  function setOpen(open){if(open===isOpen||open&&!canOpen())return;isOpen=open;root.style.display=open?"flex":"none";confirming=false;clearInterval(timer);if(open){onOpen();render();timer=setInterval(clock,1000);root.querySelector("[data-close]").focus({preventScroll:true});}else onClose();}
  root.addEventListener("click",event=>{if(event.target===root||event.target.closest("[data-close]"))return setOpen(false);const btn=event.target.closest("button");if(!btn||btn.disabled)return;const data=btn.dataset;
    if(data.tab){tab=data.tab;selected=null;confirming=false;body.scrollTop=0;render();}
    else if(data.item){selected=data.item;confirming=false;render();body.querySelector(".collection-detail")?.scrollIntoView({block:"nearest",behavior:"instant"});}
    else if("cancel" in data){confirming=false;render();}
    else if(data.convert&&selected){const quantity=inventory.get(selected)||0;if(!quantity)return;if(quantity===1&&data.convert==="start"){confirming=true;render();return;}submit({action:"convert",key:selected,quantity,amount:data.convert==="duplicates"?quantity-1:1,confirm:data.convert==="confirm"});}
    else if(data.chooseRecipe){recipeChoices.set(data.chooseRecipe,Number(data.recipe));render();}
    else if(data.upgrade)submit({action:"upgrade",key:data.upgrade,rank:rankOf(state.ranks,data.upgrade),recipe:Number(data.recipe)});
  });
  bagButton.addEventListener("click",()=>setOpen(!isOpen));
  window.addEventListener("keydown",event=>{if(event.key.toLowerCase()!=="b"||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target?.matches("input,textarea,select,[contenteditable=true]"))return;event.preventDefault();setOpen(!isOpen);});
  return{syncInventory,setItemQuantity,receive,setOpen,close:()=>setOpen(false),get ranks(){return state.ranks;},get open(){return isOpen;},setButtonVisible(visible){if(bagButton.hidden===visible)bagButton.hidden=!visible;}};
}
