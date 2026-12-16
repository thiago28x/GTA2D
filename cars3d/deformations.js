import * as THREE from "three";
import { createPixelMaterial, finalizePixelTexture, shadeHex } from "./textures.js";

/**
 * Prototype vehicle for deformation tests: Toyoda Corrala
 * (tied for highest spawn weight in vehicle-catalog.js, and already has opening doors).
 */
export const DEFORMATION_PROTOTYPE_CAR_ID = "tanCompactSedan";

const WALL_GRAVITY = 22;
const BUCKLE_IMPACT_SPEED = 5.0; // m/s: pops & buckles the hood
const DETACH_IMPACT_SPEED = 11.5; // m/s: tears the hood off and sends it flying

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function createBrickTexture() {
  const w = 128;
  const h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  // Mortar base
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

      // Subtle top highlight for crisp pixel-art brick read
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

  // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  const wallMesh = new THREE.Mesh(
    new THREE.BoxGeometry(thickness, height, width),
    [sideMat, sideMat, capMat, capMat, endMat, endMat]
  );
  wallMesh.position.y = height * 0.5;
  wallMesh.castShadow = true;
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  // Concrete coping ledge on top so the wall silhouette pops in isometric view
  const capMesh = new THREE.Mesh(
    new THREE.BoxGeometry(thickness + 0.14, 0.14, width + 0.14),
    capMat
  );
  capMesh.position.y = height + 0.07;
  capMesh.castShadow = true;
  capMesh.receiveShadow = true;
  group.add(capMesh);

  // Subtle yellow/black hazard base stripe on the impact face (-X side)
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

  // Push car cleanly outside the wall
  entry.x += nx * (depth + 0.02);
  entry.z += nz * (depth + 0.02);

  // Car forward vector in world XZ (heading = 0 -> +Z, heading = PI/2 -> +X)
  const fx = Math.sin(entry.heading);
  const fz = Math.cos(entry.heading);
  const vx = fx * entry.speed;
  const vz = fz * entry.speed;

  // Closing speed into the wall (positive when moving into wall normal)
  const approach = -(vx * nx + vz * nz);
  // How head-on the front of the car hit the wall (+1 = direct frontal crash)
  const frontFactor = -(fx * nx + fz * nz);

  if (approach > 0.25) {
    // Bounce back proportionally to impact speed so crashes feel weighty
    const rebound = Math.min(4.5, approach * 0.28);
    if (frontFactor >= 0) {
      entry.speed = -rebound;
    } else {
      entry.speed = rebound;
    }
    return {
      collided: true,
      impactSpeed: approach,
      nx,
      nz,
      frontFactor,
    };
  }

  entry.speed *= 0.4;
  return { collided: false, impactSpeed: 0, nx, nz, frontFactor };
}

/**
 * Builds the engine bay + deformable/detachable hood panel on Toyoda Corrala.
 * Coordinates are in bodyGroup local space (+X forward, +Y up, Z width).
 *
 * Toyoda Corrala hood segment (from builders.js):
 *   front nose top: (1.58, 0.49)
 *   windshield base: (0.84, 0.67)
 *   width: 1.48
 */
function buildCorralaHoodRig(bodyGroup, palette) {
  const rearX = 0.85;
  const frontX = 1.56;
  const hoodLen = frontX - rearX; // 0.71 m
  const rearY = 0.678;
  const frontY = 0.505;
  const slopeAngle = Math.atan2(frontY - rearY, hoodLen); // negative, slopes down toward +X
  const panelLen = Math.hypot(hoodLen, rearY - frontY);
  const rearW = 1.24;
  const frontW = 1.18;

  // 1. Dark engine bay cover + stylized low-poly engine block underneath the hood
  //    (stays mounted on bodyGroup so it's revealed when the hood pops or flies off)
  const engineBay = new THREE.Group();
  engineBay.name = "EngineBay";
  engineBay.position.set(rearX, rearY - 0.008, 0);
  engineBay.rotation.z = slopeAngle;

  const bayMat = createPixelMaterial("#14171d", {
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const blockMat = createPixelMaterial("#6c7480");
  const valveMat = createPixelMaterial("#b84334");
  const radiatorMat = createPixelMaterial("#2d333d");
  const batteryMat = createPixelMaterial("#232830");

  // Dark recessed bay floor covering the painted hood texture underneath
  const bayFloor = new THREE.Mesh(
    new THREE.BoxGeometry(panelLen - 0.04, 0.024, rearW - 0.06),
    bayMat
  );
  bayFloor.position.set(panelLen * 0.5, 0.0, 0);
  bayFloor.renderOrder = 1;
  engineBay.add(bayFloor);

  // Engine block + red valve cover
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.36), blockMat);
  engineBlock.position.set(panelLen * 0.44, 0.036, 0);
  engineBay.add(engineBlock);

  const valveCover = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.20), valveMat);
  valveCover.position.set(panelLen * 0.44, 0.082, 0);
  engineBay.add(valveCover);

  // Radiator bar near the nose
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, rearW * 0.72), radiatorMat);
  radiator.position.set(panelLen * 0.86, 0.025, 0);
  engineBay.add(radiator);

  // Battery box on side
  const battery = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.14), batteryMat);
  battery.position.set(panelLen * 0.36, 0.03, 0.38);
  engineBay.add(battery);

  // Start hidden until the hood pops/buckles so intact car looks 100% clean
  engineBay.visible = false;
  bodyGroup.add(engineBay);

  // 2. Subdivided hood panel geometry (so we can visibly buckle/crease it in the middle!)
  //    Pivot is at the rear hinge edge (x = 0 in local hoodPivot space).
  const hoodPivot = new THREE.Group();
  hoodPivot.name = "DeformableHoodPivot";
  hoodPivot.position.set(rearX, rearY + 0.014, 0);
  hoodPivot.rotation.z = slopeAngle;

  const segX = 4; // 4 longitudinal segments -> clean center fold when buckled
  const segZ = 4; // 4 lateral segments -> subtle crown + corner bend
  const hoodGeo = new THREE.BoxGeometry(panelLen, 0.032, rearW, segX, 1, segZ);
  hoodGeo.translate(panelLen * 0.5, 0.016, 0);

  // Taper width slightly toward the nose and add subtle crown matching Corrala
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
    const crown = Math.max(0, 1 - uZ * uZ) * 0.016;
    y += crown;
    pos.setXYZ(i, x, y, z);
    restPositions[i * 3] = x;
    restPositions[i * 3 + 1] = y;
    restPositions[i * 3 + 2] = z;
  }
  hoodGeo.computeVertexNormals();

  const topMat = createPixelMaterial(palette.body);
  const edgeMat = createPixelMaterial(shadeHex(palette.body, -0.1));
  const underMat = createPixelMaterial("#2c2a27");
  // BoxGeometry groups: +x, -x, +y, -y, +z, -z
  const hoodMesh = new THREE.Mesh(hoodGeo, [edgeMat, edgeMat, topMat, underMat, edgeMat, edgeMat]);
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
      bayMat.dispose();
      blockMat.dispose();
      valveMat.dispose();
      radiatorMat.dispose();
      batteryMat.dispose();
      hoodGeo.dispose();
      topMat.dispose();
      edgeMat.dispose();
      underMat.dispose();
    },
  };
}

