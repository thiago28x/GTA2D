// Studio-only draft vocabulary. No story catalog or production state uses it.
export const CATCH_ID = "catch_of_the_day";
export const CATCH_REGION = "vice-key-1";
export const CATCH_ROUTE_KEY = "tv.studio.catch-of-the-day.route.v1";
export const CATCH_COPY_KEY = "tv.studio.catch-of-the-day.copy.v1";
export const CATCH_BOAT = "speedboat";
export const CATCH_PLANE = "seaplane";
export const CATCH_COPY = Object.freeze({
  launch: ["travis-philips", "You two ready to go fishing?"],
  castOff: ["luana-caminos", "If it's fish, why did he tell us not to open it?"],
  splash1: ["travis-philips", "First one down. Luana, try not to fall in."],
  splash2: ["luana-caminos", "I see it. Bring my side around."],
  splash3: ["travis-philips", "That one got away from me a little."],
  miss: ["luana-caminos", "It's still floating. Swing us back around."],
  pickup: ["luana-caminos", "Got it. Keep us moving."],
  reboard: ["luana-caminos", "I'm staying with the boat. Come get me."],
  finish: ["luana-caminos", "Next time, Travis, you get wet."],
});
export const CATCH_STEPS = Object.freeze([
  { id:"launch", label:"Cast off from Redban Marina.", anchor:"Marina launch" },
  { id:"splash1", label:"Bring Luana alongside the first floating parcel.", anchor:"First splash" },
  { id:"splash2", label:"Circle in for the second parcel.", anchor:"Second splash" },
  { id:"splash3", label:"Find the wide drop and bring Luana alongside.", anchor:"Third splash" },
  { id:"finish", label:"Slow down and tie up at Aster Coast Dock 5.", anchor:"Finish berth" },
].map(s => Object.freeze({ ...s, type:"water_pickup", mode:"vehicle" })));
export const CATCH_CARD = Object.freeze({
  id:CATCH_ID, title:"Catch of the Day", briefing:"Travis is flying. Luana is riding shotgun. Take the speedboat and collect his three drops.",
  studioDraft:true, steps:CATCH_STEPS,
});
const INITIAL = {
  launch:{x:-21.5,z:-76.5,heading:1.7},
  drops:[{x:5,z:-74,radius:5},{x:70,z:-78,radius:5},{x:145,z:-85,radius:5}],
  finish:{x:171.57,z:-78.63,heading:1.34,radius:5.5},
  plane:[{x:-44,z:-87,altitude:12},{x:7,z:-79,altitude:9,drop:0},
    {x:73,z:-84,altitude:10,drop:1},{x:142,z:-93,altitude:11,drop:2},{x:195,z:-104,altitude:15}],
};
const finite = Number.isFinite;
const round = n => Math.round(n*100)/100;
const yaw = n => Math.atan2(Math.sin(n),Math.cos(n));
export const newCatchRoute = () => structuredClone(INITIAL);
export function normalizeCatchRoute(raw) {
  const xy = p => p && finite(p.x) && finite(p.z) && Math.abs(p.x) <= 10000 && Math.abs(p.z) <= 10000;
  const radius = p => finite(p.radius) && p.radius >= 1 && p.radius <= 25;
  if (!xy(raw?.launch) || !finite(raw.launch.heading) || !xy(raw.finish) ||
      !radius(raw.finish) || !finite(raw.finish.heading) || !Array.isArray(raw.drops) ||
      raw.drops.length !== 3 || !raw.drops.every(p => xy(p) && radius(p)) ||
      !Array.isArray(raw.plane) || raw.plane.length < 5 ||
      !raw.plane.every(p => xy(p) && finite(p.altitude) && p.altitude >= 2 && p.altitude <= 100 &&
        (p.drop === undefined || Number.isInteger(p.drop) && p.drop >= 0 && p.drop < 3)) ||
      raw.plane[0].drop !== undefined || raw.plane.at(-1).drop !== undefined ||
      raw.plane.filter(p=>p.drop !== undefined).map(p=>p.drop).join() !== "0,1,2") return null;
  const point = p => ({x:round(p.x),z:round(p.z)});
  return {
    launch:{...point(raw.launch),heading:yaw(raw.launch.heading)},
    drops:raw.drops.map(p=>({...point(p),radius:round(p.radius)})),
    finish:{...point(raw.finish),heading:yaw(raw.finish.heading),radius:round(raw.finish.radius)},
    plane:raw.plane.map(p=>({...point(p),altitude:round(p.altitude),
      ...(p.drop !== undefined ? {drop:p.drop} : {})})),
  };
}
export function readCatchRoute(storage) {
  try { return normalizeCatchRoute(JSON.parse(storage.getItem(CATCH_ROUTE_KEY))) ?? newCatchRoute(); }
  catch { return newCatchRoute(); }
}
export function normalizeCatchCopy(raw) {
  return Object.fromEntries(Object.entries(CATCH_COPY).map(([key,[,fallback]])=>
    [key, typeof raw?.[key] === "string" && raw[key].trim() && raw[key].length <= 240 ? raw[key].trim() : fallback]));
}
export const catchBoatPoints = ({launch,drops,finish}) => [launch,...drops,finish];
export const catchDistance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export function isCatchApproach(boat, parcel) {
  const dx=parcel.x-boat.x,dz=parcel.z-boat.z;
  // Done-Zi passenger is +Z in the boat's +X-forward body space.
  // In the world that projects to (-cos(yaw), sin(yaw)).
  const side=-dx*Math.cos(boat.heading)+dz*Math.sin(boat.heading);
  return catchDistance(boat,parcel) <= parcel.radius && side >= -0.3 && Math.abs(boat.speed) <= 9;
}
export function catchFlightLeg(route, dropIndex) {
  const start = dropIndex>0 ? route.plane.findIndex(p=>p.drop===dropIndex-1) : 0;
  const end = route.plane.findIndex(p=>p.drop===dropIndex);
  return route.plane.slice(start,end+1);
}
export function catchFlightPose(path, distance) {
  const heading = (a,b) => Math.atan2(b.x-a.x,b.z-a.z);
  for (let i=1;i<path.length;i++) {
    const a=path[i-1],b=path[i],n=catchDistance(a,b);
    if (distance<=n || i===path.length-1) {
      const t=Math.max(0,Math.min(1,distance/Math.max(n,1e-6)));
      return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,altitude:a.altitude+(b.altitude-a.altitude)*t,
        heading:heading(a,b),done:i===path.length-1 && distance>=n};
    }
    distance-=n;
  }
  return null;
}
