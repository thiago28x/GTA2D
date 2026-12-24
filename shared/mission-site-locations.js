// Shared, map-derived mission venue approaches. These are never saved map
// edits: explicit Story Mode pins still override ordinary outdoor stops.
import { buildIslandStaticLayout } from "./island-layout.js";
import { deriveDoors, INTERIOR_ENTER_RADIUS, INTERIOR_TYPES, interiorColliders, interiorRoom } from "./interiors.js";
import { getRoadTypeSpec, sampleRoadCurve } from "./road-network.js";
import { roadFurnitureColliders, createRoadPavementTest } from "./road-furniture.js";
import { canPlayerMoveTo } from "./player-physics.js";
import { interiorCast,residentColliders } from "./interior-life.js";
import { canMoveTo } from "./vehicle-physics.js";
import { registerStaticColliders } from "./static-collider-index.js";
import { getEffectiveParkingSpots, localOffsetToWorldSpot } from "./parking-spots.js";
import { beachRoutes } from "./beach-routes.js";
import { getPierDefs, onCustomLand } from "./island-math.js";
import { pierSeawardSign } from "./pier-shore.js";

const CAR_RADIUS = 1.97;
const PARK_WIDTH=2.8,PARK_LENGTH=5.4;
const roadHeading=r=>Math.atan2(r.nz,-r.nx);
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const pointFor = site => site?.pos && {x:site.pos[0],z:site.pos[2]};

// A static layout represents one freshly derived world snapshot. The server
// asks both Marta and the rest of the chapter to resolve against that same
// object; share its derived doors, collision index and road samples. The
// editor's no-layout calls still build a fresh snapshot after each map edit.
const contextsByLayout=new WeakMap();
export function missionSiteContext(map, layout = buildIslandStaticLayout({ map })) {
  const cached=contextsByLayout.get(layout);
  if(cached?.map===map)return cached;
  const colliders = registerStaticColliders([...layout.colliders,...roadFurnitureColliders(map)]);
  const doors = new Map(deriveDoors(layout.buildingAnchors).map(door=>[door.buildingId,door]));
  const roads=[];
  for (const road of map.roads?.paths ?? []) {
    const spec=getRoadTypeSpec(road.type);
    if (!spec.lanes || spec.hasMedian) continue;
    const samples=sampleRoadCurve(road.points,road.smooth,1.2);
    samples.forEach(([x,z],i)=>{
      const a=samples[Math.max(0,i-1)],b=samples[Math.min(i+1,samples.length-1)];
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(length>.01) roads.push({x,z,nx:(a[1]-b[1])/length,nz:(b[0]-a[0])/length,width:spec.width});
    });
  }
  const context={
    map, doors, roads, colliders,
    footClear:(x,z)=>canPlayerMoveTo(x,z,colliders,[],undefined,undefined,{map}),
    carClear:(x,z)=>canMoveTo(x,z,colliders,CAR_RADIUS,1.5,map),
  };
  contextsByLayout.set(layout,context);
  return context;
}

function clearLine(a,b,clear,spacing=.5){
  const n=Math.max(1,Math.ceil(distance(a,b)/spacing));
  for(let i=0;i<=n;i++){
    const t=i/n;
    if(!clear(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t))return false;
  }
  return true;
}
function nearbyRoads(ctx,target,maxDistance=40){
  return ctx.roads.filter(r=>distance(r,target)<maxDistance)
    .sort((a,b)=>distance(a,target)-distance(b,target));
}
function curbPoint(ctx,car,target){
  // Visible boarding/drop-off point at the side closest to the actual site.
  const angle=Math.atan2(target.z-car.z,target.x-car.x);
  for(const delta of [0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,Math.PI]){
    for(const offset of [2.25,2.8,1.6]){
      const x=car.x+Math.cos(angle+delta)*offset,z=car.z+Math.sin(angle+delta)*offset;
      if(ctx.footClear(x,z))return {x,z};
    }
  }
  return {x:car.x,z:car.z};
}


// Wrap a real map point in the same parking metadata contract as Dockside.
// A box is visual guidance, not permission to move the vehicle or NPC.
export function parkingMetadata(ctx,point,target,heading){
  target=target??point;
  const road=nearbyRoads(ctx,point,38)[0];
  const yaw=Number.isFinite(heading)?heading:road?roadHeading(road):0;
  const rectangleClear=h=>{
    const c=Math.cos(h),s=Math.sin(h);
    for(const u of [-PARK_WIDTH/2,0,PARK_WIDTH/2])for(const v of [-PARK_LENGTH/2,0,PARK_LENGTH/2])
      if(!ctx.footClear(point.x+u*c+v*s,point.z-u*s+v*c))return false;
    return true;
  };
  const connected=point.roadAccess??nearbyRoads(ctx,point,16).slice(0,36).find(r=>clearLine(point,r,ctx.carClear,.5));
  const roadYaw=connected&&distance(point,connected)>.4?Math.atan2(connected.x-point.x,connected.z-point.z):yaw;
  // A rectangle can fit while both longitudinal entrances are blocked. Keep
  // the original yaw when it admits at least one real drive-in, otherwise
  // favor the proven road connector's axis instead of a sideways-only bay.
  const hasDriveIn=h=>[-1,1].some(side=>{
    const d=side*(PARK_LENGTH/2+.65);
    return clearLine(point,{x:point.x+Math.sin(h)*d,z:point.z+Math.cos(h)*d},ctx.carClear,.25);
  });
  const headings=[yaw,roadYaw,yaw+Math.PI/2];
  const boxHeading=headings.find(h=>rectangleClear(h)&&hasDriveIn(h))??headings.find(rectangleClear);
  const passengerCurb=point.passengerCurb??curbPoint(ctx,point,target);
  const handoffFrom=ctx.footClear(target.x,target.z)&&clearLine(target,passengerCurb,ctx.footClear)?{x:target.x,z:target.z}:passengerCurb;
  return {...point,passengerCurb,handoffFrom,...(connected?{roadAccess:{x:connected.x,z:connected.z}}:{}),parkingBox:{
    width:PARK_WIDTH,length:PARK_LENGTH,heading:boxHeading??yaw,
  }};
}

