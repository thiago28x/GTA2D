import { describe, expect, test } from "bun:test";
import {
  CHARISMA_NPC_DAILY_CAP,
  CHARISMA_XP_PER_ACTION,
  collectionProgressState,
  collectionSnapshot,
  planCharismaXpAward,
} from "../../shared/collection-delivery.js";
import { companionForWorldNpc } from "../../shared/companions.js";
import { companionRelationshipStatus } from "../../shared/npc-relationship.js";
import { NpcService } from "../../shared/npc-service.js";
import { GameRoom } from "../../shared/room.js";
import {
  WORLD_SOCIAL_UI_COPY,
  classifyWorldNpcInteraction,
  createWeaponReactionThrottle,
  createWorldSocialMemory,
  npcSocialVibe,
  resolveWorldSocialAction,
  romanceStageFor,
  weaponReactionLine,
  worldSocialContext,
  worldSocialInteractionTree,
} from "../../shared/world-social.js";

describe("world NPC social scoring, Phone > Waifus unlock, and Charisma XP", () => {
  test("personality likes/dislikes drive ++/-- reactions, escalation unlocks Get her number, and status ladder progresses", () => {
    const label = (key) => WORLD_SOCIAL_UI_COPY[key]?.[0] ?? key;
    const clubCtx = { mood: "receptive", venue: "club" };

    // Find a guarded NPC deterministically and verify dark joke triggers negative (--) reputation drop.
    let guardedNpc = null;
    for (let i = 0; i < 40; i++) {
      const candidate = { id: `npc_${i}`, presetId: "musa_dia", jobId: "nurse" };
      if (npcSocialVibe(candidate) === "guarded") { guardedNpc = candidate; break; }
    }
    expect(guardedNpc).toBeTruthy();
    const badDark = resolveWorldSocialAction({ npc: guardedNpc, value: "joke_dark", context: clubCtx, rng: () => 0.1 });
    expect(badDark.sentiment).toBe("negative");
    expect(badDark.badge).toBe("--");
    expect(badDark.affectionDelta).toBeLessThan(0);

    // Cold Stage 0 never offers Blow a kiss / Kiss / Ask for her number.
    const mem = createWorldSocialMemory();
    const coldTree = worldSocialInteractionTree(clubCtx, label, { npc: guardedNpc, state: mem.get(guardedNpc) });
    const coldValues = coldTree.flatMap((b) => b.children.map((c) => c.value));
    expect(coldValues).not.toContain("flirt_blow_kiss");
    expect(coldValues).not.toContain("flirt_number");

    // 4 positive interactions warm her up to Stage 2 -> Ask for her number is guaranteed and succeeds!
    for (const v of ["chat_job", "chat_venue", "chat_music", "flirt_compliment"]) {
      const out = resolveWorldSocialAction({ npc: guardedNpc, value: v, context: clubCtx, state: mem.get(guardedNpc), rng: () => 0.1 });
      expect(out.sentiment).toBe("positive");
      expect(out.badge).toContain("++");
      expect(out.playerEmote).toBeTruthy();
      expect(out.reactionDelayMs).toBeGreaterThan(0);
      mem.record(guardedNpc, { delta: out.warmthDelta, positive: true, line: out.line });
    }
    expect(romanceStageFor(guardedNpc, clubCtx, mem.get(guardedNpc))).toBe(2);
    const warmTree = worldSocialInteractionTree(clubCtx, label, { npc: guardedNpc, state: mem.get(guardedNpc) });
    const romanceValues = warmTree.find((b) => b.id === "ws_flirt")?.children.map((c) => c.value) ?? [];
    expect(romanceValues).toContain("flirt_number");

    const numOut = resolveWorldSocialAction({ npc: guardedNpc, value: "flirt_number", context: clubCtx, state: mem.get(guardedNpc), rng: () => 0.1 });
    expect(numOut.gotNumber).toBe(true);
    expect(numOut.hearts).toBe(true);

    // Full relationship status ladder: stranger -> acquaintance -> fling -> dating -> exclusive.
    expect(companionRelationshipStatus({ talkCount: 0, affection: 0, flags: {} })).toBe("stranger");
    expect(companionRelationshipStatus({ talkCount: 1, affection: 4, flags: {} })).toBe("acquaintance");
    expect(companionRelationshipStatus({ talkCount: 4, affection: 20, flags: { gotNumber: true } })).toBe("fling");
    expect(companionRelationshipStatus({ talkCount: 5, affection: 35, flags: { gotNumber: true, datesCompleted: 1 } })).toBe("dating");
    expect(companionRelationshipStatus({ talkCount: 6, affection: 50, flags: { gotNumber: true, datesCompleted: 2 } })).toBe("exclusive");
    expect(companionRelationshipStatus({ talkCount: 5, affection: 40, flags: { gotNumber: true, homeVisit: true } })).toBe("exclusive");
  });

  test("Charisma XP awards +10 per unique positive action per NPC and caps at 50/NPC/day", () => {
    const fixed = Date.parse("2026-12-31T18:00:00Z");
    let state = collectionProgressState({}, fixed);

    // First positive action awards +10.
    const a1 = planCharismaXpAward(state, { npcId: "girl_1", actionValue: "chat_job" });
    expect(a1.awarded).toBe(CHARISMA_XP_PER_ACTION);
    state = a1.state;

    // Repeating the same action on the same NPC awards 0 (no spam farming).
    const dup = planCharismaXpAward(state, { npcId: "girl_1", actionValue: "chat_job" });
    expect(dup.awarded).toBe(0);

    // 4 more unique actions reach the 50 XP/NPC daily cap; 6th awards 0.
    for (const actionValue of ["chat_venue", "joke_smart", "silly_robot", "flirt_compliment"]) {
      const res = planCharismaXpAward(state, { npcId: "girl_1", actionValue });
      expect(res.awarded).toBe(10);
      state = res.state;
    }
    expect(state.charismaXP).toBe(CHARISMA_NPC_DAILY_CAP);
    expect(planCharismaXpAward(state, { npcId: "girl_1", actionValue: "flirt_number" }).awarded).toBe(0);

    // A different NPC can still award Charisma XP, and snapshot exposes charismaRank/charismaXP.
    const other = planCharismaXpAward(state, { npcId: "girl_2", actionValue: "chat_job" });
    expect(other.awarded).toBe(10);
    const snap = collectionSnapshot(other.state);
    expect(snap.charismaXP).toBe(60);
    expect(snap.charismaRank).toBe(1);
    expect(snap.charismaNextXP).toBe(80);
  });

  test("server handleWorldSocial persists Fling contact to Phone > Waifus and awards Charisma XP", async () => {
    const messages = [];
    const npcs = new NpcService(null, "vice-key-1", null, null);
    const room = new GameRoom({ id: "test-room", regionId: "vice-key-1", store: null, npcs });
    const girl = room.police.people.npcs.find((n) => classifyWorldNpcInteraction(n) === "menu_tree" && companionForWorldNpc(room.map, n));
    expect(girl).toBeTruthy();

    const player = {
      id: "p1", netId: 1, name: "Tester", x: girl.x + 1, z: girl.z, mode: "foot",
      interior: null, pendingRespawn: false, departing: false,
      sendFn: (raw) => messages.push(JSON.parse(raw)),
    };
    await npcs.attach(player);
    room.players.set(player.id, player);

    // Warm her up and ask for her number near a bar.
    await room.handleNpcAction(player.id, { action: "world_social", npcId: "town_" + girl.id, value: "chat_job", nearbyVenueType: "house:midnightBar" });
    const firstMsg = messages.at(-1);
    expect(firstMsg?.worldSocial?.charismaXpAwarded).toBe(10);
    expect(firstMsg?.worldSocial?.collection?.charismaXP).toBe(10);

    await room.handleNpcAction(player.id, { action: "world_social", npcId: "town_" + girl.id, value: "flirt_number", nearbyVenueType: "house:midnightBar", warmth: 3 });
    const numberMsg = messages.at(-1);
    expect(numberMsg?.worldSocial?.gotNumber).toBe(true);
    expect(numberMsg?.worldSocial?.newContact).toBe(true);
    expect(numberMsg?.worldSocial?.relationshipStatus).toBe("fling");
    expect(numberMsg?.contacts?.some((c) => c.id === numberMsg.worldSocial.companionId && c.relationshipStatus === "fling")).toBe(true);

    // Weapon throttle sanity check.
    expect(weaponReactionLine("bat")).toBe("Where you going with that bat?");
    const throttle = createWeaponReactionThrottle({ globalCooldownMs: 16000, npcCooldownMs: 45000, chance: 1, rng: () => 0 });
    expect(throttle.tryTrigger("npc_1", "knife", 1000)?.line).toBe("Woah, don't stab me!");
    expect(throttle.tryTrigger("npc_2", "knife", 2000)).toBeNull();
    room.stop();
  });
});
