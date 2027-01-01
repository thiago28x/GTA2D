import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";

mock.module("three", () => THREE);
const noop = () => {};
if (typeof globalThis.Image === "undefined") globalThis.Image = class { set src(_v) {} };
if (typeof globalThis.document === "undefined") {
  const ctx = new Proxy({
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createImageData: (w,h) => ({ data:new Uint8ClampedArray(w*h*4),width:w,height:h }),
    getImageData: (_x,_y,w,h) => ({ data:new Uint8ClampedArray(w*h*4),width:w,height:h }),
    measureText: s => ({ width:String(s).length * 8 }),
  }, { get: (target,prop) => target[prop] ?? noop });
  globalThis.document = { createElement:()=>({ width:0,height:0,getContext:()=>ctx }) };
}

const { DrivableVehicle } = await import("../../game3d/car.js");
const { VehicleCloseups } = await import("../../game3d/vehicle-closeups.js");
const { NightLighting, createMountedLightRig, disposeVehicleLightRig, MOUNTED_LIGHT_RIGS } = await import("../../game3d/night-lights.js");

function countDisposed(resource) {
  let count=0;
  resource.addEventListener("dispose",()=>count++);
  return () => count;
}
const hit = (vehicle,scene) => vehicle.triggerImpactDeformation(20,scene,{nx:-1,nz:0,frontFactor:1,forceDetach:true});

test("real ordinary vehicle disposal clears scene-detached hood and doors exactly once", () => {
  const scene = new THREE.Scene();
  const vehicle = new DrivableVehicle({ carId:"tanCompactSedan" });
  scene.add(vehicle.group);
  hit(vehicle,scene);
  const deformation=vehicle.deformation;
  expect(deformation.getState().hoodStatus).toBe("detached");
  const hood=scene.getObjectByName("DeformableHoodPivot");
  expect(hood.parent).toBe(scene);
  const hoodDisposals=countDisposed(hood.children[0].geometry);
  const detached=vehicle.doors.filter(door=>door.damageStatus==="detached");
  expect(detached.length).toBeGreaterThan(0);
  for (const door of detached) expect(door.group.parent).toBe(scene);
  vehicle.dispose();
  vehicle.dispose();
  expect(vehicle.deformation).toBeNull();
  expect(scene.getObjectByName("DeformableHoodPivot")).toBeUndefined();
  expect(scene.getObjectByName("EngineBay")).toBeUndefined();
  expect(hoodDisposals()).toBe(1);
  for (const door of detached) expect(door.group.parent).not.toBe(scene);
  expect(deformation.onImpact(20,{forceDetach:true})).toBeNull();
});

test("model LOD change releases the old deformation before disposing a closeup and can attach to the current model again", () => {
  const scene = new THREE.Scene();
  const vehicle = new DrivableVehicle({ carId:"redHatchback" });
  scene.add(vehicle.group);
  const closeups = new VehicleCloseups();
  hit(vehicle,scene);
  const oldHood = scene.getObjectByName("DeformableHoodPivot");
  expect(oldHood.parent).toBe(scene);
  expect(closeups.add(vehicle)).toBe(true);
  expect(vehicle.deformation).toBeNull();
  expect(oldHood.parent).toBeNull();
  const model = vehicle.closeupModel;
  hit(vehicle,scene);
  expect(vehicle.detailed).toBe(model);
  const hdHood=scene.getObjectByName("DeformableHoodPivot");
  expect(hdHood.parent).toBe(scene);
  const disposer=countDisposed(hdHood.children[0].geometry);
  closeups.remove(vehicle);
  expect(vehicle.closeupModel).toBeUndefined();
  expect(vehicle.deformation).toBeNull();
  expect(vehicle.detailed).toBeNull();
  expect(hdHood.parent).toBeNull();
  expect(disposer()).toBe(1);
  hit(vehicle,scene);
  expect(vehicle.deformation.getState().hoodStatus).toBe("detached");
  expect(scene.getObjectByName("DeformableHoodPivot")).not.toBe(hdHood);
  vehicle.dispose();
});

