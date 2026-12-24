import { createAmbientLifeChatter } from "./ambient-life-lines.js";
import { isPoliceVehicle } from "./vehicle-catalog.js";
import { VEHICLE_STATE } from "./protocol.js";
import { isPlayerInWater } from "./player-physics.js";
import { POLICE_SIDEARM_DROP } from "./pickups.js";
import { packUnit } from "./police-wire.js";
import { visiblePedestrianRows } from "./room-snapshot-frame.js";
import { NpcManager } from "./npc-manager.js";
import { createNightWorkerLineEmitter, isNightTime } from "./night-workers.js";
import { createNpcTrafficVoiceEvents } from "./npc-traffic-voice.js";
import { BOAT_OVERBOARD, BOAT_OVERBOARD_DURATION } from "./boat-takeover.js";
import { buildRoadLaneGraph } from "./traffic-ai.js";
import { canMoveTo } from "./vehicle-physics.js";
import { intersectRayBox } from "./weapons.js";

export const CAPTURE_FINE_PER_STAR = 25;
import { getRandomRoadsideSpawn } from "./island-math.js";
import { findCivicRespawn } from "./civic-respawn.js";
import { authoredResprayGarage, resprayGarage } from "./pay-n-spray-location.js";
import { RESPRAY_RADIUS } from "./respray-checkout.js";
import { extractGaragesFromMap } from "./vehicle-ownership.js";

const RESPONDER_BODY_SECONDS = 12;
const MAX_RESPONDER_BODIES = 24;

export const RESPONSE = [
  // points, units, cruiser speed, seconds unseen
  [6, 1, 12.5, 5],
  [16, 2, 14.5, 7],
  [30, 3, 16.5, 9],
  [48, 4, 18.5, 12],
  [70, 5, 21.0, 15],
];

export const WANTED_POINTS = {
  pedHit: 0.5,
  pedKill: 1,
  carjack: 1,
  vehicleCrash: 1,
  explosion: 2,
  officerHit: 6,
  officerKill: 10,
};

const SUB_STAR_DECAY_DELAY = 12;
const SUB_STAR_DECAY_RATE = 0.5;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const bearing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const point = ({ x, z }) => ({ x, z });
const round = (n) => Math.round(n * 100) / 100;
const forward = (a, h, d) => ({ x: a.x + Math.sin(h) * d, z: a.z + Math.cos(h) * d });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const shortestAngle = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const carRadius = (heavy) => (heavy ? 1.54 : 1.44);

function carCircles(pose, heavy) {
  const axle = heavy ? 0.96 : 0.92;
  const r = heavy ? 0.9 : 0.84;
  const sx = Math.sin(pose.heading) * axle;
  const sz = Math.cos(pose.heading) * axle;
  return [
    { x: pose.x + sx, z: pose.z + sz, r },
    { x: pose.x - sx, z: pose.z - sz, r },
  ];
}

function carOverlap(poseA, heavyA, poseB, heavyB, pad = 0) {
  const ca = carCircles(poseA, heavyA);
  const cb = carCircles(poseB, heavyB);
  const cdx = poseB.x - poseA.x;
  const cdz = poseB.z - poseA.z;
  const cDist = Math.hypot(cdx, cdz);
  const cnx = cDist < 1e-4 ? Math.cos(poseA.heading) : cdx / cDist;
  const cnz = cDist < 1e-4 ? -Math.sin(poseA.heading) : cdz / cDist;
  let best = null;
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      const dx = cb[j].x - ca[i].x;
      const dz = cb[j].z - ca[i].z;
      const minD = ca[i].r + cb[j].r + pad;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq);
        const crossed = cDist >= 1e-4 && dx * cnx + dz * cnz < 0;
        const depth = crossed ? minD + d : minD - d;
        if (!best || depth > best.depth) {
          best = {
            nx: crossed || d < 1e-4 ? cnx : dx / d,
            nz: crossed || d < 1e-4 ? cnz : dz / d,
            depth,
          };
        }
      }
    }
  }
  return best;
}

function carCircleOverlap(pose, heavy, cx, cz, cr, pad = 0) {
  const circles = carCircles(pose, heavy);
  const cdx = cx - pose.x;
  const cdz = cz - pose.z;
  const cDist = Math.hypot(cdx, cdz);
  const cnx = cDist < 1e-4 ? Math.cos(pose.heading) : cdx / cDist;
  const cnz = cDist < 1e-4 ? -Math.sin(pose.heading) : cdz / cDist;
  let best = null;
  for (let i = 0; i < 2; i++) {
    const dx = cx - circles[i].x;
    const dz = cz - circles[i].z;
    const minD = circles[i].r + cr + pad;
    const dSq = dx * dx + dz * dz;
    if (dSq < minD * minD) {
      const d = Math.sqrt(dSq);
      const crossed = cDist >= 1e-4 && dx * cnx + dz * cnz < 0;
      const depth = crossed ? minD + d : minD - d;
      if (!best || depth > best.depth) {
        best = {
          nx: crossed || d < 1e-4 ? cnx : dx / d,
          nz: crossed || d < 1e-4 ? cnz : dz / d,
          depth,
        };
      }
    }
  }
  return best;
}

