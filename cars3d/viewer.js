import * as THREE from "three";
import { CAR_CATALOG, CAR_ORDER, DOOR_SWING, buildCar, buildShowModelOpeningDoors } from "./builders.js";
import { VEHICLE_SPECS, formatVehiclePrice, getVehicleSpec, isPremiumVehicle } from "../shared/vehicle-catalog.js";
import { ZONE_TYPES } from "../shared/island-zones.js";
import { vehicleDistricts } from "../shared/vehicle-zones.js";
import { VehicleSuspension } from "../game3d/suspension.js";
import { DamageVfxManager } from "../game3d/vfx-damage.js";
import { stepHelicopter } from "../shared/helicopter-physics.js";
import {
  canVehicleWheelie,
  detectMotorbikeLaunch,
  hasLaunchWheelie,
  isMotorbike,
  setVehicleAccelScale,
  VEHICLE_ACCEL_SCALE,
} from "../shared/vehicle-physics.js";
import { resetHandbrakeDrift, stepHandbrakeDrift } from "../shared/handbrake-drift.js";
import {
  applySeatedRiderTransform,
  getSeatedRiderPose,
  isSeatedOpenVehicle,
} from "../game3d/seated-rider.js";
import { buildNpc, generateRandomNpcConfig } from "../npcs3d/index.js";
import {
  BIKE_LIGHT_RIGS,
  MOUNTED_LIGHT_RIGS,
  TRUCK_LAMPS,
  beamTexture,
  createMountedLightRig,
  radialGlowTexture,
} from "../game3d/night-lights.js";
import { PixelCarRenderer } from "./renderer.js";
import { installPerformanceModal } from "./performance-modal.js";
import { installTrafficPopulationModal } from "./traffic-population-modal.js";
import { createPerformanceTuning } from "./performance-tuning.js";
import { releaseStudioCarModel } from "./studio-model-lifecycle.js";
import { createStudioRenderGate, studioNeedsContinuousFrame } from "./studio-render-state.js";
import { createVehicleAudio } from "./studio-engine.js";
import { CAMERA_SETTINGS_KEY, createChaseCameraRig, loadCameraSettings } from "./chase-camera.js";
import { visibleStudioTriangles, sameStudioValues, studioTriangleStamp } from "./studio-polygon-badges.js";
import { buildStockShowCar } from "./show-models/coachwork.js";
import { buildShowroomLayout } from "./showroom-layout.js";
import { createPixelMaterial, createRoadCheckerTexture } from "./textures.js";
import { generateRecipeFromSeed, buildProceduralHouse } from "../buildings3d/generator.js";
import { createPalmTree, createLeafyTree, createGroundBush } from "../game3d/foliage.js";
import {
  DEFORMATION_PROTOTYPE_CAR_ID,
  attachVehicleDeformation,
  createCrashBrickWall,
  resolveWallCollision,
  applyWallBump,
} from "./deformations.js";

const performanceTuning = createPerformanceTuning(() => window.localStorage);
const ACCEL_SCALE_STORAGE_KEY = "cars3d.accel-scale.v1";
const canvas = document.getElementById("viewport");
const renderer = new PixelCarRenderer(canvas, {
  pixelScale: 2,
  outlineStrength: 0.85,
  frustumHalfH: 9.2,
  sunAngle: 120,
  background: "#76777a",
  minimumZoom: 0.08,
  distance: 160, // far pull-back so the lot never clips through the near plane
});

const els = {
  carTitle: document.getElementById("carTitle"),
  hudHint: document.getElementById("hudHint"),
  focusSelect: document.getElementById("focusSelect"),
  carSearch: document.getElementById("carSearch"),
  rngPixel: document.getElementById("rngPixel"),
  valPixel: document.getElementById("valPixel"),
  rngOutline: document.getElementById("rngOutline"),
  valOutline: document.getElementById("valOutline"),
  rngSun: document.getElementById("rngSun"),
  valSun: document.getElementById("valSun"),
  carList: document.getElementById("carList"),
  btnTrackSpawn: document.getElementById("btnTrackSpawn"),
  trackSelect: document.getElementById("trackSelect"),
  trackBlurb: document.getElementById("trackBlurb"),
  btnTrackView: document.getElementById("btnTrackView"),
  btnCrashCorrala: document.getElementById("btnCrashCorrala"),
  btnCrashReset: document.getElementById("btnCrashReset"),
  btnBikeLights: document.getElementById("btnBikeLights"),
  rngAccelScale: document.getElementById("rngAccelScale"),
  valAccelScale: document.getElementById("valAccelScale"),
  crashStatus: document.getElementById("crashStatus"),
};

function applyAccelScale(percent) {
  const clamped = Math.max(40, Math.min(120, Math.round(Number(percent) || 80)));
  if (els.rngAccelScale) els.rngAccelScale.value = String(clamped);
  if (els.valAccelScale) els.valAccelScale.textContent = String(clamped);
  setVehicleAccelScale(clamped / 100);
  try { window.localStorage.setItem(ACCEL_SCALE_STORAGE_KEY, String(clamped)); } catch {}
}

try {
  const saved = Number(window.localStorage.getItem(ACCEL_SCALE_STORAGE_KEY));
  applyAccelScale(Number.isFinite(saved) && saved > 0 ? saved : 80);
} catch {
  applyAccelScale(80);
}
els.rngAccelScale?.addEventListener("input", () => applyAccelScale(els.rngAccelScale.value));

/**
 * Builds the checkered asphalt road pad + raised sidewalk curb matching the reference showcase.
 */
function buildCheckeredRoadPad() {
  const padGroup = new THREE.Group();
  padGroup.name = "CheckeredRoadPad";

  const roadTex = createRoadCheckerTexture("#727376", "#808184");
  // 10x the original 68x64 pad (texture repeat scales with size, so the
  // checker squares stay the same world size — there's just 10x more lot
  // to drive around on, with the test track east of the lineup).
  const roadW = 680;
  const roadD = 640;
  roadTex.repeat.set(roadW / 1.9, roadD / 1.9);

  const roadMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(roadW, roadD),
    createPixelMaterial(roadTex)
  );
  roadMesh.rotation.x = -Math.PI * 0.5;
  roadMesh.position.set(19, 0, 0);
  roadMesh.receiveShadow = true;
  padGroup.add(roadMesh);

  const curbMat = createPixelMaterial("#c2c3c6");
  const curbMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, roadD), curbMat);
  curbMesh.position.set(-4.2, 0.07, 0);
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  padGroup.add(curbMesh);

  const sideTex = createRoadCheckerTexture("#9c9da0", "#acadb0");
  const sideW = 12;
  sideTex.repeat.set(sideW / 1.9, roadD / 1.9);
  const sidewalkMesh = new THREE.Mesh(
    new THREE.BoxGeometry(sideW, 0.12, roadD),
    createPixelMaterial(sideTex)
  );
  sidewalkMesh.position.set(-4.41 - sideW * 0.5, 0.06, 0);
  sidewalkMesh.receiveShadow = true;
  padGroup.add(sidewalkMesh);

  return padGroup;
}

const roadPad = buildCheckeredRoadPad();
renderer.scene.add(roadPad);
const studioVfx = new DamageVfxManager(renderer.scene);

// --- Test tracks: closed drift loops east of the lineup -------------------
// Dark asphalt ribbon with white edge lines, a dashed centre line and a
// checkered start/finish strip, laid flat on the checker lot. Spawn sits on
// each track's south straight at the start line, heading +X, with the crash
// wall 26 ahead covering the north half. White edge lines are walls (below).
// Centreline control points (x, z) relative to TRACK_CENTER, in driving
// order from the start line. +z is south.
const TRACK_CENTER = new THREE.Vector3(215, 0, 0); // east of the showroom lots
const TRACKS = [
  {
    id: "akina", name: "Akina Loop", width: 10, seed: 20261228,
    blurb: "Original test loop: east bulge, hairpin notch, winding esses.",
    points: [
      [0, 64], [42, 62], [68, 50], [82, 32], [72, 12], [50, 0], [36, -8],
      [34, -22], [24, -28], [14, -19], [12, -38], [10, -58], [2, -72],
      [-8, -74], [-14, -60], [-16, -42], [-24, -26], [-38, -14], [-46, 2],
      [-58, 16], [-70, 34], [-72, 50], [-58, 60], [-38, 63],
    ],
  },
  {
    // Switchback rows joined by hairpins: drift one way, flick, drift back.
    // Long west return sweeper resets you for the next climb.
    id: "hairpins", name: "Hairpin Heaven", width: 13, seed: 20261229,
    blurb: "Switchback rows and hairpins. Flick from lock to lock.",
    points: [
      [0, 64], [40, 64], [66, 60], [80, 48], [76, 34], [56, 28], [16, 28],
      [-24, 28], [-48, 32], [-58, 22], [-52, 8], [-32, 2], [8, 2], [42, 0],
      [66, -2], [74, -15], [62, -30], [28, -34], [-12, -34], [-44, -38],
      [-64, -50], [-76, -42], [-80, -16], [-78, 14], [-76, 34], [-64, 56],
      [-38, 64],
    ],
  },
  {
    // One huge wide bowl: long constant-radius sweepers to hold a slide,
    // with an S-kink north and west so the drift has to change direction.
    id: "bowl", name: "The Bowl", width: 14, seed: 20261230,
    blurb: "Huge wide sweepers. Hold one long slide, then flick the kinks.",
    points: [
      [0, 66], [44, 64], [72, 52], [86, 28], [84, 0], [70, -22], [50, -36],
      [30, -30], [14, -42], [0, -52], [-24, -56], [-48, -48], [-66, -30],
      [-60, -12], [-72, 6], [-76, 28], [-68, 50], [-44, 64], [-20, 68],
    ],
  },
  {
    // Linked S-curves the whole lap: the road never stops changing
    // direction, so a good lap is one continuous linked drift.
    id: "esses", name: "Esses", width: 12, seed: 20261231,
    blurb: "Linked S-curves all lap. One continuous drift if you nail it.",
    points: [
      [0, 64], [36, 64], [58, 54], [52, 36], [62, 20], [78, 30], [88, 12],
      [78, -6], [70, -28], [50, -36], [52, -56], [28, -66], [10, -52],
      [-8, -64], [-30, -58], [-36, -40], [-58, -42], [-76, -28], [-68, -10],
      [-80, 6], [-70, 26], [-52, 30], [-46, 46], [-34, 60], [-14, 64],
    ],
  },
];
const TRACK_STORAGE_KEY = "turbo-vice-test-track";
let currentTrack = TRACKS[0];
try {
  const saved = TRACKS.find((t) => t.id === window.localStorage.getItem(TRACK_STORAGE_KEY));
  if (saved) currentTrack = saved;
} catch {}
let trackCurve = null;
let trackSpawn = null;
let trackCentrelineSamples = [];
function applyTrack(track) {
  currentTrack = track;
  trackCurve = new THREE.CatmullRomCurve3(
    track.points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true, "centripetal"
  );
  const tangent = trackCurve.getTangentAt(0);
  trackSpawn = {
    x: TRACK_CENTER.x + track.points[0][0],
    z: TRACK_CENTER.z + track.points[0][1],
    heading: Math.atan2(tangent.x, tangent.z), // along the south straight
    onTrack: true,
  };
  trackCentrelineSamples = trackCurve.getSpacedPoints(960)
    .map((point) => [TRACK_CENTER.x + point.x, TRACK_CENTER.z + point.z]);
}
applyTrack(currentTrack);

