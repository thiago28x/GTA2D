import {expect,test} from "bun:test";
import {HOLIDAY_CAR_MODELS,isHolidayCar} from "../../shared/holiday-car-models.js";
import {VEHICLE_SPECS,isPremiumVehicle,pickWeightedVehicle} from "../../shared/vehicle-catalog.js";
import {getAllowedVehicleIdsForSpot} from "../../shared/parking-spots.js";
import {canEnableInTraffic,TRAFFIC_OVERRIDES,trafficOverride} from "../../shared/vehicle-traffic-overrides.js";
import {VehicleRegistry} from "../../shared/vehicle-registry.js";
import {getVehicleKind,DEALERSHIP_CATALOG} from "../../shared/vehicle-ownership.js";
import {hasCompanionSeat,companionPassengerDoor} from "../../shared/companions.js";
import {fitCompanionSeat} from "../../cars3d/passenger-seat.js";
import {createResprayCheckout} from "../../shared/respray-checkout.js";
import {resprayGarage} from "../../shared/pay-n-spray-location.js";
import {PLAYER_MODE,VEHICLE_STATE} from "../../shared/protocol.js";
import {loadRegionMap} from "../world/map-loader.js";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";

test("collector road specs are permanent, comparable and cannot be ordinary stock even with explicit traffic overrides",()=>{
  const entries=Object.values(HOLIDAY_CAR_MODELS), ids=entries.map(a=>a.id);
  expect(entries).toHaveLength(4);
  for(const entry of entries){
    const spec=VEHICLE_SPECS[entry.id];
    expect(isHolidayCar(entry.id)).toBe(true);
    expect(isPremiumVehicle(entry.id)).toBe(true);
    expect(spec.price).toBeNull();
    expect(spec.pools).toEqual([]);
    expect(spec.rarityWeight).toBe(0);
    expect(getVehicleKind(entry.id)).toBe("car");
    expect(DEALERSHIP_CATALOG.some(d=>d.modelId===entry.id)).toBe(false);
    expect(hasCompanionSeat(entry.id)).toBe(true);
    expect(fitCompanionSeat(entry.id,null,entry)).toEqual(entry.passengerSeat);
    expect(companionPassengerDoor({modelId:entry.id}).side).toBeCloseTo(entry.width/2+.35);
    expect(spec.maxSpeed).toBeLessThanOrEqual(VEHICLE_SPECS[entry.donor].maxSpeed);
    expect(spec.accel).toBeLessThanOrEqual(VEHICLE_SPECS[entry.donor].accel);
    expect(canEnableInTraffic(spec)).toBe(false);
    const old=TRAFFIC_OVERRIDES[entry.id];
    try{
      TRAFFIC_OVERRIDES[entry.id]={traffic:true,weight:1000000};
      expect(trafficOverride(entry.id)).toBeNull();
      expect(ids).not.toContain(pickWeightedVehicle(()=>.99999,{pool:"traffic"}).modelId);
    }finally{
      if(old===undefined)delete TRAFFIC_OVERRIDES[entry.id];
      else TRAFFIC_OVERRIDES[entry.id]=old;
    }
  }
  expect(getAllowedVehicleIdsForSpot({allowedModels:ids,allowedCategories:["sports","classic","exotic"]}).some(id=>ids.includes(id))).toBe(false);
  const registry=new VehicleRegistry({trafficCount:0,parkedVehicles:ids.map((modelId,i)=>({modelId,x:i*5,z:0,heading:0}))});
  expect(registry.vehicles.size).toBe(0);
  // Stored owner delivery still creates the correct runtime model (no ownership mutation).
  for(const modelId of ids){const car=registry.spawnVehicle({modelId,x:25,z:15,ownedVehicleId:modelId,ownerId:"owner"});expect(car.modelId).toBe(modelId);}
  const map=structuredClone(loadRegionMap("vice-key-1"));
  map.terrain={...map.terrain,noParkedVehicles:true};
  map.objects.push(...ids.map((modelId,i)=>({id:"seasonal-authored-qa-"+i,source:"added",assetType:"car:"+modelId,pos:[i*4,0,0]})));
  expect(buildIslandStaticLayout({map}).initialParkedVehicles.some(v=>ids.includes(v.modelId))).toBe(false);
});

test("seasonal paint cannot be changed through a forged ordinary Pay 'n Spray quote",async()=>{
  const map=loadRegionMap("vice-key-1"),player={id:"owner",vehicleId:1,mode:PLAYER_MODE.IN_VEHICLE,money:100000};
  for(const entry of Object.values(HOLIDAY_CAR_MODELS)){
    let debit=0;
    const car={...resprayGarage(map).apron,netId:1,modelId:entry.id,state:VEHICLE_STATE.DRIVEN,driverId:player.id,speed:0,colorHex:entry.color};
    const checkout=createResprayCheckout({map,players:new Map([[player.id,player]]),vehicles:new Map([[1,car]]),store:{async applyEconomyTx(){debit++;throw Error("unexpected debit");}}});
    expect(await checkout.handle(player.id,"quote")).toMatchObject({ok:false,error:"EDITION_PAINT_LOCKED"});
    expect(await checkout.handle(player.id,"confirm",{quoteId:"invalid",paintId:"coral"})).toMatchObject({ok:false});
    expect(debit).toBe(0);
    expect(car.colorHex).toBe(entry.color);
  }
});
