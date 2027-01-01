import { dateRoute, insideWalkable } from "./date-venues.js";
import { FOLLOW_GAP, companionTravelDistance, followCompanionPoint } from "./companions.js";

const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
function freeInterior(visit,p,radius=.42,ignore=null) {
  return insideWalkable(visit,p,radius) &&
    !visit.cast.some(a=>a!==ignore && a.companion && distance(a,p)<.68);
}

export function insideSpot(visit,point=visit.position,ignore=null) {
  for (const d of [1.2,1.8,2.4]) {
    for (const off of [1.57,-1.57,2.35,-2.35,0,Math.PI]) {
      const h=point.heading+off;
      const p={x:point.x+Math.sin(h)*d,z:point.z+Math.cos(h)*d,heading:point.heading};
      if(freeInterior(visit,p,.25,ignore)) return p;
    }
  }
  return null;
}

// Keep transient routing out of the cast sent over the wire.
const routes = new WeakMap();
export function followInside(visit,actor,leader,dt) {
  const distanceLeft = distance(actor,leader);
  if (distanceLeft <= FOLLOW_GAP) {
    routes.delete(actor);
    return false;
  }
  const stand = point=>freeInterior(visit,point,.25,actor);
  let state = routes.get(actor);
  if (!state) {
    state = {x:actor.x,z:actor.z,stalled:0};
    routes.set(actor,state);
  }
  if (distance(actor,state)>.4) {
    state.x=actor.x;
    state.z=actor.z;
    state.stalled=0;
    state.tried=false;
  }
  state.stalled+=dt;
  if (distanceLeft>12 || state.stalled>2.5) {
    const spot=insideSpot(visit,leader,actor);
    if (spot) {
      routes.delete(actor);
      Object.assign(actor,spot);
      return true;
    }
  }
  // Use the room's furniture-aware route only after local steering stalls.
  if (state.stalled>.6 && !state.tried) {
    state.tried=true;
    state.path=dateRoute(visit,actor,leader,.25,stand);
  }
  const path=state.path;
  while (path?.length && distance(actor,path[0])<.1) path.shift();
  const target=path?.length>1 ? path[0] : leader;
  return followCompanionPoint(actor,target,companionTravelDistance(leader,dt),stand,null,
    target===leader ? FOLLOW_GAP : 0);
}
