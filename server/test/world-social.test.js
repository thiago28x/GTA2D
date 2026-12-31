import { describe, expect, test } from "bun:test";
import {
  WORLD_SOCIAL_UI_COPY,
  classifyWorldNpcInteraction,
  createWeaponReactionThrottle,
  createWorldSocialMemory,
  isFistsWeapon,
  isGunWeapon,
  pickShortTextLine,
  resolveWorldSocialAction,
  romanceStageFor,
  weaponReactionLine,
  worldSocialContext,
  worldSocialInteractionTree,
} from "../../shared/world-social.js";

describe("world NPC social menus, venue short text, and weapon reactions", () => {
  test("differentiates menu_tree girls, short_text staff/men, mission NPCs, and venue vs street mood", () => {
    expect(classifyWorldNpcInteraction({ id: "npc_1", presetId: "musa_dia" })).toBe("menu_tree");
    expect(classifyWorldNpcInteraction({ id: "npc_2", presetId: "bikini_coral" })).toBe("menu_tree");
    expect(classifyWorldNpcInteraction({ id: "npc_3", presetId: "jason_coastal" })).toBe("short_text");
    expect(classifyWorldNpcInteraction({ id: "npc_4", presetId: "dock_worker" })).toBe("short_text");
    expect(classifyWorldNpcInteraction({ id: "s1", presetId: "landmark_marea_sax", role: "Saxophonist" })).toBe("short_text");
    expect(classifyWorldNpcInteraction({ id: "s2", presetId: "landmark_aquarist", role: "Aquarist" })).toBe("short_text");
    expect(classifyWorldNpcInteraction({ id: "m1", presetId: "luana_caminos" })).toBe("mission");
    expect(classifyWorldNpcInteraction({ id: "c1", presetId: "diva_noite", companion: true })).toBe("companion");

    const streetGirl = { id: "npc_5", presetId: "garota_cidade", routineId: "stroll" };
    expect(worldSocialContext(streetGirl)).toEqual({ mood: "busy", venue: "street", indoors: false });
    expect(worldSocialContext(streetGirl, { nearbyVenueType: "house:midnightBar" }).mood).toBe("receptive");
    expect(worldSocialContext(streetGirl, { interiorType: "clubMarea" })).toEqual({ mood: "receptive", venue: "club", indoors: true });
    expect(worldSocialContext(streetGirl, { interiorType: "deepEndAquarium" })).toEqual({ mood: "receptive", venue: "aquarium", indoors: true });
    expect(worldSocialContext({ id: "npc_6", presetId: "bikini_coral", routineId: "beach" }).venue).toBe("beach");
  });

  test("scales romance across chat/jokes/flirt with per-NPC variety, categories, and player emotes", () => {
    const label = (key) => WORLD_SOCIAL_UI_COPY[key]?.[0] ?? key;
    const nurse = { id: "npc_9", presetId: "musa_dia", jobId: "nurse" };
    const clubCtx = { mood: "receptive", venue: "club" };
    const mem = createWorldSocialMemory();

    // First interaction (cold): no bold kiss/blow-a-kiss yet!
    const coldTree = worldSocialInteractionTree(clubCtx, label, { npc: nurse, state: mem.get(nurse) });
    const coldValues = coldTree.flatMap((b) => b.children.map((c) => c.value));
    expect(coldValues).not.toContain("flirt_blow_kiss");
    expect(coldValues).not.toContain("flirt_kiss");
    expect(coldTree.every((b) => Boolean(b.category))).toBe(true);

    // Chat + joke warm her up until Stage 2 bold romance unlocks.
    const chatOut = resolveWorldSocialAction({ npc: nurse, value: "chat_venue", context: clubCtx, rng: () => 0.1 });
    expect(chatOut.playerEmote).toBeTruthy();
    expect(chatOut.playerVoiceCue).toBeTruthy();
    expect(chatOut.reactionDelayMs).toBeGreaterThan(0);
    mem.record(nurse, { delta: chatOut.warmthDelta, line: chatOut.line });

    const jokeOut = resolveWorldSocialAction({ npc: nurse, value: "joke_smart", context: clubCtx, rng: () => 0.1 });
    expect(jokeOut.playerEmote).toBe("chuckle");
    mem.record(nurse, { delta: jokeOut.warmthDelta, line: jokeOut.line });
    mem.record(nurse, { delta: 2 });

    expect(romanceStageFor(nurse, clubCtx, mem.get(nurse))).toBe(2);
    const warmTree = worldSocialInteractionTree(clubCtx, label, { npc: nurse, state: mem.get(nurse) });
    const romanceBranch = warmTree.find((b) => b.id === "ws_flirt");
    expect(romanceBranch?.category).toBe("romance");
    expect(romanceBranch.children.some((c) => ["flirt_blow_kiss", "flirt_kiss", "flirt_whisper", "flirt_number"].includes(c.value))).toBe(true);

    const clubKiss = resolveWorldSocialAction({ npc: nurse, value: "flirt_blow_kiss", context: clubCtx, rng: () => 0.1 });
    expect(clubKiss.hearts).toBe(true);
    expect(clubKiss.playerEmote).toBe("kiss");
    expect(clubKiss.npcEmote).toBe("kiss");

    const nurseFlex = resolveWorldSocialAction({ npc: nurse, value: "silly_flex", context: clubCtx, rng: () => 0.1 });
    expect(nurseFlex.playerEmote).toBe("flex");
    expect(nurseFlex.line).toContain("patients");

    // Different NPCs produce varied option subsets.
    const sets = new Set();
    for (let i = 0; i < 12; i++) {
      const t = worldSocialInteractionTree(clubCtx, label, { npc: { id: `npc_${i}`, presetId: "musa_dia" } });
      sets.add(t.map((b) => b.id + ":" + b.children.map((c) => c.value).join(",")).join("|"));
    }
    expect(sets.size).toBeGreaterThan(3);

    // Interior staff & street men keep short-text lines.
    expect(pickShortTextLine({ npc: { id: "rafa", presetId: "landmark_marea_sax", role: "Saxophonist" }, interiorType: "clubMarea", rng: () => 0 })).toContain("sax");
    expect(pickShortTextLine({ npc: { id: "mack", presetId: "landmark_lane_host", role: "Attendant" }, interiorType: "splitDecisionLanes", rng: () => 0 })).toContain("Lanes");
    expect(pickShortTextLine({ npc: { id: "d1", presetId: "dock_worker", jobId: "dock_worker" }, rng: () => 0 })).toContain("Crates");
  });

  test("weapon gating skips menus for guns and throttles minor weapon reactions without flooding", () => {
    expect(isFistsWeapon("fists")).toBe(true);
    expect(isFistsWeapon("pistol")).toBe(false);
    expect(isGunWeapon("pistol")).toBe(true);
    expect(isGunWeapon("bat")).toBe(false);

    expect(weaponReactionLine("bat")).toBe("Where you going with that bat?");
    expect(weaponReactionLine("knife")).toBe("Woah, don't stab me!");
    expect(weaponReactionLine("pistol")).toBe("Hey, don't shoot me!");
    expect(weaponReactionLine("fists")).toBeNull();

    const throttle = createWeaponReactionThrottle({ globalCooldownMs: 16000, npcCooldownMs: 45000, chance: 1, rng: () => 0 });
    const first = throttle.tryTrigger("npc_1", "bat", 1000);
    expect(first?.line).toBe("Where you going with that bat?");
    expect(throttle.tryTrigger("npc_2", "bat", 2000)).toBeNull();
    expect(throttle.tryTrigger("npc_2", "bat", 18000)?.kind).toBe("bat");
    expect(throttle.tryTrigger("npc_1", "bat", 35000)).toBeNull();
    expect(throttle.tryTrigger("npc_1", "bat", 50000)?.kind).toBe("bat");
  });
});
