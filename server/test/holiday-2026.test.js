import {expect,test} from "bun:test";
import {HOLIDAY_2026,HOLIDAY_2026_SHOWROOM,holiday2026Asset} from "../../shared/holiday-2026-catalog.js";
import {VEHICLE_SPECS,isPremiumVehicle} from "../../shared/vehicle-catalog.js";
import {HOME_LISTINGS} from "../../shared/home-listings.js";
import {NPC_PRESETS} from "../../npcs3d/presets.js";
import {createGameServer} from "../index.js";

test("Christmas collection is four premium vehicle models and six art-only prototypes",()=>{
  expect(HOLIDAY_2026).toHaveLength(10);
  expect(new Set(HOLIDAY_2026.map(a=>a.id)).size).toBe(10);
  expect(HOLIDAY_2026.filter(a=>a.kind==="car")).toHaveLength(4);
  expect(HOLIDAY_2026.filter(a=>a.kind==="home")).toHaveLength(3);
  expect(HOLIDAY_2026.filter(a=>a.kind==="dress")).toHaveLength(3);
  for(const a of HOLIDAY_2026){
    expect(holiday2026Asset(a.id)).toBe(a);
    expect(Object.hasOwn(VEHICLE_SPECS,a.id)).toBe(a.kind==="car");
    if(a.kind==="car")expect(isPremiumVehicle(a.id)).toBe(true);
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
    expect(showroom).toContain('id="holidayRow"');
    expect(showroom).not.toContain("holidayReviewLink");
  }finally{await dev.stop()}
  const prod=await createGameServer({...base,devMode:false});
  try{expect((await fetch(prod.url+"/holiday2026.html")).status).toBe(403)}
  finally{await prod.stop()}
});

test("production showroom exposes exactly seven seasonal previews and all required public assets",async()=>{
  expect(HOLIDAY_2026_SHOWROOM.map(a=>a.kind)).toEqual(["car","car","car","car","dress","dress","dress"]);
  const srv=await createGameServer({databaseUrl:"",host:"127.0.0.1",port:0,serveStatic:true,trafficCount:0,devMode:false});
  try{
    const html=await (await fetch(srv.url+"/showroom.html")).text();
    expect(html).toContain('id="christmas"');
    expect(html).not.toContain("holiday2026.html");
    expect(html).toContain("holidayRow");
    for(const item of HOLIDAY_2026_SHOWROOM){
      const res=await fetch(srv.url+"/assets/showroom/"+item.id+".webp");
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("image/webp");
      expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(1000);
    }
    for(const path of ["/game3d/holiday-showroom-preview.js","/game3d/holiday-2026-meshes.js","/cars3d/holiday-exotics.js","/cars3d/holiday-classics.js","/npcs3d/holiday-dresses.js"])
      expect((await fetch(srv.url+path)).status).toBe(200);
    const catalog=await (await fetch(srv.url+"/api/shop/showroom")).json();
    for(const section of ["cars","homes","estates","cosmetics"])
      expect(catalog[section].every(a=>!String(a.id).startsWith("xmas-"))).toBe(true);
    expect((await fetch(srv.url+"/api/shop/checkout",{method:"POST",body:"{}"})).ok).toBe(false);
  }finally{await srv.stop()}
});
