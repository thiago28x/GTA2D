import {
  WEAPONS_BY_ID,
  playerLoadout,
  fireWeapon,
  reloadWeapon,
  resolveExplosion,
  traceRocket,
} from "./weapons.js";
import { getSeatedVehicleConfig, isSeatedOpenVehicle } from "./rider-config.js";
import { createFruitTrees, canShakeTree, closeTreeHeading, aimedMeleeContact } from "./fruit-trees.js";
import { S2C, encodeMessage } from "./protocol.js";
import { createEjection } from "./ejection.js";
import { applyDirectDamage, getDamageSpeedMultiplier } from "./vehicle-damage.js";
import { PLAYER_MODE, VEHICLE_STATE } from "./protocol.js";
import { WANTED_POINTS } from "./police.js";
import { isTwoWheeler } from "./vehicle-physics.js";
import { pirateCombatTargets } from "./pirate-combat.js";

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
    this.fruitTrees = createFruitTrees(room.map);
  }

  targets(p) {
    const { police, vehicles, colliders } = this.room;
    const list = police.units.filter((u) => u.hp > 0).map(responderTarget);
    if(this.room.pirates?.boats.size)list.push(...pirateCombatTargets(this.room.pirates.boats.values(),p.x,p.z,140));
    // Opt-in PvP: only your active duel opponent is a player target.
    const duelFoe = this.room.interactions?.duelOpponent(p);
    if (duelFoe && !duelFoe.interior && !duelFoe.pendingRespawn) {
      list.push({ id: duelFoe.id, type: "player", x: duelFoe.x, z: duelFoe.z, radius: 0.65, ref: duelFoe });
    }
    for (const n of police.people.npcs) {
      if (!n.dead && !n.dispatched && !n.companionHidden && !n.inVehicle)
        list.push({ id: n.id, type: "npc", x: n.x, z: n.z, radius: 0.65, ref: n });
    }
    for (const v of vehicles.vehicles.values()) {
      if (v.netId === p.vehicleId || v.sinking) continue;
      // Exposed rider: NPC traffic on a bike / bicycle / boat / open-top is
      // mounted outside, visible, so the rider is a target of their own.
      // Closed cars have no seated config, so their hidden driver is not.
      // Priority: a ray through the rider circle hits the rider, not the
      // vehicle body underneath them.
      const seat = v.state === VEHICLE_STATE.TRAFFIC && !v.driverNetId && !v.riderDead
        ? getSeatedVehicleConfig(v) : null;
      if (seat) {
        const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
        list.push({
          id: `rider_${v.netId}`,
          type: "rider",
          x: v.x + fx * seat.seatLocal.x + fz * seat.seatLocal.z,
          z: v.z + fz * seat.seatLocal.x - fx * seat.seatLocal.z,
          radius: 0.65,
          priority: true,
          ref: v,
        });
      }
      list.push({
        id: v.netId,
        type: "vehicle",
        x: v.x,
        z: v.z,
        heading: v.heading,
        halfW: v.spec.width / 2 || 0.9,
        halfD: v.spec.length / 2 || 1.85,
        ref: v,
      });
    }
    for (const c of colliders) {
      if (c.halfW >= 0.35 || c.halfD >= 0.35) list.push({ ...c, type: "collider", blocker: true });
    }
    return list;
  }

  attack(p, { weaponId, heading, shotId, treeAssist }) {
    if (weaponId === "tankCannon") return this.fireTankCannon(p, heading);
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
    const loadout = (p.loadout ??= playerLoadout());
    const state = loadout.weapons[weaponId];
    if (!state) return false;
    // A quiet interval long enough for a reload can refill a partial magazine too.
    if (!weapon.infiniteAmmo && this.time - state.lastFireMs >= weapon.reloadSec * 1000 - 25) {
      reloadWeapon(loadout, weaponId);
    }
    const now = Math.max(this.time, state.lastFireMs + 1000 / weapon.fireRate);
    if (now > this.time + 45 || (state.mag <= 0 && !weapon.infiniteAmmo)) return false;
    const melee = weapon.category === "melee";
    const offset = melee ? 0.35 : 0.65;
    let origin = { x: p.x + Math.sin(heading) * offset, z: p.z + Math.cos(heading) * offset };
    let targets = this.targets(p);
    if (canShakeTree(weaponId) && !p.vehicleId) targets.push(...this.fruitTrees.near(p.x,p.z));
    const honey = melee && !p.vehicleId && this.room.beachFinds?.honey;
    if (honey) for (const tree of honey.targets.values()) {
      if (!tree.inactive && Math.hypot(tree.x-p.x,tree.z-p.z)<7) targets.push(tree);
    }
    if (treeAssist && melee && !p.vehicleId) {
      if (aimedMeleeContact(p,heading,weapon,targets)) {
        // A new combatant entering a held harvest must not be auto-attacked.
        if (treeAssist.repeat) return false;
      } else if (treeAssist.id == null) {
        targets = []; // Local scenery shake only.
      } else {
        const tree = honey?.targets?.get(treeAssist.id) ?? (canShakeTree(weaponId) && this.fruitTrees.entries.get(treeAssist.id));
        if (!tree || tree.inactive) return false;
        const angle = closeTreeHeading(p,tree,targets);
        if (angle === null) return false;
        heading = angle;
        origin = {x:p.x,z:p.z};
        targets = [tree];
      }
    }
    const result = fireWeapon(loadout, weaponId, origin, heading, targets, now, loadout.rng);
    if (!result.fired) return false;
    if (!melee) {
      // Gunfire is noticeable, but firing into empty space is not itself a crime.
      // Hits on people and officers are scored separately in apply().
      this.room.police.report(p, 0, true);
      for (const n of this.room.police.people.npcs) {
        const d = Math.hypot(n.x - p.x, n.z - p.z);
        if (!n.dead && !n.companionClaim && d > 0 && d < 18 && n.routineId !== "police_patrol") {
          if (n.reaction?.type !== "panic" && !n.inVehicle && !n.dispatched &&
              !result.hits.some(hit => hit.ref === n)) {
            this.room.police.trafficVoiceEvents?.queue("alarm", n);
          }
          n.reaction = { type: "panic", timer: 3.4, dirX: (n.x - p.x) / d, dirZ: (n.z - p.z) / d };
        }
      }
    }
    if (result.projectile) this.rockets.push({ ...result.projectile, p, ...origin,
      shotId: Number.isSafeInteger(shotId) ? shotId : undefined });
    for (const hit of result.hits) {
      if (hit.targetType !== "fruitTree") continue;
      const event = hit.ref?.hive ? honey.knock(hit.targetId,this.time)
        : this.fruitTrees.hit(hit.targetId,weaponId,this.time);
      if (!event) continue;
      const payload = encodeMessage({ type:S2C.PLAYER_EVENT,...event });
      for (const other of this.room.players.values()) {
        // Crop state is small and shared even for players outside the visual range.
        try { other.sendFn(payload); } catch {}
      }
    }
    this.apply(p, result.hits, !melee && !weapon.explosive);
    return true;
  }

  // Tank main gun: not a loadout weapon. Validates the driver really is in
  // a tank, enforces the ~2s reload, and launches a server rocket from the
  // muzzle along the authoritative turret heading.
  fireTankCannon(p, heading) {
    if (!Number.isFinite(heading) || p.mode === PLAYER_MODE.SWIMMING) return false;
    const v = p.vehicleId ? this.room.vehicles.get(p.vehicleId) : null;
    if (!v || v.modelId !== "tank" || v.driverId !== p.id || v.damage?.exploded) return false;
    if (this.time < (p.tankCannonReadyAt || 0)) return false;
    p.tankCannonReadyAt = this.time + 2000;
    const aim = Number.isFinite(v.turretHeading) ? v.turretHeading : heading;
    const dir = { x: Math.sin(aim), z: Math.cos(aim) };
    const origin = { x: v.x + dir.x * 3.4, z: v.z + dir.z * 3.4 };
    this.rockets.push({
      weaponId: "tankCannon", origin, dir, heading: aim,
      speed: 55, range: 120, damage: 1400, splashRadius: 7, knockback: 14,
      p, ...origin,
    });
    // Firing a tank cannon in the city is a five-star event, owned or not.
    this.room.police.reportMax ? this.room.police.reportMax(p) : this.room.police.report(p, 70);
    for (const n of this.room.police.people.npcs) {
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (!n.dead && !n.companionClaim && d > 0 && d < 26 && n.routineId !== "police_patrol" &&
          !n.inVehicle && !n.dispatched) {
        n.reaction = { type: "panic", timer: 3.4, dirX: (n.x - p.x) / d, dirZ: (n.z - p.z) / d };
      }
    }
    return true;
  }

  // Shot-down exposed rider falls off; the vehicle loses its driver and
  // coasts to a stop (bikes tip over). The body is a normal dead NPC with
  // the ejection fall animation, so every client sees the same fall.
  fallOffRider(p, v, shotDown, officer) {
    v.riderDead = true;
    v.trafficData = null;
    v.state = Math.abs(v.speed || 0) > 0.35 ? VEHICLE_STATE.COASTING : VEHICLE_STATE.PARKED;
    v.abandoned = true;
    v.idleTimer = 0;
    v.dirtyTick = this.room.tickCount;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    const rx = fz, rz = -fx; // right vector
    // Fall away from the shooter.
    const side = (v.x - p.x) * rx + (v.z - p.z) * rz >= 0 ? 1 : -1;
    if (["bicycle", "bmxBike", "scooter", "harleyCruiser", "dirtBike", "sportBike", "quadBike"]
      .includes(v.modelId)) v.fallTarget = side * 1.48;
    const carry = Math.min(2.5, Math.abs(v.speed || 0) * 0.3);
    const body = this.room.police.people.spawnNpc({
      x: v.x + rx * side * ((v.spec.width || 1.8) / 2 + 1.1) + fx * carry,
      z: v.z + rz * side * ((v.spec.width || 1.8) / 2 + 1.1) + fz * carry,
      ...(officer ? { routineId: "police_patrol", presetId: "police_officer" } : {}),
      allowWater: true, // boat riders fall in the water beside the boat
    });
    body.heading = v.heading;
    body.hp = 0;
    body.dead = true;
    body.shotDown = shotDown;
    body.deadTimer = 0;
    body.respawnTimer = 15;
    body.reaction = null;
    body.ejection = createEjection(v, body, v.speed || 0, "bike_crash", Math.atan2(rx * side, rz * side));
    if (isTwoWheeler(v)) this.room.police.trafficVoiceEvents?.queue("riderLaunch", body, v);
    body.remaining = 28;
    return body;
  }

  apply(p, hits, gunshot = false, blast = false, rpgTarget = null) {
    const damaged = new Set();
    for (const { targetType, ref, damage } of hits) {
      if(targetType==="pirateCrew"||targetType==="pirateHull"){
        this.room.pirates?.applyHit(p,ref,targetType,damage);
        continue;
      }
      if (targetType === "player") {
        // Duel hit: no wanted level, armor absorbs first.
        if (!ref || ref.pendingRespawn) continue;
        let dmg = damage;
        if (ref.armor > 0) {
          const absorbed = Math.min(ref.armor, dmg);
          ref.armor -= absorbed;
          dmg -= absorbed;
        }
        ref.law.hp = Math.max(0, ref.law.hp - dmg);
        if (ref.law.hp <= 0) void this.room.interactions?.onDuelKill(p, ref);
        continue;
      }
      if (targetType === "rider") {
        if (!ref || ref.riderDead || ref.state !== VEHICLE_STATE.TRAFFIC) continue;
        const officer = /police/i.test(ref.modelId || "");
        ref.riderHp = Math.max(0, (ref.riderHp ?? 100) - damage);
        const killed = ref.riderHp === 0;
        if (!damaged.has(ref)) {
          this.room.police.report(
            p,
            officer
              ? (killed ? WANTED_POINTS.officerKill : WANTED_POINTS.officerHit)
              : (killed ? WANTED_POINTS.pedKill : WANTED_POINTS.pedHit),
          );
        }
        damaged.add(ref);
        if (killed) {
          p.kills = (p.kills ?? 0) + 1;
          this.room.awardCrime?.(p, officer ? "killPolice" : "killNpc");
          const body = this.fallOffRider(p, ref, gunshot, officer);
          if (officer) this.room.police.maybeDropSidearm(body, p);
        }
        continue;
      }
      if (targetType === "vehicle") {
        if (!ref || ref.state === VEHICLE_STATE.WRECKED || ref.damage?.exploded) continue;
        if (ref.damage) {
          const wasBurning = ref.damage.stage === "burning";
          applyDirectDamage(ref, damage, { isBlast: blast, directRpg: ref === rpgTarget });
          if (!wasBurning && ref.damage.stage === "burning") {
            this.room.bumpStat?.(p, "explosionsCaused");
          }
          ref.speedMultiplier = getDamageSpeedMultiplier(ref.damage.stage);
          ref.dirtyTick = this.room.tickCount;
          if (ref.damage.hp <= 0 && ref.damage.stage === "burning") {
            ref.damage.burnTimer = Math.min(ref.damage.burnTimer ?? 3.5, 1.5);
          }
        }
        continue;
      }
      if (targetType !== "npc" && targetType !== "police") continue;
      if (ref.dead || ref.hp <= 0) continue;
      const officer = targetType === "police" || ref.routineId === "police_patrol";
      ref.hp = gunshot && !officer ? 0 : Math.max(0, (ref.hp ?? 100) - damage);
      const killed = ref.hp === 0;
      if (!damaged.has(ref)) {
        this.room.police.report(
          p,
          officer
            ? (killed ? WANTED_POINTS.officerKill : WANTED_POINTS.officerHit)
            : (killed ? WANTED_POINTS.pedKill : WANTED_POINTS.pedHit),
        );
      }
      damaged.add(ref);
      if (killed) {
        if (targetType === "police") ref.killed = true;
        p.kills = (p.kills ?? 0) + 1;
        this.room.awardCrime?.(p, officer ? "killPolice" : "killNpc");
        if (officer) this.room.police.maybeDropSidearm(ref, p);
      }
      if (targetType === "npc") {
        const d = Math.hypot(ref.x - p.x, ref.z - p.z) || 1;
        ref.dead = !ref.hp;
        if (ref.dead) ref.shotDown = gunshot;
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
      const travel = Math.min(r.range, r.speed * dt);
      const hit = traceRocket(r, r.dir, travel, targets);
      const impact = hit?.hitTarget;
      const step = hit?.distance ?? travel;
      r.x += r.dir.x * step;
      r.z += r.dir.z * step;
      r.range -= step;
      if (!impact && r.range > 0) return true;
      this.room.bumpStat?.(r.p, "explosionsCaused");
      this.room.police.report(r.p, WANTED_POINTS.explosion);
      const hits = resolveExplosion(r, r.splashRadius, r.damage, targets, r.knockback);
      this.apply(r.p, hits, false, true, r.weaponId === "rpg" ? impact?.ref : null);
      if (r.weaponId === "rpg" && r.shotId != null) {
        r.p.sendFn?.(encodeMessage({ type: S2C.PLAYER_EVENT, event: "rocketImpact",
          shotId: r.shotId, x: r.x, z: r.z, radius: r.splashRadius,
          hit: hits.length > 0, wreck: impact?.ref?.damage?.burnTimer === 0 &&
            impact.ref.damage.stage === "burning" ? impact.ref.netId : undefined }));
      }
      return false;
    });
  }
}