test("night light interest eviction and vehicle teardown release private rig buffers, not shared textures", () => {
  const scene = new THREE.Scene();
  const vehicle = new DrivableVehicle({carId:"tanCompactSedan",id:"test"});
  scene.add(vehicle.group);
  const lights = new NightLighting(scene);
  const player = {x:0,z:0,isInVehicle:false};
  const step = vehicles => lights.update(.016,{worldTime:.1,player,vehicles});
  const texDisposals=countDisposed(lights.glowTex);
  vehicle.x=90;
  step([vehicle]);
  expect(lights.carRigs.size).toBe(0);
  vehicle.x=1;
  step([vehicle]);
  const entry = lights.carRigs.get("test");
  const mesh = entry.bodyRig.children.find(node=>node.isMesh);
  const geoDisposals=countDisposed(mesh.geometry), matDisposals=countDisposed(mesh.material);
  step([]);
  expect(lights.carRigs.size).toBe(0);
  expect(entry.rig.parent).toBeNull();
  expect(entry.bodyRig.parent).toBeNull();
  expect(geoDisposals()).toBe(1);
  expect(matDisposals()).toBe(1);
  expect(texDisposals()).toBe(0);
  step([vehicle]);
  const next = lights.carRigs.get("test");
  expect(next).not.toBe(entry);
  const nextMesh=next.bodyRig.children.find(node=>node.isMesh);
  const nextDisposals=countDisposed(nextMesh.geometry);
  vehicle.dispose();
  vehicle.dispose();
  expect(lights.carRigs.size).toBe(0);
  expect(nextDisposals()).toBe(1);
  expect(texDisposals()).toBe(0);
});

test("mounted billboard rig does not dispose Three's shared Sprite geometry or shared glow texture", () => {
  const glowTex = new THREE.Texture(), beamTex=new THREE.Texture();
  const rigRoot = new THREE.Group(), bodyGroup = new THREE.Group();
  rigRoot.add(bodyGroup);
  const spec = Object.values(MOUNTED_LIGHT_RIGS).find(candidate=>candidate.billboard);
  expect(spec).toBeDefined();
  const entry = createMountedLightRig({group:rigRoot,bodyGroup,halfD:2},spec,{glowTex,beamTex});
  const sprite=entry.bodyRig.children.find(node=>node.isSprite);
  expect(sprite).toBeDefined();
  const geometryDisposals=countDisposed(sprite.geometry), textureDisposals=countDisposed(glowTex);
  const materialDisposals=countDisposed(sprite.material);
  disposeVehicleLightRig(entry);
  disposeVehicleLightRig(entry);
  expect(geometryDisposals()).toBe(0);
  expect(textureDisposals()).toBe(0);
  expect(materialDisposals()).toBe(1);
});

test("crush and repair remain visible across stock HD, customized HD and base body LOD changes", async () => {
  const {stock,CARS}=await import("../../auto-shop/catalog.js");
  for(const upgraded of [false,true]){
    const vehicle=new DrivableVehicle({carId:"redHatchback"});
    if(upgraded)vehicle.upgrades={build:stock(CARS.find(car=>car.id===vehicle.carId))};
    const closeups=new VehicleCloseups();
    vehicle.crushed=true;vehicle.syncTransform();
    expect(closeups.add(vehicle)).toBe(true);
    let model=vehicle.closeupModel;
    const expectedScale=model.bodyGroup.scale.y;
    const frame=()=>closeups.update(.016,[vehicle],{x:vehicle.x,z:vehicle.z},vehicle,false);
    frame();expect(model.bodyGroup.scale.y).toBe(expectedScale*.45);
    expect(vehicle.bodyGroup.scale.y).toBe(.45);
    for(let i=0;i<3;i++)frame();
    expect(model.bodyGroup.scale.y).toBe(expectedScale*.45);
    vehicle.crushed=false;vehicle.syncTransform();frame();
    expect(vehicle.bodyGroup.scale.y).toBe(1);
    expect(model.bodyGroup.scale.y).toBe(expectedScale);
    closeups.remove(vehicle);expect(vehicle.closeupModel).toBeUndefined();
    vehicle.crushed=true;vehicle.syncTransform();
    frame();model=vehicle.closeupModel;
    expect(model).toBeDefined();
    expect(model.bodyGroup.scale.y).toBe(expectedScale*.45);
    closeups.clear();vehicle.dispose();
  }
});