// Road approach uses actual lane widths; use an open road shoulder if the
// collision rules permit it rather than blocking both traffic lanes.
export function roadsideArrival(ctx,target,{maxDistance=38,requireWalk=false}={}){
  if(!target)return undefined;
  const candidates=[];
  for(const road of nearbyRoads(ctx,target,maxDistance)){
    const toward=Math.sign((target.x-road.x)*road.nx+(target.z-road.z)*road.nz)||1;
    const offsets=[(road.width/2+.5)*toward,Math.max(0,road.width/2-CAR_RADIUS)*toward,0];
    // Only the standing-space approach to a venue may use a deeper open
    // apron. Never drive up to the sand rescue or through a hidden court.
    if(requireWalk&&target?.doorId)offsets.unshift(12*toward,9*toward,6*toward);
    for(const offset of offsets){
      const point={x:road.x+road.nx*offset,z:road.z+road.nz*offset};
      if(distance(point,target)>maxDistance)continue;
      candidates.push({point,road,priority:distance(point,target)+(offset===0?1.5:0)});
    }
  }
  candidates.sort((a,b)=>a.priority-b.priority);
  for(const {point,road} of candidates){
    if(!clearLine(point,road,ctx.carClear))continue;
    const passengerCurb=curbPoint(ctx,point,target);
    if(requireWalk&&!clearLine(passengerCurb,target,ctx.footClear))continue;
    return parkingMetadata(ctx,{...point,passengerCurb,roadAccess:{x:road.x,z:road.z}},target,roadHeading(road));
  }
}

// A known parking/apron point needs an actual path to a sampled drivable road.
// Bound the search to a local connected approach, not a nearest point across
// a fence or land break. This search runs only while deriving the saved map.
function localDriveAccess(ctx,point,roads){
  if(!ctx.carClear(point.x,point.z))return false;
  return roads.slice(0,36).find(r=>distance(point,r)<=16&&clearLine(point,r,ctx.carClear,.5));
}

export function venueArrival(ctx,site,target,{maxDistance=38}={}){
  if(!site)return undefined;
  target=target??ctx.doors.get(site.id)??pointFor(site);
  if(!target)return undefined;
  const roads=nearbyRoads(ctx,target,maxDistance);
  // Actual authored parking spots first; avoid reserving a specific vehicle.
  const spots=getEffectiveParkingSpots(site).map(s=>localOffsetToWorldSpot(site,s));
  if(ctx.doors.has(site.id)){
    const door=ctx.doors.get(site.id),heading=door.exitHeading??site.rotY??0;
    // Door-adjacent open frontage is useful as a pull-in place even where the
    // artist has not added a named stall. Never synthesize one through a wall.
    for(const outward of [4,6,8])for(const side of [0,-2,2]){
      spots.push({
        x:door.x+Math.sin(heading)*outward+Math.cos(heading)*side,
        z:door.z+Math.cos(heading)*outward-Math.sin(heading)*side,heading,
      });
    }
  }
  spots.sort((a,b)=>distance(a,target)-distance(b,target));
  for(const point of spots){
    const road=distance(point,target)<=12&&localDriveAccess(ctx,point,roads);
    if(!road)continue;
    const passengerCurb=curbPoint(ctx,point,target);
    if(clearLine(passengerCurb,target,ctx.footClear))return parkingMetadata(ctx,{x:point.x,z:point.z,passengerCurb,roadAccess:{x:road.x,z:road.z}},target,point.heading);
  }
  return roadsideArrival(ctx,target,{maxDistance,requireWalk:ctx.doors.has(site.id)})
    ?? roadsideArrival(ctx,target,{maxDistance});
}

