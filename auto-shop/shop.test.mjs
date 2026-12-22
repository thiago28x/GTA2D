import assert from "node:assert/strict";
import { test } from "node:test";
import { isNewItem, liveRecord, allowed, CAMINBRO_RECIPES, CARS, DEPARTMENTS, caminbroRecipe, SLOTS, START_CASH, STORAGE_KEY, cleanPlate, install, loadSave, quote, sanitize, stock } from "./catalog.js";
import { PROFILES } from "../cars3d/show-models/profiles.js";
import { dyno } from "./dyno.js";

const blank=()=>loadSave({getItem:()=>null});
const car=CARS[0];
test("thirteen native cars including Moonlight, four departments and valid priced part catalogs",()=>{
  assert.equal(new Set(CARS.map(c=>c.id)).size,13);
  assert(CARS.every(c=>c.base?.id===c.id));
  assert.equal(DEPARTMENTS.length,4);
  assert(SLOTS.length>=22);
  assert(SLOTS.every(s=>s.options[0].id==="stock" && s.options[0].price===0 && s.options.every(o=>Number.isInteger(o.price)&&o.price>=0)));
});

test("order pricing, per-car permanence, and owned parts reinstalling free",()=>{
  const save=blank(), draft=stock(car);
  draft.options.engine="race";draft.options.rim="mesh";draft.plateText="vice 34";
  assert.equal(quote(car,save.cars[car.id],draft).total,12800);
  assert(install(save,car,draft).ok);
  assert.equal(save.cash,START_CASH-12800);
  assert.equal(save.cars[car.id].installed.plateText,"VICE 34");
  assert.equal(save.cars[CARS[1].id].installed.options.engine,"stock");
  assert(install(save,car,stock(car)).ok);
  assert.equal(quote(car,save.cars[car.id],draft).total,0);
  assert(install(save,car,draft).ok);
  const exported=loadSave({getItem:key=>key===STORAGE_KEY?JSON.stringify(save):null});
  assert.deepEqual(exported,save);
  assert.equal(install(save,car,draft).ok,false);
});

test("insufficient credits and incompatible parts cannot charge a build",()=>{
  const save=blank(), draft=stock(car);
  save.cash=0;draft.options.turbo="race";
  assert.equal(install(save,car,draft).ok,false);
  assert.equal(save.cash,0);
  assert.equal(save.cars[car.id].installed.options.turbo,"stock");
  assert.equal(allowed(car,"hydraulics","low"),false);
  const low=CARS.find(c=>c.id==="lowrider");
  assert(allowed(low,"hydraulics","low"));
  assert.equal(sanitize(car,{options:{hydraulics:"low",paint:"bad"}}).options.hydraulics,"stock");
  assert.equal(cleanPlate("ab<script>12"),"ABSCRIPT");
});

test("power, brakes, traction and armor make measurable tradeoffs",()=>{
  const base=dyno(car,stock(car)), powered=stock(car), armor=stock(car), brakes=stock(car), drift=stock(car), painted=stock(car);
  Object.assign(powered.options,{engine:"race",gearbox:"race",turbo:"race",tires:"drag"});
  armor.options.armor="race";brakes.options.brakes="race";drift.options.tires="drift";
  painted.options.vinyl="afterhours";painted.options.paint="pink";
  const perf=dyno(car,powered);
  assert(perf.top>base.top && perf.t60<base.t60 && perf.quarter<base.quarter);
  const heavy=dyno(car,armor);
  assert(heavy.mass>base.mass && heavy.hp>base.hp && heavy.t60>base.t60);
  assert(dyno(car,brakes).braking<base.braking);
  assert(dyno(car,drift).grip<base.grip);
  assert.deepEqual(dyno(car,painted),base);
  assert.equal(perf.trace.at(-1).distance,402.336);
});

const closeUps=CARS.filter(c=>c.id!=="elCamino");
test("every traditional shop car has its own close-up body and lighting family",()=>{
  assert.deepEqual(Object.keys(PROFILES).sort(),closeUps.map(c=>c.id).sort());
  const profiles=Object.values(PROFILES);
  assert.equal(new Set(profiles.map(p=>p.family)).size,closeUps.length);
  assert.equal(new Set(profiles.map(p=>JSON.stringify(p.stations))).size,closeUps.length);
});

test("glass, body sections, cutouts and axles are ordered and inside the car",()=>{
  for(const {id} of closeUps){
    const p=PROFILES[id],tail=p.stations[0][0],nose=p.stations.at(-1)[0];
    for(const [rows,width] of [[p.stations,4],[p.cab,3],[p.axles,2]]){
      for(const [i,row] of rows.entries()){
        assert.equal(row.length,width,id);
        assert(row.every(Number.isFinite),id);
        assert(i===0||row[0]>rows[i-1][0],id);
        assert(row.slice(1).every(value=>value>0),id);
      }
    }
    assert.equal(p.axles.length,2,id);
    assert(p.axles.every(([x,r])=>x-r-.062>tail && x+r+.062<nose),id);
    assert(p.axles[0][0]<p.door[0] && p.door[0]<p.door[1] && p.door[1]<p.axles[1][0],id);
    assert(tail<p.cab[0][0] && p.cab.at(-1)[0]<nose,id);
    assert(p.cab[0][0]<p.pillar && p.pillar<p.cab.at(-1)[0],id);
    assert(0<p.roof[0] && p.roof[0]<p.roof[1] && p.roof[1]<p.cab.length-1,id);
    assert(p.plate-.07>p.lip && p.plate+.07<p.stations[0][3],id);
    assert(p.wheelFace>0 && p.wheelFace<1,id);
  }
});

