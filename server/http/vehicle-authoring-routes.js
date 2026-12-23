import { isDirectMapEditorRequest } from "./map-save-guard.js";
import { readJson } from "./util.js";
import { saveVehiclePerformance, saveVehiclePrice, VEHICLE_PRICE_ROUTE } from "../vehicle-performance-store.js";
import { handleTrafficPopulation, TRAFFIC_POPULATION_ROUTE } from "../traffic-population-store.js";

export const VEHICLE_PERFORMANCE_ROUTE = "/__save-vehicle-performance";

export function isVehicleAuthoringRequest(req, pathname = new URL(req.url).pathname) {
  return pathname === TRAFFIC_POPULATION_ROUTE ||
    (req.method === "PUT" && (pathname === VEHICLE_PERFORMANCE_ROUTE || pathname === VEHICLE_PRICE_ROUTE));
}

// One capability for the normal local game server and the older standalone
// editor. Even a direct localhost request must not modify a production server.
export async function handleVehicleAuthoringRequest(req,{enabled,remoteAddress,catalogPath,trafficPath,headers={}}) {
  const pathname = new URL(req.url).pathname;
  if (!isVehicleAuthoringRequest(req,pathname)) return null;
  const reply = (body,status=200)=>Response.json(body,{status,headers});
  if (!enabled || !isDirectMapEditorRequest(req,remoteAddress)) {
    return reply({ok:false,error:"forbidden",message:"Direct local editor only."},403);
  }
  if(pathname===TRAFFIC_POPULATION_ROUTE)return handleTrafficPopulation(req,trafficPath,headers);
  const body = await readJson(req);
  if (body.bad) return reply({ok:false,error:"bad_request",message:"Invalid JSON body."},400);
  try {
    const performance = pathname === VEHICLE_PERFORMANCE_ROUTE;
    const result = performance
      ? await saveVehiclePerformance(catalogPath,body.value)
      : await saveVehiclePrice(catalogPath,body.value);
    if (!result.ok && performance)
      return reply({...result,code:"invalid_vehicle_performance"},400);
    return reply(result,result.ok?200:400);
  } catch (error) {
    return reply({ok:false,error:"vehicle_catalog_write_failed",message:error?.message??String(error)},500);
  }
}
