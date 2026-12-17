import * as THREE from "three";
import { CAR_SPECS } from "./builders.js";
import { showroomLotFor } from "./showroom-layout.js";
import { createPixelMaterial, finalizePixelTexture, shadeHex } from "./textures.js";

/**
 * Default featured beater for quick crash-test button: Toyoda Corrala.
 */
export const DEFORMATION_PROTOTYPE_CAR_ID = "tanCompactSedan";

const WALL_GRAVITY = 22;
const BUCKLE_IMPACT_SPEED = 5.0; // m/s: pops & buckles the hood
const DETACH_IMPACT_SPEED = 11.5; // m/s: tears the hood off and sends it flying

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Returns true if a vehicle entry belongs to the Economy & Beaters lot.
 */
export function isBeaterCar(entryOrId, category = null) {
  if (!entryOrId) return false;
  const carId = typeof entryOrId === "string" ? entryOrId : entryOrId.carId;
  const cat = category ?? (typeof entryOrId === "object" ? entryOrId.category : null);
  return showroomLotFor({ carId, category: cat }) === "economy";
}

// Shared materials for engine bays & hood undersides (reused across all beaters)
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

  const fx = Math.sin(entry.heading);
  const fz = Math.cos(entry.heading);
  const vx = fx * entry.speed;
  const vz = fz * entry.speed;

  const approach = -(vx * nx + vz * nz);
  const frontFactor = -(fx * nx + fz * nz);

  if (approach > 0.25) {
    const rebound = Math.min(4.5, approach * 0.28);
    entry.speed = frontFactor >= 0 ? -rebound : rebound;
    return {
      collided: true,
      impactSpeed: approach,
      nx,
      nz,
      frontFactor,
    };
  }

  entry.speed *= 0.4;
  return { collided: false, impactSpeed: 0, nx: 0, nz: 0, frontFactor };
}

/**
 * Extracts hood geometry dimensions automatically from CAR_SPECS[carId]
 * (or custom fallback for special beaters like classicBeetle).
 */
function resolveHoodMetrics(entry) {
  const carId = entry.carId;

  if (carId === "classicBeetle") {
    return {
      rearX: 0.64,
      frontX: 1.38,
      rearY: 0.75,
      frontY: 0.505,
      rearW: 0.88,
      frontW: 0.64,
      crown: 0.055,
      bodyColor: entry.colorHex || "#5ca9b8",
      isFrunk: true,
    };
  }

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
  if (spanX < 0.25) return null;

  const noseTaper = spec.shaping?.noseTaper ?? 0.055;
  const hoodCrown = spec.shaping?.hoodCrown ?? 0.018;
  const rearW = Math.max(0.75, spec.width * 0.84);
  const frontW = Math.max(0.65, rearW * (1 - noseTaper * 0.85));

  return {
    rearX: rearPt.x + 0.015,
    frontX: frontPt.x - 0.02,
    rearY: rearPt.y + 0.008,
    frontY: frontPt.y + 0.012,
    rearW,
    frontW,
    crown: Math.max(0.014, hoodCrown),
    bodyColor: entry.colorHex || spec.palette?.body || "#b8b8b8",
    isFrunk: carId === "brasilia", // VW Brasília & Beetle are rear-engined!
  };
}

/**
 * Builds the engine/frunk bay + subdivided deformable/detachable hood panel
 * in bodyGroup local space (+X forward, +Y up, Z width).
 */
