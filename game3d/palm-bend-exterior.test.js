import { expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";

mock.module("three", () => THREE);

const { buildFloridaSuburban } = await import("../buildings3d/archetypes/floridaSuburban.js");
const { PRESETS } = await import("../buildings3d/recipes.js");
const { getApproxBuildingSize } = await import("../shared/building-footprints.js");
const { suburbanDrive, suburbanLayout, suburbanYard } = await import("../shared/florida-suburban.js");
const { HOME_INTERIOR_PLANS } = await import("../shared/home-interior-plans.js");
const recipe = PRESETS.palm_bend_garage_house;
const layout = suburbanLayout(recipe);
const [main, , garage] = layout.parts;

test("Palm Bend rear floor, wall and collider share a footprint without moving the drive", () => {
  const plan = HOME_INTERIOR_PLANS.palm_bend_garage_house;
  const rear = main.z - main.d / 2;
  expect(rear).toBeCloseTo(-7.72, 7);
  expect(Math.min(...plan.floors.flatMap(f => f.polygon.map(p => p[1])))).toBeCloseTo(rear, 7);
  for (const role of ["bedroom2", "bathroom", "storage"]) {
    const floor = plan.floors.find(f => f.room === role);
    expect(Math.min(...floor.polygon.map(p => p[1]))).toBeCloseTo(rear, 7);
  }
  const size = getApproxBuildingSize(recipe);
  expect(size.body.offsetZ - size.body.halfD).toBeCloseTo(rear, 7);
  expect(size.bodyParts.some(b => Math.abs(main.x-b.x) < b.halfW && Math.abs(-7-b.z) < b.halfD)).toBe(true);
  expect(main.z + main.d / 2).toBeCloseTo(.61, 7);
  expect(plan.exteriorEntry).toMatchObject({x:1.08,z:.61});
  expect(garage).toMatchObject({x:-2.99,z:.02,w:3.51,d:5.36,heading:-.465});
  expect(suburbanDrive(layout)).toEqual(suburbanDrive({...layout,rearYardDepth:0}));
  const yard = suburbanYard(layout);
  expect(yard.centerZ + yard.depth / 2).toBeCloseTo(13.25 / 2, 7);
  expect(yard.centerZ - yard.depth / 2).toBeLessThan(rear-.25);
});

test("Palm Bend carries the original hip ridge and street-facing eave over its back rooms", () => {
  const documentBefore = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
        closePath() {}, fill() {}, stroke() {}, arc() {},
      }),
    }),
  };
  const textures = [];
  try {
    const root = buildFloridaSuburban(recipe, textures);
    root.updateMatrixWorld(true);
    const body = root.children.find(c => c.name === "main");
    const roof = body.children.find(c => c.isGroup && c.position.y === .14 + main.h);
    const pos = roof.children[0].geometry.attributes.position;
    const pts = Array.from({length:pos.count}, (_,i) =>
      new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(roof.children[0].matrixWorld));
    const highest = Math.max(...pts.map(p => p.y));
    const ridges = pts.filter(p => Math.abs(p.y-highest)<1e-5);
    expect(Math.min(...pts.map(p => p.z))).toBeCloseTo(-7.97, 5);
    expect(Math.max(...pts.map(p => p.z))).toBeCloseTo(.86, 5);
    expect(ridges.every(p => Math.abs(p.z+2.23)<1e-5)).toBe(true);
    expect(Math.min(...ridges.map(p => p.x))).toBeCloseTo(.28, 5);
    expect(Math.max(...ridges.map(p => p.x))).toBeCloseTo(2.50, 5);
  } finally {
    globalThis.document = documentBefore;
    for (const texture of textures) texture.dispose();
  }
});
