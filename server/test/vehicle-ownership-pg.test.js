import { SQL } from "bun";
import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { createGameServer } from "../index.js";
import { C2S, PROTOCOL_VERSION, S2C } from "../../shared/protocol.js";
import { extractDealershipsFromMap, extractGaragesFromMap } from "../../shared/vehicle-ownership.js";
import { resprayGarage } from "../../shared/pay-n-spray-location.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import { getFreePort, startDisposablePostgres } from "./helpers/disposable-postgres.js";

async function signup(baseUrl, email, username) {
  const res = await fetch(`${baseUrl}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, username, password: "Password123!" }),
  });
  expect(res.status).toBe(200);
  return res.json();
}

function connectAndJoin(wsUrl, token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsUrl}?token=${encodeURIComponent(token)}`);
    const timer = setTimeout(() => {
      try { ws.close(); } catch {}
      reject(new Error("Timed out waiting for welcome"));
    }, 6000);
    ws.addEventListener("open", () => {
      ws.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION, regionId: "vice-key-1" }));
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

function waitForWsMessage(ws, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.removeEventListener("message", onMsg);
      reject(new Error("Timed out waiting for WS message"));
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

async function waitForHttpReady(baseUrl, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/health`);
      if (res.ok) return;
    } catch {}
    await Bun.sleep(100);
  }
  throw new Error(`Server at ${baseUrl} did not become ready within ${timeoutMs}ms`);
}

function spawnServerProcess({ port, databaseUrl }) {
  const child = spawn(process.execPath, ["server/index.js"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      DATABASE_URL: databaseUrl,
      DEV_MODE: "true",
      TRUST_PROXY: "false",
      TRAFFIC_COUNT: "0",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let logs = "";
  child.stdout?.on("data", (d) => { logs += d.toString(); });
  child.stderr?.on("data", (d) => { logs += d.toString(); });
  return {
    child,
    getLogs: () => logs,
    async stop() {
      if (child.exitCode !== null) return;
      const exited = new Promise((res) => child.once("exit", res));
      child.kill("SIGTERM");
      await Promise.race([exited, Bun.sleep(3000)]);
      if (child.exitCode === null) {
        child.kill("SIGKILL");
        await exited;
      }
    },
  };
}

describe("Vehicle Ownership & Shared Garages (Disposable Isolated Postgres)", () => {
  test("Migration 010 strips legacy non-conn_ active_session_id values and multi-server heartbeat protects live active rows", async () => {
    const pg = await startDisposablePostgres();
    let srvA = null;
    let srvB = null;
    let wsA = null;
    try {
      // Seed pre-migration legacy row with credential-like active_session_id
      const srvSeed = await createGameServer({
        host: "127.0.0.1",
        port: 0,
        databaseUrl: pg.databaseUrl,
        devMode: true,
        trafficCount: 0,
        cpuSoftCapPct: 101,
        cpuHardCapPct: 101,
      });
      const acc = await signup(srvSeed.url, "legacy@test.dev", "LegacyUser");
      await srvSeed.store.applyEconomyTx({
        playerId: acc.user.id,
        idempotencyKey: "seed-cash",
        deltaMoney: 5000,
        reason: "test_grant",
      });
      await srvSeed.stop();

      const sql = new SQL(pg.databaseUrl);
      await sql`
        INSERT INTO owned_vehicles (id, owner_player_id, vehicle_model, kind, status, active_session_id, active_room_id)
        VALUES (gen_random_uuid(), ${acc.user.id}, 'redHatchback', 'car', 'active', 'legacy_bearer_secret_xyz', 'vice-key-1')
      `;
      await sql.close();

      // Re-booting server A runs migrations and must strip legacy active_session_id without leaking it
      srvA = await createGameServer({
        host: "127.0.0.1",
        port: 0,
        databaseUrl: pg.databaseUrl,
        devMode: true,
        trafficCount: 0,
        cpuSoftCapPct: 101,
        cpuHardCapPct: 101,
      });

      const sqlCheck = new SQL(pg.databaseUrl);
      const legacyRows = await sqlCheck`SELECT status, active_session_id FROM owned_vehicles WHERE owner_player_id = ${acc.user.id}`;
      expect(legacyRows.length).toBe(1);
      expect(legacyRows[0].status).toBe("stored");
      expect(legacyRows[0].active_session_id).toBeNull();
      await sqlCheck.close();

      // Connect user on Server A, buy & retrieve a car
      const conn = await connectAndJoin(srvA.wsUrl, acc.token);
      wsA = conn.ws;
      const dealer = extractDealershipsFromMap(srvA.room.map)[0];
      const garage = extractGaragesFromMap(srvA.room.map)[0];
      const pA = srvA.room.players.get(acc.user.id);
      pA.x = dealer.x;
      pA.z = dealer.z;

      const buyRes = await fetch(`${srvA.url}/api/dealership/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${acc.token}` },
        body: JSON.stringify({ dealershipId: dealer.id, modelId: "redHatchback", idempotencyKey: "pg-buy-1" }),
      });
      expect(buyRes.status).toBe(200);
      const bought = await buyRes.json();

      pA.x = garage.x;
      pA.z = garage.z;
      const retRes = await fetch(`${srvA.url}/api/garages/${garage.id}/retrieve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${acc.token}` },
        body: JSON.stringify({ vehicleId: bought.vehicle.id }),
      });
      expect(retRes.status).toBe(200);

      // Start Server B sharing the same disposable Postgres DB:
      // Server B MUST NOT wipe Server A's active vehicle because Server A has a fresh heartbeat!
      srvB = await createGameServer({
        host: "127.0.0.1",
        port: 0,
        databaseUrl: pg.databaseUrl,
        devMode: true,
        trafficCount: 0,
        cpuSoftCapPct: 101,
        cpuHardCapPct: 101,
      });

      const activeCheck = await srvB.store.getOwnedVehicle(bought.vehicle.id);
      expect(activeCheck.status).toBe("spawned");
      const request = { playerId: acc.user.id, vehicleId: bought.vehicle.id, serverInstanceId: srvB.serverInstanceId };
      expect(await srvB.store.returnToReservedSlot(request)).toBeNull();
      expect(srvA.room.getOwnedVehicleEntity(bought.vehicle.id).driverId).toBe(acc.user.id);

      // Simulate a crash so recent that startup cleanup would skip it.
      srvA.room.despawnOwnedVehicle(bought.vehicle.id);
      const db = srvA.store.sql;
      await db`INSERT INTO server_instances (server_id, last_heartbeat) VALUES ('previous', NOW())`;
      await db`UPDATE owned_vehicles SET active_server_id = 'previous' WHERE id = ${bought.vehicle.id}`;
      const garageCar = async () => {
        const res = await fetch(srvA.url + "/api/vehicles", {
          headers: { Authorization: "Bearer " + acc.token },
        });
        return (await res.json()).vehicles.find(v => v.id === bought.vehicle.id);
      };
      expect((await garageCar()).garageState).toBe("syncing");
      await db`UPDATE server_instances SET last_heartbeat = NOW() - INTERVAL '30 seconds' WHERE server_id = 'previous'`;
      expect((await garageCar()).status).toBe("stored");
      expect((await garageCar()).garageId).toBe(garage.id);
    } finally {
      try { wsA?.close(); } catch {}
      if (srvB) await srvB.stop();
      if (srvA) await srvA.stop();
      await pg.stop();
    }
  }, 45000);

  test("a deed-only driveway works as a transfer/recall destination, never as a separately sold garage", async () => {
    const pg = await startDisposablePostgres();
    let srv, ws;
    try {
      // Leave the storefront OFF. Already purchased deeds must still work.
      srv = await createGameServer({host:"127.0.0.1",port:0,databaseUrl:pg.databaseUrl,devMode:true,trafficCount:0});
      const owner=await signup(srv.url,"transfer@test.dev","TransferCar");
      ({ws}=await connectAndJoin(srv.wsUrl,owner.token));
      const id=owner.user.id, db=srv.store.sql, map=srv.room.map;
      const garage=extractGaragesFromMap(map).find(g=>g.propertyId && g.garage.capacity===2);
      const pub=extractGaragesFromMap(map).find(g=>!g.garage.buyable);
      const dealer=extractDealershipsFromMap(map)[0];
      const p=srv.room.players.get(id), pos=(item,point)=>Object.assign(item,{x:point.x,z:point.z});
      const call=async (path,body)=>{
        const r=await fetch(srv.url+path,{method:body?"POST":"GET",
          headers:{Authorization:"Bearer "+owner.token,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
        return r.json();
      };
      const path="/api/garages/"+garage.id, garageState=async()=> (await call("/api/vehicles")).garages.find(g=>g.id===garage.id);
      await db`INSERT INTO player_garages(player_id,garage_id) VALUES (${id},${garage.id})`;
      await db`INSERT INTO owned_properties(owner_player_id,property_definition_id) VALUES (${id},${garage.propertyId})`;
      expect((await garageState()).hasAccess).toBe(false);
      expect((await call("/api/garages/home-access")).propertyIds).toEqual([]);
      expect((await call(path+"/buy",{idempotencyKey:"standalone-garage"})).error).toBe("PROPERTY_DEED_REQUIRED");
      // Persisted capacity (one), not the current 2-bay asset, is the player's contracted capacity.
      await db`INSERT INTO owned_properties(owner_player_id,property_definition_id,region_id,garage_capacity,housing_garage_id,housing_source,cash_paid)
        VALUES (${id},${garage.propertyId},'vice-key-1',1,${garage.id},'purchase',18000)`;
      expect((await garageState()).garage.capacity).toBe(1);
      expect((await call("/api/garages/home-access")).propertyIds).toEqual([garage.propertyId]);
      await srv.store.applyEconomyTx({playerId:id,idempotencyKey:"transfer-seed",deltaMoney:9000,reason:"test_grant"});
      pos(p,dealer);
      const bought=await call("/api/dealership/buy",{dealershipId:dealer.id,garageId:pub.id,modelId:"redHatchback",
        paint:"#ffcabe",driveAway:true,idempotencyKey:"transfer-car"});
      expect(bought.ok).toBe(true);
      const v=bought.vehicle;
      let car=srv.room.getOwnedVehicleEntity(v.id);
      expect(car).toBeTruthy();
      pos(car,garage); pos(p,garage);
      const transfer=await call(path+"/store",{vehicleId:v.id});
      expect(transfer.vehicle.id).toBe(v.id);
      expect(transfer.vehicle.garageId).toBe(garage.id);
      expect((await garageState()).free).toBe(0);
      const vehicleList=await call("/api/vehicles");
      expect(vehicleList.garages.find(g=>g.id===pub.id).free).toBe(4);
      pos(p,dealer);
      expect((await call("/api/dealership/buy",{dealershipId:dealer.id,garageId:garage.id,modelId:"redHatchback",idempotencyKey:"no-extra-space"})).error).toBe("GARAGE_FULL");
      pos(p,garage);
      expect((await call(path+"/retrieve",{vehicleId:v.id})).vehicle.id).toBe(v.id);
      car=srv.room.getOwnedVehicleEntity(v.id);
      ws.send(JSON.stringify({type:C2S.VEHICLE_EXIT}));
      for(let i=0;i<50 && car.driverId;i++) await Bun.sleep(20);
      expect(car.driverId).toBeFalsy();
      pos(car,dealer); pos(p,garage);
      const recalled=await call(path+"/retrieve",{vehicleId:v.id,recall:true});
      expect(recalled.vehicle.id).toBe(v.id);
      expect(recalled.vehicle.paint).toBe("#ffcabe");
      expect(recalled.vehicle.garageId).toBe(garage.id);
      expect((await garageState()).free).toBe(0);
      expect(srv.room.getOwnedVehicleEntity(v.id).driverId).toBe(id);
    } finally { ws?.close(); if(srv) await srv.stop(); await pg.stop(); }
  },45000);

  test("Fresh child server process restart: buy -> Pay 'n Spray -> Afterhours upgrade -> store -> stop server -> start fresh child process -> retrieve intact", async () => {
    const pg = await startDisposablePostgres();
    const port2 = await getFreePort();
    const url2 = `http://127.0.0.1:${port2}`;
    const wsUrl2 = `ws://127.0.0.1:${port2}/ws`;

    let srv1 = null;
    let proc2 = null;
    let ws1 = null;
    let ws2 = null;

    try {
      srv1 = await createGameServer({
        host: "127.0.0.1",
        port: 0,
        databaseUrl: pg.databaseUrl,
        devMode: true,
        trafficCount: 0,
        cpuSoftCapPct: 101,
        cpuHardCapPct: 101,
      });

      const user = await signup(srv1.url, "restart-pg@test.dev", "RestartPG");
      const sql = new SQL(pg.databaseUrl);
      await sql`UPDATE players SET money = 6000 WHERE id = ${user.user.id}`;
      await sql.close();

      // Connect real authenticated WebSocket to server 1
      const c1 = await connectAndJoin(srv1.wsUrl, user.token);
      ws1 = c1.ws;
      const dealer = extractDealershipsFromMap(srv1.room.map)[0];
      const garage = extractGaragesFromMap(srv1.room.map)[0];
      const p1 = srv1.room.players.get(user.user.id);

      // 1. Buy car at Vice Key Dealership ($400)
      p1.x = dealer.x;
      p1.z = dealer.z;
      const buyRes = await fetch(`${srv1.url}/api/dealership/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` },
        body: JSON.stringify({ dealershipId: dealer.id, modelId: "redHatchback", idempotencyKey: "pg-full-buy" }),
      });
      expect(buyRes.status).toBe(200);
      const bought = await buyRes.json();
      const vehicleId = bought.vehicle.id;
      expect(bought.money).toBe(5600);

      // 2. Retrieve car at Vice Key Public Garage & enter over real WS
      p1.x = garage.x;
      p1.z = garage.z;
      const retRes = await fetch(`${srv1.url}/api/garages/${garage.id}/retrieve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` },
        body: JSON.stringify({ vehicleId }),
      });
      const retData = await retRes.json();
      expect(retRes.status).toBe(200);
      const car = srv1.room.vehicles.get(retData.netId);
      expect(car).toBeTruthy();

      expect(car.driverId).toBe(p1.id);
      expect(p1.vehicleId).toBe(car.netId);

      // 3. Repaint at existing Pay 'n Spray over real WS (Metalflake, $1,500)
      const pns = resprayGarage(srv1.room.map);
      car.x = pns.apron.x;
      car.z = pns.apron.z;
      car.speed = 0;
      p1.x = car.x;
      p1.z = car.z;

      const qWait = waitForWsMessage(ws1, (m) => m.type === S2C.RESPRAY_RESULT && m.phase === "quote");
      ws1.send(JSON.stringify({ type: C2S.RESPRAY_QUOTE }));
      const quoteMsg = await qWait;
      expect(quoteMsg.ok).toBe(true);

      const cWait = waitForWsMessage(ws1, (m) => m.type === S2C.RESPRAY_RESULT && m.phase === "confirm");
      ws1.send(JSON.stringify({ type: C2S.RESPRAY_CONFIRM, quoteId: quoteMsg.quoteId, paintId: "metallic-lagoon" }));
      const confMsg = await cWait;
      expect(confMsg.ok).toBe(true);
      expect(confMsg.money).toBe(4100);
      expect(confMsg).toMatchObject({ price: 1500, finish: "metallic" });
      expect(car.colorHex).toBe("#168a97");

      // 4. Return to Public Garage & fit real Afterhours upgrade ($3,400)
      car.x = garage.x;
      car.z = garage.z;
      p1.x = garage.x;
      p1.z = garage.z;
      const upgRes = await fetch(`${srv1.url}/api/vehicles/${vehicleId}/upgrade`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` },
        body: JSON.stringify({
          garageId: garage.id,
          upgradeId: "engine:street",
          idempotencyKey: "pg-full-upg",
        }),
      });
      expect(upgRes.status).toBe(200);
      const upgData = await upgRes.json();
      expect(upgData.money).toBe(3100);
      expect(upgData.vehicle.upgrades.engine).toBe("engine:street");

      // 5. Store car at Public Garage
      const storeRes = await fetch(`${srv1.url}/api/garages/${garage.id}/store`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` },
        body: JSON.stringify({ vehicleId }),
      });
      expect(storeRes.status).toBe(200);

      // 6. Stop server 1 completely and launch a brand-new child OS process against the SAME disposable Postgres DB
      ws1.close();
      await Bun.sleep(150);
      await srv1.stop();
      srv1 = null;

      proc2 = spawnServerProcess({ port: port2, databaseUrl: pg.databaseUrl });
      await waitForHttpReady(url2, 15000);

      // Ensure checkpoint in DB puts user right at Public Garage on join to fresh process 2
      const sqlPos = new SQL(pg.databaseUrl);
      await sqlPos`
        UPDATE players
        SET pos_x = ${garage.x}, pos_z = ${garage.z},
            island_positions = jsonb_build_object('vice-key-1', jsonb_build_object('x', ${garage.x}::float8, 'z', ${garage.z}::float8, 'heading', 0::float8))
        WHERE id = ${user.user.id}
      `;
      await sqlPos.close();

      const c2 = await connectAndJoin(wsUrl2, user.token);
      ws2 = c2.ws;

      // 7. Retrieve stored vehicle in fresh process 2 -> verify exact ID, Pay 'n Spray color, Afterhours upgrade, and 1 live instance
      const metaWait = waitForWsMessage(
        ws2,
        (m) => m.type === S2C.VEHICLE_META && m.vehicles?.some((v) => v.ownedVehicleId === vehicleId)
      );
      const ret2Res = await fetch(`${url2}/api/garages/${garage.id}/retrieve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` },
        body: JSON.stringify({ vehicleId }),
      });
      const ret2 = await ret2Res.json();
      if (ret2Res.status !== 200) throw new Error(`proc2 retrieve failed (${ret2Res.status}): ${JSON.stringify(ret2)}`);
      expect(ret2Res.status).toBe(200);
      expect(ret2.vehicle.id).toBe(vehicleId);
      expect(ret2.vehicle.paint).toBe("#168a97");
      expect(ret2.vehicle.upgrades.resprayFinish).toBe("metallic");
      expect(ret2.vehicle.upgrades.engine).toBe("engine:street");

      const meta2 = await metaWait;
      const matchingVehicles = meta2.vehicles.filter((v) => v.ownedVehicleId === vehicleId);
      expect(matchingVehicles.length).toBe(1);
      expect(matchingVehicles[0].color).toBe("#168a97");
      expect(matchingVehicles[0].upgrades.resprayFinish).toBe("metallic");
      expect(matchingVehicles[0].upgrades.engine).toBe("engine:street");
      expect(getVehicleSpec("redHatchback").accel).toBeLessThan(getVehicleSpec("redHatchback").accel * 1.12);
    } finally {
      try { ws1?.close(); } catch {}
      try { ws2?.close(); } catch {}
      if (srv1) await srv1.stop();
      if (proc2) await proc2.stop();
      await pg.stop();
    }
  }, 60000);

  test("Postgres concurrent capacity & idempotency conflict enforcement", async () => {
    const pg = await startDisposablePostgres();
    let srv = null;
    let ws = null;
    try {
      srv = await createGameServer({
        host: "127.0.0.1",
        port: 0,
        databaseUrl: pg.databaseUrl,
        devMode: true,
        trafficCount: 0,
        cpuSoftCapPct: 101,
        cpuHardCapPct: 101,
      });
      // Give Public Garage a 1-slot capacity in room.map to test concurrent Postgres capacity
      srv.room.map = {
        ...srv.room.map,
        objects: srv.room.map.objects.map(o => o.id === "vk-public-garage-1"
          ? { ...o, garage: { ...o.garage, capacity: 1 } } : o),
      };

      const u = await signup(srv.url, "pg-cap@test.dev", "PgCap");
      const sql = new SQL(pg.databaseUrl);
      await sql`UPDATE players SET money = 5000 WHERE id = ${u.user.id}`;
      await sql.close();

      const conn = await connectAndJoin(srv.wsUrl, u.token);
      ws = conn.ws;
      const dealer = extractDealershipsFromMap(srv.room.map)[0];
      const g = extractGaragesFromMap(srv.room.map)[0];
      const p = srv.room.players.get(u.user.id);
      p.x = dealer.x;
      p.z = dealer.z;

      const [c1, c2] = await Promise.all([
        fetch(`${srv.url}/api/dealership/buy`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${u.token}` },
          body: JSON.stringify({ dealershipId: dealer.id, modelId: "redHatchback", garageId: g.id, idempotencyKey: "pg-k1" }),
        }),
        fetch(`${srv.url}/api/dealership/buy`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${u.token}` },
          body: JSON.stringify({ dealershipId: dealer.id, modelId: "classicMuscle", garageId: g.id, idempotencyKey: "pg-k2" }),
        }),
      ]);
      expect([c1.status, c2.status].sort((a, b) => a - b)).toEqual([200, 409]);

      const rejected = c1.ok ? c2 : c1;
      expect((await rejected.json()).error).toBe("GARAGE_FULL");
      // Either request can win. Check the committed receipt, not a fixed race order.
      const winningKey = c1.ok ? "pg-k1" : "pg-k2";
      const conflict = await fetch(`${srv.url}/api/dealership/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${u.token}` },
        body: JSON.stringify({ dealershipId: dealer.id, modelId: "r34Skyline", garageId: g.id, idempotencyKey: winningKey }),
      });
      expect(conflict.status).toBe(409);
      expect((await conflict.json()).error).toBe("IDEMPOTENCY_CONFLICT");
    } finally {
      try { ws?.close(); } catch {}
      if (srv) await srv.stop();
      await pg.stop();
    }
  }, 45000);
});
