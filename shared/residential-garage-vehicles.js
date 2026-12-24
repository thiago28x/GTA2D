import { isPointInParkingBay } from "./building-parking.js";
import { vehicleObstacle } from "./player-physics.js";
import { getVehicleSpec } from "./vehicle-catalog.js";
import { VEHICLE_STATE } from "./protocol.js";

// Project actual outdoor parked cars to the matching interior mat, without
// introducing a new vehicle or transferring ownership. The authoritative
// snapshot is shared with the visitor's client, not other house instances.
export function projectResidentialGarageVehicles(bays,mats,vehicles,priorityNetId=null){
  if(!bays?.length||!mats?.length)return [];
  const all=[...vehicles],used=new Set(),result=[];
  for(let i=0;i<Math.min(bays.length,mats.length);i++){
    const bay=bays[i],mat=mats[i];
    let match=null;
    for(const v of all){
      if(!v||used.has(v.netId)||v.sinking||(v.state??v.netState)===VEHICLE_STATE.WRECKED)continue;
      if((v.driverId||v.driverNetId)&&v.netId!==priorityNetId)continue;
      if(!isPointInParkingBay(bay,v.x,v.z,.35,.45))continue;
      if(!match||v.netId===priorityNetId)match=v;
    }
    if(!match)continue;
    used.add(match.netId);
    const noseIn=Math.cos((match.heading??0)-(bay.heading??0))<0;
    result.push({netId:match.netId,carId:match.modelId??match.carId,colorHex:match.colorHex,
      upgrades:match.upgrades,x:mat.x,z:mat.z,heading:(mat.heading??0)+(noseIn?Math.PI:0)});
  }
  return result;
}
export function residentialGarageCarCollider(car){
  const {x,z,heading,halfW,halfD}=vehicleObstacle({...car,spec:car.spec??getVehicleSpec(car.carId)});
  // Indoor obstacles are static colliders, not outdoor vehicleObstacles.
  // Supply the oriented body so angled garages get the same actual car
  // footprint on server and client rather than an axis-aligned false box.
  return {x,z,rotY:heading,halfW,halfD,body:{halfW,halfD,offsetZ:0}};
}
