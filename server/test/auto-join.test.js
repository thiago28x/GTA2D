import { describe, expect, test } from "bun:test";
import { REGIONS } from "../../shared/regions.js";
import { getAutoJoinRegion } from "../../shared/auto-join.js";
import { tryAutoJoinIsland1 } from "../../game3d/auto-join.js";
import { createGameServer } from "../index.js";

function lobbyRegions({
  level = 1,
  activeRooms = 0,
  occupiedCount = 0,
  capacity = 0,
  playerCount = 0,
} = {}) {
  return REGIONS.map((reg) => ({
    ...reg,
    enabled: true,
    unlocked: level >= reg.minLevel,
    activeRooms: reg.index === 1 ? activeRooms : 0,
    occupiedCount: reg.index === 1 ? occupiedCount : 0,
    capacity: reg.index === 1 ? capacity : 0,
    playerCount: reg.index === 1 ? playerCount : 0,
  }));
}

const readyServer = { queueLength: 0, canAdmitPlayer: true, canSpinRoom: true };

describe("getAutoJoinRegion (skip-lobby predicate)", () => {
  test("requires the 3D character to be set up (onboarded)", () => {
    expect(
      getAutoJoinRegion({
        user: { level: 1, onboarded: false },
        regions: lobbyRegions(),
        server: readyServer,
      })
    ).toBeNull();
  });

  test("onboarded low-level user with an empty island #1 lobby auto-joins", () => {
    const region = getAutoJoinRegion({
      user: { level: 1, onboarded: true },
      regions: lobbyRegions({ activeRooms: 0 }),
      server: readyServer,
    });
    expect(region?.id).toBe("vice-key-1");
    expect(region?.index).toBe(1);
  });

  test("auto-join stops at the current unlock level for Island 2", () => {
    const firstUnlock = REGIONS.find(({ index }) => index === 2).minLevel;
    expect(
      getAutoJoinRegion({
        user: { level: firstUnlock - 1, onboarded: true },
        regions: lobbyRegions({ level: firstUnlock - 1 }),
        server: readyServer,
      })?.id
    ).toBe("vice-key-1");
    expect(
      getAutoJoinRegion({
        user: { level: firstUnlock, onboarded: true },
        regions: lobbyRegions({ level: firstUnlock }),
        server: readyServer,
      })
    ).toBeNull();
  });

  test("does not skip while anyone is queued or the server cannot admit", () => {
    const user = { level: 1, onboarded: true };
    const regions = lobbyRegions();
    expect(getAutoJoinRegion({ user, regions, server: { ...readyServer, queueLength: 1 } })).toBeNull();
    expect(
      getAutoJoinRegion({ user, regions, server: { ...readyServer, canAdmitPlayer: false } })
    ).toBeNull();
  });

  test("existing room with a free slot is ready; a full room that cannot spin a new one is not", () => {
    const user = { level: 1, onboarded: true };
    expect(
      getAutoJoinRegion({
        user,
        regions: lobbyRegions({ activeRooms: 1, capacity: 30, occupiedCount: 29, playerCount: 29 }),
        server: readyServer,
      })?.id
    ).toBe("vice-key-1");
    expect(
      getAutoJoinRegion({
        user,
        regions: lobbyRegions({ activeRooms: 1, capacity: 30, occupiedCount: 30, playerCount: 30 }),
        server: { ...readyServer, canSpinRoom: false },
      })
    ).toBeNull();
    // Full existing room, but the server can spin a fresh one.
    expect(
      getAutoJoinRegion({
        user,
        regions: lobbyRegions({ activeRooms: 1, capacity: 30, occupiedCount: 30, playerCount: 30 }),
        server: readyServer,
      })?.id
    ).toBe("vice-key-1");
  });

  test("empty lobby that cannot spin a room is not ready", () => {
    expect(
      getAutoJoinRegion({
        user: { level: 1, onboarded: true },
        regions: lobbyRegions({ activeRooms: 0 }),
        server: { ...readyServer, canSpinRoom: false },
      })
    ).toBeNull();
  });
});

describe("tryAutoJoinIsland1 (landing -> game.html shortcut)", () => {
  test("not onboarded: null; after character setup: admitted ticket for island #1", async () => {
    const srv = await createGameServer({
      port: 0,
      databaseUrl: "",
      trafficCount: 0,
      colliders: [],
      parkedVehicles: [],
    });
    try {
      const signupRes = await fetch(`${srv.url}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "autojoin@test.dev", password: "password123" }),
      });
      const { token, user } = await signupRes.json();
      expect(user.onboarded).toBe(false);

      expect(await tryAutoJoinIsland1({ token, apiUrl: srv.url })).toBeNull();

      const setupRes = await fetch(`${srv.url}/me/setup`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ playerMesh: "beach_surfer", username: "Auto_Join" }),
      });
      expect(setupRes.status).toBe(200);
      expect((await setupRes.json()).user.onboarded).toBe(true);

      const joined = await tryAutoJoinIsland1({ token, apiUrl: srv.url });
      expect(joined?.regionId).toBe("vice-key-1");
      expect(typeof joined?.ticket).toBe("string");
      expect(joined?.ticket.length).toBeGreaterThan(0);
      expect(typeof joined?.roomId).toBe("string");
      expect(joined?.roomId.length).toBeGreaterThan(0);

      // A repeat attempt reuses the still-valid ticket instead of queueing.
      const again = await tryAutoJoinIsland1({ token, apiUrl: srv.url });
      expect(again?.ticket).toBe(joined.ticket);
    } finally {
      await srv.stop();
    }
  });
});
