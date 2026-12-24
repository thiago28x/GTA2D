import {expect,test} from "bun:test";
import {loadRegionMap} from "../world/map-loader.js";
import {withTravisOpeningAssets} from "../../shared/travis-opening-layout.js";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";
import {deriveDoors,interiorRoom} from "../../shared/interiors.js";
import {createVisit} from "../../shared/interior-service.js";
import {viceKeyLocations,VENUE_ANCHOR_LABELS} from "../../shared/vice-key-locations.js";
import {martaLocations} from "../../shared/marta-locations.js";
import {docksideLocations} from "../../shared/dockside-playtest.js";
import {missionSiteContext} from "../../shared/mission-site-locations.js";
import {REDBAN_PERSONNEL_DOOR} from "../../shared/service-exterior-entries.js";
import {PRESETS} from "../../buildings3d/recipes.js";
import {STORY_POINTS,validStoryOverride} from "../../shared/story-anchors.js";
import {distanceToPolygonEdges2D,isOnLandOrBridge} from "../../shared/island-math.js";
import {roadFurnitureColliders,getRoadLayout} from "../../shared/road-furniture.js";
import {canPlayerMoveTo} from "../../shared/player-physics.js";
import {canMoveTo} from "../../shared/vehicle-physics.js";
import {MissionNav} from "../../game3d/mission-nav.js";

const map=withTravisOpeningAssets(loadRegionMap("vice-key-1"));
const layout=buildIslandStaticLayout({map});
const colliders=[...layout.colliders,...roadFurnitureColliders(map)];
const locations={...viceKeyLocations(map,layout),...martaLocations(map,{layout})};
const doors=new Map(deriveDoors(layout.buildingAnchors).map(d=>[d.doorId,d]));
const walk=(x,z)=>canPlayerMoveTo(x,z,colliders,[],undefined,undefined,{map});
const drive=(x,z)=>canMoveTo(x,z,colliders,1.97,1.5,map);
const within=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function clearPath(a,b,check){
  const n=Math.max(1,Math.ceil(within(a,b)/.25));
  return Array.from({length:n+1},(_,i)=>check(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n)).every(Boolean);
}

test("mission venue points are real doors, with a reachable local action and nonoverlapping actor",()=>{
  for(const key of Object.keys(VENUE_ANCHOR_LABELS).filter(k=>k.startsWith("VENUE_"))){
    const target=locations[key],venue=target?.venue;
    expect(venue).toBeTruthy();
    const door=doors.get(venue.doorId);
    expect(door).toMatchObject({type:venue.type,x:target.x,z:target.z,buildingId:target.buildingId});
    expect(walk(door.x,door.z)).toBe(true);
    expect(STORY_POINTS["vicekey."+key.toLowerCase()].siteBound).toBe(true);
    const visit=createVisit(venue.type,venue.doorId),room=interiorRoom(venue.type);
    const floor=venue.elevY??0;
    const inside=(x,z,elevY=floor)=>canPlayerMoveTo(x,z,visit.obstacles,[],undefined,undefined,{interior:true,elevY});
    expect(inside(venue.x,venue.z)).toBe(true);
    expect(venue.actor).toBeTruthy();
    expect(venue.actor.elevY??0).toBe(floor);
    expect(within(venue.actor,venue)).toBeGreaterThan(venue.radius);
    expect(clearPath(venue,venue.actor,(x,z)=>inside(x,z))).toBe(true);

    // Walkable network, not an exact floor plan. Upper-level offices have a
    // separately proven shared staircase contract in service-interiors.test.
    const start=floor?room.mezzanine.upperRegions.find(r=>r.label==="Mezzanine landing"):room.spawn;
    expect(inside(start.x,start.z)).toBe(true);
    const step=.22,queue=[[0,0]],seen=new Set();let reached=false;
    for(let i=0;i<queue.length;i++){
      const [u,v]=queue[i],id=u+","+v;
      if(seen.has(id))continue;seen.add(id);
      const x=start.x+u*step,z=start.z+v*step;
      if(Math.abs(x)>room.width/2+.5||Math.abs(z)>room.depth/2+Math.abs(room.centerZ??0)+.5||!inside(x,z))continue;
      if(Math.hypot(x-venue.x,z-venue.z)<venue.radius-.3){reached=true;break;}
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])queue.push([u+dx,v+dz]);
    }
    expect(reached).toBe(true);
  }
});