// Flat ribbon following the centreline between two lateral offsets
// (negative = left of travel direction, positive = right).
function trackRibbonGeometry(offsetA, offsetB, segments = 420) {
  const positions = [];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const point = trackCurve.getPointAt(u);
    const tangent = trackCurve.getTangentAt(u);
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    for (const offset of [offsetA, offsetB]) {
      positions.push(
        TRACK_CENTER.x + point.x + normal.x * offset, 0,
        TRACK_CENTER.z + point.z + normal.z * offset
      );
    }
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildTestTrack() {
  const group = new THREE.Group();
  group.name = "TestTrack";
  const half = currentTrack.width / 2;

  const asphalt = new THREE.Mesh(
    trackRibbonGeometry(-half, half),
    createPixelMaterial("#4a4c50")
  );
  asphalt.position.y = 0.02;
  asphalt.receiveShadow = true;
  group.add(asphalt);

  const edgeMat = createPixelMaterial("#e8e6df");
  for (const [a, b] of [[-half, -half + 0.7], [half - 0.7, half]]) {
    const edge = new THREE.Mesh(trackRibbonGeometry(a, b), edgeMat);
    edge.position.y = 0.035;
    group.add(edge);
  }

  // Dashed centre line, spaced by arc length (skip near the start strip).
  const dashGeo = new THREE.PlaneGeometry(3, 0.5);
  dashGeo.rotateX(-Math.PI * 0.5);
  const dashMat = createPixelMaterial("#f2f0e8");
  const trackLength = trackCurve.getLength();
  const DASH_SPACING = 9;
  for (let d = DASH_SPACING; d < trackLength - 4; d += DASH_SPACING) {
    const u = d / trackLength;
    const point = trackCurve.getPointAt(u);
    const tangent = trackCurve.getTangentAt(u);
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(TRACK_CENTER.x + point.x, 0.045, TRACK_CENTER.z + point.z);
    dash.rotation.y = Math.atan2(-tangent.z, tangent.x);
    group.add(dash);
  }

  // Checkered start/finish strip across the track at the spawn point:
  // 16 squares across the width, 4 rows along the driving direction.
  const startTangent = trackCurve.getTangentAt(0);
  const startNormal = new THREE.Vector3(-startTangent.z, 0, startTangent.x).normalize();
  const sq = currentTrack.width / 16;
  const sqGeo = new THREE.PlaneGeometry(sq, sq);
  sqGeo.rotateX(-Math.PI * 0.5);
  const sqBlack = createPixelMaterial("#17181c");
  const sqWhite = createPixelMaterial("#f2f0e8");
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 16; col++) {
      const along = (row - 1.5) * sq;
      const across = (col - 7.5) * sq;
      const tile = new THREE.Mesh(sqGeo, (row + col) % 2 === 0 ? sqBlack : sqWhite);
      tile.position.set(
        trackSpawn.x + startTangent.x * along + startNormal.x * across,
        0.045,
        trackSpawn.z + startTangent.z * along + startNormal.z * across
      );
      tile.rotation.y = Math.atan2(-startTangent.z, startTangent.x);
      group.add(tile);
    }
  }

  return group;
}

let trackGroup = buildTestTrack();
renderer.scene.add(trackGroup);

// Roadside dressing: seeded random map-editor buildings and trees scattered
// alongside the track. Pure decoration (no collision); the road's
// white edge lines are the walls.
// Placement checks distance to the whole centreline so nothing lands on
// another leg of the loop (hairpin infield, esses).
function buildTrackScenery() {
  const group = new THREE.Group();
  group.name = "TestTrackScenery";
  let seed = currentTrack.seed;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const centreline = trackCurve.getSpacedPoints(240);
  const clearOfTrack = (x, z, minDist) => centreline.every((p) => {
    const dx = TRACK_CENTER.x + p.x - x, dz = TRACK_CENTER.z + p.z - z;
    return dx * dx + dz * dz >= minDist * minDist;
  });
  const length = trackCurve.getLength();
  const place = (object, distance, side, offset, faceRoad) => {
    const u = (distance % length) / length;
    const point = trackCurve.getPointAt(u);
    const tangent = trackCurve.getTangentAt(u);
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const x = TRACK_CENTER.x + point.x + normal.x * side * offset;
    const z = TRACK_CENTER.z + point.z + normal.z * side * offset;
    object.position.set(x, 0, z);
    object.rotation.y = faceRoad
      ? Math.atan2(-normal.x * side, -normal.z * side)
      : rng() * Math.PI * 2;
    group.add(object);
    return [x, z];
  };

  // Buildings: one every ~34 units, alternating sides, set back from road.
  for (let d = 24, i = 0; d < length; d += 26, i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const offset = currentTrack.width / 2 + 6 + rng() * 4;
    const u = d / length;
    const point = trackCurve.getPointAt(u);
    const tangent = trackCurve.getTangentAt(u);
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const x = TRACK_CENTER.x + point.x + normal.x * side * offset;
    const z = TRACK_CENTER.z + point.z + normal.z * side * offset;
    if (!clearOfTrack(x, z, currentTrack.width / 2 + 3.5)) continue;
    const house = buildProceduralHouse(generateRecipeFromSeed(1000 + i * 37, null)).group;
    place(house, d, side, offset, true);
  }

  // Trees and bushes: denser, both sides, closer to the edge.
  for (let d = 6; d < length; d += 8) {
    for (const side of [-1, 1]) {
      if (rng() > 0.8) continue;
      const offset = currentTrack.width / 2 + 2.5 + rng() * 4.5;
      const u = ((d + rng() * 6) % length) / length;
      const point = trackCurve.getPointAt(u);
      const tangent = trackCurve.getTangentAt(u);
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const x = TRACK_CENTER.x + point.x + normal.x * side * offset;
      const z = TRACK_CENTER.z + point.z + normal.z * side * offset;
      if (!clearOfTrack(x, z, currentTrack.width / 2 + 1.8)) continue;
      const roll = rng();
      const tree = roll < 0.45
        ? createPalmTree(0.85 + rng() * 0.5, rng() * Math.PI * 2)
        : roll < 0.85
          ? createLeafyTree(rng() < 0.25 ? "poinciana" : "green", 0.85 + rng() * 0.5)
          : createGroundBush(0.9 + rng() * 0.7, rng() < 0.4);
      tree.position.set(x, 0, z);
      tree.rotation.y = rng() * Math.PI * 2;
      group.add(tree);
    }
  }
  return group;
}
let trackSceneryGroup = buildTrackScenery();
renderer.scene.add(trackSceneryGroup);

// White edge lines are walls: while on the track, the car centre may not
// cross half-width minus its radius from the centreline. Pushes the car
// back in with a bump-and-keep-going slide, like the brick wall.
function resolveTrackEdgeCollision(entry) {
  const none = { collided: false, impactSpeed: 0, nx: 0, nz: 0, frontFactor: 0 };
  if (!entry.onTrack) return none;
  let nearest = null, nearestDistSq = Infinity;
  for (const [x, z] of trackCentrelineSamples) {
    const dx = entry.x - x, dz = entry.z - z;
    const distSq = dx * dx + dz * dz;
    if (distSq < nearestDistSq) { nearestDistSq = distSq; nearest = [x, z]; }
  }
  const radius = entry.spec?.radius
    ?? Math.max(1.25, Math.min(2.0, (entry.meta?.length ?? 3.2) * 0.44));
  const limit = currentTrack.width / 2 - radius;
  const dist = Math.sqrt(nearestDistSq);
  if (dist <= limit || dist === 0) return none;
  const ox = (entry.x - nearest[0]) / dist, oz = (entry.z - nearest[1]) / dist;
  entry.x = nearest[0] + ox * limit;
  entry.z = nearest[1] + oz * limit;
  const { approach, frontFactor } = applyWallBump(entry, -ox, -oz);
  if (approach > 0.25) {
    return { collided: true, impactSpeed: approach, nx: -ox, nz: -oz, frontFactor };
  }
  return { ...none, frontFactor };
}

const crashWall = createCrashBrickWall({
  x: trackSpawn.x + 26,
  z: trackSpawn.z - currentTrack.width / 4, // north half only, south half open
  thickness: 1.6,
  width: 5, // base width; placeCrashWall scales it to half the road
  height: 2.4,
});
renderer.scene.add(crashWall.group);
function placeCrashWall() {
  crashWall.group.position.set(trackSpawn.x + 26, 0, trackSpawn.z - currentTrack.width / 4);
  crashWall.group.scale.z = (currentTrack.width / 2) / 5;
  crashWall.collider.x = trackSpawn.x + 26;
  crashWall.collider.z = trackSpawn.z - currentTrack.width / 4;
  crashWall.collider.halfD = currentTrack.width / 4;
}
placeCrashWall();

const carEntries = [];
const bikeGlowTex = radialGlowTexture();
const bikeBeamTex = beamTexture();
const bikeLightRigs = new Map();
let bikeLightsOn = true;
let studioLightRevision=0;

const DAY_BACKGROUND = "#76777a";
const NIGHT_BACKGROUND = "#161e36";
const DAY_LIGHT = {
  hemiSky: 0xdce4ff, hemiGround: 0x675a8f, hemiIntensity: 0.98,
  sunColor: 0xfff4de, sunIntensity: 1.6,
};
const NIGHT_LIGHT = {
  hemiSky: 0x5c76b8, hemiGround: 0x263052, hemiIntensity: 0.72,
  sunColor: 0xaab8e8, sunIntensity: 0.35,
};
let nightMode = false;
let detailedLightsOn=true;
let bikeLightsBeforeNight = bikeLightsOn;

