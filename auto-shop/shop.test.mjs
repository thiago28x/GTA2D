import assert from "node:assert/strict";
import { test } from "node:test";
import { allowed, CARS, DEPARTMENTS, SLOTS, START_CASH, STORAGE_KEY, cleanPlate, install, loadSave, quote, sanitize, stock } from "./catalog.js";
import { dyno } from "./dyno.js";

const blank=()=>loadSave({getItem:()=>null});
const car=CARS[0];
test("ten native cars, four departments and valid priced part catalogs",()=>{
  assert.equal(new Set(CARS.map(c=>c.id)).size,10);
  assert(CARS.every(c=>c.base?.id===c.id));
  assert.equal(DEPARTMENTS.length,4);
  assert(SLOTS.length>=22);
  assert(SLOTS.every(s=>s.options[0].id==="stock" && s.options[0].price===0 && s.options.every(o=>Number.isInteger(o.price)&&o.price>=0)));
});

test("order pricing, per-car permanence, and owned parts reinstalling free",()=>{
  const save=blank(), draft=stock(car);
  draft.options.engine="race";draft.options.rim="mesh";draft.plateText="vice 34";
  assert.equal(quote(car,save.cars[car.id],draft).total,19300);
  assert(install(save,car,draft).ok);
  assert.equal(save.cash,START_CASH-19300);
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