function roadAlignedHeading(spawn, target) {
  const toTarget = bearing(spawn, target);
  if (spawn.heading == null) return toTarget;
  return Math.abs(shortestAngle(spawn.heading, toTarget)) <= Math.PI / 2
    ? spawn.heading
    : spawn.heading + Math.PI;
}

function garageArrestProtection(map) {
  // A home driveway is not a public safe zone for nearby pedestrians.
  const garages = extractGaragesFromMap(map, { includeProperties: false });
  const respray = resprayGarage(map);
  const building = authoredResprayGarage(map);
  return (p) => {
    if (garages.some((garage) => distance(p, garage) <= garage.radius)) return true;
    if (!respray) return false;
    if (distance(p, respray.apron) <= RESPRAY_RADIUS ||
        distance(p, respray.approach) <= RESPRAY_RADIUS) return true;

    // The open service bay is part of the map, so it has no interior flag.
    const [x, , z] = building.pos;
    const { x: sin, z: cos } = respray.facing;
    const dx = p.x - x;
    const dz = p.z - z;
    return Math.abs(dx * cos - dz * sin) <= 2.96 * building.scale &&
      Math.abs(dx * sin + dz * cos) <= 6 * building.scale;
  };
}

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
    this.isInGarageArrestZone = garageArrestProtection(room.map);
    this.people = new NpcManager({ map: room.map, colliders: room.colliders });
    this.people.spawnDefaultPopulation({ police: 3, drivers: 0 });
    const beaches = this.people.spawnBeachPopulation();
    this.people.configureAmbientLife(beaches,room.buildingAnchors,room.doors,room.reuseAmbientGeometry);
    this.onAmbientLifeLine = this.people.ambientLife ? createAmbientLifeChatter(room) : undefined;
    this.people.syncNightWorkers(isNightTime(room.getWorldTime?.()));
    this.trafficVoiceEvents = createNpcTrafficVoiceEvents(room);
    this.nightWorkerLines = createNightWorkerLineEmitter(room);
    this.units = [];
    this.fallenResponders = []; // Officer bodies; abandoned cruisers live in the vehicle registry.
    this.overboardPilots = []; // Short-lived cosmetic actors, not pedestrian AI.
    this.random = Math.random;
    this.sidearmDropRandom = Math.random;
    this.sidearmDrops = new Map();
    this.sidearmDropCooldowns = [];
    this.sidearmDropSequence = 0;
    this.sequence = 0;
    this.budget = Math.max(10, room.maxPlayers * 2);
    this.graph = room.vehicles.trafficGraph ?? buildRoadLaneGraph(room.map, room.colliders);
    this.roads = this.graph.lanes.flatMap((l) => l.samples);
  }

  // Instant five stars (stealing / firing a tank).
  reportMax(p) {
    this.report(p, RESPONSE.at(-1)[0] - p.law.points);
  }

  onVehicleEnter(p, vehicle, approach, wasTraffic, waterPilotWasDown = false) {
    if (vehicle.pursuitCruiser === "parked") vehicle.pursuitCruiser = "taken";
    if (vehicle.modelId === "tank" && vehicle.ownerId !== p.id) {
      // Stealing a tank is a five-star event; driving your own is not.
      this.reportMax(p);
    } else if (isPoliceVehicle(vehicle.modelId)) {
      const targetStars = Math.min(p.law.stars + 2, RESPONSE.length);
      this.report(p, RESPONSE[targetStars - 1][0] - p.law.points);
    } else if (wasTraffic) {
      this.report(p, WANTED_POINTS.carjack);
    }
    if (!wasTraffic) return;
    this.room.awardCrime?.(p, "carjack");
    if (waterPilotWasDown) return;
    // Seated riders are cosmetic until ejected. Reuse the existing landing
    // animation and give the room ownership of the pedestrian from here on.
    const people = this.people;
    const id = "veh_" + vehicle.netId;
    people.drivableVehicles = [{ ...vehicle, id, netState: "traffic", driverNetId: 0 }];
    people.syncDrivers(null);
    const driver = people.notifyVehicleStolen(id, approach);
    if (driver?.ejection?.variant === BOAT_OVERBOARD) {
      this.overboardPilots.push(driver);
    } else if (driver) {
      driver.remaining = 24;
      this.trafficVoiceEvents.queue("stolen", driver, vehicle);
    }
    people.drivableVehicles = [];
  }

  // Story scripts can request a minimum response, but only in the isolated
  // Workshop. Reuse normal dispatch/search state; never lower or refresh
  // existing heat when the requested stars are already met.
  raiseTo(p, stars) {
    if (!this.room.docksidePlaytest?.workshop || !p?.law || p.interior ||
        this.room.players.get(p.id) !== p ||
        !Number.isInteger(stars) || stars < 1 || stars > RESPONSE.length ||
        p.law.stars >= stars) return false;
    const points = RESPONSE[stars - 1][0] - p.law.points;
    if (!(points > 0)) return false;
    this.report(p, points);
    return true;
  }

  report(p, points, noise = false) {
    if (p.pendingRespawn) return;
    const c = p.law;
    if (noise && c.noise > 0) {
      c.last = point(p);
      c.unseen = 0;
      return;
    }
    if (noise) c.noise = 1.4;
    c.points = Math.min(RESPONSE.at(-1)[0], c.points + points);
    const prevStars = c.stars;
    c.stars = RESPONSE.filter(([min]) => min <= c.points).length;
    if (c.stars > prevStars) this.room.bumpStat?.(p, "starsEarned", c.stars - prevStars);
    c.unseen = c.notice = 0;
    c.last = point(p);
    c.direction = p.heading + (p.speed < 0 ? Math.PI : 0);
  }

  clear(p, outcome) {
    if (outcome === "WASTED") {
      this.room.bumpStat?.(p, "timesWasted");
      if (p.lastCopHitAt && Date.now() - p.lastCopHitAt < 10000) {
        this.room.bumpStat?.(p, "deathsByCop");
      } else if (p.mode === "swim") {
        this.room.bumpStat?.(p, "deathsByDrowning");
      }
    } else if (outcome === "BUSTED") {
      this.room.bumpStat?.(p, "timesBusted");
    }
    this.remove(p);
    // Settle the spree pool before the case resets: escape banks it,
    // busted/wasted loses half. Banked points/level are never touched.
    this.room.settleCrimeCase?.(p, outcome, p.law.stars);
    const captured = outcome !== "ESCAPED";
    const fine = captured ? Math.min(p.money || 0, CAPTURE_FINE_PER_STAR * p.law.stars) : 0;
    const respawns = p.law.respawns + Number(captured);
    p.law = { ...newCase(), outcome, notice: 2.8, grace: captured ? 3 : 0, respawns };
    if (fine) this.room.issueFine(p, fine, outcome);
    if (captured) {
      let spawn = findCivicRespawn(this.room, p, outcome);
      if (!spawn) {
        spawn = this.room.missionSafehouseSpawn?.(p);
        if (spawn && !this.valid(spawn, .55)) spawn = null;
      }
      if (!spawn) for (let i = 0; i < 16; i++) {
        spawn = getRandomRoadsideSpawn(Math.random, this.room.map);
        if (this.valid(spawn, 0.55) && !this.room.vehicles.grid.queryRadius(spawn.x, spawn.z, 3).length)
          break;
      }
      this.room.respawn(p, spawn);
    }
  }

  maybeDropSidearm(officer, player) {
    const { tickCount: tick, tickRate, map } = this.room;
    const cfg = POLICE_SIDEARM_DROP;
    if (officer.car || player.interior || this.sidearmDrops.size >= cfg.roomLimit) return;
    const at = point(officer);
    if (!Number.isFinite(at.x) || !Number.isFinite(at.z) ||
        isPlayerInWater(at.x, at.z, undefined, map) || !this.valid(at, 0.26)) return;

    // Nearby players share the same location cooldown. Rotating who lands the
    // last hit at one spawn does not turn the response into an ammo source.
    this.sidearmDropCooldowns = this.sidearmDropCooldowns.filter((entry) => entry.until > tick);
    if (this.sidearmDropCooldowns.some((entry) =>
      entry.playerId === player.id || distance(entry, at) < cfg.cooldownRadius)) return;
    if (this.sidearmDropRandom() >= cfg.chance) return;
    const id = "police-drop:" + ++this.sidearmDropSequence;
    this.sidearmDrops.set(id, {
      id, ...at, type: cfg.type, weaponId: cfg.weaponId, amount: cfg.amount,
      expiresTick: tick + cfg.lifetimeSec * tickRate,
    });
    this.sidearmDropCooldowns.push({ ...at, playerId: player.id, until: tick + cfg.cooldownSec * tickRate });
  }

  discardUnclaimedCruiser(vehicleId) {
    const car = this.room.vehicles.get(vehicleId);
    if (car?.pursuitCruiser === "parked" && car.driverId == null) {
      this.room.vehicles.removeVehicle(car.netId);
    }
  }

  release(u) {
    const killedOnFoot = u.killed && u.hp <= 0 && !u.car;
    if (!killedOnFoot || u.patrol) this.discardUnclaimedCruiser(u.parkedVehicleId);
    if (u.patrol) {
      Object.assign(u.patrol, point(u), {
        dispatched: false,
        hp: u.hp,
        dead: u.hp <= 0,
        respawnTimer: 15,
        reaction: null,
      });
      if (killedOnFoot) {
        u.patrol.fallenUnitId = u.id;
        u.patrol.heading = u.heading;
      }
    } else if (killedOnFoot) {
      // Fresh foot responders have no ambient pedestrian to hand back.
      // Keep their visual identity for the same landing animation, not a live unit.
      if (this.fallenResponders.length >= MAX_RESPONDER_BODIES) {
        this.discardUnclaimedCruiser(this.fallenResponders.shift().parkedVehicleId);
      }
      this.fallenResponders.push({
        id: u.id, ...point(u), heading: u.heading, dead: true,
        presetId: u.heavy ? "police_sgt" : "police_officer",
        routineId: "police_patrol", pose: "idle", animPhase: 0,
        parkedVehicleId: u.parkedVehicleId,
        remaining: RESPONDER_BODY_SECONDS,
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
      if (s >= score || distance(r, c.last) < 22 || distance(r, c.last) > 52) continue;
      if (
        this.units.some((u) => distance(u, r) < 8) ||
        !this.valid(r, 1.55)
      )
        continue;
      if (this.room.vehicles.grid.queryRadius(r.x, r.z, 4).length) continue;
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
      heading: block && car ? spawn.heading + Math.PI / 2 : car ? roadAlignedHeading(spawn, c.last) : bearing(spawn, c.last),
      hp: car ? (heavy ? 220 : 135) : (patrol?.hp ?? 85),
      speed: 0,
      age: 0,
      nextContact: 0,
      cooldown: 1.5,
      shot: 0,
      stuck: 0,
      reverseTimer: 0,
      reverseTurn: 1,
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

  carBlockedAt(u, pose, pad = 0, ignoreVehicleId = null) {
    if (!this.valid(pose, carRadius(u.heavy))) return true;
    for (const v of this.units) {
      if (v === u) continue;
      if (v.car && carOverlap(pose, u.heavy, v, v.heavy, pad)) return true;
    }
    const nearVehIds = this.room.vehicles.grid.queryRadius(pose.x, pose.z, 5);
    for (const id of nearVehIds) {
      if (id === ignoreVehicleId) continue;
      const w = this.room.vehicles.get(id);
      if (!w || (w.altitude || 0) > 2.5) continue;
      const wr = (w.spec?.radius ?? 1.44) * 0.85;
      const hit = w.pursuitCruiser === "parked"
        ? carOverlap(pose, u.heavy, w, w.modelId === "policeSUV", pad)
        : carCircleOverlap(pose, u.heavy, w.x, w.z, wr, pad);
      if (hit) return true;
    }
    return false;
  }

  aheadSlowdown(u, ignoreVehicleId = null) {
    const fx = Math.sin(u.heading);
    const fz = Math.cos(u.heading);
    let minGap = Infinity;
    let leadSpeed = 0;
    const check = (ox, oz, oSpeed) => {
      const dx = ox - u.x;
      const dz = oz - u.z;
      const along = dx * fx + dz * fz;
      if (along <= 0.5 || along > 7.5) return;
      const lateral = Math.abs(dx * fz - dz * fx);
      if (lateral > 2.1) return;
      if (along < minGap) {
        minGap = along;
        leadSpeed = oSpeed;
      }
    };
    for (const v of this.units) {
      if (v === u) continue;
      if (v.car) check(v.x, v.z, Math.max(0, v.speed));
    }
    for (const id of this.room.vehicles.grid.queryRadius(u.x + fx * 3.5, u.z + fz * 3.5, 5)) {
      if (id === ignoreVehicleId) continue;
      const w = this.room.vehicles.get(id);
      if (!w || (w.altitude || 0) > 2.5) continue;
      check(w.x, w.z, Math.max(0, w.speed || 0));
    }
    if (minGap === Infinity) return null;
    if (minGap < 4.2) return Math.min(2.0, leadSpeed * 0.6);
    const t = (minGap - 4.2) / 3.3;
    return leadSpeed + t * 8;
  }

  driveCar(u, goal, speed, dt, ignoreVehicleId = null) {
    const d = distance(u, goal);
    const rad = carRadius(u.heavy);
    const turnRate = u.heavy ? 2.1 : 2.4;

    if (u.reverseTimer > 0) {
      u.reverseTimer = Math.max(0, u.reverseTimer - dt);
      const desiredRev = -4.2;
      u.speed += clamp(desiredRev - u.speed, -16 * dt, 12 * dt);
      u.heading += u.reverseTurn * 1.9 * dt;
      const back = forward(u, u.heading, u.speed * dt);
      if (!this.carBlockedAt(u, { ...back, heading: u.heading }, 0, ignoreVehicleId)) {
        Object.assign(u, back);
        u.phase += Math.abs(u.speed * dt) * 2;
        u.stuck = Math.max(0, u.stuck - dt);
      } else {
        u.reverseTimer = 0;
        u.speed = 0;
        u.stuck += dt;
      }
      return;
    }

    const rawH = bearing(u, goal);
    let steerH = rawH;
    const look = clamp(Math.abs(u.speed) * 0.42 + 2.4, 3.0, 7.2);
    const checkDir = (h) => {
      const mid = forward(u, h, look * 0.52);
      if (this.carBlockedAt(u, { ...mid, heading: h }, 0.15, ignoreVehicleId)) return false;
      const far = forward(u, h, look);
      return !this.carBlockedAt(u, { ...far, heading: h }, 0.15, ignoreVehicleId);
    };
    if (!checkDir(rawH)) {
      const pref = u.offset >= 0 ? 1 : -1;
      const offsets = [0.35, -0.35, 0.72, -0.72, 1.1, -1.1].map((a) => a * pref);
      for (const off of offsets) {
        if (checkDir(rawH + off)) {
          steerH = rawH + off;
          break;
        }
      }
    }

    const turn = shortestAngle(u.heading, steerH);
    const turnScale = clamp(Math.abs(u.speed) / 3.8, 0.24, 1);
    const maxTurn = turnRate * turnScale * dt;
    u.heading += clamp(turn, -maxTurn, maxTurn);

    const turnCos = Math.cos(Math.min(Math.abs(turn), Math.PI * 0.52));
    let desired = speed * Math.max(0.28, turnCos);
    const gapLimit = this.aheadSlowdown(u, ignoreVehicleId);
    if (gapLimit != null) desired = Math.min(desired, gapLimit);
    u.speed += clamp(desired - u.speed, -18 * dt, 9.5 * dt);

    const step = Math.min(d, Math.max(0, u.speed * dt));
    if (step < 0.005) return;
    const next = forward(u, u.heading, step);
    if (!this.carBlockedAt(u, { ...next, heading: u.heading }, 0, ignoreVehicleId)) {
      Object.assign(u, next);
      u.phase += step * 2;
      u.stuck = Math.max(0, u.stuck - dt * 2);
      return;
    }

    // Blocked directly ahead: brake smoothly and initiate a reverse maneuver instead of sliding sideways.
    u.speed *= 0.35;
    u.stuck += dt;
    if (u.stuck > 0.35) {
      const leftClear = !this.carBlockedAt(u, { ...forward(u, u.heading + 0.7, 3.2), heading: u.heading + 0.7 }, 0, ignoreVehicleId);
      const rightClear = !this.carBlockedAt(u, { ...forward(u, u.heading - 0.7, 3.2), heading: u.heading - 0.7 }, 0, ignoreVehicleId);
      u.reverseTurn = leftClear && !rightClear ? -1 : rightClear && !leftClear ? 1 : u.offset >= 0 ? 1 : -1;
      u.reverseTimer = 0.65;
    }
    // Keep radius referenced so wall clearances stay consistent.
    void rad;
  }

  move(u, goal, speed, dt, ignoreVehicleId = null) {
    if (u.car) {
      this.driveCar(u, goal, speed, dt, ignoreVehicleId);
      return;
    }
    const d = distance(u, goal);
    const h = bearing(u, goal);
    u.heading = h;
    u.speed += clamp(speed - u.speed, -20 * dt, 14 * dt);
    const step = Math.min(d, Math.max(0, u.speed * dt));
    if (step < 0.01) return;
    for (const angle of [0, 0.55, -0.55, 1.25, -1.25]) {
      const to = forward(u, u.heading + angle, step);
      if (!this.valid(to, 0.38)) continue;
      if (
        this.units.some(
          (v) => v !== u && distance(to, v) < 1 && distance(to, v) < distance(u, v),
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

  resolveCarCollisions() {
    const cars = [];
    for (const u of this.units) {
      if (u.car) cars.push({ unit: u, pose: u, heavy: u.heavy, movable: !u.block });
    }
    const tryMove = (pose, heavy, dx, dz) => {
      const nx = pose.x + dx;
      const nz = pose.z + dz;
      if (!this.valid({ x: nx, z: nz }, carRadius(heavy))) return false;
      pose.x = nx;
      pose.z = nz;
      return true;
    };

    // 1. Active police cruiser vs active police cruiser.
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) {
          const a = cars[i];
          const b = cars[j];
          const hit = carOverlap(a.pose, a.heavy, b.pose, b.heavy, 0.04);
          if (!hit) continue;
          const push = hit.depth + 0.02;
          const moveA = a.movable && b.movable ? push * 0.5 : a.movable ? push : 0;
          const moveB = a.movable && b.movable ? push * 0.5 : b.movable ? push : 0;
          const okA = moveA > 0 ? tryMove(a.pose, a.heavy, -hit.nx * moveA, -hit.nz * moveA) : false;
          const okB = moveB > 0 ? tryMove(b.pose, b.heavy, hit.nx * moveB, hit.nz * moveB) : false;
          if (!okA && moveA > 0 && b.movable) tryMove(b.pose, b.heavy, hit.nx * moveA, hit.nz * moveA);
          if (!okB && moveB > 0 && a.movable) tryMove(a.pose, a.heavy, -hit.nx * moveB, -hit.nz * moveB);
          // Dampen closing speed so cruisers do not grind into each other.
          if (a.movable) {
            const closingA = (Math.sin(a.pose.heading) * hit.nx + Math.cos(a.pose.heading) * hit.nz) * a.unit.speed;
            if (closingA > 0) a.unit.speed = Math.max(0, a.unit.speed - closingA * 0.85);
          }
          if (b.movable) {
            const closingB = (Math.sin(b.pose.heading) * -hit.nx + Math.cos(b.pose.heading) * -hit.nz) * b.unit.speed;
            if (closingB > 0) b.unit.speed = Math.max(0, b.unit.speed - closingB * 0.85);
          }
        }
      }
    }

    // 2. Police cars vs world vehicles (traffic, parked, player-driven).
    for (const c of cars) {
      const nearIds = this.room.vehicles.grid.queryRadius(c.pose.x, c.pose.z, 5);
      for (const id of nearIds) {
        const w = this.room.vehicles.get(id);
        if (!w || (w.altitude || 0) > 2.5) continue;
        const wr = (w.spec?.radius ?? 1.44) * 0.85;
        const parkedCruiser = w.pursuitCruiser === "parked";
        const hit = parkedCruiser
          ? carOverlap(c.pose, c.heavy, w, w.modelId === "policeSUV", 0.02)
          : carCircleOverlap(c.pose, c.heavy, w.x, w.z, wr, 0.02);
        if (!hit) continue;
        const push = hit.depth + 0.02;
        const wLocked = parkedCruiser || Boolean(w.damage?.exploded);
        const shareC = c.movable && !wLocked ? 0.5 : c.movable ? 1 : 0;
        const shareW = 1 - shareC;
        const okC = shareC > 0 ? tryMove(c.pose, c.heavy, -hit.nx * push * shareC, -hit.nz * push * shareC) : false;
        const wx = w.x + hit.nx * push * (okC ? shareW : 1);
        const wz = w.z + hit.nz * push * (okC ? shareW : 1);
        if (!wLocked && this.valid({ x: wx, z: wz }, w.spec?.radius ?? 1.44)) {
          const prevX = w.x;
          const prevZ = w.z;
          w.x = wx;
          w.z = wz;
          if (w.trafficData) {
            w.trafficData.knockbackX += w.x - prevX;
            w.trafficData.knockbackZ += w.z - prevZ;
            w.trafficData.x = w.x;
            w.trafficData.z = w.z;
          }
          if (w.driverId) {
            const driver = this.room.players.get(w.driverId);
            if (driver) {
              driver.x = w.x;
              driver.z = w.z;
            }
          }
          w.dirtyTick = this.room.tickCount;
          this.room.vehicles.grid.upsert(w.netId, w.x, w.z);
        } else if (c.movable && shareW > 0) {
          tryMove(c.pose, c.heavy, -hit.nx * push * shareW, -hit.nz * push * shareW);
        }
        if (c.movable) {
          const closing = (Math.sin(c.pose.heading) * hit.nx + Math.cos(c.pose.heading) * hit.nz) * c.unit.speed;
          if (closing > 0) c.unit.speed = Math.max(0, c.unit.speed - closing * 0.8);
        }
      }
    }
  }

  stepUnit(u, p, dt, seen) {
    const c = p.law;
    const d = distance(u, p);
    const driving = p.vehicleId != null;
    const fast = driving && Math.abs(p.speed) > 3;
    u.age += dt;
    u.cooldown -= dt;
    if (u.block && u.age > 7) u.block = false;
    if (u.car && !u.block && (u.stuck > 2.4 || (seen && d < 6.5 && !fast && Math.abs(u.speed) < 4.5))) {
      // The cruiser becomes a regular enterable vehicle only after the officer
      // vacates it. The live dispatch unit continues on foot and can be retired
      // independently once a player has taken the car.
      const cruiser = this.room.vehicles.spawnVehicle({
        modelId: u.heavy ? "policeSUV" : "policeCruiser",
        ...point(u), heading: u.heading, state: VEHICLE_STATE.PARKED,
        tick: this.room.tickCount,
      });
      cruiser.pursuitCruiser = "parked";
      cruiser.parkingSpot = null; // No authored bay or automatic respawn.
      u.parkedVehicleId = cruiser.netId;
      // Send the officer's transition with the vehicle spawn instead of
      // showing their old pursuit-car model until the next police update.
      for (const observer of this.room.players.values()) {
        if (distance(observer, cruiser) <= this.room.interestRadius) observer.nextPoliceTick = null;
      }
      u.car = false;
      const door = forward(u, u.heading + Math.PI / 2, 1.65);
      if (this.valid(door, 0.38)) Object.assign(u, door);
      u.hp = u.heavy ? 120 : 80;
      u.speed = 0;
      u.cooldown = 0.9;
    }
    if (seen && fast && d < (u.car ? 3.3 : 1.65) && u.age >= u.nextContact) {
      const v = this.room.vehicles.get(p.vehicleId);
      v.speed *= u.block ? 0.22 : u.car ? 0.65 : 0.9;
      u.block = false;
      u.nextContact = u.age + 1;
      if (!u.car) {
        u.hp = 0;
        u.killed = true;
        this.report(p, WANTED_POINTS.officerKill);
        p.kills = (p.kills ?? 0) + 1;
        this.room.awardCrime?.(p, "killPolice");
        this.maybeDropSidearm(u, p);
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
        const lead = clamp(p.speed * 0.25, -6, 6) - Math.abs(u.offset) * 0.45;
        const base = forward(p, p.heading, lead);
        goal = d > 7 ? forward(base, p.heading + Math.PI / 2, u.offset * 0.75) : base;
      } else if (!seen && distance(u, c.last) < 6) {
        goal = forward(c.last, u.age * 0.65 + u.offset, 5);
      }
      const hold = seen && !u.car && d < (c.stars > 1 && !driving ? 5 : driving ? 2.5 : 1.2);
      if (hold) {
        u.heading = bearing(u, p);
        u.speed = 0;
      } else {
        let targetSpeed = u.car ? RESPONSE[c.stars - 1][2] : 5.0;
        if (u.car && seen && !fast && d < 11) {
          targetSpeed = Math.min(targetSpeed, Math.max(0, (d - 4.2) * 2.1));
        }
        this.move(u, goal, targetSpeed, dt, p.vehicleId);
      }
    }
    if (!seen || c.grace > 0) return;
    if ((c.stars === 1 || driving) && !u.car && !fast && d < (driving ? 3.4 : 2) && Math.abs(p.speed) < 1.8)
      c.near = true;
    if (c.stars < 2 || u.cooldown > 0 || d > 25 || (u.car && c.stars < 3 && !u.block)) return;
    u.cooldown = 2.0 - c.stars * 0.12;
    u.shot++;
    const hit = c.hitDelay <= 0 && this.random() < (fast ? 0.2 : 0.52) - d * 0.01;
    u.aim = hit ? point(p) : forward(p, bearing(u, p) + Math.PI / 2, this.random() < 0.5 ? 2 : -2);
    u.hit = hit;
    if (hit) {
      c.hp = Math.max(0, c.hp - (driving ? 5 : 8));
      c.hitDelay = 0.65;
      p.lastCopHitAt = Date.now();
    }
  }

  step(dt) {
    const { players, vehicles, tickCount } = this.room;
    for (const [id, drop] of this.sidearmDrops) {
      if (drop.expiresTick <= tickCount) this.sidearmDrops.delete(id);
    }
    if (this.fallenResponders.length) {
      this.fallenResponders = this.fallenResponders.filter((n) => {
        if ((n.remaining -= dt) > 0) return true;
        this.discardUnclaimedCruiser(n.parkedVehicleId);
        return false;
      });
    }
    const observers = [];
    for (const p of players.values()) {
      if (p.interior || p.pendingRespawn) continue;
      const veh = p.mode === "vehicle" && p.vehicleId !== null
        ? vehicles.get(p.vehicleId) ?? null
        : null;
      observers.push({
        id: p.id,
        x: p.x,
        z: p.z,
        mode: p.mode,
        speed: veh ? veh.speed || 0 : p.speed || 0,
        honking: Boolean(veh && (p.honkTimer || 0) > 0),
        companionQuiet: this.room.companions?.suppressStreetTalk(p),
        ambientQuiet: Boolean(p.storyFreeze || p.law?.stars || ["active","reward_pending"].includes(p.missions?.runner?.run?.status)),
        vehicle: veh,
      });
    }
    const worldTime=this.room.getWorldTime?.();
    this.people.syncNightWorkers(isNightTime(worldTime), observers);
    this.people.update(dt, {
      players: observers,
      worldTime,
      onAmbientLifeLine:this.onAmbientLifeLine,
      trafficVehicles: [...vehicles.vehicles.values()],
      // VehicleRegistry has finished its tick, and the server callbacks
      // below only queue voice/stat/law events (no vehicle movement).
      // Offline/local NpcManagers retain the original mutable scan.
      fixedTrafficPositions: Boolean(this.room.serverInstanceId),
      onNightWorkerLine: ({ npc, kind, text, reason }) => this.nightWorkerLines.queue(npc, kind, text, reason),
      onNpcDodge: (npc, vehicle) => this.trafficVoiceEvents.queue("near", npc, vehicle),
      onNpcHit: ({ npc, vehicle, killed }) => {
        this.trafficVoiceEvents.queue("hit", npc, vehicle);
        const p = players.get(vehicle.driverId);
        if (!p) return;
        const officer = npc.routineId === "police_patrol";
        this.report(
          p,
          officer
            ? (killed ? WANTED_POINTS.officerKill : WANTED_POINTS.officerHit)
            : (killed ? WANTED_POINTS.pedKill : WANTED_POINTS.pedHit),
        );
        if (killed) {
          p.kills = (p.kills ?? 0) + 1;
          this.room.awardCrime?.(p, officer ? "killPolice" : "killNpc");
          if (officer) this.maybeDropSidearm(npc, p);
        } else {
          this.room.awardCrime?.(p, "runOver");
        }
      },
    });
    this.trafficVoiceEvents.flush();
    this.nightWorkerLines.flush();
    for (let i = this.overboardPilots.length - 1; i >= 0; i--) {
      if ((this.overboardPilots[i].ejection.t += dt) >= BOAT_OVERBOARD_DURATION) {
        this.overboardPilots.splice(i, 1);
      }
    }
    for (let i = this.people.npcs.length - 1; i >= 0; i--) {
      const n = this.people.npcs[i];
      if (n.remaining != null && (n.remaining -= dt) <= 0) {
        this.people.npcs.splice(i, 1);
        this.people.npcById.delete(n.id);
      }
    }
    const assigned = new Set(this.units.map((u) => u.owner));
    for (const p of players.values()) {
      // Wanted is frozen inside a private interior: no decay, no dispatch,
      // no arrest/shots. Units wait outside until the player exits.
      if (p.interior || p.pendingRespawn) continue;
      const c = p.law;
      for (const k of ["noise", "dispatch", "notice", "grace", "hitDelay"]) c[k] = Math.max(0, c[k] - dt);
      if (!c.stars) {
        if (c.points > 0) {
          c.unseen += dt;
          if (c.unseen >= SUB_STAR_DECAY_DELAY) {
            c.points = Math.max(0, c.points - dt * SUB_STAR_DECAY_RATE);
            if (c.points === 0) {
              c.unseen = 0;
              c.last = null;
            }
          }
        }
        if (c.hp <= 0) this.clear(p, "WASTED");
        continue;
      }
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
      c.arrest = c.near && !this.isInGarageArrestZone(p) ? c.arrest + dt : 0;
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
        c.dispatch = 2.8;
      }
    }
    this.retireWhere((u) => u.hp <= 0);
    this.resolveCarCollisions();
  }

  snapshot(p, frame = null) {
    const c = p.law;
    const radius = Math.min(68, this.room.interestRadius);
    const nearby = (a) => distance(p, a) < radius;
    // At most ten entity updates per second. Always send personal timers.
    const send = p.nextPoliceTick == null || this.room.tickCount >= p.nextPoliceTick;
    if (send) p.nextPoliceTick = this.room.tickCount + Math.ceil(this.room.tickRate / 10);
    const units = send ? this.units.filter(nearby) : [];
    let sidearmDrops;
    if (send && (this.sidearmDrops.size || p.sawSidearmDrops)) {
      const nearDrops = [...this.sidearmDrops.values()].filter((drop) =>
        drop.expiresTick > this.room.tickCount && nearby(drop));
      if (nearDrops.length || p.sawSidearmDrops) {
        sidearmDrops = nearDrops.map((drop) => [drop.id, round(drop.x), round(drop.z)]);
      }
      p.sawSidearmDrops = !!nearDrops.length;
    }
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
      respawning: !!p.pendingRespawn,
      respawns: c.respawns,
      arrest: round(c.arrest / 1.5),
      search: c.stars && c.unseen > 1 ? round(RESPONSE[c.stars - 1][3] - c.unseen) : 0,
      last: c.stars && c.unseen > 1 ? c.last : null,
      units: send ? units.map(unit=>{
        const cached=frame?.unitRows.get(unit);
        if(cached)return cached;
        const row=packUnit(unit);
        frame?.unitRows.set(unit,row);
        return row;
      }) : undefined,
      sidearmDrops,
      people: send ? visiblePedestrianRows(this,p,nearby,radius,frame) : undefined,
    };
  }
}