/** Adds glowing head/tail lamps + a road pool to a car that has no bike rig. */
function createCarNightLights(entry) {
  const group = new THREE.Group();
  group.name = "NightCarLights";
  group.visible = false;
  const { length, width, height } = entry.meta;
  const halfD = length * 0.5;
  const lampY = Math.min(0.56, height * 0.46);

  const [lampX, frontY, frontZ, rearY, rearZ] = TRUCK_LAMPS[entry.carId]
    ?? [width * 0.3, lampY, halfD + 0.012, lampY, -halfD - 0.012];
  const headLensMat = new THREE.MeshBasicMaterial({ color: "#fff3d2", toneMapped: false });
  const tailLensMat = new THREE.MeshBasicMaterial({ color: "#ff3327", toneMapped: false });
  const headGlowMat = new THREE.SpriteMaterial({
    map: bikeGlowTex, color: "#ffdca8", transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const tailGlowMat = new THREE.SpriteMaterial({
    map: bikeGlowTex, color: "#ff2a1a", transparent: true, opacity: 0.42,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const poolMat = new THREE.MeshBasicMaterial({
    map: bikeGlowTex, color: "#ffdca8", transparent: true, opacity: 0.14,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });

  const lensGeo = new THREE.BoxGeometry(0.17, 0.09, 0.03);
  for (const side of [-1, 1]) {
    const x = side * lampX;
    const head = new THREE.Mesh(lensGeo, headLensMat);
    head.position.set(x, frontY, frontZ);
    group.add(head);
    const tail = new THREE.Mesh(lensGeo, tailLensMat);
    tail.position.set(x, rearY, rearZ);
    group.add(tail);

    const headGlow = new THREE.Sprite(headGlowMat);
    headGlow.position.set(x, frontY, frontZ + 0.048);
    headGlow.scale.set(0.62, 0.62, 1);
    group.add(headGlow);
    const tailGlow = new THREE.Sprite(tailGlowMat);
    tailGlow.position.set(x, rearY, rearZ - 0.048);
    tailGlow.scale.set(0.46, 0.46, 1);
    group.add(tailGlow);
  }

  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 20), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.04, halfD + 2.6);
  pool.scale.set(width * 1.4, Math.max(2.5, length * 0.7), 1);
  group.add(pool);

  entry.group.add(group);
  entry.nightLights = group;
}

function attachNightLights(entry) {
  const spec = MOUNTED_LIGHT_RIGS[entry.carId];
  if (!spec) {
    createCarNightLights(entry);
    entry.nightLights.visible = nightMode;
    return;
  }
  const lights = createMountedLightRig(entry, spec, {
    glowTex: bikeGlowTex, beamTex: bikeBeamTex, glowLayer: 0,
  });
  lights.rig.visible = lights.bodyRig.visible = nightMode;
  lights.lensMat.emissiveIntensity = 2.2;
  lights.brakeMat.emissiveIntensity = 1.5;
  lights.headGlowMat.opacity = 0.4;
  lights.tailGlowMat.opacity = 0.28;
  lights.beamMat.opacity = 0.18;
  lights.poolMat.opacity = 0.16;
  entry.mountedLights = lights;
}

function applyNightMode() {
  detailedLightsOn=nightMode;
  const light = nightMode ? NIGHT_LIGHT : DAY_LIGHT;
  renderer.scene.background.set(nightMode ? NIGHT_BACKGROUND : DAY_BACKGROUND);
  renderer.hemiLight.color.setHex(light.hemiSky);
  renderer.hemiLight.groundColor.setHex(light.hemiGround);
  renderer.hemiLight.intensity = light.hemiIntensity;
  renderer.sunLight.color.setHex(light.sunColor);
  renderer.sunLight.intensity = light.sunIntensity;

  if (nightMode) {
    bikeLightsBeforeNight = bikeLightsOn;
    bikeLightsOn = true;
  } else {
    bikeLightsOn = bikeLightsBeforeNight;
  }
  applyBikeLightsState();

  for (const entry of carEntries) {
    if (entry.mountedLights) {
      entry.mountedLights.rig.visible = nightMode;
      entry.mountedLights.bodyRig.visible = nightMode;
    }
    if (entry.nightLights) entry.nightLights.visible = nightMode;
    if (entry.detailed?.lights) entry.detailed.lights(nightMode);
  }
}

function applyBikeRigState(rigEntry){
  rigEntry.rig.visible=bikeLightsOn;
  if(rigEntry.bodyRig)rigEntry.bodyRig.visible=bikeLightsOn;
  rigEntry.lensMat.emissiveIntensity=bikeLightsOn?2.2:0;
  rigEntry.beamMat.opacity=bikeLightsOn ? .18 : 0;
  rigEntry.poolMat.opacity=bikeLightsOn ? .16 : 0;
  rigEntry.headGlowMat.opacity=bikeLightsOn ? .4 : 0;
  rigEntry.brakeMat.emissiveIntensity=bikeLightsOn?1.35:.25;
  rigEntry.tailGlowMat.opacity=bikeLightsOn ? .28 : 0;
}
function applyBikeLightsState(){
  studioLightRevision++;
  for(const rigEntry of bikeLightRigs.values())applyBikeRigState(rigEntry);
}
function attachStudioLights(entry){
  const spec=BIKE_LIGHT_RIGS[entry.carId];
  if(spec){
    const rig=createMountedLightRig(entry,spec,{glowTex:bikeGlowTex,beamTex:bikeBeamTex,glowLayer:0});
    bikeLightRigs.set(entry.carId,rig);applyBikeRigState(rig);
  }else attachNightLights(entry);
}

els.btnBikeLights?.addEventListener("click", () => {
  bikeLightsOn = !bikeLightsOn;
  applyBikeLightsState();
});

CAR_ORDER.forEach((carId, idx) => {
  const built = buildCar(carId, { forwardAxis: "z" });
  const detailed = buildStockShowCar(carId, { lights: false });
  let doors = built.doors;
  if (detailed) {
    detailed.group.rotation.y = -Math.PI / 2;
    built.group.children.forEach(child => { child.visible = false; });
    built.group.add(detailed.group);
    doors = buildShowModelOpeningDoors(detailed.bodyGroup, carId);
  }
  const spec = performanceTuning.spec(carId, getVehicleSpec(carId));
  const homeHeading = Math.PI * 0.5;
  const entryObj = {
    ...built,
    doors,
    detailed,
    carId,
    spec,
    category: spec.category || "special",
    suspension: new VehicleSuspension(spec.suspension),
    index: idx,
    homeX: 0,
    homeZ: 0,
    homeHeading,
    xPos: 0,
    zPos: 0,
    x: 0,
    z: 0,
    groundY: 0,
    heading: homeHeading,
    speed: 0,
    prevSpeed: 0,
    driftFactor: 0,
    velHeading: homeHeading,
    slipAngle: 0,
    drifting: false,
    altitude: 0,
    velX: 0,
    velZ: 0,
    rotorSpool: 0,
    flightPhase: "grounded",
    _heliPitch: 0,
    _heliRoll: 0,
  };
  if (canVehicleWheelie(spec)) {
    entryObj.suspension.setWheeliePivotFromWheels(built.wheels);
  }
  entryObj.deformation = attachVehicleDeformation(entryObj, renderer.scene);
  attachStudioLights(entryObj);
  carEntries.push(entryObj);
});
applyBikeLightsState();
applyNightMode();

const lots = buildShowroomLayout(carEntries);
const lotPaint = new THREE.Group();
lotPaint.name = "ShowroomLots";
const badgeLayer = document.getElementById("lotBadges");
const lotBadges = [];
// Lot id focused by clicking a sidebar category, or null for the full lineup.
let focusedLotId = null;
const lotInk = new THREE.MeshBasicMaterial({ color: "#e5d6b3", toneMapped: false });
const lotSurface = new THREE.MeshBasicMaterial({ color: "#202532", transparent: true, opacity: 0.34, depthWrite: false });

function addLotPlane(group, material, minX, maxZ, depth, width, height) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), material);
  mesh.rotation.y = Math.PI / 2;
  mesh.position.set(minX + depth / 2, height, maxZ - width / 2);
  group.add(mesh);
  return mesh;
}

const labelProjection = new THREE.Matrix4(), labelCameraPose = new THREE.Matrix4();
let labelWidth = 0, labelHeight = 0;
const labelCenter = new THREE.Vector3(), labelEdge = new THREE.Vector3();
function updateLotBadges() {
  if(badgeLayer.hidden===lotPaint.visible)badgeLayer.hidden=!lotPaint.visible;
  if (!lotPaint.visible) return;
  const { camera } = renderer;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (width === labelWidth && height === labelHeight
    && labelProjection.equals(camera.projectionMatrix) && labelCameraPose.equals(camera.matrixWorldInverse)) return;
  labelWidth = width;
  labelHeight = height;
  labelProjection.copy(camera.projectionMatrix);
  labelCameraPose.copy(camera.matrixWorldInverse);
  for (const lot of lotBadges) {
    if (focusedLotId && lot.lotId !== focusedLotId) { lot.badge.hidden = true; continue; }
    labelCenter.copy(lot.anchor).project(camera);
    labelEdge.copy(lot.anchor);
    labelEdge.z += lot.width / 2;
    labelEdge.project(camera);
    const span = Math.abs(labelCenter.x - labelEdge.x) * width;
    lot.badge.hidden = span < 44;
    lot.badge.style.left = ((1 + labelCenter.x) * width / 2) + "px";
    lot.badge.style.top = ((1 - labelCenter.y) * height / 2) + "px";
    const minLabelWidth = width > 650 && span >= 105 ? 158 : 44;
    lot.badge.style.maxWidth = Math.max(minLabelWidth, span - 6) + "px";
  }
}

function paintLot(lot, index) {
  const { minX, maxZ, width, depth, label, group } = lot;
  const paint = new THREE.Group();
  paint.name = lot.id;
  const line = 0.34;
  addLotPlane(paint, lotSurface, minX, maxZ, depth, width, 0.004).renderOrder = 1;
  addLotPlane(paint, lotInk, minX, maxZ, line, width, 0.008);
  addLotPlane(paint, lotInk, minX + depth - line, maxZ, line, width, 0.008);
  addLotPlane(paint, lotInk, minX, maxZ, depth, line, 0.008);
  addLotPlane(paint, lotInk, minX, maxZ - width + line, depth, line, 0.008);

  // Keep typography outside the pixel pass so headings stay readable at overview zoom.
  const badge = document.createElement("span");
  badge.className = "lot-badge";
  const number = document.createElement("b");
  number.textContent = String(index + 1).padStart(2, "0");
  const title = document.createElement("span");
  title.textContent = label;
  const count = document.createElement("small");
  count.textContent = group.length;
  badge.append(number, title, count);
  badgeLayer.append(badge);
  lotBadges.push({ badge, lotId: lot.id, anchor: new THREE.Vector3(minX + 1.35, 0.01, maxZ - width / 2), width });
  lot.paint = paint;
  lotPaint.add(paint);
}

for (const [index, lot] of lots.entries()) {
  paintLot(lot, index);
  for (const { entry, x, z } of lot.placements) {
    // Detailed show cars park beside their low-poly in-game version.
    const pairOffset = entry.detailed ? (entry.meta.width + 0.55) / 2 : 0;
    entry.homeX = entry.xPos = entry.x = x;
    entry.homeZ = entry.zPos = entry.z = z + pairOffset;
    entry.group.position.set(x, 0, entry.homeZ);
    entry.group.rotation.y = entry.homeHeading;
    renderer.scene.add(entry.group);
    if (entry.detailed) {
      const clone = buildCar(entry.carId, { forwardAxis: "z" });
      clone.group.position.set(x, 0, z - pairOffset);
      clone.group.rotation.y = entry.homeHeading;
      entry.lowPolyClone = clone;
      renderer.scene.add(clone.group);
    }
  }
}
renderer.scene.add(lotPaint);

