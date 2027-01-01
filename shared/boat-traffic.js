import { createBoatNavigator, distanceToBoatLegSq, isBoatTrafficObstacle } from "./boat-navigation.js";
import { NET_DEFAULTS, PLAYER_MODE, VEHICLE_STATE } from "./protocol.js";
import { getVehicleSpec, rollVehiclePaletteColor } from "./vehicle-catalog.js";

export const AMBIENT_BOAT_MODELS = Object.freeze(["speedboat", "jetSki", "airboat", "sailboat"]);
const CRUISE = Object.freeze({ jetSki: 7.2, speedboat: 5.8, airboat: 5.2, sailboat: 4.1 });
const MAX_FLEET = 6;
const REFILL_DELAY = 24;
const BRAKE = 5;
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
const yawTo = (a,b) => Math.atan2(b.x-a.x,b.z-a.z);

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s,1664525)+1013904223) >>> 0)/4294967296);
}

function isVisible(p,observers) {
  return observers.some(q => distance(p,q) <= NET_DEFAULTS.INTEREST_RADIUS);
}

function hullRadius(spec) {
  if (spec?.category === "aircraft") return 4.25;
  return Math.max(1.15,(spec?.radius || 1.45)*1.35);
}

function obstaclePoints(registry,boat,range,observers) {
  const points = [];
  const radius = hullRadius(boat.spec);
  for (const id of registry.grid.queryRadius(boat.x,boat.z,range)) {
    const other = registry.vehicles.get(id);
    if (id === boat.netId || !other || (other.altitude || 0) > 2.5 || !isBoatTrafficObstacle(other.spec)) continue;
    points.push({ x:other.x,z:other.z, radius:radius+hullRadius(other.spec)+.75 });
  }
  for (const p of observers) {
    if ((!p.passive || p.mode === PLAYER_MODE.SWIMMING) && distance(boat,p) < range) {
      points.push({ x:p.x,z:p.z,radius:radius+1.1 });
    }
  }
  return points;
}

function clearOfTraffic(a,b,points) {
  return points.every(p => {
    const r2 = p.radius*p.radius;
    const start = (a.x-p.x)**2+(a.z-p.z)**2;
    // A player or another craft can cut in next to a stopped hull. Let the
    // boat move *away* from an already-overlapping buffer, never toward it.
    if (start < r2 && (a.x-p.x)*(b.x-a.x)+(a.z-p.z)*(b.z-a.z) > 0) return true;
    return distanceToBoatLegSq(a,b,p.x,p.z) >= r2;
  });
}

function spawnOnTrip(path,fraction) {
  let length = 0;
  for (let i=1;i<path.length;i++) length += distance(path[i-1],path[i]);
  let travel = fraction*length;
  for (let i=1;i<path.length;i++) {
    const a=path[i-1], b=path[i], leg=distance(a,b);
    if (leg < .01) continue;
    if (travel <= leg) return { x:a.x+(b.x-a.x)*travel/leg,z:a.z+(b.z-a.z)*travel/leg,heading:yawTo(a,b),next:i };
    travel -= leg;
  }
  return null;
}

export class AmbientBoatTraffic {
  constructor(registry,{ map,parkedVehicles,colliders,seed,enabled }) {
    this.slots = [];
    if (!enabled) return;
    this.navigator = createBoatNavigator(map,parkedVehicles,colliders);
    if (!(this.navigator?.destinations.length >= 2)) return;
    this.rng = seeded((seed || 2027)^0x8d1367ab);
    const fleet = Math.min(MAX_FLEET,this.navigator.destinations.length*2);
    for (let i=0;i<fleet;i++) {
      const modelId = AMBIENT_BOAT_MODELS[Math.floor(this.rng()*AMBIENT_BOAT_MODELS.length)];
      const slot = { modelId, cruise:CRUISE[modelId]*(.9+this.rng()*.19), id:null, refill:i*.35,
        blocked:0, wait:0, atPier:null, destination:null, path:null, next:1 };
      this.slots.push(slot);
    }
  }

  candidates(slot,fromId) {
    // Avoid queues at the same dock when alternatives exist; chance breaks
    // ties so a boat never gets a hard-coded itinerary.
    return this.navigator.destinations.filter(p => p.id !== fromId).map(p => ({
      pier:p, score:this.rng()+this.slots.reduce((n,s) => n+Number(s!==slot&&s.id!=null&&s.destination===p.id),0),
    })).sort((a,b) => a.score-b.score).map(p => p.pier);
  }

  *plan(slot,from,fromId,avoid = null,exclude = null) {
    let attempts = 0;
    for (const pier of this.candidates(slot,fromId)) {
      if (pier.id === exclude) continue;
      if (++attempts > (avoid ? 2 : 3)) break;
      const path = yield* this.navigator.planTrip(from,pier,avoid);
      if (path) return { path,destination:pier.id };
    }
    return null;
  }

