import registryData from "../data/npcs.json" with { type: "json" };
import anchorsByRegion from "../data/mission-anchors.json" with { type: "json" };
import contracts from "../data/missions/contracts.json" with { type: "json" };
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import { getRandomRoadsideSpawn, isOnLandOrBridge } from "./island-math.js";

/**
 * NPC Registry: one card per NPC, the single source of truth that missions,
 * dialogue, phone contacts, dating (later) and LLM chat (later) all read.
 *
 * Tiers: 0 = crowd archetype (complete card, generic dialogue, no world
 *        presence or contact entry),
 *        1 = named local (schedule anchors, friendship, favors, texts),
 *        2 = storyline / dateable (unique portrait + preset, story arc,
 *        missions). All 24 tier-2 characters have their own preset.
 *
 * A card is static identity. Per-player relationship state lives in the
 * store (see server/services/npc-service.js); the body in the world is
 * spawned from bodyPreset at the card's spawn anchor.
 */

export const NPC_TIER = { CROWD: 0, LOCAL: 1, STORYLINE: 2 };

const FAVORITE_DATES = new Set(["drive", "beach", "crime", "party", "food", "property"]);
const DIALOGUE_STAGES = ["stranger", "talking", "friend"];

// Generic lines for tier-0 crowd archetypes, keyed loosely by vibe so a
// lifeguard does not talk like a biker. Falls back to DEFAULT_CROWD_LINES.
const CROWD_LINES = {
  beach: ["Watch the rip current, friend.", "Sun's out. That's the whole plan."],
  service: ["Can I get you anything, hon?", "Shift's almost over. Almost."],
  street: ["Nice car. Don't scratch it on my street.", "Keep it moving, yeah?"],
  fancy: ["Darling, this island used to have standards.", "Valet? No? Then why are you talking to me?"],
  authority: ["Move along. Nothing to see here.", "I have my eye on you. Both eyes."],
};
const CROWD_VIBE = [
  [/lifeguard|surfer|swimmer|beach|sailor|yoga|jogger/, "beach"],
  [/waitress|barista|chef|clerk|mail|mechanic|dock|fisher/, "service"],
  [/biker|skater|rocker|clubber|dj|trailer/, "street"],
  [/executive|golfer|resort|model|diva|muse|fashion/, "fancy"],
  [/police/, "authority"],
];
const DEFAULT_CROWD_LINES = ["Nice day for it.", "You new around here?"];

function crowdLines(card) {
  const hay = `${card.id} ${card.name}`.toLowerCase();
  for (const [pattern, vibe] of CROWD_VIBE) {
    if (pattern.test(hay)) return CROWD_LINES[vibe];
  }
  return DEFAULT_CROWD_LINES;
}

function validateRegistry(cards) {
  const missionIds = new Set(contracts.map((m) => m.id));
  const anchorIds = new Set(
    Object.values(anchorsByRegion).flatMap((anchors) => Object.keys(anchors)),
  );
  const seen = new Set();
  for (const card of cards) {
    const fail = (why) => { throw new Error(`Invalid NPC card ${card?.id}: ${why}`); };
    if (!card.id || seen.has(card.id)) fail("missing or duplicate id");
    seen.add(card.id);
    if (!card.name) fail("missing name");
    if (![0, 1, 2].includes(card.tier)) fail(`bad tier ${card.tier}`);
    if (!NPC_PRESETS_BY_ID[card.bodyPreset]) fail(`unknown bodyPreset ${card.bodyPreset}`);
    if (card.portrait !== null && card.portrait !== undefined
        && !/^assets\/npcs\/avatars\/[a-z0-9-]+\.webp$/.test(card.portrait)) {
      fail(`bad portrait path ${card.portrait}`);
    }
    if (card.tier === 2 && !card.portrait) fail("tier-2 NPC needs a portrait");
    // Every card is complete, whatever the tier: identity, anchors that
    // resolve, personality, perk, dating and stage dialogue. Tier 0 fills
    // these with crowd-generic values; only tier >= 1 gets world presence,
    // contacts and talk (see namedNpcs / npc-service).
    for (const field of ["role", "voice", "faction", "perk"]) {
      if (!card[field]) fail(`missing ${field}`);
    }
    for (const field of ["traits", "likes", "hates"]) {
      if (!Array.isArray(card[field]) || !card[field].length) fail(`missing ${field}`);
    }
    if (!card.dating || typeof card.dating.dateable !== "boolean") fail("missing dating");
    for (const field of ["home", "work", "spawn"]) {
      if (!anchorIds.has(card[field])) fail(`unknown ${field} anchor ${card[field]}`);
    }
    if (!Array.isArray(card.spawnOffset) || card.spawnOffset.length !== 2
        || !card.spawnOffset.every(Number.isFinite)) fail("bad spawnOffset");
    for (const stage of DIALOGUE_STAGES) {
      if (!card.dialogue?.[stage]?.length) fail(`missing ${stage} dialogue lines`);
    }
    for (const missionId of card.missions ?? []) {
      if (!missionIds.has(missionId)) fail(`unknown mission ${missionId}`);
    }
    if (card.dating?.dateable && !FAVORITE_DATES.has(card.dating.favoriteDate)) {
      fail(`bad favoriteDate ${card.dating.favoriteDate}`);
    }
  }
  // Every mission passenger/giver npcId must resolve to a named card.
  for (const mission of contracts) {
    const refs = [mission.giver, ...mission.steps.map((s) => s.passenger)].filter(Boolean);
    for (const ref of refs) {
      if (ref.npcId && !seen.has(ref.npcId)) {
        throw new Error(`Mission ${mission.id} references unknown npcId ${ref.npcId}`);
      }
    }
  }
  return cards;
}

