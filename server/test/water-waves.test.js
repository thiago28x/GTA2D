import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
mock.module("three", () => THREE);

const {
  OCEAN_WAVE_COMPONENTS,
  OCEAN_SWELL_GLSL,
  buildWaveMaskData,
  sampleWaveMask,
  evaluateOceanWave,
  targetWaveCalmFactor,
  WatercraftWaveMotion,
} = await import("../../game3d/water-waves.js");
const { WaterSystem, createOceanWaveGeometry, OCEAN_GRID_SNAP } = await import("../../game3d/water.js");
const { DrivableVehicle } = await import("../../game3d/car.js");
const { computeSeatedRiderWorldTransform } = await import("../../game3d/seated-rider.js");
const { canEmitYachtBubbles } = await import("../../game3d/yacht-wake.js");

function builtVehicle(name = "fixture", length = 2.8, width = 1.2) {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  return {
    group,
    bodyGroup,
    wheels: [],
    rotors: [],
    doors: [],
    meta: { name, width, length },
    dispose() {},
  };
}

const syntheticMap = {
  terrain: {
    polygon: [
      [-20, -20],
      [20, -20],
      [20, 20],
      [-20, 20],
    ],
    marshTint: [200, 200, 30, 30],
    backwaterTint: [-200, -200, 25, 25],
  },
  roads: { paths: [] },
  objects: [],
};

test("evaluateOceanWave analytical gradients and time derivative match finite differences", () => {
  const x = 112.4, z = -67.8, t = 4.35, eps = 1e-4;
  const center = evaluateOceanWave(x, z, t, 1);
  const dx = (evaluateOceanWave(x + eps, z, t, 1).h - evaluateOceanWave(x - eps, z, t, 1).h) / (2 * eps);
  const dz = (evaluateOceanWave(x, z + eps, t, 1).h - evaluateOceanWave(x, z - eps, t, 1).h) / (2 * eps);
  const dt = (evaluateOceanWave(x, z, t + eps, 1).h - evaluateOceanWave(x, z, t - eps, 1).h) / (2 * eps);

  expect(center.dhdx).toBeCloseTo(dx, 4);
  expect(center.dhdz).toBeCloseTo(dz, 4);
  expect(center.dhdt).toBeCloseTo(dt, 4);

  const half = evaluateOceanWave(x, z, t, 0.5);
  expect(half.h).toBeCloseTo(center.h * 0.5, 6);
  expect(evaluateOceanWave(x, z, t, 0).h).toBe(0);
});

test("targetWaveCalmFactor keeps open ocean lively and dampens near shore, marsh, and backwater", () => {
  const open = targetWaveCalmFactor(140, 0, syntheticMap);
  const nearShore = targetWaveCalmFactor(23, 0, syntheticMap);
  const marsh = targetWaveCalmFactor(200, 200, syntheticMap);
  const backwater = targetWaveCalmFactor(-200, -200, syntheticMap);

  expect(open).toBeCloseTo(1.0, 4);
  expect(nearShore).toBeLessThan(0.4);
  expect(marsh).toBeLessThan(0.25);
  expect(backwater).toBeLessThan(0.25);
});