test("parking arrivals and delivery NPC origins use dry, clear, linked approaches",()=>{
  expect(missionSiteContext(map,layout)).toBe(missionSiteContext(map,layout));
  const nav=new MissionNav();
  nav.setMap(map,getRoadLayout(map).sampledRoads,colliders);
  for(const key of ["ROSA_DINER","RAY_SURF","BOB_MARINA","JAKE_MARINA","MARTA_HOTEL","MARTA_TRAILER","STEPHANIE_DINER","MARINA_CROSSING","BEACH_CHECKPOINT_4"]){
    const site=locations[key],box=site.parkingBox;
    expect(box.width).toBeGreaterThan(2);
    expect(box.length).toBeGreaterThan(4);
    expect(Number.isFinite(box.heading)).toBe(true);
    expect(drive(site.x,site.z)).toBe(true);
    for(const u of [-box.width/2,box.width/2])for(const v of [-box.length/2,box.length/2])
      expect(walk(site.x+u*Math.cos(box.heading)+v*Math.sin(box.heading),site.z-u*Math.sin(box.heading)+v*Math.cos(box.heading))).toBe(true);
    expect(clearPath(site.handoffFrom,site.passengerCurb,walk)).toBe(true);
    expect(walk(site.passengerCurb.x,site.passengerCurb.z)).toBe(true);
    if(site.roadAccess)expect(clearPath(site,site.roadAccess,drive)).toBe(true);
    const route=nav.route(locations.TRAVIS_TRAILER,site,{connectDestination:true});
    const end=route?.at(-1);
    expect(end).toBeTruthy();
    expect(Math.hypot(end[0]-site.x,end[1]-site.z)).toBeLessThanOrEqual(site.radius);
  }

  // A dashed box that fits on the ground is insufficient if the driver
  // cannot enter along the marked length. Verify the new curbside bays have
  // at least one clear straight-in approach using real vehicle clearance.
  for(const site of [locations.JAKE_MARINA,locations.ROSA_DINER,locations.MARTA_HOTEL]){
    const box=site.parkingBox;
    expect([-1,1].some(sign=>{
      const d=sign*(box.length/2+.65);
      return clearPath(site,{x:site.x+Math.sin(box.heading)*d,z:site.z+Math.cos(box.heading)*d},drive);
    })).toBe(true);
  }
  // A valid pickup bay also needs an outbound road route. Test the actual
  // accepted parking rectangle, not just its center or a teleport checkpoint.
  const {BAIT_SHOP,MARINA_LOAD}=docksideLocations(map);
  for(const site of [locations.JAKE_MARINA,MARINA_LOAD]){
    const box=site.parkingBox;let samples=0;
    for(const u of [-box.width*.4,0,box.width*.4])for(const v of [-box.length*.4,0,box.length*.4]){
      const point={x:site.x+u*Math.cos(box.heading)+v*Math.sin(box.heading),z:site.z-u*Math.sin(box.heading)+v*Math.cos(box.heading)};
      if(!canMoveTo(point.x,point.z,colliders,1.44,1.5,map))continue;
      samples++;
      const route=nav.route(point,BAIT_SHOP,{connectDestination:true});
      const end=route?.at(-1);
      expect(end).toBeTruthy();
      expect(Math.hypot(end[0]-BAIT_SHOP.x,end[1]-BAIT_SHOP.z)).toBeLessThanOrEqual(BAIT_SHOP.radius);
    }
    expect(samples).toBeGreaterThan(0);
  }

  // Stronger checks for handoffs at actual storefronts and the marina.
  for(const [arrival,venue] of [["ROSA_DINER","VENUE_DINER"],["MARTA_HOTEL","VENUE_HOTEL"],["BOB_MARINA","VENUE_BOB"]]){
    expect(locations[arrival].handoffFrom).toMatchObject({x:locations[venue].x,z:locations[venue].z});
  }
  // The Redban compound has artwork beyond its old driving collider. Jake
  // starts on the same open warehouse side as the parked car, so the visual
  // handoff walk cannot pass through the actual warehouse wall.
  const marina=map.objects.find(o=>o.id===locations.VENUE_REDBAN.buildingId);
  const jake=locations.JAKE_MARINA,from=jake.handoffFrom,h=jake.parkingBox.heading;
  const left=REDBAN_PERSONNEL_DOOR.compoundX-PRESETS.redban.marina.width/2;
  const c=Math.cos(marina.rotY),s=Math.sin(marina.rotY),scale=marina.scale??1;
  const localX=p=>((p.x-marina.pos[0])*c-(p.z-marina.pos[2])*s)/scale;
  const rx=Math.cos(h),rz=-Math.sin(h),side=(from.x-jake.x)*rx+(from.z-jake.z)*rz>=0?1:-1;
  const beside={x:jake.x+rx*side*1.65,z:jake.z+rz*side*1.65};
  expect(localX(from)).toBeLessThan(left-.45);
  expect(localX(beside)).toBeLessThan(left-.45);
  expect(clearPath(from,beside,walk)).toBe(true);
  expect(within(from,beside)).toBeGreaterThan(2);
  expect(within(from,beside)).toBeLessThan(6);
});