// Put swatches on the pavement in front of each showroom bay. All squares
// of one color share a draw call; the palette is the same as the map editor.
const zonePaint = new THREE.Group();
zonePaint.name = "VehicleSpawnDistricts";
const square = new THREE.PlaneGeometry(0.57, 0.57).rotateX(-Math.PI / 2);
const squarePose = new THREE.Matrix4();
const zoneMaterials = new Map(ZONE_TYPES.map(district => [district.id, new THREE.MeshBasicMaterial({
  color: district.color, toneMapped: false,
})]));
function squarePosition(entry, index) {
  return [
    entry.homeX + entry.meta.length * 0.5 + 0.48 + Math.floor(index / 3) * 0.71,
    0.014, entry.homeZ + (index % 3 - 1) * 0.71,
  ];
}
for (const [index, district] of ZONE_TYPES.entries()) {
  const bays = carEntries.filter(entry => vehicleDistricts(VEHICLE_SPECS[entry.carId]).includes(district));
  if (!bays.length) continue;
  const paint = new THREE.InstancedMesh(square, zoneMaterials.get(district.id), bays.length);
  paint.name = district.id;
  bays.forEach((entry, i) => {
    squarePose.makeTranslation(...squarePosition(entry, index));
    paint.setMatrixAt(i, squarePose);
  });
  paint.computeBoundingSphere();
  zonePaint.add(paint);
}
const focusPaint = new THREE.Group();
focusPaint.name = "SelectedVehicleDistricts";
renderer.scene.add(zonePaint, focusPaint);

function makeZoneSquare(district) {
  const square = document.createElement("span");
  square.className = "zone-square";
  square.dataset.zone = district.id;
  square.style.background = district.color;
  square.title = district.label;
  square.setAttribute("aria-hidden", "true");
  return square;
}
function makeZoneKey(district) {
  const label = document.createElement("span");
  label.className = "zone-key";
  label.append(makeZoneSquare(district), district.label);
  return label;
}

document.getElementById("zoneLegend").append(...ZONE_TYPES.map(makeZoneKey));
function updateFocusedDistricts(entry) {
  zonePaint.visible = !entry;
  lotPaint.visible = !entry;
  focusPaint.clear();
  const labels = document.getElementById("focusZones");
  labels.hidden = !entry;
  labels.replaceChildren();
  if (!entry) return;
  const districts = vehicleDistricts(VEHICLE_SPECS[entry.carId]);
  if (!districts.length) labels.textContent = "No ambient district spawns";
  else labels.append(...districts.map(makeZoneKey));
  for (const district of districts) {
    const mesh = new THREE.Mesh(square, zoneMaterials.get(district.id));
    mesh.position.set(...squarePosition(entry, ZONE_TYPES.indexOf(district)));
    focusPaint.add(mesh);
  }
}

// Expand shadow frustum to cover the full lineup
renderer.sunLight.shadow.camera.left = -42;
renderer.sunLight.shadow.camera.right = 42;
renderer.sunLight.shadow.camera.top = 42;
renderer.sunLight.shadow.camera.bottom = -42;
renderer.sunLight.shadow.camera.updateProjectionMatrix();

const allOpt = document.createElement("option");
allOpt.value = "all";
allOpt.textContent = `All ${CAR_ORDER.length} Vehicles (Lots)`;
els.focusSelect.appendChild(allOpt);

/**
 * Renders the authoritative catalog stats on each studio chip so it's obvious
 * at a glance which models are wired into gameplay (and which are missing).
 */
// Thresholds follow the catalog's actual rarityWeight distribution (quartiles):
// 3.8 / 2.5 / 1.5. Higher weight means the model spawns more often.
function rarityClass(weight) {
  if (weight >= 3.8) return "rar-high";
  if (weight >= 2.5) return "rar-mid";
  if (weight >= 1.5) return "rar-low";
  return "rar-min";
}

function catalogStatsHtml(item) {
  const spec = VEHICLE_SPECS[item.id];
  if (!spec || spec.id !== item.id) {
    return `<span class="car-chip-stats tier-missing">NOT IN VEHICLE CATALOG</span>`;
  }

  const pools = Array.isArray(spec.pools) && spec.pools.length ? spec.pools.join(" / ") : "none";
  // Palette dots: first dot is the builder default (null in the catalog),
  // the rest are spawn alt colors. Clicking a dot recolors the car.
  const palettes = spec.palettes?.length ? spec.palettes : [null];
  const dots = palettes.map((color, i) => {
    const hex = color || item.color;
    const label = color ? `Alt color ${hex}` : `Default color ${hex}`;
    return `<span class="palette-dot${i === 0 ? " active" : ""}" data-color="${color || ""}" title="${label} — click to preview" style="background:${hex}"></span>`;
  }).join("");
  const paletteRow = palettes.length > 1
    ? `<span class="palette-dots">${dots}<span class="palette-note">${palettes.length} colors</span></span>`
    : `<span class="palette-dots">${dots}<span class="palette-note">fixed color</span></span>`;
  return [
    `<span class="car-chip-stats">${isPremiumVehicle(item.id) ? "👑 PREMIUM ONLY" : formatVehiclePrice(spec.price)}</span>`,
    `<span class="car-chip-stats ${rarityClass(spec.rarityWeight)}">rarity ${spec.rarityWeight}</span>`,
    `<span class="car-chip-stats">${spec.category} &middot; HP ${spec.maxHp} &middot; ${spec.mass}t</span>`,
    paletteRow,
    `<span class="car-chip-pools">${pools}</span>`,
  ].join("");
}

/** Rebuild one roster car in a palette color (null = builder default). */
function recolorCar(idx,color){
  const entry=carEntries[idx];
  const paint=color||null;
  if(!entry||(entry.colorHex??null)===paint)return;
  const built=buildCar(entry.carId,{forwardAxis:"z",color:paint});
  const detailed=buildStockShowCar(entry.carId,{color:paint,lights:detailedLightsOn});
  let doors=built.doors;
  if(detailed){
    detailed.group.rotation.y=-Math.PI/2;
    built.group.children.forEach(child=>{child.visible=false;});
    built.group.add(detailed.group);
    doors=buildShowModelOpeningDoors(detailed.bodyGroup,entry.carId,paint);
  }
  built.group.position.copy(entry.group.position);
  built.group.rotation.copy(entry.group.rotation);
  built.group.visible=entry.group.visible;
  let lowPolyClone=null;
  if(entry.lowPolyClone){
    lowPolyClone=buildCar(entry.carId,{forwardAxis:"z",color:paint});
    lowPolyClone.group.position.copy(entry.lowPolyClone.group.position);
    lowPolyClone.group.rotation.copy(entry.lowPolyClone.group.rotation);
    lowPolyClone.group.visible=entry.lowPolyClone.group.visible;
  }
  releaseStudioCarModel(entry,renderer.scene,bikeLightRigs);
  Object.assign(entry,built,{doors,detailed,lowPolyClone});
  entry.colorHex=paint;
  if(canVehicleWheelie(entry.spec))entry.suspension.setWheeliePivotFromWheels(built.wheels);
  entry.deformation=attachVehicleDeformation(entry,renderer.scene);
  attachStudioLights(entry);
  renderer.scene.add(entry.group);
  if(lowPolyClone)renderer.scene.add(lowPolyClone.group);
}

for (const lot of lots) {
  const options = document.createElement("optgroup");
  options.label = lot.label;
  els.focusSelect.appendChild(options);
  const section = document.createElement("details");
  section.className = "car-category";
  section.dataset.lot = lot.id;
  const label = document.createElement("summary");
  label.title = "Focus this category in the lots view";
  // Clicking a category focuses its lot (see focusLotCategory) instead of
  // the native details toggle; clicking the focused category again returns
  // to the full lineup.
  label.addEventListener("click", (event) => {
    event.preventDefault();
    if (focusedLotId === lot.id) {
      focusTarget("all");
      section.open = false;
    } else {
      focusLotCategory(lot.id);
    }
  });
  label.textContent = lot.label;
  const count = document.createElement("span");
  count.textContent = lot.group.length;
  label.appendChild(count);
  const list = document.createElement("div");
  list.className = "car-category-list";
  section.append(label, list);
  els.carList.appendChild(section);
  for (const { index: idx } of lot.group) addCarControls(CAR_CATALOG[idx], idx, options, list);
}

els.carSearch.addEventListener("input", () => {
  const query = els.carSearch.value.trim().toLocaleLowerCase();
  for (const section of els.carList.querySelectorAll(".car-category")) {
    let matchingCars = 0;
    for (const car of section.querySelectorAll(".car-chip")) {
      const matches = car.querySelector(".car-chip-label").textContent.toLocaleLowerCase().includes(query);
      car.hidden = !matches;
      if (matches) matchingCars++;
    }
    section.hidden = matchingCars === 0;
    if (query && matchingCars) section.open = true;
  }
});

function addCarControls(item, idx, options, list) {
  const opt = document.createElement("option");
  opt.value = String(idx);
  opt.textContent = `${item.label} — ${isPremiumVehicle(item.id) ? "👑 Premium only" : formatVehiclePrice(VEHICLE_SPECS[item.id]?.price)}`;
  options.appendChild(opt);

  const btn = document.createElement("button");
  btn.className = "car-chip";
  btn.dataset.carIndex = String(idx);
  btn.dataset.model = item.id;
  btn.innerHTML = [
    `<span class="swatch" style="background:${item.color}"></span>`,
    `<span class="car-chip-body">`,
    `<span class="car-chip-label">${item.label}</span>`,
    catalogStatsHtml(item),
    `</span>`,
  ].join("");
  const districts = vehicleDistricts(VEHICLE_SPECS[item.id]);
  if (districts.length) {
    const swatches = document.createElement("span");
    swatches.className = "car-chip-zones";
    swatches.setAttribute("role", "img");
    swatches.setAttribute("aria-label", "Spawns in: " + districts.map(zone => zone.label).join(", "));
    swatches.append(...districts.map(makeZoneSquare));
    btn.querySelector(".car-chip-label").after(swatches);
  }
  btn.addEventListener("click", (event) => {
    const dot = event.target.closest(".palette-dot");
    if (dot) {
      btn.querySelectorAll(".palette-dot").forEach(d => d.classList.toggle("active", d === dot));
      recolorCar(idx, dot.dataset.color || null);
    }
    btn.blur();
    focusTarget(String(idx));
  });
  list.appendChild(btn);
}

