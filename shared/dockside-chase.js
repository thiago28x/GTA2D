import { createLoadout, createRng, fireWeapon, intersectRayBox, reloadWeapon, WEAPONS_BY_ID } from "./weapons.js";
import { applyDirectDamage } from "./vehicle-damage.js";
import { canMoveTo } from "./vehicle-physics.js";

// Per-run data only. Never register a hostile with traffic, PvP or police.
// The trail and magazines survive JSON checkpoints but stay off the wire.
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const round = n => Math.round(n * 100) / 100;
const living = b => b.hp > 0 && !b.escaped;
export const DOCKSIDE_WAVES = [
  { traveled: 32, remaining: 40 },
  { traveled: 215, remaining: 100 },
];
const pistol = WEAPONS_BY_ID.pistol;

export function createDocksideChase() {
  return {
    phase: "quiet", wave: 0, cargo: 100, hits: 0, misses: 0, kills: 0,
    travisShots: 0, travisTarget: null, bikers: [], trail: [], distance: 0, ms: 0,
    nextUpdate: 0, nextSpawn: 0, escaped: 0, passenger: {},
  };
}

export function docksideChaseView(c) {
  if (!c) return null;
  const { phase, wave, cargo, hits, misses, kills, travisShots, travisTarget, travisHit } = c;
  return {
    phase, wave, cargo, hits, misses, kills, travisShots, travisTarget, travisHit,
    distance: Math.round(c.distance),
    bikers: c.bikers.filter(b => !b.escaped).map(b => ({
      id: b.id, x: round(b.x), z: round(b.z), heading: round(b.heading),
      speed: round(b.speed), hp: b.hp, shots: b.shots, hit: b.hit,
    })),
  };
}

function recordTrail(c, van) {
  const last = c.trail.at(-1);
  const step = last ? distance(van, last) : 0;
  if (last && step < .85) return;
  // Corrections and recovery warps mustn't count as escape distance or
  // create a straight line through buildings between the two positions.
  if (step > 5) c.trail.length = 0;
  else c.distance += step;
  c.trail.push({ x: van.x, z: van.z, s: c.distance });
  if (c.trail.length > 64) c.trail.shift();
}

function onTrail(c, s) {
  let i = c.trail.length - 1;
  while (i > 0 && c.trail[i - 1].s > s) i--;
  if (!i) return null;
  const a = c.trail[i - 1], b = c.trail[i];
  const t = Math.min(1, (s - a.s) / (b.s - a.s));
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
    heading: Math.atan2(b.x - a.x, b.z - a.z) };
}

function clear(ctx, x, z) {
  const { map, colliderGrid, vehicles, van } = ctx;
  if (map && !canMoveTo(x, z, colliderGrid?.query(x, z, 3) ?? [], .66, .8, map)) return false;
  for (const id of vehicles?.grid?.queryRadius(x, z, 3) ?? []) {
    const v = vehicles.get(id);
    if (!v || v === van || v.altitude > 2 || (v.storyVehicleOwner && v.storyVehicleOwner !== van.storyVehicleOwner)) continue;
    if (Math.hypot(v.x - x, v.z - z) < (v.spec?.radius ?? 1.4) + .4) return false;
  }
  return true;
}

