import { expect, test } from "bun:test";
import { createFixedNpcTrafficCandidates } from "../../shared/npc-traffic-candidates.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { getMainRoadZ } from "../../shared/island-math.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";

const rng = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const reachable = (v, x, z) => {
  const distance = (v.x - x) ** 2 + (v.z - z) ** 2;
  return distance <= 5 ** 2 || distance <= ((v.spec?.radius ?? 2.2) + 1.5) ** 2;
};

test("fixed traffic candidate cells preserve exact reachable vehicles and insertion order", () => {
  const random = rng(78);
  const vehicles = Array.from({ length: 250 }, (_, i) => ({
    id: i, x: random() * 400 - 200, z: random() * 400 - 200,
    spec: { radius: random() * 16 - 4 },
  }));
  const boundary = { id: 333, x: -16, z: 16, spec: { radius: 6.5 } };
  vehicles.splice(2, 0, boundary, boundary);
  const candidates = createFixedNpcTrafficCandidates(vehicles, 5);
  expect(candidates).not.toBeNull();
  for (const [x, z] of [[-8, 16], [-24, 16], [-16, 24], [-16, 8], ...Array.from({length: 10000}, () => [random()*420-210, random()*420-210])]) {
    expect(candidates(x, z).filter(v => reachable(v, x, z)).map(v => v.id))
      .toEqual(vehicles.filter(v => reachable(v, x, z)).map(v => v.id));
  }
  expect(candidates(NaN, 0) === vehicles).toBe(true);
  expect(createFixedNpcTrafficCandidates(vehicles.slice(0, 15), 5)).toBeNull();
  expect(createFixedNpcTrafficCandidates([...vehicles, { x: Infinity, z: 0 }], 5)).toBeNull();
  expect(createFixedNpcTrafficCandidates([...vehicles, { x: 0, z: 0, spec: {radius: 10000} }], 5)).toBeNull();
});

test("fixed authoritative traffic matches linear NPC hit/dodge order, RNG and state over multiple ticks", () => {
  const a = new NpcManager({ seed: 109 });
  const b = new NpcManager({ seed: 109 });
  const cars = Array.from({length: 40}, (_, i) => ({
    netId: i+1, x: i*4-80, z: getMainRoadZ(i*4-80), heading: Math.PI/2,
    speed: i%3===0 ? 4 : 3, state: i%3===0 ? VEHICLE_STATE.DRIVEN : VEHICLE_STATE.TRAFFIC,
    spec: { radius: 2.2, length: 4.2, width: 1.8 },
  }));
  // Explicit overlapping driven vehicles; the source order must win.
  cars[1] = { ...cars[0], netId: 400 };
  for (let i=0;i<100;i++) {
    const x=i*1.6-80, z=getMainRoadZ(x)+(i%2===0?0:0.5);
    for(const m of [a,b]) m.spawnNpc({presetId:"jason_coastal",routineId:"idle",x,z});
  }
  const events = [[],[]];
  for(let tick=0;tick<100;tick++){
    for(const car of cars)car.x+=car.speed*.05;
    for(const [index,m] of [a,b].entries())m.update(.05,{
      trafficVehicles:cars, fixedTrafficPositions:index===1,
      onNpcHit:({npc,vehicle,killed,damage})=>events[index].push(["hit",npc.id,vehicle.netId,killed,damage]),
      onNpcDodge:(npc,v)=>events[index].push(["dodge",npc.id,v.netId]),
    });
    expect(JSON.stringify(a.npcs)===JSON.stringify(b.npcs)).toBe(true);
  }
  expect(events[0].some(e => e[0] === "hit")).toBe(true);
  expect(events[0].some(e => e[0] === "dodge")).toBe(true);
  expect(events[0].find(e => e[0] === "hit")[2]).toBe(1);
  expect(events[0]).toEqual(events[1]);
  expect(a.rng()).toBe(b.rng());
});

test("manager with mutable local drivable vehicles never opts into fixed candidate lookup", () => {
  const local={id:"local",x:0,z:getMainRoadZ(0),heading:0,speed:4};
  const m=new NpcManager({seed:175,drivableVehicles:[local]});
  const cars=Array.from({length:30},(_,i)=>({id:i,x:300+i,z:0,speed:4,heading:0}));
  for(let i=0;i<64;i++)m.spawnNpc({routineId:"idle",x:-50+i/4,z:getMainRoadZ(-50)});
  let fullScan=false;
  m._checkVehicleImpact=(_npc, moving)=>{ fullScan ||= moving.length===31&&moving[0]===local;return false; };
  m.update(.05,{trafficVehicles:cars,fixedTrafficPositions:true});
  expect(fullScan).toBe(true);
});
