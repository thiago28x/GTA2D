/**
 * Deterministic weapon catalogue and pure combat helpers.
 *
 * The catalogue mirrors data/weapons.json. It lives in JS so the browser build
 * needs no JSON import attributes, and every helper here is pure with respect
 * to the loadout passed in - which keeps shooting testable and predictable.
 */

const DEG_TO_RAD = Math.PI / 180;

/** Small deterministic PRNG (mulberry32) used for spread when a seed is supplied. */
export function createRng(seed = 0x5eed1234) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function defineWeapon(weapon) {
  return Object.freeze({ ...weapon, fx: Object.freeze({ ...weapon.fx }) });
}

const CATALOGUE = [
  defineWeapon({
    id: "fists",
    name: "Fists",
    shortName: "FISTS",
    category: "melee",
    tier: "melee",
    holdStyle: "unarmed",
    wheelSlot: 1,
    hotkey: "1",
    driveBy: false,
    damage: 14,
    fireRate: 3.38,
    range: 2.2,
    spread: 0,
    pellets: 1,
    meleeArcDeg: 52,
    maxMeleeHits: 1,
    knockback: 2.0,
    magSize: 0,
    reloadSec: 0,
    ammoType: "none",
    reserveMax: 0,
    infiniteAmmo: true,
    auto: false,
    recoilKick: 0.12,
    bloomPerShot: 0,
    maxBloom: 0,
    fx: { muzzleFlash: "none", tracer: false, tracerColor: null, shake: 0.14, slashColor: null },
  }),
  defineWeapon({
    id: "knife",
    name: "Combat Knife",
    shortName: "KNIFE",
    category: "melee",
    tier: "melee",
    holdStyle: "knife",
    wheelSlot: 2,
    hotkey: "2",
    driveBy: false,
    damage: 34,
    fireRate: 3.9,
    range: 2.6,
    spread: 0,
    pellets: 1,
    meleeArcDeg: 68,
    maxMeleeHits: 2,
    knockback: 1.5,
    magSize: 0,
    reloadSec: 0,
    ammoType: "none",
    reserveMax: 0,
    infiniteAmmo: true,
    auto: false,
    recoilKick: 0.14,
    bloomPerShot: 0,
    maxBloom: 0,
    fx: { muzzleFlash: "none", tracer: false, tracerColor: null, shake: 0.16, slashColor: "#d9e8ff" },
  }),
  defineWeapon({
    id: "bat",
    name: "Baseball Bat",
    shortName: "BAT",
    category: "melee",
    tier: "melee",
    holdStyle: "bat",
    wheelSlot: 3,
    hotkey: "3",
    driveBy: false,
    damage: 48,
    fireRate: 1.95,
    range: 3.1,
    spread: 0,
    pellets: 1,
    meleeArcDeg: 95,
    maxMeleeHits: 3,
    knockback: 4.8,
    magSize: 0,
    reloadSec: 0,
    ammoType: "none",
    reserveMax: 0,
    infiniteAmmo: true,
    auto: false,
    recoilKick: 0.28,
    bloomPerShot: 0,
    maxBloom: 0,
    fx: { muzzleFlash: "none", tracer: false, tracerColor: null, shake: 0.28, slashColor: "#f5d7a1" },
  }),
  defineWeapon({
    id: "pistol",
    name: "9mm Pistol",
    shortName: "PISTOL",
    category: "sidearm",
    tier: "light",
    holdStyle: "pistol",
    wheelSlot: 4,
    hotkey: "4",
    driveBy: true,
    damage: 26,
    fireRate: 7.15,
    range: 62,
    spread: 2.0,
    pellets: 1,
    knockback: 1.2,
    magSize: 16,
    reloadSec: 0.938,
    ammoType: "9mm",
    reserveMax: 180,
    infiniteAmmo: false,
    auto: false,
    recoilKick: 0.26,
    bloomPerShot: 0.45,
    maxBloom: 3.0,
    fx: { muzzleFlash: "small", tracer: true, tracerColor: "#fff0b5", shake: 0.28 },
  }),
  defineWeapon({
    id: "revolver",
    name: "Heavy Magnum",
    shortName: "MAGNUM",
    category: "sidearm",
    tier: "light",
    holdStyle: "pistol",
    wheelSlot: 5,
    hotkey: "5",
    driveBy: true,
    damage: 58,
    fireRate: 2.73,
    range: 75,
    spread: 1.1,
    pellets: 1,
    knockback: 3.0,
    magSize: 8,
    reloadSec: 1.425,
    ammoType: ".44",
    reserveMax: 90,
    infiniteAmmo: false,
    auto: false,
    recoilKick: 0.62,
    bloomPerShot: 0.9,
    maxBloom: 3.2,
    fx: { muzzleFlash: "medium", tracer: true, tracerColor: "#ffd17a", shake: 0.52 },
  }),
  defineWeapon({
    id: "smg",
    name: "Micro SMG",
    shortName: "SMG",
    category: "smg",
    tier: "medium",
    holdStyle: "smg",
    wheelSlot: 6,
    hotkey: "6",
    driveBy: true,
    damage: 15,
    fireRate: 16.25,
    range: 46,
    spread: 5.8,
    pellets: 1,
    knockback: 0.8,
    magSize: 42,
    reloadSec: 1.313,
    ammoType: "9mm",
    reserveMax: 384,
    infiniteAmmo: false,
    auto: true,
    recoilKick: 0.18,
    bloomPerShot: 0.35,
    maxBloom: 4.5,
    fx: { muzzleFlash: "small", tracer: true, tracerColor: "#ffd98a", shake: 0.2 },
  }),
  defineWeapon({
    id: "shotgun",
    name: "Pump Shotgun",
    shortName: "SHOTGUN",
    category: "shotgun",
    tier: "medium",
    holdStyle: "rifle",
    wheelSlot: 7,
    hotkey: "7",
    driveBy: false,
    damage: 13,
    fireRate: 1.495,
    range: 28,
    spread: 10.5,
    pellets: 8,
    knockback: 3.8,
    magSize: 8,
    reloadSec: 1.725,
    ammoType: "12ga",
    reserveMax: 90,
    infiniteAmmo: false,
    auto: false,
    recoilKick: 0.72,
    bloomPerShot: 1.0,
    maxBloom: 3.5,
    fx: { muzzleFlash: "large", tracer: true, tracerColor: "#ffb45e", shake: 0.65 },
  }),
  defineWeapon({
    id: "rifle",
    name: "Assault Rifle",
    shortName: "RIFLE",
    category: "rifle",
    tier: "heavy",
    holdStyle: "rifle",
    wheelSlot: 8,
    hotkey: "8",
    driveBy: false,
    damage: 32,
    fireRate: 10.66,
    range: 115,
    spread: 1.8,
    pellets: 1,
    knockback: 1.6,
    magSize: 39,
    reloadSec: 1.5,
    ammoType: "5.56",
    reserveMax: 315,
    infiniteAmmo: false,
    auto: true,
    recoilKick: 0.34,
    bloomPerShot: 0.38,
    maxBloom: 4.0,
    fx: { muzzleFlash: "medium", tracer: true, tracerColor: "#ffe9a8", shake: 0.36 },
  }),
  defineWeapon({
    id: "sniper",
    name: "Sniper Rifle",
    shortName: "SNIPER",
    category: "sniper",
    tier: "heavy",
    holdStyle: "rifle",
    wheelSlot: 9,
    hotkey: "9",
    driveBy: false,
    damage: 95,
    fireRate: 1.105,
    range: 185,
    spread: 0.25,
    pellets: 1,
    knockback: 3.5,
    magSize: 7,
    reloadSec: 1.95,
    ammoType: ".308",
    reserveMax: 53,
    infiniteAmmo: false,
    auto: false,
    recoilKick: 0.85,
    bloomPerShot: 0.5,
    maxBloom: 1.5,
    fx: { muzzleFlash: "large", tracer: true, tracerColor: "#ffffff", shake: 0.72 },
  }),
  defineWeapon({
    id: "rpg",
    name: "Rocket Launcher",
    shortName: "RPG",
    category: "heavy",
    tier: "heavy",
    holdStyle: "heavy",
    wheelSlot: 10,
    hotkey: "0",
    driveBy: false,
    damage: 160,
    fireRate: 0.715,
    range: 140,
    spread: 0,
    pellets: 1,
    knockback: 7.0,
    magSize: 1,
    reloadSec: 2.1,
    ammoType: "rocket",
    reserveMax: 15,
    infiniteAmmo: false,
    auto: false,
    explosive: true,
    splashRadius: 7.5,
    projectileSpeed: 42,
    recoilKick: 1.0,
    bloomPerShot: 0,
    maxBloom: 0,
    fx: { muzzleFlash: "large", tracer: false, tracerColor: "#ff9b42", shake: 0.95 },
  }),
];