  assign(slot,trip,pose,next = 1) {
    Object.assign(slot,trip,{ next,blocked:0,wait:0,atPier:null,lastX:pose.x,lastZ:pose.z });
  }

  nearbyArrival(slot) {
    // An occupied coastline should not spend minutes outside the entire
    // ambient fleet's routes. Reserve at most one arrival for an underserved
    // pier; the boat still travels from outside every viewer's interest.
    const radius=NET_DEFAULTS.INTEREST_RADIUS;
    for(const observer of this.observers){
      if(observer.interior)continue;
      if(this.slots.some(other=>other!==slot&&other.id!=null&&other.path?.some(
        (point,i)=>i>=other.next-1&&distance(point,observer)<=radius*.64)))continue;
      let best=null,wanted=radius*.62;
      for(const d of this.navigator.destinations){
        const gap=distance(d.points[0],observer);
        if(gap<wanted){best=d;wanted=gap;}
      }
      if(best)return {destination:best,observer};
    }
    return null;
  }

  validReplacement(registry,slot,previous,recovering) {
    return !previous || (registry.vehicles.get(previous.netId)===previous &&
      previous.state===(recovering?VEHICLE_STATE.TRAFFIC:VEHICLE_STATE.PARKED) &&
      (!recovering||slot.blocked>=3) && !previous.driverId && !previous.storyScripted &&
      !previous.ownedVehicleId && !isVisible(previous,this.observers));
  }

  spawnTrip(registry,slot,trip,spec,previous,recovering,focus=null) {
    if(!this.validReplacement(registry,slot,previous,recovering))return false;
    const observers=this.observers, start=.12+this.rng()*.74;
    let best=null,bestDistance=Infinity;
    for(let i=0;i<(focus?16:8);i++){
      const t=focus ? (i+.5)/16 : .08+((start+i*.143)%1)*.84;
      const pos=spawnOnTrip(trip.path,t);
      if(!pos||isVisible(pos,observers)||!this.navigator.clear(pos.x,pos.z))continue;
      const points=obstaclePoints(registry,{...pos,spec,netId:previous?.netId},17,observers);
      if(!clearOfTraffic(pos,pos,points))continue;
      if(!focus){best=pos;break;}
      const d=distance(pos,focus);
      if(d<bestDistance){best=pos;bestDistance=d;}
    }
    if(!best)return false;
    if(previous)registry.removeVehicle(previous.netId);
    const boat=registry.spawnVehicle({x:best.x,z:best.z,heading:best.heading,modelId:slot.modelId,
      colorHex:rollVehiclePaletteColor(spec,this.rng),speed:slot.cruise,tick:this.tick,state:VEHICLE_STATE.TRAFFIC});
    slot.id=boat.netId;
    slot.refill=REFILL_DELAY;
    this.assign(slot,trip,boat,best.next);
    return true;
  }

  *refill(registry,slot,previous=null,recovering=false) {
    const spec=getVehicleSpec(slot.modelId);
    if(!this.validReplacement(registry,slot,previous,recovering))return false;
    const arrival=this.nearbyArrival(slot);
    if(arrival){
      const d=arrival.destination, focus=arrival.observer;
      const origins=this.navigator.destinations.filter(other=>other!==d&&!isVisible(other.points[0],this.observers))
        .sort((a,b)=>distance(a.points[0],focus)-distance(b.points[0],focus));
      for(const origin of origins.slice(0,3)){
        const path=yield* this.navigator.planTrip(origin.points[0],d);
        const trip=path?{path,destination:d.id}:null;
        if(trip&&this.spawnTrip(registry,slot,trip,spec,previous,recovering,focus))return true;
        if(!this.validReplacement(registry,slot,previous,recovering))return false;
      }
    }
    for(const origin of this.candidates(slot,null).slice(0,3)){
      const trip=yield* this.plan(slot,origin.points[0],origin.id);
      if(trip&&this.spawnTrip(registry,slot,trip,spec,previous,recovering))return true;
      if(!this.validReplacement(registry,slot,previous,recovering))return false;
    }
    slot.refill=3+this.rng()*3;
    return false;
  }

  *reroute(registry,slot,boat,points) {
    const from = { x:boat.x,z:boat.z }, rerouting = slot.blocked > 3;
    const avoid = (a,b) => clearOfTraffic(a,b,points);
    const detour = rerouting ? avoid : null;
    let trip=null;
    if(!rerouting){
      const arrival=this.nearbyArrival(slot)?.destination;
      if(arrival && arrival.id!==slot.atPier){
        const path=yield* this.navigator.planTrip(from,arrival);
        if(path)trip={path,destination:arrival.id};
      }
    }
    trip ??= (yield* this.plan(slot,from,slot.atPier,detour,rerouting ? slot.destination : null))
      ?? (rerouting ? yield* this.plan(slot,from,slot.atPier,avoid) : null);
    if (registry.vehicles.get(boat.netId) !== boat || boat.state !== VEHICLE_STATE.TRAFFIC ||
        boat.riderDead || boat.driverId || boat.storyScripted || boat.ownedVehicleId ||
        distance(from,boat) > .6) return;
    if (trip) {
      // Search is cooperative. Rebase the first edge if contact moved the hull.
      if (distance(from,boat) > .05 && !this.navigator.clearLeg(boat,trip.path[1])) return;
      this.assign(slot,trip,boat);
      return;
    }
    slot.wait = 2.2+this.rng()*2.4;
    if (!slot.path) slot.blocked += slot.wait;
    if (slot.blocked >= 19 && !isVisible(boat,this.observers)) {
      // A failed visible recovery waits and retries. Only an unseen ambient
      // boat can be recycled, and the spawn still requires a safe clear spot.
      yield* this.refill(registry,slot,boat,true);
    }
  }