test("jetski bounces over open ocean wave crests at high speed and splashes on touchdown without altering planar position", () => {
  const jetSki = new DrivableVehicle({
    carId: "jetSki",
    map: syntheticMap,
    x: 120,
    z: 80,
    heading: Math.atan2(OCEAN_WAVE_COMPONENTS[0].dx, OCEAN_WAVE_COMPONENTS[0].dz) + Math.PI,
    speed: 28,
    built: builtVehicle("jetSki", 2.8, 1.15),
  });

  let maxAirborne = 0;
  let maxAbsPitch = 0;
  let maxAbsRoll = 0;
  let maxSplash = 0;
  let pausedWakeWhileAirborne = false;
  let t = 0;
  const dt = 1 / 60;
  const heading = jetSki.heading;

  for (let i = 0; i < 360; i++) {
    t += dt;
    // Advance along heading across incoming waves
    jetSki.x += Math.sin(heading) * jetSki.speed * dt;
    jetSki.z += Math.cos(heading) * jetSki.speed * dt;
    const prevX = jetSki.x;
    const prevZ = jetSki.z;
    const splash = jetSki.updateWaterMotion(dt, t);
    expect(jetSki.x).toBe(prevX);
    expect(jetSki.z).toBe(prevZ);
    expect(jetSki.altitude).toBe(0);

    maxAirborne = Math.max(maxAirborne, jetSki.waveAirborne);
    maxAbsPitch = Math.max(maxAbsPitch, Math.abs(jetSki.wavePitch));
    maxAbsRoll = Math.max(maxAbsRoll, Math.abs(jetSki.waveRoll));
    maxSplash = Math.max(maxSplash, splash);
    if (jetSki.waveAirborne > 0.16 && !canEmitYachtBubbles(jetSki)) {
      pausedWakeWhileAirborne = true;
    }
  }

  expect(maxAirborne).toBeGreaterThan(0.18);
  expect(maxAirborne).toBeLessThanOrEqual(1.2);
  expect(maxAbsPitch).toBeGreaterThan(0.08);
  expect(maxAbsRoll).toBeGreaterThan(0.02);
  expect(maxSplash).toBeGreaterThan(0.25);
  expect(pausedWakeWhileAirborne).toBe(true);

  const riderPose = computeSeatedRiderWorldTransform(jetSki);
  expect(riderPose).not.toBeNull();
  expect(riderPose.pitch).toBeCloseTo(-(jetSki.suspension?.pitch || 0) + jetSki.wavePitch, 5);
  expect(riderPose.roll).toBeCloseTo(-(jetSki.suspension?.roll || 0) + jetSki.waveRoll, 5);

  jetSki.dispose();
});

test("heavy yachts roll gently without jumping airborne, and airborne/land seaplanes settle flat", () => {
  const yacht = new WatercraftWaveMotion("pierPressure", { category: "watercraft", maxSpeed: 15 });
  const yachtVeh = { x: 140, z: 120, heading: 0.4, speed: 14, altitude: 0, map: syntheticMap, spec: { category: "watercraft", maxSpeed: 15 } };
  let yachtMaxY = 0;
  let yachtMaxAir = 0;
  for (let i = 0; i < 180; i++) {
    const r = yacht.update(1 / 60, yachtVeh, i / 60);
    yachtMaxY = Math.max(yachtMaxY, Math.abs(r.y));
    yachtMaxAir = Math.max(yachtMaxAir, r.airborne);
  }
  expect(yachtMaxY).toBeGreaterThan(0.04);
  expect(yachtMaxAir).toBeLessThan(0.03);

  const goose = new WatercraftWaveMotion("goose", { category: "aircraft", flight: "amphibian", maxSpeed: 50 });
  const gooseVeh = { x: 150, z: 150, heading: 0, speed: 4, altitude: 0, map: syntheticMap, spec: { category: "aircraft", flight: "amphibian", maxSpeed: 50 } };
  const floating = goose.update(1 / 60, gooseVeh, 1.2);
  expect(Math.abs(floating.y)).toBeGreaterThan(0.005);

  // Once airborne, wave motion decays smoothly toward 0
  gooseVeh.altitude = 4;
  let last = floating;
  for (let i = 0; i < 90; i++) {
    last = goose.update(1 / 60, gooseVeh, 1.2 + i / 60);
  }
  expect(Math.abs(last.y)).toBeLessThan(0.01);
  expect(Math.abs(last.pitch)).toBeLessThan(0.01);
  expect(Math.abs(last.roll)).toBeLessThan(0.01);
});