const cards = validateRegistry(registryData.npcs);
const byId = new Map(cards.map((card) => [card.id, Object.freeze(card)]));

export const NPC_CARDS = Object.freeze(cards);
export const NPCS_BY_ID = Object.freeze(Object.assign(Object.create(null), Object.fromEntries(byId)));

export function getNpc(npcId) {
  return byId.get(npcId) ?? null;
}

// A few crowd presets are shared by a tier-0 archetype and a tier-1 local
// (e.g. resort_sunhat = Resort Guest body, also Marta). A body preset is a
// generic playable look, so preset resolution must return the archetype:
// a player wearing that look never borrows the named local's face in
// nav/setup. Named locals resolve by npcId instead (missions, phone,
// contacts), where their portrait shows. Tier-2 cast presets are unique,
// so they still resolve to their storyline card.
const byBodyPreset = new Map();
const crowdByBodyPreset = new Map();
for (const card of cards) {
  if (card.tier === NPC_TIER.CROWD) crowdByBodyPreset.set(card.bodyPreset,card);
  const prev = byBodyPreset.get(card.bodyPreset);
  const better = !prev
    || (card.tier === NPC_TIER.CROWD && prev.tier !== NPC_TIER.CROWD)
    || (card.tier !== NPC_TIER.CROWD && prev.tier !== NPC_TIER.CROWD
      && card.tier > prev.tier);
  if (better) byBodyPreset.set(card.bodyPreset, card);
}

/** A local extra can share a model with a story contact without using their identity. */
export function crowdNpcForBodyPreset(presetId) {
  return crowdByBodyPreset.get(presetId) ?? null;
}

/** Registry card that owns a body preset (NPC identity for that body). */
export function npcCardForBodyPreset(presetId) {
  return byBodyPreset.get(presetId) ?? null;
}

/** Named NPCs (tier 1 + 2): the ones with world presence and contacts. */
export function namedNpcs() {
  return cards.filter((card) => card.tier >= 1);
}

/**
 * World position of a named NPC in a region, from its spawn anchor + offset.
 * Returns null for crowd archetypes or regions without that anchor.
 *
 * When a map is given and the anchor sits in water on it (edited island),
 * the NPC relocates to a random street instead of loading into the sea.
 * The street pick is seeded by npc + region so client body and server
 * talk-proximity check always agree on the same spot.
 */
export function npcSpawnPosition(card, regionId = "vice-key-1", map = null) {
  if (!card?.spawn) return null;
  const anchor = anchorsByRegion[regionId]?.[card.spawn];
  if (!anchor) return null;
  const [dx, dz] = card.spawnOffset ?? [0, 0];
  const pos = { x: anchor.x + dx, z: anchor.z + dz, anchor: card.spawn };
  if (map && !isOnLandOrBridge(pos.x, pos.z, 0.4, map)) {
    let seed = 2166136261;
    for (const ch of `${card.id}@${regionId}`) {
      seed ^= ch.charCodeAt(0);
      seed = Math.imul(seed, 16777619);
    }
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const street = getRandomRoadsideSpawn(rng, map);
    return { x: street.x, z: street.z, anchor: card.spawn, relocated: true };
  }
  return pos;
}

/** Dialogue line for a relationship stage; rotates by talkCount. */
export function npcDialogueLine(card, stage, talkCount = 0) {
  const lines = card.dialogue?.[stage]
    ?? card.dialogue?.stranger
    ?? (card.tier === 0 ? crowdLines(card) : DEFAULT_CROWD_LINES);
  return lines[Math.abs(talkCount) % lines.length];
}

/**
 * Resolve a mission passenger/giver reference to display data.
 * New shape: { npcId }. Legacy shape { name, presetId } still works.
 */
export function resolveMissionNpc(ref) {
  if (!ref) return null;
  if (ref.npcId) {
    const card = getNpc(ref.npcId);
    if (!card) return null;
    return {
      npcId: card.id,
      name: card.name,
      presetId: card.bodyPreset,
      portrait: card.portrait,
      role: card.role,
    };
  }
  if (ref.name && ref.presetId) {
    return { npcId: null, name: ref.name, presetId: ref.presetId, portrait: null, role: null };
  }
  return null;
}

/** Public card summary safe to send to clients (no dialogue dump). */
export function npcCardSummary(card) {
  return {
    id: card.id,
    name: card.name,
    tier: card.tier,
    role: card.role,
    portrait: card.portrait,
    bodyPreset: card.bodyPreset,
    faction: card.faction,
    perk: card.perk,
    traits: card.traits,
    likes: card.likes,
    hates: card.hates,
    dateable: Boolean(card.dating?.dateable),
    favoriteDate: card.dating?.favoriteDate ?? null,
    catchphrase: card.catchphrase ?? null,
  };
}