export const WEAPONS = Object.freeze(CATALOGUE);
export const WEAPONS_BY_ID = Object.freeze(
  Object.fromEntries(WEAPONS.map((weapon) => [weapon.id, weapon]))
);
export const WEAPON_IDS = Object.freeze(WEAPONS.map((weapon) => weapon.id));

// Fresh session reserves for each owned weapon.
export const STARTING_RESERVE = Object.freeze({
  fists: 0,
  knife: 0,
  bat: 0,
  pistol: 72,
  revolver: 36,
  smg: 192,
  shotgun: 36,
  rifle: 135,
  sniper: 23,
  rpg: 8,
});

export function isDriveByWeapon(weaponId) {
  return Boolean(WEAPONS_BY_ID[weaponId]?.driveBy);
}

export function isMeleeWeapon(weaponId) {
  return WEAPONS_BY_ID[weaponId]?.category === "melee";
}

export const STARTER_WEAPONS = Object.freeze(["fists","knife","bat","pistol"]);

export function grantWeapon(loadout, id) {
  if (!Object.hasOwn(WEAPONS_BY_ID, id) || loadout.weapons[id]) return false;
  const weapon = WEAPONS_BY_ID[id];
  loadout.weapons[id] = {
    id, mag: weapon.magSize,
    reserve: weapon.infiniteAmmo ? Infinity : Math.min(weapon.reserveMax, STARTING_RESERVE[id] ?? weapon.reserveMax),
    lastFireMs: Number.NEGATIVE_INFINITY, bloom: 0,
  };
  return true;
}