test("WaterSystem injects synchronized sampleOceanSwell into vertex and fragment shaders and snaps 3D grid", () => {
  const geo = createOceanWaveGeometry();
  const posAttr = geo.getAttribute("position");
  expect(posAttr.count).toBeLessThan(6000);
  expect(posAttr.count).toBeGreaterThan(2000);
  geo.dispose();

  const water = new WaterSystem(syntheticMap);
  expect(water.oceanMaterial.vertexShader).toContain("vec3 sampleOceanSwell(vec2 p, float t)");
  expect(water.oceanMaterial.vertexShader).toContain("uWaveMask");
  expect(water.oceanMaterial.fragmentShader).toContain("vec3 sampleOceanSwell(vec2 p, float t)");
  expect(water.oceanMaterial.fragmentShader).toContain("sampleOceanSwell(p, uTime)");
  expect(OCEAN_SWELL_GLSL).toContain("sampleOceanSwell");
  expect(water.waveMask?.valid).toBe(true);
  expect(sampleWaveMask(water.waveMask, 0, 0)).toBe(0);
  expect(sampleWaveMask(water.waveMask, 140, 0)).toBeCloseTo(1.0, 3);
  expect(sampleWaveMask(water.waveMask, 200, 200)).toBeLessThan(0.2);

  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), water.oceanMaterial);
  water.attachOceanMesh(mesh);
  water.update(0.016, { position: new THREE.Vector3(10, 8, 20) }, { x: 47.2, z: -31.8 });
  expect(mesh.position.x).toBe(Math.round(47.2 / OCEAN_GRID_SNAP) * OCEAN_GRID_SNAP);
  expect(mesh.position.z).toBe(Math.round(-31.8 / OCEAN_GRID_SNAP) * OCEAN_GRID_SNAP);
  water.dispose();
});

test("airboat and nearshore watercraft never submerge below the 3D water surface", () => {
  const mask = buildWaveMaskData(syntheticMap);
  const airboat = new DrivableVehicle({
    carId: "airboat",
    map: syntheticMap,
    x: 130,
    z: 90,
    heading: 0.5,
    speed: 18,
    built: builtVehicle("airboat", 4.4, 2.2),
  });

  // Open ocean choppy ride: hull y never plunges significantly below the 3D surface under it
  let worstSubmerge = 0;
  const dt = 1 / 60;
  for (let i = 0; i < 300; i++) {
    const t = i * dt;
    airboat.x += Math.sin(airboat.heading) * airboat.speed * dt;
    airboat.z += Math.cos(airboat.heading) * airboat.speed * dt;
    airboat.updateWaterMotion(dt, t, mask);
    const submerge = airboat.waveSurfaceY - airboat.waveY;
    if (submerge > worstSubmerge) worstSubmerge = submerge;
  }
  expect(worstSubmerge).toBeLessThan(0.06);

  // Near-shore / pier mooring: minimal dip, never submerging deck
  const dockedAirboat = new DrivableVehicle({
    carId: "airboat",
    map: syntheticMap,
    x: 22.5,
    z: 0,
    heading: 0,
    speed: 0,
    built: builtVehicle("airboat", 4.4, 2.2),
  });
  let minDockedY = Infinity;
  for (let i = 0; i < 180; i++) {
    dockedAirboat.updateWaterMotion(dt, i * dt, mask);
    if (dockedAirboat.waveY < minDockedY) minDockedY = dockedAirboat.waveY;
  }
  expect(minDockedY).toBeGreaterThan(-0.04);

  // Idle jetski in open ocean trough (low tide): stays clearly above water surface, never submerging
  const idleJetSki = new DrivableVehicle({
    carId: "jetSki",
    map: syntheticMap,
    x: 140,
    z: 95,
    heading: 0.7,
    speed: 0,
    built: builtVehicle("jetSki", 2.8, 1.15),
  });
  let sawDeepTrough = false;
  let worstTroughClearance = Infinity;
  for (let i = 0; i < 600; i++) {
    idleJetSki.updateWaterMotion(dt, i * dt, mask);
    if (idleJetSki.waveSurfaceY < -0.18) {
      sawDeepTrough = true;
      worstTroughClearance = Math.min(worstTroughClearance, idleJetSki.waveY - idleJetSki.waveSurfaceY);
    }
  }
  expect(sawDeepTrough).toBe(true);
  expect(worstTroughClearance).toBeGreaterThan(0.08);

  airboat.dispose();
  dockedAirboat.dispose();
  idleJetSki.dispose();
});
