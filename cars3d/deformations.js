import * as THREE from "three";
import { CAR_SPECS } from "./builders.js";
import { PROFILES } from "./show-models/profiles.js";
import { showroomLotFor } from "./showroom-layout.js";
import { createPixelMaterial, finalizePixelTexture, shadeHex } from "./textures.js";

/**
 * Default featured car for the quick crash-test button: Toyoda Corrala.
 */
export const DEFORMATION_PROTOTYPE_CAR_ID = "tanCompactSedan";

const WALL_GRAVITY = 22;
const HOOD_DENT_SPEED = 6.0;    // Stage 1: latched front-corner dent
const HOOD_AJAR_SPEED = 11.0;   // Stage 2: latch popped / cracked open
const HOOD_BUCKLE_SPEED = 17.0; // Stage 3: accordion V-fold + wind flutter
const HOOD_DETACH_SPEED = 9.0;  // Stage 4: only detaches after already Stage 3
const DOOR_LOOSE_IMPACT_SPEED = 4.8; // m/s: pops & loosens struck side door
const DOOR_DETACH_IMPACT_SPEED = 10.5; // m/s: tears struck side door off
const DOOR_SWING_MAX = 1.05;

// Non-car / cab-over / novelty vehicles that should NOT get a front hood rig
const EXCLUDED_LOTS = new Set(["bikes", "watercraft", "aircraft"]);
const EXCLUDED_CAR_IDS = new Set([
  "fireTruck",
  "cityBus",
  "kombi",
  "hippieBus",
  "iceCreamTruck",
  "garbageTruck",
  "conchTrain",
  "beachBuggy",
  "flintstoneCar",
  "airboat",
]);

// Rear- or mid-engined cars whose front hood covers a frunk (spare tire / cargo)
const FRUNK_CAR_IDS = new Set([
  "classicBeetle",
  "brasilia",
  "blueSportGT",
  "redWedgeSuper",
  "limeExotic",
  "orangeSupercar",
  "bugattiHypercar",
  "testarossaVice",
  "countachWing",
  "gt40Gulf",
  "deloreanTimeMachine",
  "cybertruck",
]);

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function sampleRows(rows, x) {
  const i = rows.findIndex((r) => r[0] >= x);
  if (i < 0) return rows[rows.length - 1];
  if (i === 0) return rows[0];
  const a = rows[i - 1];
  const b = rows[i];
  const t = (x - a[0]) / Math.max(1e-6, b[0] - a[0]);
  return a.map((v, j) => v + (b[j] - v) * t);
}

/**
 * Returns true if a vehicle is a normal-looking car/SUV/pickup/van eligible
 * for front hood deformation (skips bikes, boats, aircraft, tanks, buses, etc.).
 */
export function isHoodDeformableCar(entryOrId, category = null) {
  if (!entryOrId) return false;
  const carId = typeof entryOrId === "string" ? entryOrId : entryOrId.carId;
  if (!carId || EXCLUDED_CAR_IDS.has(carId)) return false;

  const cat = category ?? (typeof entryOrId === "object" ? entryOrId.category : null);
  const lot = showroomLotFor({ carId, category: cat });
  if (EXCLUDED_LOTS.has(lot)) return false;

  if (carId === "classicBeetle") return true;
  if (Object.hasOwn(PROFILES, carId)) return true;

  const spec = CAR_SPECS[carId];
  if (!spec?.profilePoints?.length) return false;
  return spec.profilePoints.some((p) => p.tag === "hood");
}

// Keep backward-compatible alias
export const isBeaterCar = isHoodDeformableCar;

