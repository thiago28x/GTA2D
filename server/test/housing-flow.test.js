import { expect, test } from "bun:test";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { createGameServer } from "../index.js";
import { C2S, S2C, PROTOCOL_VERSION } from "../../shared/protocol.js";
import { extractDealershipsFromMap, DEALERSHIP_CATALOG } from "../../shared/vehicle-ownership.js";

const REGION = "vice-key-1";

async function connect(server, token) {
  const ws = new WebSocket(server.wsUrl + "?token=" + encodeURIComponent(token));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ws.close(); reject(Error("WELCOME timeout")); }, 5000);
    ws.onopen = () => ws.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION, regionId: REGION }));
    ws.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.type === S2C.WELCOME) { clearTimeout(timer); resolve(ws); }
      else if (msg.type === S2C.ERROR) { clearTimeout(timer); reject(Error(JSON.stringify(msg))); }
    };
    ws.onerror = e => { clearTimeout(timer); reject(e); };
  });
}

test("housing purchase increases usable home storage and persists vehicle identity (HTTP, WS, Postgres)", async () => {
  const pg = await startDisposablePostgres();
  let srv, wsA, wsB;
  try {
    const boot = () => createGameServer({
      databaseUrl: pg.databaseUrl, host: "127.0.0.1", port: 0, trustProxy: false,
      devMode: true,
      trafficCount: 0, cpuSoftCapPct: 101, cpuHardCapPct: 101,
    });
    srv = await boot();
    const call = async (path, token, body) => {
      const response = await fetch(srv.url + path, {
        method: body === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, value: await response.json() };
    };
    const signup = async username => {
      const { status, value } = await call("/auth/signup", null, { email: username + "@test.dev", username, password: "Password123!" });
      expect(status).toBe(200);
      return value;
    };
    const a = await signup("housing_owner"), b = await signup("housing_visitor");
    const catalog = async token => (await call("/api/properties?regionId=" + REGION, token)).value;
    await srv.store.applyEconomyTx({ playerId: a.user.id, idempotencyKey: "housing-flow-money", deltaMoney: 100000, reason: "test_grant" });
    wsA = await connect(srv, a.token);
    wsB = await connect(srv, b.token);

    const dealer=extractDealershipsFromMap(srv.room.map)[0];
    expect(dealer).toBeDefined();
    const garageState=async token=>(await call("/api/vehicles?regionId="+REGION,token)).value;
    const playerA=srv.room.players.get(a.user.id),playerB=srv.room.players.get(b.user.id);
    const mv=(p,x,z)=>{p.x=x;p.z=z;p.elevY=0;};
    mv(playerA,dealer.x,dealer.z);
    mv(playerB,dealer.x,dealer.z);
    const modelId=DEALERSHIP_CATALOG[0].modelId;
    const buyCar=(token,garageId,idempotencyKey)=>call("/api/dealership/buy",token,{
      dealershipId:dealer.id,modelId,garageId,idempotencyKey,paint:"#c23145",
    });
    const publicGarage=(await garageState(a.token)).garages.find(g=>!g.garage.buyable&&g.garage.capacity===4);
    expect(publicGarage?.id).toBeTruthy();
    const publicIds=[];
    for(let i=0;i<4;i++) {
      const purchased=await buyCar(a.token,publicGarage.id,"housing-public-"+i);
      expect(purchased.status,JSON.stringify(purchased.value)).toBe(200);
      publicIds.push(purchased.value.vehicle.id);
    }
    expect((await buyCar(a.token,publicGarage.id,"housing-public-full")).value.error).toBe("GARAGE_FULL");
    expect((await garageState(a.token)).garages.find(g=>g.id===publicGarage.id).free).toBe(0);
    const initial = await catalog(a.token);
    expect(initial.purchaseEnabled).toBe(true);
    expect(initial.publicCapacity).toBe(4);
    const eligible = initial.properties.filter(p => !p.storyOnly && p.heatPrice === 0 && p.capacity > 0);
    expect(eligible.length).toBeGreaterThanOrEqual(2);
    const first = eligible.find(p => p.modelId==="trailer_gulfstream" && p.storageKind==="outdoor");
    const second = eligible.find(p => p.capacity >= 2 && p.id !== first?.id);
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    const buyProperty = async (token, p, key) => call("/api/properties/buy", token, {
      regionId: REGION, propertyId: p.id, quoteVersion: p.quoteVersion, idempotencyKey: key,
    });
    const results = await Promise.all([
      buyProperty(a.token, first, "housing-flow-first"),
      buyProperty(a.token, first, "housing-flow-first"),
    ]);
    for (const result of results) expect(result.status, JSON.stringify(result.value)).toBe(200);
    expect(results[0].value.deed.id).toBe(results[1].value.deed.id);
    const boughtSecond = await buyProperty(a.token, second, "housing-flow-second");
    expect(boughtSecond.status, JSON.stringify(boughtSecond.value)).toBe(200);
    const purchased = await catalog(a.token);
    expect(purchased.totalCapacity).toBe(4 + first.capacity + second.capacity);
    expect(purchased.money).toBe(initial.money - first.cashPrice - second.cashPrice);
    expect(srv.room.players.get(a.user.id).money).toBe(purchased.money);
    const unrelated = await catalog(b.token);
    expect(unrelated.totalCapacity).toBe(4);
    expect(unrelated.deeds).toHaveLength(0);

    const homeGarage = (await garageState(a.token)).garages.find(g => g.id === first.garageId);
    expect(homeGarage?.hasAccess).toBe(true);
    expect(homeGarage.garage.storageKind).toBe("outdoor");
    const visitorGarage = (await garageState(b.token)).garages.find(g => g.id === first.garageId);
    expect(visitorGarage?.hasAccess ?? false).toBe(false);
    const denied = await buyCar(b.token, first.garageId, "housing-flow-denied");
    expect(denied.status).toBeGreaterThanOrEqual(400);
    const vehicleBuy = await buyCar(a.token, first.garageId, "housing-flow-car");
    expect(vehicleBuy.status, JSON.stringify(vehicleBuy.value)).toBe(200);
    const vehicle = vehicleBuy.value.vehicle;
    expect(vehicle.garageId).toBe(first.garageId);
    const full = await buyCar(a.token, first.garageId, "housing-flow-full");
    expect(full.value.error).toBe("GARAGE_FULL");
    mv(playerA, homeGarage.x, homeGarage.z);
    const retrieved = await call("/api/garages/" + encodeURIComponent(homeGarage.id) + "/retrieve", a.token, { vehicleId: vehicle.id });
    expect(retrieved.status, JSON.stringify(retrieved.value)).toBe(200);
    expect(retrieved.value.vehicle.id).toBe(vehicle.id);
    expect(srv.room.getOwnedVehicleEntity(vehicle.id)).toBeTruthy();

    // Park a street vehicle at the second owned home garage and persist it to owned_vehicles in Postgres.
    srv.room.handleVehicleExit(a.user.id);
    const secondGarage = (await garageState(a.token)).garages.find(g => g.id === second.garageId);
    expect(secondGarage?.hasAccess).toBe(true);
    mv(playerA, secondGarage.x, secondGarage.z);
    const streetCar = srv.room.vehicles.spawnVehicle({
      modelId: "tanCompactSedan",
      colorHex: "#d94f30",
      x: secondGarage.spawnX,
      z: secondGarage.spawnZ,
      heading: secondGarage.spawnHeading,
      tick: srv.room.tickCount,
    });
    const beforeSave = await garageState(a.token);
    const listedStorable = beforeSave.storableVehicles.find(v => v.garageId === secondGarage.id && v.netId === streetCar.netId);
    expect(listedStorable).toBeDefined();
    expect(listedStorable.modelId).toBe("tanCompactSedan");

    // Non-owner cannot save a vehicle into someone else's home garage.
    mv(playerB, secondGarage.x, secondGarage.z);
    const deniedSave = await call("/api/garages/" + encodeURIComponent(secondGarage.id) + "/store", b.token, { netId: streetCar.netId });
    expect(deniedSave.status).toBe(403);

    // Owner saves the parked street vehicle directly into PostgreSQL owned_vehicles.
    const savedStreet = await call("/api/garages/" + encodeURIComponent(secondGarage.id) + "/store", a.token, { netId: streetCar.netId });
    expect(savedStreet.status, JSON.stringify(savedStreet.value)).toBe(200);
    const parkedVehicle = savedStreet.value.vehicle;
    expect(parkedVehicle.modelId).toBe("tanCompactSedan");
    expect(parkedVehicle.paint).toBe("#d94f30");
    expect(parkedVehicle.garageId).toBe(secondGarage.id);
    expect(parkedVehicle.status).toBe("stored");
    expect(parkedVehicle.acquisitionType).toBe("garage_park");
    expect(srv.room.vehicles.vehicles.has(streetCar.netId)).toBe(false);

    wsA.close(); wsA = null;
    wsB.close(); wsB = null;
    await srv.stop(); srv = null;

    srv = await boot();
    wsA = await connect(srv, a.token);
    const reloaded = await catalog(a.token);
    expect(reloaded.totalCapacity).toBe(purchased.totalCapacity);
    const restored=await garageState(a.token);
    expect(restored.vehicles.filter(v=>v.garageId===publicGarage.id).map(v=>v.id).sort()).toEqual(publicIds.sort());
    const persisted = restored.vehicles.find(v => v.id === vehicle.id);
    expect(persisted).toBeDefined();
    expect(persisted.garageId).toBe(first.garageId);
    expect(persisted.paint).toBe(vehicle.paint);
    expect(persisted.status).toBe("stored");
    const persistedParked = restored.vehicles.find(v => v.id === parkedVehicle.id);
    expect(persistedParked).toBeDefined();
    expect(persistedParked.garageId).toBe(secondGarage.id);
    expect(persistedParked.modelId).toBe("tanCompactSedan");
    expect(persistedParked.paint).toBe("#d94f30");
    expect(persistedParked.status).toBe("stored");
    expect(srv.room.getOwnedVehicleEntity(vehicle.id)).toBeFalsy();
    const restartedPlayer=srv.room.players.get(a.user.id);
    mv(restartedPlayer,homeGarage.x,homeGarage.z);
    const recalled=await call("/api/garages/"+encodeURIComponent(homeGarage.id)+"/retrieve",a.token,{vehicleId:vehicle.id,recall:true});
    expect(recalled.status,JSON.stringify(recalled.value)).toBe(200);
    expect(recalled.value.vehicle.id).toBe(vehicle.id);
    srv.room.handleVehicleExit(a.user.id);
    mv(restartedPlayer,secondGarage.x,secondGarage.z);
    const retrievedParked=await call("/api/garages/"+encodeURIComponent(secondGarage.id)+"/retrieve",a.token,{vehicleId:parkedVehicle.id});
    expect(retrievedParked.status,JSON.stringify(retrievedParked.value)).toBe(200);
    expect(retrievedParked.value.vehicle.id).toBe(parkedVehicle.id);
  } finally {
    wsA?.close(); wsB?.close();
    if (srv) await srv.stop();
    await pg.stop();
  }
}, 45000);
