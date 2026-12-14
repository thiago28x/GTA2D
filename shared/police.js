import { isPoliceVehicle } from "./vehicle-catalog.js";
import { packUnit } from "./police-wire.js";
import { NpcManager } from "./npc-manager.js";
import { buildRoadLaneGraph } from "./traffic-ai.js";
import { canMoveTo } from "./vehicle-physics.js";
import { intersectRayBox } from "./weapons.js";
import { getRandomRoadsideSpawn } from "./island-math.js";

export const RESPONSE = [
  // points, units, cruiser speed, seconds unseen
  [4, 1, 16, 5],
  [10, 2, 19, 7],
  [18, 3, 22, 9],
  [28, 4, 25, 12],
  [40, 5, 29, 15],
];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const bearing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const point = ({ x, z }) => ({ x, z });
const round = (n) => Math.round(n * 100) / 100;
const forward = (a, h, d) => ({ x: a.x + Math.sin(h) * d, z: a.z + Math.cos(h) * d });

export function newCase() {
  return {
    points: 0,
    stars: 0,
    hp: 100,
    unseen: 0,
    arrest: 0,
    dispatch: 0,
    noise: 0,
    grace: 0,
    notice: 0,
    outcome: "",
    last: null,
    hitDelay: 0,
    respawns: 0,
  };
}

export class Police {
  constructor(room) {
    this.room = room;
    this.people = new NpcManager({ map: room.map, colliders: room.colliders });
    this.people.spawnDefaultPopulation({ strollers: 18, police: 3, drivers: 0 });
    this.units = [];
    this.random = Math.random;
    this.sequence = 0;
    this.budget = Math.max(10, room.maxPlayers * 2);
    this.graph = room.vehicles.trafficGraph ?? buildRoadLaneGraph(room.map, room.colliders);
    this.roads = this.graph.lanes.flatMap((l) => l.samples);
  }

  onVehicleEnter(p, vehicle, approach, wasTraffic) {
    if (isPoliceVehicle(vehicle.modelId)) {
      const targetStars = Math.min(p.law.stars + 2, RESPONSE.length);
      this.report(p, RESPONSE[targetStars - 1][0] - p.law.points);
    } else if (wasTraffic) {
      this.report(p, 2);
    }
    if (!wasTraffic) return;
    this.room.awardCrime?.(p, "carjack");
    // Seated riders are cosmetic until ejected. Reuse the existing landing
    // animation and give the room ownership of the pedestrian from here on.
    const people = this.people;
    const id = "veh_" + vehicle.netId;
    people.drivableVehicles = [{ ...vehicle, id, netState: "traffic", driverNetId: 0 }];
    people.syncDrivers(null);
    const driver = people.notifyVehicleStolen(id, approach);
    if (driver) driver.remaining = 24;
    people.drivableVehicles = [];
  }

  report(p, points, noise = false) {
    const c = p.law;
    if (noise && c.noise > 0) {
      c.last = point(p);
      c.unseen = 0;
      return;
    }
    if (noise) c.noise = 1.4;
    c.points = Math.min(RESPONSE.at(-1)[0], c.points + points);
    c.stars = RESPONSE.filter(([min]) => min <= c.points).length;
    c.unseen = c.notice = 0;
    c.last = point(p);
    c.direction = p.heading + (p.speed < 0 ? Math.PI : 0);
  }

  clear(p, outcome) {
    this.remove(p);
    // Settle the spree pool before the case resets: escape banks it,
    // busted/wasted loses half. Banked points/level are never touched.
    this.room.settleCrimeCase?.(p, outcome, p.law.stars);
    const captured = outcome !== "ESCAPED";
    const fine = captured ? Math.min(p.money || 0, 25 * p.law.stars) : 0;
    const respawns = p.law.respawns + Number(captured);
    p.law = { ...newCase(), outcome, notice: 2.8, grace: captured ? 3 : 0, respawns };
    if (fine) this.room.issueFine(p, fine, outcome);
    if (captured) {
      let spawn;
      for (let i = 0; i < 16; i++) {
        spawn = getRandomRoadsideSpawn(Math.random, this.room.map);
        if (this.valid(spawn, 0.55) && !this.room.vehicles.grid.queryRadius(spawn.x, spawn.z, 3).length)
          break;
      }
      this.room.respawn(p, spawn);
    }
  }

