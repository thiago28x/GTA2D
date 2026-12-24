import { expect, test } from "bun:test";
import { createInteriorTransition } from "../../game3d/interior-transition.js";
import { GameRoom } from "../../shared/room.js";
import { createStore } from "../db/store.js";

function transitions() {
  const overlay = { style: {} };
  const pending = new Map();
  let nextId = 0;
  const create = createInteriorTransition({ overlay,
    schedule(fn, ms) { const id = nextId++; pending.set(id,{ fn, ms }); return id; },
    unschedule(id) { pending.delete(id); },
  });
  const fire = id => { const task = pending.get(id); pending.delete(id); task?.fn(); };
  return { overlay, pending, create, fire };
}

test("WELCOME cancels a queued exit even when the callback was already scheduled to run", () => {
  const { overlay, pending, create } = transitions();
  let streetX = 0;
  create.run("exit", pose => { streetX = pose.x; }, { x: 8 });
  expect(pending.get(0).ms).toBe(210);
  const late = pending.get(0).fn;
  expect(create.pending).toBe(true);
  expect(overlay.style.opacity).toBe("1");
  create.cancel();
  streetX = 150;
  late();
  expect(streetX).toBe(150);
  expect(create.pending).toBe(false);
  expect(overlay.style.opacity).toBe("0");
  expect(pending.size).toBe(0);
});

test("new enter supersedes exit; obsolete callbacks do not expose half-switched scenery", () => {
  const { overlay, pending, create, fire } = transitions();
  const calls = [];
  create.run("exit", () => calls.push("old exit"));
  const late = pending.get(0).fn;
  create.run("enter", () => calls.push("fresh enter"));
  late();
  expect(overlay.style.opacity).toBe("1");
  expect(create.phase).toBe("enter");
  expect(calls).toEqual([]);
  fire(1);
  expect(overlay.style.opacity).toBe("0");
  expect(create.phase).toBeNull();
  expect(calls).toEqual(["fresh enter"]);
});

test("exterior handoff applies only the newest valid snapshot pose and lets nested fades finish", () => {
  const { overlay, create, fire } = transitions();
  const results = [];
  create.run("exit", pose => {
    results.push(pose);
    create.run("enter", () => results.push("nested"));
  }, { x: 5, z: 2, heading: 0 });
  create.rememberStreetPose({ x: 51, z: 4, heading: 2, elevY: 1.2 });
  create.rememberStreetPose({ x: 87, z: 8, heading: NaN });
  fire(0);
  expect(results).toEqual([{ x: 51, z: 4, heading: 2, elevY: 1.2 }]);
  expect(overlay.style.opacity).toBe("1");
  fire(1);
  expect(overlay.style.opacity).toBe("0");
  expect(results[1]).toBe("nested");
});

test("stale and already-cleared exits re-send the player's real interior state instead of stranding the lock", async () => {
  const store = createStore(), sent = [];
  const buildingAnchors = [{ id: "diner", presetKey: "diner", category: "commercial", archetype: "commercialHall",
    signText: "DINER", x: 0, z: 0, rotY: 0, scale: 1, radiusX: 5, radiusZ: 3.4, bodyHalfW: 4.2, bodyHalfD: 3 }];
  const room = new GameRoom({ store, buildingAnchors, trafficCount: 0 });
  const { player } = await room.addPlayer({ id: "visitor", username: "Visitor", sendFn: data => sent.push(JSON.parse(data)) });
  const door = room.doors[0];
  player.x = door.x; player.z = door.z; player.elevY = door.elevY ?? 0;
  expect(room.handleInteriorEnter(player.id, door.doorId).ok).toBe(true);
  const visitId = player.interior.visitId;
  expect(room.handleInteriorExit(player.id, "superseded").code).toBe("STALE_VISIT");
  expect(sent.at(-1)).toMatchObject({ type: "interior_state", inside: true, visitId });
  expect(player.interior.visitId).toBe(visitId);
  player.interior = null;
  expect(room.handleInteriorExit(player.id, visitId).code).toBe("NOT_INSIDE");
  expect(sent.at(-1)).toMatchObject({ type: "interior_state", inside: false });
  await room.removePlayer(player.id);
});
