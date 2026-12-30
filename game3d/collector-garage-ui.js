// Browser handoffs are only hints. Resolve them against the signed-in player's
// current server-side receipt and the actual authored garage before navigation.
import { seasonalCarOffer } from "../shared/seasonal-car-offers.js";
import { entryUrl } from "../shared/entry-i18n.js";
import { isFeatureEnabled } from "../shared/platform-runtime.js";
import { gamePage } from "./mobile-orientation.js";

const REGION="vice-key-1", MAX_HINT_AGE=7*86400_000;
export function readCollectorHint(storage,key,now=Date.now()){
  try{
    const raw=JSON.parse(storage.getItem(key) || "null");
    return raw && seasonalCarOffer(raw.sku) && Number.isFinite(raw.at) &&
      raw.at<=now+60_000 && raw.at>=now-MAX_HINT_AGE ? {sku:raw.sku,at:raw.at} : null;
  }catch{return null}
}
export function createCollectorGarageUI({apiUrl,getToken,userId,getRegion,getGarage,onWaypoint,notify,t,getLang,onBalance}) {
  const panel=document.getElementById("collectorGaragePanel"),rows=document.getElementById("collectorGarageRows"),
    status=document.getElementById("collectorGarageStatus"),link=document.getElementById("gameShowroomLink");
  const key=prefix=>prefix+":"+userId;
  const deliveryKey=key("tv-seasonal-delivery"),receiptKey=key("tv-seasonal-receipt");
  let current=null,inFlight=null,wrongIslandNotice=null;
  const translated=(text)=>t(text);
  const showroomUrl=sku=>entryUrl("/showroom.html?from=game"+(sku?"&item="+encodeURIComponent(sku):"")+(sku&&seasonalCarOffer(sku)?.endsAt===null?"#cars":"#christmas"),getLang());
  const hideExternalStore = !isFeatureEnabled("externalStore");
  function syncLink(){
    if(hideExternalStore){if(link){link.hidden=true;link.style.display="none";}return;}
    link.href=showroomUrl();link.textContent=translated("Showroom ↗");
  }
  syncLink();if(!hideExternalStore)link.addEventListener("click",syncLink);
  // Explicit navigation only; never auto-spawn, move a player or buy again.
  function openShowroom(sku){if(hideExternalStore)return;gamePage().open(showroomUrl(sku),"_blank","noopener,noreferrer")}
  function setDelivery(sku){try{localStorage.setItem(deliveryKey,JSON.stringify({sku,at:Date.now()}))}catch{}}
  const label=id=>current?.garages?.find(g=>g.id===id)?.label ?? getGarage(id)?.label;
  function waypoint(owned,{closeMenu=false}={}){
    if(!owned?.garageId)return false;
    if(getRegion()!==REGION){notify(translated("Collector car is in Vice Key. Open Profile to find it."));return false}
    const garage=getGarage(owned.garageId);
    if(!garage || !Number.isFinite(garage.x) || !Number.isFinite(garage.z)){
      status.textContent=translated("Garage unavailable. Check your collection.");return false;
    }
    onWaypoint({
      x: garage.spawnX ?? garage.x,
      z: garage.spawnZ ?? garage.z,
      name: garage.label,
      garageId: garage.id,
      ...(garage.propertyId ? { propertyId: garage.propertyId } : {}),
      isCarTarget: true,
    }, closeMenu);
    status.textContent=translated("At the garage, interact and choose Retrieve & drive.");
    notify(translated("Garage waypoint set")+" · "+garage.label);
    return true;
  }
  function render(){
    syncLink();document.getElementById("collectorGarageTitle").textContent=translated("My collector cars");
    const items=current?.owned?.filter(o=>seasonalCarOffer(o.id))??[];
    panel.hidden=items.length===0;
    status.textContent=items.some(o=>o.garageId)?translated("At the garage, interact and choose Retrieve & drive."):"";
    rows.replaceChildren(...items.map(owned=>{
      const model=seasonalCarOffer(owned.id),row=document.createElement("div");row.className="collector-garage-row";row.dataset.collectorId=owned.id;
      const image=document.createElement("img");image.src="/assets/showroom/"+owned.id+".webp";image.alt="";image.loading="lazy";
      const detail=document.createElement("div");detail.className="collector-detail";
      const title=document.createElement("strong");title.textContent=model.name;
      const sub=document.createElement("small");sub.textContent=owned.garageId?(label(owned.garageId)||translated("Garage unavailable. Check your collection.")):translated("Owned · awaiting garage space");
      detail.append(title,sub);
      const action=document.createElement("button");action.type="button";
      if(!owned.garageId){action.textContent=translated("Choose garage ↗");action.onclick=()=>openShowroom(owned.id)}
      else if(getRegion()!==REGION){action.textContent=translated("Play Vice Key");action.onclick=()=>{setDelivery(owned.id);gamePage().location.assign(entryUrl("/lobby.html?regionId="+REGION,getLang()))}}
      else {action.textContent=translated("Route to garage");action.onclick=()=>waypoint(owned,{closeMenu:true})}
      row.append(image,detail,action);return row;
    }));
  }
  const consume=(storageKey,hint)=>{
    try{if(readCollectorHint(localStorage,storageKey)?.at===hint.at)localStorage.removeItem(storageKey)}catch{}
  };
  function read(storageKey){try{return readCollectorHint(localStorage,storageKey)}catch{return null}}
  function applyHints(){
    if(document.hidden||!current)return;
    const delivery=read(deliveryKey),receipt=read(receiptKey);
    let didRoute=false;
    if(delivery){
      const owned=current.owned.find(o=>o.id===delivery.sku);
      if(owned?.garageId){
        if(getRegion()===REGION){didRoute=waypoint(owned);if(didRoute)consume(deliveryKey,delivery)}
        else if(wrongIslandNotice!==delivery.at){wrongIslandNotice=delivery.at;notify(translated("Collector car is in Vice Key. Open Profile to find it."))}
      }else if(owned){notify(translated(seasonalCarOffer(owned.id).name+" is yours. Choose a garage in Profile."));consume(deliveryKey,delivery)}
      // Unknown/missing receipt: no trust in storage, and retry on next focus.
    }
    if(receipt){
      const owned=current.owned.find(o=>o.id===receipt.sku);
      if(owned){
        if(!didRoute){
          const name=seasonalCarOffer(owned.id).name;
          notify(owned.garageId?translated("New car: "+name+" · "+(label(owned.garageId)||"Vice Key")):translated(name+" is yours. Choose a garage in Profile."));
        }
        consume(receiptKey,receipt);
      }
    }
  }
  async function refresh(){
    syncLink();
    const token=getToken();if(!token||!userId)return;
    if(inFlight)return inFlight;
    inFlight=(async()=>{
      try{
        const response=await fetch(apiUrl+"/api/shop/seasonal/owned",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
        if(!response.ok)return;
        const data=await response.json();
        if(token!==getToken()||!Array.isArray(data.owned)||!Array.isArray(data.garages))return;
        current=data;if(Number.isFinite(data.balance))onBalance?.(data.balance);render();applyHints();
      }catch{}finally{inFlight=null}
    })();
    return inFlight;
  }
  const onFocus=()=>{if(read(deliveryKey)||read(receiptKey)||!document.getElementById("profilePanel").hidden&&current)void refresh()};
  window.addEventListener("turbo-language-change",render);
  window.addEventListener("focus",onFocus);document.addEventListener("visibilitychange",()=>{if(!document.hidden)onFocus()});
  window.addEventListener("storage",event=>{if(!document.hidden&&[deliveryKey,receiptKey].includes(event.key))onFocus()});
  if(userId&&(read(deliveryKey)||read(receiptKey)))void refresh();
  return {refresh,render};
}
