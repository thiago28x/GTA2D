import { expect, test } from "bun:test";
import { newCase, Police, RESPONSE } from "../../shared/police.js";

function setup(workshop) {
  const p = { id: "driver", netId: 1, x: 6, z: 11, heading: .65, speed: 0, law: newCase() };
  const calls = [];
  const room = {
    docksidePlaytest: workshop ? { workshop: {} } : null,
    players: new Map([[p.id, p]]),
    vehicles: { grid: { queryRadius: () => [] } },
    respawn: (_player, _spot) => calls.push("respawn"),
  };
  const police = Object.assign(Object.create(Police.prototype), {
    room, units: [], valid: () => true,
  });
  return { police, p, calls };
}

test("scripted heat is limited to live Workshop drivers and valid star counts", () => {
  const normal = setup(false);
  expect(normal.police.raiseTo(normal.p, 2)).toBe(false);
  expect(normal.p.law).toEqual(newCase());
  normal.police.report(normal.p, RESPONSE[0][0]);
  expect(normal.p.law.stars).toBe(1); // Standard gameplay still reports normally.

  const { police, p } = setup(true);
  expect(police.raiseTo({ ...p }, 2)).toBe(false);
  for (const invalid of [undefined, NaN, Infinity, -1, 0, 1.5, 6, "2"]) {
    expect(police.raiseTo(p, invalid)).toBe(false);
  }
  p.interior = { id: "private-room" };
  expect(police.raiseTo(p, 2)).toBe(false);
  delete p.interior;
  expect(p.law).toEqual(newCase());
});

test("raising stars reuses active pursuit and does not refresh higher heat", () => {
  const { police, p } = setup(true);
  p.law.unseen = 4;
  expect(police.raiseTo(p, 2)).toBe(true);
  expect(p.law).toMatchObject({
    points: RESPONSE[1][0], stars: 2, last: { x: 6, z: 11 },
    direction: .65, unseen: 0,
  });

  p.law.unseen = 4;
  expect(police.raiseTo(p, 1)).toBe(false);
  expect(police.raiseTo(p, 2)).toBe(false);
  expect(p.law.unseen).toBe(4);
  expect(police.raiseTo(p, 5)).toBe(true);
  expect(p.law.stars).toBe(5);
});

test("existing capture sequence distinguishes capture from a successful escape", () => {
  const { police, p, calls } = setup(true);
  police.raiseTo(p, 2);
  police.clear(p, "ESCAPED");
  expect(p.law).toMatchObject({ stars: 0, respawns: 0 });
  expect(calls).toEqual([]);

  police.raiseTo(p, 1);
  police.clear(p, "BUSTED");
  expect(p.law).toMatchObject({ stars: 0, respawns: 1 });
  police.raiseTo(p, 2);
  police.clear(p, "WASTED");
  expect(p.law).toMatchObject({ stars: 0, respawns: 2 });
  expect(calls).toEqual(["respawn", "respawn"]);
});
