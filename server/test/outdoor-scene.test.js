import { test, expect, mock } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);
const { OutdoorScene } = await import("../../game3d/outdoor-scene.js");
const { DocksideCarMarker, MissionMarker } = await import("../../game3d/mission-world.js");
const { DamageVfxManager } = await import("../../game3d/vfx-damage.js");
const { ShootingFxManager } = await import("../../game3d/shooting-fx.js");
import { createLoadout, fireWeapon } from "../../shared/weapons.js";

test("RPG flies past a parallel wall and parked car to the first car in its path", () => {
  const fx = new ShootingFxManager();
  const { projectile } = fireWeapon(createLoadout({ selected: "rpg" }), "rpg",
    { x: 0, z: 0 }, 0, [], 1000, () => 0.99);
  const car = { type: "vehicle", x: 0, z: 110, halfW: 0.9, halfD: 2 };
  const targets = [
    { type: "wall", x: 4, z: 15, halfW: 0.5, halfD: 20 },
    { ...car, x: 1.6, z: 5 },
    { ...car, z: 110.1 },
    car,
  ];
  let impact;
  fx.spawnRocket(projectile, { x: 0, y: 1, z: 0 }, hit => { impact = hit; });
  for (let i = 0; i < 300 && !impact; i++) fx.update(1 / 60, targets);
  expect(impact?.hitTarget).toBe(car);
  expect(impact.z).toBeCloseTo(car.z - car.halfD);
});

test("an elevated rocket hit leaves its scorch on the road", () => {
  const damage = new DamageVfxManager(new THREE.Scene());
  const road = 4;
  damage.triggerExplosion(0, 0, 7, road, road + 1.5);
  // Let the flash and glow expire before checking the remaining mark.
  for (let i = 0; i < 180; i++) damage.update(1 / 60);
  const mark = damage.group.children.find(mesh => mesh.geometry?.type === "CircleGeometry");
  expect(mark.position.y).toBeGreaterThanOrEqual(road);
  expect(mark.position.y).toBeLessThan(road + 0.1);
});

function isDrawn(scene, object) {
  let drawn = false;
  scene.traverseVisible(node => { if (node === object) drawn = true; });
  return drawn;
}

test("exterior markers and effects stay hidden through interior updates and return outside", () => {
  const scene = new THREE.Scene();
  const outdoor = new OutdoorScene(scene);
  const carMarker = new DocksideCarMarker(outdoor.group);
  const raceMarker = new MissionMarker(outdoor.group);
  const damage = new DamageVfxManager(outdoor.group);
  const interiorCue = new THREE.Group();
  scene.add(interiorCue);
  const car = { x: 4, z: 7 };
  const finish = { objective: { x: 5, z: 8, radius: 7, kind: "race" }, stepIndex: 1 };
  carMarker.update(car, 0, 0);
  raceMarker.update(finish);
  expect(isDrawn(scene, carMarker.group)).toBe(true);
  expect(isDrawn(scene, raceMarker.group)).toBe(true);
  outdoor.setVisible(false);
  carMarker.update(car, 0, 100);
  raceMarker.update(finish);
  expect(isDrawn(scene, carMarker.group)).toBe(false);
  expect(isDrawn(scene, raceMarker.group)).toBe(false);
  expect(isDrawn(scene, damage.group)).toBe(false);
  expect(isDrawn(scene, interiorCue)).toBe(true);
  outdoor.setVisible(true);
  expect(isDrawn(scene, carMarker.group)).toBe(true);
  expect(isDrawn(scene, raceMarker.group)).toBe(true);
});

test("hidden exteriors skip transform walks and publish current poses on the first return frame", () => {
  const scene = new THREE.Scene();
  const exterior = new OutdoorScene(scene);
  const vehicle = new THREE.Group();
  const room = new THREE.Group();
  scene.add(room);
  exterior.group.add(vehicle);
  scene.updateMatrixWorld();
  exterior.setVisible(false);
  expect(exterior.visible).toBe(false);
  const effect = new THREE.Group();
  vehicle.add(effect);
  vehicle.position.x = 12;
  effect.position.x = 3;
  room.position.y = 5;
  scene.updateMatrixWorld(true);
  expect(isDrawn(scene, effect)).toBe(false);
  expect(vehicle.matrixWorld.elements[12]).toBe(0);
  expect(room.matrixWorld.elements[13]).toBe(5);

  exterior.setVisible(true);
  scene.updateMatrixWorld();
  expect(isDrawn(scene, effect)).toBe(true);
  expect(effect.matrixWorld.elements[12]).toBe(15);
});

