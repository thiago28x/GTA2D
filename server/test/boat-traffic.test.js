import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { AMBIENT_BOAT_MODELS, AMBIENT_BOAT_ROUTES, AmbientBoatTraffic, ambientBoatPose, buildAmbientBoatRoutes } from "../../shared/boat-traffic.js";
import { validateIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout, StaticColliderGrid } from "../../shared/island-layout.js";
import { isOnLandOrBridge } from "../../shared/island-math.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { NET_DEFAULTS, PLAYER_MODE, VEHICLE_STATE } from "../../shared/protocol.js";
import { getSeatedVehicleConfig } from "../../shared/rider-config.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";

const cases = Object.keys(AMBIENT_BOAT_ROUTES).map(id => {
  const raw = JSON.parse(readFileSync(new URL(`../../data/island-maps/${id}.json`, import.meta.url)));
  const map = validateIslandMap(raw,id).map;
  return { id, map, layout: buildIslandStaticLayout({ map }) };
});
const fleet = registry => [...registry.vehicles.values()].filter(v =>
  v.spec.category === "watercraft" && v.state === VEHICLE_STATE.TRAFFIC);
const makeRegistry = ({map, layout}, seed=2027, trafficCount=1) => new VehicleRegistry({
  map, seed, trafficCount, parkedVehicles: layout.initialParkedVehicles,
  colliderGrid: new StaticColliderGrid(layout.colliders),
});
const samePose = v => [v.modelId,v.x,v.z,v.heading,v.speed];
const dist = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

