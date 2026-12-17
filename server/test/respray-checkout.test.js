import { expect, test } from "bun:test";
import { createResprayCheckout, RESPRAY_PRICE } from "../../shared/respray-checkout.js";
import { resprayGarage } from "../../shared/pay-n-spray-location.js";
import { PLAYER_MODE, VEHICLE_STATE } from "../../shared/protocol.js";
import { createStore } from "../db/store.js";
import { loadRegionMap } from "../world/map-loader.js";

test("paid repaint changes the original car across observers, with an exactly-once receipt after reconnect", async () => {
  const map = loadRegionMap("vice-key-1");
  const store = createStore();
  const driver = await store.loadOrCreatePlayer({
    id: "garage-account", username: "Driver", spawn: { x: 0, z: 0, heading: 0 }, startingMoney: 500,
  });
  const money = driver.money;
  const first = { ...driver, vehicleId: 81, mode: PLAYER_MODE.IN_VEHICLE, knownVehicleNetIds: new Set([81]), parkedTicks: new Map([[81, 1]]) };
  const spectator = { id: "passenger", vehicleId: 81, mode: PLAYER_MODE.IN_VEHICLE, knownVehicleNetIds: new Set([81]), parkedTicks: new Map([[81, 1]]) };
  const car = { ...resprayGarage(map).apron, netId: 81, modelId: "elCamino", driverId: first.id, state: VEHICLE_STATE.DRIVEN, speed: 0, colorHex: "#ffc52e" };
  const cars = new Map([[81, car]]);
  const room = { map, store, players: new Map([[first.id, first], [spectator.id, spectator]]), vehicles: cars, tickCount: 4 };
  const service = createResprayCheckout(room);
  expect(await service.handle(spectator.id, "quote")).toMatchObject({ ok: false, error: "DRIVER_REQUIRED" });
  const x = car.x;
  car.x += 20;
  expect(await service.handle(first.id, "quote")).toMatchObject({ ok: false, error: "DRIVE_TO_APPROACH" });
  car.x = x; car.speed = 10;
  expect(await service.handle(first.id, "quote")).toMatchObject({ ok: false, error: "STOP_VEHICLE" });
  car.speed = 0;
  const { quoteId } = await service.handle(first.id, "quote");
  expect((await service.handle(first.id, "quote")).quoteId).toBe(quoteId);
  expect(await service.handle(first.id, "confirm", { quoteId, color: "not a paint" })).toMatchObject({ ok: false, error: "INVALID_SELECTION" });
  expect(await service.handle(spectator.id, "confirm", { quoteId, color: "#99df25" })).toMatchObject({ ok: false });
  expect(store.ledger.size).toBe(0);
  const paint = service.handle(first.id, "confirm", { quoteId, color: "#Ca34BA" });
  const duplicate = service.handle(first.id, "confirm", { quoteId, color: "#ffffff" });
  for (const receipt of await Promise.all([paint, duplicate])) {
    expect(receipt).toMatchObject({ ok: true, color: "#ca34ba", price: RESPRAY_PRICE, story: false, vehicleId: 81,
      money: money - RESPRAY_PRICE });
  }
  expect(cars.get(81)).toBe(car);
  expect(car.colorHex).toBe("#ca34ba");
  expect(first.knownVehicleNetIds.has(81)).toBe(false);
  expect(spectator.knownVehicleNetIds.has(81)).toBe(false);
  expect(store.ledger.size).toBe(1);
  const rejoined = { ...first, vehicleId: null };
  room.players.set(first.id, rejoined);
  const receipt = await createResprayCheckout(room).handle(first.id, "confirm", { quoteId, color: "#fd1880" });
  expect(receipt).toMatchObject({ ok: true, color: "#ca34ba", replay: true, money: money - RESPRAY_PRICE });
  expect(store.ledger.size).toBe(1);
});
