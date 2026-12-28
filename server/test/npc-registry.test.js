import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import {
  NPC_CARDS, getNpc, namedNpcs, npcCardForBodyPreset, npcDialogueLine,
  npcSpawnPosition, resolveMissionNpc,
} from "../../shared/npc-registry.js";
import {
  TALK_COOLDOWN_MS, applyTalk, defaultNpcState, heartsFor, stageFor,
} from "../../shared/npc-relationship.js";
import { MISSIONS, createMissionRunner, getMissionState, startMission } from "../../shared/missions.js";
import { NpcService } from "../../shared/npc-service.js";
import { createStore } from "../db/store.js";
import { NPC_PRESETS, NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";
import {
  PLAYER_MESH_IDS, LEGACY_CAST_MESH_REMAP, isValidMesh, normalizePlayerMesh,
} from "../../data/player-meshes.js";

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

  test("all 24 storyline cast have unique portrait-tuned bodies, NPC-only", () => {
    const cast = NPC_CARDS.filter((c) => c.tier === 2);
    expect(cast).toHaveLength(24);
    const look = (p) => [p.body, p.topStyle, p.topColor, p.bottomStyle, p.bottomColor,
      p.hair, p.hairColor, p.hat, p.beard, p.glasses].join("|");
    const genericLooks = new Set(
      NPC_PRESETS.filter((p) => !p.storyline).map(look),
    );
    const castLooks = new Set();
    for (const card of cast) {
      const presetId = card.id.replaceAll("-", "_");
      expect(card.bodyPreset).toBe(presetId);
      const preset = NPC_PRESETS_BY_ID[presetId];
      expect(preset.storyline).toBe(true);
      expect(preset.name).toBe(card.name);
      // Distinct from every generic crowd body and from each other.
      expect(genericLooks.has(look(preset))).toBe(false);
      expect(castLooks.has(look(preset))).toBe(false);
      castLooks.add(look(preset));
      // Cast are NPCs, never a player look: the player is a separate
      // person in their story. Legacy saves remap to a generic look.
      expect(PLAYER_MESH_IDS).not.toContain(presetId);
      expect(isValidMesh(presetId)).toBe(false);
      expect(isValidMesh(LEGACY_CAST_MESH_REMAP[presetId])).toBe(true);
      expect(normalizePlayerMesh(presetId)).toBe(LEGACY_CAST_MESH_REMAP[presetId]);
    }
    expect(NPC_PRESETS.filter((p) => p.storyline)).toHaveLength(24);
    expect(Object.keys(LEGACY_CAST_MESH_REMAP)).toHaveLength(24);
    // Playable = every generic archetype (crowd + glam), police excluded.
    const genericIds = NPC_PRESETS
      .filter((p) => !p.storyline && !p.id.startsWith("police_"))
      .map((p) => p.id);
    expect(new Set(PLAYER_MESH_IDS)).toEqual(new Set(genericIds));
    for (const id of PLAYER_MESH_IDS) {
      expect(NPC_PRESETS_BY_ID[id].storyline).toBeFalsy();
      expect(normalizePlayerMesh(id)).toBe(id);
    }
    expect(normalizePlayerMesh("no_such_mesh")).toBeNull();
    expect(normalizePlayerMesh(null)).toBeNull();
    // pt-BR preset names cover the whole cast under real names.
    const ptBr = JSON.parse(readFileSync(
      resolve(ROOT, "npcs3d/preset-names.pt-BR.json"), "utf8")).names;
    for (const card of cast) {
      expect(ptBr[card.bodyPreset]).toContain(card.name);
    }
  });

  test("character-select avatars resolve from the registry by body preset", () => {
    // Cast presets still resolve to their tier-2 card with a portrait
    // (NPC dialogue/contacts), even though they are not playable.
    for (const presetId of Object.keys(LEGACY_CAST_MESH_REMAP)) {
      const card = npcCardForBodyPreset(presetId);
      expect(card?.tier).toBe(2);
      expect(card.bodyPreset).toBe(presetId);
      expect(existsSync(resolve(ROOT, card.portrait))).toBe(true);
    }
    // Playable generic looks resolve to a card with no portrait, so setup
    // falls back to the color/initials tile in the same slot.
    for (const presetId of PLAYER_MESH_IDS) {
      const card = npcCardForBodyPreset(presetId);
      expect(card).toBeTruthy();
      expect(card.portrait ?? null).toBeNull();
    }
    expect(npcCardForBodyPreset("no_such_preset")).toBeNull();
  });

  test("tier-1 mission locals have portraits by npcId, not by preset", () => {
    // Mission/phone/contacts resolve these by npcId and show the portrait;
    // their shared body preset is a playable generic look and must resolve
    // to the tier-0 archetype so nav/setup never borrow the local's face.
    for (const id of ["marta", "rosa-waitress", "mrs-alvarez", "kai",
      "bob-mechanic", "ray-lifeguard"]) {
      const card = getNpc(id);
      expect(card?.tier).toBe(1);
      expect(existsSync(resolve(ROOT, card.portrait))).toBe(true);
      expect(resolveMissionNpc({ npcId: id }).portrait).toBe(card.portrait);
      const byPreset = npcCardForBodyPreset(card.bodyPreset);
      expect(byPreset.tier).toBe(0);
      expect(byPreset.portrait ?? null).toBeNull();
    }
  });

  test("every registry card is complete", () => {
    expect(NPC_CARDS).toHaveLength(77);
    for (const card of NPC_CARDS) {
      for (const field of ["name", "role", "voice", "faction", "perk",
        "home", "work", "spawn"]) {
        expect(card[field], `${card.id}.${field}`).toBeTruthy();
      }
      for (const field of ["traits", "likes", "hates"]) {
        expect(card[field].length, `${card.id}.${field}`).toBeGreaterThan(0);
      }
      expect(typeof card.dating.dateable).toBe("boolean");
      for (const stage of ["stranger", "talking", "friend"]) {
        expect(card.dialogue[stage].length, `${card.id}.${stage}`).toBeGreaterThan(0);
        expect(npcDialogueLine(card, stage, 0).length).toBeGreaterThan(0);
      }
      if (card.tier === 2) {
        expect(existsSync(resolve(ROOT, card.portrait))).toBe(true);
      }
    }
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
    // Crowd archetypes have complete cards (incl. anchors) but are not
    // named NPCs: no world body, contact entry or talk.
    expect(namedNpcs().some((c) => c.tier === 0)).toBe(false);
    expect(namedNpcs()).toHaveLength(32);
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
    expect(resolveMissionNpc(MISSIONS.taxi_hotel_run.giver).name).toBe("Nico Jetlag");
    expect(MISSIONS.taxi_hotel_run.steps.find(({ role }) => role === "pickup").passenger.npcId).toBe("marta");
    expect(resolveMissionNpc(MISSIONS.dockside_drop.giver).name).toBe("Redban Sunburn");
    const runner = createMissionRunner("vice-key-1");
    expect(startMission(runner, "taxi_hotel_run", { vehicleModel: "yellowTaxiCab" })).toBe(true);
    runner.run.stepIndex = 1; // The passenger objective follows the depot cab theft.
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

  test("mission-placed positions are the only contacts and talk targets", async () => {
    // Regression: live story fell back to registry spawn anchors for every
    // named NPC not placed by a mission, piling all 32 onto shared street
    // anchors. Placed positions must be the whole cast, no fallback.
    const placed = { "luana-caminos": { x: 10, z: 20 } };
    const svc = new NpcService(createStore({ databaseUrl: "" }), "vice-key-1", null, placed);
    const sent = [];
    const player = { id: "p-placed", x: 10, z: 20, sendFn: (raw) => sent.push(JSON.parse(raw)) };
    await svc.attach(player);
    expect(svc.view(player).contacts.map((c) => c.id)).toEqual(["luana-caminos"]);
    svc.action(player, { action: "talk", npcId: "dj-groove" });
    expect(sent).toHaveLength(0);
    svc.action(player, { action: "talk", npcId: "luana-caminos" });
    expect(sent.at(-1).talk.ok).toBe(true);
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
        body: JSON.stringify({
          email: `npcws-${crypto.randomUUID()}@test.dev`,
          password: crypto.randomUUID(),
        }),
      });
      const { token } = await res.json();
      const socket = new WebSocket(`${server.wsUrl}?token=${token}`);
      await new Promise((resolve) => socket.addEventListener("open", resolve, { once: true }));
      const welcomeP = waitFor(socket, (p) => p.type === S2C.WELCOME);
      socket.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION }));
      const welcome = await welcomeP;
      // Live story: only the mission-placed Wake Up Broke cast is present,
      // not all 32 named NPCs at their registry street anchors.
      expect(welcome.npcs.contacts.map((c) => c.id).sort()).toEqual(
        ["bob-mechanic", "jake-duval", "luana-caminos", "redban", "travis-philips"]);

      const pos = welcome.npcs.contacts.find((c) => c.id === "luana-caminos");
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

test("named NPC anchor in water relocates to a street, same spot every call", async () => {
  const { isOnLandOrBridge } = await import("../../shared/island-math.js");
  // Tiny offset island: every authored anchor is open water on this map.
  const map = { terrain: { polygon: [[800, 800], [860, 800], [860, 860], [800, 860]] }, roads: { paths: [] } };
  const card = getNpc("luana-caminos");
  const a = npcSpawnPosition(card, "vice-key-1", map);
  const b = npcSpawnPosition(card, "vice-key-1", map);
  expect(a.relocated).toBe(true);
  expect(a).toEqual(b);
  expect(isOnLandOrBridge(a.x, a.z, 0.4, map)).toBe(true);
});