// Standalone simulations can exercise the whole catalog. Game sessions pass
// the player's actual inventory and grant new weapons only after checkout.
export function createLoadout({ seed = 0x5eed1234, selected = "fists", owned = WEAPON_IDS } = {}) {
  const loadout = { weapons: {}, selected, rng: createRng(seed) };
  for (const id of owned) grantWeapon(loadout, id);
  if (!Object.hasOwn(loadout.weapons, selected)) loadout.selected = Object.keys(loadout.weapons)[0];
  return loadout;
}

export function playerLoadout(inventory = []) {
  const owned = inventory.filter(i => i.quantity > 0 && i.itemId.startsWith("weapon:"))
    .map(i => i.itemId.slice(7));
  return createLoadout({owned: [...STARTER_WEAPONS, ...owned]});
}

export function selectWeapon(loadout, weaponId) {
  if (!loadout || !WEAPONS_BY_ID[weaponId] || !loadout.weapons[weaponId]) return false;
  loadout.selected = weaponId;
  return true;
}

export function getAmmo(loadout, weaponId = loadout?.selected) {
  const state = loadout?.weapons?.[weaponId];
  return state ? { mag: state.mag, reserve: state.reserve } : null;
}

export function getWeaponBloom(loadout, weaponId = loadout?.selected, nowMs = 0) {
  const state = loadout?.weapons?.[weaponId];
  if (!state || !state.bloom) return 0;
  const elapsedSec = Math.max(0, (nowMs - state.lastFireMs) / 1000);
  return Math.max(0, state.bloom * Math.exp(-elapsedSec * 5.2));
}

function rotate2(x, z, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x * c - z * s, x * s + z * c];
}

function normalizeAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Ray (origin + unit direction) vs circle in the X/Z plane. Returns distance or null. */
export function intersectRayCircle(origin, dir, circle) {
  const px = circle.x - origin.x;
  const pz = circle.z - origin.z;
  const along = px * dir.x + pz * dir.z;
  const radius = circle.radius || 0;
  const perpSq = px * px + pz * pz - along * along;
  if (perpSq > radius * radius) return null;
  const offset = Math.sqrt(Math.max(0, radius * radius - perpSq));
  const near = along - offset;
  if (near >= 0) return near;
  const far = along + offset;
  return far >= 0 ? far : null;
}

/** Ray vs 2D box (optionally oriented by `heading`). Returns distance or null. */
export function intersectRayBox(origin, dir, box) {
  const halfW = box.halfW || 0;
  const halfD = box.halfD || 0;
  const heading = box.heading || 0;

  let ox = origin.x - box.x;
  let oz = origin.z - box.z;
  let dx = dir.x;
  let dz = dir.z;
  if (heading) {
    [ox, oz] = rotate2(ox, oz, -heading);
    [dx, dz] = rotate2(dx, dz, -heading);
  }

  let tMin = -Infinity;
  let tMax = Infinity;
  for (const [o, d, half] of [[ox, dx, halfW], [oz, dz, halfD]]) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(o) > half) return null;
      continue;
    }
    const t1 = (-half - o) / d;
    const t2 = (half - o) / d;
    tMin = Math.max(tMin, Math.min(t1, t2));
    tMax = Math.min(tMax, Math.max(t1, t2));
  }
  if (tMax < Math.max(tMin, 0)) return null;
  return tMin >= 0 ? tMin : tMax;
}

function intersectTarget(origin, dir, target) {
  if (target.radius != null) return intersectRayCircle(origin, dir, target);
  if (target.halfW != null || target.halfD != null) return intersectRayBox(origin, dir, target);
  return null;
}

// Sweep only this tick's flight segment, using the same shapes as aim assist.
export function traceRocket(origin, dir, length, targets) {
  let hitTarget = null;
  let distance = length;
  for (const target of targets) {
    if (!target || target.dead || target.inactive) continue;
    const reach = distance + (target.radius ?? ((target.halfW || 0) + (target.halfD || 0)));
    if (Math.abs(target.x - origin.x) > reach || Math.abs(target.z - origin.z) > reach) continue;
    const d = intersectTarget(origin, dir, target);
    if (d != null && d <= distance) {
      hitTarget = target;
      distance = d;
    }
  }
  return hitTarget ? { hitTarget, distance } : null;
}

function isBlocker(target) {
  return target.blocker === true
    || target.type === "collider"
    || target.type === "wall"
    || target.type === "building";
}


// Only a heading is assisted: the shot, blockers, damage, spread and server
// validation still run through ordinary combat. The client supplies screen
// bounds; they're an input affordance, not a new 3D damage hitbox.
export function chooseArcadeAim({
  source, heading, range, targets, project, pointer = null, lockedId = null,
}) {
  const ranked = [];
  for (const target of targets) {
    if (!target || (target.type !== "npc" && target.type !== "police" && target.type !== "vehicle" &&
        target.type !== "pirateCrew" && target.type !== "pirateHull")
      || target.dead || target.inactive || target.ref?.dead || target.assist === false) continue;
    const dx = target.x - source.x;
    const dz = target.z - source.z;
    const distance = Math.hypot(dx, dz);
    const extent = target.radius ?? Math.hypot(target.halfW ?? 0, target.halfD ?? 0);
    if (distance < 0.08 || distance - extent > range + 0.65) continue;

    const targetHeading = Math.atan2(dx, dz);
    let score;
    if (!pointer) {
      const held = lockedId === target.id;
      const error = Math.abs(normalizeAngle(targetHeading - heading));
      // Start narrow for bystanders; more forgiveness for officers and cars.
      const acquire = target.type === "npc" ? 0.36 : 0.94;
      if (error > acquire + (held ? 0.21 : 0)) continue;
      score = error + 0.46 * distance / range
        + (target.type === "npc" ? 0.40 : target.type === "vehicle" ? 0.14 : 0)
        - (held ? 1.5 : 0);
    }
    const screen = project(target);
    if (!screen) continue;
    if (pointer) {
      const x = (pointer.x - screen.x) / (screen.halfW + 11);
      const y = (pointer.y - screen.y) / (screen.halfH + 11);
      if (Math.abs(x) > 1 || Math.abs(y) > 1) continue;
      // Keep the cursor in charge: changing which silhouette it points at
      // changes the target immediately. A small depth bias resolves overlaps.
      score = x * x + y * y + (distance / range) * 0.10;
    }
    ranked.push({ target, heading: targetHeading, score, screen });
  }

  ranked.sort((a, b) => a.score - b.score);
  // Bound the work in crowds. If the best options are covered, leaving the
  // raw heading alone is preferable to reaching past a crowd to a stray car.
  for (const candidate of ranked.slice(0, 10)) {
    const dir = { x: Math.sin(candidate.heading), z: Math.cos(candidate.heading) };
    const origin = { x: source.x + dir.x * 0.65, z: source.z + dir.z * 0.65 };
    const hit = intersectTarget(origin, dir, candidate.target);
    if (hit == null || hit > range) continue;
    let blocked = false;
    for (const other of targets) {
      if (!other || other === candidate.target || other.dead || other.inactive || other.ref?.dead) continue;
      const front = intersectTarget(origin, dir, other);
      // Never assist through cover or through the car/person in front.
      if (front != null && front <= hit) { blocked = true; break; }
    }
    if (!blocked) return candidate;
  }
  return null;
}