test("first frame after a night visit refreshes headlights without a false braking flash", () => {
  const scene = new THREE.Scene();
  const vehicle = new DrivableVehicle({ carId: "tanCompactSedan", id: "returning" });
  scene.add(vehicle.group);
  const lights = new NightLighting(scene);
  const player = { x: 0, z: 0, isInVehicle: false };
  const step = worldTime => lights.update(0.016, { worldTime, player, vehicles: [vehicle] });
  vehicle.speed = 12;
  step(0.5);
  const rig = lights.carRigs.get(vehicle.id);
  expect(rig.level).toBe(0);
  lights.advanceTime(10, 0.1);
  vehicle.speed = 4;
  lights.refreshAssignments();
  step(0.1);
  expect(rig.level).toBeGreaterThan(0.9);
  expect(rig.brakeLevel).toBe(0);
  vehicle.speed = 3;
  step(0.1);
  expect(rig.brakeLevel).toBeGreaterThan(0);
  vehicle.dispose();
});

test("detached parts stay outside a working garage while the street is hidden", async () => {
  const { OutdoorScene } = await import("../../game3d/outdoor-scene.js");
  const { createGarageDoorController } = await import("../../game3d/garage-doors.js");
  const scene = new THREE.Scene();
  const exterior = new OutdoorScene(scene);
  const fleet = new THREE.Group();
  const vehicle = new DrivableVehicle({ carId: "tanCompactSedan" });
  fleet.add(vehicle.group);
  const door = new THREE.Group();
  door.userData.openableGarageDoor = { open: 0 };
  exterior.group.add(fleet, door);
  const controller = createGarageDoorController(exterior.group);
  exterior.setVisible(false);
  hit(vehicle, null); // The car's own collision path resolves the effects parent.
  const hood = scene.getObjectByName("DeformableHoodPivot");
  expect(hood.parent).toBe(exterior.group);
  controller.update(0.2, [], { x: 0, z: 2 });
  expect(door.userData.openableGarageDoor.open).toBeGreaterThan(0);
  const visible = new Set();
  scene.traverseVisible(node => visible.add(node));
  expect(visible.has(hood)).toBe(false);
  exterior.setVisible(true);
  scene.traverseVisible(node => visible.add(node));
  expect(visible.has(hood)).toBe(true);
  vehicle.dispose();
});

test("a hidden cruiser keeps predicting motion and shows current sirens on return", async () => {
  const { OutdoorScene } = await import("../../game3d/outdoor-scene.js");
  const { PoliceView } = await import("../../game3d/police-view.js");
  const { packUnit } = await import("../../shared/police-wire.js");
  const exterior = new OutdoorScene(new THREE.Scene());
  const previous = globalThis.document;
  let police;
  try {
    globalThis.document = { ...previous, getElementById: () => ({ classList: { toggle() {} }, style: {} }) };
    police = new PoliceView(exterior.group);
  } finally {
    globalThis.document = previous;
  }
  exterior.setVisible(false);
  const car = packUnit({ id: "dispatch_1", owner: 1, x: 1, z: 3, heading: 0, speed: 8, phase: 0, car: true });
  police.sync({ units: [car], people: [], stars: 1 }, noop);
  police.update(0.05, 50);
  expect(police.units[0].z).toBeGreaterThan(3);
  expect(police.getActiveSirenRigs()).toHaveLength(0);
  exterior.setVisible(true);
  police.update(0.05, 100);
  const [rig] = police.getActiveSirenRigs();
  expect(rig.z).toBe(police.units[0].z);
  police.sync({ units: [], people: [], stars: 0 }, noop);
});

