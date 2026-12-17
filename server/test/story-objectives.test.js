import { expect, test } from "bun:test";
import { getMissionState, startMission, stepMission } from "../../shared/missions.js";

const anchors = {
  PICKUP: { x: 0, z: 0, radius: 2 },
  TURN: { x: 30, z: 0, radius: 2 },
  END: { x: 60, z: 0, radius: 2 },
};
const car = { x: 0, z: 0, mode: "vehicle", vehicleId: 7, vehicleModel: "redHatchback", vehiclePaint: "#123456" };
function spec(id, anchor, extra = {}) {
  return { id, anchor, type: "reach_zone", label: id, ...extra };
}
function scenario(steps) {
  const mission = { id: "trial", title: "Trial", steps, reward: { cash: 100 }, trigger: { type: "sms" } };
  const runner = { anchors, catalog: [mission], run: null };
  expect(startMission(runner, mission.id)).toBe(true);
  return runner;
}

test("passenger ride only advances in the boarded car; rejoin can recover the same reserved car", () => {
  const passenger = { npcId: "luana-caminos" };
  const runner = scenario([
    spec("pick", "PICKUP", { role: "pickup", passenger }),
    spec("drive", "TURN", { role: "ride", passenger }),
    spec("drop", "END", { role: "dropoff", passenger }),
  ]);
  const player = { ...car };
  expect(stepMission(runner, player, .1)).toBe(true);
  expect(getMissionState(runner).objective).toMatchObject({ role: "ride", passenger });
  Object.assign(player, { x: 30, vehicleId: 8, vehiclePaint: "#bbaa00" });
  expect(stepMission(runner, player, .1, { carStillUsable: () => true })).toBe(false);
  runner.run.ride.rebind = true;
  player.vehiclePaint = car.vehiclePaint;
  expect(stepMission(runner, player, .1)).toBe(true);
  expect(runner.run.ride.vehicleId).toBe(8);
  Object.assign(player, { x: 60, vehicleId: 7 });
  expect(stepMission(runner, player, .1, { carStillUsable: () => true })).toBe(false);
  player.vehicleId = 8;
  expect(stepMission(runner, player, .1)).toBe(true);
  expect(getMissionState(runner).status).toBe("succeeded");
});

test("a pursuit blocks goal until a real escape, re-raises after reconnect, and fails on capture", () => {
  const finish = spec("finish", "END", { modifiers: { startWantedStars: 2, requireWantedClear: true, timeLimitSec: 40 } });
  const runner = scenario([finish]);
  const player = { ...car, x: 60, law: { stars: 0, respawns: 0 } };
  let raises=0;
  const hooks = { raiseWanted: (p, stars) => { ++raises; p.law.stars = stars; } };
  expect(stepMission(runner, player, .1, hooks)).toBe(false);
  expect(player.law.stars).toBe(2);
  expect(stepMission(runner, player, .1, hooks)).toBe(false);
  expect(raises).toBe(1);
  runner.run.pursuit.restore = true;
  player.law.stars = 0;
  expect(stepMission(runner, player, .1, hooks)).toBe(false);
  expect(raises).toBe(2);
  player.law.stars = 0;
  player.law.respawns += 1;
  expect(stepMission(runner, player, .1, hooks)).toBe(true);
  expect(getMissionState(runner)).toMatchObject({ status: "failed", failureReason: "caught" });

  const retried = scenario([finish]);
  expect(stepMission(retried, player, .1, hooks)).toBe(false);
  player.law.stars = 0;
  expect(stepMission(retried, player, .1, hooks)).toBe(true);
  expect(getMissionState(retried).status).toBe("succeeded");
});

test("a clean parole run fails despite arriving if the server has a wanted level", () => {
  const runner = scenario([spec("diner", "END", { modifiers: { failIfWanted: true } })]);
  expect(stepMission(runner, { ...car, x: 60, law: { stars: 1, respawns: 0 } }, .25)).toBe(true);
  expect(getMissionState(runner)).toMatchObject({ status: "failed", failureReason: "wanted" });
});
