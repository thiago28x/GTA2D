import * as THREE from "three";
import { renderEjection } from "./ejection.js";
import { createRoadPavementTest } from "../shared/road-furniture.js";

const FALL_TIME = 0.34;
const SPREAD_TIME = 1.25;
const SPLASH_GROUND_BIAS = 0.088;
// Graded asphalt and marks sit higher than grass and standard sidewalks.
const SPLASH_PAVEMENT_BIAS = 0.125;
const DROPS = 12;
const stamp = new THREE.Object3D();
const roadTests = new WeakMap();

function splashBias(map, x, z) {
  if (!map) return SPLASH_GROUND_BIAS;
  let onPavement = roadTests.get(map);
  if (!onPavement) {
    onPavement = createRoadPavementTest(map);
    roadTests.set(map, onPavement);
  }
  return onPavement(x, z, 0.25) ? SPLASH_PAVEMENT_BIAS : SPLASH_GROUND_BIAS;
}

// One draw call for the spreading pool and the droplets that flatten around it.
function createSplash({ routineId, shotDown }) {
  const isOfficer = routineId === "police_patrol";
  const color = isOfficer ? 0x3079e6 : shotDown ? 0xa81722 : 0xffda16;
  const mesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1, 1, 1, 8),
    new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    4 + DROPS,
  );
  mesh.name = isOfficer ? "Blue landing splash" : shotDown ? "Blood landing splash" : "Yellow landing splash";
  return mesh;
}

function updateSplash(mesh, t) {
  const spread = 1 - Math.pow(1 - Math.min(1, t / SPREAD_TIME), 3);
  const radius = 0.12 + 0.41 * spread;
  function place(i, x, y, z, w, h, d) {
    stamp.position.set(x, y, z);
    stamp.scale.set(w, h, d);
    stamp.updateMatrix();
    mesh.setMatrixAt(i, stamp.matrix);
  }
  place(0, 0, 0, 0, radius, 0.009, radius * 1.22);
  place(1, -0.65 * radius, 0, 0.28 * radius, radius * 0.68, 0.009, radius * 0.57);
  place(2, 0.76 * radius, 0, -0.42 * radius, radius * 0.56, 0.009, radius * 0.72);
  place(3, 0.35 * radius, 0, radius, radius * 0.46, 0.009, radius * 0.49);
  for (let i = 0; i < DROPS; i++) {
    const angle = i * 2.4;
    const flight = 0.31 + (i * 7 % 11) * 0.029;
    const age = Math.min(t, flight);
    const distance = age / flight * (0.72 + (i * 5 % 9) * 0.087);
    const y = 4.9 * age * (flight - age);
    const size = (0.032 + i % 4 * 0.009) * (t >= flight ? 1.45 : 1);
    place(i + 4, Math.sin(angle) * distance, y, Math.cos(angle) * distance,
      size, t >= flight ? 0.008 : size * 2.4, size);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.boundingSphere = null;
}

export function renderNpcFall(entry, npc, floor, now, newlySeen, onLand, map = null) {
  const { built } = entry;
  const e = npc.ejection;
  if (!entry.fall) {
    // Bodies first seen at rest shouldn't replay the impact when entering view.
    const untilLanding = e ? e.cfg.dur * e.cfg.fallSplit - e.t : newlySeen ? -SPREAD_TIME : FALL_TIME;
    entry.fall = { landing: now + untilLanding, ejection: e, settled: false };
  }
  const fall = entry.fall;
  const t = now - fall.landing;
  const rider = fall.ejection;
  if (t < 0 && rider) {
    // Finish the tumble flat instead of starting the normal get-up phase.
    const cfg = rider.cfg;
    const duration = cfg.dur * cfg.fallSplit;
    const p = Math.max(0, 1 + t / duration);
    renderEjection(built.group, built, {
      ...rider, t: p * duration,
      startHeading: rider.startHeading + rider.turnDelta * p,
      cfg: { ...cfg, tilt: Math.PI / 2, spins: Math.floor(cfg.spins) },
    }, npc.x, floor + 0.04 + p * 0.1, npc.z);
    return;
  }

  const heading = rider?.endHeading ?? npc.heading;
  const p = Math.min(1, 1 + t / FALL_TIME);
  // Two diminishing rebounds, with a slight rocking motion on contact.
  const phase = t < 0.32 ? t / 0.32 : (t - 0.32) / 0.18;
  const bounce = t < 0 || phase >= 1 ? 0 : 4 * phase * (1 - phase) * (t < 0.32 ? 0.16 : 0.045);
  const lift = 0.2 * p + 0.18 * Math.sin(p * Math.PI) + bounce;
  built.group.position.set(npc.x, floor + 0.04 + lift, npc.z);
  built.group.rotation.set(Math.PI / 2 * p - bounce * 0.7, heading, bounce * 0.5, "YXZ");
  built.setPose("idle", 0);
  if (t < 0 || !onLand) return;
  const x = npc.x + Math.sin(heading) * 0.82;
  const z = npc.z + Math.cos(heading) * 0.82;
  if (!fall.splash) {
    fall.splashBias = splashBias(map, x, z);
    fall.splash = createSplash(npc);
    built.group.parent.add(fall.splash);
  }
  fall.splash.position.set(x, floor + fall.splashBias, z);
  fall.splash.rotation.y = heading;
  if (!fall.settled) {
    updateSplash(fall.splash, t);
    fall.settled = t >= SPREAD_TIME;
  }
}

export function clearNpcFall(entry) {
  const mesh = entry.fall?.splash;
  if (mesh) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh.dispose();
  }
  entry.fall = null;
}
