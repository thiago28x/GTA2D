/**
 * Deterministic firearm definitions and pure combat helpers.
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
    id: "fists", name: "Fists", category: "melee", wheelSlot: 1,
    damage: 10, fireRate: 2.2, range: 2.2, spread: 0, pellets: 1,
    magSize: 0, reloadSec: 0, ammoType: "none", reserveMax: 0,
    infiniteAmmo: true, auto: false,
    fx: { muzzleFlash: "none", tracer: false, tracerColor: null, shake: 0.15 },
  }),
  defineWeapon({
    id: "pistol", name: "Pistol", category: "sidearm", wheelSlot: 2,
    damage: 26, fireRate: 5.5, range: 60, spread: 2, pellets: 1,
    magSize: 12, reloadSec: 1.25, ammoType: "9mm", reserveMax: 120,
    infiniteAmmo: false, auto: false,
    fx: { muzzleFlash: "small", tracer: false, tracerColor: null, shake: 0.3 },
  }),
  defineWeapon({
    id: "smg", name: "SMG", category: "smg", wheelSlot: 3,
    damage: 14, fireRate: 11, range: 45, spread: 6, pellets: 1,
    magSize: 30, reloadSec: 1.8, ammoType: "9mm", reserveMax: 240,
    infiniteAmmo: false, auto: true,
    fx: { muzzleFlash: "small", tracer: true, tracerColor: "#ffd98a", shake: 0.22 },
  }),
  defineWeapon({
    id: "shotgun", name: "Shotgun", category: "shotgun", wheelSlot: 4,
    damage: 11, fireRate: 1.1, range: 26, spread: 11, pellets: 8,
    magSize: 6, reloadSec: 2.4, ammoType: "12ga", reserveMax: 60,
    infiniteAmmo: false, auto: false,
    fx: { muzzleFlash: "large", tracer: true, tracerColor: "#ffb45e", shake: 0.65 },
  }),
  defineWeapon({
    id: "rifle", name: "Rifle", category: "rifle", wheelSlot: 5,
    damage: 34, fireRate: 7.5, range: 120, spread: 1.2, pellets: 1,
    magSize: 30, reloadSec: 2, ammoType: "5.56", reserveMax: 210,
    infiniteAmmo: false, auto: true,
    fx: { muzzleFlash: "medium", tracer: true, tracerColor: "#ffe9a8", shake: 0.4 },
  }),
];

export const WEAPONS = Object.freeze(CATALOGUE);
export const WEAPONS_BY_ID = Object.freeze(
  Object.fromEntries(WEAPONS.map((weapon) => [weapon.id, weapon]))
);
export const WEAPON_IDS = Object.freeze(WEAPONS.map((weapon) => weapon.id));

// Every weapon is granted on page load, but reserves are deliberately capped
// well below each weapon's reserveMax so ammo stays a limited resource.
export const STARTING_RESERVE = Object.freeze({
  fists: 0,
  pistol: 36,
  smg: 90,
  shotgun: 18,
  rifle: 60,
});

/**
 * Creates a fresh loadout containing every weapon with a limited reserve.
 */
export function createLoadout({ seed = 0x5eed1234, selected = "pistol" } = {}) {
  const weapons = {};
  for (const weapon of WEAPONS) {
    const reserve = weapon.infiniteAmmo
      ? Infinity
      : Math.min(weapon.reserveMax, STARTING_RESERVE[weapon.id] ?? weapon.reserveMax);
    weapons[weapon.id] = {
      id: weapon.id,
      mag: weapon.magSize,
      reserve,
      lastFireMs: Number.NEGATIVE_INFINITY,
    };
  }
  return {
    weapons,
    selected: WEAPONS_BY_ID[selected] ? selected : WEAPON_IDS[0],
    rng: createRng(seed),
  };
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

function rotate2(x, z, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x * c - z * s, x * s + z * c];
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

function isBlocker(target) {
  return target.blocker === true
    || target.type === "collider"
    || target.type === "wall"
    || target.type === "building";
}

/**
 * Fires one shot (all pellets) from `origin` along `aimHeading`.
 *
 * `origin` needs { x, z }, `aimHeading` uses the game convention where the
 * forward vector is (sin(heading), cos(heading)). Targets may be circles
 * (`radius`) or boxes (`halfW`/`halfD`, optional `heading`). Colliders block
 * targets behind them so shots cannot pass through walls.
 *
 * @returns {{fired: boolean, reason: string|null, hits: Array, tracers: Array, ammoLeft: number}}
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
    return { fired: false, reason: "unknown", hits: [], tracers: [], ammoLeft: 0 };
  }

  const time = Number.isFinite(nowMs) ? nowMs : 0;
  const cooldownMs = 1000 / weapon.fireRate;
  if (time - state.lastFireMs < cooldownMs - 0.001) {
    return { fired: false, reason: "cooldown", hits: [], tracers: [], ammoLeft: state.mag };
  }
  if (!weapon.infiniteAmmo && state.mag <= 0) {
    return { fired: false, reason: "empty", hits: [], tracers: [], ammoLeft: state.mag };
  }

  if (!weapon.infiniteAmmo) state.mag -= 1;
  state.lastFireMs = time;

  const hits = [];
  const tracers = [];
  const spreadRad = weapon.spread * DEG_TO_RAD;
  const random = typeof rng === "function" ? rng : Math.random;
  const candidates = Array.isArray(targets) ? targets : [];

  for (let pellet = 0; pellet < weapon.pellets; pellet++) {
    let angleOffset;
    if (weapon.pellets > 1) {
      const spreadPosition = weapon.pellets === 1 ? 0 : (pellet / (weapon.pellets - 1)) * 2 - 1;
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
      if (!nearest || distance < nearestDistance) {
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
        pellet,
        ref: nearest.ref || nearest,
      });
    }
  }

  return { fired: true, reason: null, hits, tracers, ammoLeft: state.mag };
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
  return { reloaded: true, reason: null, mag: state.mag, reserve: state.reserve, reloadSec: weapon.reloadSec };
}
