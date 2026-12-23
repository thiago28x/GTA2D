import {expect,test} from "bun:test";
import {createGameServer} from "../index.js";
import {createShopRoutes} from "../http/shop-routes.js";
import {buildShowroomCatalog} from "../services/showroom-catalog.js";
import {packs} from "../services/heat-payments.js";
import {heatCatalog} from "../services/heat-catalog.js";
import {DEALERSHIP_CATALOG} from "../../shared/vehicle-ownership.js";
import {listProperties} from "../../shared/property-catalog.js";
import {loadRegionMap} from "../world/map-loader.js";

test("showroom reflects actual Map 1 sellable addresses and dealership pricing, not model appraisals",()=>{
  const map=loadRegionMap("vice-key-1");
  const data=buildShowroomCatalog({map,packs,dailyHeat:10,checkoutEnabled:true,housingEnabled:true,premiumEnabled:false});
  const properties=listProperties(map,"vice-key-1").filter(p=>!p.storyOnly);
  expect(data.homes.length).toBe(properties.length);
  for(const p of properties) {
    const home=data.homes.find(h=>h.id===p.id);
    expect(home).toMatchObject({cashPrice:p.cashPrice,heatPrice:p.heatPrice,capacity:p.capacity,storageKind:p.storageKind,available:p.heatPrice===0});
    expect(home).not.toHaveProperty("garagePoint");
  }
  expect(data.homes.some(p=>p.name.includes("Oyster Mill"))).toBe(false);
  expect(data.estates.every(p=>!Object.hasOwn(p,"cashPrice"))).toBe(true);
  expect(data.cars.filter(c=>c.cashPrice!==null).length).toBe(DEALERSHIP_CATALOG.length);
  for(const c of DEALERSHIP_CATALOG) expect(data.cars.find(row=>row.id===c.modelId).cashPrice).toBe(c.price);
  expect(data.cars.find(c=>c.id==="redWedgeSuper").cashPrice).toBeNull();
  expect(data.packs).toEqual(packs);
  for(const c of data.cosmetics) expect(c.heatPrice).toBe(heatCatalog.get(c.id));
  const unavailable=buildShowroomCatalog({map,packs,dailyHeat:10,housingEnabled:false,premiumEnabled:false});
  expect(unavailable.homes.every(p=>!p.available)).toBe(true);
  expect(unavailable.checkoutEnabled).toBe(false);
});
test("public showroom works without auth or Postgres; non-GET and payment endpoints remain protected",async()=>{
  const srv=await createGameServer({host:"127.0.0.1",port:0,serveStatic:true,trafficCount:0,devMode:true});
  try{
    const response=await fetch(srv.url+"/showroom.html");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Turbo Vice • Showroom");
    const publicRoute=await fetch(srv.url+"/api/shop/showroom");
    expect(publicRoute.status).toBe(200);
    expect(publicRoute.headers.get("cache-control")).toContain("no-store");
    const catalog=await publicRoute.json();
    expect(catalog.cars.length).toBeGreaterThanOrEqual(6);
    expect(catalog.checkoutEnabled).toBe(false);
    expect(catalog.commerceReady).toBe(false);
    expect(catalog).not.toHaveProperty("balance");
    expect((await fetch(srv.url+"/api/shop/showroom",{method:"POST",body:"{}"})).status).toBe(405);
    expect((await fetch(srv.url+"/api/shop/checkout",{method:"POST",body:"{}"})).ok).toBe(false);
    for(const page of ["/landing.html","/lobby.html","/payments.html"])
      expect(await (await fetch(srv.url+page)).text()).toContain("showroom.html");
  }finally{await srv.stop()}
});
test("anonymous catalog never calls auth or SQL, even when checkout is configured",async()=>{
  const map=loadRegionMap("vice-key-1");
  let authentications=0;
  const route=createShopRoutes({auth:{authenticate(){authentications++;return null}},store:{sql:()=>{throw Error("unexpected SQL")}},provider:{stripe:{}},readMap:()=>map});
  const req=new Request("http://test/api/shop/showroom");
  const res=await route(req,new URL(req.url),{},false);
  const data=await res.json();expect(data.checkoutEnabled).toBe(true);expect(data.commerceReady).toBe(true);
  expect(authentications).toBe(0);
  const checkout=new Request("http://test/api/shop/checkout",{method:"POST",body:"{}"});
  expect((await route(checkout,new URL(checkout.url),{},false)).status).toBe(401);
  expect(authentications).toBe(1);
});


test("every advertised car has a real Vice Key photo and matching authored shoot",async()=>{
 const {SHOWROOM_CAR_OFFERS,SEASONAL_CAR_OFFERS}=await import("../../shared/seasonal-car-offers.js");
 const shots=await Bun.file(new URL("../../scripts/showroom-photo-shots.json",import.meta.url)).json();
 const offers=[...SHOWROOM_CAR_OFFERS,...SEASONAL_CAR_OFFERS];
 expect(shots.map(s=>s.id).sort()).toEqual(offers.map(o=>o.id).sort());
 expect(shots.some(s=>s.hour<1)).toBe(true);
 expect(shots.some(s=>s.hour>6&&s.hour<7)).toBe(true);
 expect(shots.some(s=>s.hour>=18&&s.hour<=20)).toBe(true);
 expect(SHOWROOM_CAR_OFFERS.find(o=>o.id==="testarossaVice").paint).toBe("#ff54a4");
 for(const {id} of offers){
  const bytes=await Bun.file(new URL("../../assets/showroom/photos/"+id+".webp",import.meta.url)).arrayBuffer();
  expect(bytes.byteLength).toBeGreaterThan(10000);
  expect(Buffer.from(bytes).subarray(8,12).toString()).toBe("WEBP");
 }
});


test("all sold cosmetic entitlements and actual respray paints have fitted vehicle photography",async()=>{
 const {RESPRAY_PAINTS,canBuyResprayPaint}=await import("../../shared/respray-paints.js");
 const {CARS,allowed}=await import("../../auto-shop/catalog.js");
 const {supportsLiveAfterhoursDecal}=await import("../../shared/afterhours-decals.js");
 const shots=await Bun.file(new URL("../../scripts/showroom-custom-photo-shots.json",import.meta.url)).json();
 expect(shots.filter(s=>s.cosmetic).map(s=>s.cosmetic).sort()).toEqual([...heatCatalog.keys()].sort());
 expect(shots.filter(s=>s.paint).map(s=>s.paint).sort()).toEqual(RESPRAY_PAINTS.map(p=>p.id).sort());
 for(const s of shots){
  if(s.cosmetic){const [slot,item]=s.cosmetic.split(":");const car=CARS.find(c=>c.id===s.id);expect(allowed(car,slot,item)).toBe(true);if(slot==="decal")expect(supportsLiveAfterhoursDecal(s.id)).toBe(true);}
  else expect(canBuyResprayPaint(RESPRAY_PAINTS.find(p=>p.id===s.paint),false,s.id)).toBe(true);
  const bytes=Buffer.from(await Bun.file(new URL("../../assets/showroom/customs/"+s.name+".webp",import.meta.url)).arrayBuffer());
  expect(bytes.length).toBeGreaterThan(10000);expect(bytes.subarray(8,12).toString()).toBe("WEBP");
 }
});
