/**
 * Pure-JS deterministic vehicle damage, fire, and chain-reaction explosion simulation.
 * Zero Three.js / DOM dependencies so it runs identically on client and Bun server.
 */

export const DAMAGE_DEFAULTS = Object.freeze({
  MIN_IMPACT_SPEED: 7.5,
  NPC_MIN_IMPACT_SPEED: 4.8,
  IMPACT_DAMAGE_SCALE: 2.35,
  SMOKE_THRESHOLD_RATIO: 0.55,
  HEAVY_SMOKE_THRESHOLD_RATIO: 0.25,
  BURN_DURATION_SEC: 2.5,
  NPC_BURN_DURATION_SEC: 1.75,
  EXPLOSION_RADIUS: 10.0,
  EXPLOSION_MAX_DAMAGE: 780,
  IMPACT_COOLDOWN_SEC: 0.32,
});

export function getDamageSpeedMultiplier(stage) {
  switch (stage) {
    case "wrecked":
      return 0;
    case "burning":
      return 0.42;
    case "heavy_smoke":
      return 0.58;
    case "smoke":
      return 0.78;
    default:
      return 1.0;
  }
}

export function computeDamageStage(hp, maxHp, exploded = false) {
  if (exploded) return "wrecked";
  if (hp <= 0) return "burning";
  const ratio = hp / Math.max(1, maxHp);
  if (ratio <= DAMAGE_DEFAULTS.HEAVY_SMOKE_THRESHOLD_RATIO) return "heavy_smoke";
  if (ratio <= DAMAGE_DEFAULTS.SMOKE_THRESHOLD_RATIO) return "smoke";
  return "intact";
}

/**
 * Creates a fresh vehicle damage state.
 * Pass `{ graceHits: 4 }` for forgiving player vehicles whose first several bumps
 * just bounce off walls without damaging the engine, and `{ isNpc: true }` for NPC
 * cars that are easier to wreck and explode.
 */
export function createDamageState(maxHp = 800, options = {}) {
  const safeMax = Math.max(1, Number(maxHp) || 800);
  const isNpc = Boolean(options.isNpc);
  const graceHits = Number.isFinite(options.graceHits) ? Math.max(0, Math.floor(options.graceHits)) : 0;
  const burnDuration =
    Number.isFinite(options.burnDuration)
      ? options.burnDuration
      : isNpc
        ? DAMAGE_DEFAULTS.NPC_BURN_DURATION_SEC
        : DAMAGE_DEFAULTS.BURN_DURATION_SEC;

  return {
    hp: safeMax,
    maxHp: safeMax,
    stage: "intact",
    burnTimer: 0,
    burnDuration,
    exploded: false,
    graceHits,
    bumperAbsorbed: 0,
    impactCooldown: 0,
    isNpc,
    damageMultiplier: Number.isFinite(options.damageMultiplier)
      ? options.damageMultiplier
      : isNpc
        ? 1.45
        : 1.0,
  };
}

function ensureDamageState(vehicle) {
  if (!vehicle.damage) {
    const isNpc = Boolean(vehicle.isNpc);
    const maxHp = vehicle.maxHp ?? (isNpc ? 480 : vehicle.spec?.maxHp ?? 800);
    vehicle.damage = createDamageState(maxHp, { isNpc });
  }
  return vehicle.damage;
}

function syncVehicleDamageStage(vehicle) {
  const d = vehicle.damage;
  const prevStage = d.stage;
  d.stage = computeDamageStage(d.hp, d.maxHp, d.exploded);
  if (d.stage === "burning" && prevStage !== "burning" && d.burnTimer <= 0) {
    d.burnTimer = d.burnDuration ?? DAMAGE_DEFAULTS.BURN_DURATION_SEC;
  }
  if (d.exploded) {
    d.stage = "wrecked";
    vehicle.speed = 0;
  }
  vehicle.speedMultiplier = getDamageSpeedMultiplier(d.stage);
  return d.stage;
}

/**
 * Applies collision impact damage proportional to impactSpeed above threshold.
 * For vehicles with remaining `graceHits`, moderate impacts are absorbed by the
 * bumper so initial crashes just bump the car out and keep driving fun.
 */
export function applyImpactDamage(vehicle, impactSpeed, options = {}) {
  if (!vehicle) return { damaged: false, hpLost: 0, stage: "intact", absorbed: false };
  const d = ensureDamageState(vehicle);
  if (d.exploded || d.stage === "burning") {
    return { damaged: false, hpLost: 0, stage: d.stage, absorbed: false };
  }

  const speed = Math.max(0, Number(impactSpeed) || 0);
  const minThreshold =
    options.minImpactSpeed ??
    (d.isNpc ? DAMAGE_DEFAULTS.NPC_MIN_IMPACT_SPEED : DAMAGE_DEFAULTS.MIN_IMPACT_SPEED);

  if (speed < minThreshold) {
    return { damaged: false, hpLost: 0, stage: d.stage, absorbed: false };
  }

  if (!options.ignoreCooldown && d.impactCooldown > 0) {
    return { damaged: false, hpLost: 0, stage: d.stage, absorbed: false };
  }
  d.impactCooldown = DAMAGE_DEFAULTS.IMPACT_COOLDOWN_SEC;

  // Forgiving bumper grace buffer: first few collisions just bump out the car!
  // Extreme full-speed slams (> 26 m/s) still punch through after burning a grace hit.
  if (d.graceHits > 0 && !options.ignoreGrace) {
    d.graceHits -= 1;
    d.bumperAbsorbed += 1;
    if (speed < 26) {
      return { damaged: false, hpLost: 0, stage: d.stage, absorbed: true };
    }
  }

  const scale = options.scale ?? DAMAGE_DEFAULTS.IMPACT_DAMAGE_SCALE;
  // Tank armor shrugs off collision damage too.
  const armorScale = vehicle.modelId === "tank" || vehicle.spec?.id === "tank" ? 0.15 : 1;
  const rawLoss = (speed - minThreshold) * scale * (d.damageMultiplier || 1) * armorScale;
  const hpLost = Math.max(1, Math.round(rawLoss));
  const prevHp = d.hp;
  d.hp = Math.max(0, d.hp - hpLost);
  const actualLost = prevHp - d.hp;
  const stage = syncVehicleDamageStage(vehicle);

  return {
    damaged: actualLost > 0,
    hpLost: actualLost,
    stage,
    absorbed: false,
  };
}

