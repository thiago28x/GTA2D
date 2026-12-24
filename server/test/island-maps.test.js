import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "fs";
import { join, resolve } from "path";
import { tmpdir } from "os";
import { REGIONS } from "../../shared/regions.js";
import { createDefaultIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";
import { getIslandBoundsZ, getMainRoadZ, isOnLandOrBridge } from "../../shared/island-math.js";
import { closestPointOnSegment2D } from "../../shared/road-network.js";
import { getRoadLayout } from "../../shared/road-furniture.js";
import { buildIslandStaticLayout, isVehicleFootprintClearOfRoads } from "../../shared/island-layout.js";
import { getVehicleSpec } from "../../shared/vehicle-catalog.js";
import {isSeaplaneParkingModel} from "../../shared/parking-spots.js";
import { C2S, PROTOCOL_VERSION, S2C, decodeMessage, encodeMessage } from "../../shared/protocol.js";
import { clearMapCache, loadRegionMap } from "../world/map-loader.js";
import { createGameServer } from "../index.js";

const MAPS_DIR = resolve(import.meta.dir, "..", "..", "data", "island-maps");

async function signupPlayer(baseUrl, email, password = "password123") {
  const res = await fetch(`${baseUrl}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return res.json();
}

function waitForMessage(ws, predicate, timeoutMs = 3000) {
  return new Promise((resolvePromise, reject) => {
    const timer = setTimeout(() => {
      ws.removeEventListener("message", onMsg);
      reject(new Error("Timed out waiting for WebSocket message"));
    }, timeoutMs);

    function onMsg(ev) {
      const msg = decodeMessage(ev.data);
      if (msg && predicate(msg)) {
        clearTimeout(timer);
        ws.removeEventListener("message", onMsg);
        resolvePromise(msg);
      }
    }
    ws.addEventListener("message", onMsg);
  });
}

describe("10-island maps, parametric geometry, layout overrides & admin region toggle", () => {
  test("all 10 canonical region map files exist and pass schema validation", () => {
    expect(REGIONS.length).toBe(10);
    for (const region of REGIONS) {
      const filePath = join(MAPS_DIR, `${region.id}.json`);
      expect(existsSync(filePath)).toBe(true);
      const raw = JSON.parse(readFileSync(filePath, "utf8"));
      const check = validateIslandMap(raw, region.id);
      expect(check.ok).toBe(true);
      expect(check.map.regionId).toBe(region.id);
      expect(check.map.name).toBe(region.name);
      expect(check.map.terrain.halfLen).toBeGreaterThanOrEqual(60);
      expect(Array.isArray(check.map.roads.crossStreetsX)).toBe(true);
    }

    const statusPath = join(MAPS_DIR, "regions-status.json");
    expect(existsSync(statusPath)).toBe(true);
    const statuses = JSON.parse(readFileSync(statusPath, "utf8"));
    for (const region of REGIONS) {
      expect(typeof statuses[region.id]).toBe("boolean");
    }
  });

  test("island-math respects per-map terrain and road parameters", () => {
    const customMap = createDefaultIslandMap("coral-heights-5");
    customMap.terrain.halfLen = 180;
    customMap.terrain.bridgeExtent = 230;
    customMap.terrain.halfWidth = 70;
    customMap.roads.mainCurveAmp = 9.0;

    // Default island ends at X=124, custom extends to 180
    expect(getIslandBoundsZ(160, null)).toBeNull();
    const customBounds = getIslandBoundsZ(160, customMap);
    expect(customBounds).not.toBeNull();
    expect(isOnLandOrBridge(160, 25, 1.5, customMap)).toBe(true);
    expect(isOnLandOrBridge(160, 25, 1.5, null)).toBe(false);

    expect(getMainRoadZ(60, customMap)).not.toBe(getMainRoadZ(60, null));
  });

  test("buildIslandStaticLayout reflects deleted, moved, and added buildings & cars", () => {
    const baseLayout = buildIslandStaticLayout({ map: createDefaultIslandMap("vice-key-1") });
    const modifiedMap = createDefaultIslandMap("mangrove-bay-2");
    modifiedMap.objects = [
      {
        id: "lot-01-ref6",
        source: "default",
        name: "Ref #6",
        category: "building",
        deleted: true,
        pos: [8.5, 0, 18.2],
        rotY: Math.PI,
        scale: 1,
      },
      {
        id: "added-1-house-ref4",
        source: "added",
        name: "Farmhouse",
        category: "building",
        assetType: "house:ref4",
        seed: 1,
        deleted: false,
        pos: [0, 0, -34],
        rotY: 0,
        scale: 1,
      },
      {
        id: "added-2-car-policeCruiser",
        source: "added",
        name: "Police Cruiser",
        category: "car",
        assetType: "car:policeCruiser",
        seed: 2,
        deleted: false,
        pos: [0, 0.06, 54],
        rotY: 1.57,
        scale: 1,
      },
      {
        id: "added-3-car-street",
        source: "added",
        name: "Street Car",
        category: "car",
        assetType: "car:policeCruiser",
        seed: 3,
        deleted: false,
        pos: [2, 0.06, 4],
        rotY: 1.57,
        scale: 1,
      },
    ];

    const customLayout = buildIslandStaticLayout({ map: modifiedMap });
    // Deleted lot-01-ref6 removes 1 collider, added house:ref4 adds 1 collider (same count, different coords)
    expect(customLayout.colliders.length).toBe(baseLayout.colliders.length);
    expect(customLayout.colliders.some((c) => Math.abs(c.x - 8.5) < 0.1 && Math.abs(c.z - 18.2) < 0.1)).toBe(false);
    expect(customLayout.colliders.some((c) => Math.abs(c.x - 0) < 0.1 && Math.abs(c.z - -34) < 0.1)).toBe(true);
    expect(customLayout.initialParkedVehicles.some((v) => v.modelId === "policeCruiser" && Math.abs(v.x) < 0.1 && Math.abs(v.z - 54) < 0.1)).toBe(true);
    expect(customLayout.initialParkedVehicles.some((v) => v.modelId === "policeCruiser" && Math.abs(v.x - 2) < 0.1 && Math.abs(v.z - 4) < 0.1)).toBe(false);
  });

  test("ambient cars use lot parking across regions, with no roadside shoulder spawns", () => {
    for (const region of REGIONS) {
      const rawMap = JSON.parse(readFileSync(join(MAPS_DIR, `${region.id}.json`), "utf8"));
      const map = validateIslandMap(rawMap, region.id).map;
      const { initialParkedVehicles } = buildIslandStaticLayout({ map });
      const { sampledRoads } = getRoadLayout(map);

      let landCarCount = 0;
      for (const vehicle of initialParkedVehicles) {
        const spec=getVehicleSpec(vehicle.modelId);
        if(spec.category==="watercraft"||isSeaplaneParkingModel(spec)) continue;
        // Authored roadblocks are intentional map objects, not ambient spawns.
        if(map.objects.some(o=>!o.deleted&&o.assetType==="car:"+vehicle.modelId&&Math.hypot(o.pos[0]-vehicle.x,o.pos[2]-vehicle.z)<.02))continue;
        landCarCount++;
        const radius = getVehicleSpec(vehicle.modelId).radius || 1.44;
        expect(isVehicleFootprintClearOfRoads(
          vehicle.x, vehicle.z, vehicle.heading, radius * 1.38, radius * 0.672, sampledRoads
        )).toBe(true);
        for (const road of sampledRoads) {
          let nearestRoadDistance = Infinity;
          for (let i = 0; i < road.samples.length - 1; i++) {
            const a = road.samples[i];
            const b = road.samples[i + 1];
            nearestRoadDistance = Math.min(
              nearestRoadDistance,
              closestPointOnSegment2D(vehicle.x, vehicle.z, a[0], a[1], b[0], b[1]).dist
            );
          }
          expect(nearestRoadDistance).toBeGreaterThan(road.width * 0.5 + 0.5);
        }
      }
      if (region.id === "miami-core-10") expect(landCarCount).toBeGreaterThan(0);
    }
  });

  test("server loads distinct per-region map colliders into GameRoom", async () => {
    const filePath = join(MAPS_DIR, "rust-harbor-3.json");
    const originalRaw = readFileSync(filePath, "utf8");
    const tempMap = createDefaultIslandMap("rust-harbor-3");
    tempMap.objects = [
      {
        id: "added-test-house",
        source: "added",
        name: "Test House",
        category: "building",
        assetType: "house:ref1",
        seed: 1,
        deleted: false,
        pos: [12, 0, -35],
        rotY: 0,
        scale: 1,
      },
    ];

    try {
      writeFileSync(filePath, JSON.stringify(tempMap, null, 2) + "\n", "utf8");
      clearMapCache("rust-harbor-3");
      const loaded = loadRegionMap("rust-harbor-3", { reload: true });
      expect(loaded.objects.length).toBe(1);

      const srv = await createGameServer({
        port: 0,
        databaseUrl: "",
        trafficCount: 0,
        enabledRegions: { "vice-key-1": true, "rust-harbor-3": true },
      });

      try {
        const viceEntry = srv.roomRegistry.getRoomEntry("vice-key-1");
        const rustEntry = srv.roomRegistry.createRoom("rust-harbor-3");
        // Rust Harbor is authored from scratch: it does not inherit Vice Key lots.
        expect(viceEntry.room.colliders.length).toBeGreaterThan(0);
        expect(rustEntry.room.colliders.length).toBe(1);
        expect(rustEntry.room.colliders.some((c) => Math.abs(c.x - 12) < 0.1 && Math.abs(c.z - -35) < 0.1)).toBe(true);
      } finally {
        await srv.stop();
      }
    } finally {
      writeFileSync(filePath, originalRaw, "utf8");
      clearMapCache("rust-harbor-3");
    }
  });

  test("admin can enable/disable islands independently of level, hiding them from lobby and blocking joins", async () => {
    const tmpDir = mkdtempSync(join(tmpdir(), "vk-regions-"));
    const statusPath = join(tmpDir, "regions-status.json");

    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      trafficCount: 0,
      colliders: [],
      parkedVehicles: [],
      regionStatusPath: statusPath,
      enabledRegions: {
        "vice-key-1": true,
        "mangrove-bay-2": true,
        "rust-harbor-3": false,
        "pelican-strip-4": true,
        "coral-heights-5": true,
        "neon-marina-6": true,
        "sunset-blvd-7": true,
        "starlight-isle-8": true,
        "emerald-keys-9": true,
        "miami-core-10": true,
      },
    });

    try {
      const admin = await signupPlayer(srv.url, "admin@test.dev");
      srv.store.players.get(admin.user.id).role = "admin";
      srv.store.players.get(admin.user.id).level = 99;

      const player = await signupPlayer(srv.url, "highlvl@test.dev");
      srv.store.players.get(player.user.id).level = 50;

      // 1. Disabled island is omitted from lobby status
      const lobbyRes1 = await fetch(`${srv.url}/lobby/status`, {
        headers: { Authorization: `Bearer ${player.token}` },
      });
      const lobbyData1 = await lobbyRes1.json();
      expect(lobbyData1.regions.length).toBe(9);
      expect(lobbyData1.regions.some((r) => r.id === "rust-harbor-3")).toBe(false);

      // 2. High-level player cannot join disabled island via HTTP or direct WS
      const joinDisabledHttp = await fetch(`${srv.url}/lobby/join`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${player.token}`,
        },
        body: JSON.stringify({ regionId: "rust-harbor-3" }),
      });
      expect(joinDisabledHttp.status).toBe(403);
      const joinDisabledBody = await joinDisabledHttp.json();
      expect(joinDisabledBody.error).toBe("REGION_DISABLED");

      const ws = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(player.token)}&regionId=rust-harbor-3`);
      await new Promise((resolvePromise) => ws.addEventListener("open", resolvePromise, { once: true }));
      const errP = waitForMessage(ws, (m) => m.type === S2C.ERROR);
      ws.send(encodeMessage({ type: C2S.JOIN, protocol: PROTOCOL_VERSION, regionId: "rust-harbor-3" }));
      const errMsg = await errP;
      expect(errMsg.code).toBe("REGION_DISABLED");
      ws.close();

      // 3. Forwarded remote clients cannot toggle islands
      const nonAdminRes = await fetch(`${srv.url}/admin/regions/rust-harbor-3`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${player.token}`,
          "X-Forwarded-For": "203.0.113.5",
        },
        body: JSON.stringify({ enabled: true }),
      });
      expect(nonAdminRes.status).toBe(403);

      // 4. Admin lists and re-enables rust-harbor-3
      const listRes = await fetch(`${srv.url}/admin/regions`, {
        headers: { Authorization: `Bearer ${admin.token}` },
      });
      expect(listRes.status).toBe(200);
      const listData = await listRes.json();
      expect(listData.regions.length).toBe(10);
      expect(listData.regions.find((r) => r.id === "rust-harbor-3").enabled).toBe(false);

      const enableRes = await fetch(`${srv.url}/admin/regions/rust-harbor-3`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${admin.token}`,
        },
        body: JSON.stringify({ enabled: true }),
      });
      expect(enableRes.status).toBe(200);
      const enableData = await enableRes.json();
      expect(enableData.region.enabled).toBe(true);

      // Verify persistence file updated
      const persisted = JSON.parse(readFileSync(statusPath, "utf8"));
      expect(persisted["rust-harbor-3"]).toBe(true);

      // 5. Lobby now shows all 10 islands and player can join rust-harbor-3
      const lobbyRes2 = await fetch(`${srv.url}/lobby/status`, {
        headers: { Authorization: `Bearer ${player.token}` },
      });
      const lobbyData2 = await lobbyRes2.json();
      expect(lobbyData2.regions.length).toBe(10);
      expect(lobbyData2.regions.some((r) => r.id === "rust-harbor-3")).toBe(true);

      const joinEnabledHttp = await fetch(`${srv.url}/lobby/join`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${player.token}`,
        },
        body: JSON.stringify({ regionId: "rust-harbor-3" }),
      });
      expect(joinEnabledHttp.status).toBe(200);
      const joinEnabledBody = await joinEnabledHttp.json();
      expect(joinEnabledBody.status).toBe("admitted");
      expect(joinEnabledBody.regionId).toBe("rust-harbor-3");
    } finally {
      await srv.stop();
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("houses have ~50% chance of spawning a bmxBike, bicycle, or scooter in their backyard", () => {
    const allowedBackyardIds = new Set(["bmxBike", "bicycle", "scooter"]);
    const baseMap = createDefaultIslandMap("vice-key-1");

    // Isolate backyard spawns from driveway cars by using a single added house and a single commercial stand
    const isolatedMap = {
      ...baseMap,
      terrain:{...baseMap.terrain,authoredOnly:true},
      objects: [
        ...Array.from({ length: 34 }, (_, i) => {
          const ids = [
            "lot-01-ref6", "lot-02-cottage-3105", "lot-03-ref5", "lot-04-mobile-3202", "lot-05-ref7",
            "lot-06-bungalow-3106", "lot-07-market-6101", "lot-08-bait-3102", "lot-09-cottage-3103",
            "lot-10-bungalow-3101", "lot-11-tacos-3110", "lot-12-ref4", "lot-13-bungalow-4106",
            "lot-14-ref1", "lot-15-mobile-4202", "lot-16-diner-6102", "lot-17-surf-6103",
            "lot-18-juice-4109", "lot-19-cottage-4110", "lot-20-cottage-4101", "lot-21-marina-6201",
            "lot-22-mobile-2201", "lot-23-cottage-2104", "lot-24-ref2", "lot-25-mobile-2203",
            "lot-26-ref3", "lot-27-stilt-2106", "lot-28-boats-6202", "lot-29-stilt-2109",
            "lot-30-stilt-5101", "lot-31-stilt-5102", "lot-32-cottage-5103", "lot-33-stilt-5104",
            "lot-34-fish-5202",
          ];
          return { id: ids[i], source: "default", deleted: true };
        }),
        {
          id: "added-house-test",
          source: "added",
          category: "building",
          assetType: "house:ref4",
          seed: 1,
          deleted: false,
          pos: [0, 0, -34],
          rotY: 0,
          scale: 1,
        },
        {
          id: "added-stand-test",
          source: "added",
          category: "building",
          assetType: "house:ref5",
          seed: 1,
          deleted: false,
          pos: [30, 0, -34],
          rotY: 0,
          scale: 1,
        },
      ],
    };

    let houseBackyardSpawns = 0;
    let standBackyardSpawns = 0;
    const seenModels = new Set();
    const trials = 120;

    for (let s = 1; s <= trials; s++) {
      const { initialParkedVehicles } = buildIslandStaticLayout({ seed: s * 31 + 7, map: isolatedMap });
      for (const v of initialParkedVehicles) {
        // Backyard of added-house-test (pos [0,0,-34], rotY=0, radiusZ=2.8) is at z = -34 - (2.8 + 1.35) = -38.15
        if (Math.abs(v.x) < 4 && Math.abs(v.z - (-38.15)) < 0.25) {
          houseBackyardSpawns++;
          seenModels.add(v.modelId);
          expect(allowedBackyardIds.has(v.modelId)).toBe(true);
        }
        // Backyard of added-stand-test (pos [30,0,-34], rotY=0, radiusZ=1.9) is at z = -34 - (1.9 + 1.35) = -37.25
        if (Math.abs(v.x - 30) < 4 && Math.abs(v.z - (-37.25)) < 0.25) {
          standBackyardSpawns++;
        }
      }
    }

    expect(houseBackyardSpawns).toBeGreaterThan(trials * 0.35);
    expect(houseBackyardSpawns).toBeLessThan(trials * 0.65);
    expect(standBackyardSpawns).toBe(0);
    expect(seenModels).toEqual(allowedBackyardIds);
  });
});