  release(u) {
    if (u.patrol) {
      Object.assign(u.patrol, point(u), {
        dispatched: false,
        hp: u.hp,
        dead: u.hp <= 0,
        respawnTimer: 15,
        reaction: null,
      });
    }
  }

  retireWhere(predicate) {
    this.units = this.units.filter((u) => {
      if (!predicate(u)) return true;
      this.release(u);
      return false;
    });
  }

  remove(p) {
    this.retireWhere((u) => u.owner === p.netId);
  }

  valid(at, radius) {
    return canMoveTo(at.x, at.z, this.room.colliderGrid.query(at.x, at.z, 3), radius, radius, this.room.map);
  }

  visible(a, b) {
    const d = distance(a, b);
    if (d < 0.01) return true;
    const dir = { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
    for (const box of this.room.colliderGrid.query((a.x + b.x) / 2, (a.z + b.z) / 2, d / 2 + 1)) {
      if (box.halfW < 0.35 && box.halfD < 0.35) continue;
      const t = intersectRayBox(a, dir, box);
      if (t != null && t < d) return false;
    }
    return true;
  }

  dispatch(p, squad) {
    const c = p.law;
    const block = c.stars >= 4 && p.vehicleId && squad.length >= 2 && !squad.some((u) => u.block);
    const heading = c.direction;
    const goal = forward(c.last, heading, block ? 38 : squad.length % 2 ? 28 : -26);
    let spawn,
      score = Infinity;
    for (const r of this.roads) {
      const s = distance(r, goal);
      if (s >= score || distance(r, c.last) < 18 || distance(r, c.last) > 47) continue;
      if (this.units.some((u) => distance(u, r) < 6) || !this.valid(r, 1.1)) continue;
      if (this.room.vehicles.grid.queryRadius(r.x, r.z, 3).length) continue;
      spawn = r;
      score = s;
    }
    const patrol =
      !p.vehicleId &&
      !squad.length &&
      this.people.npcs.find(
        (n) =>
          n.routineId === "police_patrol" &&
          !n.dead &&
          !n.dispatched &&
          distance(n, c.last) < 15 &&
          this.visible(n, c.last),
      );
    if (patrol) {
      patrol.dispatched = true;
      spawn = patrol;
    }
    const car = !!spawn && !patrol;
    if (!spawn) {
      for (let i = 0; i < 12; i++) {
        const spot = forward(c.last, (i * Math.PI) / 6, 14);
        if (this.valid(spot, 0.42)) {
          spawn = spot;
          break;
        }
      }
    }
    if (!spawn) return;
    const heavy = c.stars >= 4 && squad.length % 2 === 0;
    this.units.push({
      id: "dispatch_" + ++this.sequence,
      owner: p.netId,
      ...point(spawn),
      car,
      heavy,
      patrol,
      block: !!block && car,
      heading: block && car ? spawn.heading + Math.PI / 2 : bearing(spawn, c.last),
      hp: car ? (heavy ? 220 : 135) : (patrol?.hp ?? 85),
      speed: 0,
      age: 0,
      nextContact: 0,
      cooldown: 1.2,
      shot: 0,
      stuck: 0,
      offset: ((this.sequence % 3) - 1) * 2.8,
      phase: 0,
    });
  }

  // Find a short detour through connected intersections when a building hides
  // the last known position. Cache the route until the next sighting.
  route(a, b) {
    const nodes = this.graph.nodes;
    if (!nodes.length) return [];
    const nearest = (at) => nodes.reduce((best, n) => (distance(n, at) < distance(best, at) ? n : best));
    const start = nearest(a),
      end = nearest(b);
    const queue = [start];
    const via = new Map([[start, null]]);
    for (const node of queue) {
      if (node === end) break;
      for (const lane of node.lanesOut) {
        const next = this.graph.nodesById.get(lane.to);
        if (!next || via.has(next)) continue;
        via.set(next, lane);
        queue.push(next);
      }
    }
    if (!via.has(end)) return [];
    const route = [];
    for (let node = end; node !== start;) {
      const lane = via.get(node);
      route.unshift(...lane.samples.filter((_, i) => i % 4 === 0));
      node = this.graph.nodesById.get(lane.from);
    }
    return route;
  }

  move(u, goal, speed, dt) {
    const d = distance(u, goal);
    const h = bearing(u, goal);
    const turn = Math.atan2(Math.sin(h - u.heading), Math.cos(h - u.heading));
    const maxTurn = dt * (u.speed > 9 ? 3.5 : 7);
    u.heading = u.car ? u.heading + Math.max(-maxTurn, Math.min(maxTurn, turn)) : h;
    const desired = u.car && Math.abs(turn) > 0.9 ? 3 : speed;
    u.speed += Math.max(-25 * dt, Math.min(14 * dt, desired - u.speed));
    const step = Math.min(d, u.speed * dt);
    if (step < 0.01) return;
    for (const angle of [0, 0.55, -0.55, 1.25, -1.25]) {
      const to = forward(u, u.heading + angle, step);
      if (!this.valid(to, u.car ? 1.05 : 0.38)) continue;
      if (
        this.units.some(
          (v) => v !== u && distance(to, v) < (u.car && v.car ? 3.3 : 1) && distance(to, v) < distance(u, v),
        )
      )
        continue;
      Object.assign(u, to);
      u.phase += step * 2;
      u.stuck = 0;
      return;
    }
    u.stuck += dt;
    u.speed = 0;
  }

  stepUnit(u, p, dt, seen) {
    const c = p.law;
    const d = distance(u, p);
    const driving = p.vehicleId != null;
    const fast = driving && Math.abs(p.speed) > 3;
    u.age += dt;
    u.cooldown -= dt;
    if (u.block && u.age > 7) u.block = false;
    if (u.car && !u.block && (u.stuck > 0.8 || (seen && d < 7 && !fast))) {
      u.parked = { ...point(u), heading: u.heading };
      u.car = false;
      const door = forward(u, u.heading + Math.PI / 2, 1.65);
      if (this.valid(door, 0.38)) Object.assign(u, door);
      u.hp = u.heavy ? 120 : 80;
      u.speed = 0;
      u.cooldown = 0.75;
    }
    if (seen && fast && d < (u.car ? 3.3 : 1.65) && u.age >= u.nextContact) {
      const v = this.room.vehicles.get(p.vehicleId);
      v.speed *= u.block ? 0.22 : u.car ? 0.65 : 0.9;
      u.block = false;
      u.nextContact = u.age + 1;
      if (!u.car) {
        u.hp = 0;
        this.report(p, 6);
        p.kills = (p.kills ?? 0) + 1;
        this.room.awardCrime?.(p, "killPolice");
        return;
      }
    }
    if (!u.block) {
      let goal = c.last;
      if (seen) u.route = null;
      if (!seen && !u.route && !this.visible(u, c.last)) u.route = this.route(u, c.last);
      if (u.route?.length) {
        while (u.route.length && distance(u, u.route[0]) < 3) u.route.shift();
        goal = u.route[0] ?? c.last;
      }
      if (seen && fast && u.car) {
        goal = forward(p, p.heading, Math.min(9, Math.max(-9, p.speed * 0.35)));
      } else if (!seen && distance(u, c.last) < 6) {
        goal = forward(c.last, u.age * 0.65 + u.offset, 5);
      }
      const hold = seen && !u.car && d < (c.stars > 1 && !driving ? 5 : driving ? 2.5 : 1.2);
      if (hold) {
        u.heading = bearing(u, p);
        u.speed = 0;
      } else this.move(u, goal, u.car ? RESPONSE[c.stars - 1][2] : 5.7, dt);
    }
    if (!seen || c.grace > 0) return;
    if ((c.stars === 1 || driving) && !u.car && !fast && d < (driving ? 3.4 : 2) && Math.abs(p.speed) < 1.8)
      c.near = true;
    if (c.stars < 2 || u.cooldown > 0 || d > 25 || (u.car && c.stars < 3 && !u.block)) return;
    u.cooldown = 1.6 - c.stars * 0.11;
    u.shot++;
    const hit = c.hitDelay <= 0 && this.random() < (fast ? 0.27 : 0.67) - d * 0.009;
    u.aim = hit ? point(p) : forward(p, bearing(u, p) + Math.PI / 2, this.random() < 0.5 ? 2 : -2);
    u.hit = hit;
    if (hit) {
      c.hp = Math.max(0, c.hp - (driving ? 5 : 8));
      c.hitDelay = 0.48;
    }
  }

  step(dt) {
    const { players, vehicles } = this.room;
    this.people.update(dt, {
      trafficVehicles: [...vehicles.vehicles.values()],
      onNpcHit: ({ npc, vehicle, killed }) => {
        const p = players.get(vehicle.driverId);
        if (!p) return;
        const officer = npc.routineId === "police_patrol";
        this.report(p, officer ? 6 : 3);
        if (killed) {
          p.kills = (p.kills ?? 0) + 1;
          this.room.awardCrime?.(p, officer ? "killPolice" : "killNpc");
        } else {
          this.room.awardCrime?.(p, "runOver");
        }
      },
    });
    for (let i = this.people.npcs.length - 1; i >= 0; i--) {
      const n = this.people.npcs[i];
      if (n.remaining != null && (n.remaining -= dt) <= 0) {
        this.people.npcs.splice(i, 1);
        this.people.npcById.delete(n.id);
      }
    }
    const assigned = new Set(this.units.map((u) => u.owner));
    for (const p of players.values()) {
      const c = p.law;
      for (const k of ["noise", "dispatch", "notice", "grace", "hitDelay"]) c[k] = Math.max(0, c[k] - dt);
      if (!c.stars) continue;
      const squad = this.units.filter((u) => u.owner === p.netId && u.hp > 0);
      const [, count, , escape] = RESPONSE[c.stars - 1];
      let spotted = false;
      c.near = false;
      for (const u of squad) {
        const d = distance(u, p);
        const seen = d < 42 && this.visible(u, p);
        if (seen) {
          spotted = true;
          c.last = point(p);
          c.direction = p.heading + (p.speed < 0 ? Math.PI : 0);
        }
        this.stepUnit(u, p, dt, seen);
        if (d > 75 || u.stuck > 3) u.hp = 0;
      }
      if (c.hp <= 0) {
        this.clear(p, "WASTED");
        continue;
      }
      c.arrest = c.near ? c.arrest + dt : 0;
      if (c.arrest >= 1.5) {
        this.clear(p, "BUSTED");
        continue;
      }
      c.unseen = spotted ? 0 : c.unseen + dt;
      if (c.unseen >= escape) {
        this.clear(p, "ESCAPED");
        continue;
      }
      // Reserve one slot for every player without a responder.
      const reserve = players.size - assigned.size;
      if (
        c.dispatch <= 0 &&
        squad.length < count &&
        c.unseen < 2.5 &&
        this.units.length < this.budget - (squad.length ? reserve : 0)
      ) {
        this.dispatch(p, squad);
        assigned.add(p.netId);
        c.dispatch = 1.4;
      }
    }
    this.retireWhere((u) => u.hp <= 0);
  }

  snapshot(p) {
    const c = p.law;
    const nearby = (a) => distance(p, a) < Math.min(68, this.room.interestRadius);
    // At most ten entity updates per second. Always send personal timers.
    const send = p.nextPoliceTick == null || this.room.tickCount >= p.nextPoliceTick;
    if (send) p.nextPoliceTick = this.room.tickCount + Math.ceil(this.room.tickRate / 10);
    const units = send ? this.units.filter(nearby) : [];
    if (units.length > 12) {
      const priority = (u) => (u.owner === p.netId ? -1 : distance(p, u));
      units.sort((a, b) => priority(a) - priority(b));
      units.length = 12;
    }
    return {
      kills: p.kills,
      stars: c.stars,
      hp: c.hp,
      fine: c.fine,
      outcome: c.notice > 0 ? c.outcome : "",
      respawns: c.respawns,
      arrest: round(c.arrest / 1.5),
      search: c.stars && c.unseen > 1 ? round(RESPONSE[c.stars - 1][3] - c.unseen) : 0,
      last: c.unseen > 1 ? c.last : null,
      units: send ? units.map(packUnit) : undefined,
      people: send
        ? this.people.npcs
            .filter((n) => !n.dispatched && nearby(n))
            .map((n) => [
              n.id,
              round(n.x),
              round(n.z),
              round(n.heading),
              n.presetId,
              n.pose,
              round(n.animPhase),
              n.routineId === "police_patrol" ? 1 : 0,
              n.dead ? 1 : 0,
              ...(n.ejection ? [n.ejection] : []),
            ])
        : undefined,
    };
  }
}
