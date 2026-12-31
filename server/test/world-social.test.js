import { describe, expect, test } from "bun:test";
import {
  WORLD_SOCIAL_UI_COPY,
  classifyWorldNpcInteraction,
  createWeaponReactionThrottle,
  isFistsWeapon,
  isGunWeapon,
  pickShortTextLine,
  resolveWorldSocialAction,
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

  test("builds 4-branch radial tree, resolves receptive vs busy emotes, and rotates interior staff short text", () => {
    const label = (key) => WORLD_SOCIAL_UI_COPY[key]?.[0] ?? key;
    const streetTree = worldSocialInteractionTree({ mood: "busy", venue: "street" }, label);
    expect(streetTree.map((n) => n.id)).toEqual(["ws_chat", "ws_flirt", "ws_silly", "ws_tease"]);
    expect(streetTree[0].children.map((c) => c.id)).toEqual(["ws_chat_job"]);

    const clubTree = worldSocialInteractionTree({ mood: "receptive", venue: "club" }, label);
    expect(clubTree[0].children.map((c) => c.id)).toEqual(["ws_chat_job", "ws_chat_venue"]);

    const nurse = { id: "npc_9", presetId: "musa_dia", jobId: "nurse" };
    const clubKiss = resolveWorldSocialAction({ npc: nurse, value: "flirt_kiss", context: { mood: "receptive", venue: "club" }, rng: () => 0.1 });
    expect(clubKiss.hearts).toBe(true);
    expect(clubKiss.playerEmote).toBe("kiss");
    expect(clubKiss.playerVoiceCue).toBeTruthy();
    expect(clubKiss.reactionDelayMs).toBeGreaterThan(0);
    expect(clubKiss.npcEmote).toBe("kiss");

    const venueChat = resolveWorldSocialAction({ npc: nurse, value: "chat_venue", context: { mood: "receptive", venue: "club" }, rng: () => 0.1 });
    expect(venueChat.playerEmote).toBeTruthy();
    expect(venueChat.playerVoiceCue).toBeTruthy();
    expect(venueChat.reactionDelayMs).toBeGreaterThan(0);

    const streetKiss = resolveWorldSocialAction({ npc: nurse, value: "flirt_kiss", context: { mood: "busy", venue: "street" }, rng: () => 0.1 });
    expect(streetKiss.hearts).toBe(false);
    expect(streetKiss.npcEmote).toBe("sass");

    const nurseFlex = resolveWorldSocialAction({ npc: nurse, value: "silly_flex", context: { mood: "receptive", venue: "bar" }, rng: () => 0.1 });
    expect(nurseFlex.playerEmote).toBe("flex");
    expect(nurseFlex.line).toContain("patients");

    const saxLine = pickShortTextLine({ npc: { id: "rafa", presetId: "landmark_marea_sax", role: "Saxophonist" }, interiorType: "clubMarea", rng: () => 0 });
    expect(saxLine).toContain("sax");
    const bowlingLine = pickShortTextLine({ npc: { id: "mack", presetId: "landmark_lane_host", role: "Attendant" }, interiorType: "splitDecisionLanes", rng: () => 0 });
    expect(bowlingLine).toContain("Lanes");
    const dockLine = pickShortTextLine({ npc: { id: "d1", presetId: "dock_worker", jobId: "dock_worker" }, rng: () => 0 });
    expect(dockLine).toContain("Crates");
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
    // Immediately blocked by global cooldown for another NPC.
    expect(throttle.tryTrigger("npc_2", "bat", 2000)).toBeNull();
    // Allowed for another NPC after global cooldown, still blocked for npc_1 until npcCooldownMs.
    expect(throttle.tryTrigger("npc_2", "bat", 18000)?.kind).toBe("bat");
    expect(throttle.tryTrigger("npc_1", "bat", 35000)).toBeNull();
    expect(throttle.tryTrigger("npc_1", "bat", 50000)?.kind).toBe("bat");
  });
});
