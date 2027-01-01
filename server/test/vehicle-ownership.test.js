import { describe, expect, test } from "bun:test";
import { createGameServer } from "../index.js";
import { loadRegionMap } from "../world/map-loader.js";
import { C2S, PROTOCOL_VERSION, S2C, VEHICLE_STATE } from "../../shared/protocol.js";
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { isRoadPavement, roadFurnitureColliders } from "../../shared/road-furniture.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { resprayGarage } from "../../shared/pay-n-spray-location.js";
import {
  extractDealershipsFromMap,
  extractGaragesFromMap,
  V1_LIVE_VEHICLE_KINDS,
} from "../../shared/vehicle-ownership.js";
import { PRESETS } from "../../buildings3d/recipes.js";

async function bootMemoryServer(overrides = {}) {
  return createGameServer({
    host: "127.0.0.1",
    port: 0,
    databaseUrl: "",
    devMode: true,
    trafficCount: 0,
    cpuSoftCapPct: 101,
    cpuHardCapPct: 101,
    ...overrides,
  });
}

async function signup(srv, email, username) {
  const res = await fetch(`${srv.url}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, username, password: "Password123!" }),
  });
  expect(res.status).toBe(200);
  return res.json();
}

function connectAndJoin(srv, token, { regionId = "vice-key-1", roomId = null } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(token)}`);
    const timer = setTimeout(() => {
      try { ws.close(); } catch {}
      reject(new Error("Timed out waiting for welcome"));
    }, 4000);
    ws.addEventListener("open", () => {
      ws.send(JSON.stringify({
        type: C2S.JOIN,
        protocol: PROTOCOL_VERSION,
        regionId,
        ...(roomId ? { roomId } : {}),
      }));
    });
    ws.addEventListener("message", ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.type === S2C.WELCOME) {
        clearTimeout(timer);
        resolve({ ws, welcome: msg });
      } else if (msg.type === S2C.ERROR) {
        clearTimeout(timer);
        reject(new Error(`WS error ${msg.code}: ${msg.message}`));
      }
    });
    ws.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("WebSocket error"));
    });
  });
}

function waitForWsMessage(ws, predicate, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.removeEventListener("message", onMsg);
      reject(new Error("Timed out waiting for WebSocket message"));
    }, timeoutMs);
    function onMsg({ data }) {
      const msg = JSON.parse(data);
      if (!predicate(msg)) return;
      clearTimeout(timer);
      ws.removeEventListener("message", onMsg);
      resolve(msg);
    }
    ws.addEventListener("message", onMsg);
  });
}