test("Caminbro recipes are free to preview and preserve compatible stripe and bed parts",()=>{
  const ute=CARS.find(c=>c.id==="elCamino"), saved=blank(), record=saved.cars[ute.id];
  const setups=CAMINBRO_RECIPES.map(({id})=>caminbroRecipe(ute,id));
  assert.equal(new Set(setups.map(s=>s.options.accent)).size,3);
  assert.equal(new Set(setups.map(s=>s.options.bed)).size,3);
  assert(setups.every(s=>quote(ute,record,s).total>0));
  assert.equal(saved.cash,START_CASH);
  assert.equal(record.installed.options.bed,"stock");
  assert.equal(allowed(car,"bed","rollbar"),false);
  assert.equal(allowed(ute,"bed","rollbar"),true);
  assert.equal(caminbroRecipe(car,"harbor"),null);
  const custom=setups[0];
  custom.options.accent="custom";
  custom.accentColor="#3b91ff";
  assert(quote(ute,record,custom).changes.some(part=>part.name==="Stripe color"));
  assert(install(saved,ute,custom).ok);
  const reloaded=loadSave({getItem:()=>JSON.stringify(saved)});
  assert.equal(reloaded.cars[ute.id].installed.accentColor,"#3b91ff");
  assert.equal(reloaded.cars[ute.id].installed.options.bed,"rollbar");
  assert.equal(reloaded.cars[car.id].installed.options.bed,"stock");
  const old=blank();delete old.cars[ute.id];delete old.cars[car.id].owned.bed;
  assert.deepEqual(loadSave({getItem:()=>JSON.stringify(old)}),blank());
});

test("release badges expire after 30 UTC days and stay scoped to the right slot",()=>{
  const launch=Date.UTC(2026,11,20);
  const vinyls=SLOTS.find(s=>s.id==="vinyl").options;
  const newVinyls=vinyls.filter(o=>isNewItem("vinyl",o.id,launch));
  assert.equal(newVinyls.length,5);
  for(const option of newVinyls){
    assert(!isNewItem("decal",option.id,launch));
    assert(!isNewItem("vinyl",option.id,launch-1));
    assert(isNewItem("vinyl",option.id,launch+30*86400000-1));
    assert(!isNewItem("vinyl",option.id,launch+30*86400000));
  }
});

test("comparison uses installed parts and unlocks persist independently of installation",()=>{
  const before=stock(car);
  before.options.vinyl="itasha-ember";
  before.options.engine="street";
  before.plateText="BEFORE";
  const owned=["vinyl:itasha-ember","vinyl:plasma-surge","neon:prism-pulse","decal:salty-parrot"];
  const record=liveRecord(car,{upgrades:{build:before}},owned);
  const other=liveRecord(CARS[1],{},owned);
  for(const key of owned){
    const [slot,id]=key.split(":");
    assert(record.owned[slot].includes(id));
    assert(other.owned[slot].includes(id));
  }
  assert.equal(other.installed.options.vinyl,"stock");
  const after=structuredClone(before);
  after.options.vinyl="plasma-surge";
  after.options.engine="race";
  after.plateText="AFTER";
  const order=quote(car,record,after);
  const graphic=order.changes.find(c=>c.slot==="vinyl");
  assert.equal(graphic.before,"Itasha Ember");
  assert.equal(graphic.label,"Plasma Surge");
  assert.equal(graphic.price,0);
  assert(order.changes.some(c=>c.before==="BEFORE"&&c.label==="AFTER"));
  assert(order.total>0);
  assert.equal(quote(car,record,before).changes.length,0);
});

test("Moonlight starts plain and previews only the bespoke wing, without charging or installing",()=>{
  const moon=CARS.find(c=>c.id==="moonlight"), saved=blank(), record=saved.cars.moonlight;
  const draft=stock(moon);
  assert(moon.premiumOnly);
  for(const key of ["paint","vinyl","decal","hood","wing","neon"]) assert.equal(draft.options[key],"stock");
  assert.equal(draft.baseColor,"#8bce1e");
  assert.equal(allowed(moon,"wing","gt"),false);
  assert.equal(allowed(moon,"wing","moonlight-gt"),true);
  assert.equal(allowed(car,"wing","moonlight-gt"),false);
  draft.options.wing="moonlight-gt";
  assert.deepEqual(dyno(moon,draft),dyno(moon,stock(moon)));
  assert.equal(quote(moon,record,draft).previewOnly,true);
  assert.equal(install(saved,moon,draft).ok,false);
  assert.equal(saved.cash,START_CASH);
  assert.equal(record.installed.options.wing,"stock");
  record.installed=draft;
  record.owned.wing=["stock","moonlight-gt"];
  const loaded=loadSave({getItem:()=>JSON.stringify(saved)});
  assert.equal(loaded.cars.moonlight.installed.options.wing,"stock");
  assert.deepEqual(loaded.cars.moonlight.owned.wing,["stock"]);
});