// Shared materials for engine/frunk bays & hood undersides (reused across all cars)
let _sharedEngineMats = null;
function getSharedEngineMaterials() {
  if (!_sharedEngineMats) {
    _sharedEngineMats = {
      bay: createPixelMaterial("#14171d", {
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      block: createPixelMaterial("#6c7480"),
      valve: createPixelMaterial("#b84334"),
      radiator: createPixelMaterial("#2d333d"),
      battery: createPixelMaterial("#232830"),
      spareTire: createPixelMaterial("#1b1e25"),
      spareRim: createPixelMaterial("#b8c0ca"),
      under: createPixelMaterial("#2c2a27"),
    };
    for (const m of Object.values(_sharedEngineMats)) {
      m.userData.shared = true;
    }
  }
  return _sharedEngineMats;
}

function createBrickTexture() {
  const w = 128;
  const h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#b7b2a6";
  ctx.fillRect(0, 0, w, h);

  const brickW = 16;
  const brickH = 8;
  const mortar = 1;
  const shades = ["#a64636", "#963c2d", "#b4523f", "#8a3629", "#aa4a39"];

  for (let row = 0; row < h / brickH; row++) {
    const offset = (row % 2) * (brickW * 0.5);
    for (let col = -1; col <= w / brickW; col++) {
      const idx = Math.abs((row * 7 + col * 13) % shades.length);
      ctx.fillStyle = shades[idx];
      const bx = col * brickW + offset + mortar;
      const by = row * brickH + mortar;
      ctx.fillRect(bx, by, brickW - mortar * 2, brickH - mortar * 2);

      ctx.fillStyle = "rgba(255, 232, 210, 0.14)";
      ctx.fillRect(bx, by, brickW - mortar * 2, 1);
    }
  }

  const tex = finalizePixelTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Builds a simple rectangular brick wall placed on the test track for crash testing.
 * Returns { group, collider: { x, z, halfW, halfD }, dispose }.
 */
export function createCrashBrickWall({
  x = 181,
  z = 26.5,
  thickness = 1.6,
  width = 7.0,
  height = 2.4,
} = {}) {
  const group = new THREE.Group();
  group.name = "CrashTestBrickWall";
  group.position.set(x, 0, z);

  const brickTexSide = createBrickTexture();
  brickTexSide.repeat.set(width / 2.2, height / 1.1);
  const brickTexEnd = createBrickTexture();
  brickTexEnd.repeat.set(thickness / 2.2, height / 1.1);

  const sideMat = createPixelMaterial(brickTexSide);
  const endMat = createPixelMaterial(brickTexEnd);
  const capMat = createPixelMaterial("#9b968c");

  const wallMesh = new THREE.Mesh(
    new THREE.BoxGeometry(thickness, height, width),
    [sideMat, sideMat, capMat, capMat, endMat, endMat]
  );
  wallMesh.position.y = height * 0.5;
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  const capMesh = new THREE.Mesh(
    new THREE.BoxGeometry(thickness + 0.14, 0.14, width + 0.14),
    capMat
  );
  capMesh.position.y = height + 0.07;
  capMesh.castShadow = true;
  capMesh.receiveShadow = true;
  group.add(capMesh);

  const stripeMat = createPixelMaterial("#e8b931");
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.24, width - 0.12),
    stripeMat
  );
  stripe.position.set(-thickness * 0.5 - 0.02, 0.18, 0);
  group.add(stripe);

  return {
    group,
    collider: {
      x,
      z,
      halfW: thickness * 0.5,
      halfD: width * 0.5,
    },
    dispose() {
      wallMesh.geometry.dispose();
      capMesh.geometry.dispose();
      stripe.geometry.dispose();
      sideMat.dispose();
      endMat.dispose();
      capMat.dispose();
      stripeMat.dispose();
      brickTexSide.dispose();
      brickTexEnd.dispose();
    },
  };
}


/**
 * Bump-and-keep-going wall response (glancing bounce / wall slide): only
 * the into-wall part of the velocity is lost, scaled by how head-on the
 * hit is, and the heading deflects away from the wall. A shallow scrape
 * barely slows the car; a head-on hit keeps ~35% speed instead of
 * stopping or reversing. (nx, nz) is the wall normal pointing away from
 * the wall, back toward the car.
 */
export function applyWallBump(entry, nx, nz) {
  const fx = Math.sin(entry.heading);
  const fz = Math.cos(entry.heading);
  const approach = -((fx * nx + fz * nz) * entry.speed);
  const frontFactor = -(fx * nx + fz * nz);
  if (approach <= 0.25) return { approach, frontFactor };
  const fraction = Math.min(1, approach / Math.max(1, Math.abs(entry.speed)));
  entry.speed *= 1 - 0.65 * fraction;
  if (entry.speed > 0) {
    // Reflect the nose direction off the wall, blended by hit angle so
    // glancing hits slide along instead of snapping around.
    const dot = fx * nx + fz * nz;
    const reflected = Math.atan2(fx - 2 * dot * nx, fz - 2 * dot * nz);
    let delta = (reflected - entry.heading) % (Math.PI * 2);
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    entry.heading += delta * 0.55 * fraction;
  }
  return { approach, frontFactor };
}

/**
 * Resolves 2D circle-vs-AABB collision between a studio car entry and the brick wall.
 * Returns { collided, impactSpeed, nx, nz, frontFactor }.
 */
export function resolveWallCollision(entry, collider) {
  if (!entry || !collider) {
    return { collided: false, impactSpeed: 0, nx: 0, nz: 0, frontFactor: 0 };
  }

  const radius = entry.spec?.radius ?? Math.max(1.25, Math.min(2.0, (entry.meta?.length ?? 3.2) * 0.44));
  const minX = collider.x - collider.halfW;
  const maxX = collider.x + collider.halfW;
  const minZ = collider.z - collider.halfD;
  const maxZ = collider.z + collider.halfD;

  const closestX = clamp(entry.x, minX, maxX);
  const closestZ = clamp(entry.z, minZ, maxZ);
  const dx = entry.x - closestX;
  const dz = entry.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { collided: false, impactSpeed: 0, nx: 0, nz: 0, frontFactor: 0 };
  }

  let nx = -1;
  let nz = 0;
  let depth = radius;
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    nz = dz / dist;
    depth = radius - dist;
  } else {
    const penL = entry.x - minX;
    const penR = maxX - entry.x;
    const penT = entry.z - minZ;
    const penB = maxZ - entry.z;
    const m = Math.min(penL, penR, penT, penB);
    if (m === penL) { nx = -1; nz = 0; depth = penL + radius; }
    else if (m === penR) { nx = 1; nz = 0; depth = penR + radius; }
    else if (m === penT) { nx = 0; nz = -1; depth = penT + radius; }
    else { nx = 0; nz = 1; depth = penB + radius; }
  }

  entry.x += nx * (depth + 0.02);
  entry.z += nz * (depth + 0.02);

  const { approach, frontFactor } = applyWallBump(entry, nx, nz);
  if (approach > 0.25) {
    return {
      collided: true,
      impactSpeed: approach,
      nx,
      nz,
      frontFactor,
    };
  }
  return { collided: false, impactSpeed: 0, nx: 0, nz: 0, frontFactor };
}

