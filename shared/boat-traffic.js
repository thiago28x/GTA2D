import { createBoatNavigator, distanceToBoatLegSq, isBoatTrafficObstacle } from "./boat-navigation.js";
import { NET_DEFAULTS, PLAYER_MODE, VEHICLE_STATE } from "./protocol.js";
import { MAP_ONE_OFFSHORE_LIMIT, mapOneSeaCrossing } from "./map-one-offshore-traffic.js";
import { getVehicleSpec, rollVehiclePaletteColor } from "./vehicle-catalog.js";

export const AMBIENT_BOAT_MODELS = Object.freeze(["speedboat", "jetSki", "airboat", "sailboat"]);
const CRUISE = Object.freeze({ jetSki: 7.2, speedboat: 5.8, airboat: 5.2, sailboat: 4.1 });
const MAX_FLEET = 6;
const MAP_ONE_PIER_FLEET = 15;
const MAP_ONE_WORLD_FLEET = 20;
const MAP_ONE_LOCAL_FLOW = 4;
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
  if (registry.pirateTrafficNear) {
    for (const pirate of registry.pirateTrafficNear(boat.x,boat.z,range)) {
      if (!pirate.down)points.push({ x:pirate.x,z:pirate.z,radius:radius+2.65 });
    }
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

// Keep one passing side until the waypoint sequence clears. Try the other
// side only if the first cannot fit the hull in the channel. All marching
// uses the existing bounded turn/brake and checks the live traffic again.
function planPass(boat,target,points,navigator,preferred) {
  const l=distance(boat,target);
  if(l<5)return null;
  const fx=(target.x-boat.x)/l,fz=(target.z-boat.z)/l;
  const look=Math.min(l,Math.max(10,boat.speed*2.2));
  const ahead={x:boat.x+fx*look,z:boat.z+fz*look};
  let blocker=null, nearest=Infinity;
  for(const o of points){
    const along=(o.x-boat.x)*fx+(o.z-boat.z)*fz;
    if(along<-.8||along>look+o.radius||along>=nearest||
       distanceToBoatLegSq(boat,ahead,o.x,o.z)>=o.radius*o.radius)continue;
    blocker=o;nearest=along;
  }
  if(!blocker)return null;
  const offset=blocker.radius+1.1,back=Math.min(Math.max(2,nearest*.55),blocker.radius+1);
  const past=blocker.radius+2.1;
  if(l<nearest+past+2)return null;
  for(const side of [preferred,-preferred]){
    const x=blocker.x+fz*offset*side,z=blocker.z-fx*offset*side;
    const enter={x:x-fx*back,z:z-fz*back},leave={x:x+fx*past,z:z+fz*past};
    const aheadOnRoute=Math.min(l,nearest+past+5);
    const rejoin={x:boat.x+fx*aheadOnRoute,z:boat.z+fz*aheadOnRoute};
    if(navigator.clearLeg(boat,enter)&&navigator.clearLeg(enter,leave)&&navigator.clearLeg(leave,rejoin)&&
       clearOfTraffic(boat,enter,points)&&clearOfTraffic(enter,leave,points)&&clearOfTraffic(leave,rejoin,points))
      return {waypoints:[enter,leave,rejoin],next:0,side,target,age:0};
  }
  return null;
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
    this.openSeaEnabled=map?.regionId==="vice-key-1";
    this.seaClock=0;
    this.seaProbeAt=.65;
    this.seaProbeCursor=0;
    const fleet = Math.min(this.openSeaEnabled?MAP_ONE_PIER_FLEET:MAX_FLEET,this.navigator.destinations.length*2);
    for (let i=0;i<fleet;i++) {
      const modelId = AMBIENT_BOAT_MODELS[Math.floor(this.rng()*AMBIENT_BOAT_MODELS.length)];
      const slot = { modelId, cruise:CRUISE[modelId]*(.9+this.rng()*.19), id:null, refill:i*(this.openSeaEnabled ? .12 : .35),
        blocked:0, wait:0, atPier:null, destination:null, path:null, next:1 };
      this.slots.push(slot);
    }
    this.observers=[];
    this.tick=0;
    if(this.openSeaEnabled){
      const anchors=this.navigator.destinations.map(d=>d.points[0]);
      const center={x:anchors.reduce((n,a)=>n+a.x,0)/anchors.length,z:anchors.reduce((n,a)=>n+a.z,0)/anchors.length};
      // Spread background vessels over navigable sea sectors rather than
      // concentrating every route around the same handful of harbor mouths.
      const minX=Math.min(...anchors.map(a=>a.x))-90,maxX=Math.max(...anchors.map(a=>a.x))+90;
      const minZ=Math.min(...anchors.map(a=>a.z))-90,maxZ=Math.max(...anchors.map(a=>a.z))+90;
      const sectors=[];
      for(let x=Math.floor(minX/60)*60;x<=maxX;x+=60)for(let z=Math.floor(minZ/60)*60;z<=maxZ;z+=60){
        const a={x,z};
        if(!this.navigator.clear(x,z)||Math.min(...anchors.map(p=>distance(p,a)))>155)continue;
        sectors.push({...a,heading:yawTo(center,a)});
      }
      // Greedy spatial coverage, one sector per initial boat, deterministic
      // seeded tie-breaking. Remaining sectors serve as refill alternatives.
      const remaining=sectors.map(a=>({...a,jitter:this.rng()*5}));
      const chosen=[];
      while(remaining.length&&chosen.length<MAP_ONE_WORLD_FLEET){
        let best=0,score=-Infinity;
        for(let i=0;i<remaining.length;i++){
          const a=remaining[i];
          const gap=chosen.length?Math.min(...chosen.map(b=>distance(a,b))):-distance(a,center);
          if(gap+a.jitter>score){best=i;score=gap+a.jitter;}
        }
        chosen.push(remaining.splice(best,1)[0]);
      }
      this.seaAnchors=[...chosen,...remaining];
      this.seaAnchorCursor=0;
      // The ocean is already alive at room creation, not empty until a
      // swimmer triggers enough extra crossings.
      for(let i=0;i<MAP_ONE_WORLD_FLEET;i++){
        this.spawnWorldBoat(registry,this.seaAnchors[i]);
      }
    }
  }

  // A new safe leg for a moving or stalled free-roaming hull. Choose a
  // direction once, not a target player; stay in water and keep traffic clear.
  seaLeg(from,heading,points){
    const side=this.rng()<.5?-1:1;
    for(const length of [82,52,32]){
      for(const angle of [0,.48,-.48,1.04,-1.04,1.65,-1.65,Math.PI]){
        const h=heading+angle*side;
        const end={x:from.x+Math.sin(h)*length,z:from.z+Math.cos(h)*length};
        const short={x:from.x+Math.sin(h)*Math.min(16,length),z:from.z+Math.cos(h)*Math.min(16,length)};
        if(!this.navigator.clear(end.x,end.z)||!clearOfTraffic(from,short,points)||!this.navigator.clearLeg(from,end))continue;
        return {path:[{x:from.x,z:from.z},end],destination:null,heading:h};
      }
    }
    return null;
  }

  spawnWorldBoat(registry,anchor){
    if(!anchor)return false;
    const modelId=AMBIENT_BOAT_MODELS[Math.floor(this.rng()*AMBIENT_BOAT_MODELS.length)];
    const spec=getVehicleSpec(modelId);
    const side=this.rng()<.5?-1:1;
    for(const offset of [0,12,24,36]){
      for(const angle of [0,.7,-.7,1.4,-1.4]){
        const h=anchor.heading+angle*side;
        const pos={x:anchor.x+Math.sin(h)*offset,z:anchor.z+Math.cos(h)*offset};
        if(!this.navigator.clear(pos.x,pos.z)||isVisible(pos,this.observers))continue;
        if(registry.grid.queryRadius(pos.x,pos.z,28).some(id=>{
          const v=registry.vehicles.get(id);
          return v?.spec?.category==="watercraft"&&v.state===VEHICLE_STATE.TRAFFIC;
        }))continue;
        const points=obstaclePoints(registry,{...pos,spec},20,this.observers);
        if(!clearOfTraffic(pos,pos,points))continue;
        const leg=this.seaLeg(pos,h+side*Math.PI/2,points);
        if(!leg)continue;
        const cruise=CRUISE[modelId]*(.9+this.rng()*.23);
        const boat=registry.spawnVehicle({...pos,heading:leg.heading,modelId,
          colorHex:rollVehiclePaletteColor(spec,this.rng),speed:cruise,tick:this.tick,state:VEHICLE_STATE.TRAFFIC});
        boat.ambientWaterTraffic=true;
        const slot={id:boat.netId,modelId,cruise,openSea:true,worldAnchor:anchor,lastSeenAt:this.seaClock,refill:0};
        this.assign(slot,leg,boat);
        this.slots.push(slot);
        return true;
      }
    }
    return false;
  }

  continueSea(registry,slot,boat,points){
    let heading=boat.heading+(.5-this.rng())*.9;
    if(slot.worldAnchor && distance(boat,slot.worldAnchor)>72){
      const anchor=slot.worldAnchor;
      heading=yawTo(boat,anchor);
    }else if(!slot.worldAnchor){
      // A crossing reaching its destination while still on screen sails
      // onward toward open water rather than becoming a stationary obstacle.
      let nearest=null;
      for(const observer of this.observers){
        if(observer.interior)continue;
        if(!nearest||distance(boat,observer)<distance(boat,nearest))nearest=observer;
      }
      if(nearest)heading=yawTo(nearest,boat);
    }
    const leg=this.seaLeg(boat,heading,points);
    if(leg){this.assign(slot,leg,boat);return true;}
    slot.wait=1.5+this.rng()*1.5;
    return false;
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
    Object.assign(slot,trip,{next,blocked:0,wait:0,atPier:null,lastX:pose.x,lastZ:pose.z,passing:null,passRetry:0});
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
    boat.ambientWaterTraffic=true;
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

  *planOpenSea(registry, observer) {
    const modelId=["speedboat","jetSki","speedboat","sailboat"][Math.floor(this.rng()*4)];
    const spec=getVehicleSpec(modelId), cruise=CRUISE[modelId]*(.98+this.rng()*.17);
    const available=origin=>clearOfTraffic(origin,origin,obstaclePoints(registry,{...origin,spec},17,this.observers));
    const leg=yield* mapOneSeaCrossing(this.navigator,observer,this.observers,this.rng,available);
    if(!leg||!this.observers.some(p=>p.id===observer.id&&p.waterborne&&distance(p,observer)<22)||
       isVisible(leg.origin,this.observers))return;
    const points=obstaclePoints(registry,{...leg.origin,spec},17,this.observers);
    if(!clearOfTraffic(leg.origin,leg.origin,points))return;
    const boat=registry.spawnVehicle({...leg.origin,heading:leg.heading,modelId,
      colorHex:rollVehiclePaletteColor(spec,this.rng),speed:cruise,tick:this.tick,state:VEHICLE_STATE.TRAFFIC});
    boat.ambientWaterTraffic=true;
    const slot={id:boat.netId,modelId,cruise,refill:0,openSea:true,areaId:observer.id,
      lastSeenAt:this.seaClock};
    this.assign(slot,{path:leg.path,destination:null},boat);
    this.slots.push(slot);
  }

  probeOpenSea(registry,step) {
    if(!this.openSeaEnabled)return;
    this.seaClock+=step;
    if(this.seaClock<this.seaProbeAt)return;
    this.seaProbeAt=this.seaClock+1;
    for(let i=this.slots.length-1;i>=0;i--){
      const slot=this.slots[i];
      if(!slot.openSea)continue;
      const v=registry.vehicles.get(slot.id);
      if(!v||v.driverId||v.storyScripted||v.ownedVehicleId||v.state!==VEHICLE_STATE.TRAFFIC||v.riderDead){
        if(v?.riderDead&&v.state===VEHICLE_STATE.TRAFFIC&&!v.driverId&&!v.ownedVehicleId&&!v.storyScripted){
          v.state=VEHICLE_STATE.COASTING;v.abandoned=true;v.dirtyTick=this.tick;
        }
        this.slots.splice(i,1);continue;
      }
      if(isVisible(v,this.observers))slot.lastSeenAt=this.seaClock;
      else if(slot.worldAnchor ? ((!slot.path||slot.blocked>8)&&this.seaClock-slot.lastSeenAt>25)
        : (!slot.path||this.seaClock-slot.lastSeenAt>25)) {
        registry.removeVehicle(v.netId);this.slots.splice(i,1);
      }
    }
    // Restore only the missing background stock, distributed across
    // independent coastal sectors. Supplemental crossings have finite lives.
    const world=this.slots.filter(s=>s.worldAnchor);
    if(world.length<MAP_ONE_WORLD_FLEET&&this.seaAnchors?.length){
      for(let i=0;i<2;i++){
        const a=this.seaAnchors[this.seaAnchorCursor++%this.seaAnchors.length];
        if(world.some(s=>distance(a,s.worldAnchor)<22))continue;
        if(this.spawnWorldBoat(registry,a))break;
      }
    }
    if(this.openSeaPlanning||this.slots.filter(s=>s.openSea).length>=MAP_ONE_OFFSHORE_LIMIT)return;
    const radius=NET_DEFAULTS.INTEREST_RADIUS*.80;
    for(let i=0;i<this.observers.length;i++){
      const at=(i+this.seaProbeCursor)%this.observers.length,p=this.observers[at];
      if(!p.waterborne||p.interior||!this.navigator.clear(p.x,p.z))continue;
      const serving=new Set();
      for(const slot of this.slots){
        if(slot.openSea&&slot.path?.some((q,i)=>i>=slot.next&&i>0&&distanceToBoatLegSq(slot.path[i-1],q,p.x,p.z)<radius*radius))
          serving.add(slot.id);
      }
      for(const id of registry.grid.queryRadius(p.x,p.z,radius)){
        const v=registry.vehicles.get(id);
        if(v?.spec?.category==="watercraft"&&(v.state===VEHICLE_STATE.TRAFFIC||v.abandoned)&&!v.ownedVehicleId)serving.add(id);
      }
      if(serving.size>=MAP_ONE_LOCAL_FLOW)continue;
      this.openSeaPlanning=this.planOpenSea(registry,p);
      this.seaProbeCursor=(at+1)%this.observers.length;
      break;
    }
  }

  advancePlanning(key="planning",deadline=performance.now()+1.2) {
    const work = this[key];
    if (!work) return;
    // Bounded cooperative work; no uninterrupted A* on the room thread.
    for (let i=0;i<16;i++) {
      if (work.next().done) { this[key] = null; return; }
      if (performance.now() >= deadline) return;
    }
  }

  step(registry,dt,tick,observers) {
    const step = clamp(dt,0,.1);
    if (!step) return;
    this.observers = observers;
    this.tick = tick;
    this.probeOpenSea(registry,step);
    if(this.openSeaPlanning||this.planning){
      const deadline=performance.now()+1.2;
      this.advancePlanning("openSeaPlanning",deadline);
      this.advancePlanning("planning",deadline);
    }
    for (const slot of this.slots) {
      const boat = registry.vehicles.get(slot.id);
      if (boat?.storyScripted || boat?.ownedVehicleId || boat?.driverId) continue;
      if (!boat || boat.state !== VEHICLE_STATE.TRAFFIC || boat.riderDead) {
        if (boat?.riderDead && boat.state === VEHICLE_STATE.TRAFFIC) {
          boat.state = VEHICLE_STATE.COASTING;
          boat.abandoned = true;
          boat.dirtyTick = tick;
        }
        if (boat && (boat.state !== VEHICLE_STATE.PARKED || isVisible(boat,observers))) continue;
        if (!slot.openSea && (slot.refill -= step) <= 0 && !this.planning) {
          this.planning = this.refill(registry,slot,boat);
        }
        continue;
      }

      const points = obstaclePoints(registry,boat,20,observers);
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
          slot.wait = slot.openSea ? .3 : 1.5+this.rng()*3;
          slot.blocked = 0;
          boat.speed = 0;
          boat.dirtyTick = tick;
        }
      }
      slot.wait = Math.max(0,slot.wait-step);
      if(slot.openSea && slot.wait===0 && (!target || (slot.blocked>3&&!slot.passing))){
        // In-sight crossings keep moving; offscreen completed ones retire on
        // the next probe. World roamers always attempt to continue.
        if(slot.worldAnchor||isVisible(boat,observers)){
          if(this.continueSea(registry,slot,boat,points))target=slot.path[slot.next];
        }
      }
      if (!slot.openSea && slot.wait === 0 && (!target || (slot.blocked > 3 && !slot.passing)) && !this.planning) {
        this.planning = this.reroute(registry,slot,boat,points);
      }
      slot.lastX = boat.x; slot.lastZ = boat.z;
      if(!target){slot.passing=null;continue;}
      slot.passRetry=Math.max(0,(slot.passRetry??0)-step);
      const dockApproach=!slot.openSea&&slot.next===slot.path.length-1&&distance(boat,target)<15;
      let pass=slot.passing;
      if(pass&&(pass.target!==target||dockApproach||(pass.age+=step)>17||slot.blocked>3)){
        slot.passing=null;pass=null;
      }
      if(pass&&distance(boat,pass.waypoints[pass.next])<.5){
        if(++pass.next===pass.waypoints.length){
          slot.passing=null;slot.passRetry=1;pass=null;
        }
      }
      if(!pass&&!dockApproach&&slot.passRetry<=0&&points.length){
        const preferred=slot.passSide??((boat.netId&1)?-1:1);
        pass=planPass(boat,target,points,this.navigator,preferred);
        if(pass){slot.passing=pass;slot.passSide=pass.side;slot.blocked=0;}
        slot.passRetry=pass?1.25:.35;
      }
      if(pass)target=pass.waypoints[pass.next];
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
