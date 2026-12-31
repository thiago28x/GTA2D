import { describe, expect, test } from "bun:test";
import { NPC_STUDIO_PRESETS } from "../../npcs3d/presets.js";
import { AMBIENT_ACTIVITIES, ambientRoleWeight } from "../../shared/ambient-life-activities.js";
import { COMPANIONS, companionForCivilian, companionProfile } from "../../shared/companions.js";
import {
  NPC_ARCHETYPE_GROUPS,
  NPC_JOBS,
  NPC_JOB_BY_ID,
  npcArchetypeGroupForPreset,
  npcJobForActor,
  npcJobIdForActor,
  npcJobLabel,
} from "../../shared/npc-jobs.js";
import { NpcManager } from "../../shared/npc-manager.js";
import { packPedestrian, unpackPedestrian } from "../../shared/police-wire.js";

describe("NPC grouped archetypes and professions", () => {
  test("every world preset resolves to a grouped job with 4-locale copy and server/client wire parity", () => {
    for (const job of NPC_JOBS) {
      expect(job.copy).toHaveLength(4);
      expect(job.copy.every((s) => typeof s === "string" && s.length > 0)).toBe(true);
    }
    for (const group of NPC_ARCHETYPE_GROUPS) {
      expect(group.jobs.every((id) => Object.hasOwn(NPC_JOB_BY_ID, id))).toBe(true);
    }

    const worldPresets = NPC_STUDIO_PRESETS.filter((p) => !p.storyline);
    for (const preset of worldPresets) {
      const group = npcArchetypeGroupForPreset(preset.id);
      const job = npcJobForActor(preset.id, "npc_14");
      expect(group.jobs).toContain(job.id);
      expect(npcJobIdForActor({ id: "town_npc_14", presetId: preset.id })).toBe(job.id);
      expect(npcJobLabel({ id: "town_npc_14", presetId: preset.id }, null, "pt")).toBeTruthy();
    }

    // Cute girls share one pool across distinct presets; trades men share theirs.
    const cuteJobs = new Set();
    for (let i = 0; i < 60; i++) {
      cuteJobs.add(npcJobIdForActor("bikini_coral", `npc_${i}`));
      cuteJobs.add(npcJobIdForActor("musa_dia", `npc_${i}`));
    }
    expect(cuteJobs.has("influencer")).toBe(true);
    expect(cuteJobs.has("nurse")).toBe(true);
    expect(cuteJobs.has("hair_stylist")).toBe(true);

    // Wire round-trip preserves exact job for both regular NPCs and companions.
    const companion = companionForCivilian({ regionId: "vice-key-1" }, "slot_1", "bikini_coral");
    expect(NPC_JOB_BY_ID[companion.jobId]).toBeTruthy();
    expect(NPC_JOB_BY_ID[COMPANIONS["companion:kandy"].jobId]).toBeTruthy();
    expect(companionProfile(companion.id).jobId).toBe(companion.jobId);

    const packed = packPedestrian({
      id: "npc_42", x: 1, z: 2, heading: 0, presetId: "bikini_coral", pose: "walk", animPhase: 0,
      companionId: companion.id, displayName: companion.name,
    });
    const unpacked = unpackPedestrian(packed);
    expect(npcJobIdForActor(unpacked)).toBe(companion.jobId);
  });

  test("NpcManager assigns jobs on spawn and keeps them aligned through night-preset swaps", () => {
    const manager = new NpcManager({ seed: 77 });
    const npc = manager.spawnNpc({ presetId: "beach_aunt", routineId: "stroll", x: 0, z: 5 });
    const dayJob = npc.jobId;
    expect(npcArchetypeGroupForPreset("beach_aunt").jobs).toContain(dayJob);

    manager.syncNightWorkers(true);
    const live = manager.npcById.get(npc.id);
    if (live && live._dayPresetId) {
      expect(npcArchetypeGroupForPreset(live.presetId).jobs).toContain(live.jobId);
    }

    manager.syncNightWorkers(false);
    const restored = manager.npcById.get(npc.id);
    expect(restored.presetId).toBe("beach_aunt");
    expect(restored.jobId).toBe(dayJob);
  });

  test("obvious jobs link to marina/warehouse ambient activities without altering other routines", () => {
    const dockGuy = { id: "npc_1", presetId: "jason_coastal", jobId: "dock_worker", routineId: "stroll" };
    const mechanicGuy = { id: "npc_2", presetId: "jason_coastal", jobId: "mechanic", routineId: "stroll" };
    const influencerGirl = { id: "npc_3", presetId: "musa_dia", jobId: "influencer", routineId: "stroll" };
    const nurseGirl = { id: "npc_4", presetId: "lucia_casual", jobId: "nurse", routineId: "stroll" };

    expect(ambientRoleWeight(AMBIENT_ACTIVITIES.clipboard, dockGuy)).toBe(1);
    expect(ambientRoleWeight(AMBIENT_ACTIVITIES.fish, dockGuy)).toBe(1);
    expect(ambientRoleWeight(AMBIENT_ACTIVITIES.inspect, mechanicGuy)).toBe(1);

    // Non-work jobs keep default routine weights and never unlock outfit-gated swim poses.
    expect(ambientRoleWeight(AMBIENT_ACTIVITIES.clipboard, influencerGirl)).toBeCloseTo(0.27);
    expect(ambientRoleWeight(AMBIENT_ACTIVITIES.fish, nurseGirl)).toBeCloseTo(0.27);
    expect(ambientRoleWeight(AMBIENT_ACTIVITIES.sunbathe, dockGuy)).toBe(0);
    expect(ambientRoleWeight(AMBIENT_ACTIVITIES.sunblock, mechanicGuy)).toBe(0);
  });
});
