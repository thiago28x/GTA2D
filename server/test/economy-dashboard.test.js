import { test, expect } from "bun:test";
import map from "../../data/island-maps/vice-key-1.json" with {type:"json"};
import workshop from "../../data/missions/story-workshop.json" with {type:"json"};
import { buildEconomyDashboard } from "../services/economy-dashboard.js";
import { createAdminRoutes } from "../http/admin-routes.js";
import { DEALERSHIP_CATALOG } from "../../shared/vehicle-ownership.js";
import { listProperties } from "../../shared/property-catalog.js";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import { heatCatalog } from "../services/heat-catalog.js";
import { packs } from "../services/heat-payments.js";
import { SLOTS } from "../../auto-shop/catalog.js";
import { COMPANION_VENUES } from "../../shared/companions.js";
import { INTERIOR_TYPES } from "../../shared/interiors.js";
import { ALVAREZ_FARE } from "../services/mission-service.js";
import { MISSIONS } from "../../shared/missions.js";

const snapshot = input => buildEconomyDashboard({map,...input});
const row=(report,group,id)=>report.rows.find(r=>r.group===group&&r.id===id);
test("price book distinguishes real sticker, catalog valuation, null valuation and dual-currency addresses",()=>{
  const d=snapshot(), props=listProperties(map,map.regionId);
  expect(d.rows.filter(r=>r.group==="Cars · dealer").length).toBe(DEALERSHIP_CATALOG.length);
  expect(d.rows.filter(r=>r.group==="Homes · Map 1").length).toBe(props.length);
  for(const c of DEALERSHIP_CATALOG) {
    expect(row(d,"Cars · dealer",c.modelId).cash).toBe(c.price);
    expect(row(d,"Cars · model guide",c.modelId)).toMatchObject({cash:VEHICLE_SPECS[c.modelId].price,state:"Reference"});
  }
  expect(row(d,"Cars · model guide","moonlight").cash).toBeUndefined();
  for(const p of props) {
    const r=row(d,"Homes · Map 1",p.id);
    if(p.storyOnly){expect(r.state).toBe("Story reward");expect(r.cash).toBeUndefined();continue;}
    expect(r).toMatchObject({cash:p.cashPrice,state:"Disabled"});
    expect(r.heat||0).toBe(p.heatPrice);
    expect(row(snapshot({housingEnabled:true,premiumEnabled:false}),"Homes · Map 1",p.id).state).toBe(p.heatPrice?"Disabled":"Dev purchases");
    expect(row(snapshot({housingEnabled:true,premiumEnabled:true}),"Homes · Map 1",p.id).state).toBe("Dev purchases");
  }
});
test("HEAT unlocks never show zero cash item prices; USD packs are not game dollars",()=>{
  const d=snapshot();
  for(const [id,heat] of heatCatalog){
    const r=row(d,"HEAT · cosmetics",id);
    expect(r).toMatchObject({heat,state:"Wallet gated"});
    expect(r.cash).toBeUndefined();
  }
  for(const p of packs) {
    const r=row(d,"HEAT · packs","pack:"+p.heat);
    expect(r.usdCents).toBe(p.cents);expect(r.cash).toBeUndefined();expect(r.heat).toBeUndefined();
  }
  for(const slot of SLOTS)for(const part of slot.options) {
    const id=slot.id+":"+part.id;
    if(!heatCatalog.has(id))expect(row(d,"Afterhours",id).cash).toBe(part.price);
  }
});
test("each date bills two real menu prices and rush pricing is correctly attributed to one-time story",()=>{
  const d=snapshot();
  for(const v of Object.values(COMPANION_VENUES))for(const id of v.items) {
    const r=row(d,"Dates",v.key+":"+id);
    if(v.mode==="browse") expect(r).toMatchObject({cash:0,state:"Included"});
    else expect(r.cash).toBe(INTERIOR_TYPES[v.type].transactions[id].price*2);
  }
  expect(d.rows.filter(r=>r.group==="Dates" && r.state==="Included")).toHaveLength(6);
  expect(d.findings.some(f=>f.title==="Date menu item unavailable")).toBe(false);
  expect(row(d,"Income",ALVAREZ_FARE)).toMatchObject({state:"Repeatable",cash:MISSIONS[ALVAREZ_FARE].reward.cash});
  expect(d.fareCash).toBe(MISSIONS[ALVAREZ_FARE].reward.cash);
  const custom=structuredClone(workshop);
  custom.missions.find(m=>m.id==="martas_check_in").reward.cash=590;
  expect(row(snapshot({workshop:custom}),"Income","martas_check_in")).toMatchObject({cash:590,state:"First clear"});
  expect(snapshot({workshop:custom}).fareCash).toBe(d.fareCash);
});
test("reports are deterministic, unique by category and ID; each exposed price is a nonnegative native-unit integer",()=>{
  const d=snapshot(); expect(d).toEqual(snapshot());
  expect(new Set(d.rows.map(r=>r.group+"|"+r.id)).size).toBe(d.rows.length);
  for(const r of d.rows)for(const k of ["cash","heat","usdCents"])if(k in r)expect(Number.isSafeInteger(r[k])&&r[k]>=0).toBe(true);
});
test("admin economy is read-only, no-store and inaccessible to an unauthenticated remote player",async()=>{
  let reads=0;
  const handler=createAdminRoutes({auth:{authenticate:async()=>null},getEconomyInputs:()=>{reads++;return {map}}});
  async function req(method,local=false,admin=null,path="/admin/economy"){
    const url=new URL(path,"http://localhost");return handler(new Request(url,{method}),url,{},local,admin);
  }
  expect((await req("GET")).status).toBe(403);
  expect((await req("POST",true)).status).toBe(405);
  expect((await req("POST",false,{id:"verified-google:1"})).status).toBe(403);
  expect((await req("GET",false,{id:"verified-google:1"},"/admin/economy/export")).status).toBe(403);
  expect(reads).toBe(0);
  for(const res of [await req("GET",true),await req("GET",false,{id:"verified-google:1"})]){
    expect(res.status).toBe(200);expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect((await res.json()).rows.length).toBeGreaterThan(100);
  }
  expect(reads).toBe(2);
});