test("the rescued swimmer is on the real beach, with a clear path back to a nearby car curb",()=>{
  const rescue=locations.BEACH_RESCUE,pickup=locations.BEACH_CHECKPOINT_4;
  const stand=map.objects.find(o=>o.id===rescue.buildingId);
  expect(stand?.assetType).toBe("beach:lifeguardStand");
  expect(pickup.buildingId).toBe(stand.id);
  expect(walk(rescue.x,rescue.z)).toBe(true);
  expect(isOnLandOrBridge(rescue.x,rescue.z,0,map)).toBe(true);
  expect(distanceToPolygonEdges2D(rescue.x,rescue.z,map.terrain.polygon)).toBeLessThan(4);
  expect(within(rescue,{x:stand.pos[0],z:stand.pos[2]})).toBeLessThan(19);
  expect(clearPath(rescue,pickup.passengerCurb,walk)).toBe(true);
  expect(drive(pickup.x,pickup.z)).toBe(true);
  expect(locations.MARINA_CROSSING.buildingId).toBeTruthy();
  expect(map.objects.find(o=>o.id===locations.MARINA_CROSSING.buildingId)?.assetType.startsWith("pier:")).toBe(true);
});

test("venue links follow a moved building and saved outdoor pins remain authoritative",()=>{
  const offset={x:locations.ROSA_DINER.x+.35,z:locations.ROSA_DINER.z+.2};
  const moved={
    ...map,
    objects:map.objects.map(o=>o.id===locations.VENUE_DINER.buildingId?{...o,pos:[o.pos[0]+.4,o.pos[1],o.pos[2]+.2],rotY:o.rotY+.03}:o),
    storyAnchors:{...map.storyAnchors,"vicekey.rosa_diner":offset,"vicekey.venue_diner":{x:200,z:200}},
  };
  const newLayout=buildIslandStaticLayout({map:moved}),links=viceKeyLocations(moved,newLayout);
  const door=deriveDoors(newLayout.buildingAnchors).find(d=>d.doorId===locations.VENUE_DINER.venue.doorId);
  expect(links.VENUE_DINER).toMatchObject({x:door.x,z:door.z,venue:{doorId:door.doorId}});
  expect(within(links.VENUE_DINER,locations.VENUE_DINER)).toBeGreaterThan(.1);
  expect(validStoryOverride(map.regionId,"vicekey.venue_diner",{x:200,z:200})).toBe(false);
  expect(links.ROSA_DINER).toMatchObject(offset);
  const deleted={...map,objects:map.objects.map(o=>o.id===locations.VENUE_HOTEL.buildingId?{...o,deleted:true}:o)};
  const after=viceKeyLocations(deleted);
  expect(after.VENUE_HOTEL).toBeUndefined();
  expect(after.VENUE_DINER).toBeTruthy();
});