function distanceToTargetCenter(origin, target) {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const centerDist = Math.hypot(dx, dz);
  const extent = target.radius != null
    ? target.radius
    : Math.max(target.halfW || 0, target.halfD || 0);
  return {
    dx,
    dz,
    centerDist,
    surfaceDist: Math.max(0, centerDist - extent),
  };
}

export function isOccludedByBlocker(origin, targetPoint, maxDist, candidates) {
  const dx = targetPoint.x - origin.x;
  const dz = targetPoint.z - origin.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-5) return false;
  const dir = { x: dx / len, z: dz / len };
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c || !isBlocker(c)) continue;
    const d = intersectTarget(origin, dir, c);
    if (d != null && d >= 0 && d < maxDist - 0.05) {
      return true;
    }
  }
  return false;
}

// Cosmetic scenery uses the same contact rules without taking a damage slot.
export function meleeContact(origin, aimHeading, weapon, target, candidates) {
  const halfArcRad = ((weapon.meleeArcDeg || 55) * 0.5) * DEG_TO_RAD;
  const info = distanceToTargetCenter(origin, target);
  if (info.surfaceDist > weapon.range) return null;

  const angleToTarget = Math.atan2(info.dx, info.dz);
  const angDiff = Math.abs(normalizeAngle(angleToTarget - aimHeading));
  // Allow close-in targets right on top of the swing origin as well as arc hits
  const angularPadding = info.centerDist > 0.05
    ? Math.atan2(target.radius || Math.max(target.halfW || 0, target.halfD || 0) || 0.3, info.centerDist)
    : Math.PI;
  if (angDiff > halfArcRad + angularPadding) return null;
  if (isOccludedByBlocker(origin, target, info.centerDist, candidates)) return null;

  return info;
}

/**
 * Pure AoE explosion resolver for RPG rockets and explosives.
 * Applies linear distance falloff and wall occlusion.
 */
export function resolveExplosion(center, radius, maxDamage, targets = [], knockback = 7.0) {
  const hits = [];
  const candidates = Array.isArray(targets) ? targets : [];
  const r = Math.max(0.1, Number(radius) || 6);

  for (let i = 0; i < candidates.length; i++) {
    const target = candidates[i];
    if (!target || target.inactive === true || target.dead === true || isBlocker(target)) continue;
    const info = distanceToTargetCenter(center, target);
    if (info.surfaceDist > r) continue;
    if (isOccludedByBlocker(center, target, info.centerDist, candidates)) continue;

    const falloff = Math.max(0.25, 1 - (info.surfaceDist / r) * 0.75);
    const damage = Math.round(maxDamage * falloff);
    hits.push({
      targetId: target.id,
      targetType: target.type || "target",
      distance: info.surfaceDist,
      point: { x: target.x, z: target.z },
      damage,
      knockback: knockback * falloff,
      ref: target.ref || target,
    });
  }
  return hits;
}

