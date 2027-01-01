import { venueReflections, updateReflections } from "./venue-reflections.js";
import { landHeight } from "../shared/island-math.js";
import * as THREE from "three";
import { addElCaminoLamps } from "../cars3d/el-camino.js";
import { VEHICLE_STATE } from "../shared/protocol.js";
import { getLampSpots } from "../shared/road-furniture.js";
import { getPierLampSpots } from "./pier.js";
import { campfireLights, viceKeyLandmarkLights } from "../shared/vice-key-landmark-lights.js";
import { isPoliceVehicle } from "../shared/vehicle-catalog.js";
import { isHolidayCar } from "../shared/holiday-car-models.js";
import { createPoliceSirenRig } from "./police-siren-lights.js";

// =====================================================================
// Night lighting — cozy warm sodium street lamps + car headlights /
// brake lights. No white LED anywhere: street lamps are orange
// (#ff9e45), headlights warm halogen (#ffdca8).
//
// Street lamps are InstancedMeshes (one draw call per part) with fake
// additive light pools/cones, plus a small pool of real PointLights
// reassigned to the lamps nearest the player. Car lights are small
// rigs attached to each vehicle group (lens boxes, beam wedge, ground
// pool, brake/tail/reverse/indicator glows), faded in at dusk.
// The driven car also gets a real SpotLight.
// =====================================================================

const _lampDummy = new THREE.Object3D();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _invYawQuat = new THREE.Quaternion();
const _localGlowQuat = new THREE.Quaternion();

const STREET_LAMP_COLOR = new THREE.Color("#ffc58c");
const STREET_BULB_COLOR = new THREE.Color("#f0b878");
const HEADLIGHT_COLOR = new THREE.Color("#ffdca8");
const BRAKE_COLOR = new THREE.Color("#ff2a1a");
const INDICATOR_COLOR = new THREE.Color("#ffaa22");

// Actual collector fascia locations in +Z-forward gameplay coordinates.
// Their meshes already contain lamps/reflectors; adding the rectangular
// traffic-car bulbs outside these sculpted shells looks like floating boxes.
const HOLIDAY_LAMP_ANCHORS = {
  "xmas-countash-noel": [.516,.54,1.49,.52,-1.76],
  "xmas-skyline-arctic": [.45,.506,1.81,.554,-1.82],
  "xmas-mistletoe-lowrider": [.54,.486,2.04,.491,-2.10],
  "xmas-santas-getaway": [.586,.656,2.01,.615,-2.08],
};


// Custom light rig specs for two-wheeled bikes (coordinates in vehicle.group
// space: +Z forward, +Y up, X left/right — matching special-vehicles.js after
// modelGroup.rotation.y = -PI/2).
export const BIKE_LIGHT_RIGS = {
  scooter: {
    headlights: [{ shape: "circle", radius: 0.068, pos: [0, 1.06, 0.64], glowSize: 0.75, glowZ: 0.72 }],
    tail: { size: [0.145, 0.095, 0.055], pos: [0, 0.58, -0.925], glow: [0.7, 0.55], glowZ: -1.02 },
    beam: { w: 2.8, l: 8.5, zOff: 4.1 },
    pool: { sx: 1.7, sy: 3.8, zOff: 2.8 },
    tailPool: { sx: 0.95, sy: 0.75, zOff: 0.55 },
  },
  harleyCruiser: {
    headlights: [{ shape: "circle", radius: 0.078, pos: [0, 0.80, 0.77], glowSize: 0.85, glowZ: 0.85 }],
    tail: { size: [0.125, 0.085, 0.055], pos: [0, 0.52, -1.085], glow: [0.7, 0.55], glowZ: -1.16 },
    beam: { w: 3.0, l: 9.0, zOff: 4.3 },
    pool: { sx: 1.8, sy: 4.0, zOff: 2.9 },
    tailPool: { sx: 0.95, sy: 0.75, zOff: 0.55 },
  },
  sportBike: {
    headlights: [
      { shape: "box", size: [0.083, 0.036, 0.017], pos: [-0.092, 0.718, 1.136], rot: [0.23, 0.44, -0.13], glowSize: 0.48, glowZ: 1.157 },
      { shape: "box", size: [0.083, 0.036, 0.017], pos: [0.092, 0.718, 1.136], rot: [0.23, -0.44, 0.13], glowSize: 0.48, glowZ: 1.157 },
    ],
    tail: { size: [0.101, 0.041, 0.021], pos: [0, 0.918, -1.027], glow: [0.59, 0.41], glowZ: -1.072 },
    beam: { w: 3.2, l: 9.5, zOff: 4.5 },
    pool: { sx: 1.9, sy: 4.2, zOff: 3.0 },
    tailPool: { sx: 0.95, sy: 0.75, zOff: 0.55 },
  },
  dirtBike: {
    headlights: [{ shape: "box", size: [0.165, 0.125, 0.045], pos: [0, 0.90, 0.67], rot: [0.42, 0, 0], glowSize: 0.75, glowZ: 0.76 }],
    tail: { size: [0.125, 0.065, 0.055], pos: [0, 1.00, -1.065], glow: [0.6, 0.45], glowZ: -1.14 },
    beam: { w: 2.8, l: 8.5, zOff: 4.1 },
    pool: { sx: 1.7, sy: 3.8, zOff: 2.8 },
    tailPool: { sx: 0.9, sy: 0.7, zOff: 0.55 },
  },
  bicycle: {
    headlights: [{ shape: "circle", radius: 0.046, pos: [0, 0.80, 0.62], glowSize: 0.55, glowZ: 0.68 }],
    tail: { size: [0.08, 0.05, 0.04], pos: [0, 0.74, -0.90], glow: [0.45, 0.4], glowZ: -0.97 },
    beam: { w: 1.8, l: 5.5, zOff: 2.6 },
    pool: { sx: 1.1, sy: 2.4, zOff: 1.8 },
    tailPool: { sx: 0.65, sy: 0.55, zOff: 0.45 },
  },
  bmxBike: {
    headlights: [{ shape: "circle", radius: 0.038, pos: [0, 0.96, 0.43], glowSize: 0.5, glowZ: 0.49 }],
    tail: { size: [0.06, 0.045, 0.035], pos: [0, 0.78, -0.46], glow: [0.4, 0.35], glowZ: -0.52 },
    beam: { w: 1.6, l: 5.0, zOff: 2.4 },
    pool: { sx: 1.0, sy: 2.2, zOff: 1.6 },
    tailPool: { sx: 0.6, sy: 0.5, zOff: 0.45 },
  },
};

