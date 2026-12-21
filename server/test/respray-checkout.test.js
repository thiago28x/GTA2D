import { expect, test } from "bun:test";
import { createResprayCheckout } from "../../shared/respray-checkout.js";
import { resprayGarage } from "../../shared/pay-n-spray-location.js";
import { PLAYER_MODE, VEHICLE_STATE } from "../../shared/protocol.js";
import { createStore } from "../db/store.js";
import { loadRegionMap } from "../world/map-loader.js";

test("paid repaint changes the original car across observers, with an exactly-once receipt after reconnect", async () => {
  const map = loadRegionMap("vice-key-1");
  const store = createStore();
  const driver = await store.loadOrCreatePlayer({
    id: "garage-account", username: "Driver", spawn: { x: 0, z: 0, heading: 0 }, startingMoney: 3000,
  });
  const money = driver.money = store.players.get(driver.id).money = 3000;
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
  car.colorHex = null;
  expect(await service.handle(first.id, "quote")).toMatchObject({ ok: true, color: null });
  car.colorHex = "#ffc52e";
  const { quoteId, color, prices } = await service.handle(first.id, "quote");
  expect(prices).toMatchObject({ gray: 100, coral: 350, "metallic-lagoon": 1500, "show-chrome": 3600 });
  expect(color).toBe("#ffc52e");
  expect((await service.handle(first.id, "quote")).quoteId).toBe(quoteId);
  expect(await service.handle(first.id, "confirm", { quoteId, color: "not a paint" })).toMatchObject({ ok: false, error: "INVALID_SELECTION" });
  expect(await service.handle(spectator.id, "confirm", { quoteId, color: "#99df25" })).toMatchObject({ ok: false });
  expect(await service.handle(first.id, "confirm", { quoteId, paintId: "show-chrome", price: 0 })).toMatchObject({ ok: false, error: "INSUFFICIENT_FUNDS" });
  expect(car.colorHex).toBe("#ffc52e");
  expect(store.ledger.size).toBe(0);
  const paint = service.handle(first.id, "confirm", { quoteId, paintId: "metallic-lagoon", price: 1 });
  const duplicate = service.handle(first.id, "confirm", { quoteId, paintId: "gray" });
  for (const receipt of await Promise.all([paint, duplicate])) {
    expect(receipt).toMatchObject({ ok: true, color: "#168a97", finish: "metallic", price: 1500, story: false, vehicleId: 81,
      money: money - 1500 });
  }
  expect(cars.get(81)).toBe(car);
  expect(car.colorHex).toBe("#168a97");
  expect(car.upgrades).toMatchObject({ resprayFinish: "metallic" });
  expect(first.knownVehicleNetIds.has(81)).toBe(false);
  expect(spectator.knownVehicleNetIds.has(81)).toBe(false);
  expect(store.ledger.size).toBe(1);
  const rejoined = { ...first, vehicleId: null };
  room.players.set(first.id, rejoined);
  const receipt = await createResprayCheckout(room).handle(first.id, "confirm", { quoteId, paintId: "red" });
  expect(receipt).toMatchObject({ ok: true, color: "#168a97", finish: "metallic", price: 1500, replay: true, money: money - 1500 });
  expect(store.ledger.size).toBe(1);
});

test("Sudden Foam charges once for repairs and only resprays clear one to three stars", async () => {
  const map = loadRegionMap("vice-key-1");
  const wash = map.objects.find(o => o.assetType === "house:sudden_foam");
  const player = { id: "driver", mode: PLAYER_MODE.IN_VEHICLE, vehicleId: 1, law: { stars: 3 },
    knownVehicleNetIds: new Set(), parkedTicks: new Map(), money: 0 };
  const car = { netId: 1, driverId: player.id, modelId: "elCamino", speed: 0, state: VEHICLE_STATE.DRIVEN,
    x: wash.pos[0], z: wash.pos[2], damage: { maxHp: 950, hp: 25, stage: "burning" } };
  const room = { map, players: new Map([[player.id, player]]), vehicles: new Map([[1, car]]),
    police: { clear(p, outcome) { expect(outcome).toBe("ESCAPED"); p.law.stars = 0; } },
    store: { async applyEconomyTx({ deltaMoney }) {
      return player.money + deltaMoney < 0 ? { ok: false, error: "INSUFFICIENT_FUNDS" }
        : { ok: true, money: player.money + deltaMoney };
    } } };
  const checkout = createResprayCheckout(room);
  const repair = () => checkout.handle(player.id, "repair", { vehicleId: 1 });
  expect(await repair()).toMatchObject({ error: "INSUFFICIENT_FUNDS" });
  expect(car.damage.hp).toBe(25);
  player.money = 500;
  expect(await repair()).toMatchObject({ ok: true, money: 450 });
  expect(car.damage).toMatchObject({ hp: 950, stage: "intact", burnTimer: 0 });
  expect(player.law.stars).toBe(3);
  expect(car.washLeft).toBe(3);
  checkout.step(2.5);
  expect(await repair()).toMatchObject({ error: "CHECKOUT_PENDING" });
  checkout.step(.5);
  expect(car.washLeft).toBeUndefined();
  expect(await repair()).toMatchObject({ error: "INTACT" });
  expect(player.money).toBe(450);
  Object.assign(car, resprayGarage(map).apron);
  expect((await repair()).ok).toBe(false);
  for (const stars of [3, 4, 5]) {
    player.law.stars = stars;
    car.damage.hp = 30;
    const { quoteId } = await checkout.handle(player.id, "quote");
    const result = await checkout.handle(player.id, "confirm", { quoteId, paintId: "gray" });
    expect(result.ok).toBe(true);
    expect(car.damage.hp).toBe(950);
    expect(player.law.stars).toBe(stars < 4 ? 0 : stars);
  }
});