const studioEngine = createVehicleAudio();
const driveKeys = {
  up: false,
  down: false,
  left: false,
  right: false,
  brake: false,
  sprint: false,
};

let activeEntry = null;
let riderNpc = null;
let riderAnimPhase = 0;

function clearRider() {
  if (!riderNpc) return;
  renderer.scene.remove(riderNpc.group);
  riderNpc.dispose();
  riderNpc = null;
}

var studioRenderGate;
function resetEntryPose(entry, at = null) {
  if (!entry) return;
  studioRenderGate?.invalidate();
  entry.polyRevision=(entry.polyRevision??0)+1;
  entry.x = at ? at.x : entry.homeX;
  entry.z = at ? at.z : entry.homeZ;
  entry.heading = at ? at.heading : entry.homeHeading;
  entry.onTrack = Boolean(at?.onTrack);
  entry.speed = 0;
  entry.prevSpeed = 0;
  resetHandbrakeDrift(entry);
  entry.altitude = 0;
  entry.velX = 0;
  entry.velZ = 0;
  entry.rotorSpool = 0;
  entry.flightPhase = "grounded";
  entry._heliPitch = 0;
  entry._heliRoll = 0;
  entry.suspension.pitch = 0;
  entry.suspension.pitchVel = 0;
  entry.suspension.roll = 0;
  entry.suspension.rollVel = 0;
  entry.suspension.bounceY = 0;
  entry.suspension.bounceVel = 0;
  entry.suspension.steerVisual = 0;
  entry.suspension.kickstandT = 0;
  entry.suspension.wheelie = 0;
  entry.suspension.wheelieVel = 0;
  entry.suspension.stoppie = 0;
  entry.suspension.stoppieVel = 0;
  entry.suspension.stoppieHoldTimer = 0;
  entry.suspension._stoppiePeak = 0;
  entry.suspension._stoppieArmed = false;
  entry.suspension.launchWheelieTimer = 0;
  entry.suspension._launchWheelieArmed = true;
  entry._exhaustLaunchArmed = true;
  entry._exhaustTrailTimer = 0;
  entry._exhaustTrailTick = 0;
  entry.suspension.applyToMesh(entry.bodyGroup, "x");
  for (const door of entry.doors || []) {
    door.open = door.target = 0;
    door.group.rotation.y = 0;
    door.group.visible = false;
    if (door.doorway) door.doorway.visible = false;
  }
  if (entry.detailed) {
    for(const child of entry.group.children)child.visible=child===entry.detailed.group||
      child===entry.nightLights&&nightMode||child===entry.mountedLights?.rig&&nightMode||
      child===bikeLightRigs.get(entry.carId)?.rig&&bikeLightsOn;
    entry.detailed.bodyGroup.position.y = entry.bodyGroup.position.y;
    entry.detailed.bodyGroup.rotation.copy(entry.bodyGroup.rotation);
    for (const wheel of entry.detailed.wheels) wheel.rotation.set(0, 0, 0);
  }
  entry.suspension.animateKickstand(entry.kickstand, 0, 1);
  entry.deformation?.reset();
  entry.group.position.set(entry.x, entry.groundY, entry.z);
  entry.group.rotation.y = entry.heading;
  updateCrashStatus(entry);
}

function updateCrashStatus(entry) {
  if (!els.crashStatus) return;
  if (!entry) {
    els.crashStatus.textContent = "Select a car to place on the test track";
    return;
  }
  if (!entry.deformation) {
    els.crashStatus.textContent = `${entry.meta.name} — rigid hull (no front hood)`;
    return;
  }
  const st = entry.deformation.getState();
  const parts = [];
  if (st.hoodStatus === "detached") parts.push("HOOD DETACHED");
  else if (st.hoodStatus === "buckled") parts.push("Hood Buckled (Stage 3)");
  else if (st.hoodStatus === "ajar") parts.push("Hood Ajar (Stage 2)");
  else if (st.hoodStatus === "dented") parts.push("Hood Dented (Stage 1)");
  if (st.detachedDoors > 0) parts.push(`${st.detachedDoors} Door${st.detachedDoors > 1 ? "s" : ""} Detached`);
  if (st.looseDoors > 0) parts.push(`${st.looseDoors} Door${st.looseDoors > 1 ? "s" : ""} Loose`);
  const label = parts.length ? parts.join(" • ") : "Intact — crash front or side into wall";
  const spd = st.lastImpactSpeed > 0 ? ` (${st.lastImpactSpeed.toFixed(1)} m/s)` : "";
  els.crashStatus.textContent = label + spd;
}

function mountRandomNpc(entry) {
  clearRider();
  if (!entry || !isSeatedOpenVehicle(entry)) return;
  const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  const cfg = generateRandomNpcConfig(seed);
  riderNpc = buildNpc(cfg);
  riderAnimPhase = 0;
  const pose = getSeatedRiderPose(entry, entry.speed, 0);
  if (pose) {
    riderNpc.setPose(pose.state, 0, pose);
  }
  renderer.scene.add(riderNpc.group);
  applySeatedRiderTransform(riderNpc.group, entry);
}

function stepStudioHelicopter(entry, dt) {
  entry.prevSpeed = entry.speed;
  const res = stepHelicopter(entry, driveKeys, dt, [], entry.spec, null);
  if (res.crashed) {
    // Test page: a crash just resets the heli where it went down.
    resetEntryPose(entry, {
      x: entry.x, z: entry.z, heading: entry.heading, onTrack: entry.onTrack,
    });
    return;
  }
  // Stay over the 680x640 lot like the cars.
  entry.x = Math.max(-315, Math.min(353, entry.x));
  entry.z = Math.max(-314, Math.min(314, entry.z));

  const throttle = (driveKeys.up ? 1 : 0) - (driveKeys.down ? 1 : 0);
  const steer = (driveKeys.left ? 1 : 0) - (driveKeys.right ? 1 : 0);
  entry.suspension.update(dt, {
    speed: entry.speed, prevSpeed: entry.prevSpeed, steer, throttle,
    brake: driveKeys.brake,
  });
  entry.suspension.applyToMesh(entry.bodyGroup, "x");
  // Nose drops under pitch input / forward speed, body banks into yaw.
  const airborne = entry.altitude > 0.05;
  const speedNorm = Math.min(1, Math.abs(entry.speed) / Math.max(1, entry.spec.maxSpeed));
  const targetPitch = airborne ? -(throttle * 0.16 + Math.sign(entry.speed) * speedNorm * 0.13) : 0;
  const targetRoll = airborne ? -steer * (0.1 + speedNorm * 0.16) : 0;
  const blend = Math.min(1, dt * 5);
  entry._heliPitch += (targetPitch - entry._heliPitch) * blend;
  entry._heliRoll += (targetRoll - entry._heliRoll) * blend;
  if (entry.bodyGroup) {
    entry.bodyGroup.rotation.z = entry._heliPitch;
    entry.bodyGroup.rotation.x = entry._heliRoll;
  }
  for (const r of entry.rotors || []) {
    r.group.rotation[r.axis] += (r.speed || 20) * Math.max(entry.rotorSpool, airborne ? 1 : 0) * dt;
  }
  entry.group.position.set(entry.x, entry.groundY + entry.altitude, entry.z);
  entry.group.rotation.y = entry.heading;
}

function stepStudioDrive(entry, dt) {
  if (entry.carId === "helicopter") {
    stepStudioHelicopter(entry, dt);
    return;
  }
  const spec = entry.spec || {};
  const maxSpeed = spec.maxSpeed ?? 22;
  const reverseMax = spec.reverseMax ?? -8;
  const accel = (spec.accel ?? 18) * VEHICLE_ACCEL_SCALE;
  const brakeDecel = spec.brakeDecel ?? 30;
  const drag = spec.drag ?? 6.5;
  const turnRate = spec.turnRate ?? 2.4;

  const throttle = (driveKeys.up ? 1 : 0) - (driveKeys.down ? 1 : 0);
  const steer = (driveKeys.left ? 1 : 0) - (driveKeys.right ? 1 : 0);

  entry.prevSpeed = entry.speed;

  // Handbrake = rear-axle drift, not a dead stop (cars only; bikes keep
  // the strong brake/stoppie, tank/water/aircraft excluded).
  const drift = stepHandbrakeDrift(entry, {
    brake: driveKeys.brake,
    steer,
    dt,
    baseTurnRate: turnRate * Math.min(1, 0.35 + Math.abs(entry.speed) / 8),
    eligible: !isMotorbike(entry) && entry.carId !== "tank"
      && spec.category !== "watercraft" && spec.category !== "aircraft",
  });

  if (driveKeys.brake) {
    const decel = (brakeDecel * drift.decelScale + drift.scrubDecel) * dt;
    if (Math.abs(entry.speed) <= decel) {
      entry.speed = 0;
    } else {
      entry.speed -= Math.sign(entry.speed) * decel;
    }
  } else if (throttle > 0) {
    if (entry.speed < 0) {
      entry.speed += brakeDecel * dt;
    } else {
      entry.speed = Math.min(maxSpeed, entry.speed + accel * dt);
    }
  } else if (throttle < 0) {
    if (entry.speed > 0) {
      entry.speed -= brakeDecel * dt;
    } else {
      entry.speed = Math.max(reverseMax, entry.speed - accel * 0.7 * dt);
    }
  } else if (Math.abs(entry.speed) > 0.01) {
    const loss = drag * dt;
    if (Math.abs(entry.speed) <= loss) {
      entry.speed = 0;
    } else {
      entry.speed -= Math.sign(entry.speed) * loss;
    }
  } else {
    entry.speed = 0;
  }

  const absSpeed = Math.abs(entry.speed);
  const wheelie = driveKeys.sprint && canVehicleWheelie(entry);
  if (steer !== 0 && absSpeed > 0.08) {
    const dir = entry.speed >= 0 ? 1 : -1;
    const speedFactor = Math.min(1, 0.35 + absSpeed / 8);
    const wheelieTurnScale = entry.suspension.wheelie > 0.15 ? 0.72 : 1;
    entry.heading += steer * turnRate * speedFactor * drift.turnBoost * wheelieTurnScale * dir * dt;
  }

  // Stay on the 680x640 lot (centred at x=19, z=0), with a small margin.
  entry.x = Math.max(-315, Math.min(353, entry.x + Math.sin(drift.velHeading) * entry.speed * dt));
  entry.z = Math.max(-314, Math.min(314, entry.z + Math.cos(drift.velHeading) * entry.speed * dt));

  let wallHit = resolveWallCollision(entry, crashWall.collider);
  const edgeHit = resolveTrackEdgeCollision(entry);
  if (edgeHit.collided && (!wallHit.collided || edgeHit.impactSpeed > wallHit.impactSpeed)) {
    wallHit = edgeHit;
  }
  if (wallHit.collided) {
    studioEngine.impact(wallHit.impactSpeed);
    entry.suspension.triggerImpact(Math.min(2.4, wallHit.impactSpeed / 9), steer * 0.45);
    entry.deformation?.onImpact(wallHit.impactSpeed, wallHit);
    updateCrashStatus(entry);
  }

  entry.suspension.update(dt, {
    speed: entry.speed,
    prevSpeed: entry.prevSpeed,
    steer,
    throttle,
    brake: driveKeys.brake,
    wheelie,
    launchWheelie: hasLaunchWheelie(entry),
    stoppie: canVehicleWheelie(entry),
  });
  if (isMotorbike(entry)) {
    const launchFx = detectMotorbikeLaunch(entry, {
      speed: entry.speed,
      prevSpeed: entry.prevSpeed,
      throttle,
      brake: driveKeys.brake,
      dt,
    });
    if (launchFx === "burst") {
      studioVfx.triggerExhaustLaunch(entry, 6);
    } else if (launchFx === "trail") {
      studioVfx.triggerExhaustLaunch(entry, 2);
    }
  }
  entry.suspension.applyToMesh(entry.bodyGroup, "x");
  entry.suspension.animateWheels(entry.wheels, entry.speed, dt);
  entry.suspension.animateKickstand(entry.kickstand, entry.speed, dt);

  entry.group.position.set(entry.x, entry.groundY, entry.z);
  entry.group.rotation.y = entry.heading;

  if (riderNpc) {
    const pose = getSeatedRiderPose(entry, entry.speed, steer);
    if (pose) {
      const rate = pose.isIdle ? 1.8 : 3.2 + Math.min(4.0, pose.speed * 0.14);
      riderAnimPhase = (riderAnimPhase + dt * rate) % (Math.PI * 2);
      riderNpc.setPose(pose.state, riderAnimPhase, pose);
    }
    applySeatedRiderTransform(riderNpc.group, entry);
  }
}