/**
 * Extracts hood geometry metrics automatically from:
 *   1) PROFILES[carId] when the car uses a high-poly closeup show-model,
 *   2) custom preset for classicBeetle, or
 *   3) CAR_SPECS[carId] hood profile points for all standard extruded cars.
 */
function resolveHoodMetrics(entry) {
  const carId = entry.carId;
  const isFrunk = FRUNK_CAR_IDS.has(carId);

  // 1. Show-model closeups (visible bodyGroup is entry.detailed.bodyGroup)
  if (entry.detailed?.bodyGroup && Object.hasOwn(PROFILES, carId)) {
    const p = PROFILES[carId];
    const rearX = p.cab[p.cab.length - 1][0] + 0.02;
    const frontX = p.stations[p.stations.length - 1][0] - 0.06;
    if (frontX - rearX >= 0.3) {
      const rearS = sampleRows(p.stations, rearX);
      const frontS = sampleRows(p.stations, frontX);
      const rearY = rearS[3] + 0.014;
      const frontY = frontS[3] + 0.014;
      const rearW = Math.max(0.72, rearS[1] * 2 * 0.72);
      const frontW = Math.max(0.62, frontS[1] * 2 * 0.72);
      return {
        targetBodyGroup: entry.detailed.bodyGroup,
        rearX,
        frontX,
        rearY,
        frontY,
        rearW,
        frontW,
        crown: 0.024,
        bodyColor: entry.colorHex || p.paint,
        isFrunk,
        isShowModel: true,
        flushStockHood: true,
        sampleDeckY: (x) => sampleRows(p.stations, x)[3] + 0.014,
      };
    }
  }

  // 2. Special beater: Folkswagen Bug
  if (carId === "classicBeetle") {
    return {
      targetBodyGroup: entry.bodyGroup,
      rearX: 0.64,
      frontX: 1.38,
      rearY: 0.75,
      frontY: 0.505,
      rearW: 0.88,
      frontW: 0.64,
      crown: 0.055,
      bodyColor: entry.colorHex || "#5ca9b8",
      isFrunk: true,
      isShowModel: false,
      sampleDeckY: null,
    };
  }

  // 3. Standard CAR_SPECS extruded cars
  const spec = CAR_SPECS[carId];
  const pts = spec?.profilePoints;
  if (!spec || !pts?.length) return null;

  let firstIdx = -1;
  let lastIdx = -1;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].tag === "hood") {
      if (firstIdx < 0) firstIdx = i;
      lastIdx = i;
    }
  }
  if (firstIdx < 0) return null;

  const frontPt = pts[firstIdx];
  const rearPt = pts[(lastIdx + 1) % pts.length];
  const spanX = frontPt.x - rearPt.x;
  if (spanX < 0.35) return null;

  const noseTaper = spec.shaping?.noseTaper ?? 0.055;
  const hoodCrown = spec.shaping?.hoodCrown ?? 0.018;
  const rearW = Math.max(0.75, spec.width * 0.84);
  const frontW = Math.max(0.65, rearW * (1 - noseTaper * 0.85));

  return {
    targetBodyGroup: entry.bodyGroup,
    rearX: rearPt.x + 0.015,
    frontX: frontPt.x - 0.02,
    rearY: rearPt.y + 0.008,
    frontY: frontPt.y + 0.012,
    rearW,
    frontW,
    crown: spec.features?.flushStockHood ? hoodCrown : Math.max(0.014, hoodCrown),
    bodyColor: entry.colorHex || spec.palette?.body || "#b8b8b8",
    isFrunk,
    isShowModel: false,
    flushStockHood: spec.features?.flushStockHood === true,
    sampleDeckY: null,
  };
}

/**
 * Builds the engine/frunk bay + subdivided deformable/detachable hood panel
 * in bodyGroup local space (+X forward, +Y up, Z width).
 */
