import { expect, test } from "bun:test";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { ROAD_CLOSURE_PROPS, roadClosureCollider } from "../../shared/road-closure-props.js";
import { canMoveTo, DEFAULT_VEHICLE_SPEC, stepVehicle } from "../../shared/vehicle-physics.js";

const [cone,barricade,jersey,sign,full] = ROAD_CLOSURE_PROPS;
const entry = (prop, rotY = 0, scale = 1) => ({
  id: prop.id, source: "added", category: "prop", assetType: prop.type, pos: [10,0,5], rotY, scale,
});

test("the movable cone, folding barricade and sign do not create hidden colliders", () => {
  for (const p of [cone,barricade,sign]) expect(roadClosureCollider(entry(p))).toBeNull();
  expect(roadClosureCollider({ ...entry(full), deleted: true })).toBeNull();
  expect(roadClosureCollider({ ...entry(full), scale: -2 })).toBeNull();
});

test("solid concrete follows the saved angle and actual model width", () => {
  const c = roadClosureCollider(entry(jersey,Math.PI/2,1.5));
  expect(c.halfW).toBeCloseTo(.54);
  expect(c.halfD).toBeCloseTo(1.8);
  expect(canMoveTo(10,6.7,[c],.2,0,null,{allowWater:true})).toBe(false);
  expect(canMoveTo(11,6.7,[c],.2,0,null,{allowWater:true})).toBe(true);
});

test("the modular road closure stops cars in either lane and remains local to its footprint", () => {
  const placement = entry(full);
  const without = buildIslandStaticLayout({ map:{ regionId:"vice-key-1", objects:[] } });
  const withClosure = buildIslandStaticLayout({ map:{ regionId:"vice-key-1", objects:[placement] } });
  expect(without.colliders.some(c=>c.ownerId===full.id)).toBe(false);
  const c = withClosure.colliders.filter(c=>c.ownerId===full.id);
  expect(c).toHaveLength(1);
  for (const x of [8,12]) {
    const car = { x, z: 0, heading:0, speed:0 };
    let collided = false;
    for (let tick=0; tick<125; tick++) {
      collided ||= stepVehicle(car,{up:true},1/40,c,DEFAULT_VEHICLE_SPEC).collided;
    }
    expect(collided).toBe(true);
    expect(car.z).toBeLessThan(placement.pos[2]);
  }
  expect(canMoveTo(16,5,c,1.4,0)).toBe(true);
});