function setDriveKey(code, key, pressed) {
  const k = key.toLowerCase();
  if (k === "w" || code === "ArrowUp") {
    driveKeys.up = pressed;
    return true;
  }
  if (k === "s" || code === "ArrowDown") {
    driveKeys.down = pressed;
    return true;
  }
  if (k === "a" || code === "ArrowLeft") {
    driveKeys.left = pressed;
    return true;
  }
  if (k === "d" || code === "ArrowRight") {
    driveKeys.right = pressed;
    return true;
  }
  if (code === "Space") {
    driveKeys.brake = pressed;
    return true;
  }
  if (k === "shift" || code === "ShiftLeft" || code === "ShiftRight") {
    driveKeys.sprint = pressed;
    return true;
  }
  return false;
}

const performanceModal = installPerformanceModal({
  tuning: performanceTuning,
  onOpen: clearDriveKeys,
  getSelectedCarId: () => activeEntry?.carId,
  onTune(id) {
    const entry = carEntries.find(({ carId }) => carId === id);
    if (entry) entry.spec = performanceTuning.spec(id, getVehicleSpec(id));
  },
});
const trafficPopulationModal = installTrafficPopulationModal({
  getSelectedCarId: () => activeEntry?.carId,
  onPick: (carId) => {
    const idx = carEntries.findIndex((entry) => entry.carId === carId);
    if (idx >= 0) focusTarget(String(idx));
  },
});
document.getElementById("btnTrafficPopulation")
  .addEventListener("click", () => trafficPopulationModal.open());
document.getElementById("btnBackToLots")
  .addEventListener("click", () => focusTarget("all"));

window.addEventListener("keydown", (e) => {
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
  const key = e.key.toLowerCase();
  // Modal toggles work whether the modal is open or closed (Esc and
  // click-outside also close both modals).
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && key === "p") {
    e.preventDefault();
    if (performanceModal.dialog.open) performanceModal.dialog.close();
    else performanceModal.open(activeEntry?.carId);
    return;
  }
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && key === "m") {
    e.preventDefault();
    if (trafficPopulationModal.dialog.open) trafficPopulationModal.dialog.close();
    else trafficPopulationModal.open();
    return;
  }
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && key === "g") {
    togglePolyBadges();
    return;
  }
  if (performanceModal.dialog.open || trafficPopulationModal.dialog.open) return;
  if (key === "escape" && (activeEntry || focusedLotId)) {
    focusTarget("all");
    return;
  }
  if (e.key.toLowerCase() === "t" && !e.repeat) {
    spawnOnTestTrack();
    return;
  }
  if (e.key.toLowerCase() === "l" && !e.repeat) {
    nightMode = !nightMode;
    applyNightMode();
    renderer.render();
    return;
  }
  if (!activeEntry) return;
  if (e.key.toLowerCase() === "f" && !e.repeat && activeEntry.doors?.length) {
    const target = activeEntry.doors[0].target > 0.5 ? 0 : 1;
    for (const door of activeEntry.doors) door.target = target;
    return;
  }
  if (e.key.toLowerCase() === "r" && !e.repeat) {
    resetEntryPose(activeEntry, activeEntry.onTrack ? trackSpawn : null);
    if (riderNpc) {
      applySeatedRiderTransform(riderNpc.group, activeEntry);
    }
    return;
  }
  if (setDriveKey(e.code, e.key, true)) {
    if (driveKeys.up || driveKeys.down) studioEngine.drive(activeEntry);
    e.preventDefault();
  }
});

window.addEventListener("keyup", (e) => {
  setDriveKey(e.code, e.key, false);
});

function clearDriveKeys() {
  studioEngine.stop();
  for (const key of Object.keys(driveKeys)) driveKeys[key] = false;
}

window.addEventListener("blur", clearDriveKeys);
window.addEventListener("pagehide", clearDriveKeys);

function frameLineupOverview() {
  // Frame the paint and labels as well as the vehicles. With a category
  // focused, frame only that lot; otherwise frame the whole lineup.
  const focusedLot = focusedLotId ? lots.find(lot => lot.id === focusedLotId) : null;
  const minX = focusedLot ? focusedLot.minX : Math.min(...lots.map(lot => lot.minX));
  const maxX = focusedLot ? focusedLot.minX + focusedLot.depth : Math.max(...lots.map(lot => lot.minX + lot.depth));
  const minZ = focusedLot ? focusedLot.maxZ - focusedLot.width : Math.min(...lots.map(lot => lot.maxZ - lot.width));
  const maxZ = focusedLot ? focusedLot.maxZ : Math.max(...lots.map(lot => lot.maxZ));
  const maxH = Math.max(...(focusedLot ? focusedLot.group : carEntries).map(e => e.meta.height));
  const center = new THREE.Vector3((minX + maxX) * 0.5, 0.5, (minZ + maxZ) * 0.5);
  const halfDx = (maxX - minX) * 0.5 + 1.2;
  const halfDz = (maxZ - minZ) * 0.5 + 1.2;
  const sinA = Math.sin(renderer.azimuth), cosA = Math.cos(renderer.azimuth);
  const sinE = Math.sin(renderer.elevation), cosE = Math.cos(renderer.elevation);
  const halfRight = Math.abs(cosA) * halfDx + Math.abs(sinA) * halfDz;
  const halfUp = sinE * (Math.abs(sinA) * halfDx + Math.abs(cosA) * halfDz) + cosE * maxH;
  const aspect = Math.max(0.5, canvas.clientWidth / Math.max(1, canvas.clientHeight));
  const panel = document.querySelector(".panel").getBoundingClientRect();
  const mobile = window.matchMedia("(max-width: 650px)").matches;
  const top = Math.min(65, canvas.clientHeight * 0.1);
  const bottom = mobile ? panel.top - 8 : canvas.clientHeight - 12;
  const left = 10;
  const rightEdge = mobile ? canvas.clientWidth - 10 : panel.left - 12;
  const halfH = Math.max(
    halfUp * canvas.clientHeight / Math.max(1, bottom - top),
    halfRight / (aspect * Math.max(1, rightEdge - left) / canvas.clientWidth),
  );
  const right = new THREE.Vector3(cosA, 0, -sinA);
  const up = new THREE.Vector3(-sinE * sinA, cosE, -sinE * cosA);
  const offsetX = (canvas.clientWidth - left - rightEdge) / canvas.clientWidth * aspect * halfH;
  const offsetY = (top + bottom - canvas.clientHeight) / canvas.clientHeight * halfH;
  const target = center.addScaledVector(right, offsetX).addScaledVector(up, offsetY);
  renderer.setFocus(target, renderer.baseFrustumHalfH / halfH);
}

function carFocusZoom(entry) {
  // Big specials (helicopter rotor, seaplane wingspan) need a wider frame
  const size = Math.max(entry.meta.length, entry.meta.width, entry.meta.height * 1.15);
  return size > 3.5 ? 1.8 : size > 2.4 ? 2.6 : 3.3;
}

const LAST_CAR_KEY = "cars3d.lastCar";
// Last focused category (lot id), restored on load when present.
const LAST_LOT_KEY = "cars3d.lastLot";
function persistLastLot(lotId) {
  try {
    if (lotId) window.localStorage.setItem(LAST_LOT_KEY, lotId);
    else window.localStorage.removeItem(LAST_LOT_KEY);
  } catch { /* private mode */ }
}

// Show only the focused lot's outline and badge (all lots when unfocused).
function applyFocusedLotVisibility() {
  for (const lot of lots) {
    if (lot.paint) lot.paint.visible = !focusedLotId || lot.id === focusedLotId;
  }
  // District swatches are instanced across every bay, so they cannot be
  // filtered per lot; hide them while a single lot is focused.
  zonePaint.visible = !focusedLotId;
  for (const entry of lotBadges) {
    if (focusedLotId && entry.lotId !== focusedLotId) entry.badge.hidden = true;
  }
  labelWidth = -1; // force badge positions/visibility to refresh next frame
}

// Focus one sidebar category: pan the lots-view camera onto its lot, show
// only that lot's vehicles, and collapse every other sidebar category.
function focusLotCategory(lotId) {
  const lot = lots.find(candidate => candidate.id === lotId);
  if (!lot) return;
  polyOverviewEpoch=-1;
  studioRenderGate?.invalidate();
  focusedLotId = lotId;
  persistLastLot(lotId);
  els.focusSelect.value = "all";
  try {
    window.localStorage.setItem(LAST_CAR_KEY, "all");
  } catch { /* private mode */ }
  els.carSearch.value = "";
  for (const section of els.carList.querySelectorAll(".car-category")) {
    section.hidden = false;
    section.open = section.dataset.lot === lotId;
    section.querySelectorAll(".car-chip").forEach((chip) => {
      chip.hidden = false;
      chip.classList.remove("active");
    });
  }
  if (activeEntry) {
    clearDriveKeys();
    resetEntryPose(activeEntry);
  }
  activeEntry = null;
  document.getElementById("btnBackToLots").hidden = false;
  trackGroup.visible = trackSceneryGroup.visible = crashWall.group.visible = false;
  updateFocusedDistricts(null);
  updateCrashStatus(null);
  clearRider();
  const lotIndexes = new Set(lot.group.map(entry => entry.index));
  for (const entry of carEntries) {
    const inLot = lotIndexes.has(entry.index);
    entry.group.visible = inLot;
    if (entry.lowPolyClone) entry.lowPolyClone.group.visible = inLot;
  }
  applyFocusedLotVisibility();
  els.carTitle.textContent = `${lot.label} (${lot.group.length} Vehicles)`;
  if (els.hudHint) els.hudHint.textContent = "Click a car to select • Left-drag orbit • Right/Middle/Shift-drag pan • Wheel or pinch zoom • T test track • G polygon counts";
  renderer.clearChaseCamera();
  renderer.azimuth = Math.PI / 2;
  renderer.elevation = 1.28;
  frameLineupOverview();
}