describe("ambient coastal boats", () => {
  for (const fixture of cases) {
    const {id,map,layout} = fixture;
    test(`${id}: validates both authored water routes and publishes the same moving boat to two players`,async()=>{
      const routes = buildAmbientBoatRoutes(map,layout.initialParkedVehicles,layout.colliders);
      expect(routes).toHaveLength(2);
      for(const route of routes) {
        expect(route.length).toBeGreaterThan(100);
        expect(route.samples.every(({x,z})=>!isOnLandOrBridge(x,z,0,map))).toBe(true);
        expect(dist(ambientBoatPose(route,route.length-.05),ambientBoatPose(route,.05))).toBeLessThan(.13);
      }
      const room = new GameRoom({
        regionId: id,map,store:createStore(),trafficCount:1,
        parkedVehicles:layout.initialParkedVehicles,buildingAnchors:layout.buildingAnchors,colliders:layout.colliders,
      });
      const both = await Promise.all(["a","b"].map(name=>room.addPlayer({id:name,username:name})));
      const [boat] = fleet(room.vehicles);
      expect(fleet(room.vehicles)).toHaveLength(6);
      for(const {player} of both) {
        player.x=boat.x+Math.cos(boat.heading)*12;
        player.z=boat.z-Math.sin(boat.heading)*12;
        room.grid.upsert(player.id,player.x,player.z);
      }
      const packet = id => room.buildSnapshotFor(id).snapshot.vehicles.find(v=>v.n===boat.netId);
      const first = packet("a");
      expect(first).toBeDefined();
      expect(first).toEqual(packet("b"));
      for(let i=0;i<28;i++) room.step(.05);
      const second = packet("a");
      expect(second).toEqual(packet("b"));
      expect(dist(first,second)).toBeGreaterThan(1);
      expect(second.st).toBe(VEHICLE_STATE.TRAFFIC);
      expect(second.d).toBe(0);
      room.stop();
    });
  }

  test("Aster Coast stays clear of the pier and its moored craft across layout seeds",()=>{
    const { map } = cases[0];
    for (const seed of [42, 142, 2027, 7777]) {
      const { initialParkedVehicles, colliders } = buildIslandStaticLayout({ map, seed });
      const routes = buildAmbientBoatRoutes(map, initialParkedVehicles, colliders);
      expect(routes.map(r => r.id)).toEqual(["aster-coast-run", "seagrape-coastal-pass"]);
      const aster = routes[0];
      const boats = initialParkedVehicles.filter(v => v.x > -225 && v.x < -185 && v.z < -65);
      if (seed === 7777) expect(boats.some(v => v.modelId === "seaplane")).toBe(true);
      for (const boat of boats) {
        expect(Math.min(...aster.samples.map(p => dist(p, boat)))).toBeGreaterThan(8);
      }
    }
  });

  test("routes spawn a random mix of all ambient boat types",()=>{
    const seen = new Set();
    for (const seed of [7, 42, 100, 2027]) {
      for (const boat of fleet(makeRegistry(cases[0], seed))) {
        expect(AMBIENT_BOAT_MODELS).toContain(boat.modelId);
        seen.add(boat.modelId);
      }
    }
    expect(seen.size).toBe(AMBIENT_BOAT_MODELS.length);
  });


  test("ambient boats spawn with rolled palette colors, not always the default",()=>{
    const {map,layout}=cases[0];
    const spawned=[];
    const registry={vehicles:new Map(),grid:{queryRadius:()=>[]},
      spawnVehicle:(v)=>{const b={...v,netId:spawned.length+1};spawned.push(b);registry.vehicles.set(b.netId,b);return b;},
      removeVehicle:(id)=>registry.vehicles.delete(id)};
    const traffic=new AmbientBoatTraffic(registry,{map,parkedVehicles:layout.initialParkedVehicles,
      colliders:layout.colliders,seed:7,enabled:true});
    expect(traffic.slots.length).toBeGreaterThan(0);
    // Refill is the ambient (re)spawn path; roll it for every ambient hull type.
    for(const modelId of ["speedboat","jetSki","airboat","sailboat"]){
      const slot={...traffic.slots[0],hull:{modelId,speed:5},id:null};
      const colors=new Set();
      for(let i=0;i<400;i++){
        traffic.refill(registry,slot,i,[]);
        const boat=spawned.at(-1);
        expect(boat.modelId).toBe(modelId);
        expect(getVehicleSpec(modelId).palettes).toContain(boat.colorHex);
        colors.add(boat.colorHex);
      }
      expect(colors.size).toBeGreaterThan(4); // default plus several alt hull colors
      expect([...colors].some(color=>color!==null)).toBe(true);
    }
  });

  test("seeded mixes and headings vary; triple frequency caps at six slots without changing parked craft",()=>{
    const bay = cases[1];
    const same=makeRegistry(bay,100);
    const a=fleet(same).map(samePose),b=fleet(makeRegistry(bay,100)).map(samePose);
    expect(a).toEqual(b);
    expect(a).not.toEqual(fleet(makeRegistry(bay,141)).map(samePose));
    expect(a.length).toBe(6);
    expect(fleet(makeRegistry(bay,100,0))).toHaveLength(0);
    expect([...same.vehicles.values()].filter(v=>v.state===VEHICLE_STATE.PARKED).map(v=>[v.modelId,v.x,v.z]))
      .toEqual(bay.layout.initialParkedVehicles.map(v=>[v.modelId,v.x,v.z]));
    const changed = {...bay.map, terrain:{...bay.map.terrain, polygon:[[-240,-240],[240,-240],[240,240],[-240,240]],islets:[]}};
    expect(buildAmbientBoatRoutes(changed)).toHaveLength(0);
    expect(buildAmbientBoatRoutes({...bay.map,regionId:"neon-marina-6"})).toHaveLength(0);
  });

  test("yields to a boat ahead and stays under player control without spawning extra boats",()=>{
    const r=makeRegistry(cases[1],100);
    const first=fleet(r)[0],slot=r.boatTraffic.slots[0];
    const bow=ambientBoatPose(slot.route,slot.offset+slot.direction*5,slot.direction);
    const blocker=r.spawnVehicle({modelId:"speedboat",...bow});
    const start=first.speed;
    for(let i=0;i<25;i++)r.step(.05,i,new Map());
    expect(first.speed).toBeLessThan(start*.2);
    expect(dist(first,blocker)).toBeGreaterThan(first.spec.radius+blocker.spec.radius);
    r.removeVehicle(blocker.netId);
    for(let i=0;i<35;i++)r.step(.05,25+i,new Map());
    expect(first.speed).toBeGreaterThan(2);
    const player={id:"captain",netId:17,x:first.x,z:first.z,vehicleId:null,mode:PLAYER_MODE.SWIMMING};
    expect(r.enterVehicle(first.netId,player,65).ok).toBe(true);
    const stopped={x:first.x,z:first.z};
    for(let i=0;i<540;i++)r.step(.05,70+i,new Map([[player.id,player]]));
    expect(first.state).toBe(VEHICLE_STATE.DRIVEN);
    expect(dist(stopped,first)).toBe(0);
    expect(fleet(r)).toHaveLength(5);
    expect(r.boatTraffic.slots).toHaveLength(6);
  });

  test("visible abandoned hulls are never teleported and pilots appear only on moving boats",()=>{
    const r=makeRegistry(cases[1],142);
    const [first] = fleet(r);
    const observer={x:first.x+9,z:first.z,mode:PLAYER_MODE.SWIMMING};
    first.state=VEHICLE_STATE.PARKED;first.speed=0;
    const pos={x:first.x,z:first.z};
    for(let i=0;i<600;i++)r.step(.05,i,new Map([["watch",observer]]));
    expect(r.get(first.netId)).toBe(first);
    expect(dist(pos,first)).toBe(0);
    for(let i=0;i<600;i++)r.step(.05,601+i,new Map());
    expect(r.get(first.netId)).toBeNull();
    expect(fleet(r)).toHaveLength(6);
    const carId="airboat", spec=getVehicleSpec(carId);
    const visible={id:1,x:15,z:16,heading:0,netState:"traffic",speed:6,spec,carId};
    const moored={...visible,id:2,netState:"parked"};
    const people=new NpcManager({drivableVehicles:[visible,moored]});
    people.syncDrivers();
    expect(getSeatedVehicleConfig(visible)?.poseActive).toBe("sit_speedboat");
    expect(people.trafficDrivers.has(visible.id)).toBe(true);
    expect(people.trafficDrivers.has(moored.id)).toBe(false);
    expect(people.npcs).toHaveLength(1);
    people.notifyVehicleStolen(visible.id);
    expect(people.npcs).toHaveLength(0);
  });

  test("Mangrove traffic keeps out of Sawgrass Cut's reserved sea plane strip",()=>{
    const {map,layout}=cases[1];
    const routes=buildAmbientBoatRoutes(map,layout.initialParkedVehicles,layout.colliders);
    expect(routes).toHaveLength(2);
    expect(routes.every(r=>r.samples.every(({x,z})=>x< -28 || x>166 || z<116 || z>152))).toBe(true);
    expect(NET_DEFAULTS.INTEREST_RADIUS).toBeGreaterThan(30);
  });
});
