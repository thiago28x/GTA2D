import { expect, test } from "bun:test";
import { NetClient } from "../../game3d/net.js";
import { getRandomRoadsideSpawn } from "../../shared/island-math.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";
import { VehicleRegistry } from "../../shared/vehicle-registry.js";
import { createGameServer } from "../index.js";

test("welcome keeps protected, reserved and currently used vehicles but respects private story ownership", () => {
  const registry = new VehicleRegistry({ trafficCount: 0 });
  const spawn = (x, properties) => Object.assign(registry.spawnVehicle({
    x, z: 0, heading: 0, modelId: "redHatchback", state: VEHICLE_STATE.PARKED,
  }), properties);
  const self = "viewer";
  const near = spawn(0);
  spawn(120);
  const keys = Object.entries({
    ownedVehicleId: "car-key", ownerId: self, driverId: "friend", storyLoaner: true,
    storyScripted: true, storyLocked: true, travisOpeningCar: true, depotCabOwner: self,
    missionEscortOwner: self, missionEscortLocked: true, storyNpcDriver: "story-npc", storyVehicleOwner: self,
  }).map(([flag, value]) => spawn(120, { [flag]: value }).netId);
  const using = spawn(120);
  spawn(0, { storyVehicleOwner: "other-player" });
  const result = registry.getWelcomeMeta({ id: self, x: 0, z: 0, vehicleId: using.netId }, 68);
  expect(result.vehicles.map(v => v.n)).toEqual([near.netId, ...keys, using.netId]);
  expect(result.vehicleCount).toBe(keys.length + 3);
  expect(registry.getAllMeta(self)).toHaveLength(result.vehicleCount);
});

test("capable and legacy clients join together; interest promotion delivers metadata before the first hot frame", async () => {
  const fixture = await createGameServer({
    host: "127.0.0.1", port: 0, databaseUrl: "", trafficCount: 0,
    parkedVehicles: [], colliders: [], liveViceKeyStory: false, serveStatic: false, devMode: true,
  });
  const clients = [];
  let timeout;
  try {
    const { room, store } = fixture;
    const near = getRandomRoadsideSpawn(() => .31, room.map);
    const far = { x: near.x + room.interestRadius * 3, z: near.z };
    const spawn = point => room.vehicles.spawnVehicle({ ...point, heading: 0, modelId: "redHatchback", state: VEHICLE_STATE.PARKED });
    const close = spawn({ ...near, x: near.x + 4 }), distant = spawn(far);
    const firstMetaFound = [];
    let snapshotAfterPromotion;
    let resolvePromotion;
    const promoted = new Promise(resolve => { resolvePromotion = resolve; });
    async function join(name, nearbyVehicleWelcome) {
      const response = await fetch(fixture.url + "/auth/signup", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: name + "@example.invalid", password: "fixture-local-password" }),
      });
      const profile = await response.json();
      expect(typeof profile.token).toBe("string");
      await store.loadOrCreatePlayer({ id: profile.user.id, username: name, regionId: room.regionId,
        spawn: near, vehicleModel: "redHatchback" });
      await store.savePlayerCheckpoint(profile.user.id, { ...near, regionId: room.regionId });
      return new Promise((resolve, reject) => {
        const client = new NetClient({
          wsUrl: fixture.wsUrl, token: profile.token, localDev: true, nearbyVehicleWelcome,
          onWelcome: resolve, onLobbyRedirect: code => reject(new Error(code)), onAuthClosed: reject,
          ...(nearbyVehicleWelcome ? {
            onVehicleMeta: msg => { if (msg.vehicles.some(v => v.n === distant.netId)) firstMetaFound.push("meta"); },
            onSnapshot: msg => {
              if (!snapshotAfterPromotion && msg.vehicles.some(v => v.n === distant.netId)) {
                snapshotAfterPromotion = msg;
                firstMetaFound.push("snapshot");
                resolvePromotion();
              }
            },
          } : {}),
        });
        clients.push(client);
        client.connect();
      });
    }
    async function bounded(promise) {
      try {
        return await Promise.race([promise, new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error("loopback interest promotion timed out")), 3500);
        })]);
      } finally { clearTimeout(timeout); }
    }
    const welcome = await bounded(join("nearby-client", true));
    expect(welcome.vehicles.map(v => v.n)).toContain(close.netId);
    expect(welcome.vehicles.map(v => v.n)).not.toContain(distant.netId);
    expect(welcome.vehicleCount).toBeGreaterThan(welcome.vehicles.length);
    const legacy = await bounded(join("legacy-client", false));
    expect(legacy.vehicles.map(v => v.n)).toContain(distant.netId);
    expect(legacy.vehicleCount).toBeUndefined();
    expect(room.players.size).toBe(2);
    expect(room.players.get(welcome.playerId).knownVehicleNetIds.has(distant.netId)).toBe(false);

    // Model a car moving into the area while both sockets are live. Check
    // actual wire order: a new mesh can be constructed on this first frame.
    distant.x = near.x + 3;
    distant.z = near.z;
    distant.dirtyTick++;
    room.vehicles.grid.upsert(distant.netId, distant.x, distant.z);
    room.broadcastSnapshots();
    await bounded(promoted);
    expect(firstMetaFound).toEqual(["meta", "snapshot"]);
    expect(room.players.get(welcome.playerId).knownVehicleNetIds.has(distant.netId)).toBe(true);
    expect(room.buildSnapshotFor(welcome.playerId).newVehicleMetas).toHaveLength(0);
  } finally {
    clearTimeout(timeout);
    clients.forEach(client => client.disconnect());
    await fixture.stop();
  }
}, 8000);
