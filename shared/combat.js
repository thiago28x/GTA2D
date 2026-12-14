import {
  WEAPONS_BY_ID,
  createLoadout,
  fireWeapon,
  reloadWeapon,
  resolveExplosion,
  intersectRayBox,
  intersectRayCircle,
} from "./weapons.js";
import { isSeatedOpenVehicle } from "./rider-config.js";
import { applyDirectDamage, getDamageSpeedMultiplier } from "./vehicle-damage.js";
import { PLAYER_MODE, VEHICLE_STATE } from "./protocol.js";

export function responderTarget(u) {
  const shape = u.car ? { halfW: 1, halfD: 2.15, heading: u.heading } : { radius: 0.65 };
  return { id: u.id, type: "police", x: u.x, z: u.z, ...shape, ref: u };
}

// Only an attack intent crosses the network. Resolve impacts against room entities.
export class Combat {
  constructor(room) {
    this.room = room;
    this.time = 0;
    this.rockets = [];
  }

  targets(p) {
    const { police, vehicles, colliders } = this.room;
    const list = police.units.filter((u) => u.hp > 0).map(responderTarget);
    for (const n of police.people.npcs) {
      if (!n.dead && !n.dispatched && !n.inVehicle)
        list.push({ id: n.id, type: "npc", x: n.x, z: n.z, radius: 0.65, ref: n });
    }
    for (const v of vehicles.vehicles.values()) {
      if (v.netId === p.vehicleId || v.sinking) continue;
      list.push({
        id: v.netId,
        type: "vehicle",
        x: v.x,
        z: v.z,
        heading: v.heading,
        halfW: v.spec.width / 2 || 0.9,
        halfD: v.spec.length / 2 || 1.85,
      });
    }
    for (const c of colliders) {
      if (c.halfW >= 0.35 || c.halfD >= 0.35) list.push({ ...c, type: "collider", blocker: true });
    }
    return list;
  }

  attack(p, { weaponId, heading }) {
    if (
      typeof weaponId !== "string" ||
      !Object.hasOwn(WEAPONS_BY_ID, weaponId) ||
      !Number.isFinite(heading) ||
      p.mode === PLAYER_MODE.SWIMMING
    )
      return false;
    const weapon = WEAPONS_BY_ID[weaponId];
    if (p.vehicleId && (!weapon.driveBy || !isSeatedOpenVehicle(this.room.vehicles.get(p.vehicleId))))
      return false;
    const loadout = (p.loadout ??= createLoadout());
    const state = loadout.weapons[weaponId];
    // A quiet interval long enough for a reload can refill a partial magazine too.
    if (!weapon.infiniteAmmo && this.time - state.lastFireMs >= weapon.reloadSec * 1000 - 25) {
      reloadWeapon(loadout, weaponId);
    }
    const now = Math.max(this.time, state.lastFireMs + 1000 / weapon.fireRate);
    if (now > this.time + 45 || (state.mag <= 0 && !weapon.infiniteAmmo)) return false;
    const melee = weapon.category === "melee";
    const offset = melee ? 0.35 : 0.65;
    const origin = { x: p.x + Math.sin(heading) * offset, z: p.z + Math.cos(heading) * offset };
    const result = fireWeapon(loadout, weaponId, origin, heading, this.targets(p), now, loadout.rng);
    if (!result.fired) return false;
    if (!melee) {
      // Gunfire is noticeable, but firing into empty space is not itself a crime.
      // Hits on people and officers are scored separately in apply().
      this.room.police.report(p, 0, true);
      for (const n of this.room.police.people.npcs) {
        const d = Math.hypot(n.x - p.x, n.z - p.z);
        if (!n.dead && d > 0 && d < 18 && n.routineId !== "police_patrol") {
          n.reaction = { type: "panic", timer: 3.4, dirX: (n.x - p.x) / d, dirZ: (n.z - p.z) / d };
        }
      }
    }
    if (result.projectile) this.rockets.push({ ...result.projectile, p, ...origin });
    this.apply(p, result.hits);
    return true;
  }

  apply(p, hits) {
    const damaged = new Set();
    for (const { targetType, ref, damage } of hits) {
      if (targetType === "vehicle") {
        if (!ref || ref.state === VEHICLE_STATE.WRECKED || ref.damage?.exploded) continue;
        if (ref.damage) {
          applyDirectDamage(ref, damage);
          ref.speedMultiplier = getDamageSpeedMultiplier(ref.damage.stage);
          ref.dirtyTick = this.room.tickCount;
          if (ref.damage.hp <= 0 && ref.damage.stage === "burning") {
            ref.damage.burnTimer = Math.min(ref.damage.burnTimer || 3.5, 1.5);
          }
        }
        continue;
      }
      if (targetType !== "npc" && targetType !== "police") continue;
      if (ref.dead || ref.hp <= 0) continue;
      const officer = targetType === "police" || ref.routineId === "police_patrol";
      if (!damaged.has(ref)) this.room.police.report(p, officer ? 6 : 3);
      damaged.add(ref);
      ref.hp = Math.max(0, (ref.hp ?? 100) - damage);
      if (ref.hp === 0) {
        p.kills = (p.kills ?? 0) + 1;
        this.room.awardCrime?.(p, officer ? "killPolice" : "killNpc");
      }
      if (targetType === "npc") {
        const d = Math.hypot(ref.x - p.x, ref.z - p.z) || 1;
        ref.dead = !ref.hp;
        ref.respawnTimer = 15;
        ref.reaction = ref.dead
          ? null
          : { type: "panic", timer: 4, dirX: (ref.x - p.x) / d, dirZ: (ref.z - p.z) / d };
      }
    }
  }

  step(dt) {
    this.time += dt * 1000;
    this.rockets = this.rockets.filter((r) => {
      if (this.room.players.get(r.p.id) !== r.p) return false;
      const targets = this.targets(r.p);
      let step = Math.min(r.range, r.speed * dt);
      let impact = false;
      for (const t of targets) {
        const d = t.radius ? intersectRayCircle(r, r.dir, t) : intersectRayBox(r, r.dir, t);
        if (d != null && d <= step) {
          step = d;
          impact = true;
        }
      }
      r.x += r.dir.x * step;
      r.z += r.dir.z * step;
      r.range -= step;
      if (!impact && r.range > 0) return true;
      this.room.police.report(r.p, 3);
      this.apply(r.p, resolveExplosion(r, r.splashRadius, r.damage, targets, r.knockback));
      return false;
    });
  }
}
