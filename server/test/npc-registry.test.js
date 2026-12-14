import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import {
  NPC_CARDS, getNpc, namedNpcs, npcDialogueLine, npcSpawnPosition, resolveMissionNpc,
} from "../../shared/npc-registry.js";
import {
  TALK_COOLDOWN_MS, applyTalk, defaultNpcState, heartsFor, stageFor,
} from "../../shared/npc-relationship.js";
import { MISSIONS, createMissionRunner, getMissionState, startMission } from "../../shared/missions.js";
import { NpcService } from "../../shared/npc-service.js";
import { createStore } from "../db/store.js";
import { NPC_PRESETS, NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";
import { PLAYER_MESH_IDS } from "../../data/player-meshes.js";

const ROOT = resolve(import.meta.dir, "../..");

describe("npc registry", () => {
  test("merges storyline cast, named locals and crowd archetypes", () => {
    expect(NPC_CARDS.filter((c) => c.tier === 2)).toHaveLength(24);
    expect(NPC_CARDS.filter((c) => c.tier === 1).length).toBeGreaterThanOrEqual(8);
    expect(NPC_CARDS.filter((c) => c.tier === 0).length)
      .toBe(NPC_PRESETS.filter((p) => !p.storyline).length);
    expect(new Set(NPC_CARDS.map((c) => c.id)).size).toBe(NPC_CARDS.length);
  });

  test("every card has a real body preset and existing portrait file", () => {
    for (const card of NPC_CARDS) {
      expect(NPC_PRESETS_BY_ID[card.bodyPreset]).toBeTruthy();
      if (card.portrait) expect(existsSync(resolve(ROOT, card.portrait))).toBe(true);
    }
  });

  test("tier-2 cards match the landing cast list ids and portraits", () => {
    const cast = JSON.parse(readFileSync(resolve(ROOT, "data/storyline-npcs.json"), "utf8")).npcs;
    for (const entry of cast) {
      const card = getNpc(entry.id);
      expect(card?.tier).toBe(2);
      expect(card.portrait).toBe(entry.avatar);
      expect(card.name).toBe(entry.name);
    }
  });

  test("storyline leads have unique portrait-tuned bodies, also playable", () => {
    const trio = [
      ["luana-caminos", "luana_caminos", "lucia_casual"],
      ["jake-duval", "jake_duval", "jason_coastal"],
      ["redban", "redban", "marina_fisher"],
    ];
    for (const [cardId, presetId, genericId] of trio) {
      expect(getNpc(cardId).bodyPreset).toBe(presetId);
      const preset = NPC_PRESETS_BY_ID[presetId];
      expect(preset.storyline).toBe(true);
      expect(preset.name).toBe(getNpc(cardId).name);
      // Visually distinct from the generic body they used to clone.
      const generic = NPC_PRESETS_BY_ID[genericId];
      const look = (p) => [p.body, p.topStyle, p.topColor, p.hair, p.hairColor, p.hat].join("|");
      expect(look(preset)).not.toBe(look(generic));
      expect(PLAYER_MESH_IDS).toContain(presetId);
    }
    // No two storyline presets share a look.
    const looks = NPC_PRESETS.filter((p) => p.storyline)
      .map((p) => [p.body, p.topColor, p.hair, p.hat].join("|"));
    expect(new Set(looks).size).toBe(looks.length);
  });

  test("named NPCs spawn at anchors and have stage dialogue", () => {
    for (const card of namedNpcs()) {
      const pos = npcSpawnPosition(card, "vice-key-1");
      expect(Number.isFinite(pos.x)).toBe(true);
      expect(Number.isFinite(pos.z)).toBe(true);
      for (const stage of ["stranger", "talking", "friend"]) {
        expect(npcDialogueLine(card, stage, 0).length).toBeGreaterThan(0);
      }
    }
    expect(npcSpawnPosition(getNpc("archetype-diner_waitress"))).toBeNull();
  });
});

describe("relationship stages", () => {
  test("first talk moves stranger to talking, cooldown blocks farming", () => {
    const t0 = 1_000_000;
    const first = applyTalk(defaultNpcState("marta"), t0);
    expect(first.counted).toBe(true);
    expect(first.stageBefore).toBe("stranger");
    expect(first.stageAfter).toBe("talking");
    expect(first.state.talkCount).toBe(1);
    expect(first.state.memories.length).toBe(1);

    const spam = applyTalk(first.state, t0 + 5_000);
    expect(spam.counted).toBe(false);
    expect(spam.state.affection).toBe(first.state.affection);
    expect(spam.state.talkCount).toBe(1);
  });

  test("repeated real conversations reach friend", () => {
    let state = defaultNpcState("luana-caminos");
    let now = 0;
    for (let i = 0; i < 20 && stageFor(state) !== "friend"; i++) {
      now += TALK_COOLDOWN_MS + 1;
      state = applyTalk(state, now).state;
    }
    expect(stageFor(state)).toBe("friend");
    expect(state.memories.at(-1)).toContain("friends");
    expect(heartsFor(state)).toBeGreaterThanOrEqual(2);
    expect(heartsFor({ affection: 100 })).toBe(5);
    expect(heartsFor({ affection: 0 })).toBe(0);
  });
});

describe("mission npcId resolution", () => {
  test("contracts reference registry NPCs for giver and passenger", () => {
    expect(resolveMissionNpc(MISSIONS.taxi_hotel_run.giver).name).toBe("Marta");
    expect(resolveMissionNpc(MISSIONS.dockside_drop.giver).name).toBe("Redban");
    const runner = createMissionRunner("vice-key-1");
    expect(startMission(runner, "taxi_hotel_run", { vehicleModel: "yellowTaxiCab" })).toBe(true);
    const passenger = getMissionState(runner).objective.passenger;
    expect(passenger).toMatchObject({ npcId: "marta", name: "Marta", presetId: "resort_sunhat" });
  });

  test("legacy {name, presetId} passengers still resolve", () => {
    expect(resolveMissionNpc({ name: "Old Timer", presetId: "grandma_hat" }))
      .toMatchObject({ npcId: null, name: "Old Timer", presetId: "grandma_hat" });
    expect(resolveMissionNpc({ npcId: "no-such-npc" })).toBeNull();
    expect(resolveMissionNpc(null)).toBeNull();
  });
});

describe("npc service", () => {
  test("talk is proximity-validated and persists per player", async () => {
    const store = createStore({ databaseUrl: "" });
    const svc = new NpcService(store, "vice-key-1");
    const sent = [];
    const pos = npcSpawnPosition(getNpc("luana-caminos"));
    const player = { id: "p-test", x: pos.x + 50, z: pos.z, sendFn: (raw) => sent.push(JSON.parse(raw)) };
    await svc.attach(player);

    svc.action(player, { action: "talk", npcId: "luana-caminos" });
    expect(sent.at(-1).talk).toMatchObject({ ok: false, reason: "too_far" });

    player.x = pos.x;
    svc.action(player, { action: "talk", npcId: "luana-caminos" });
    const talk = sent.at(-1).talk;
    expect(talk.ok).toBe(true);
    expect(talk.stage).toBe("talking");
    expect(talk.card.portrait).toContain("luana-caminos.webp");
    expect(talk.line.length).toBeGreaterThan(0);

    // Persisted: a fresh attach for the same account sees the relationship.
    const player2 = { id: "p-test", x: pos.x, z: pos.z, sendFn: () => {} };
    await svc.attach(player2);
    const contact = svc.view(player2).contacts.find((c) => c.id === "luana-caminos");
    expect(contact).toMatchObject({ met: true, stage: "talking", talkCount: 1 });
    expect(svc.view(player2).contacts[0].id).toBe("luana-caminos");
  });
});

describe("npc websocket flow", () => {
  test("welcome carries contacts and talk works over the socket", async () => {
    const { createGameServer } = await import("../index.js");
    const { C2S, S2C, PROTOCOL_VERSION } = await import("../../shared/protocol.js");
    const server = await createGameServer({
      port: 0, store: createStore(), colliders: [], trafficCount: 0, parkedVehicles: [],
    });
    const waitFor = (socket, predicate) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("packet not received")), 3000);
      const onMessage = (event) => {
        const packet = JSON.parse(event.data);
        if (!predicate(packet)) return;
        clearTimeout(timer);
        socket.removeEventListener("message", onMessage);
        resolve(packet);
      };
      socket.addEventListener("message", onMessage);
    });
    try {
      const res = await fetch(`${server.url}/auth/signup`, {
        method: "POST",
        body: JSON.stringify({ email: "npcws@test.dev", password: "npc-pass-123" }),
      });
      const { token } = await res.json();
      const socket = new WebSocket(`${server.wsUrl}?token=${token}`);
      await new Promise((resolve) => socket.addEventListener("open", resolve, { once: true }));
      const welcomeP = waitFor(socket, (p) => p.type === S2C.WELCOME);
      socket.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION }));
      const welcome = await welcomeP;
      expect(welcome.npcs.contacts).toHaveLength(namedNpcs().length);
      expect(welcome.missions.catalog.find((m) => m.id === "dockside_drop").giver.name).toBe("Redban");

      const pos = npcSpawnPosition(getNpc("luana-caminos"));
      Object.assign(server.room.players.get(welcome.playerId), { x: pos.x, z: pos.z });
      const stateP = waitFor(socket, (p) => p.type === S2C.NPC_STATE && p.talk);
      socket.send(JSON.stringify({ type: C2S.NPC_ACTION, action: "talk", npcId: "luana-caminos" }));
      const state = await stateP;
      expect(state.talk).toMatchObject({ ok: true, stage: "talking" });
      expect(state.contacts[0]).toMatchObject({ id: "luana-caminos", met: true });
      socket.close();
    } finally {
      await server.stop();
    }
  });
});