test("interest shares exact road assets until last release and reclaims only the same car's closeup", async () => {
  const { WorldVehiclesManager } = await import("../../game3d/world-vehicles.js");
  const scene = new THREE.Scene();
  const world = new WorldVehiclesManager(scene);
  const meta = [1, 2, 3].map(n => ({
    n, model: "redHatchback", color: "#bb3322", engineLocked: n === 2,
  }));
  const snapshot = meta.map(({ n }) => ({ n, x: n * 5, z: 3, s: 0, h: 0 }));
  world.applyMetaList(meta);
  world.updateInterest(snapshot);
  const a = world.get(1), b = world.get(2);
  const shell = v => v.bodyGroup.children.find(m => Array.isArray(m.material) && m.material[0].map);
  const body = shell(a), paint = body.material[0];
  const geometryDisposed = countDisposed(body.geometry), textureDisposed = countDisposed(paint.map);
  expect(shell(b).geometry).toBe(body.geometry);
  expect(shell(b).material[0]).not.toBe(paint);
  expect(shell(b).material[0].map).toBe(paint.map);
  expect(a.wheels[0].pivot).not.toBe(b.wheels[0].pivot);
  expect(b.engineLocked).toBe(true);
  expect(a.getCollider().x).toBe(5);
  a.setDriverDoorOpen(true);
  a.updateDoors(.5);
  expect(a.doors.some(d => d.open > 0)).toBe(true);
  expect(b.doors.every(d => d.open === 0)).toBe(true);
  world.closeups.add(a);
  const hd = a.closeupModel;
  expect(hd).toBeDefined();
  world.updateInterest([], [1]);
  world.applyMetaList(meta);
  world.updateInterest([{ ...snapshot[0], x: 7 }]);
  expect(world.get(1)).toBe(a);
  expect(a.getCollider().x).toBe(7);
  world.closeups.add(a);
  expect(a.closeupModel).toBe(hd);
  world.updateInterest([], [1]);
  world.applyMetaList([{ ...meta[0], color: "#224488" }]);
  world.updateInterest([snapshot[0]]);
  expect(shell(a).material[0].map).not.toBe(paint.map);
  world.closeups.add(a);
  expect(a.closeupModel).not.toBe(hd);
  expect(geometryDisposed()).toBe(0);
  expect(textureDisposed()).toBe(0);
  hit(b, scene);
  world.updateInterest([], [1, 2]);
  world.clear();
  expect(geometryDisposed()).toBe(1);
  expect(textureDisposed()).toBe(1);
});

test("yachts use mounted hardtop headlights and stern taillight instead of car fallback", () => {
  const glowTex = new THREE.Texture();
  const beamTex = new THREE.Texture();
  for (const [carId, minY, maxZ, tailY, maxTailZ] of [
    ["pierPressure", 4, 1, 1.245, -5],
    ["slipHappens", 2.4, 1, 0.795, -3],
  ]) {
    const spec = MOUNTED_LIGHT_RIGS[carId];
    expect(spec).toBeDefined();
    const vehicle = new DrivableVehicle({ carId, id: `${carId}-1` });
    const entry = createMountedLightRig(vehicle, spec, { glowTex, beamTex });
    expect(entry.rig.name).toBe("MountedLights");
    expect(entry.headGlows).toHaveLength(2);
    expect(entry.headGlows.every(g => g.position.y > minY && g.position.z < maxZ)).toBe(true);
    expect(entry.tailGlow.position.y).toBeCloseTo(tailY, 3);
    expect(entry.tailGlow.position.z).toBeLessThan(maxTailZ);
    disposeVehicleLightRig(entry);
    vehicle.dispose();
  }
  for (const carId of ["speedboat", "sailboat"]) {
    const spec = MOUNTED_LIGHT_RIGS[carId];
    const vehicle = new DrivableVehicle({ carId, id: `${carId}-1` });
    const entry = createMountedLightRig(vehicle, spec, { glowTex, beamTex });
    expect(entry.headGlows).toHaveLength(1);
    expect(entry.headGlows[0].position.x).toBe(0);
    disposeVehicleLightRig(entry);
    vehicle.dispose();
  }
  glowTex.dispose();
  beamTex.dispose();
});
