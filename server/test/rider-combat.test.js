import { describe, expect, test } from "bun:test";
import { createLoadout } from "../../shared/weapons.js";
import { Combat } from "../../shared/combat.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { packPedestrian, unpackPedestrian } from "../../shared/police-wire.js";

function setup(modelId = "sportBike") {
  const vehicle = {
    netId: 7, modelId, x: 0, z: 0, heading: 0, speed: 8,
    state: "traffic", driverNetId: 0, trafficData: { x: 0, z: 0 },
    spec: { id: modelId, width: 0.8, length: 2.1 },
    damage: { hp: 480, stage: "ok" },
  };
  const room = {
    tickCount: 1,
    colliders: [],
    vehicles: { vehicles: new Map([[7, vehicle]]), get: (id) => (id === 7 ? vehicle : null) },
    police: {
      units: [],
      people: new NpcManager({}),
      reports: [],
      report(p, points) { this.reports.push(points); },
    },
    crimes: [],
    awardCrime(p, kind) { this.crimes.push(kind); },
  };
  const combat = new Combat(room);
  const player = { id: "p1", loadout:createLoadout({owned:["sniper"]}), x: 0, z: -10, heading: 0, vehicleId: null, mode: "foot", kills: 0 };
  return { vehicle, room, combat, player };
}

describe("shooting exposed riders", () => {
  test("rider target exists on a traffic bike, not on a closed sedan", () => {
    const bike = setup("sportBike");
    expect(bike.combat.targets(bike.player).some((t) => t.type === "rider")).toBe(true);
    const sedan = setup("sedan");
    expect(sedan.combat.targets(sedan.player).some((t) => t.type === "rider")).toBe(false);
    const boat = setup("speedboat");
    expect(boat.combat.targets(boat.player).some((t) => t.type === "rider")).toBe(true);
    const bicycle = setup("bicycle");
    expect(bicycle.combat.targets(bicycle.player).some((t) => t.type === "rider")).toBe(true);
  });

  test("shots hit the rider over the bike body; shot down, rider falls off", () => {
    const { vehicle, room, combat, player } = setup();
    // Sniper = 95 dmg, rider has 100 hp: first hit wounds, second drops him.
    expect(combat.attack(player, { weaponId: "sniper", heading: 0 })).toBe(true);
    expect(vehicle.riderHp).toBe(5);
    expect(vehicle.damage.hp).toBe(480); // bike body untouched
    expect(vehicle.state).toBe("traffic");

    combat.time += 2000;
    expect(combat.attack(player, { weaponId: "sniper", heading: 0 })).toBe(true);
    expect(vehicle.riderDead).toBe(true);
    expect(vehicle.state).toBe("coasting"); // driverless, rolls to a stop
    expect(vehicle.trafficData).toBe(null);
    expect(Math.abs(vehicle.fallTarget)).toBeGreaterThan(1); // bike tips over
    expect(player.kills).toBe(1);
    expect(room.crimes).toEqual(["killNpc"]);

    const body = room.police.people.npcs.find((n) => n.dead);
    expect(body).toBeTruthy();
    expect(body.ejection).toBeTruthy(); // fall-off animation, then corpse
    expect(unpackPedestrian(packPedestrian(body))).toMatchObject({
      dead: true, shotDown: true, ejection: body.ejection,
    });
    expect(Math.hypot(body.x - vehicle.x, body.z - vehicle.z)).toBeGreaterThan(1);

    // No rider target anymore: further shots only hit the bike.
    expect(combat.targets(player).some((t) => t.type === "rider")).toBe(false);
  });
});
