import { expect, test } from "bun:test";
import { createGameServer } from "../index.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";
import { VEHICLE_SINK_DURATION } from "../../shared/vehicle-physics.js";
import { AFTERHOURS_LIVE_UPGRADES } from "../../shared/vehicle-ownership.js";
import { getOption } from "../../auto-shop/catalog.js";

test("public ownership imports are served without publishing the local Auto Shop prototype", async () => {
  const server = await createGameServer({
    host: "127.0.0.1", port: 0, serveStatic: true, databaseUrl: "",
    trafficCount: 0,
  });
  try {
    expect((await fetch(server.url + "/auto-shop/catalog.js")).status).toBe(403);
    const start = new URL("/shared/vehicle-ownership.js", server.url);
    const pending = [start];
    const visited = new Set();
    while (pending.length) {
      const file = pending.pop();
      if (visited.has(file.href)) continue;
      visited.add(file.href);
      const response = await fetch(file);
      expect(response.status, file.pathname).toBe(200);
      const source = await response.text();
      for (const [, specifier] of source.matchAll(/(?:^|\n)\s*import\s+(?:[^"']+?\s+from\s+)?["'](\.\.?\/[^"']+)["']/g)) {
        pending.push(new URL(specifier, file));
      }
    }
    expect(visited.has(new URL("./afterhours-street-parts.js", start).href)).toBe(true);
    for (const part of AFTERHOURS_LIVE_UPGRADES) {
      const prototype = getOption(part.slot, part.tier);
      expect([part.label, part.price, part.description]).toEqual([prototype.label, prototype.price, prototype.desc]);
    }
  } finally {
    await server.stop();
  }
});

test("owned car coasts to a stop and finishes sinking without silently orphaning ownership", () => {
  const registry = new VehicleRegistry({ trafficCount: 0 });
  const owner = { ownedVehicleId: "owned-road-car", ownerId: "player" };
  const car = registry.spawnVehicle({
    ...owner, modelId: "redHatchback", x: 0, z: 0,
    heading: Math.PI * 0.5, state: VEHICLE_STATE.COASTING,
  });
  car.speed = 2;
  registry.step(0.05, 1, new Map());
  expect(car.x).toBeGreaterThan(0);
  expect(car.speed).toBeLessThan(2);
  for (let i = 2; i < 150; i++) registry.step(0.05, i, new Map());
  expect(car.state).toBe(VEHICLE_STATE.PARKED);
  registry.startSinking(car, 150);
  for (let i = 1; i < Math.ceil(VEHICLE_SINK_DURATION / 0.05) + 2; i++) {
    registry.step(0.05, 150 + i, new Map());
  }
  expect(registry.get(car.netId)).toBe(car);
  expect(car.state).toBe(VEHICLE_STATE.WRECKED);
});