  advancePlanning() {
    const work = this.planning;
    if (!work) return;
    // Bounded cooperative work; no uninterrupted A* on the room thread.
    const deadline = performance.now()+1.2;
    for (let i=0;i<16;i++) {
      if (work.next().done) { this.planning = null; return; }
      if (performance.now() >= deadline) return;
    }
  }

  step(registry,dt,tick,observers) {
    const step = clamp(dt,0,.1);
    if (!step) return;
    this.observers = observers;
    this.tick = tick;
    this.advancePlanning();
    for (const slot of this.slots) {
      const boat = registry.vehicles.get(slot.id);
      if (boat?.storyScripted || boat?.ownedVehicleId || boat?.driverId) continue;
      if (!boat || boat.state !== VEHICLE_STATE.TRAFFIC || boat.riderDead) {
        if (boat?.riderDead && boat.state === VEHICLE_STATE.TRAFFIC) {
          boat.state = VEHICLE_STATE.COASTING;
          boat.dirtyTick = tick;
        }
        if (boat && (boat.state !== VEHICLE_STATE.PARKED || isVisible(boat,observers))) continue;
        if ((slot.refill -= step) <= 0 && !this.planning) {
          this.planning = this.refill(registry,slot,boat);
        }
        continue;
      }

      const points = obstaclePoints(registry,boat,18,observers);
      let target = slot.path?.[slot.next];
      const pushed = distance(boat,{ x:slot.lastX,z:slot.lastZ }) > .25;
      if (pushed && target && !this.navigator.clearLeg(boat,target)) {
        slot.path = null; target = null; slot.blocked = 3;
        boat.speed = 0;
      }
      if (target && distance(boat,target) < .06) {
        target = slot.path[++slot.next];
        if (!target) {
          slot.atPier = slot.destination;
          slot.path = null;
          slot.wait = 1.5+this.rng()*3;
          slot.blocked = 0;
          boat.speed = 0;
          boat.dirtyTick = tick;
        }
      }
      slot.wait = Math.max(0,slot.wait-step);
      if (slot.wait === 0 && (!target || slot.blocked > 3) && !this.planning) {
        this.planning = this.reroute(registry,slot,boat,points);
      }
      slot.lastX = boat.x; slot.lastZ = boat.z;
      if (!target) continue;
      const remaining = distance(boat,target);
      const desiredHeading = yawTo(boat,target);
      const angle = Math.atan2(Math.sin(desiredHeading-boat.heading),Math.cos(desiredHeading-boat.heading));
      const turn = clamp(angle,-boat.spec.turnRate*step*.73,boat.spec.turnRate*step*.73);
      const lookout = Math.min(remaining,Math.max(4,boat.speed*1.15));
      const ahead = { x:boat.x+Math.sin(desiredHeading)*lookout,z:boat.z+Math.cos(desiredHeading)*lookout };
      const clear = clearOfTraffic(boat,ahead,points);
      slot.blocked = clear ? 0 : slot.blocked+step;
      const desired = clear && Math.abs(angle-turn)<.24
        ? Math.min(slot.cruise,Math.sqrt(2*BRAKE*remaining))
        : 0;
      const speed = clamp(desired,Math.max(0,boat.speed-BRAKE*step),boat.speed+2.5*step);
      const advance = Math.min(remaining,speed*step);
      const next = { x:boat.x+Math.sin(desiredHeading)*advance,z:boat.z+Math.cos(desiredHeading)*advance };
      const inWater = !advance || this.navigator.clear(next.x,next.z);
      const safe = inWater && (!advance || clearOfTraffic(boat,next,points));
      if (!inWater) {
        // A last-resort guard for edited terrain and very thin bridge edges.
        // The next plan starts from this still-safe position.
        slot.path = null;
        slot.blocked = Math.max(slot.blocked,3.1);
      }
      if (advance && safe) {
        boat.x = next.x; boat.z = next.z;
        slot.lastX = boat.x; slot.lastZ = boat.z;
        registry.grid.upsert(boat.netId,boat.x,boat.z);
      }
      boat.heading = Math.atan2(Math.sin(boat.heading+turn),Math.cos(boat.heading+turn));
      boat.speed = safe && advance < remaining ? speed : 0;
      boat.dirtyTick = tick;
    }
  }
}
