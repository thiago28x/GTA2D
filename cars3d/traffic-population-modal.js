import { vehicleRetailPrice } from "../shared/economy-balance.js";
// Map 1 (Vice Key) traffic population chart + editor: expected share of every
// vehicle in ambient traffic, per 100 cars, computed from the real spawn
// rules on the actual map (lane-length spawn points, painted zones, rarity
// weights). Dragging a bar sets that car's target share; the rarity weight is
// reverse-solved and saved as a traffic override via the dev server.
// Any land vehicle can be dragged into the population; watercraft and
// aircraft are excluded from the population list entirely.
import { CAR_CATALOG } from "./builders.js";
import {
  VEHICLE_IDS, VEHICLE_SPECS, isPremiumVehicle,
} from "../shared/vehicle-catalog.js";
import { buildRoadLaneGraph, samplePathAt } from "../shared/traffic-ai.js";
import { trafficPopulation, trafficSettings } from "../shared/traffic-settings.js";
import { vehicleSpawnZoneAt } from "../shared/vehicle-zones.js";
import { ZONE_TYPES } from "../shared/island-zones.js";
import {
  TRAFFIC_OVERRIDES, canEnableInTraffic,
} from "../shared/vehicle-traffic-overrides.js";
import {
  computeTrafficShares, createTrafficWeightSolver,
} from "../shared/traffic-population.js";

import { trafficDraftSpawnWeight, setTrafficDraftWeight } from "./studio-traffic-draft.js";
import { createTrafficAuthoringSession } from "./studio-traffic-session.js";
import { createStudioSaveQueue } from "./studio-save-queue.js";
import { createStudioPointerDrag } from "./studio-pointer-drag.js";

const MAP_URL = "./data/island-maps/vice-key-1.json";
const SAVE_URL = "/__save-traffic-population";
const PRICE_SAVE_URL = "/__save-vehicle-price";
// Prices span $180..$2.9M, so price bars use a log scale.
const PRICE_MIN = 100;
const PRICE_MAX = 10000000;
const priceFraction = (price) => price > 0
  ? Math.max(0, Math.min(1, Math.log(price / PRICE_MIN) / Math.log(PRICE_MAX / PRICE_MIN)))
  : 0;
const fractionPrice = (fraction) => {
  const raw = PRICE_MIN * Math.pow(PRICE_MAX / PRICE_MIN, fraction);
  const step = raw < 1000 ? 10 : raw < 10000 ? 50 : raw < 100000 ? 250
    : raw < 1000000 ? 1000 : 5000;
  return Math.round(raw / step) * step;
};
const formatPrice = (price) => price === null || price === undefined
  ? "premium" : "$" + price.toLocaleString("en-US");
const catalogById = new Map(CAR_CATALOG.map((car) => [car.id, car]));