function buildBeaterHoodRig(bodyGroup, metrics) {
  const { rearX, frontX, rearY, frontY, rearW, frontW, crown, bodyColor, isFrunk } = metrics;
  const hoodLen = frontX - rearX;
  const slopeAngle = Math.atan2(frontY - rearY, hoodLen);
  const panelLen = Math.hypot(hoodLen, rearY - frontY);
  const mats = getSharedEngineMaterials();

  // 1. Dark recessed engine bay (or frunk w/ spare tire on rear-engined VWs)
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
    // Spare tire lying inside front trunk (Beetle / Brasília)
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
    // Stylized low-poly engine block + valve cover + radiator + battery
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
  bodyGroup.add(engineBay);

  // 2. Subdivided hood panel pivoted at rear cowl edge
  const hoodPivot = new THREE.Group();
  hoodPivot.name = "DeformableHoodPivot";
  hoodPivot.position.set(rearX, rearY + 0.014, 0);
  hoodPivot.rotation.z = slopeAngle;

  const segX = 4;
  const segZ = 4;
  const hoodGeo = new THREE.BoxGeometry(panelLen, 0.03, rearW, segX, 1, segZ);
  hoodGeo.translate(panelLen * 0.5, 0.015, 0);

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
    y += Math.max(0, 1 - uZ * uZ) * crown;
    pos.setXYZ(i, x, y, z);
    restPositions[i * 3] = x;
    restPositions[i * 3 + 1] = y;
    restPositions[i * 3 + 2] = z;
  }
  hoodGeo.computeVertexNormals();

  const topMat = createPixelMaterial(bodyColor);
  const edgeMat = createPixelMaterial(shadeHex(bodyColor, -0.1));
  const hoodMesh = new THREE.Mesh(
    hoodGeo,
    [edgeMat, edgeMat, topMat, mats.under, edgeMat, edgeMat]
  );
  hoodMesh.name = "HoodPanel";
  hoodMesh.castShadow = true;
  hoodMesh.receiveShadow = true;
  hoodPivot.add(hoodMesh);

  bodyGroup.add(hoodPivot);

  return {
    engineBay,
    hoodPivot,
    hoodMesh,
    hoodGeo,
    restPositions,
    panelLen,
    rearX,
    rearY,
    slopeAngle,
    dispose() {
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
 * Attaches a modular hood deformation controller to any Economy & Beaters car.
 */
export function attachVehicleDeformation(entry, scene) {
  if (!entry || !entry.bodyGroup || !isBeaterCar(entry)) {
    return null;
  }

  const metrics = resolveHoodMetrics(entry);
  if (!metrics) return null;

  const rig = buildBeaterHoodRig(entry.bodyGroup, metrics);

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

  function reset() {
    if (rig.hoodPivot.parent !== entry.bodyGroup) {
      rig.hoodPivot.removeFromParent();
      entry.bodyGroup.add(rig.hoodPivot);
    }
    rig.hoodPivot.position.set(rig.rearX, rig.rearY + 0.014, 0);
    rig.hoodPivot.rotation.set(0, 0, rig.slopeAngle);
    rig.hoodPivot.scale.set(1, 1, 1);
    rig.hoodPivot.visible = true;
    rig.engineBay.visible = false;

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

    applyHoodBuckle(rig, 0, 0);
  }

  function detachHood(impactSpeed, nx, nz) {
    if (state.hoodStatus === "detached") return;
    state.hoodStatus = "detached";
    state.buckleAmount = Math.max(state.buckleAmount, 0.85);
    applyHoodBuckle(rig, state.buckleAmount, state.buckleSkew);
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

  function onImpact(impactSpeed, { nx = -1, nz = 0, frontFactor = 1 } = {}) {
    if (state.impactCooldown > 0) return { changed: false, status: state.hoodStatus };
    state.lastImpactSpeed = impactSpeed;

    if (frontFactor < 0.25 || impactSpeed < BUCKLE_IMPACT_SPEED) {
      return { changed: false, status: state.hoodStatus };
    }

    state.impactCooldown = 0.28;
    const prev = state.hoodStatus;

    if (state.hoodStatus === "intact") {
      state.buckleSkew = (Math.random() - 0.5) * 1.4;
      if (impactSpeed >= DETACH_IMPACT_SPEED) {
        detachHood(impactSpeed, nx, nz);
      } else {
        state.hoodStatus = "buckled";
        state.buckleAmount = clamp((impactSpeed - BUCKLE_IMPACT_SPEED) / 7.5 + 0.45, 0.45, 0.9);
        state.hingeTarget = 0.24 + state.buckleAmount * 0.26;
        state.hingeVel = 5.5;
        rig.engineBay.visible = true;
        applyHoodBuckle(rig, state.buckleAmount, state.buckleSkew);
      }
    } else if (state.hoodStatus === "buckled") {
      if (impactSpeed >= BUCKLE_IMPACT_SPEED * 1.15) {
        detachHood(impactSpeed, nx, nz);
      } else {
        state.hingeVel += 4.2;
      }
    }

    return { changed: prev !== state.hoodStatus, status: state.hoodStatus };
  }

  function update(dt) {
    if (state.impactCooldown > 0) {
      state.impactCooldown = Math.max(0, state.impactCooldown - dt);
    }

    if (state.hoodStatus === "buckled") {
      const speedLift = clamp(Math.abs(entry.speed || 0) / 24, 0, 1) * 0.34;
      const flutter = Math.abs(entry.speed || 0) > 2
        ? Math.sin(performance.now() * 0.022) * 0.045 * clamp(Math.abs(entry.speed) / 14, 0, 1)
        : 0;
      const target = state.hingeTarget + speedLift + flutter;
      const accel = (target - state.hingeAngle) * 58 - state.hingeVel * 6.5;
      state.hingeVel += accel * dt;
      state.hingeAngle = clamp(state.hingeAngle + state.hingeVel * dt, 0.04, 1.05);
      rig.hoodPivot.rotation.z = rig.slopeAngle + state.hingeAngle;
      return;
    }

    if (state.hoodStatus === "detached" && !state.resting) {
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
  }

  return {
    carId: entry.carId,
    onImpact,
    update,
    reset,
    getState() {
      return {
        hoodStatus: state.hoodStatus,
        lastImpactSpeed: state.lastImpactSpeed,
      };
    },
    dispose() {
      reset();
      rig.dispose();
    },
  };
}