function postJson(srv, path, token, body) {
  return fetch(`${srv.url}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body || {}),
  });
}

function getJson(srv, path, token) {
  return fetch(`${srv.url}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

describe("Vehicle Ownership & Shared Garages Remediation (Memory + Real WS)", () => {
  test("Authored Vice Key dealership & enclosed public garage have clear driven approach, spawn, and exit", () => {
    const map = loadRegionMap("vice-key-1");
    const [dealer] = extractDealershipsFromMap(map);
    const garages = extractGaragesFromMap(map);
    const pubGarage = garages.find((g) => g.id === "vk-public-garage-1");
    expect(dealer).toBeTruthy();
    expect(pubGarage).toBeTruthy();
    expect(pubGarage.garage.buyable).toBe(false);
    expect(pubGarage.garage.allowedKinds).toEqual(["car"]);

    const colliders = buildIslandStaticLayout({ map }).colliders.concat(roadFurnitureColliders(map));
    const carRadius = getVehicleSpec("redHatchback").radius;

    for (const loc of [dealer, pubGarage]) {
      expect(canMoveTo(loc.x, loc.z, colliders, carRadius, 1.0, map)).toBe(true);
      expect(canMoveTo(loc.spawnX, loc.spawnZ, colliders, carRadius, 1.0, map)).toBe(true);
      const fx = Math.sin(loc.spawnHeading);
      const fz = Math.cos(loc.spawnHeading);
      for (let step = 0; step <= 4; step++) {
        expect(canMoveTo(loc.spawnX + fx * step, loc.spawnZ + fz * step, colliders, carRadius, 1.0, map)).toBe(true);
      }
    }
    expect(isRoadPavement(dealer.spawnX, dealer.spawnZ, map)).toBe(false);
  });

  test("Full WS lifecycle: privacy, account-scoped idempotency/conflict, no-token leak, Pay 'n Spray, upgrade, store, disconnect, and room switch", async () => {
    const srv = await bootMemoryServer();
    // Room creation can delay the monitor while this test is connecting a second player.
    srv.systemMonitor.setOverrideMetrics({ rssMb: 100, cpuPct: 0, eventLoopLagMs: 0, maxTickMs: 0 });
    let wsA = null;
    let wsB = null;
    try {
      const a = await signup(srv, "owner-a@test.dev", "OwnerA");
      const b = await signup(srv, "other-b@test.dev", "OtherB");

      await srv.store.applyEconomyTx({
        playerId: a.user.id,
        idempotencyKey: "grant-a",
        deltaMoney: 5000,
        reason: "test_grant",
      });

      // Buying without a live WS connection fails with 409 NO_ACTIVE_ROOM
      const noRoom = await postJson(srv, "/api/dealership/buy", a.token, {
        modelId: "redHatchback",
        idempotencyKey: "no-room-buy",
      });
      expect(noRoom.status).toBe(409);
      expect((await noRoom.json()).error).toBe("NO_ACTIVE_ROOM");

      const connA = await connectAndJoin(srv, a.token);
      wsA = connA.ws;
      const connB = await connectAndJoin(srv, b.token);
      wsB = connB.ws;

      const map = srv.room.map;
      const [dealer] = extractDealershipsFromMap(map);
      const pubGarage = extractGaragesFromMap(map).find((g) => g.id === "vk-public-garage-1");
      const playerA = srv.room.players.get(a.user.id);
      const playerB = srv.room.players.get(b.user.id);

      // Too far from dealership -> 400 TOO_FAR
      playerA.x = 0;
      playerA.z = 0;
      const farBuy = await postJson(srv, "/api/dealership/buy", a.token, {
        dealershipId: dealer.id,
        modelId: "redHatchback",
        idempotencyKey: "far-buy",
      });
      expect(farBuy.status).toBe(400);
      expect((await farBuy.json()).error).toBe("TOO_FAR");

      // Move A to dealership and run concurrent double-click purchase (same key + same payload)
      playerA.x = dealer.x;
      playerA.z = dealer.z;
      const stale = await postJson(srv, "/api/dealership/buy", a.token, {
        dealershipId: dealer.id, modelId: "redHatchback", expectedCash: 1,
        idempotencyKey: "stale-price-buy",
      });
      expect(stale.status).toBe(409);
      expect((await stale.json()).error).toBe("PRICE_CHANGED");
      expect(playerA.money).toBe(5500);

      const [b1, b2] = await Promise.all([
        postJson(srv, "/api/dealership/buy", a.token, {
          dealershipId: dealer.id,
          modelId: "redHatchback",
          idempotencyKey: "shared-key-1",
        }),
        postJson(srv, "/api/dealership/buy", a.token, {
          dealershipId: dealer.id,
          modelId: "redHatchback",
          idempotencyKey: "shared-key-1",
        }),
      ]);
      expect(b1.status).toBe(200);
      expect(b2.status).toBe(200);
      const d1 = await b1.json();
      const d2 = await b2.json();
      expect(d1.vehicle.id).toBe(d2.vehicle.id);
      expect(d1.money).toBe(5100);
      expect(playerA.money).toBe(5100);
      // Lifecycle IDs never leaked in HTTP responses
      expect(d1.vehicle.activeSessionId).toBeUndefined();
      expect(d1.vehicle.activeRoomId).toBeUndefined();

      // Same key + DIFFERENT payload -> 409 IDEMPOTENCY_CONFLICT
      const conflict = await postJson(srv, "/api/dealership/buy", a.token, {
        dealershipId: dealer.id,
        modelId: "classicMuscle",
        idempotencyKey: "shared-key-1",
      });
      expect(conflict.status).toBe(409);
      expect((await conflict.json()).error).toBe("IDEMPOTENCY_CONFLICT");

      // Account B using the EXACT SAME idempotencyKey is isolated to Account B
      playerB.x = dealer.x;
      playerB.z = dealer.z;
      const bBuy = await postJson(srv, "/api/dealership/buy", b.token, {
        dealershipId: dealer.id,
        modelId: "redHatchback",
        idempotencyKey: "shared-key-1",
      });
      expect(bBuy.status).toBe(200);
      const bData = await bBuy.json();
      expect(bData.vehicle.id).not.toBe(d1.vehicle.id);
      expect(bData.money).toBe(100);

      // Privacy: Account B's list shows ONLY B's car, never A's
      const listB = await (await getJson(srv, "/api/vehicles", b.token)).json();
      expect(listB.vehicles.map((v) => v.id)).toEqual([bData.vehicle.id]);

      const vehicleIdA = d1.vehicle.id;

      // Move A to Public Garage; B cannot retrieve A's car
      playerA.x = pubGarage.x;
      playerA.z = pubGarage.z;
      playerB.x = pubGarage.x;
      playerB.z = pubGarage.z;
      const stealRetrieve = await postJson(srv, `/api/garages/${pubGarage.id}/retrieve`, b.token, {
        vehicleId: vehicleIdA,
      });
      expect(stealRetrieve.status).toBe(404);

      // Occupied spawn point blocks retrieve cleanly without leaving vehicle 'spawned' in DB
      const blocker = srv.room.vehicles.spawnVehicle({
        modelId: "redHatchback",
        x: pubGarage.spawnX,
        z: pubGarage.spawnZ,
        heading: 0,
        state: VEHICLE_STATE.PARKED,
      });
      const blockedRes = await postJson(srv, `/api/garages/${pubGarage.id}/retrieve`, a.token, {
        vehicleId: vehicleIdA,
      });
      expect(blockedRes.status).toBe(409);
      expect((await blockedRes.json()).error).toBe("SPAWN_BLOCKED");
      expect((await srv.store.getOwnedVehicle(vehicleIdA)).status).toBe("stored");
      srv.room.vehicles.removeVehicle(blocker.netId);

      // Retrieve A's car (also pass spoofed body sessionId/roomId — must be ignored)
      const [r1, r2] = await Promise.all([
        postJson(srv, `/api/garages/${pubGarage.id}/retrieve`, a.token, {
          vehicleId: vehicleIdA,
          sessionId: "spoofed-secret-token",
          roomId: "spoofed-room",
        }),
        postJson(srv, `/api/garages/${pubGarage.id}/retrieve`, a.token, {
          vehicleId: vehicleIdA,
          sessionId: "spoofed-secret-token",
          roomId: "spoofed-room",
        }),
      ]);
      const retStatuses = [r1.status, r2.status].sort((x, y) => x - y);
      expect(retStatuses).toEqual([200, 409]);
      const okRet = r1.status === 200 ? await r1.json() : await r2.json();
      expect(okRet.netId).toBeGreaterThan(0);

      // Verify internal lifecycle ID uses nonsecret conn_ prefix, NEVER bearer token or spoofed body
      const internalA = srv.store._debugGetInternalVehicle(vehicleIdA);
      expect(internalA.activeSessionId.startsWith("conn_")).toBe(true);
      expect(internalA.activeSessionId).not.toBe(a.token);
      expect(internalA.activeSessionId).not.toBe("spoofed-secret-token");
      expect(internalA.activeRoomId).toBe(srv.room.roomId);

      // Retrieval seats the driver before the HTTP response, without another input.
      const liveCar = srv.room.vehicles.get(okRet.netId);
      expect(liveCar).toBeTruthy();
      expect(liveCar.ownedVehicleId).toBe(vehicleIdA);
      expect(liveCar.driverId).toBe(playerA.id);
      expect(playerA.x).toBe(liveCar.x);
      expect(playerA.z).toBe(liveCar.z);
      expect(playerA.vehicleId).toBe(liveCar.netId);

      // Drive/position at existing Pay 'n Spray and perform real quote + confirm repaint
      const pns = resprayGarage(map);
      liveCar.x = pns.apron.x;
      liveCar.z = pns.apron.z;
      liveCar.speed = 0;
      playerA.x = liveCar.x;
      playerA.z = liveCar.z;

      const quoteP = waitForWsMessage(wsA, (m) => m.type === S2C.RESPRAY_RESULT && m.phase === "quote");
      wsA.send(JSON.stringify({ type: C2S.RESPRAY_QUOTE }));
      const quoteMsg = await quoteP;
      expect(quoteMsg.ok).toBe(true);
      expect(quoteMsg.price).toBe(100);

      const confirmP = waitForWsMessage(wsA, (m) => m.type === S2C.RESPRAY_RESULT && m.phase === "confirm");
      wsA.send(JSON.stringify({ type: C2S.RESPRAY_CONFIRM, quoteId: quoteMsg.quoteId, paintId: "gray" }));
      const confirmMsg = await confirmP;
      expect(confirmMsg.ok).toBe(true);
      expect(confirmMsg.color).toBe("#8d8e85");
      expect(confirmMsg.money).toBe(5000);
      expect(liveCar.colorHex).toBe("#8d8e85");
      expect((await srv.store.getOwnedVehicle(vehicleIdA)).paint).toBe("#8d8e85");

      // Drive back to Public Garage; install real Afterhours upgrade ($3,400 from auto-shop/catalog.js)
      liveCar.x = pubGarage.x;
      liveCar.z = pubGarage.z;
      playerA.x = pubGarage.x;
      playerA.z = pubGarage.z;
      const metaWait = waitForWsMessage(wsA, (m) => m.type === S2C.VEHICLE_META && m.vehicles?.some((v) => v.n === liveCar.netId && v.upgrades?.engine === "engine:street"));
      const upgRes = await postJson(srv, `/api/vehicles/${vehicleIdA}/upgrade`, a.token, {
        garageId: pubGarage.id,
        upgradeId: "engine:street",
        idempotencyKey: "upg-engine-1",
      });
      expect(upgRes.status).toBe(200);
      const upgData = await upgRes.json();
      expect(upgData.money).toBe(4000);
      expect(upgData.vehicle.upgrades.engine).toBe("engine:street");
      const metaMsg = await metaWait;
      expect(metaMsg).toBeTruthy();

      // Deliberate normal-world entry rules: if A exits and B enters A's car, B cannot Pay 'n Spray it (OWNER_REQUIRED)
      // and A cannot store it while B is driving it (VEHICLE_IN_USE)
      wsA.send(JSON.stringify({ type: C2S.VEHICLE_EXIT }));
      await new Promise((r) => setTimeout(r, 60));
      playerB.x = liveCar.x;
      playerB.z = liveCar.z;
      wsB.send(JSON.stringify({ type: C2S.VEHICLE_ENTER, vehicleId: liveCar.netId }));
      await new Promise((r) => setTimeout(r, 60));
      expect(playerB.vehicleId).toBe(liveCar.netId);

      // Move to Pay 'n Spray as non-owner B -> OWNER_REQUIRED
      const prevPose = { x: liveCar.x, z: liveCar.z };
      liveCar.x = pns.apron.x;
      liveCar.z = pns.apron.z;
      liveCar.speed = 0;
      playerB.x = liveCar.x;
      playerB.z = liveCar.z;
      const nonOwnerQuoteP = waitForWsMessage(wsB, (m) => m.type === S2C.RESPRAY_RESULT && m.phase === "quote");
      wsB.send(JSON.stringify({ type: C2S.RESPRAY_QUOTE }));
      const nonOwnerQuote = await nonOwnerQuoteP;
      expect(nonOwnerQuote.ok).toBe(false);
      expect(nonOwnerQuote.error).toBe("OWNER_REQUIRED");

      // Move back to garage while B is still driving -> A's store fails with 409 VEHICLE_IN_USE
      liveCar.x = prevPose.x;
      liveCar.z = prevPose.z;
      playerB.x = prevPose.x;
      playerB.z = prevPose.z;
      playerA.x = pubGarage.x;
      playerA.z = pubGarage.z;
      const inUseStore = await postJson(srv, `/api/garages/${pubGarage.id}/store`, a.token, {
        vehicleId: vehicleIdA,
      });
      expect(inUseStore.status).toBe(409);
      expect((await inUseStore.json()).error).toBe("VEHICLE_IN_USE");

      const recall = await postJson(srv, `/api/garages/${pubGarage.id}/retrieve`, a.token, {
        vehicleId: vehicleIdA, recall: true,
      });
      expect(recall.status).toBe(409);
      expect((await recall.json()).message).toContain("Another player");
      expect(liveCar.driverId).toBe(b.user.id);

      // B exits -> A can now store cleanly
      wsB.send(JSON.stringify({ type: C2S.VEHICLE_EXIT }));
      await new Promise((r) => setTimeout(r, 60));

      // Store despawns the real entity & marks DB stored
      const storeRes = await postJson(srv, `/api/garages/${pubGarage.id}/store`, a.token, {
        vehicleId: vehicleIdA,
      });
      expect(storeRes.status).toBe(200);
      expect(srv.room.vehicles.get(okRet.netId)).toBeNull();
      expect((await srv.store.getOwnedVehicle(vehicleIdA)).status).toBe("stored");

      // Re-retrieve, then verify second WS login takeover (kick 4002) releases & despawns old entity cleanly
      const reOut = await postJson(srv, `/api/garages/${pubGarage.id}/retrieve`, a.token, {
        vehicleId: vehicleIdA,
      });
      expect(reOut.status).toBe(200);
      const reData = await reOut.json();
      expect(srv.room.vehicles.get(reData.netId)).toBeTruthy();

      const connA2 = await connectAndJoin(srv, a.token);
      wsA = connA2.ws;
      await new Promise((r) => setTimeout(r, 80));
      expect(srv.room.vehicles.get(reData.netId)).toBeNull();
      expect((await srv.store.getOwnedVehicle(vehicleIdA)).status).toBe("stored");

      // Re-retrieve in new room/connection, then test room switch (second room) releases old instance cleanly
      const playerA2 = srv.room.players.get(a.user.id);
      playerA2.x = pubGarage.x;
      playerA2.z = pubGarage.z;
      const outBeforeSwitch = await postJson(srv, `/api/garages/${pubGarage.id}/retrieve`, a.token, {
        vehicleId: vehicleIdA,
      });
      expect(outBeforeSwitch.status).toBe(200);
      const switchNetId = (await outBeforeSwitch.json()).netId;

      const room2Entry = srv.roomRegistry.createRoom("vice-key-1", { pinned: true });
      const connA3 = await connectAndJoin(srv, a.token, { roomId: room2Entry.room.roomId });
      wsA = connA3.ws;
      await new Promise((r) => setTimeout(r, 80));
      expect(srv.room.vehicles.get(switchNetId)).toBeNull();
      expect((await srv.store.getOwnedVehicle(vehicleIdA)).status).toBe("stored");
    } finally {
      try { wsA?.close(); } catch {}
      try { wsB?.close(); } catch {}
      await srv.stop();
    }
  });

  test("Concurrent capacity enforcement & map-editor round-trip (door/spawn offsets, heading, editor-only kinds)", async () => {
    const map = normalizeIslandMap({
      version: 2,
      regionId: "vice-key-1",
      objects: [
        {
          id: "vk-dealership-1",
          source: "added",
          name: "Vice Key Auto Sales",
          category: "building",
          assetType: "house:autoDealership",
          pos: [121.77, 0, 61.71],
          rotY: -3.0257,
          scale: 1,
          dealership: {
            enabled: true,
            label: "Vice Key Auto Sales",
            doorOffset: [0, 5.5],
            spawnOffset: [0, 9.5],
            spawnHeadingOffset: 0,
          },
        },
        {
          id: "custom-1car-garage",
          source: "added",
          name: "1-Car Buyable Garage",
          category: "building",
          assetType: "house:enclosedGarageSingle",
          pos: [146.52, 0, 56.49],
          rotY: -2.7892,
          scale: 1,
          garage: {
            enabled: true,
            buyable: true,
            price: 300,
            capacity: 1,
            allowedKinds: ["car", "boat"],
            label: "1-Car Buyable Garage",
            doorOffset: [1.5, 6.5],
            spawnOffset: [1.5, 10.5],
            spawnHeadingOffset: 0.5,
          },
        },
      ],
    });

    const parsedGarage = extractGaragesFromMap(map).find((g) => g.id === "custom-1car-garage");
    expect(parsedGarage).toBeTruthy();
    expect(parsedGarage.garage.doorOffset).toEqual([1.5, 6.5]);
    expect(parsedGarage.garage.spawnOffset).toEqual([1.5, 10.5]);
    expect(parsedGarage.garage.spawnHeadingOffset).toBe(0.5);
    expect(V1_LIVE_VEHICLE_KINDS).toEqual(["car"]);
    expect(PRESETS.enclosedBoatGarage.defaultGarage.allowedKinds).toContain("boat");

    const srv = await bootMemoryServer({
      regionMaps: { "vice-key-1": map },
    });
    let ws = null;
    try {
      // Replace room map in-memory with custom round-tripped map for this test
      srv.room.map = map;
      const u = await signup(srv, "cap@test.dev", "CapTester");
      await srv.store.applyEconomyTx({
        playerId: u.user.id,
        idempotencyKey: "grant-cap",
        deltaMoney: 5000,
        reason: "test_grant",
      });
      const conn = await connectAndJoin(srv, u.token);
      ws = conn.ws;
      const p = srv.room.players.get(u.user.id);
      const dealer = extractDealershipsFromMap(map)[0];
      const g = extractGaragesFromMap(map)[0];

      // Buy garage access
      p.x = g.x;
      p.z = g.z;
      const bg = await postJson(srv, `/api/garages/${g.id}/buy`, u.token, { idempotencyKey: "buy-g1" });
      expect(bg.status).toBe(200);

      // Simultaneous purchases of two distinct vehicles into a 1-slot garage -> 1 succeeds, 1 GARAGE_FULL
      p.x = dealer.x;
      p.z = dealer.z;
      const [c1, c2] = await Promise.all([
        postJson(srv, "/api/dealership/buy", u.token, {
          dealershipId: dealer.id,
          modelId: "redHatchback",
          garageId: g.id,
          idempotencyKey: "cap-car-1",
        }),
        postJson(srv, "/api/dealership/buy", u.token, {
          dealershipId: dealer.id,
          modelId: "classicMuscle",
          garageId: g.id,
          idempotencyKey: "cap-car-2",
        }),
      ]);
      expect([c1.status, c2.status].sort((a, b) => a - b)).toEqual([200, 409]);
      const fullErr = c1.status === 409 ? await c1.json() : await c2.json();
      expect(fullErr.error).toBe("GARAGE_FULL");
    } finally {
      try { ws?.close(); } catch {}
      await srv.stop();
    }
  });
});

test("dealership delivers chosen color once, seats driver and reserves storage even with a blocked lot", async () => {
  const srv = await bootMemoryServer();
  let ws;
  try {
    const a = await signup(srv,"buyer@test.dev","Buyer");
    await srv.store.applyEconomyTx({playerId:a.user.id,deltaMoney:1000,idempotencyKey:"fund-buyer",reason:"test"});
    ({ws}=await connectAndJoin(srv,a.token));
    const p=srv.room.players.get(a.user.id);
    const [dealer]=extractDealershipsFromMap(srv.room.map);
    p.x=dealer.x; p.z=dealer.z;
    const order={dealershipId:dealer.id,modelId:"redHatchback",driveAway:true,paint:"#03b6aa",idempotencyKey:"deliver-one"};
    const buy=body=>postJson(srv,"/api/dealership/buy",a.token,body);
    expect((await buy({...order,paint:"invalid"})).status).toBe(400);
    const receipt=await (await buy(order)).json();
    expect(receipt.vehicle.status).toBe("spawned");
    expect(receipt.money).toBe(1100);
    const car=srv.room.getOwnedVehicleEntity(receipt.vehicle.id);
    expect(car.colorHex).toBe(order.paint);
    expect(car.netId).toBe(p.vehicleId);
    expect(car.driverId).toBe(a.user.id);
    expect(car.x).toBeCloseTo(dealer.spawnX);
    expect((await (await buy(order)).json()).idempotentReplay).toBe(true);
    expect((await buy({...order,paint:"#ffffff"})).status).toBe(409);
    expect((await srv.store.listOwnedVehicles(a.user.id)).length).toBe(1);
    srv.room.canSpawnOwnedVehicle=()=>false;
    const fallback=await (await buy({...order,idempotencyKey:"deliver-two"})).json();
    expect(fallback.vehicle?.status,JSON.stringify(fallback)).toBe("stored");
    expect(fallback.deliveryError).toBe("SPAWN_BLOCKED");
    expect(p.vehicleId).toBe(car.netId);
  } finally {
    ws?.close();
    await srv.stop();
  }
});

test("garage repairs missing cars, recovers wrecks and recalls unattended cars without duplicates", async () => {
  const srv = await bootMemoryServer();
  let ws;
  try {
    const { user, token } = await signup(srv, "recover@test.dev", "Recover");
    ({ ws } = await connectAndJoin(srv, token));
    const { room, store } = srv;
    const player = room.players.get(user.id);
    const [dealer] = extractDealershipsFromMap(room.map);
    const [garage] = extractGaragesFromMap(room.map);
    player.x = dealer.x;
    player.z = dealer.z;
    const buy = await postJson(srv, "/api/dealership/buy", token, {
      dealershipId: dealer.id, modelId: "redHatchback", paint: "#e12243", idempotencyKey: "recovery-car",
    });
    const { vehicle, money } = await buy.json();
    const path = "/api/garages/" + garage.id;
    const retrieve = (recall = false) => postJson(srv, path + "/retrieve", token, { vehicleId: vehicle.id, recall });
    const list = async () => (await (await getJson(srv, "/api/vehicles", token)).json()).vehicles;
    const live = () => [...room.vehicles.vehicles.values()].filter(v => v.ownedVehicleId === vehicle.id);
    player.x = garage.x;
    player.z = garage.z;
    expect((await retrieve()).status).toBe(200);
    const [original] = live();
    room.ownedVehicleNetIds.clear();
    expect((await list())[0].garageState).toBe("driving");
    expect(room.getOwnedVehicleEntity(vehicle.id)).toBe(original);

    room.handleVehicleExit(user.id);
    room.vehicles.removeVehicle(original.netId);
    expect((await list())[0].status).toBe("stored");
    expect((await retrieve()).status).toBe(200);
    const [replacement] = live();
    expect(replacement.colorHex).toBe("#e12243");
    expect(replacement.driverId).toBe(user.id);

    room.vehicles.destroyVehicle(replacement, room.tickCount, room.players);
    expect((await retrieve()).status).toBe(200);
    expect(live()).toHaveLength(1);
    const [parked] = live();
    room.handleVehicleExit(user.id);
    parked.x = dealer.x;
    parked.z = dealer.z;
    player.x = garage.x;
    player.z = garage.z;
    const responses = await Promise.all([retrieve(true), retrieve(true)]);
    expect(responses.map(r => r.status).sort()).toEqual([200,409]);
    expect(live()).toHaveLength(1);
    expect(live()[0].driverId).toBe(user.id);
    expect(live()[0].netId).not.toBe(parked.netId);
    expect(player.money).toBe(money);
    expect((await store.listOwnedVehicles(user.id))).toHaveLength(1);

    room.handleVehicleExit(user.id);
    live()[0].x = dealer.x;
    live()[0].z = dealer.z;
    const blocker = room.vehicles.spawnVehicle({
      modelId: "redHatchback", x: garage.spawnX, z: garage.spawnZ, heading: 0, state: VEHICLE_STATE.PARKED,
    });
    const blocked = await retrieve(true);
    expect(blocked.status).toBe(409);
    expect((await blocked.json()).message).toContain("safely stored");
    expect((await list())[0].status).toBe("stored");
    expect(live()).toHaveLength(0);
    room.vehicles.removeVehicle(blocker.netId);
    expect((await retrieve()).status).toBe(200);

    room.handleVehicleExit(user.id);
    live()[0].driverId = "disconnected-driver";
    expect((await list())[0].status).toBe("stored");
    expect(live()).toHaveLength(0);
    expect((await retrieve()).status).toBe(200);
    room.despawnOwnedVehicle(vehicle.id);
    const saved = await postJson(srv, path + "/store", token, {vehicleId:vehicle.id});
    expect(saved.status).toBe(200);
    expect((await saved.json()).vehicle.status).toBe("stored");
  } finally {
    ws?.close();
    await srv.stop();
  }
});

test("Moonlight requires external premium ownership and its GT wing fits only that car", async () => {
  const { isPremiumVehicle, pickWeightedVehicle }=await import("../../shared/vehicle-catalog.js");
  const { getAllowedVehicleIdsForSpot, normalizeParkingSpot }=await import("../../shared/parking-spots.js");
  const { MOONLIGHT, MOONLIGHT_WING_UPGRADE, installedMoonlightWing }=await import("../../shared/moonlight.js");
  expect(isPremiumVehicle(MOONLIGHT.id)).toBe(true);
  expect(getAllowedVehicleIdsForSpot({allowedModels:[MOONLIGHT.id],allowedCategories:["sports","special"]})).not.toContain(MOONLIGHT.id);
  expect(normalizeParkingSpot({allowedModels:[MOONLIGHT.id]}).allowedModels).toEqual([]);
  for(const pool of ["all","traffic","commercial","residential","roadside","special"]){
    expect(pickWeightedVehicle(()=>.99999,{pool}).modelId).not.toBe(MOONLIGHT.id);
  }
  const srv=await bootMemoryServer();
  let ws;
  try {
    const a=await signup(srv,"moonlight-owner@test.dev","Moonowner");
    ({ws}=await connectAndJoin(srv,a.token));
    const room=srv.room;
    // Current saved maps do not need a dealership or public garage to test
    // acquisition rules. Author this pair inside this fixture's room only.
    room.map={...room.map,objects:[
      {id:"vk-dealership-1",pos:[121.77,0,61.71],dealership:{enabled:true}},
      {id:"vk-public-garage-1",pos:[146.52,0,56.49],garage:{enabled:true,buyable:false,capacity:4}},
    ]};
    const player=room.players.get(a.user.id);
    const dealer=extractDealershipsFromMap(room.map).find(d=>d.id==="vk-dealership-1");
    const garage=extractGaragesFromMap(room.map).find(g=>g.id==="vk-public-garage-1");
    await srv.store.applyEconomyTx({playerId:a.user.id,idempotencyKey:"moon-test-cash",deltaMoney:10000,reason:"test"});
    player.x=dealer.x;player.z=dealer.z;
    const res=await postJson(srv,"/api/dealership/buy",a.token,{dealershipId:dealer.id,modelId:MOONLIGHT.id,
      garageId:garage.id,idempotencyKey:"moon-cash-block"});
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({error:"PREMIUM_VEHICLE_ONLY"});
    const state=await (await getJson(srv,"/api/vehicles",a.token)).json();
    expect(state.catalog.some(item=>item.modelId===MOONLIGHT.id)).toBe(false);
    expect(state.vehicles).toEqual([]);

    // Test-only store seed stands in for a future receipt. No live dealership,
    // free grant, or payment integration can create this owner's Moonlight.
    const seed=async (modelId)=>await srv.store.buyVehicle({playerId:a.user.id,modelId,price:0,
      paint:MOONLIGHT.color, garageId:garage.id,garageConfig:garage.garage,
      clientKey:"moon-fixture-"+modelId,requestFingerprint:modelId});
    const moon=(await seed(MOONLIGHT.id)).vehicle;
    const other=(await seed("redHatchback")).vehicle;
    player.x=garage.x;player.z=garage.z;
    async function upgrade(vehicleId,upgradeId, idempotencyKey) {
      return await postJson(srv,`/api/vehicles/${vehicleId}/upgrade`,a.token,{garageId:garage.id,upgradeId,idempotencyKey});
    }
    const wrong=await upgrade(other.id,MOONLIGHT_WING_UPGRADE,"moon-wing-wrong");
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toMatchObject({error:"INCOMPATIBLE_UPGRADE"});
    const apply=await upgrade(moon.id,MOONLIGHT_WING_UPGRADE,"moon-wing-apply");
    expect(apply.status).toBe(200);
    const {vehicle}=await apply.json();
    expect(installedMoonlightWing(MOONLIGHT.id,vehicle.upgrades)).toBe("moonlight-gt");
    const remove=await upgrade(moon.id,"wing:stock","moon-wing-remove");
    expect(remove.status).toBe(200);
    expect(installedMoonlightWing(MOONLIGHT.id,(await remove.json()).vehicle.upgrades)).toBe("stock");
  } finally {
    ws?.close();
    await srv.stop();
  }
});