export function venueTarget(ctx,site,type,regionName){
  if(!site)return undefined;
  const door=ctx.doors.get(site.id);
  if(door?.type!==type||!ctx.footClear(door.x,door.z))return undefined;
  const room=interiorRoom(type);
  let local=room.regions?.find(r=>r.label===regionName)
    ?? room.mezzanine?.upperRegions?.find(r=>r.label===regionName);
  if(!local&&INTERIOR_TYPES[type]?.counter){
    // The named counter itself is furniture, not a walkable floor point.
    const {x,z}=INTERIOR_TYPES[type].counter;
    local={x,z:z+.6};
  }
  if(!local)return undefined;
  const elevY=local.y??0;
  const obstacles=[...interiorColliders(type),...residentColliders(interiorCast(type))];
  const walk=(x,z)=>canPlayerMoveTo(x,z,obstacles,[],undefined,undefined,{interior:true,elevY});
  if(!walk(local.x,local.z))return undefined;
  // The presentation actor stands near, not on, the authoritative action
  // point. Validate the room's actual furniture, residents and floor level.
  let actor;
  findActor:for(const offset of [1.5,1.75,1.35])for(let i=0;i<16;i++){
    const angle=i*Math.PI/8;
    const candidate={x:local.x+Math.cos(angle)*offset,z:local.z+Math.sin(angle)*offset};
    if(!clearLine(candidate,local,walk,.18))continue;
    actor={...candidate,...(elevY?{elevY}:{})};break findActor;
  }
  return {x:door.x,z:door.z,radius:INTERIOR_ENTER_RADIUS,buildingId:site.id,venue:{
    doorId:door.doorId,type,x:local.x,z:local.z,radius:1.2,...(elevY?{elevY}:{}),...(actor?{actor}:{}),
  }};
}

export function beachRescueLocations(ctx,surf){
  const map=ctx.map,origin=pointFor(surf);
  if(!origin||!map.terrain?.polygon)return {};
  const stations=(map.objects??[]).filter(o=>!o.deleted&&o.assetType==="beach:lifeguardStand")
    .sort((a,b)=>distance(pointFor(a),origin)-distance(pointFor(b),origin));
  if(!stations.length)return {};
  // Reuse the authored beach's actual pedestrian strips: painted sand,
  // coastline, dry terrain and clearance all participate in route generation.
  const beach=beachRoutes(map,ctx.colliders).flat();
  for(const station of stations){
    const stationPoint=pointFor(station);
    const candidates=beach.filter(p=>distance(p,stationPoint)<=18)
      .sort((a,b)=>distance(a,stationPoint)-distance(b,stationPoint));
    for(const target of candidates){
      if(!ctx.footClear(target.x,target.z))continue;
      const car=roadsideArrival(ctx,target,{maxDistance:38,requireWalk:true});
      if(!car)continue;
      return {
        rescue:{x:target.x,z:target.z,buildingId:station.id},
        pickup:{...car,buildingId:station.id},
      };
    }
  }
  return {};
}

// Find a car-accessible shoreward heel of the actual marina's nearby pier.
// Some docks have narrow parking access: search a bounded local drive graph
// instead of claiming a straight road-to-pier route through the boatyard.
function connectedToRoad(ctx,start,maxRange=50){
  if(!ctx.carClear(start.x,start.z))return false;
  const paved=createRoadPavementTest(ctx.map),step=.8,queue=[[0,0]],seen=new Set();
  for(let i=0;i<queue.length;i++){
    const [u,v]=queue[i],key=u+","+v;
    if(seen.has(key)||Math.hypot(u,v)*step>maxRange)continue;
    seen.add(key);
    const x=start.x+u*step,z=start.z+v*step;
    if(!ctx.carClear(x,z))continue;
    if(paved(x,z)&&paved(x+.6,z)&&paved(x-.6,z)&&paved(x,z+.6)&&paved(x,z-.6))return true;
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(ctx.carClear(x+dx*step/2,z+dz*step/2))queue.push([u+dx,v+dz]);
  }
  return false;
}

export function marinaDeparture(ctx,marina){
  const origin=pointFor(marina);
  if(!origin||!ctx.map.terrain?.polygon)return undefined;
  const piers=getPierDefs(ctx.map).filter(p=>distance({x:p.x,z:p.zCenter},origin)<40)
    .sort((a,b)=>distance({x:a.x,z:a.zCenter},origin)-distance({x:b.x,z:b.zCenter},origin));
  for(const pier of piers){
    const sign=pierSeawardSign(pier,ctx.map),s=Math.sin(pier.rotY),c=Math.cos(pier.rotY);
    for(const offset of [3,4.5,6,8]){
      const d=-(pier.length/2+offset)*sign;
      const point={x:pier.x+s*d,z:pier.zCenter+c*d};
      if(!onCustomLand(point.x,point.z,1.5,ctx.map.terrain))continue;
      if(connectedToRoad(ctx,point))return {...parkingMetadata(ctx,point,{x:pier.x-s*sign*pier.length/2,z:pier.zCenter-c*sign*pier.length/2},pier.rotY),buildingId:pier.id};
    }
    // If parking physically at this pier becomes impossible after a map
    // edit, allow an actually connected road approach to its landward end.
    const heel={x:pier.x-s*sign*pier.length/2,z:pier.zCenter-c*sign*pier.length/2};
    const road=roadsideArrival(ctx,heel,{maxDistance:40,requireWalk:true});
    if(road)return {...road,buildingId:pier.id};
  }
  return undefined;
}
