import {expect,test} from "bun:test";
import {HOLIDAY_2026,holiday2026Asset} from "../../shared/holiday-2026-catalog.js";
import {VEHICLE_SPECS} from "../../shared/vehicle-catalog.js";
import {HOME_LISTINGS} from "../../shared/home-listings.js";
import {NPC_PRESETS} from "../../npcs3d/presets.js";
import {createGameServer} from "../index.js";

test("Christmas collection is ten art-only prototypes, not actual game inventory",()=>{
  expect(HOLIDAY_2026).toHaveLength(10);
  expect(new Set(HOLIDAY_2026.map(a=>a.id)).size).toBe(10);
  expect(HOLIDAY_2026.filter(a=>a.kind==="car")).toHaveLength(4);
  expect(HOLIDAY_2026.filter(a=>a.kind==="home")).toHaveLength(3);
  expect(HOLIDAY_2026.filter(a=>a.kind==="dress")).toHaveLength(3);
  for(const a of HOLIDAY_2026){
    expect(holiday2026Asset(a.id)).toBe(a);
    expect(Object.hasOwn(VEHICLE_SPECS,a.id)).toBe(false);
    expect(HOME_LISTINGS.some(h=>h.id===a.id)).toBe(false);
    expect(NPC_PRESETS.some(p=>p.id===a.id)).toBe(false);
    expect(a).not.toHaveProperty("cashPrice");expect(a).not.toHaveProperty("heatPrice");
  }
  expect(holiday2026Asset("unknown")).toBeNull();
});
test("seasonal mesh studio is available on dev but not published as a production storefront",async()=>{
  const base={host:"127.0.0.1",port:0,serveStatic:true,trafficCount:0};
  const dev=await createGameServer({...base,devMode:true});
  try{
    const res=await fetch(dev.url+"/holiday2026.html");
    expect(res.status).toBe(200);expect(await res.text()).toContain("Christmas in Vice ’26");
    expect((await fetch(dev.url+"/holiday2026.html",{method:"POST"})).status).toBe(403);
    const showroom=await(await fetch(dev.url+"/showroom.html")).text();
    expect(showroom).toContain('id="holidayReviewLink"');
  }finally{await dev.stop()}
  const prod=await createGameServer({...base,devMode:false});
  try{expect((await fetch(prod.url+"/holiday2026.html")).status).toBe(403)}
  finally{await prod.stop()}
});
