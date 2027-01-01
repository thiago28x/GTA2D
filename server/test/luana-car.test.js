import { expect, test } from "bun:test";
import { createLuanaCompanion } from "../../game3d/luana-companion.js";
import { createLuanaCarBanter } from "../../game3d/luana-car-banter.js";
import { TRAVIS_CAR_MISSION, WAKE_CAR_ID } from "../../shared/wake-up-broke.js";

test("Luana follows, rides, speaks overhead, reboards and resumes her patrol", () => {
  const body = { id: "actor", npcId: "luana-caminos", x: 4, z: 0, heading: 0, animPhase: 0, pose: "idle" };
  const entries = new Map([[body.id, { built: { group: { position: body } } }]]);
  const actor = createLuanaCompanion([body], entries, null, []);
  const player = { x: 0, z: 0, heading: 0, isInVehicle: false };
  const run = { missionId: TRAVIS_CAR_MISSION, status: "active", stepIndex: 0, objective: { x: 100, z: 0 } };
  const lines = [];
  const banter = createLuanaCarBanter({ companion: line => lines.push(line) });
  actor.update(run, player, .1);
  expect(body.x).toBeLessThan(4);
  banter.update(0, run, player, actor, "en");
  banter.update(100, run, player, actor, "en");
  expect(lines).toHaveLength(1);
  const car = { ...player, carId: WAKE_CAR_ID, netId: 12, speed: 0, group: {} };
  run.stepIndex = 1;
  for (let ride = 0; ride < 2; ride++) {
    Object.assign(player, { isInVehicle: true, vehicle: car });
    for (let i = 0; i < 100; i++) actor.update(run, player, .05);
    expect(actor.boarded).toBe(true);
    expect(actor.speaker.root).toBe(car.group);
    banter.update(5000 + ride * 5000, run, player, actor, "en");
    player.isInVehicle = false;
    actor.update(run, player, .05);
    expect(actor.boarded).toBe(false);
  }
  expect(lines.length).toBeGreaterThan(1);
  actor.update(null, player, .05);
  expect(actor.speaker).toBeNull();
  expect(body).toMatchObject({ x: 4, z: 0, pose: "idle", inVehicle: false });
});