export function radialGlowTexture(inner = "rgba(255,255,255,1)") {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.35, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function beamTexture() {
  // Bright at canvas top (= near the car after the plane rotation in
  // buildCarRig), fanning out and fading toward the far end.
  const w = 128;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const t = y / (h - 1); // 0 near car, 1 far
    const halfWidth = 0.16 + t * 0.42; // wedge widens with distance
    const lengthFade = Math.pow(1 - t, 1.55);
    for (let x = 0; x < w; x++) {
      const u = Math.abs(x / (w - 1) - 0.5) * 2;
      const edge = Math.max(0, 1 - u / halfWidth);
      const a = Math.pow(edge, 1.6) * lengthFade;
      const i = (y * w + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 255;
      img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function smoothstep01(v) {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
}

/** 0 in full day, 1 at night; lamps come on a bit before full dark. */
function nightFactors(worldTime) {
  const sunrise = (4 * 60 + 3) / (24 * 60);
  const sunset = (20 * 60 + 47) / (24 * 60);
  const progress = (worldTime - sunrise) / (sunset - sunrise);
  const solarHeight = progress >= 0 && progress <= 1
    ? Math.sin(Math.PI * progress)
    : -Math.sin(Math.PI * Math.min(1, Math.max(0, (worldTime - sunset) / (1 - sunset + sunrise))));
  const daylight = smoothstep01((solarHeight + 0.15) / 1.15);
  return {
    lamp: smoothstep01((0.42 - daylight) / 0.42),
    headlight: smoothstep01((0.34 - daylight) / 0.34),
  };
}

function attachBodyLightsGroup(vehicle, rig) {
  const bodyRig = new THREE.Group();
  bodyRig.name = "BodyLights";
  const bodyGroup = vehicle.bodyGroup || vehicle.group?.userData?.bodyGroup || null;
  if (bodyGroup) {
    // SprungBody lives inside modelGroup (rotation.y = -PI/2), so +PI/2
    // keeps bodyRig in vehicle.group's +Z-forward frame while inheriting
    // suspension pitch, roll, and heave automatically.
    bodyRig.rotation.y = Math.PI * 0.5;
    bodyGroup.add(bodyRig);
  } else {
    rig.add(bodyRig);
  }
  return bodyRig;
}

// Trucks retain paired brake lights, indicators and reversing lamps.
// Values are lateral spacing from center, front Y/Z and rear Y/Z.
const foodTruckLamps = [0.58, 0.88, 2.12, 0.65, -2.06];
export const TRUCK_LAMPS = {
  lifeguardTruck: [0.52, 0.64, 1.84, 0.64, -1.77],
  repoTruck: [0.65, 0.68, 1.975, 0.64, -1.96],
  semiTruck: [0.62, 0.98, 3.64, 0.85, -3.82],
  dumpTruck: [0.6, 0.95, 2.27, 1.08, -2.25],
  cementMixer: [0.6, 0.98, 2.35, 0.74, -2.11],
  foodTruckBurger: foodTruckLamps,
  foodTruckTaco: foodTruckLamps,
  foodTruckSushi: foodTruckLamps,
  rvCamper: [0.62, 0.86, 2.36, 0.8, -2.27],
  monsterTruck: [0.55, 1.72, 2.02, 1.55, -1.91],
};

// Mounts in +Z-forward body space. Front is [half spacing, height, forward],
// rear is [height, forward]. Zero spacing gives a single centered lamp.
function mountedLights([x, y, z], [ty, tz], aircraft = false, radius = 0) {
  return {
    aircraft, billboard: true,
    headlights: (x ? [-x, x] : [0]).map(side => ({
      shape: radius ? "circle" : "box", radius, size: [0.16, 0.085, 0.08],
      pos: [side, y, z], glowSize: aircraft ? 0.88 : 0.68, glowZ: z + 0.05,
    })),
    tail: { size: [0.12, 0.09, 0.09], pos: [0, ty, tz], glow: [0.62, 0.62], glowZ: tz - 0.045 },
    beam: { w: aircraft ? 4.6 : 3.2, l: 10, zOff: 4.9 },
    pool: { sx: aircraft ? 2.7 : 1.8, sy: 4.2, zOff: 3.6 },
  };
}

export const MOUNTED_LIGHT_RIGS = {
  // Wing leading edges and fin tips (the Bonanza has a V-tail).
  seaplane: mountedLights([1.18, 1.52, 0.74], [1.74, -1.98], true),
  skyhawk: mountedLights([1.1, 1.47, 0.68], [1.61, -1.86], true),
  superCub: mountedLights([1.05, 1.61, 0.71], [1.31, -1.68], true),
  pitts: mountedLights([0.85, 1.515, 0.8], [1.37, -1.56], true),
  cropDuster: mountedLights([1.15, 0.78, 0.585], [1.67, -1.92], true),
  goose: mountedLights([1.48, 1.57, 0.81], [1.86, -1.99], true),
  mustang: mountedLights([1.1, 0.785, 0.72], [1.56, -1.9], true),
  bonanza: mountedLights([1.05, 0.71, 0.64], [0.94, -1.98], true),
  helicopter: mountedLights([0, 0.65, 1.18], [1.43, -2.36], true),

  airboat: mountedLights([0.19, 0.51, 1.78], [0.42, -1.73]),
  speedboat: mountedLights([0, 0.78, 1.95], [0.75, -1.81]),
  sailboat: mountedLights([0, 0.94, 2.12], [0.84, -2.06]),
  jetSki: mountedLights([0, 0.48, 0.99], [0.45, -1.03]),
  wakeComplaint: mountedLights([0, 0.49, 1.09], [0.57, -1.06]),
  slipHappens: {
    ...mountedLights([0.50, 2.545, 0.57], [0.795, -3.155], false, 0.055),
    beam: { w: 3.6, l: 10, zOff: 4.9 },
    pool: { sx: 2.0, sy: 4.4, zOff: 3.6 },
  },
  pierPressure: {
    ...mountedLights([0.78, 4.125, 0.70], [1.245, -5.20], false, 0.065),
    beam: { w: 4.2, l: 12, zOff: 5.8 },
    pool: { sx: 2.4, sy: 4.8, zOff: 4.0 },
  },

  sandBuggy: mountedLights([0.26, 0.66, 1.087], [0.64, -1.09], false, 0.055),
  quadBike: mountedLights([0.2, 0.72, 0.897], [0.62, -0.89], false, 0.07),
  golfCart: mountedLights([0.34, 0.52, 1.002], [0.5, -0.99], false, 0.06),
  goKart: mountedLights([0, 0.5, 0.85], [0.55, -0.63]),
  excavator: mountedLights([0.48, 1.0, 0.74], [1.15, -1.21]),
  forklift: mountedLights([0.36, 1.84, 0.46], [0.65, -1.08]),
  tractor: mountedLights([0.3, 1.14, 1.602], [1.99, -1.11], false, 0.08),
  tank: mountedLights([0.55, 0.92, 2.027], [0.88, -2.03], false, 0.07),
};

export function createMountedLightRig(vehicle, spec, { glowTex, beamTex, glowLayer = 1 } = {}) {
  const halfD = vehicle.halfD ?? (vehicle.meta?.length ? vehicle.meta.length * 0.5 : 1.0);
  const rig = new THREE.Group();
  rig.name = spec.aircraft ? "AircraftLights" : "MountedLights";
  const bodyRig = attachBodyLightsGroup(vehicle, rig);

  const lensMat = new THREE.MeshStandardMaterial({
    color: "#6b5322", emissive: HEADLIGHT_COLOR, emissiveIntensity: 0, roughness: 0.35,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: "#4a0d08", emissive: BRAKE_COLOR, emissiveIntensity: 0.25, roughness: 0.35,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: "#555555", emissive: new THREE.Color("#fff6e0"), emissiveIntensity: 0, roughness: 0.35,
  });
  const indicatorMat = new THREE.MeshStandardMaterial({
    color: "#5a3a08", emissive: INDICATOR_COLOR, emissiveIntensity: 0, roughness: 0.35,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex, color: HEADLIGHT_COLOR, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const poolMat = new THREE.MeshBasicMaterial({
    map: glowTex, color: HEADLIGHT_COLOR, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  // Sprites keep the glow facing the camera during banks and showroom rotation.
  const GlowMaterial = spec.billboard ? THREE.SpriteMaterial : THREE.MeshBasicMaterial;
  function makeGlow(material, width, height) {
    if (!material.isSpriteMaterial) return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(width, height, 1);
    return sprite;
  }
  const tailGlowMat = new GlowMaterial({
    map: glowTex, color: BRAKE_COLOR, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const headGlowMat = new GlowMaterial({
    map: glowTex, color: HEADLIGHT_COLOR, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });

  for (const h of spec.headlights) {
    const geo = h.shape === "circle"
      ? new THREE.CircleGeometry(h.radius, 12)
      : new THREE.BoxGeometry(...h.size);
    const lens = new THREE.Mesh(geo, lensMat);
    lens.position.set(...h.pos);
    if (h.rot) lens.rotation.set(...h.rot);
    bodyRig.add(lens);

    const headGlow = makeGlow(headGlowMat, h.glowSize, h.glowSize);
    headGlow.position.set(h.pos[0], h.pos[1], h.glowZ);
    headGlow.renderOrder = 22;
    if (glowLayer !== 0) headGlow.layers.set(glowLayer);
    bodyRig.add(headGlow);
  }

  const tail = new THREE.Mesh(new THREE.BoxGeometry(...spec.tail.size), brakeMat);
  tail.position.set(...spec.tail.pos);
  bodyRig.add(tail);

  const tailGlow = makeGlow(tailGlowMat, ...spec.tail.glow);
  tailGlow.position.set(spec.tail.pos[0], spec.tail.pos[1], spec.tail.glowZ);
  tailGlow.rotation.y = Math.PI;
  tailGlow.renderOrder = 22;
  if (glowLayer !== 0) tailGlow.layers.set(glowLayer);
  bodyRig.add(tailGlow);

  const beam = new THREE.Mesh(new THREE.PlaneGeometry(spec.beam.w, spec.beam.l), beamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.09, halfD + spec.beam.zOff);
  beam.renderOrder = 20;
  if (glowLayer !== 0) beam.layers.set(glowLayer);
  rig.add(beam);

  const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 24), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.scale.set(spec.pool.sx, spec.pool.sy, 1);
  pool.position.set(0, 0.08, halfD + spec.pool.zOff);
  pool.renderOrder = 19;
  if (glowLayer !== 0) pool.layers.set(glowLayer);
  rig.add(pool);

  if (spec.tailPool) {
    const tailPool = new THREE.Mesh(new THREE.CircleGeometry(1, 20), tailGlowMat);
    tailPool.rotation.x = -Math.PI / 2;
    tailPool.scale.set(spec.tailPool.sx, spec.tailPool.sy, 1);
    tailPool.position.set(0, 0.08, -halfD - spec.tailPool.zOff);
    tailPool.renderOrder = 19;
    if (glowLayer !== 0) tailPool.layers.set(glowLayer);
    rig.add(tailPool);
  }

  rig.visible = false;
  bodyRig.visible = false;
  vehicle.group.add(rig);
  return {
    rig, bodyRig, group: vehicle.group, level: 0, brakeLevel: 0, prevSpeed: vehicle.speed || 0,
    lensMat, brakeMat, reverseMat, indicatorMat, beamMat, poolMat, tailGlowMat, headGlowMat,
    headGlows: bodyRig.children.filter((c) => c.material === headGlowMat),
    tailGlow,
    isAircraft: !!spec.aircraft,
  };
}

// Light meshes are attached to vehicle bodies but do not belong to their
// model/resource owner. Release them on an interest exit or a model swap,
// before any vehicle-model disposal walks the hierarchy. Beam/glow textures
// live on NightLighting; Sprite geometry is shared internally by Three.
export function disposeVehicleLightRig(entry) {
  if (!entry || entry.disposed) return;
  entry.disposed = true;
  entry.sirenRig?.dispose();
  const geometries = new Set(), materials = new Set();
  for (const name of ["lensMat","brakeMat","reverseMat","indicatorMat","beamMat","poolMat","tailGlowMat","headGlowMat"]) {
    if (entry[name]) materials.add(entry[name]);
  }
  const visited = new Set();
  for (const root of [entry.rig, entry.bodyRig]) {
    root?.traverse(node => {
      if (visited.has(node)) return;
      visited.add(node);
      if (node.isMesh && node.geometry) geometries.add(node.geometry);
      if (node.isMesh || node.isSprite) {
        for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
          if (mat && !mat.userData?.shared) materials.add(mat);
        }
      }
    });
  }
  entry.bodyRig?.removeFromParent();
  entry.rig?.removeFromParent();
  for (const geo of geometries) geo.dispose();
  for (const mat of materials) if (!mat.userData?.shared) mat.dispose();
}

export class NightLighting {
  constructor(scene, map = null, cullables = []) {
    this.scene = scene;
    this.map = map;
    this.group = new THREE.Group();
    this.group.name = "NightLighting";
    scene.add(this.group);

    this.glowTex = radialGlowTexture();
    this.beamTex = beamTexture();
    this.lampPositions = []; // { x, z, headX, headZ }
    this.colliders = [];
    this.carRigs = new Map(); // vehicle id -> rig
    this.windowLights = null; // lazily populated from scene WindowGlass meshes
    this.facadeLights = null; // lazily populated from nightWindowGlow materials (hotels)
    this.neonLights = null; // lazily populated from nightGlow materials (neon/bulbs/signs)
    this.time = 0;
    this.hiddenSeconds = 0;
    this.lampFactor = 0;
    this.lightReassignTimer = 0;
    this.activeLampCount = 0;

    this._buildStreetLamps(cullables);

    // Three counts visible lights even at zero intensity. Only group the
    // real sources here: fixture meshes still render and cast shadows by day.
    this.nightSources = new THREE.Group();
    this.sirenSources = new THREE.Group();
    this.nightSources.visible = this.sirenSources.visible = false;
    this.group.add(this.nightSources, this.sirenSources);

    // Keep the number of real point lights bounded regardless of how many
    // sites are authored. Baked emissive signs still read from a distance.
    this.landmarkSpots = viceKeyLandmarkLights(map).concat(getPierLampSpots(map), campfireLights(map));
    this.reflectionLevel = 0;
    this.reflections = venueReflections(map, this.group, this.glowTex, this.landmarkSpots);
    this.landmarkLights = Array.from({ length: Math.min(2, this.landmarkSpots.length) }, () => {
      const light = new THREE.PointLight("#ffd297", 0, 8, 2);
      this.nightSources.add(light);
      return light;
    });
    this.nearLandmarks = [];
    this.landmarkRefresh = 0;

    // Real point lights, pooled onto the nearest street lamps.
    this.lampLights = [];
    for (let i = 0; i < 6; i++) {
      const light = new THREE.PointLight(STREET_LAMP_COLOR, 0, 24, 1.85);
      light.position.set(0, -10, 0);
      this.nightSources.add(light);
      this.lampLights.push(light);
    }

    // Real spotlight for the car the player is driving.
    this.headSpot = new THREE.SpotLight(HEADLIGHT_COLOR, 0, 30, 0.52, 0.85, 1.4);
    this.headSpotTarget = new THREE.Object3D();
    this.nightSources.add(this.headSpot, this.headSpotTarget);
    this.headSpot.target = this.headSpotTarget;

    // Pooled real point lights for the nearest active police sirens.
    this.sirenLights = Array.from({ length: 3 }, () => {
      const light = new THREE.PointLight(0xff2238, 0, 16, 1.8);
      light.position.set(0, -10, 0);
      this.sirenSources.add(light);
      return light;
    });
    this._sirenPos = new THREE.Vector3();
  }

  // ---------------------------------------------------------------
  // Street lamps
  // ---------------------------------------------------------------
  _buildStreetLamps(cullables) {
    const spots = getLampSpots(this.map);
    const polesByPosition = new Map();
    for (const { obj, tier, x, z } of cullables) {
      if (tier === "pole") polesByPosition.set(`${x}/${z}`, obj);
    }
    const mountedOnExistingPoles = spots.length > 0 && spots.every(spot => spot.onUtilityPole);
    const count = spots.length;
    const dummy = new THREE.Object3D();

    const poleMat = new THREE.MeshStandardMaterial({ color: "#23403a", roughness: 0.7, metalness: 0.35 });
    const headMat = new THREE.MeshStandardMaterial({ color: "#1c2f2b", roughness: 0.6, metalness: 0.4 });
    this.bulbMat = new THREE.MeshStandardMaterial({
      color: "#5a3a18",
      emissive: STREET_BULB_COLOR,
      emissiveIntensity: 0,
      roughness: 0.4,
    });
    this.poolMat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color: STREET_LAMP_COLOR, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.haloMat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color: STREET_BULB_COLOR, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });

    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.11, 4.6, 7), poleMat, count);
    const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 1.5), poleMat, count);
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.15, 0.46), headMat, count);
    const caps = new THREE.InstancedMesh(new THREE.ConeGeometry(0.4, 0.26, 4), headMat, count);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 10, 8), this.bulbMat, count);
    const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(6.0, 24), this.poolMat, count);
    this.halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.6, 3.6), this.haloMat, count);
    for (const mesh of [poles, arms, heads, caps, bulbs]) {
      if (mountedOnExistingPoles && mesh === poles) continue;
      mesh.castShadow = true;
      this.group.add(mesh);
    }
    for (const mesh of [pools, this.halos]) {
      mesh.renderOrder = 20;
      mesh.layers.set(1);
      this.group.add(mesh);
    }
    pools.renderOrder = 19;
    this.streetPools = pools;

    spots.forEach((spot, i) => {
      const headX = spot.x + spot.dirX * 1.35;
      const headZ = spot.z + spot.dirZ * 1.35;
      const base = landHeight(spot.x,spot.z,this.map);
      const ground = landHeight(headX,headZ,this.map);
      const pole = spot.onUtilityPole && polesByPosition.get(`${spot.x}/${spot.z}`);
      this.lampPositions.push({ x: spot.x, z: spot.z, headX, headZ, base, pole, visible: true, index: i });
      if (!spot.onUtilityPole) this.colliders.push({ x: spot.x, z: spot.z, halfW: 0.22, halfD: 0.22 });
      const yaw = Math.atan2(spot.dirX, spot.dirZ);

      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(spot.x, base+2.3, spot.z);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(spot.x + spot.dirX * 0.68, base+4.58, spot.z + spot.dirZ * 0.68);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      arms.setMatrixAt(i, dummy.matrix);

      dummy.position.set(headX, base+4.52, headZ);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      heads.setMatrixAt(i, dummy.matrix);

      dummy.position.set(headX, base+4.72, headZ);
      dummy.rotation.set(0, yaw + Math.PI / 4, 0);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);

      dummy.position.set(headX, base+4.36, headZ);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);

      dummy.position.set(headX, ground+0.12, headZ);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      pools.setMatrixAt(i, dummy.matrix);

      dummy.position.set(headX, base+4.36, headZ);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      this.halos.setMatrixAt(i, dummy.matrix);
    });
    for (const mesh of [poles, arms, heads, caps, bulbs, pools, this.halos]) {
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.visibleLamps = this.lampPositions.slice();
    // Keep the original transforms so a changing subset can use the same
    // instance buffers and still fit the original full-island bounds.
    this.lampBatches = [arms, heads, caps, bulbs, pools].map(mesh => {
      mesh.computeBoundingSphere();
      return { mesh, poses: mesh.instanceMatrix.array.slice() };
    });
    this.halos.computeBoundingSphere();

    // One charmingly faulty lamp near spawn that flickers.
    const flickerSpot = this.lampPositions.reduce((best, lamp) => {
      const d = Math.hypot(lamp.x + 6, lamp.z);
      return !best || d < best.d ? { lamp, d } : best;
    }, null)?.lamp;
    if (flickerSpot) {
      this.flickerSpot = flickerSpot;
      this.flickerHaloMat = this.haloMat.clone();
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), this.flickerHaloMat);
      halo.position.set(flickerSpot.headX, flickerSpot.base+4.36, flickerSpot.headZ);
      halo.renderOrder = 21;
      halo.layers.set(1);
      this.group.add(halo);
      this.flickerHalo = halo;
    }
  }

  _syncStreetLamps() {
    let changed = false;
    for (const lamp of this.lampPositions) {
      const visible = !lamp.pole || lamp.pole.visible;
      if (lamp.visible !== visible) changed = true;
      lamp.visible = visible;
    }
    if (!changed) return;
    const lamps = this.visibleLamps;
    lamps.length = 0;
    for (const lamp of this.lampPositions) if (lamp.visible) lamps.push(lamp);
    for (const { mesh, poses } of this.lampBatches) {
      mesh.count = lamps.length;
      for (let i = 0; i < lamps.length; i++) {
        _lampDummy.matrix.fromArray(poses, lamps[i].index * 16);
        mesh.setMatrixAt(i, _lampDummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.halos.count = lamps.length;
    this._lastHaloQuat = null;
    this.lightReassignTimer = 0;
  }

  // ---------------------------------------------------------------
  // Car light rigs
  // ---------------------------------------------------------------
  _buildCarRig(vehicle) {
    const halfW = vehicle.halfW ?? 0.78;
    const halfD = vehicle.halfD ?? 1.6;
    const rig = new THREE.Group();
    rig.name = "CarLights";
    const bodyRig = attachBodyLightsGroup(vehicle, rig);

    const lensMat = new THREE.MeshStandardMaterial({
      color: "#6b5322", emissive: HEADLIGHT_COLOR, emissiveIntensity: 0, roughness: 0.35,
    });
    const brakeMat = new THREE.MeshStandardMaterial({
      color: "#4a0d08", emissive: BRAKE_COLOR, emissiveIntensity: 0.25, roughness: 0.35,
    });
    const reverseMat = new THREE.MeshStandardMaterial({
      color: "#555555", emissive: new THREE.Color("#fff6e0"), emissiveIntensity: 0, roughness: 0.35,
    });
    const indicatorMat = new THREE.MeshStandardMaterial({
      color: "#5a3a08", emissive: INDICATOR_COLOR, emissiveIntensity: 0, roughness: 0.35,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      map: this.beamTex, color: HEADLIGHT_COLOR, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const poolMat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color: HEADLIGHT_COLOR, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const tailGlowMat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color: BRAKE_COLOR, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const headGlowMat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color: HEADLIGHT_COLOR, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });

    const truck = TRUCK_LAMPS[vehicle.carId];
    const holidayLamps=HOLIDAY_LAMP_ANCHORS[vehicle.carId];
    const [lampX, frontY, frontZ, rearY, rearZ] = holidayLamps ?? truck ?? [halfW * 0.62, 0.48, halfD + 0.01, 0.5, -halfD - 0.01];
    const signalX = truck ? lampX - 0.23 : halfW * 0.92;
    const fusca = vehicle.carId === "classicBeetle";
    if (vehicle.carId === "elCamino") {
      addElCaminoLamps(bodyRig, { lensMat, brakeMat, reverseMat, indicatorMat });
    } else if (!holidayLamps) {
      const lensGeo = fusca
        ? new THREE.CircleGeometry(0.091, 10).rotateX(-0.49)
        : new THREE.BoxGeometry(0.3, 0.15, 0.07);
      const tailGeo = fusca
        ? new THREE.CircleGeometry(0.047, 8).rotateY(Math.PI)
        : new THREE.BoxGeometry(0.32, 0.14, 0.07);
      const smallGeo = new THREE.BoxGeometry(0.16, 0.11, 0.06);
      for (const side of [-1, 1]) {
        const lens = new THREE.Mesh(lensGeo, lensMat);
        lens.position.set(side * (fusca ? 0.60 : lampX), fusca ? 0.556 : frontY, fusca ? 1.257 : frontZ);
        bodyRig.add(lens);

        const tail = new THREE.Mesh(tailGeo, brakeMat);
        tail.position.set(side * (fusca ? 0.615 : lampX), fusca ? 0.455 : rearY, fusca ? -1.297 : rearZ);
        bodyRig.add(tail);

        const indicatorF = new THREE.Mesh(smallGeo, indicatorMat);
        indicatorF.position.set(side * signalX, frontY, frontZ);
        bodyRig.add(indicatorF);
        const indicatorR = new THREE.Mesh(smallGeo, indicatorMat);
        indicatorR.position.set(side * signalX, rearY, rearZ);
        bodyRig.add(indicatorR);
      }
      const reverse = new THREE.Mesh(smallGeo, reverseMat);
      reverse.position.set(0, rearY - 0.08, rearZ);
      bodyRig.add(reverse);
    }
    for (const side of [-1, 1]) {
      const headGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), headGlowMat);
      headGlow.position.set(side * (fusca ? 0.60 : lampX), fusca ? 0.556 : frontY, fusca ? 1.37 : frontZ + 0.11);
      headGlow.renderOrder = 22;
      headGlow.layers.set(1);
      bodyRig.add(headGlow);
    }

    // Beam wedge + warm pool on the road ahead. Plane local +Y maps to
    // -Z after rotation.x = -PI/2, so canvas top sits at the car.
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 10.5), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.09, halfD + 5.0);
    beam.renderOrder = 20;
    beam.layers.set(1);
    rig.add(beam);

    const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 24), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.scale.set(2.7, 5.2, 1);
    pool.position.set(0, 0.08, halfD + 3.6);
    pool.renderOrder = 19;
    pool.layers.set(1);
    rig.add(pool);

    const tailGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), tailGlowMat);
    tailGlow.position.set(0, rearY, rearZ - 0.13);
    tailGlow.rotation.y = Math.PI;
    tailGlow.renderOrder = 22;
    tailGlow.layers.set(1);
    bodyRig.add(tailGlow);

    const tailPool = new THREE.Mesh(new THREE.CircleGeometry(1, 20), tailGlowMat);
    tailPool.rotation.x = -Math.PI / 2;
    tailPool.scale.set(1.7, 1.15, 1);
    tailPool.position.set(0, 0.08, -halfD - 0.75);
    tailPool.renderOrder = 19;
    tailPool.layers.set(1);
    rig.add(tailPool);

    rig.visible = false;
    bodyRig.visible = false;
    vehicle.group.add(rig);
    return {
      rig, bodyRig, group: vehicle.group, level: 0, brakeLevel: 0, prevSpeed: vehicle.speed || 0,
      lensMat, brakeMat, reverseMat, indicatorMat, beamMat, poolMat, tailGlowMat, headGlowMat,
      headGlows: bodyRig.children.filter((c) => c.material === headGlowMat),
      tailGlow,
      isAircraft: false,
    };
  }

  _rigFor(vehicle, create = true) {
    if (!vehicle?.group) return null;
    const key = vehicle.id || vehicle.group.uuid;
    let entry = this.carRigs.get(key);
    if (entry && (entry.group !== vehicle.group || entry.disposed)) {
      entry.release();
      entry = null;
    }
    if (!entry && create) {
      const spec = BIKE_LIGHT_RIGS[vehicle.carId] ?? MOUNTED_LIGHT_RIGS[vehicle.carId];
      entry = spec
        ? createMountedLightRig(vehicle, spec, { glowTex: this.glowTex, beamTex: this.beamTex })
        : this._buildCarRig(vehicle);
      if (isPoliceVehicle(vehicle.carId)) {
        entry.sirenRig = createPoliceSirenRig(vehicle, {
          glowTex: this.glowTex,
          seed: key,
          glowLayer: 1,
        });
      }
      const owned = entry;
      owned.release = () => {
        if (this.carRigs.get(key) === owned) this.carRigs.delete(key);
        if (vehicle._disposeLightRig === owned.release) vehicle._disposeLightRig = null;
        disposeVehicleLightRig(owned);
      };
      vehicle._disposeLightRig = owned.release;
      this.carRigs.set(key, owned);
    }
    return entry;
  }

  _updateCar(entry, vehicle, { dt, headlightFactor, engineOn, braking, reversing, indicating }) {
    const exploded = Boolean(vehicle.damage?.exploded);
    const hpFrac = vehicle.damage?.maxHp
      ? Math.max(0, (vehicle.damage.hp ?? vehicle.damage.maxHp) / vehicle.damage.maxHp)
      : 1;
    let target = engineOn && !exploded ? headlightFactor : 0;
    if (target > 0 && hpFrac < 0.28) {
      // Beaten-up car: headlights sputter.
      target *= Math.random() > 0.22 ? 1 : 0.25;
    }
    entry.level += (target - entry.level) * Math.min(1, dt * 7);
    const level = entry.level;

    const brakeTarget = braking && !exploded ? 1 : 0;
    entry.brakeLevel += (brakeTarget - entry.brakeLevel) * Math.min(1, dt * 14);
    const brake = entry.brakeLevel;
    const tailBase = engineOn && !exploded ? headlightFactor : 0;

    const closeup = vehicle.closeupModel;
    if (closeup) {
      const lampsOn = !exploded && engineOn && headlightFactor > 0.12;
      const brakeOn = !exploded && brake > 0.16;
      if (closeup.lampsOn !== lampsOn || closeup.brakeOn !== brakeOn) {
        closeup.lights(lampsOn, brakeOn);
        closeup.lampsOn = lampsOn;
        closeup.brakeOn = brakeOn;
      }
    }
    // Close-up cars already have their own lamp lenses. Keep the existing
    // roadway beams, glows and turn signals without doubling up the lenses.
    // Cars with their own road-model lenses keep them even outside the
    // high-detail ring; only use the generic boxes when no built-in set exists.
    const builtInLenses = Boolean(closeup || vehicle.modelLights);
    const blink = indicating && Math.sin(this.time * Math.PI * 2 * 1.5) > 0 ? 1 : 0;
    if (vehicle.modelLights) vehicle.modelLights(
      !exploded && engineOn && headlightFactor > 0.12, !exploded && brake > 0.16,
      isHolidayCar(vehicle.carId)?{blink:!!blink&&!exploded,reverse:reversing&&engineOn&&!exploded}:undefined);
    if (entry.closeup !== builtInLenses) {
      entry.closeup = builtInLenses;
      const lampParent = entry.bodyRig || entry.rig;
      for (const child of lampParent.children) {
        if (child.material === entry.lensMat || child.material === entry.brakeMat) {
          child.visible = !builtInLenses;
        }
      }
    }
    entry.rig.visible = level > 0.015 || brake > 0.015 || tailBase > 0.015;
    if (entry.bodyRig) entry.bodyRig.visible = entry.rig.visible;
    if (!entry.rig.visible) return;

    const groundFactor = entry.isAircraft ? Math.max(0, 1 - (vehicle.altitude || 0) / 3.0) : 1;
    entry.lensMat.emissiveIntensity = level * 2.2;
    entry.beamMat.opacity = level * 0.18 * groundFactor;
    entry.poolMat.opacity = level * 0.16 * groundFactor;
    entry.headGlowMat.opacity = level * 0.4;
    entry.brakeMat.emissiveIntensity = entry.isAircraft
      ? 0.25 + tailBase * 1.4
      : 0.25 + tailBase * 1.1 + brake * 4.2;
    entry.tailGlowMat.opacity = entry.isAircraft
      ? Math.min(0.45, tailBase * 0.3)
      : Math.min(0.85, tailBase * 0.22 + brake * 0.62);
    entry.reverseMat.emissiveIntensity = reversing && engineOn ? 2.6 : 0;
    entry.indicatorMat.emissiveIntensity = blink * (0.4 + headlightFactor * 2.4);
  }

  // ---------------------------------------------------------------
  advanceTime(dt, worldTime) {
    this.time += dt;
    this.lampFactor = nightFactors(worldTime).lamp;
    this.hiddenSeconds += dt;
  }

  setReflectionLevel(level) {
    this.reflectionLevel = level;
    this.landmarkRefresh = 0;
  }

  refreshAssignments() {
    this.lightReassignTimer = this.landmarkRefresh = 0;
  }

  update(dt, { worldTime, camera, player, input, vehicles = [], isNpcControlled = () => false, wantedStars = 0, extraSirenVehicles = [] }) {
    this.time += dt;
    const { lamp: lampFactor, headlight: headlightFactor } = nightFactors(worldTime);
    this.lampFactor = lampFactor;
    // Lamp assignments refresh above .01, but assigned lights fade all
    // the way to zero. Keep the spotlight in the same shader variant even
    // on foot. Headlights start later than lamps and turn off earlier.
    this.nightSources.visible = lampFactor > 0;
    const activeVehicle = player?.isInVehicle ? player.vehicle : null;

    // Street lamps (shared materials, one set of opacity writes).
    this._syncStreetLamps();
    this.bulbMat.emissiveIntensity = lampFactor * 2.0;
    this.poolMat.opacity = lampFactor * 0.29;
    this.streetPools.visible = lampFactor > 0.01;
    this.haloMat.opacity = lampFactor * 0.35;
    if (this.flickerHalo) {
      this.flickerHalo.visible = this.flickerSpot.visible && lampFactor > 0.01;
      const flicker = Math.random() > 0.12 ? 1 : 0.25 + Math.random() * 0.4;
      this.flickerHaloMat.opacity = lampFactor * 0.28 * flicker;
      if (camera) this.flickerHalo.quaternion.copy(camera.quaternion);
    }
    // Billboard the instanced halos toward the camera (only when camera orientation changes).
    if (camera && lampFactor > 0.01) {
      if (!this._lastHaloQuat) this._lastHaloQuat = new THREE.Quaternion(NaN, NaN, NaN, NaN);
      if (!this._lastHaloQuat.equals(camera.quaternion)) {
        this._lastHaloQuat.copy(camera.quaternion);
        for (let i = 0; i < this.visibleLamps.length; i++) {
          const lamp = this.visibleLamps[i];
          _lampDummy.position.set(lamp.headX, lamp.base + 4.36, lamp.headZ);
          _lampDummy.quaternion.copy(camera.quaternion);
          _lampDummy.updateMatrix();
          this.halos.setMatrixAt(i, _lampDummy.matrix);
        }
        this.halos.instanceMatrix.needsUpdate = true;
      }
    }
    this.halos.visible = lampFactor > 0.01;

    // Pool real point lights onto nearest lamps (rechecked twice a second).
    this.lightReassignTimer -= dt;
    if (player && lampFactor > 0.01 && this.lightReassignTimer <= 0) {
      this.lightReassignTimer = 0.5;
      const nearest = this.visibleLamps
        .map((lamp) => ({ lamp, d: Math.hypot(lamp.headX - player.x, lamp.headZ - player.z) }))
        .filter(({ d }) => d <= 54)
        .sort((a, b) => a.d - b.d)
        .slice(0, this.lampLights.length);
      this.activeLampCount = nearest.length;
      nearest.forEach(({ lamp }, i) => {
        this.lampLights[i].position.set(lamp.headX, lamp.base+4.3, lamp.headZ);
      });
    }
    for (const [i, light] of this.lampLights.entries()) {
      light.intensity = i < this.activeLampCount ? lampFactor * 38 : 0;
    }

    const fireFactor = smoothstep01((lampFactor - .35) / .65);
    updateReflections(this.reflections, player, lampFactor * this.reflectionLevel);
    this.landmarkRefresh -= dt;
    if (player && lampFactor > 0.01 && this.landmarkRefresh <= 0) {
      this.landmarkRefresh = .4;
      this.nearLandmarks = this.landmarkSpots
        .map(spot => ({ spot, distance: Math.hypot(spot.x - player.x, spot.z - player.z) }))
        .filter(({ spot, distance }) => distance < 45 && (!spot.campfire || fireFactor > 0) && (!spot.reflection || this.reflectionLevel > 0))
        .sort((a, b) => a.distance - b.distance);
      this.landmarkLights.forEach((light, index) => {
        const spot = this.nearLandmarks[index]?.spot;
        if (!spot) return;
        light.position.set(spot.x, spot.y, spot.z);
        light.color.set(spot.color);
        light.distance = spot.range;
      });
    }
    this.landmarkLights.forEach((light, index) => {
      const spot = this.nearLandmarks[index]?.spot;
      const strength = spot?.campfire ? fireFactor : lampFactor;
      light.intensity = player && spot ? strength * spot.intensity * (spot.reflection ? this.reflectionLevel : 1) : 0;
    });

    // Subtle interior window lights (30% of windows, 50/50 warm vs white LED).
    // Houses: individual WindowGlass panes. Hotels: painted facades carry a
    // matching emissive map with the same lit-window recipe, flagged via
    // material.userData.nightWindowGlow; both fade in with the same factor.
    if (!this.windowLights) {
      this.windowLights = [];
      this.facadeLights = [];
      this.neonLights = [];
      const seenGlowMats = new Set();
      this.scene.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        if (obj.name === "WindowGlass") {
          if (Math.random() < 0.3) {
            const mat = obj.material.clone();
            const isWarm = Math.random() < 0.5;
            mat.emissive = new THREE.Color(isWarm ? "#f0b868" : "#dce8ff");
            mat.emissiveIntensity = 0;
            obj.material = mat;
            this.windowLights.push(mat);
          }
          return;
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat?.userData || seenGlowMats.has(mat)) continue;
          if (mat.userData.nightWindowGlow) {
            seenGlowMats.add(mat);
            this.facadeLights.push(mat);
          } else if (mat.userData.nightGlow) {
            seenGlowMats.add(mat);
            this.neonLights.push(mat);
          }
        }
      });
    }
    for (const mat of this.windowLights) {
      mat.emissiveIntensity = lampFactor * 0.65;
    }
    for (const mat of this.facadeLights) {
      mat.emissiveIntensity = lampFactor * 0.75;
    }
    // Neon tubes, sign faces and marquee bulbs. Flicker-flagged signs get
    // an occasional buzz/dip, everything else is steady.
    for (const mat of this.neonLights) {
      const glow = mat.userData.nightGlow;
      if (glow.flame) {
        mat.visible = fireFactor > 0;
        if (mat.visible) {
          glow.time.value = this.time;
          mat.color.setScalar(fireFactor * (2.8 + .2 * Math.sin(this.time * 9)));
        }
        continue;
      }
      let factor = 1;
      if (glow.flicker && lampFactor > 0.01) {
        const n = Math.sin(this.time * 47 + glow.seed) * Math.sin(this.time * 13.7 + glow.seed * 2.1);
        factor = (n > 0.93 ? 0.3 : n > 0.86 ? 0.65 : 1) * (0.96 + 0.04 * Math.sin(this.time * 90 + glow.seed));
      }
      mat.emissiveIntensity = (glow.dayBase ?? 0) * (1 - lampFactor) + lampFactor * glow.intensity * factor;
    }

    // A speed difference across a whole visit is not one frame of braking.
    const lightDt = dt + this.hiddenSeconds;
    this.hiddenSeconds = 0;
    // Cars.
    const seen = new Set();
    const sirenActive = wantedStars > 0;
    const activeSirenCandidates = [];
    const updateOne = (vehicle, kind) => {
      if (!vehicle) return;
      const key = vehicle.id || vehicle.group?.uuid;
      if (key) seen.add(key);
      const distToPlayer = player ? Math.hypot(vehicle.x - player.x, vehicle.z - player.z) : 0;
      const near = distToPlayer <= 85 || vehicle === activeVehicle;
      const entry = this._rigFor(vehicle, near);
      if (!entry) return;
      if (!near) {
        entry.rig.visible = false;
        if (entry.bodyRig) entry.bodyRig.visible = false;
        entry.sirenRig?.update(false, this.time);
        entry.prevSpeed = vehicle.speed || 0;
        return;
      }
      if (entry.sirenRig) {
        const copSirenOn = sirenActive && !vehicle.damage?.exploded;
        entry.sirenRig.update(copSirenOn, this.time, camera, lampFactor);
        if (copSirenOn && distToPlayer < 48) {
          activeSirenCandidates.push({ d: distToPlayer, sirenRig: entry.sirenRig });
        }
      }
      const speed = vehicle.speed || 0;
      const decel = lightDt === dt && dt > 0 ? (entry.prevSpeed - speed) / dt : 0;
      entry.prevSpeed = speed;

      let engineOn = false;
      let braking = false;
      let indicating = false;
      if (kind === VEHICLE_STATE.TRAFFIC) {
        engineOn = true;
        braking = decel > 1.1 && speed > 0.4;
      } else if (vehicle === activeVehicle) {
        engineOn = true;
        braking = Boolean(input?.brake) || (Boolean(input?.down) && speed > 0.5);
        indicating = Boolean(input?.left || input?.right) && Math.abs(speed) > 1;
      } else if (isNpcControlled(vehicle.id)) {
        engineOn = true;
        braking = decel > 1.1 && speed > 0.4;
      } else if (Math.abs(speed) > 0.6) {
        engineOn = true; // coasting after a bump / exit
        braking = decel > 2.2 && speed > 0.4;
      }
      this._updateCar(entry, vehicle, {
        dt: lightDt,
        headlightFactor,
        engineOn,
        braking,
        reversing: speed < -0.5,
        indicating,
      });
      // Billboard headlight/tail glows.
      if (camera && entry.rig.visible && !entry.tailGlow.isSprite) {
        _invYawQuat.setFromAxisAngle(_yAxis, -(vehicle.heading || 0));
        _localGlowQuat.multiplyQuaternions(_invYawQuat, camera.quaternion);
        for (const glow of entry.headGlows) glow.quaternion.copy(_localGlowQuat);
        entry.tailGlow.quaternion.copy(_localGlowQuat);
      }
    };
    for (const vehicle of vehicles) updateOne(vehicle, vehicle.netState);

    // Drop rigs for vehicles that left the world (recycled traffic).
    for (const [key, entry] of this.carRigs.entries()) {
      if (!seen.has(key)) entry.release();
    }

    // Keep all three slots at night. By day, reserve them for a pursuit
    // or any active police rig (including other players' responders).
    // Neither flash phase nor the 48 m assignment radius changes the count.
    let useSirens = this.nightSources.visible || sirenActive;
    for (const extra of extraSirenVehicles) {
      if (!extra?.sirenRig?.active) continue;
      useSirens = true;
      const d = player ? Math.hypot(extra.x - player.x, extra.z - player.z) : 0;
      if (d < 48) activeSirenCandidates.push({ d, sirenRig: extra.sirenRig });
    }
    this.sirenSources.visible = useSirens;
    activeSirenCandidates.sort((a, b) => a.d - b.d);
    for (let i = 0; i < this.sirenLights.length; i++) {
      const light = this.sirenLights[i];
      const candidate = activeSirenCandidates[i];
      if (candidate) {
        const { sirenRig } = candidate;
        sirenRig.getActiveLightWorldPos(this._sirenPos);
        light.position.copy(this._sirenPos);
        light.color.setHex(sirenRig.getActiveLightColorHex());
        light.intensity = sirenRig.getActiveLightStrength() * (10 + lampFactor * 20);
      } else {
        light.intensity = 0;
      }
    }

    // Driven car's real spotlight.
    if (activeVehicle && headlightFactor > 0.01 && !activeVehicle.damage?.exploded) {
      const heading = activeVehicle.heading || 0;
      const fx = Math.sin(heading);
      const fz = Math.cos(heading);
      const alt = activeVehicle.altitude || 0;
      this.headSpot.position.set(activeVehicle.x + fx * 1.2, alt + 0.85, activeVehicle.z + fz * 1.2);
      this.headSpotTarget.position.set(activeVehicle.x + fx * 17, 0, activeVehicle.z + fz * 17);
      this.headSpot.intensity = headlightFactor * 45;
    } else {
      this.headSpot.intensity = 0;
    }
  }
}
