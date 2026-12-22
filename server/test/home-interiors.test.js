import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { PRESETS } from "../../buildings3d/recipes.js";
import { FLORIDA_HOME_LAYOUTS, suburbanGarageBays } from "../../shared/florida-suburban.js";
import { HOME_INTERIOR_PLANS } from "../../shared/home-interior-plans.js";
import { HOME_PROP_CATALOG, homePropSpec } from "../../shared/home-prop-catalog.js";
import { deriveDoors, interiorColliders, interiorRoom, interiorTypeForAnchor } from "../../shared/interiors.js";
import { interactionAt } from "../../shared/interior-life.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { createVisit, interactInside } from "../../shared/interior-service.js";

const familyKeys = Object.keys(PRESETS).filter(key => PRESETS[key].category === "family").sort();
const gap = .13;
const adjacent = [[0,1],[1,0],[0,-1],[-1,0]];

function contains(polygon, x, z) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [a,b] = polygon[i], [u,v] = polygon[j];
    if ((b > z) !== (v > z) && x < (u-a)*(z-b)/(v-b)+a) inside = !inside;
  }
  return inside;
}

const move = (x,z,colliders) => canPlayerMoveTo(x,z,colliders,[],undefined,undefined,{interior:true});

test("every Middle Class preset has a matching residential interior and exact bay count", () => {
  expect(Object.keys(HOME_INTERIOR_PLANS).sort()).toEqual(familyKeys);
  for (const key of familyKeys) {
    const preset = PRESETS[key], plan = interiorRoom(key);
    expect(plan.label).toBe(preset.label);
    expect(interiorTypeForAnchor({presetKey:key})).toBe(key);
    expect(interiorTypeForAnchor({presetKey:key,interior:{enabled:false}})).toBeNull();
    expect(interiorTypeForAnchor({presetKey:key,interior:{enabled:true,type:"grocery"}})).toBe("grocery");
    const layout = FLORIDA_HOME_LAYOUTS[preset.suburban];
    const garage = layout?.parts.find(p => p.role === "garage");
    const bays = plan.walls.filter(w => w.garageDoor);
    expect(bays.length).toBe(garage ? suburbanGarageBays(garage).length : 0);
    if (garage) {
      expect(plan.exteriorEntry).toMatchObject({x:layout.entry[0],z:layout.entry[1]});
      for (const w of bays) {
        const dx=w.x2-w.x1,dz=w.z2-w.z1;
        expect(Math.abs(Math.sin(Math.atan2(-dz,dx)-(garage.heading??0)))).toBeLessThan(1e-6);
      }
    }
    expect(plan.walls.every(w => w.height <= 2.52)).toBe(true);
    expect(plan.props.filter(p => HOME_PROP_CATALOG[p.type]?.light).length).toBeGreaterThan(1);
    for (const p of plan.props) expect(homePropSpec(p)).toMatchObject({type:p.type,label:expect.any(String)});
    expect(interiorColliders(key)).toBe(plan.colliders);
  }
});

for (const key of familyKeys) {
  test(key+" keeps the player on its footprint and connects the walkable ground-floor zones", () => {
    const plan = HOME_INTERIOR_PLANS[key], {spawn,colliders,exit,floors} = plan;
    const zone = (x,z) => floors.find(f => contains(f.polygon,x,z))?.role;
    const seen = new Set(["0,0"]), queue = [[0,0]], reached = new Set();
    let exitReachable = false, outside = null;
    expect(move(spawn.x,spawn.z,colliders)).toBe(true);
    const bays = plan.props.filter(p => p.type === "garageMat");
    const reachedBays = new Set();
    while (queue.length) {
      const [i,j] = queue.pop(), x = spawn.x + i*gap, z = spawn.z + j*gap;
      const role = zone(x,z);
      if (!role) { outside = [x,z]; break; }
      reached.add(role);
      bays.forEach((p,n) => { if (Math.hypot(p.x-x,p.z-z) < .70) reachedBays.add(n); });
      exitReachable ||= Math.hypot(exit.x-x,exit.z-z) <= exit.radius;
      for (const [a,b] of adjacent) {
        const u = i+a, v = j+b, id = u+","+v;
        if (seen.has(id)) continue;
        seen.add(id);
        if (move(spawn.x+u*gap,spawn.z+v*gap,colliders)) queue.push([u,v]);
      }
    }
    expect(outside).toBeNull();
    expect(exitReachable).toBe(true);
    expect([...reached].sort()).toEqual([...new Set(floors.map(f => f.role))].sort());
    expect(reachedBays.size).toBe(bays.length);
  });
}

test("authored home doors are reachable on every map where the models are placed", async () => {
  const maps = new URL("../../data/island-maps/",import.meta.url);
  let count = 0;
  for (const file of readdirSync(maps).filter(name => /\d\.json$/.test(name))) {
    const raw = await Bun.file(new URL(file,maps)).json();
    const map = normalizeIslandMap(raw,raw.regionId);
    const {buildingAnchors,colliders} = buildIslandStaticLayout({map});
    const doors = deriveDoors(buildingAnchors).filter(d => familyKeys.includes(d.type));
    const blocked = doors.filter(door => !canPlayerMoveTo(door.x,door.z,colliders,[],undefined,undefined,{map}));
    expect(blocked.map(d => d.doorId)).toEqual([]);
    count += doors.length;
  }
  expect(count).toBeGreaterThan(0);
});

test("home visits do not imply a shop, residents, purchases, or property ownership", async () => {
  const home = "buttonwood_bend", visit = createVisit(home,"door:house");
  expect(visit.cast).toEqual([]);
  expect(interactionAt(home,visit.cast,HOME_INTERIOR_PLANS[home].exit)).toMatchObject({kind:"exit"});
  expect((await interactInside(null,{interior:visit},{
    visitId:visit.visitId,actorId:"invented",action:"snack",txId:"fake-purchase",
  })).ok).toBe(false);
});
