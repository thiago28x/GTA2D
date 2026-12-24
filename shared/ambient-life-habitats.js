import { ambientTowelPlacement } from "./ambient-towel.js";
import { ambientBenchPlacement } from "./ambient-bench.js";
import { ambientRetailTheme } from "./ambient-retail.js";
import { GATOR_GALS } from "./gator-gals.js";
import { PRESETS } from "../buildings3d/recipes.js";
import { AMBIENT_ISLANDS } from "./ambient-life-activities.js";
import { sandTest } from "./beach-routes.js";
import { onCustomLand, surfaceHeight, getPierDefs, isOnPier } from "./island-math.js";
import { sampleWalkway } from "./island-walks.js";
import { pierSeawardSign, nearestPierShore } from "./pier-shore.js";
import { canPlayerMoveTo } from "./player-physics.js";
import { getEffectiveParkingSpots, localOffsetToWorldSpot, parkingSpotStyle } from "./parking-spots.js";
import { createRoadPavementTest, getRoadLayout, isNearJunction } from "./road-furniture.js";
import { hasHumanOverride } from "./population-authoring.js";
import { SpatialGrid } from "./spatial-grid.js";
import { hasRegisteredStaticColliders, registerStaticColliders } from "./static-collider-index.js";
import { STORY_POINTS, validStoryOverride } from "./story-anchors.js";

const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const objectPoint = o => ({x:o.pos[0],z:o.pos[2]});
const MAX_SITES = 88;
const DISTRICT_SIZE = 72;
const SITE_LIMIT = {beach:16, promenade:10, market:17, cafe:12, social:13, bank:14, gear:10, industrial:19, bench:8, towel:7};

const MARKET = /grocery|sundries|netmarket|surfshop|bait|fishstand|fishermanstrophy|beach.?hut|fish.?hut|storefront|retail|rh-market|rh-pawn|rh-parts/;
const EATERY = /diner|donut|cafe|coffee|tiki.?bar|fish.?bar|neon.?bar|gator.?gals|juice|taco|rh-diner/;
const WORKPLACE = /rh-drydock|rh-surplus|rh-bond|rh-dockstack|rh-gate|rh-customs|rh-container|rh-parts/;
const GEAR = /fishcleaningtable|fishing-traps|fishing-gear|mb-net|mb-crate|mb-coop|dockbuoyrope|seagrapebaitcrates|mb-outboard/;
const SEATS = /(?:^|:)(?:(?:rh-)?bench|picnic|beachumbrellaset|hammock)$/i;
const RESERVED_BUILDINGS=new Set(Object.values(STORY_POINTS).filter(p=>["Vehicle","Handoff","Scene","Spawn"].includes(p.role)).map(p=>p.buildingId).filter(Boolean));
const NON_RETAIL = /ammo|hangar|police|fire.?station|bank|depot|office|hospital|pay.?n.?spray|respray/;
const canonicalHabitats = new WeakMap();
const FEW = /beach:|foliage|bench|picnic|trash|poler|crate|rail|container|mb-net|mb-crate|mailbox|planter/;

export function ambientHash(value) {
  let h=2166136261;
  for(const c of value) h=Math.imul(h^c.charCodeAt(0),16777619);
  return h>>>0;
}

function local(base, u, v, heading = base.heading || 0) {
  const c=Math.cos(heading), s=Math.sin(heading);
  return {x:base.x+u*c+v*s,z:base.z-u*s+v*c};
}

// The caster stands on dry ground; the end of the rod has to be over
// genuine water rather than sidewalk, an opposite shore or a pier deck.
function shoreFacing(x,z,map,shore=nearestPierShore(x,z,map,2.25)) {
  if(!shore)return null;
  for(const d of [1.75,2.7])for(const side of [0,-.27]){
    const px=x+shore.nx*d+shore.nz*side,pz=z+shore.nz*d-shore.nx*side;
    if(onCustomLand(px,pz,0,map.terrain)||isOnPier(px,pz,.12,map))return null;
  }
  return Math.atan2(shore.nx,shore.nz);
}

function spotContains(x,z,spot,pad=.45) {
  const dx=x-spot.x, dz=z-spot.z;
  return Math.abs(dx*spot.c-dz*spot.s)<spot.hw+pad &&
    Math.abs(dx*spot.s+dz*spot.c)<spot.hd+pad;
}

