import { describe, expect, test } from "bun:test";
import map from "../../data/island-maps/vice-key-1.json" with { type: "json" };
import { WAKE_CRASH_AT, WAKE_CRASH_SPEED, WAKE_SEAT_SIDE, wakeCrashStage, wakeLuanaLoop } from "../../game3d/wake-crash-stage.js";
import { WAKE_TRAILER_ID, wakeUpBrokeLocations } from "../../shared/wake-up-broke.js";
import { PRESETS } from "../../buildings3d/recipes.js";
import { withTravisOpeningAssets } from "../../shared/travis-opening-layout.js";
const storyMap = withTravisOpeningAssets(map);

function verifyStrikesTrailer(region, { rearLocal = -3.12, halfWidth = 5.2 } = {}) {
  const trailer = region.objects.find(({ id }) => id === WAKE_TRAILER_ID);
  const approach = wakeUpBrokeLocations(region).crash;
  const stage = wakeCrashStage(region, approach);
  const rear = rearLocal * trailer.scale;
  const dx = stage.impact.x - trailer.pos[0], dz = stage.impact.z - trailer.pos[2];
  const localFore = dx * Math.sin(trailer.rotY) + dz * Math.cos(trailer.rotY);
  const localSide = dx * Math.cos(trailer.rotY) - dz * Math.sin(trailer.rotY);
  expect(localFore).toBeCloseTo(rear, 4);
  expect(Math.abs(localSide)).toBeLessThan(halfWidth * trailer.scale);
  const stopped = stage.at(1);
  expect(stopped.x + 1.59 * Math.sin(stopped.heading)).toBeCloseTo(stage.impact.x, 4);
  expect(stopped.z + 1.59 * Math.cos(stopped.heading)).toBeCloseTo(stage.impact.z, 4);
  expect(Math.hypot(stage.at(0).x - stopped.x, stage.at(0).z - stopped.z)).toBeGreaterThan(5);
  return stage;
}

const motorhome = {rearLocal:-2.0*PRESETS.travis_motorhome_70s.modelScale,halfWidth:4.3*PRESETS.travis_motorhome_70s.modelScale};

describe("Wake Up Broke trailer staging", () => {
  test("still ends against the original double-wide siding in an older map", () => {
    const legacy = structuredClone(map);
    legacy.objects.find(({id})=>id===WAKE_TRAILER_ID).assetType="house:detailed_trailer_double_wide";
    verifyStrikesTrailer(legacy);
  });
  test("hits the actual 1970s motorhome panel on the canonical map", () => {
    verifyStrikesTrailer(storyMap,motorhome);
  });
  test("the crash follows the trailer when its saved position, rotation and scale change", () => {
    const moved = structuredClone(storyMap);
    const trailer = moved.objects.find(({ id }) => id === WAKE_TRAILER_ID);
    trailer.pos[0] += 7;
    trailer.pos[2] -= 3;
    trailer.rotY += .9;
    trailer.scale *= 1.15;
    verifyStrikesTrailer(moved,motorhome);
  });
  test("the Corsa enters at full speed and follows one heading directly to impact", () => {
    const stage = verifyStrikesTrailer(storyMap,motorhome);
    const enter = WAKE_CRASH_AT - stage.runIn / WAKE_CRASH_SPEED;
    const steps = [enter + .02, enter + .12, enter + .22, WAKE_CRASH_AT].map(stage.atTime);
    expect(stage.atTime(enter - .02).visible).toBe(false);
    expect(steps.every((step) => step.visible && step.heading === stage.heading)).toBe(true);
    for (const [first, second] of [[steps[0], steps[1]], [steps[1], steps[2]]]) {
      const dx = second.x - first.x, dz = second.z - first.z;
      expect(Math.hypot(dx, dz) / .1).toBeCloseTo(WAKE_CRASH_SPEED, 4);
      expect(Math.atan2(dx, dz)).toBeCloseTo(stage.heading, 5);
    }
    expect(steps[3].hit).toBe(true);
    expect(stage.atTime(WAKE_CRASH_AT + .4)).toEqual(steps[3]);
  });
  test("driver exits on +X; Luana exits on -X and paces there, clear of the car", () => {
    expect(WAKE_SEAT_SIDE["travis-philips"]).toBe(1);
    expect(WAKE_SEAT_SIDE["luana-caminos"]).toBe(-1);
    const points = Array.from({ length: 48 }, (_, i) => wakeLuanaLoop(i * .1));
    expect(points.every(({ left, fore }) => left <= -2.34 && fore <= .22)).toBe(true);
    expect(Math.max(...points.map(({ fore }) => fore)) - Math.min(...points.map(({ fore }) => fore))).toBeGreaterThan(2);
  });
});