/**
 * Fires one shot (all pellets), melee sweep, or explosive launch from `origin` along `aimHeading`.
 *
 * `origin` needs { x, z }, `aimHeading` uses the game convention where the
 * forward vector is (sin(heading), cos(heading)). Targets may be circles
 * (`radius`) or boxes (`halfW`/`halfD`, optional `heading`). Colliders block
 * targets behind them so shots cannot pass through walls.
 *
 * @returns {{fired: boolean, reason: string|null, hits: Array, tracers: Array, projectile: Object|null, ammoLeft: number}}
 */
export function fireWeapon(
  loadout,
  weaponId,
  origin,
  aimHeading,
  targets = [],
  nowMs = 0,
  rng = Math.random
) {
  const weapon = WEAPONS_BY_ID[weaponId];
  const state = loadout?.weapons?.[weaponId];
  if (!weapon || !state) {
    return { fired: false, reason: "unknown", hits: [], tracers: [], projectile: null, ammoLeft: 0 };
  }

  const time = Number.isFinite(nowMs) ? nowMs : 0;
  const cooldownMs = 1000 / weapon.fireRate;
  if (time - state.lastFireMs < cooldownMs - 0.001) {
    return { fired: false, reason: "cooldown", hits: [], tracers: [], projectile: null, ammoLeft: state.mag };
  }
  if (!weapon.infiniteAmmo && state.mag <= 0) {
    return { fired: false, reason: "empty", hits: [], tracers: [], projectile: null, ammoLeft: state.mag };
  }

  const activeBloom = getWeaponBloom(loadout, weaponId, time);
  if (!weapon.infiniteAmmo) state.mag -= 1;
  state.lastFireMs = time;
  state.bloom = Math.min(weapon.maxBloom || 0, activeBloom + (weapon.bloomPerShot || 0));

  const candidates = Array.isArray(targets) ? targets : [];
  const random = typeof rng === "function" ? rng : Math.random;

  // 1) Melee arc sweep (fists, combat knife, baseball bat)
  if (weapon.category === "melee") {
    const maxHits = weapon.maxMeleeHits || 1;
    const matched = [];

    for (let i = 0; i < candidates.length; i++) {
      const target = candidates[i];
      if (!target || target.inactive === true || target.dead === true || isBlocker(target)) continue;
      const info = meleeContact(origin, aimHeading, weapon, target, candidates);
      if (!info) continue;
      matched.push({ target, dist: info.surfaceDist, centerDist: info.centerDist });
    }

    matched.sort((a, b) => Number(a.target.type === "fruitTree") - Number(b.target.type === "fruitTree")
      || (b.target.priority ? 1 : 0) - (a.target.priority ? 1 : 0) || a.dist - b.dist);
    const hits = [];
    for (let i = 0; i < Math.min(maxHits, matched.length); i++) {
      const { target, dist } = matched[i];
      hits.push({
        targetId: target.id,
        targetType: target.type || "target",
        distance: dist,
        point: { x: target.x, z: target.z },
        damage: weapon.damage,
        knockback: weapon.knockback || 1.5,
        pellet: i,
        ref: target.ref || target,
      });
    }

    const dir = { x: Math.sin(aimHeading), z: Math.cos(aimHeading) };
    const endDist = hits.length ? hits[0].distance : weapon.range;
    const tracers = [{
      from: { x: origin.x, z: origin.z },
      to: { x: origin.x + dir.x * endDist, z: origin.z + dir.z * endDist },
      hit: hits.length > 0,
      blockerId: null,
      distance: endDist,
    }];

    return { fired: true, reason: null, hits, tracers, projectile: null, ammoLeft: state.mag };
  }

  // 2) Explosive projectile launcher (RPG)
  if (weapon.explosive) {
    const spreadRad = weapon.spread * DEG_TO_RAD;
    const angle = aimHeading + (random() * 2 - 1) * spreadRad;
    const dir = { x: Math.sin(angle), z: Math.cos(angle) };
    const projectile = {
      weaponId: weapon.id,
      origin: { x: origin.x, z: origin.z },
      dir,
      heading: angle,
      speed: weapon.projectileSpeed || 42,
      range: weapon.range,
      damage: weapon.damage,
      splashRadius: weapon.splashRadius || 7.5,
      knockback: weapon.knockback || 7.0,
    };
    return { fired: true, reason: null, hits: [], tracers: [], projectile, ammoLeft: state.mag };
  }

  // 3) Hitscan firearms (pistol, revolver, smg, shotgun, rifle, sniper)
  const hits = [];
  const tracers = [];
  const effectiveSpreadDeg = weapon.spread + activeBloom;
  const spreadRad = effectiveSpreadDeg * DEG_TO_RAD;

  for (let pellet = 0; pellet < weapon.pellets; pellet++) {
    let angleOffset;
    if (weapon.pellets > 1) {
      const spreadPosition = (pellet / (weapon.pellets - 1)) * 2 - 1;
      angleOffset = spreadPosition * spreadRad + (random() - 0.5) * spreadRad * 0.15;
    } else {
      angleOffset = (random() * 2 - 1) * spreadRad;
    }
    const angle = aimHeading + angleOffset;
    const dir = { x: Math.sin(angle), z: Math.cos(angle) };

    let nearest = null;
    let nearestDistance = weapon.range;
    for (let i = 0; i < candidates.length; i++) {
      const target = candidates[i];
      if (!target || target.inactive === true || target.dead === true) continue;
      const distance = intersectTarget(origin, dir, target);
      if (distance == null || distance < 0 || distance > weapon.range) continue;
      // Priority targets (exposed rider above their vehicle body) win over
      // a nearer non-priority surface on the same ray.
      const wins = !nearest
        || (target.priority && !nearest.priority)
        || (Boolean(target.priority) === Boolean(nearest.priority) && distance < nearestDistance);
      if (wins) {
        nearest = target;
        nearestDistance = distance;
      }
    }

    const endDistance = nearest ? nearestDistance : weapon.range;
    const endPoint = {
      x: origin.x + dir.x * endDistance,
      z: origin.z + dir.z * endDistance,
    };
    const blocked = nearest ? isBlocker(nearest) : false;
    tracers.push({
      from: { x: origin.x, z: origin.z },
      to: endPoint,
      hit: Boolean(nearest && !blocked),
      blockerId: blocked ? nearest.id : null,
      distance: endDistance,
    });

    if (nearest && !blocked) {
      hits.push({
        targetId: nearest.id,
        targetType: nearest.type || "target",
        distance: nearestDistance,
        point: endPoint,
        damage: weapon.damage,
        knockback: weapon.knockback || 1.0,
        pellet,
        ref: nearest.ref || nearest,
      });
    }
  }

  return { fired: true, reason: null, hits, tracers, projectile: null, ammoLeft: state.mag };
}

/**
 * Moves rounds from the limited reserve into the magazine.
 */
export function reloadWeapon(loadout, weaponId = loadout?.selected) {
  const weapon = WEAPONS_BY_ID[weaponId];
  const state = loadout?.weapons?.[weaponId];
  if (!weapon || !state) {
    return { reloaded: false, reason: "unknown", mag: 0, reserve: 0, reloadSec: 0 };
  }
  if (weapon.infiniteAmmo) {
    return { reloaded: false, reason: "infinite", mag: state.mag, reserve: state.reserve, reloadSec: 0 };
  }
  const needed = weapon.magSize - state.mag;
  if (needed <= 0) {
    return { reloaded: false, reason: "full", mag: state.mag, reserve: state.reserve, reloadSec: weapon.reloadSec };
  }
  if (state.reserve <= 0) {
    return { reloaded: false, reason: "empty", mag: state.mag, reserve: state.reserve, reloadSec: weapon.reloadSec };
  }
  const loaded = Math.min(needed, state.reserve);
  state.mag += loaded;
  state.reserve -= loaded;
  state.bloom = 0;
  return { reloaded: true, reason: null, mag: state.mag, reserve: state.reserve, reloadSec: weapon.reloadSec };
}