async function loadMapBuckets(previous) {
  const response=await fetch(MAP_URL,{cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error("Map request failed: HTTP "+response.status);
  const source=await response.text();
  if(previous?.source===source)return previous;
  const map=JSON.parse(source);
  if(map?.regionId!=="vice-key-1"||!Array.isArray(map.roads?.paths))throw Error("Invalid Vice Key map source.");
  const graph = buildRoadLaneGraph(map, []);
  const settings = trafficSettings(map.traffic, map.roads?.paths);
  const { population } = trafficPopulation(graph.lanes, map.traffic, map.roads?.paths);

  // Spawn-point distribution: lane picked by length x road weight, position
  // uniform along the middle 90% of the lane (findOpenLaneSpot).
  const zoneWeight = new Map();
  let totalWeight = 0;
  for (const lane of graph.lanes) {
    const weight = (settings.roads[lane.roadId ?? lane.corridor] ?? 1) * lane.length;
    if (weight <= 0) continue;
    const samples = Math.max(4, Math.round(lane.length));
    for (let i = 0; i < samples; i++) {
      const point = samplePathAt(lane, lane.length * (0.05 + 0.9 * (i + 0.5) / samples));
      const zone = vehicleSpawnZoneAt(map.zones, point.x, point.z) ?? "unpainted";
      zoneWeight.set(zone, (zoneWeight.get(zone) || 0) + weight / samples);
      totalWeight += weight / samples;
    }
  }
  const buckets = [...zoneWeight.entries()].map(([zone, weight]) => ({
    zoneId: zone === "unpainted" ? null : zone,
    zone,
    weight: weight / totalWeight,
  }));
  const zones = buckets
    .map(({ zone, weight }) => ({
      label: ZONE_TYPES.find((z) => z.id === zone)?.label ?? "Unpainted",
      color: ZONE_TYPES.find((z) => z.id === zone)?.color ?? "#5b6b82",
      pct: weight * 100,
    }))
    .sort((a, b) => b.pct - a.pct);
  return { source,buckets,zones,population };
}

export function installTrafficPopulationModal({ onPick, getSelectedCarId } = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "traffic-population-modal";
  dialog.innerHTML = `
    <div class="tpm-head">
      <div>
        <h2>Map 1 Traffic Population — Vice Key</h2>
        <p class="tpm-sub">Expected cars per 100 ambient traffic cars, from the real spawn
        rules on the actual map. <strong>Drag a bar</strong> to change a car's population —
        others rescale live, and the change saves to the game. Fast cars at 0.00 can be
        dragged in; boats, planes and famous cars stay out.</p>
      </div>
      <button type="button" class="tpm-close" aria-label="Close">✕</button>
    </div>
    <div class="tpm-meta"></div>
    <div class="tpm-controls">
      <input type="search" class="tpm-search" placeholder="Search cars..." aria-label="Search cars" />
      <label>Sort
        <select class="tpm-sort">
          <option value="per100">Most common</option>
          <option value="name">Name</option>
          <option value="category">Category</option>
        </select>
      </label>
      <label class="tpm-check"><input type="checkbox" class="tpm-zeros" checked /> Show 0.00 cars</label>
      <span class="tpm-modes" role="tablist" aria-label="Editor mode">
        <button type="button" class="tpm-mode tpm-mode-active" data-mode="population">Population</button>
        <button type="button" class="tpm-mode" data-mode="prices">Prices</button>
      </span>
      <button type="button" class="tpm-reset">Reset all</button>
      <button type="button" class="tpm-reload">Reload saved</button>
      <button type="button" class="tpm-retry" hidden>Retry save</button>
      <span class="tpm-status" role="status"></span>
    </div>
    <div class="tpm-chart" role="list"></div>
    <p class="tpm-foot">Edits apply to ambient traffic on every map (zones still filter where
    each car can spawn); parked cars are untouched. Traffic respawns keep their model, so
    spawn share = population share. Spawn-gap spacing is ignored — it favors no model.</p>`;
  document.body.appendChild(dialog);

  const metaEl = dialog.querySelector(".tpm-meta");
  const chartEl = dialog.querySelector(".tpm-chart");
  const searchEl = dialog.querySelector(".tpm-search");
  const sortEl = dialog.querySelector(".tpm-sort");
  const zerosEl = dialog.querySelector(".tpm-zeros");
  const statusEl = dialog.querySelector(".tpm-status");
  const reloadEl=dialog.querySelector(".tpm-reload"),retryEl=dialog.querySelector(".tpm-retry"),resetEl=dialog.querySelector(".tpm-reset");
  let mapData=null,mapLoading=null,mapFresh=false,mapError=null,openSequence=0;
  let mode="population";
  const prices=Object.fromEntries(VEHICLE_IDS.map(id=>[id,VEHICLE_SPECS[id].price??null]));
  const priceFailed=new Set();
  let priceStatus="";
  async function authoringRequest(url,payload=null){
    const response=await fetch(url,{method:payload?"PUT":"GET",cache:"no-store",
      ...(payload?{headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}:{}),
      signal:AbortSignal.timeout(15000)});
    const body=await response.json().catch(()=>({}));
    if(!response.ok||body.ok!==true)throw Object.assign(Error(body.message||body.error||"HTTP "+response.status),{code:body.error});
    return body;
  }
  const trafficSession=createTrafficAuthoringSession(TRAFFIC_OVERRIDES,{
    read:()=>authoringRequest(SAVE_URL),
    write:payload=>authoringRequest(SAVE_URL,payload)
  });
  const priceWrites=createStudioSaveQueue(async payload=>{
    const body=await authoringRequest(PRICE_SAVE_URL,payload);
    if(body.id!==payload.id||body.values?.price!==payload.price)throw Error("Appraisal receipt did not match the requested price.");
    return body;
  });
  const drag=createStudioPointerDrag();
  const populationEditable=()=>mapFresh&&Boolean(mapData?.buckets.length)&&trafficSession.writable;
  let scaleMax = 10;
  const rowEls = new Map();

  const isEnableable = (id) => canEnableInTraffic(VEHICLE_SPECS[id]);
  const isEditable = (id) => {
    const spec = VEHICLE_SPECS[id];
    return isEnableable(id) || Boolean(trafficSession.draft[id])
      || (spec.pools?.includes("traffic") && !isPremiumVehicle(id));
  };
  // Spawn weight of a vehicle in a zone. trialWeight overrides its rarity
  // weight (used by the drag solver); null means current effective weight.
  function spawnWeight(id,trialWeight,zoneId){
    return trafficDraftSpawnWeight(VEHICLE_SPECS[id],trafficSession.draft[id],trialWeight,zoneId);
  }
  const currentShares = () => computeTrafficShares(
    VEHICLE_IDS, mapData.buckets, (id, zoneId) => spawnWeight(id, null, zoneId));

  let metaMap=null,modelCountEl=null;
  function updateMeta(shares){
    if(!mapData)return;
    if(metaMap!==mapData){
      metaMap=mapData;
      metaEl.innerHTML=`<span><strong>${mapData.population}</strong> traffic cars on map 1</span>
        <span class="tpm-model-count"></span><span class="tpm-zones">${mapData.zones.map(zone=>
        `<span class="tpm-zone"><i style="background:${zone.color}"></i>${zone.label} ${zone.pct.toFixed(1)}%</span>`).join("")}</span>`;
      modelCountEl=metaEl.querySelector(".tpm-model-count");
    }
    const count=[...shares.values()].filter(v=>v>0).length;
    const text=`${count} of ${VEHICLE_IDS.length} vehicles appear`;
    if(modelCountEl&&modelCountEl.textContent!==text)modelCountEl.textContent=text;
  }
  function renderStatus(){
    reloadEl.hidden=mode==="prices";metaEl.hidden=mode==="prices";
    reloadEl.disabled=trafficSession.loading||trafficSession.pending>0||!!mapLoading;
    resetEl.disabled=!populationEditable();
    retryEl.hidden=mode==="prices"?priceFailed.size===0:!trafficSession.dirty||!populationEditable();
    retryEl.disabled=mode==="prices"?priceWrites.pending>0:trafficSession.pending>0;
    let message="";
    if(mode==="prices"){
      message=priceWrites.pending?"Saving…":priceFailed.size?`${priceFailed.size} appraisal edit(s) not saved. ${priceStatus} Retry or edit again.`:priceStatus;
    }else if(mapLoading||trafficSession.loading)message="Loading current map and saved overrides…";
    else if(trafficSession.conflict)message="Saved overrides changed elsewhere. Unsaved draft retained; reload saved to continue.";
    else if(!mapFresh)message="Population chart is read-only: "+(mapError?.message??"current map unavailable.");
    else if(!mapData?.buckets.length)message="No traffic lanes available to calculate population shares.";
    else if(!trafficSession.writable)message="Population chart is read-only: "+(trafficSession.error?.message??"current overrides unavailable.");
    else if(trafficSession.pending)message="Saving…";
    else if(trafficSession.error)message=`Not saved (${trafficSession.error.message}). Retry save.`;
    else if(trafficSession.dirty)message="Unsaved traffic edits.";
    else message="Saved ✓ applies to new traffic spawns";
    statusEl.textContent=message;
    statusEl.classList.toggle("tpm-status-error",mode==="prices"?priceFailed.size>0:trafficSession.conflict||!!mapError||!!trafficSession.error);
  }
  function updateBars(knownShares=null) {
    if (mode === "prices") {
      for (const [id, els] of rowEls) {
        const pct = priceFraction(prices[id]) * 100;
        els.bar.style.width = `${pct}%`;
        if (els.handle) els.handle.style.left = `${pct}%`;
        const retail=vehicleRetailPrice(prices[id]);
        els.value.textContent = formatPrice(prices[id]);
        els.category.textContent=retail===null?VEHICLE_SPECS[id].category:
          VEHICLE_SPECS[id].category+" · Model-based retail "+formatPrice(retail);
        els.row.title=retail===null?"No cash retail offer": "Appraisal "+formatPrice(prices[id])+" → retail "+formatPrice(retail)+" (where sold)";
        els.row.classList.toggle("tpm-zero", !prices[id]);
      }
      return null;
    }
    if(!mapData)return null;
    const shares=knownShares??currentShares();
    updateMeta(shares);
    for (const [id, els] of rowEls) {
      const per100 = (shares.get(id) || 0) * 100;
      const pct = Math.min(100, (per100 / scaleMax) * 100);
      els.bar.style.width = `${pct}%`;
      if (els.handle) els.handle.style.left = `${pct}%`;
      els.value.textContent = per100.toFixed(2);
      els.row.classList.toggle("tpm-zero", per100 === 0);
    }
    return shares;
  }

  function render(){
    drag.cancel();
    rowEls.clear();
    if(!mapData&&mode==="population"){chartEl.textContent=mapError?`Could not compute population: ${mapError.message}`:"Computing from map 1 roads and zones…";renderStatus();return;}
    const shares=mode==="prices"?new Map():currentShares();
    const term = searchEl.value.trim().toLowerCase();
    const rows = VEHICLE_IDS
      .map((id) => ({
        id,
        name: catalogById.get(id)?.label.replace(/^\d+\.\s*/, "") ?? VEHICLE_SPECS[id].name,
        category: VEHICLE_SPECS[id].category,
        color: catalogById.get(id)?.color ?? "#8fa3bf",
        per100: (shares.get(id) || 0) * 100,
      }))
      .filter((row) => (mode === "prices"
          || (isEnableable(row.id) && (zerosEl.checked || row.per100 > 0)))
        && (!term || row.name.toLowerCase().includes(term)
          || row.category.toLowerCase().includes(term)))
      .sort((a, b) => sortEl.value === "name" ? a.name.localeCompare(b.name)
        : sortEl.value === "category"
          ? a.category.localeCompare(b.category)
            || (mode === "prices" ? (prices[b.id] ?? -1) - (prices[a.id] ?? -1) : b.per100 - a.per100)
          : mode === "prices" ? (prices[b.id] ?? -1) - (prices[a.id] ?? -1)
          : b.per100 - a.per100 || a.name.localeCompare(b.name));
    chartEl.replaceChildren(...rows.map((row, index) => {
      const editable=mode==="prices"?prices[row.id]!==null:populationEditable()&&isEditable(row.id);
      const el = document.createElement("div");
      el.className = "tpm-row" + (editable ? "" : " tpm-locked");
      el.title = mode === "prices"
        ? editable ? `${row.name} — drag the bar to set its price (log scale)`
          : `${row.name} — premium, no price`
        : editable
          ? `${row.name} — drag the bar to set its population`
          : `${row.name} — locked out of ambient traffic`;
      el.innerHTML = `
        <span class="tpm-rank">${sortEl.value === "per100" ? index + 1 : ""}</span>
        <button type="button" class="tpm-name" title="Focus ${row.name}">${row.name}<small>${row.category}</small></button>
        <span class="tpm-bar${editable ? " tpm-draggable" : ""}"><span style="background:${row.color}"></span>${editable ? '<i class="tpm-handle"></i>' : ""}</span>
        <span class="tpm-value"></span>`;
      el.querySelector(".tpm-name").addEventListener("click", () => {
        dialog.close();
        onPick?.(row.id);
      });
      if (editable) attachDrag(el.querySelector(".tpm-bar"), row.id);
      rowEls.set(row.id, {
        row: el,
        bar: el.querySelector(".tpm-bar > span"),
        handle: el.querySelector(".tpm-handle"),
        value: el.querySelector(".tpm-value"),
        category: el.querySelector(".tpm-name small"),
      });
      return el;
    }));
    if (!rows.length) chartEl.textContent = "No cars match.";
    updateBars(shares);renderStatus();
  }

  function attachDrag(track,id){
    track.addEventListener("pointerdown",event=>{
      if(event.button!==0||drag.active||mode==="population"&&!populationEditable())return;
      event.preventDefault();
      const dragMode=mode,pointerId=event.pointerId;
      const before=dragMode==="prices"?prices[id]:structuredClone(trafficSession.draft[id]);
      const solve=dragMode==="population"?createTrafficWeightSolver(
        VEHICLE_IDS,id,mapData.buckets,(otherId,trialWeight,zoneId)=>spawnWeight(otherId,trialWeight,zoneId)):null;
      const apply=clientX=>{
        const rect=track.getBoundingClientRect();if(rect.width<=0)return;
        const fraction=Math.max(0,Math.min(1,(clientX-rect.left)/rect.width));
        if(dragMode==="prices")prices[id]=fractionPrice(fraction);
        else {
          if(!populationEditable())return;
          setTrafficDraftWeight(trafficSession.draft,VEHICLE_SPECS[id],solve(fraction*scaleMax/100));
        }
        updateBars();
      };
      if(!drag.start({pointerId,clientX:event.clientX,apply,
        release:()=>{if(track.hasPointerCapture?.(pointerId))track.releasePointerCapture(pointerId);},
        rollback:()=>{
          if(dragMode==="prices")prices[id]=before;
          else if(before===undefined)delete trafficSession.draft[id];
          else trafficSession.draft[id]=before;
          updateBars();renderStatus();
        },
        commit:()=>{
          if(dragMode==="prices"){
            if(prices[id]!==before||priceFailed.has(id))void savePrice(id);
          }else if(JSON.stringify(trafficSession.draft[id])!==JSON.stringify(before)||trafficSession.dirty)void save();
          if(!drag.active)render();
        }
      }))return;
      try{track.setPointerCapture(pointerId);}catch{drag.cancelPointer(pointerId);}
    });
    track.addEventListener("pointermove",e=>drag.move(e.pointerId,e.clientX));
    track.addEventListener("pointerup",e=>drag.end(e.pointerId,e.clientX));
    track.addEventListener("pointercancel",e=>drag.cancelPointer(e.pointerId));
    track.addEventListener("lostpointercapture",e=>drag.cancelPointer(e.pointerId));
  }

  async function save(){
    const pending=trafficSession.save();renderStatus();
    const result=await pending;
    if(result.superseded)return;
    if(trafficSession.conflict){drag.cancel();if(dialog.open)render();}
    renderStatus();
  }

  async function savePrice(id){
    const price=prices[id],pending=priceWrites.enqueue(id,{id,price});renderStatus();
    const result=await pending;if(result.superseded)return;
    if(result.ok){
      priceFailed.delete(id);
      priceStatus=`Saved ✓ ${catalogById.get(id)?.label.replace(/^\d+\.\s*/,"")??id} appraisal ${formatPrice(price)}`;
    }else {priceFailed.add(id);priceStatus=`Not saved (${result.error.message})`;}
    renderStatus();
  }

  function refreshMap(){
    if(mapLoading)return mapLoading;
    mapFresh=false;mapError=null;
    mapLoading=Promise.resolve().then(async()=>{
      try{
        mapData=await loadMapBuckets(mapData);mapFresh=true;
      }catch(error){mapError=error;}
      finally{mapLoading=null;}
    });
    return mapLoading;
  }

  function setMode(next) {
    if(next===mode)return;
    drag.cancel();
    if(next==="prices")openSequence++;
    mode = next;
    dialog.dataset.mode = mode;
    dialog.querySelectorAll(".tpm-mode").forEach((btn) =>
      btn.classList.toggle("tpm-mode-active", btn.dataset.mode === mode));
    dialog.querySelector("h2").textContent = mode === "prices"
      ? "Vehicle Appraisals & Retail" : "Map 1 Traffic Population — Vice Key";
    dialog.querySelector(".tpm-sub").innerHTML = mode === "prices"
      ? "Edit model appraisals. <strong>Drag a bar</strong> ($100 to $10M) to set the appraisal; "
        + "the retail estimate below the name is 10% of that value, rounded. Only dealer-listed vehicles can be bought."
      : "Expected cars per 100 ambient traffic cars, from the real spawn rules on the "
        + "actual map. <strong>Drag a bar</strong> to change a car's population — others "
        + "rescale live, and the change saves to the game. Any car at 0.00 can be "
        + "dragged in; boats and planes are not listed.";
    sortEl.options[0].textContent = mode === "prices" ? "Most expensive" : "Most common";
    dialog.querySelector(".tpm-reset").style.display = mode === "prices" ? "none" : "";
    zerosEl.closest("label").style.display = mode === "prices" ? "none" : "";
    dialog.querySelector(".tpm-foot").textContent = mode === "prices"
      ? "Appraisals save to shared/vehicle-catalog.js on drag release. The same shared retail rule prices live dealer offers "
        + "when their catalog reloads. Moonlight is premium-only; other unavailable models are estimates, not offers."
      : "Edits apply to ambient traffic on every map (zones still filter where "
        + "each car can spawn); parked cars are untouched. Traffic respawns keep their "
        + "model, so spawn share = population share. Spawn-gap spacing is ignored — it favors no model.";
    render();
    if(mode==="population"&&dialog.open)void refreshSources();
  }
  dialog.querySelectorAll(".tpm-mode").forEach((btn) =>
    btn.addEventListener("click", () => setMode(btn.dataset.mode)));

  function scrollToSelected() {
    const id = getSelectedCarId?.();
    const els = id && rowEls.get(id);
    if (!els) return;
    els.row.scrollIntoView({ block: "center" });
    els.row.classList.add("tpm-selected");
    setTimeout(() => els.row.classList.remove("tpm-selected"), 1600);
  }

  async function refreshSources({discard=false,center=false}={}){
    drag.cancel();const seq=++openSequence;
    const source=trafficSession.refresh({discard}),map=refreshMap();
    render();
    await Promise.allSettled([source,map]);
    if(dialog.open&&seq===openSequence){
      if(mapData&&mapFresh){const shares=currentShares();scaleMax=Math.max(10,Math.max(0,...shares.values())*100*1.4);}
      render();if(center)scrollToSelected();
    }
  }

  async function open(){
    if(!dialog.open)dialog.showModal();
    if(mode==="prices"){render();scrollToSelected();return;}
    await refreshSources({center:true});
  }

  dialog.querySelector(".tpm-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener("close",()=>{openSequence++;drag.cancel();});
  resetEl.addEventListener("click",()=>{
    if(!populationEditable())return;
    drag.cancel();
    if(!confirm("Reset all ambient traffic population overrides to catalog defaults?"))return;
    trafficSession.resetDraft();render();void save();
  });
  reloadEl.addEventListener("click",()=>{
    if(trafficSession.dirty&&!confirm("Discard unsaved traffic edits and reload the saved overrides?"))return;
    void refreshSources({discard:true});
  });
  retryEl.addEventListener("click",()=>{
    if(mode==="prices"){for(const id of priceFailed)void savePrice(id);}
    else if(populationEditable())void save();
  });
  searchEl.addEventListener("input", render);
  sortEl.addEventListener("change", render);
  zerosEl.addEventListener("change", render);
  return { dialog, open };
}