function buildCarHoodRig(metrics) {
  const {
    targetBodyGroup,
    rearX,
    frontX,
    rearY,
    frontY,
    rearW,
    frontW,
    crown,
    bodyColor,
    isFrunk,
    isShowModel,
    flushStockHood = false,
    sampleDeckY,
  } = metrics;

  const hoodLen = frontX - rearX;
  const slopeAngle = Math.atan2(frontY - rearY, hoodLen);
  const panelLen = Math.hypot(hoodLen, rearY - frontY);
  const mats = getSharedEngineMaterials();

  // 1. Dark recessed engine bay (or frunk w/ spare tire on rear/mid-engined cars)
  const engineBay = new THREE.Group();
  engineBay.name = "EngineBay";
  engineBay.position.set(rearX, rearY - 0.006, 0);
  engineBay.rotation.z = slopeAngle;

  const bayW = Math.min(rearW, frontW) - 0.06;
  const bayFloor = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.2, panelLen - 0.04), 0.024, bayW),
    mats.bay
  );
  bayFloor.position.set(panelLen * 0.5, 0, 0);
  bayFloor.renderOrder = 1;
  engineBay.add(bayFloor);

  if (isFrunk) {
    const spareR = Math.min(0.22, panelLen * 0.34, bayW * 0.36);
    const spare = new THREE.Mesh(
      new THREE.CylinderGeometry(spareR, spareR, 0.07, 10),
      mats.spareTire
    );
    spare.position.set(panelLen * 0.54, 0.036, 0);
    engineBay.add(spare);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(spareR * 0.52, spareR * 0.52, 0.076, 8),
      mats.spareRim
    );
    rim.position.set(panelLen * 0.54, 0.036, 0);
    engineBay.add(rim);
  } else {
    const blockLen = Math.min(0.36, panelLen * 0.45);
    const blockW = Math.min(0.38, bayW * 0.42);
    const engineBlock = new THREE.Mesh(
      new THREE.BoxGeometry(blockLen, 0.078, blockW),
      mats.block
    );
    engineBlock.position.set(panelLen * 0.44, 0.035, 0);
    engineBay.add(engineBlock);

    const valveCover = new THREE.Mesh(
      new THREE.BoxGeometry(blockLen * 0.82, 0.038, blockW * 0.58),
      mats.valve
    );
    valveCover.position.set(panelLen * 0.44, 0.08, 0);
    engineBay.add(valveCover);

    const radiator = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.058, bayW * 0.78),
      mats.radiator
    );
    radiator.position.set(panelLen * 0.86, 0.024, 0);
    engineBay.add(radiator);

    const battery = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.056, 0.13),
      mats.battery
    );
    battery.position.set(panelLen * 0.36, 0.028, bayW * 0.34);
    engineBay.add(battery);
  }

  engineBay.visible = false;
  targetBodyGroup.add(engineBay);

  // 2. Subdivided hood panel pivoted at rear cowl edge
  const hoodPivot = new THREE.Group();
  hoodPivot.name = "DeformableHoodPivot";
  hoodPivot.position.set(rearX, rearY + 0.014, 0);
  hoodPivot.rotation.z = slopeAngle;

  const segX = 4;
  const segZ = 4;
  const hoodGeo = new THREE.BoxGeometry(panelLen, 0.03, rearW, segX, 1, segZ);
  hoodGeo.translate(panelLen * 0.5, 0.015, 0);

  const cosS = Math.cos(slopeAngle);
  const pos = hoodGeo.attributes.position;
  const restPositions = new Float32Array(pos.array.length);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const tX = clamp(x / panelLen, 0, 1);
    const halfWScale = 1 - (1 - frontW / rearW) * tX;
    z *= halfWScale;
    const uZ = clamp(z / (rearW * 0.5), -1, 1);
    let lift = Math.max(0, 1 - uZ * uZ) * crown;
    if (sampleDeckY) {
      // Follow curved nose stations on show-models so the hood hugs the bodywork
      const worldX = rearX + x * cosS;
      const linearY = rearY + (frontY - rearY) * tX;
      lift += clamp(sampleDeckY(worldX) - linearY, -0.02, 0.08);
    }
    y += lift;
    pos.setXYZ(i, x, y, z);
    restPositions[i * 3] = x;
    restPositions[i * 3 + 1] = y;
    restPositions[i * 3 + 2] = z;
  }
  hoodGeo.computeVertexNormals();

  const topMat = isShowModel
    ? new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.32, metalness: 0.2 })
    : createPixelMaterial(bodyColor);
  const edgeMat = createPixelMaterial(shadeHex(bodyColor, -0.1));
  const hoodMesh = new THREE.Mesh(
    hoodGeo,
    [edgeMat, edgeMat, topMat, mats.under, edgeMat, edgeMat]
  );
  hoodMesh.name = "HoodPanel";
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  hoodPivot.add(hoodMesh);

  // Flush body shells already have their stock hood. Reveal the separate
  // panel only when an impact dents, opens or detaches it.
  if (flushStockHood) hoodPivot.visible = false;

  targetBodyGroup.add(hoodPivot);

  return {
    targetBodyGroup,
    engineBay,
    hoodPivot,
    hoodMesh,
    hoodGeo,
    restPositions,
    panelLen,
    rearX,
    rearY,
    slopeAngle,
    flushStockHood,
    dispose() {
      // These geometry/material allocations are owned by this deformation,
      // not the vehicle model. Detach before the model's own disposal walk.
      engineBay.removeFromParent();
      hoodPivot.removeFromParent();
      engineBay.traverse((obj) => {
        if (obj.isMesh) obj.geometry?.dispose();
      });
      hoodGeo.dispose();
      topMat.dispose();
      edgeMat.dispose();
    },
  };
}