function focusTarget(val) {
  polyOverviewEpoch=-1;
  studioRenderGate?.invalidate();
  focusedLotId = null;
  if (val === "all") persistLastLot(null);
  els.focusSelect.value = val;
  try {
    window.localStorage.setItem(LAST_CAR_KEY,
      val === "all" ? "all" : carEntries[Number(val)]?.carId ?? "all");
  } catch { /* private mode */ }
  document.querySelectorAll(".car-chip").forEach((chip) => {
    const selected = chip.dataset.carIndex === val;
    chip.classList.toggle("active", selected);
    if (selected) chip.closest("details").open = true;
  });

  if (activeEntry && String(activeEntry.index) !== val) {
    clearDriveKeys();
    resetEntryPose(activeEntry);
  }

  document.getElementById("btnBackToLots").hidden = val === "all";
  trackGroup.visible = trackSceneryGroup.visible = crashWall.group.visible = val !== "all";
  for (const entry of carEntries) {
    if (entry.lowPolyClone) entry.lowPolyClone.group.visible = val === "all";
  }
  if (val === "all") {
    activeEntry = null;
    updateFocusedDistricts(null);
    applyFocusedLotVisibility();
    updateCrashStatus(null);
    clearRider();
    carEntries.forEach((e) => {
      e.group.visible = true;
    });
    els.carTitle.textContent = "Vehicle Lots (" + CAR_ORDER.length + " Vehicles)";
    if (els.hudHint) els.hudHint.textContent = "Click a car to select • Left-drag orbit • Right/Middle/Shift-drag pan • Wheel or pinch zoom • T test track • G polygon counts";
    renderer.clearChaseCamera();
    renderer.azimuth = Math.PI / 2;
    renderer.elevation = 1.28;
    frameLineupOverview();
  } else {
    const idx = Number(val);
    const entry = carEntries[idx];
    if (!entry) return;
    // Keep the saved group pointed at this car's lot, so the next load
    // restores the group the user was last browsing.
    const entryLot = lots.find(lot => lot.group.some(e => e.index === entry.index));
    if (entryLot) persistLastLot(entryLot.id);
    if (!activeEntry) renderer.snapIso(0);
    activeEntry = entry;
    updateFocusedDistricts(entry);
    carEntries.forEach((e) => {
      e.group.visible = e.index === idx;
    });
    // Place selected car on the test track facing the crash-test brick wall
    resetEntryPose(entry, trackSpawn);
    mountRandomNpc(entry);
    els.carTitle.textContent = entry.meta.label;
    if (els.hudHint) {
      els.hudHint.textContent = entry.carId === "helicopter"
        ? "Shift ascend • Space descend/land • W/S pitch • A/D yaw • R reset • P performance • T test track • Drag orbit • Right-drag pan • Wheel zoom"
        : "WASD / Arrows drive into brick wall • Space handbrake drift" +
          (canVehicleWheelie(entry) ? " • Shift wheelie" : "") +
          " • R reset • P performance" +
          (entry.doors?.length ? " • F doors" : "") +
          " • Drag orbit • Right-drag pan • Wheel zoom";
    }
    renderer.setFocus(new THREE.Vector3(entry.x, Math.max(0.65, entry.meta.height * 0.45), entry.z), carFocusZoom(entry));
  }
}

// Left-click (press + release without dragging) in the viewport selects the
// car under the cursor — identical to clicking its card in the sidebar.
// A drag beyond the threshold is an orbit, not a click, so orbiting never
// accidentally switches the focused vehicle.
const CLICK_DRAG_THRESHOLD_PX = 6;
const carRaycaster = new THREE.Raycaster();
const carPointerNDC = new THREE.Vector2();
let clickDownPos = null;

function pickCarEntryAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  carPointerNDC.set(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  renderer.camera.updateMatrixWorld();
  carRaycaster.setFromCamera(carPointerNDC, renderer.camera);

  const visibleEntries = carEntries.filter((entry) => entry.group.visible);
  if (!visibleEntries.length) return null;

  const hits = carRaycaster.intersectObjects(
    visibleEntries.flatMap((entry) => entry.lowPolyClone?.group.visible
      ? [entry.group, entry.lowPolyClone.group] : [entry.group]),
    true
  );
  if (!hits.length) return null;

  const byGroup = new Map(visibleEntries.flatMap((entry) => entry.lowPolyClone
    ? [[entry.group, entry], [entry.lowPolyClone.group, entry]]
    : [[entry.group, entry]]));
  let node = hits[0].object;
  while (node) {
    const entry = byGroup.get(node);
    if (entry) return entry;
    node = node.parent;
  }
  return null;
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return; // LMB only — middle-drag pan / right-click untouched
  clickDownPos = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener("pointerup", (e) => {
  if (e.button !== 0 || !clickDownPos) return;
  const dx = e.clientX - clickDownPos.x;
  const dy = e.clientY - clickDownPos.y;
  clickDownPos = null;
  if (Math.hypot(dx, dy) > CLICK_DRAG_THRESHOLD_PX) return; // it was an orbit drag
  const entry = pickCarEntryAt(e.clientX, e.clientY);
  if (entry) focusTarget(String(entry.index));
});

canvas.addEventListener("pointercancel", () => {
  clickDownPos = null;
});

function spawnOnTestTrack() {
  if (!activeEntry) focusTarget("0"); // default to the first car
  const entry = activeEntry;
  if (!entry) return;
  resetEntryPose(entry, trackSpawn);
  if (riderNpc) {
    applySeatedRiderTransform(riderNpc.group, entry);
  }
  renderer.setFocus(
    new THREE.Vector3(entry.x, Math.max(0.65, entry.meta.height * 0.45), entry.z),
    carFocusZoom(entry)
  );
}

function viewTestTrack() {
  trackGroup.visible = trackSceneryGroup.visible = crashWall.group.visible = true;
  lotPaint.visible = false;
  // Frame the whole track, shifted left on screen so the east curve isn't
  // hidden behind the sidebar panel.
  const right = new THREE.Vector3(Math.cos(renderer.azimuth), 0, -Math.sin(renderer.azimuth));
  const target = TRACK_CENTER.clone().addScaledVector(right, 20);
  target.y = 0.5;
  // Fit the whole loop: Akina's 155-unit span frames at 0.10, wider tracks
  // zoom out in proportion so no corner hides under the HUD/panel.
  const xs = currentTrack.points.map(([x]) => x);
  const zs = currentTrack.points.map(([, z]) => z);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  renderer.setFocus(target, Math.min(0.10, 15.5 / span));
}

els.btnTrackSpawn?.addEventListener("click", (e) => {
  e.currentTarget.blur();
  spawnOnTestTrack();
});

els.btnTrackView?.addEventListener("click", (e) => {
  e.currentTarget.blur();
  viewTestTrack();
});

function syncTrackUi() {
  if (els.trackSelect) els.trackSelect.value = currentTrack.id;
  if (els.trackBlurb) {
    els.trackBlurb.textContent =
      `${currentTrack.blurb} (${Math.round(trackCurve.getLength())} long, road ${currentTrack.width} wide)`;
  }
}
function setTrack(id) {
  const track = TRACKS.find((t) => t.id === id);
  if (!track || track === currentTrack) { syncTrackUi(); return; }
  applyTrack(track);
  renderer.scene.remove(trackGroup);
  trackGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  renderer.scene.remove(trackSceneryGroup); // shared scenery materials: just drop it
  trackGroup = buildTestTrack();
  trackSceneryGroup = buildTrackScenery();
  renderer.scene.add(trackGroup, trackSceneryGroup);
  placeCrashWall();
  try { window.localStorage.setItem(TRACK_STORAGE_KEY, track.id); } catch {}
  syncTrackUi();
  if (activeEntry?.onTrack) {
    resetEntryPose(activeEntry, trackSpawn);
    if (riderNpc) applySeatedRiderTransform(riderNpc.group, activeEntry);
  }
  if (els.crashStatus) els.crashStatus.textContent = `${track.name}: ${track.blurb}`;
  viewTestTrack();
}
if (els.trackSelect) {
  for (const track of TRACKS) {
    const option = document.createElement("option");
    option.value = track.id;
    option.textContent = track.name;
    els.trackSelect.append(option);
  }
  els.trackSelect.addEventListener("change", () => {
    setTrack(els.trackSelect.value);
    els.trackSelect.blur();
  });
}
syncTrackUi();

els.btnCrashCorrala?.addEventListener("click", (e) => {
  e.currentTarget.blur();
  const idx = carEntries.findIndex((entry) => entry.carId === DEFORMATION_PROTOTYPE_CAR_ID);
  if (idx >= 0) focusTarget(String(idx));
});

els.btnCrashReset?.addEventListener("click", (e) => {
  e.currentTarget.blur();
  if (!activeEntry) return;
  resetEntryPose(activeEntry, activeEntry.onTrack ? trackSpawn : null);
  if (riderNpc) applySeatedRiderTransform(riderNpc.group, activeEntry);
});

document.getElementById("btnVehicleLots").addEventListener("click", () => focusTarget("all"));

els.focusSelect.addEventListener("change", () => {
  focusTarget(els.focusSelect.value);
  els.focusSelect.blur();
});

els.rngPixel.addEventListener("input", () => {
  const v = Number(els.rngPixel.value);
  els.valPixel.textContent = v + "px";
  renderer.setPixelScale(v);
});

els.rngOutline.addEventListener("input", () => {
  const v = Number(els.rngOutline.value);
  els.valOutline.textContent = v;
  renderer.setOutlineStrength(v / 100);
});

els.rngSun.addEventListener("input", () => {
  const v = Number(els.rngSun.value);
  els.valSun.textContent = v;
  renderer.setSunAngle(v);
});

// Driving camera settings (persisted). Legacy defaults upgrade automatically
// to calmer framing; custom slider choices are preserved.
const cameraSettings = loadCameraSettings();
const saveCameraSettings = () =>
  window.localStorage.setItem(CAMERA_SETTINGS_KEY, JSON.stringify(cameraSettings));
const camEls = {
  btn: document.getElementById("btnCamFollow"),
  distance: document.getElementById("rngCamDistance"),
  tilt: document.getElementById("rngCamTilt"),
  speed: document.getElementById("rngCamSpeed"),
  lead: document.getElementById("rngCamLead"),
  fov: document.getElementById("rngCamFov"),
  valDistance: document.getElementById("valCamDistance"),
  valTilt: document.getElementById("valCamTilt"),
  valSpeed: document.getElementById("valCamSpeed"),
  valLead: document.getElementById("valCamLead"),
  valFov: document.getElementById("valCamFov"),
};
function applyCameraSettings() {
  camEls.btn.textContent = `Follow Cam: ${cameraSettings.follow ? "ON" : "OFF"}`;
  camEls.distance.value = cameraSettings.distance;
  camEls.tilt.value = cameraSettings.tilt;
  camEls.speed.value = cameraSettings.speed;
  camEls.lead.value = cameraSettings.lead;
  camEls.fov.value = cameraSettings.fov;
  camEls.valDistance.textContent = cameraSettings.distance;
  camEls.valTilt.textContent = cameraSettings.tilt;
  camEls.valSpeed.textContent = cameraSettings.speed;
  camEls.valLead.textContent = cameraSettings.lead;
  camEls.valFov.textContent = cameraSettings.fov;
  renderer.render();
}
camEls.btn.addEventListener("click", () => {
  cameraSettings.follow = !cameraSettings.follow;
  saveCameraSettings(); applyCameraSettings();
});
for (const key of ["distance", "tilt", "speed", "lead", "fov"]) {
  camEls[key].addEventListener("input", () => {
    cameraSettings[key] = Number(camEls[key].value);
    saveCameraSettings(); applyCameraSettings();
  });
}
applyCameraSettings();

document.querySelectorAll("[data-iso]").forEach((btn) => {
  btn.addEventListener("click", () => {
    renderer.snapIso(Number(btn.dataset.iso));
    if (!activeEntry && lotPaint.visible) frameLineupOverview();
  });
});

window.addEventListener("resize", () => {
  renderer.resize();
  if (!activeEntry && lotPaint.visible) frameLineupOverview();
  else renderer.render();
});

{
  let lastLot = null, lastCar = null;
  try {
    lastLot = window.localStorage.getItem(LAST_LOT_KEY);
    lastCar = window.localStorage.getItem(LAST_CAR_KEY);
  } catch { /* private mode */ }
  if (lastLot && lots.some(lot => lot.id === lastLot)) {
    focusLotCategory(lastLot);
    document.querySelector(`.car-category[data-lot="${lastLot}"]`)?.scrollIntoView({ block: "nearest" });
  } else {
    const lastIdx = lastCar && lastCar !== "all"
      ? carEntries.findIndex((e) => e.carId === lastCar) : -1;
    focusTarget(lastIdx >= 0 ? String(lastIdx) : "all");
  }
}
renderer.render();

// Polygon-count overlay (G): triangle count floating over each visible car,
// including the low-poly clones beside detailed show cars.
const polyLayer = document.getElementById("polyBadges");
let polyBadgesOn = false;
const polyBadgeEls = new Map();
function polyBadgeFor(key,group,stamp){
  let badge=polyBadgeEls.get(key);
  if(!badge){
    badge=document.createElement("span");
    badge.className="poly-badge";
    polyLayer.append(badge);polyBadgeEls.set(key,badge);
  }
  if(!sameStudioValues(badge._triangleStamp,stamp)){
    badge._triangleStamp=stamp;
    const text=visibleStudioTriangles(group).toLocaleString("en-US")+" tris";
    if(badge.textContent!==text)badge.textContent=text;
  }
  return badge;
}
const polyAnchor=new THREE.Vector3();
const polyProjection=new THREE.Matrix4(),polyCameraPose=new THREE.Matrix4();
let polyWidth=0,polyHeight=0,polyEpoch=0;
var polyOverviewEpoch=-1,polyOverviewLightRevision=-1;
function placePolyBadge(badge,x,y,z){
  const stamp=[polyEpoch,x,y,z];
  if(sameStudioValues(badge._pose,stamp))return;
  badge._pose=stamp;
  polyAnchor.set(x,y,z).project(renderer.camera);
  const off=Math.abs(polyAnchor.z)>1||polyAnchor.x< -1.05||polyAnchor.x>1.05||
    polyAnchor.y< -1.05||polyAnchor.y>1.05;
  if(badge.hidden!==off)badge.hidden=off;
  if(off)return;
  const left=((1+polyAnchor.x)/2*polyWidth)+"px",top=((1-polyAnchor.y)/2*polyHeight)+"px";
  if(badge.style.left!==left)badge.style.left=left;
  if(badge.style.top!==top)badge.style.top=top;
}
function updatePolyBadges(){
  if(!polyBadgesOn)return;
  const {camera}=renderer,width=canvas.clientWidth,height=canvas.clientHeight;
  if(width!==polyWidth||height!==polyHeight||!polyProjection.equals(camera.projectionMatrix)||!polyCameraPose.equals(camera.matrixWorldInverse)){
    polyWidth=width;polyHeight=height;polyEpoch++;
    polyProjection.copy(camera.projectionMatrix);polyCameraPose.copy(camera.matrixWorldInverse);
  }
  if(!activeEntry&&polyOverviewEpoch===polyEpoch&&polyOverviewLightRevision===studioLightRevision)return;
  polyOverviewEpoch=activeEntry?-1:polyEpoch;polyOverviewLightRevision=studioLightRevision;
  const seen=new Set();
  for(const entry of (activeEntry?[activeEntry]:carEntries)){
    if(!entry.group.visible)continue;
    seen.add(entry.carId);
    const stamp=studioTriangleStamp(entry,entry.group,studioLightRevision,entry===activeEntry);
    placePolyBadge(polyBadgeFor(entry.carId,entry.group,stamp),entry.x,entry.group.position.y+entry.meta.height+.45,entry.z);
    if(entry.lowPolyClone?.group.visible){
      const key=entry.carId+":low",group=entry.lowPolyClone.group;
      seen.add(key);
      placePolyBadge(polyBadgeFor(key,group,[group]),group.position.x,group.position.y+entry.meta.height+.45,group.position.z);
    }
  }
  for(const [key,badge] of polyBadgeEls)if(!seen.has(key)){
    if(!badge.hidden)badge.hidden=true;
    badge._pose=null;
  }
}
function togglePolyBadges() {
  polyBadgesOn = !polyBadgesOn;
  polyOverviewEpoch=-1;
  polyLayer.hidden = !polyBadgesOn;
  if (polyBadgesOn) updatePolyBadges();
}

studioRenderGate=createStudioRenderGate();
const chaseRig = createChaseCameraRig();
let canvasPointerDown = false;
canvas.addEventListener("pointerdown", () => { canvasPointerDown = true; });
window.addEventListener("pointerup", () => { canvasPointerDown = false; });
let lastFrameAt = performance.now();
document.addEventListener("visibilitychange",()=>{clearDriveKeys();studioRenderGate.invalidate();});
function animateStudio(now) {
  requestAnimationFrame(animateStudio);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameAt) / 1000));
  lastFrameAt = now;
  const paused = document.hidden || performanceModal.dialog.open || trafficPopulationModal.dialog.open;
  if (paused) {
    studioEngine.stop();
    studioRenderGate.invalidate();
    return;
  }

  if(!activeEntry){
    chaseRig.reset();
    renderer.clearChaseCamera();
    // Exhaust emitted just before returning to the lots still has to expire;
    // paint its remaining life (including the last removal) then idle.
    const vfx=studioVfx.group.children.length>0;
    if(studioNeedsContinuousFrame(null,{vfx})){studioVfx.update(dt);renderer.render();}
    updateLotBadges();updatePolyBadges();
    return;
  }
  // Door swing animation: ease toward open/closed; hide door meshes when closed (0 GPU cost).
  for (const door of activeEntry.doors || []) {
    if (door.damageStatus === "loose" || door.damageStatus === "detached") continue;
    if (door.open !== door.target) {
      const step = dt / 0.45; // full swing in ~0.45s
      door.open = door.target > door.open
        ? Math.min(door.target, door.open + step)
        : Math.max(door.target, door.open - step);
      const eased = door.open * door.open * (3 - 2 * door.open);
      door.group.rotation.y = door.side * eased * DOOR_SWING;
    }
    const isOpen = door.open > 0.005;
    door.group.visible = isOpen;
    if (door.doorway) door.doorway.visible = isOpen;
  }
  const hadVfx=studioVfx.group.children.length>0;
  stepStudioDrive(activeEntry, dt);
  studioEngine.update(driveKeys, dt);
  studioVfx.update(dt);
  activeEntry.deformation?.update(dt);
  const detail = activeEntry.detailed;
  if (detail) {
    detail.bodyGroup.position.y = activeEntry.bodyGroup.position.y;
    detail.bodyGroup.rotation.copy(activeEntry.bodyGroup.rotation);
    for (const wheel of detail.wheels) {
      wheel.rotation.y = wheel.position.x > 0 ? activeEntry.suspension.steerVisual : 0;
      wheel.rotation.z -= activeEntry.speed * dt / wheel.position.y;
    }
  }
  // Chase camera (perspective third-person): one damped heading drives both
  // the camera position and its look-at through the car, with capped yaw rate
  // and acceleration so turns never whip the horizon around. Distance and FOV
  // stay exact at all speeds. Engages on the track / while moving; drag-orbit
  // pauses it, lots view and follow-off return to the iso camera.
  const chaseWanted = cameraSettings.follow && !canvasPointerDown
    && (activeEntry.onTrack || Math.abs(activeEntry.speed) > 0.5);
  if (chaseWanted) {
    const pose = chaseRig.step(activeEntry, cameraSettings, dt);
    renderer.setChaseCamera(pose.position, pose.lookAt, pose.fov);
  } else {
    chaseRig.reset();
    renderer.clearChaseCamera();
    renderer.target.x += (activeEntry.x - renderer.target.x) * Math.min(1, dt * 4);
    renderer.target.z += (activeEntry.z - renderer.target.z) * Math.min(1, dt * 4);
  }
  const targetY = Math.max(0.65, activeEntry.meta.height * 0.45) + (activeEntry.altitude || 0);
  renderer.target.y += (targetY - renderer.target.y) * Math.min(1, dt * 10);
  const moving=studioNeedsContinuousFrame(activeEntry,{
    keys:driveKeys,rider:!!riderNpc,vfx:hadVfx||studioVfx.group.children.length>0,
    target:renderer.target,targetY
  });
  if(studioRenderGate.shouldRender(activeEntry,moving)){
    renderer._updateCamera();
    renderer.render();
  }
  updateLotBadges();updatePolyBadges();
}
requestAnimationFrame(animateStudio);
