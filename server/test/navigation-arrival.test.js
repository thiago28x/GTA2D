import { describe, expect, test } from "bun:test";
import { hasReachedNavigationDestination, MissionNav } from "../../game3d/mission-nav.js";

describe("navigation arrival", () => {
  test("uses a generous minimum radius and respects larger destination radii", () => {
    const destination = { x: 10, z: 20 };
    expect(hasReachedNavigationDestination({ x: 17, z: 20 }, destination)).toBe(true);
    expect(hasReachedNavigationDestination({ x: 19, z: 20 }, destination)).toBe(false);
    expect(hasReachedNavigationDestination({ x: 19, z: 20 }, { ...destination, radius: 10 })).toBe(true);
    expect(hasReachedNavigationDestination({ x: NaN, z: 20 }, destination)).toBe(false);
  });

  test("suppresses cached route on arrival", () => {
    const nav = new MissionNav();
    nav.sampledRoads = [];
    const destination = { x: 10, z: 20 };
    const player = { x: 19, z: 20, isInVehicle: false };
    const route = [[19, 20], [10, 20]];
    nav.cached = { x: 19, z: 20, tx: 10, tz: 20, radius: undefined, onFoot: true, connectDestination: true, route };
    expect(nav.route(player, destination, { connectDestination: true })).toBe(route);
    expect(nav.route({ ...player, x: 17 }, destination, { connectDestination: true })).toBeNull();
    expect(nav.cached).toBeNull();
  });
});
