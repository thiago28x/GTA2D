import {COMPANION_VENUES,dateService} from "./date-venues.js";
import {BAR_COUNTER_SURFACE_Y} from "./bar-layouts.js";
import {interiorColliders,SHOP_COUNTER} from "./interiors.js";
import {residentColliders} from "./interior-life.js";

// Existing occupied stools with authored staff-side delivery marks.
const counter=(x,z,drinkZ,y,staffX,staffZ)=>({
  guest:{x,z},table:{surface:{x,z:drinkZ,y},serve:{x:staffX,z:staffZ}},
});
const y=BAR_COUNTER_SURFACE_Y+.002;
const COUNTERS={
  bar:[
    counter(-2.6,SHOP_COUNTER.stoolZ,-2.90,SHOP_COUNTER.height+.002,-2.6,-3.72),
    counter(2.6,SHOP_COUNTER.stoolZ,-2.90,SHOP_COUNTER.height+.002,2.6,-3.72),
  ],
  tikiBar:[counter(-1.32,-.52,-1.33,y,-1.60,-2.60)],
  neonBar:[counter(-4.34,-2.07,-3.04,y,-4.02,-4.20)],
  fishBar:[counter(2.03,-1.21,-2.11,y,2.03,-3.34)],
};
const CAFES={diner:COMPANION_VENUES.diner,donut:COMPANION_VENUES.donut,gatorGals:COMPANION_VENUES.gator};
export const AMBIENT_SERVICE_TYPES=Object.freeze([...Object.keys(CAFES),...Object.keys(COUNTERS)]);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function planAmbientServings(type,cast) {
  const cafe=CAFES[type], counters=COUNTERS[type];
  if(!cafe && !counters)return [];
  const visit={type,cast,obstacles:[...interiorColliders(type),...residentColliders(cast)]};
  const result=[];
  for(const guest of cast){
    if(guest.vendor || guest.companion || !guest.seat || !guest.serving)continue;
    const table=cafe?.pairs.find(p=>distance(p.player,guest)<.28 || distance(p.partner,guest)<.28) ??
      counters?.find(counter=>distance(counter.guest,guest)<.21)?.table;
    if(!table)continue;
    const service=dateService(visit,cafe,table);
    // Unreachable seating keeps the host at the ordinary service counter.
    if(!service?.outward?.track.length || !service?.returning?.track.length)continue;
    const d=distance(guest,table.surface)||1;
    const point=counters?{x:table.surface.x,z:table.surface.z}:
      {x:table.surface.x+(guest.x-table.surface.x)*.24/d,z:table.surface.z+(guest.z-table.surface.z)*.24/d};
    result.push({guestId:guest.id,kind:guest.serving,service,table:{...table,props:[point]}});
  }
  return result;
}