function visible(ctx, a, b, range) {
  const d = distance(a, b);
  if (d > range || d < .01) return false;
  if (!ctx.colliderGrid) return true;
  const dir = { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
  for (const box of ctx.colliderGrid.query((a.x + b.x) / 2, (a.z + b.z) / 2, d / 2 + 1)) {
    if (box.halfW < .35 && box.halfD < .35) continue;
    const t = intersectRayBox(a, dir, box);
    if (t != null && t < d) return false;
  }
  return true;
}

function pursuitStart(c, ctx, lead, nearGoal) {
  const { van } = ctx;
  for (let gap = lead ? 18 : 25; gap <= 42; gap += 2) {
    const spot = onTrail(c, c.distance - gap);
    if (!spot) break;
    if (distance(spot, van) < 13 || c.bikers.some(b => distance(spot, b) < 4)) continue;
    if (clear(ctx, spot.x, spot.z)) return { ...spot, s: c.distance - gap };
  }
  // Checkpoint restores and short approaches may have no useful trail yet.
  // Look for an open approach well outside the parking box.
  if (!nearGoal) return null;
  for (let i = 0; i < 24; i++) {
    const h = (van.heading || 0) + i * Math.PI / 12;
    const gap = lead ? 16 : 21;
    const spot = { x: van.x - Math.sin(h) * gap, z: van.z - Math.cos(h) * gap, heading: h };
    if (clear(ctx, spot.x, spot.z) && visible(ctx, spot, van, 24) &&
        !c.bikers.some(b => distance(spot, b) < 4)) return { ...spot, s: c.distance };
  }
  return null;
}

function launch(c, ctx, nearGoal) {
  c.nextSpawn = c.ms + 500;
  for (let i = 0; i < 2; i++) {
    const spot = pursuitStart(c, ctx, !i, nearGoal);
    if (!spot) break;
    c.bikers.push({ ...spot, id: c.wave * 2 + 1 + i, hp: 100, speed: 14,
      shots: 0, fireAt: c.ms + 900 + i * 440, blockedMs: 0, born: c.ms });
  }
  if (!c.bikers.length) {
    // A boxed-in checkpoint with no usable trail or open line of approach
    // counts as shaking the pursuit after repeated attempts, never a softlock.
    if (!nearGoal) c.boxedSince = null;
    else {
      c.boxedSince ??= c.ms;
      if (c.ms - c.boxedSince >= 4000) {
        c.phase = "escaped";
        c.wave = 2;
        c.escaped++;
      }
    }
    return;
  }
  c.boxedSince = null;
  c.wave++;
  c.phase = "chasing";
  c.passenger.fireAt = c.ms + 1550;
}

function down(c, b) {
  b.hp = 0;
  b.downAt = c.ms;
  c.kills++;
}

function pursue(c, ctx, b, dt) {
  const { van } = ctx;
  const gap = distance(van, b);
  const speed = Math.abs(van.speed || 0);
  const age = c.ms - b.born;
  const lead = b.id % 2 === 1;
  const separation = lead ? 6 : 10;
  // Reversing into or cutting across the pack is a legitimate takedown.
  if (gap < 2.45 && speed > 4.5 && ctx.drivingVan) {
    const dx = b.x - van.x, dz = b.z - van.z;
    const sin = Math.sin(van.heading), cos = Math.cos(van.heading);
    if (Math.abs(dx * cos - dz * sin) < 1.33 && (dx * sin + dz * cos) * van.speed > 0) {
      down(c, b);
      return;
    }
  }
  const ceiling = age > 4000 && speed > 15 ? 11 : 22;
  const desired = Math.min(ceiling, Math.max(0, speed + (c.distance - b.s - separation) * 2.5));
  const nextSpeed = Math.min(b.speed + dt * 17, Math.max(b.speed - dt * 40, desired));
  const s = Math.max(b.s, Math.min(c.distance - separation, b.s + dt * nextSpeed));
  const point = onTrail(c, s);
  let moved = false;
  if (gap > separation - .8 && point) {
    const side = lead ? -.88 : .88;
    for (const lane of [side, 0, -side]) {
      const dx = point.x + Math.cos(point.heading) * lane - b.x;
      const dz = point.z - Math.sin(point.heading) * lane - b.z;
      const travel = Math.min(Math.hypot(dx, dz), dt * 23);
      if (travel < .01) break;
      const h = Math.atan2(dx, dz);
      const x = b.x + Math.sin(h) * travel, z = b.z + Math.cos(h) * travel;
      if (!clear(ctx, x, z)) continue;
      b.x = x; b.z = z; b.s = s;
      b.heading = point.heading;
      moved = true;
      break;
    }
  }
  b.speed = moved ? nextSpeed : 0;
  b.blockedMs = moved || gap < separation + 1 ? 0 : b.blockedMs + dt * 1000;
  if (gap > 40 || (age > 5500 && speed > 15 && gap > 19) ||
      (b.blockedMs > 3400 && !visible(ctx, b, van, 24)) || age > 25000) {
    b.escaped = true;
    c.escaped++;
  }
}

// One private magazine per shooter. Restore-safe spread uses the shot
// sequence, and the ordinary weapon resolver sees only the authorized target.
function shoot(actor, origin, target, ms, seed, wobble) {
  if (!actor.loadout) {
    const { weapons } = createLoadout({ owned: ["pistol"] });
    actor.loadout = { weapons };
  }
  const state = actor.loadout.weapons.pistol;
  if (!state.mag && !reloadWeapon(actor.loadout, "pistol").reloaded) return null;
  const rng = createRng(seed);
  const aim = Math.atan2(target.x - origin.x, target.z - origin.z) + (rng() - .5) * wobble;
  const result = fireWeapon(actor.loadout, "pistol", origin, aim, [target], ms, rng);
  if (!result.fired) return null;
  actor.fireAt = ms + Math.max(state.mag ? 0 : pistol.reloadSec * 1000, actor.interval);
  return result.hits[0]?.damage ?? 0;
}

// Companion never scans the room for victims. Only living mission enemies
// with a clear line from the passenger window can receive a shot.
function passengerFire(c, ctx) {
  if (c.ms < c.passenger.fireAt) return;
  const { van } = ctx;
  const h = van.heading || 0;
  const window = { x: van.x - Math.cos(h) + Math.sin(h) * .7, z: van.z + Math.sin(h) + Math.cos(h) * .7 };
  let target = null, range = 27;
  for (const b of c.bikers) {
    if (living(b) && visible(ctx, window, b, range)) {
      target = b;
      range = distance(window, b);
    }
  }
  if (!target) {
    c.travisTarget = null;
    c.passenger.fireAt = c.ms + 150;
    return;
  }
  c.passenger.interval = c.travisShots % 3 === 2 ? 1030 : 560;
  const damage = shoot(c.passenger, window, { ...target, radius: .65 }, c.ms, 193 + c.travisShots, .024);
  if (damage == null) return;
  c.travisShots++;
  c.travisTarget = target.id;
  c.travisHit = damage > 0;
  target.hp -= damage;
  if (target.hp <= 0) down(c, target);
}

function bikerFire(c, ctx, b) {
  const { van } = ctx;
  if (c.ms < b.fireAt) return;
  if (!visible(ctx, b, van, 24)) { b.fireAt = c.ms + 180; return; }
  const speed = Math.abs(van.speed || 0);
  b.interval = 1150;
  const damage = shoot(b, b, { x: van.x, z: van.z, radius: 1.05 }, c.ms,
    101 * b.id + b.shots, .035 + speed * .009);
  if (damage == null) return;
  b.shots++;
  b.hit = damage > 0;
  if (damage) {
    applyDirectDamage(van, damage);
    c.cargo = Math.max(0, c.cargo - (speed < 2 ? 10 : speed < 6 ? 5 : 3));
    c.hits++;
  } else c.misses++;
}

export function stepDocksideChase(c, ctx) {
  if (!ctx.van || (!c.bikers.length && (c.phase === "cleared" || c.phase === "escaped"))) return {};
  const dt = Math.min(.1, Math.max(0, (ctx.dtMs ?? 50) / 1000));
  if (ctx.rebind && !ctx.drivingVan) c.restoreGrace = 3000;
  if (ctx.drivingVan) c.restoreGrace = 0;
  if (c.restoreGrace > 0) {
    c.restoreGrace -= dt * 1000;
    return {};
  }
  const phase = c.phase, shots = c.travisShots + c.hits + c.misses, kills = c.kills;
  const count = c.bikers.length;
  c.ms += dt * 1000;
  recordTrail(c, ctx.van);
  for (let i = c.bikers.length - 1; i >= 0; i--) {
    const b = c.bikers[i];
    if (b.escaped || c.ms - b.downAt > 2400) c.bikers.splice(i, 1);
  }
  if (c.phase === "quiet" && c.wave < 2 && ctx.drivingVan && c.ms >= c.nextSpawn && !c.bikers.length) {
    const remaining = ctx.target ? distance(ctx.target, ctx.van) : Infinity;
    const trigger = DOCKSIDE_WAVES[c.wave];
    if (c.distance >= trigger.traveled || remaining < trigger.remaining)
      launch(c, ctx, remaining < 40);
  }
  if (c.phase === "chasing") {
    for (const b of c.bikers) if (living(b)) pursue(c, ctx, b, dt);
    passengerFire(c, ctx);
    for (const b of c.bikers) {
      if (living(b)) bikerFire(c, ctx, b);
      if (!c.cargo) return { changed: true, failure: "cargo_lost" };
    }
    if (!c.bikers.some(living)) {
      c.phase = c.wave < 2 ? "quiet" : c.escaped ? "escaped" : "cleared";
      c.nextSpawn = c.ms + 2800;
    }
  }
  const changed = count !== c.bikers.length || phase !== c.phase || shots !== c.travisShots + c.hits + c.misses ||
    kills !== c.kills || c.ms >= c.nextUpdate;
  if (changed) c.nextUpdate = c.ms + (c.phase === "chasing" ? 100 : 500);
  return { changed };
}