/**
 * Applies a clean center-fold buckle deformation to the hood vertices (0 = flat, 1 = heavily buckled).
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

    // Tent-like V-buckle peaking near t = 0.55 + front edge crumpled slightly back
    const arch = Math.sin(t * Math.PI) * 0.14 * amount;
    const compressX = -t * 0.09 * amount;
    const twistY = (rz * skewZ) * t * 0.08 * amount;

    pos.setXYZ(i, rx + compressX, ry + arch + twistY, rz);
  }
  pos.needsUpdate = true;
  rig.hoodGeo.computeVertexNormals();
}

/**
 * Attaches a modular deformation controller to a vehicle entry.
 * Currently enables the detachable/buckling hood prototype on Toyoda Corrala.
 */
export function attachVehicleDeformation(entry, scene) {
  if (!entry || entry.carId !== DEFORMATION_PROTOTYPE_CAR_ID || !entry.bodyGroup) {
    return null;
  }

  const palette = {
    body: "#cbb27d",
    ...(entry.meta?.palette || {}),
  };
  const rig = buildCorralaHoodRig(entry.bodyGroup, palette);

  const state = {
    hoodStatus: "intact", // "intact" | "buckled" | "detached"
    buckleAmount: 0,
    buckleSkew: 0,
    hingeAngle: 0,
    hingeTarget: 0,
    hingeVel: 0,
    lastImpactSpeed: 0,
    impactCooldown: 0,
    // Ballistic flight state when detached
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

    // Preserve exact world transform when reparenting hood into scene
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

    // Launch velocity: pops up high and tumbles back/sideways off the crash
    const launchPower = clamp(impactSpeed * 0.48, 4.5, 11.5);
    const sideKick = (Math.random() - 0.5) * 3.8;
    // Perpendicular to wall normal in XZ
    const tx = -nz;
    const tz = nx;

    state.flyingVel.set(
      nx * launchPower * 0.55 + tx * sideKick,
      4.6 + clamp(impactSpeed * 0.24, 1.5, 5.0),
      nz * launchPower * 0.55 + tz * sideKick
    );

    // Dramatic end-over-end hood spin
    state.flyingAngVel.set(
      (Math.random() - 0.5) * 5.0,
      (Math.random() - 0.5) * 6.5,
      6.0 + Math.random() * 4.5
    );
    state.bounces = 0;
    state.resting = false;
  }

  /**
   * Call when the car impacts a wall or obstacle.
   * `frontFactor` in [-1, 1] indicates how frontal the hit was (+1 = head-on).
   */
  function onImpact(impactSpeed, { nx = -1, nz = 0, frontFactor = 1 } = {}) {
    if (state.impactCooldown > 0) return { changed: false, status: state.hoodStatus };
    state.lastImpactSpeed = impactSpeed;

    // Only frontal / front-quarter impacts affect the hood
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
      // A second meaningful frontal hit tears the already-loose hood right off!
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
      // Spring-damper hinge + wind lift at speed so the loose hood visibly flutters!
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
          // Settle flat-ish on the asphalt and slide to a halt
          state.flyingVel.y = 0;
          state.flyingVel.x *= Math.max(0, 1 - dt * 5.5);
          state.flyingVel.z *= Math.max(0, 1 - dt * 5.5);
          state.flyingAngVel.multiplyScalar(Math.max(0, 1 - dt * 7.5));
          // Ease pitch/roll flat onto the ground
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
