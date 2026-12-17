import { describe, expect, test } from "bun:test";
import map from "../../data/island-maps/vice-key-1.json" with { type: "json" };
import { WAKE_SEAT_SIDE, wakeCrashStage, wakeLuanaLoop } from "../../game3d/wake-crash-stage.js";
import { WAKE_TRAILER_ID, wakeUpBrokeLocations } from "../../shared/wake-up-broke.js";

function verifyStrikesTrailer(region) {
  const trailer = region.objects.find(({ id }) => id === WAKE_TRAILER_ID);
  const approach = wakeUpBrokeLocations(region).crash;
  const stage = wakeCrashStage(region, approach);
  const rear = -3.12 * trailer.scale;
  const dx = stage.impact.x - trailer.pos[0], dz = stage.impact.z - trailer.pos[2];
  const localFore = dx * Math.sin(trailer.rotY) + dz * Math.cos(trailer.rotY);
  const localSide = dx * Math.cos(trailer.rotY) - dz * Math.sin(trailer.rotY);
  expect(localFore).toBeCloseTo(rear, 4);
  expect(Math.abs(localSide)).toBeLessThan(5.2 * trailer.scale);
  const stopped = stage.at(1);
  expect(stopped.x + 1.59 * Math.sin(stopped.heading)).toBeCloseTo(stage.impact.x, 4);
  expect(stopped.z + 1.59 * Math.cos(stopped.heading)).toBeCloseTo(stage.impact.z, 4);
  expect(Math.hypot(stage.at(0).x - stopped.x, stage.at(0).z - stopped.z)).toBeGreaterThan(5);
  return stage;
}

describe("Wake Up Broke trailer staging", () => {
  test("ends against the original double-wide's real siding", () => verifyStrikesTrailer(map));
  test("the crash follows the trailer when its saved position, rotation and scale change", () => {
    const moved = structuredClone(map);
    const trailer = moved.objects.find(({ id }) => id === WAKE_TRAILER_ID);
    trailer.pos[0] += 7;
    trailer.pos[2] -= 3;
    trailer.rotY += .9;
    trailer.scale *= 1.15;
    verifyStrikesTrailer(moved);
  });
  test("driver exits on +X; Luana exits on -X and paces there, clear of the car", () => {
    expect(WAKE_SEAT_SIDE["travis-philips"]).toBe(1);
    expect(WAKE_SEAT_SIDE["luana-caminos"]).toBe(-1);
    const points = Array.from({ length: 48 }, (_, i) => wakeLuanaLoop(i * .1));
    expect(points.every(({ left, fore }) => left <= -2.34 && fore <= .22)).toBe(true);
    expect(Math.max(...points.map(({ fore }) => fore)) - Math.min(...points.map(({ fore }) => fore))).toBeGreaterThan(2);
  });
});