/**
 * Applies a center-fold V-buckle deformation to the hood vertices (0 = flat, 1 = heavily buckled).
 */
function applyHoodBuckle(rig, amount, skewZ = 0) {
  const pos = rig.hoodGeo.attributes.position;
  const rest = rig.restPositions;
  const len = rig.panelLen;

  for (let i = 0; i < pos.count; i++) {
    const rx = rest[i * 3];
    const ry = rest[i * 3 + 1];
    const rz = rest[i * 3 + 2];
    const t = clamp(rx / len, 0, 1);

    const arch = Math.sin(t * Math.PI) * Math.min(0.16, len * 0.2) * amount;
    const compressX = -t * Math.min(0.11, len * 0.13) * amount;
    const twistY = rz * skewZ * t * 0.08 * amount;

    pos.setXYZ(i, rx + compressX, ry + arch + twistY, rz);
  }
  pos.needsUpdate = true;
  rig.hoodGeo.computeVertexNormals();
}

/**
 * Attaches a modular deformation controller (hood + side doors) to any eligible car.
 */
export function attachVehicleDeformation(entry, scene) {
  if (!entry || !entry.bodyGroup) return null;

  const hasHood = isHoodDeformableCar(entry);
  const metrics = hasHood ? resolveHoodMetrics(entry) : null;
  const rig = metrics ? buildCarHoodRig(metrics) : null;

  const doorList = entry.detailed?.doors?.length
    ? entry.detailed.doors
    : (entry.doors || []);

  if (!rig && doorList.length === 0) return null;

  const doorStates = doorList.map((door) => ({
    door,
    originalParent: door.group.parent,
    restPos: door.group.position.clone(),
    restRot: door.group.rotation.clone(),
    status: "intact", // "intact" | "loose" | "detached"
    angle: 0,
    targetAngle: 0,
    angVel: 0,
    cooldown: 0,
    flyingVel: new THREE.Vector3(),
    flyingAngVel: new THREE.Vector3(),
    bounces: 0,
    resting: false,
  }));

  const state = {
    hoodStatus: "intact", // "intact" | "buckled" | "detached"
    buckleAmount: 0,
    buckleSkew: 0,
    hingeAngle: 0,
    hingeTarget: 0,
    hingeVel: 0,
    lastImpactSpeed: 0,
    impactCooldown: 0,
    flyingVel: new THREE.Vector3(),
    flyingAngVel: new THREE.Vector3(),
    bounces: 0,
    resting: false,
  };

  let disposed = false;
  function reset() {
    if (disposed) return;
    if (rig) {
      if (rig.hoodPivot.parent !== rig.targetBodyGroup) {
        rig.hoodPivot.removeFromParent();
        rig.targetBodyGroup.add(rig.hoodPivot);
      }
      rig.hoodPivot.position.set(rig.rearX, rig.rearY + 0.014, 0);
      rig.hoodPivot.rotation.set(0, 0, rig.slopeAngle);
      rig.hoodPivot.scale.set(1, 1, 1);
      rig.hoodPivot.visible = !rig.flushStockHood;
      rig.engineBay.visible = false;
      applyHoodBuckle(rig, 0, 0);
    }

    for (const ds of doorStates) {
      if (ds.originalParent && ds.door.group.parent !== ds.originalParent) {
        ds.door.group.removeFromParent();
        ds.originalParent.add(ds.door.group);
      }
      ds.door.group.position.copy(ds.restPos);
      ds.door.group.rotation.copy(ds.restRot);
      ds.door.group.scale.set(1, 1, 1);
      ds.door.group.visible = false;
      if (ds.door.doorway) ds.door.doorway.visible = false;
      ds.door.open = 0;
      ds.door.target = 0;
      ds.door.damageStatus = "intact";
      ds.status = "intact";
      ds.angle = 0;
      ds.targetAngle = 0;
      ds.angVel = 0;
      ds.cooldown = 0;
      ds.flyingVel.set(0, 0, 0);
      ds.flyingAngVel.set(0, 0, 0);
      ds.bounces = 0;
      ds.resting = false;
    }

    state.hoodStatus = "intact";
    state.buckleAmount = 0;
    state.buckleSkew = 0;
    state.hingeAngle = 0;
    state.hingeTarget = 0;
    state.hingeVel = 0;
    state.lastImpactSpeed = 0;
    state.impactCooldown = 0;
    state.flyingVel.set(0, 0, 0);
    state.flyingAngVel.set(0, 0, 0);
    state.bounces = 0;
    state.resting = false;
  }

  function detachDoor(ds, impactSpeed, nx, nz) {
    if (ds.status === "detached") return;
    ds.status = "detached";
    ds.door.damageStatus = "detached";
    ds.door.group.visible = true;
    if (ds.door.doorway) ds.door.doorway.visible = true;

    entry.group.updateMatrixWorld(true);
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();
    ds.door.group.matrixWorld.decompose(worldPos, worldQuat, worldScale);

    ds.door.group.removeFromParent();
    scene.add(ds.door.group);
    ds.door.group.position.copy(worldPos);
    ds.door.group.quaternion.copy(worldQuat);
    ds.door.group.scale.copy(worldScale);

    const launch = clamp(impactSpeed * 0.42, 3.8, 10.5);
    const tx = -nz;
    const tz = nx;
    const kick = (Math.random() - 0.5) * 3.2;

    ds.flyingVel.set(
      nx * launch * 0.65 + tx * kick,
      3.8 + clamp(impactSpeed * 0.2, 1.2, 4.2),
      nz * launch * 0.65 + tz * kick
    );
    ds.flyingAngVel.set(
      (Math.random() - 0.5) * 6.5,
      (Math.random() - 0.5) * 8.0,
      (Math.random() - 0.5) * 6.5
    );
    ds.bounces = 0;
    ds.resting = false;
  }

  function detachHood(impactSpeed, nx, nz) {
    if (!rig || state.hoodStatus === "detached") return;
    state.hoodStatus = "detached";
    state.buckleAmount = Math.max(state.buckleAmount, 0.85);
    applyHoodBuckle(rig, state.buckleAmount, state.buckleSkew);
    rig.hoodPivot.visible = true;
    rig.engineBay.visible = true;

    entry.group.updateMatrixWorld(true);
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();
    rig.hoodPivot.matrixWorld.decompose(worldPos, worldQuat, worldScale);

    rig.hoodPivot.removeFromParent();
    scene.add(rig.hoodPivot);
    rig.hoodPivot.position.copy(worldPos);
    rig.hoodPivot.quaternion.copy(worldQuat);
    rig.hoodPivot.scale.copy(worldScale);

    const launchPower = clamp(impactSpeed * 0.48, 4.5, 11.5);
    const sideKick = (Math.random() - 0.5) * 3.8;
    const tx = -nz;
    const tz = nx;

    state.flyingVel.set(
      nx * launchPower * 0.55 + tx * sideKick,
      4.6 + clamp(impactSpeed * 0.24, 1.5, 5.0),
      nz * launchPower * 0.55 + tz * sideKick
    );

    state.flyingAngVel.set(
      (Math.random() - 0.5) * 5.0,
      (Math.random() - 0.5) * 6.5,
      6.0 + Math.random() * 4.5
    );
    state.bounces = 0;
    state.resting = false;
  }

  function onImpact(impactSpeed, { nx = -1, nz = 0, frontFactor = 1, forceDetach = false } = {}) {
    if (disposed) return null;
    state.lastImpactSpeed = impactSpeed;
    let changed = false;

    const h = entry.heading || 0;
    // Left/driver vector in world XZ (+X in DrivableVehicle local space)
    const lx = Math.cos(h);
    const lz = -Math.sin(h);
    // Outward impact normal pointing toward the car: negative dot => hit on driver side (-1)
    const sideDot = nx * lx + nz * lz;

    // 1. Frontal / front-quarter impact -> 4-stage progressive hood damage
    //    intact -> dented -> ajar -> buckled -> detached (never flies off on 1st hit!)
    if (rig && (forceDetach || (state.impactCooldown <= 0 && frontFactor >= 0.25 && impactSpeed >= HOOD_DENT_SPEED))) {
      state.impactCooldown = 0.3;
      const prev = state.hoodStatus;

      // Directional left/right corner skew based on actual impact normal
      const cornerBias = Math.abs(sideDot) > 0.12 ? clamp(sideDot * 1.4, -1.2, 1.2) : (Math.random() - 0.5) * 0.7;

      if (forceDetach) {
        state.buckleSkew = cornerBias;
        detachHood(Math.max(14, impactSpeed), nx, nz);
      } else if (state.hoodStatus === "intact") {
        state.buckleSkew = cornerBias;
        if (impactSpeed >= HOOD_BUCKLE_SPEED) {
          state.hoodStatus = "buckled";
          state.buckleAmount = 0.88;
          state.hingeTarget = 0.42;
          state.hingeVel = 5.2;
          rig.hoodPivot.visible = true;
          rig.engineBay.visible = true;
          applyHoodBuckle(rig, state.buckleAmount, state.buckleSkew);
        } else if (impactSpeed >= HOOD_AJAR_SPEED) {
          state.hoodStatus = "ajar";
          state.buckleAmount = 0.56;
          state.hingeTarget = 0.16;
          state.hingeVel = 3.0;
          rig.hoodPivot.visible = true;
          rig.engineBay.visible = true;
          applyHoodBuckle(rig, state.buckleAmount, state.buckleSkew);
        } else {
          state.hoodStatus = "dented";
          state.buckleAmount = clamp(0.26 + (impactSpeed - HOOD_DENT_SPEED) * 0.025, 0.26, 0.40);
          state.hingeTarget = 0;
          state.hingeVel = 0;
          rig.hoodPivot.visible = true;
          rig.engineBay.visible = false;
          applyHoodBuckle(rig, state.buckleAmount, state.buckleSkew);
        }
      } else if (state.hoodStatus === "dented") {
        state.buckleSkew = clamp(state.buckleSkew * 0.6 + cornerBias * 0.6, -1.3, 1.3);
        if (impactSpeed >= HOOD_BUCKLE_SPEED) {
          state.hoodStatus = "buckled";
          state.buckleAmount = 0.90;
          state.hingeTarget = 0.44;
          state.hingeVel = 5.2;
          rig.engineBay.visible = true;
          applyHoodBuckle(rig, state.buckleAmount, state.buckleSkew);
        } else {
          state.hoodStatus = "ajar";
          state.buckleAmount = 0.58;
          state.hingeTarget = 0.17;
          state.hingeVel = 3.2;
          rig.engineBay.visible = true;
          applyHoodBuckle(rig, state.buckleAmount, state.buckleSkew);
        }
      } else if (state.hoodStatus === "ajar") {
        state.hoodStatus = "buckled";
        state.buckleAmount = 0.92;
        state.hingeTarget = 0.46;
        state.hingeVel = 5.5;
        rig.engineBay.visible = true;
        applyHoodBuckle(rig, state.buckleAmount, state.buckleSkew);
      } else if (state.hoodStatus === "buckled") {
        if (impactSpeed >= HOOD_DETACH_SPEED) {
          detachHood(impactSpeed, nx, nz);
        } else {
          state.hingeVel += 4.0;
        }
      }

      if (prev !== state.hoodStatus) changed = true;
    }

    // 2. Side / quarter impact -> knock struck side door loose or tear it off
    if (doorStates.length > 0 && impactSpeed >= DOOR_LOOSE_IMPACT_SPEED) {
      if (Math.abs(sideDot) >= 0.25) {
        const hitSide = sideDot < 0 ? -1 : 1;
        const ds = doorStates.find((d) => d.door.side === hitSide);
        if (ds && ds.cooldown <= 0 && ds.status !== "detached") {
          ds.cooldown = 0.3;
          const prevDoor = ds.status;
          if (ds.status === "intact") {
            if (impactSpeed >= DOOR_DETACH_IMPACT_SPEED) {
              detachDoor(ds, impactSpeed, nx, nz);
            } else {
              ds.status = "loose";
              ds.door.damageStatus = "loose";
              ds.targetAngle = 0.28 + clamp((impactSpeed - DOOR_LOOSE_IMPACT_SPEED) / 10, 0, 0.35);
              ds.angVel = 4.8;
              ds.door.group.visible = true;
              if (ds.door.doorway) ds.door.doorway.visible = true;
            }
          } else if (ds.status === "loose") {
            if (impactSpeed >= DOOR_LOOSE_IMPACT_SPEED * 1.15) {
              detachDoor(ds, impactSpeed, nx, nz);
            } else {
              ds.angVel += 4.0;
            }
          }
          if (prevDoor !== ds.status) changed = true;
        }
      }
    }

    return { changed, status: state.hoodStatus };
  }

  function update(dt) {
    if (disposed) return;
    if (state.impactCooldown > 0) {
      state.impactCooldown = Math.max(0, state.impactCooldown - dt);
    }

    if (rig && (state.hoodStatus === "ajar" || state.hoodStatus === "buckled")) {
      const isBuckled = state.hoodStatus === "buckled";
      const spd = Math.abs(entry.speed || 0);
      const speedLift = isBuckled
        ? clamp(spd / 24, 0, 1) * 0.34
        : clamp(spd / 28, 0, 1) * 0.06;
      const flutter = spd > 2
        ? Math.sin(performance.now() * (isBuckled ? 0.022 : 0.018)) * (isBuckled ? 0.045 : 0.014) * clamp(spd / 14, 0, 1)
        : 0;
      const target = state.hingeTarget + speedLift + flutter;
      const accel = (target - state.hingeAngle) * 58 - state.hingeVel * 6.5;
      state.hingeVel += accel * dt;
      state.hingeAngle = clamp(state.hingeAngle + state.hingeVel * dt, 0.04, isBuckled ? 1.05 : 0.32);
      rig.hoodPivot.rotation.z = rig.slopeAngle + state.hingeAngle;
    } else if (rig && state.hoodStatus === "detached" && !state.resting) {
      state.flyingVel.y -= WALL_GRAVITY * dt;
      rig.hoodPivot.position.addScaledVector(state.flyingVel, dt);
      rig.hoodPivot.rotation.x += state.flyingAngVel.x * dt;
      rig.hoodPivot.rotation.y += state.flyingAngVel.y * dt;
      rig.hoodPivot.rotation.z += state.flyingAngVel.z * dt;

      const groundFloor = 0.05;
      if (rig.hoodPivot.position.y <= groundFloor) {
        rig.hoodPivot.position.y = groundFloor;
        if (Math.abs(state.flyingVel.y) > 1.2 && state.bounces < 3) {
          state.flyingVel.y = -state.flyingVel.y * 0.38;
          state.flyingVel.x *= 0.68;
          state.flyingVel.z *= 0.68;
          state.flyingAngVel.multiplyScalar(0.55);
          state.bounces++;
        } else {
          state.flyingVel.y = 0;
          state.flyingVel.x *= Math.max(0, 1 - dt * 5.5);
          state.flyingVel.z *= Math.max(0, 1 - dt * 5.5);
          state.flyingAngVel.multiplyScalar(Math.max(0, 1 - dt * 7.5));
          rig.hoodPivot.rotation.x += (0 - rig.hoodPivot.rotation.x) * Math.min(1, dt * 8);
          rig.hoodPivot.rotation.z += (0 - rig.hoodPivot.rotation.z) * Math.min(1, dt * 8);
          if (state.flyingVel.lengthSq() < 0.01 && state.flyingAngVel.lengthSq() < 0.02) {
            state.resting = true;
          }
        }
      }
    }

    // Update loose / detached side doors
    for (let i = 0; i < doorStates.length; i++) {
      const ds = doorStates[i];
      if (ds.cooldown > 0) ds.cooldown = Math.max(0, ds.cooldown - dt);

      if (ds.status === "loose") {
        // Loose door swings/flaps with car speed & braking
        const spd = Math.abs(entry.speed || 0);
        const flap = spd > 1.5
          ? Math.sin(performance.now() * 0.016 + i * 2) * 0.14 * clamp(spd / 12, 0, 1)
          : 0;
        const target = ds.targetAngle + clamp(spd / 28, 0, 0.25) + flap;
        const accel = (target - ds.angle) * 34 - ds.angVel * 4.2;
        ds.angVel += accel * dt;
        ds.angle = clamp(ds.angle + ds.angVel * dt, 0.08, DOOR_SWING_MAX);
        ds.door.group.rotation.y = ds.door.side * ds.angle;
        ds.door.group.visible = true;
        if (ds.door.doorway) ds.door.doorway.visible = true;
      } else if (ds.status === "detached" && !ds.resting) {
        ds.flyingVel.y -= WALL_GRAVITY * dt;
        ds.door.group.position.addScaledVector(ds.flyingVel, dt);
        ds.door.group.rotation.x += ds.flyingAngVel.x * dt;
        ds.door.group.rotation.y += ds.flyingAngVel.y * dt;
        ds.door.group.rotation.z += ds.flyingAngVel.z * dt;

        const floorY = 0.06;
        if (ds.door.group.position.y <= floorY) {
          ds.door.group.position.y = floorY;
          if (Math.abs(ds.flyingVel.y) > 1.2 && ds.bounces < 3) {
            ds.flyingVel.y = -ds.flyingVel.y * 0.36;
            ds.flyingVel.x *= 0.66;
            ds.flyingVel.z *= 0.66;
            ds.flyingAngVel.multiplyScalar(0.55);
            ds.bounces++;
          } else {
            ds.flyingVel.y = 0;
            ds.flyingVel.x *= Math.max(0, 1 - dt * 5.5);
            ds.flyingVel.z *= Math.max(0, 1 - dt * 5.5);
            ds.flyingAngVel.multiplyScalar(Math.max(0, 1 - dt * 7.5));
            if (ds.flyingVel.lengthSq() < 0.01 && ds.flyingAngVel.lengthSq() < 0.02) {
              ds.resting = true;
            }
          }
        }
      }
    }
  }

  return {
    carId: entry.carId,
    onImpact,
    update,
    reset,
    getState() {
      const looseDoors = doorStates.filter((d) => d.status === "loose").length;
      const detachedDoors = doorStates.filter((d) => d.status === "detached").length;
      return {
        hoodStatus: state.hoodStatus,
        looseDoors,
        detachedDoors,
        lastImpactSpeed: state.lastImpactSpeed,
      };
    },
    dispose() {
      if (disposed) return;
      // Rejoin detached model-owned doors before their owner's traversal;
      // remove the separately owned hood/bay before disposing their buffers.
      reset();
      disposed = true;
      rig?.dispose();
    },
  };
}