/**
 * Compile a few usable pockets from actual map assets. No new actors or map
 * positions are authored. Runtime sees only compact points, never map scans.
 */
export function roomAmbientHabitats(options,reuseCanonicalGeometry=false){
  const {map,colliders}=options;
  // Only the canonical server layout factory opts in. The validated map
  // and the exact registered collider array identify the same geometry.
  // Overrides, editor previews, old map editions, and direct fixtures
  // cannot reuse an entry just because they name the same region.
  if(!reuseCanonicalGeometry||!map||!hasRegisteredStaticColliders(colliders)){
    return createAmbientHabitats(options);
  }
  let layouts=canonicalHabitats.get(map);
  if(!layouts)canonicalHabitats.set(map,layouts=new WeakMap());
  if(!layouts.has(colliders))layouts.set(colliders,createAmbientHabitats(options));
  return layouts.get(colliders);
}

export function createAmbientHabitats({map,colliders=[],buildingAnchors=[],doors=[],beaches=[],population=null,authoredPeople=[]}) {
  const profile=AMBIENT_ISLANDS[map?.regionId], terrain=map?.terrain;
  if(!profile||!terrain?.polygon?.length) return null;
  const objects=(map.objects??[]).filter(o=>!o.deleted && [o.pos?.[0],o.pos?.[2]].every(Number.isFinite));
  const byId=new Map(objects.map(o=>[o.id,o]));
  const sand=sandTest(terrain.beachStrokes??[]);
  const towels=new Map();
  const vehicleAprons=[];
  const blockers=new SpatialGrid(12), blockData=[];
  function block(point,r=1,spot=null,decorationId=null) {
    blockers.upsert(blockData.length,point.x,point.z);
    blockData.push({point,r,spot,decorationId});
  }
  // Large static shells, walls, railings and gameplay props already come
  // from the level. Include small stylistic props and explicit marked bays
  // which often don't have player collision geometry.
  const collision=hasRegisteredStaticColliders(colliders)?colliders:registerStaticColliders(colliders.slice());
  for(const o of objects) {
    const kind=String(o.assetType??"").toLowerCase(), scale=Math.min(3,Number(o.scale)||1);
    const preset=kind.startsWith("house:")&&Object.hasOwn(PRESETS,o.assetType.slice(6))?PRESETS[o.assetType.slice(6)]:null;
    const pavedLot=kind==="house:gatorgals"?GATOR_GALS:preset?.archetype==="parkingLot"?
      {lotW:preset.parking?.width,lotD:preset.parking?.depth}:null;
    if(pavedLot?.lotW>0&&pavedLot.lotD>0){
      // The full drive-thru model draws its own circulation lanes and
      // striped bays, as do standalone parking prefabs. Keep optional
      // stops off that known asphalt parcel even with no parkingSpots.
      const size=Number(o.scale)||1, angle=o.rotY||0;
      vehicleAprons.push({...objectPoint(o),c:Math.cos(angle),s:Math.sin(angle),
        hw:pavedLot.lotW*.5*size,hd:pavedLot.lotD*.5*size});
    }
    if(o.category==="car"||o.category==="prop"||o.category==="foliage"||o.category==="beach"||FEW.test(kind)) {
      if(o.category==="car")block(objectPoint(o),2.65*scale);
      else if(o.category!=="building")block(objectPoint(o),(.68+(kind.includes("umbrell")?.64:0))*scale,null,o.id);
    }
    if(profile.towel){
      const towel=ambientTowelPlacement(o,map);
      if(towel){
        towels.set(o.id,towel);
        for(const p of towel.canopyParts)block(p,p.r);
      }
    }
    if((o.category==="building"||o.parkingSpots?.length)&&!kind.startsWith("pier:")){
      for(const spot of getEffectiveParkingSpots(o)) {
        const transform=localOffsetToWorldSpot(o,spot), style=parkingSpotStyle(spot);
        const c=Math.cos(transform.heading),s=Math.sin(transform.heading);
        const hw=style.width/2,hd=style.length/2;
        block(transform,Math.hypot(hw,hd),{...transform,c,s,hw,hd});
      }
    }
  }
  for(const p of authoredPeople)block(p,1.35);
  const doorGrid=new SpatialGrid(12);
  doors.forEach((door,i)=>doorGrid.upsert(i,door.x,door.z));
  const storyStages=new SpatialGrid(12);
  for(const [id,p] of Object.entries(map.storyAnchors??{})){
    if(validStoryOverride(map.regionId,id,p))storyStages.upsert(id,p.x,p.z);
  }
  const pavement=createRoadPavementTest(map), {junctions}=getRoadLayout(map);
  const junctionGrid=new SpatialGrid(16);
  let widest=0;
  junctions.forEach((j,i)=>{ junctionGrid.upsert(i,j.x,j.z); widest=Math.max(widest,j.radius??0); });
  const inVehicleApron=(x,z,margin=.45)=>vehicleAprons.some(apron=>spotContains(x,z,apron,margin));
  function canWalk(x,z,{margin=.45,seat=false,ignoreDecoration=null}={}) {
    if (!Number.isFinite(x)||!Number.isFinite(z)||!onCustomLand(x,z,Math.max(.48,margin),terrain) ||
        pavement(x,z,margin*.57) ||
        (widest&&isNearJunction(x,z,junctionGrid.queryRadius(x,z,widest+margin+1.2).map(i=>junctions[i]),margin*.5)) ||
        !canPlayerMoveTo(x,z,collision,[],margin,.35,{map})) return false;
    for(const i of blockers.queryRadius(x,z,8.7+margin)){
      const {point,r,spot,decorationId}=blockData[i];
      if(ignoreDecoration&&ignoreDecoration===decorationId)continue;
      if(spot?spotContains(x,z,spot,margin):(x-point.x)**2+(z-point.z)**2<(r+margin)**2)return false;
    }
    if(seat&&(inVehicleApron(x,z,margin)||hasHumanOverride(population,x,z)||doorGrid.queryRadius(x,z,2.1+margin).length||
        (storyStages.size&&storyStages.queryRadius(x,z,3.15+margin).length)))return false;
    return true;
  }
  function clearSegment(a,b,walkOptions) {
    const count=Math.ceil(distance(a,b)/.50);
    // Start can be right at a sidewalk corner or slightly inside a prop's
    // conservative margin. Verify all points the detour will move *to*.
    let y=surfaceHeight(a.x,a.z,map);
    for(let i=1;i<=count;i++){
      const x=a.x+(b.x-a.x)*i/count, z=a.z+(b.z-a.z)*i/count;
      if(!canWalk(x,z,walkOptions))return false;
      const next=surfaceHeight(x,z,map);
      if(Math.abs(next-y)>.23)return false;
      y=next;
    }
    return true;
  }
  function routeBetween(from,to,{bends=true}={}) {
    const d=distance(from,to);
    if(d>14||!canWalk(to.x,to.z))return null;
    if(clearSegment(from,to))return [to];
    if(!bends||d<1.25)return null;
    // Tiny local doglegs, not a citywide route solver. Reject disconnected
    // pockets and leave the pedestrian on their existing route.
    const dx=(to.x-from.x)/d,dz=(to.z-from.z)/d;
    for(const side of [-1,1])for(const offset of [1.6,2.8]){
      const bend={x:(from.x+to.x)/2-dz*offset*side,z:(from.z+to.z)/2+dx*offset*side};
      if(clearSegment(from,bend)&&clearSegment(bend,to))return [bend,to];
    }
    return null;
  }

  const sites=[], perKind={}, candidates=[];
  function offer(kind,key,x,z,heading,{pair=false,requirePair=false,long=false,waterHeading=null,bench=null,towel=null,partnerBench=null,retailTheme=null}={}) {
    if(!profile[kind]||!canWalk(x,z,{seat:true}))return false;
    const p={x,z,heading};
    if(long&&!towel){
      // Reclining person & towel follow deck/ground, not roads or a steep
      // beach slope. Also reserve head/foot clearances from other props.
      for(const offset of [-.95,.85]){
        const q=local(p,0,offset);
        if(!canWalk(q.x,q.z,{margin:.52,seat:true}) ||
          Math.abs(surfaceHeight(q.x,q.z,map)-surfaceHeight(x,z,map))>.16){long=false;break;}
      }
    }
    const choices=partnerBench?[partnerBench.front]:pair?[local(p,1.35,.42)]:[];
    if(pair&&retailTheme)choices.push(local(p,-1.35,.42));
    const partner=choices.find(q=>canWalk(q.x,q.z,{seat:true})&&clearSegment(p,q))??null;
    if(requirePair&&!partner)return false;
    const kindKey=kind+":"+key;
    candidates.push({id:kindKey,kind,...p,long,waterHeading,bench,towel,retailTheme,
      pair:partner,partnerBench:partner?partnerBench:null,
      rank:ambientHash(map.regionId+":"+kindKey)});
    return true;
  }
  // Front facade, +Z in the existing building recipes. Windows are off the
  // door axis; sample outward, then sideways for irregular storefronts.
  for(const a of buildingAnchors) {
    if(!a||![a.x,a.z].every(Number.isFinite)||(map.regionId==="vice-key-1"&&RESERVED_BUILDINGS.has(a.id)))continue;
    const o=byId.get(a.id), tag=[o?.assetType,a.presetKey,a.signText,o?.name].filter(Boolean).join(" ").toLowerCase();
    const retailTheme=ambientRetailTheme(map.regionId,o?.assetType);
    const kind=WORKPLACE.test(tag)&&profile.industrial?"industrial":EATERY.test(tag)?"cafe":GEAR.test(tag)&&profile.gear?"gear":
      (retailTheme||MARKET.test(tag)||["commercial","shops"].includes(a.category))?"market":null;
    if(!kind||NON_RETAIL.test(tag)&&kind!=="industrial")continue;
    const angle=a.rotY||0, base={x:a.x,z:a.z,heading:angle};
    const width=Math.max(.7,a.bodyHalfW||0), front=(a.bodyOffsetZ||0)+Math.max(.6,a.bodyHalfD||0);
    const side=ambientHash(a.id)%2?1:-1;
    const stageFront=requirePair=>{
      for(const forward of [1.65,3.15,4.85,6.4]){
        for(const u of [side*(width*.70+.55),-side*(width*.7+.55),side*(width+1.45),-side*(width+1.45)]){
          const q=local(base,u,front+forward);
          if(offer(kind,a.id,q.x,q.z,Math.atan2(a.x-q.x,a.z-q.z),
            {pair:kind==="cafe"||Boolean(retailTheme),retailTheme,requirePair}))return true;
        }
      }
      return false;
    };
    if(!retailTheme||!stageFront(true))stageFront(false);
  }
  for(const o of objects){
    const tag=String(o.assetType??"").toLowerCase(), point=objectPoint(o), heading=o.rotY||0,scale=Math.min(2,Number(o.scale)||1);
    if(profile.bench&&(tag==="house:rh-bench"||tag==="picnic")){
      const bench=ambientBenchPlacement(o,map);
      // The final step backs onto this specific bench only. Never ignore
      // another prop, real collision shell, asphalt, paint, or door.
      const usable=slot=>slot&&Math.abs(surfaceHeight(slot.front.x,slot.front.z,map)-surfaceHeight(slot.seat.x,slot.seat.z,map))<.08&&
        canWalk(slot.front.x,slot.front.z,{seat:true})&&clearSegment(slot.front,slot.seat,{seat:true,ignoreDecoration:o.id});
      if(usable(bench)){
        const partnerBench=usable(bench.mate)?bench.mate:null;
        offer("bench",o.id,bench.front.x,bench.front.z,bench.heading,{bench,partnerBench});
      }
    }
    const towel=towels.get(o.id);
    if(towel&&sand(towel.center.x,towel.center.z,true)){
      const walk={margin:.34,seat:true,ignoreDecoration:o.id};
      const ground=surfaceHeight(towel.seat.x,towel.seat.z,map);
      // Test both the backed-in footpath and the length of the reclining
      // body. Ignore only this set's broad blocker; its three actual prop
      // parts stay protected (post, cooler and ball).
      if(clearSegment(towel.front,towel.seat,walk)&&[-.89,.45].every(d=>{
        const p=local(towel.seat,0,d,towel.heading);
        return canWalk(p.x,p.z,walk)&&Math.abs(surfaceHeight(p.x,p.z,map)-ground)<.075;
      }))offer("towel",o.id,towel.front.x,towel.front.z,towel.heading,{long:true,towel});
    }
    const kind=SEATS.test(tag)?"social":GEAR.test(tag)?"gear":null;
    if(!kind)continue;
    for(const [u,v] of [[1.5,1],[-1.5,1],[1.8,-.4],[-1.8,-.4],[0,2.1],[0,-2.1]]){
      const q=local(point,u*scale,v*scale,heading);
      if(offer(kind,o.id,q.x,q.z,Math.atan2(point.x-q.x,point.z-q.z),{pair:kind==="social"}))break;
    }
  }
  for(const route of beaches){
    let lastDistance=-Infinity;
    for(let i=3;i<route.length-3;i++){
      const point=route[i];
      if(point.distance-lastDistance<13)continue;
      const a=route[i-2], b=route[i+2], angle=Math.atan2(b.x-a.x,b.z-a.z);
      for(const u of [1.35,-1.35,0]){
        const q=local(point,u,0,angle);
        if(!sand(q.x,q.z,true))continue;
        // Long footprint faces along shore to avoid feet in the wash.
        if(offer("beach",Math.round(point.x*10)+","+Math.round(point.z*10),q.x,q.z,angle,
             {long:map.regionId==="vice-key-1",waterHeading:shoreFacing(q.x,q.z,map)})){
          lastDistance=point.distance;
          break;
        }
      }
    }
  }

  // Stay to the side of the actual public walk. Ignore driveways and short
  // connectors. The existing Seagrape joggers keep their own promenade.
  for(const walk of terrain.walkways??[]){
    if(!["boardwalk","promenade","gravel"].includes(walk.surface)||/^(drive|mb-drive)|access|entry|seagrape-promenade/.test(walk.id))continue;
    const pts=sampleWalkway(walk.points,1.5);
    if(pts.length<13)continue;
    for(const i of new Set([Math.floor(pts.length*.35),Math.floor(pts.length*.7)])){
      const [x,z]=pts[i], a=pts[i-1], b=pts[i+1], angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
      for(const side of [1,-1]){
        const q=local({x,z},(walk.width*.5+.8)*side,0,angle);
        const waterHeading=walk.surface==="boardwalk"?shoreFacing(q.x,q.z,map):null;
        if(Number.isFinite(waterHeading))offer("bank",walk.id+":"+i,q.x,q.z,waterHeading,{waterHeading});
        if(offer("promenade",walk.id+":"+i,q.x,q.z,angle+side*Math.PI/2,{waterHeading}))break;
      }
    }
  }

  // Natural walk-up fishing spots start at the *land end* of a real pier.
  // No scripted NPC wades or needs a deck-height exception in the room wire.
  for(const p of getPierDefs(map)){
    if(/coastal-pass-pier/.test(p.id))continue; // already dressed by waterfront-activity
    const out=pierSeawardSign(p,map), angle=p.rotY+(out<0?Math.PI:0);
    const base={x:p.x,z:p.zCenter};
    for(const u of [p.width*.5+1.15,-p.width*.5-1.15,0]){
      const q=local(base,u,-p.length*.5-.85,angle);
      const shore=nearestPierShore(q.x,q.z,map,3);
      if(!shore)continue;
      const spot={x:shore.x-shore.nx*.95,z:shore.z-shore.nz*.95};
      const waterHeading=shoreFacing(spot.x,spot.z,map,shore);
      if(Number.isFinite(waterHeading)&&offer("bank",p.id,spot.x,spot.z,waterHeading,{waterHeading}))break;
    }
  }
  // Give the scattered outlying neighborhoods their first opportunity
  // before keeping a second activity of the same kind in a dense block.
  const districts=new Map();
  for(const site of candidates.sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id))){
    const district=site.kind+":"+Math.floor(site.x/DISTRICT_SIZE)+":"+Math.floor(site.z/DISTRICT_SIZE);
    const list=districts.get(district)??[];
    if(!list.length)districts.set(district,list);
    list.push(site);
  }
  const queues=[...districts.values()];
  for(let i=0;queues.length&&sites.length<MAX_SITES;i++){
    for(let j=0;j<queues.length&&sites.length<MAX_SITES;){
      const site=queues[j][i];
      if(!site){queues.splice(j,1);continue;}
      j++;
      if((perKind[site.kind]??0)>=SITE_LIMIT[site.kind]||sites.some(p=>p.kind===site.kind&&distance(p,site)<5.2))continue;
      perKind[site.kind]=(perKind[site.kind]??0)+1;
      sites.push(site);
    }
  }
  const spatial=new SpatialGrid(16);
  sites.forEach((s,i)=>spatial.upsert(i,s.x,s.z));
  return {profile,sites,canWalk,routeBetween,spatial,inVehicleApron};
}