test("water and sky keep phase during hidden frames and resume at the new camera", async () => {
  const { WaterSystem } = await import("../../game3d/water.js");
  const { SkyWeatherSystem } = await import("../../game3d/sky.js");
  const camera = new THREE.PerspectiveCamera();
  const make = () => {
    const sky = new SkyWeatherSystem(new THREE.Scene());
    const water = new WaterSystem();
    water.attachOceanMesh(new THREE.Group());
    return { sky, water };
  };
  const live = make(), hidden = make();
  for (const dt of [0.03, 0.02, 0.05]) {
    live.sky.update(dt, camera);
    live.water.update(dt, camera);
    hidden.sky.advanceTime(dt);
    hidden.water.advanceTime(dt);
    expect(hidden.water.elapsedTime).toBe(live.water.elapsedTime);
  }
  camera.position.set(110, 5, -95);
  for (const { sky, water } of [live, hidden]) {
    sky.update(0.02, camera, { isOverview: true });
    sky.update(0.01, camera);
    water.update(0.01, camera);
  }
  expect(hidden.water.oceanMesh.position).toEqual(live.water.oceanMesh.position);
  expect(hidden.water.sharedUniforms.uTime.value).toBe(live.water.sharedUniforms.uTime.value);
  expect(hidden.water.sharedUniforms.uCameraPos.value).toEqual(camera.position);
  expect(hidden.sky.skyDome.position).toEqual(camera.position);
  expect(hidden.sky.clouds.length).toBeGreaterThan(0);
  hidden.sky.clouds.forEach((cloud, i) => {
    expect(cloud.mesh.position.distanceTo(live.sky.clouds[i].mesh.position)).toBeLessThan(1e-8);
  });
});

test("the room keeps its background and clock while outdoor atmosphere waits for reveal", async () => {
  const { DayNightController } = await import("../../game3d/day-night.js");
  const scene = new THREE.Scene();
  const room = new THREE.Color(0x121820);
  const sky = [], water = [];
  const clock = new DayNightController({
    scene, cycleSeconds: 120,
    skyWeather: { setAtmosphere: value => sky.push(value) },
    waterSystem: { setAtmosphere: value => water.push(value) },
  });
  const before = clock.worldTime;
  clock.update(60, room, false);
  expect(clock.worldTime).toBeCloseTo(before + 0.5);
  expect(scene.background).toBe(room);
  expect(sky).toHaveLength(0);
  expect(water).toHaveLength(0);
  clock.update(0, null, true);
  expect(scene.background).not.toBe(room);
  expect(sky).toHaveLength(1);
  expect(water).toHaveLength(1);
  expect(water[0].nightAmount).toBeGreaterThan(0);
});

test("interiors default to off-black while authored room skies remain intact", async () => {
  const { interiorAtmosphere } = await import("../../game3d/interior-atmosphere.js");
  const { getAeroAquariumAtmosphere } = await import("../../game3d/aquarium-aero-interior.js");
  const empty = interiorAtmosphere(null);
  const lit = interiorAtmosphere({ background: new THREE.Color("cyan"), sunIntensity: 0.36 });
  expect(empty.background.getHexString()).toBe("17171d");
  expect(lit.background).toBe(empty.background);
  expect(lit.sunIntensity).toBe(0.36);
  const aquarium = getAeroAquariumAtmosphere();
  expect(interiorAtmosphere(aquarium)).toBe(aquarium);
});

test("hidden vehicle range checks keep boat motion eligible without culling scenery", async () => {
  const { DrawDistanceManager } = await import("../../game3d/culling.js");
  const distance = new DrawDistanceManager(1);
  const scenery = new THREE.Group();
  new THREE.Scene().add(scenery);
  distance.add({ obj: scenery, tier: "building", x: 0, z: 0 });
  const boats = [0, 1000, 2000].map(x => ({ x, z: 0, group: new THREE.Group() }));
  distance.updateVehicles(1000, 0, boats, boats[2]);
  expect(boats.map(b => b.group.visible)).toEqual([false, true, true]);
  expect(scenery.visible).toBe(true);
  distance.invalidateStaticWindow();
  distance.update(1000, 0, { vehicles: boats, activeVehicle: boats[2] });
  expect(scenery.visible).toBe(false);
  expect(boats.map(b => b.group.visible)).toEqual([false, true, true]);
});

test("Aqua Paradise borrows the world clouds at noon and returns them to the outdoor clock", async () => {
  const { SkyWeatherSystem } = await import("../../game3d/sky.js");
  const { DayNightController } = await import("../../game3d/day-night.js");
  const { getAeroAquariumAtmosphere } = await import("../../game3d/aquarium-aero-interior.js");
  const scene = new THREE.Scene(), exterior = new OutdoorScene(scene);
  const sky = new SkyWeatherSystem(exterior.group);
  const clock = new DayNightController({ scene, skyWeather: sky });
  const camera = new THREE.PerspectiveCamera();
  const cloud = sky.clouds[0].mesh;
  clock.setManualOverride(.5);
  clock.update(0);
  const noon = sky.cloudUniforms.uTopColor.value.clone();
  clock.setManualOverride(0);
  clock.update(0);
  const night = sky.cloudUniforms.uTopColor.value.clone();
  expect(night.equals(noon)).toBe(false);

  const room = getAeroAquariumAtmosphere();
  exterior.setVisible(false);
  sky.setRoomSky(scene, room.worldSky);
  clock.update(1, room.background, false);
  sky.update(1, camera);
  expect(isDrawn(scene, cloud)).toBe(true);
  expect(sky.cloudUniforms.uTopColor.value).toEqual(noon);
  expect(sky.skyUniforms.uNightAmount.value).toBe(0);
  expect(clock.worldTime).toBe(0);
  sky.update(0, camera, { isOverview: true });
  expect(isDrawn(scene, cloud)).toBe(false);
  sky.update(0, camera);
  sky.setRoomSky(scene, null);
  expect(isDrawn(scene, cloud)).toBe(false);
  exterior.setVisible(true);
  clock.update(0);
  expect(isDrawn(scene, cloud)).toBe(true);
  expect(sky.cloudUniforms.uTopColor.value).toEqual(night);
});