/**
 * Applies direct weapon or explosion blast damage (bypasses bumper grace hits).
 */
export function applyDirectDamage(vehicle, rawDamage, options = {}) {
  if (!vehicle) return { damaged: false, hpLost: 0, stage: "intact" };
  const d = ensureDamageState(vehicle);
  if (d.exploded) return { damaged: false, hpLost: 0, stage: "wrecked" };

  const dmg = Math.max(0, Number(rawDamage) || 0);
  if (dmg <= 0) return { damaged: false, hpLost: 0, stage: d.stage };

  const npcScale = options.isBlast ? 1.25 : d.isNpc ? 1.35 : 1.0;
  // Tank armor: bullets chip (~95% absorbed), explosions still bite (~50%).
  const tank = vehicle.modelId === "tank" || vehicle.spec?.id === "tank" || vehicle.carId === "tank";
  const armorScale = tank ? (options.isBlast ? 0.5 : 0.05) : 1;
  const detonate = options.directRpg && !tank &&
    !["aircraft", "watercraft", "bicycle", "motorcycle"].includes(vehicle.spec?.category);
  const hpLost = detonate ? d.hp : Math.max(1, Math.round(dmg * npcScale * armorScale));
  const prevHp = d.hp;
  d.hp = Math.max(0, d.hp - hpLost);

  // Shooting or blasting an already-burning vehicle accelerates its detonation!
  if (d.stage === "burning" && d.burnTimer > 0.25) {
    d.burnTimer = Math.max(0.15, d.burnTimer - Math.min(0.9, hpLost * 0.025));
  }

  const stage = syncVehicleDamageStage(vehicle);
  // Let the next damage step emit the normal explosion and chain reactions.
  if (detonate) d.burnTimer = 0;
  return {
    damaged: true,
    hpLost: Math.max(prevHp - d.hp, hpLost),
    stage,
  };
}

/**
 * Advances cooldowns, burning countdowns, detonations, and radial chain-reaction blasts.
 * Returns an array of explosion events: `[{ type: "exploded", id, x, z, radius, affectedIds }]`.
 */
export function stepDamageAndExplosions(vehicles = [], dt = 0) {
  const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
  const events = [];
  if (!vehicles || vehicles.length === 0) return events;

  const toDetonate = [];

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (!v || !v.damage) continue;
    const d = v.damage;

    if (d.impactCooldown > 0) {
      d.impactCooldown = Math.max(0, d.impactCooldown - step);
    }

    if (d.stage === "burning" && !d.exploded) {
      d.burnTimer -= step;
      if (d.burnTimer <= 0) {
        toDetonate.push(v);
      }
    }
  }

  const radius = DAMAGE_DEFAULTS.EXPLOSION_RADIUS;

  for (let i = 0; i < toDetonate.length; i++) {
    const src = toDetonate[i];
    if (!src.damage || src.damage.exploded) continue;

    src.damage.exploded = true;
    src.damage.hp = 0;
    src.damage.burnTimer = 0;
    syncVehicleDamageStage(src);

    const affectedIds = [];

    for (let j = 0; j < vehicles.length; j++) {
      const other = vehicles[j];
      if (!other || other === src) continue;
      if (other.damage?.exploded) continue;

      const dx = (other.x || 0) - (src.x || 0);
      const dz = (other.z || 0) - (src.z || 0);
      const dist = Math.hypot(dx, dz);
      if (dist > radius) continue;

      const falloff = Math.max(0.12, 1 - dist / radius);
      const blastDamage = Math.round(DAMAGE_DEFAULTS.EXPLOSION_MAX_DAMAGE * falloff);
      applyDirectDamage(other, blastDamage, { isBlast: true });
      affectedIds.push(other.id ?? other.netId);

      // Physical radial shockwave shove on nearby vehicles!
      const len = dist || 1;
      const nx = dx / len;
      const nz = dz / len;
      const shove = 11 * falloff;
      other.bumpVx = (other.bumpVx || 0) + nx * shove;
      other.bumpVz = (other.bumpVz || 0) + nz * shove;
      if (typeof other.knockbackVx === "number" || other.pathId) {
        other.knockbackVx = (other.knockbackVx || 0) + nx * shove;
        other.knockbackVz = (other.knockbackVz || 0) + nz * shove;
      }
    }

    events.push({
      type: "exploded",
      id: src.id ?? src.netId,
      x: src.x || 0,
      z: src.z || 0,
      radius,
      affectedIds,
    });
  }

  return events;
}

export function repairVehicle(car) {
  car.damage = createDamageState(car.damage?.maxHp ?? car.spec?.maxHp, car.damage ?? {});
  car.speedMultiplier = 1;
  car.deformation?.reset();
}
