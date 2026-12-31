import { BEACH_WALKERS } from "./beach-walkers.js";
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";

/**
 * Grouped world-NPC professions & archetype pools.
 *
 * Every non-mission world NPC resolves to a deterministic profession from its
 * archetype group using a stable identity seed (companionId or actor id with
 * any client "town_" wire prefix stripped) + presetId. That keeps server,
 * online client snapshots, and solo mode 100% in sync without adding fields
 * to the 10 Hz pedestrian wire tuple.
 *
 * `ambientRoles` links ONLY super-obvious job-to-activity matches (e.g., dock
 * workers and fishermen to marina/warehouse work & water activities) without
 * altering ordinary street routines or swimwear outfit gating.
 */

const job = (id, copy, ambientRoles = []) => Object.freeze({
  id,
  label: copy[0],
  copy: Object.freeze(copy),
  ambientRoles: Object.freeze(ambientRoles),
});

export const NPC_JOBS = Object.freeze([
  // Cute / Glam / City / Beach women pool
  job("influencer", ["Influencer", "Influenciadora", "Influencer", "Influencer"]),
  job("nurse", ["Nurse", "Enfermeira", "Enfermera", "Infermiera"]),
  job("hair_stylist", ["Hair Stylist", "Cabeleireira", "Estilista", "Parrucchiera"]),
  job("nail_tech", ["Nail Tech", "Manicure", "Manicurista", "Onicotecnica"]),
  job("fashion_stylist", ["Fashion Stylist", "Consultora de Moda", "Estilista de Moda", "Stilista di Moda"]),
  job("event_promoter", ["Event Promoter", "Promotora de Eventos", "Promotora de Eventos", "Promoter di Eventi"]),
  job("model", ["Model", "Modelo", "Modelo", "Modella"]),
  job("boutique_owner", ["Boutique Owner", "Dona de Boutique", "Dueña de Boutique", "Titolare di Boutique"]),

  // Hospitality & service
  job("bartender", ["Bartender", "Bartender", "Bartender", "Bartender"], ["social"]),
  job("barista", ["Barista", "Barista", "Barista", "Barista"]),
  job("server", ["Server", "Garçonete", "Mesera", "Cameriera"]),
  job("hostess", ["Hostess", "Recepcionista", "Anfitriona", "Hostess"]),
  job("chef", ["Chef", "Chef", "Chef", "Chef"], ["work"]),
  job("baker", ["Baker", "Confeiteira", "Pastelera", "Pasticcera"]),

  // Wellness, fitness & creative
  job("fitness_coach", ["Fitness Coach", "Personal Trainer", "Entrenadora Física", "Personal Trainer"], ["active"]),
  job("spa_therapist", ["Spa Therapist", "Terapeuta de Spa", "Terapeuta de Spa", "Terapista Spa"]),
  job("artist", ["Artist", "Artista", "Artista", "Artista"]),
  job("photographer", ["Photographer", "Fotógrafo", "Fotógrafo", "Fotografo"]),
  job("tattoo_artist", ["Tattoo Artist", "Tatuador", "Tatuador", "Tatuatore"]),

  // Marina, trades & warehouse (obvious ambient work/water ties)
  job("dock_worker", ["Dock Worker", "Estivador", "Estibador", "Portuale"], ["work", "water"]),
  job("fisherman", ["Fisherman", "Pescador", "Pescador", "Pescatore"], ["water", "work"]),
  job("charter_crew", ["Charter Crew", "Tripulação de Barco", "Tripulación Náutica", "Equipaggio Charter"], ["water"]),
  job("mechanic", ["Mechanic", "Mecânico", "Mecánico", "Meccanico"], ["work"]),
  job("handyman", ["Handyman", "Faz-Tudo", "Manitas", "Tuttofare"], ["work"]),
  job("delivery_courier", ["Delivery Courier", "Entregador", "Repartidor", "Corriere"], ["work"]),
  job("pawn_broker", ["Pawn Broker", "Dono de Penhor", "Prestamista", "Commerciante"], ["work"]),
  job("security", ["Security Guard", "Segurança", "Guardia de Seguridad", "Addetto alla Sicurezza"], ["work"]),

  // Coastal, outdoors & nightlife
  job("lifeguard", ["Lifeguard", "Salva-Vidas", "Socorrista", "Bagnino"], ["active"]),
  job("surf_instructor", ["Surf Instructor", "Instrutor de Surfe", "Instructor de Surf", "Istruttore di Surf"], ["active"]),
  job("dive_instructor", ["Dive Instructor", "Instrutor de Mergulho", "Instructor de Buceo", "Istruttore Sub"]),
  job("tour_guide", ["Tour Guide", "Guia Turístico", "Guía Turístico", "Guida Turistica"]),
  job("dj", ["DJ", "DJ", "DJ", "DJ"], ["social"]),
  job("musician", ["Musician", "Músico", "Músico", "Musicista"], ["social"]),
  job("club_promoter", ["Club Promoter", "Promotor de Balada", "Promotor de Club", "PR di Discoteca"], ["social"]),

  // Business, resort & local residents
  job("real_estate_agent", ["Real Estate Agent", "Corretor de Imóveis", "Agente Inmobiliario", "Agente Immobiliare"]),
  job("business_exec", ["Executive", "Executivo", "Ejecutivo", "Dirigente"]),
  job("small_business_owner", ["Business Owner", "Comerciante", "Comerciante", "Commerciante"]),
  job("tourist", ["Tourist", "Turista", "Turista", "Turista"]),
  job("retiree", ["Retiree", "Aposentada", "Jubilada", "Pensionata"]),

  // Uniformed & venue staff
  job("police_officer", ["Police Officer", "Policial", "Oficial de Policía", "Agente di Polizia"]),
  job("firefighter", ["Firefighter", "Bombeiro", "Bombero", "Vigile del Fuoco"]),
  job("casino_staff", ["Casino Staff", "Equipe do Cassino", "Personal del Casino", "Staff del Casinò"]),
  job("venue_staff", ["Venue Staff", "Equipe do Local", "Personal del Local", "Staff del Locale"]),
]);

export const NPC_JOB_BY_ID = Object.freeze(Object.assign(
  Object.create(null),
  Object.fromEntries(NPC_JOBS.map((entry) => [entry.id, entry])),
));

export const NPC_JOB_COPY_ROWS = Object.freeze(NPC_JOBS.map((entry) => entry.copy));

const group = (id, presets, jobs) => Object.freeze({
  id,
  presets: Object.freeze(presets),
  jobs: Object.freeze(jobs),
});

export const NPC_ARCHETYPE_GROUPS = Object.freeze([
  group("cute_girls", [
    ...BEACH_WALKERS,
    "musa_dia", "garota_cidade", "diva_noite", "neon_club", "modelo_fashion", "shorts_casa",
    "night_clubber", "lucia_casual", "coral_breeze", "resort_sunhat",
    "fishnet_clubber", "goth_baddie", "y2k_party", "miami_glam", "rave_girl",
    "casino_velvet_rose", "casino_champagne_deco", "casino_emerald_silk",
    "casino_sapphire_beads", "casino_amethyst_velvet",
    "landmark_neon_dancer", "landmark_neon_satin", "landmark_velvet_guest",
    "landmark_jade_guest", "landmark_matinee_guest", "landmark_marea_dancer",
  ], [
    "influencer", "nurse", "hair_stylist", "nail_tech", "fashion_stylist",
    "event_promoter", "bartender", "model", "real_estate_agent", "boutique_owner",
  ]),

  group("hospitality_women", [
    "diner_waitress", "barista_girl", "landmark_marea_barista", "landmark_rose_barmaid",
  ], ["server", "barista", "bartender", "hostess"]),

  group("wellness_women", [
    "yoga_maya", "jogger_woman",
  ], ["fitness_coach", "nurse", "spa_therapist", "hair_stylist"]),

  group("creative_women", [
    "artist_bob", "biker_babe", "landmark_retro_bowler",
  ], ["artist", "photographer", "tattoo_artist", "fashion_stylist"]),

  group("coastal_women", [
    "sailor_girl", "landmark_aquarist", "landmark_shark_guide", "landmark_tank_visitor",
  ], ["charter_crew", "dive_instructor", "tour_guide", "photographer"]),

  group("senior_women", [
    "grandma_hat", "beach_aunt", "landmark_chapel_visitor",
  ], ["retiree", "boutique_owner", "baker", "hair_stylist"]),

  group("dock_workers", [
    "dock_worker",
  ], ["dock_worker"]),

  group("marina_men", [
    "marina_fisher",
  ], ["fisherman", "dock_worker", "charter_crew"]),

  group("trades_men", [
    "mechanic_bob", "trailer_jim", "jason_coastal", "biker_heavy",
  ], ["mechanic", "dock_worker", "handyman", "delivery_courier", "tattoo_artist", "security"]),

  group("coastal_men", [
    "beach_surfer", "swimmer_max", "hiker_sam", "skater_kid",
  ], ["surf_instructor", "dive_instructor", "tour_guide", "fitness_coach", "barista", "delivery_courier"]),

  group("nightlife_men", [
    "afro_groove", "retro_rocker", "landmark_dj_night", "landmark_jazz_band", "landmark_marea_sax",
  ], ["dj", "musician", "club_promoter", "bartender", "photographer"]),

  group("upscale_men", [
    "downtown_exec", "golfer_pro", "heavy_tourist", "tropical_dad",
    "casino_black_tie", "casino_ivory_dinner", "casino_navy_suit",
    "landmark_marea_regular", "landmark_lane_bowler",
  ], ["real_estate_agent", "business_exec", "small_business_owner", "tourist"]),

  group("service_men", [
    "pawn_clerk",
  ], ["pawn_broker", "small_business_owner"]),

  // Uniformed & dedicated venue staff
  group("police", ["police_officer", "police_sgt"], ["police_officer"]),
  group("fire", ["firefighter"], ["firefighter"]),
  group("lifeguard", ["lifeguard_ray"], ["lifeguard"]),
  group("kitchen", ["chef_heavy"], ["chef"]),
  group("courier", ["postman_al"], ["delivery_courier"]),
  group("security", ["bouncer_club"], ["security"]),
  group("casino_staff", ["casino_staff_dealer", "casino_staff_cashier", "casino_staff_server"], ["casino_staff"]),
  group("venue_staff", [
    "landmark_club_host", "landmark_cinema_usher", "landmark_cinema_staff",
    "landmark_lane_host", "landmark_marine_guide", "landmark_chapel_clergy",
    "landmark_chapel_gardener",
  ], ["venue_staff"]),
]);

export const NPC_ARCHETYPE_GROUP_BY_ID = Object.freeze(Object.assign(
  Object.create(null),
  Object.fromEntries(NPC_ARCHETYPE_GROUPS.map((entry) => [entry.id, entry])),
));

const GROUP_BY_PRESET = Object.create(null);
for (const entry of NPC_ARCHETYPE_GROUPS) {
  for (const presetId of entry.presets) {
    GROUP_BY_PRESET[presetId] = entry;
  }
}

function fnv1a(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function normalizeActorSeed(actorId) {
  if (actorId == null) return "";
  return String(actorId).replace(/^town_/, "");
}

export function npcArchetypeGroupForPreset(presetId) {
  if (typeof presetId === "string") {
    if (GROUP_BY_PRESET[presetId]) return GROUP_BY_PRESET[presetId];
    if (presetId.startsWith("casino_dress_")) return NPC_ARCHETYPE_GROUP_BY_ID.cute_girls;
  }
  const body = typeof presetId === "string" ? NPC_PRESETS_BY_ID[presetId]?.body : null;
  return body === "glam" || body === "woman"
    ? NPC_ARCHETYPE_GROUP_BY_ID.cute_girls
    : NPC_ARCHETYPE_GROUP_BY_ID.trades_men;
}

/**
 * Resolve a stable job ID for a world NPC (or preset + actorId pair).
 * Always stays within the current preset's archetype group so night-swaps
 * or pocket reassignments never leave an outfit/job mismatch.
 */
export function npcJobIdForActor(actorOrPreset, actorId = null) {
  const isObj = Boolean(actorOrPreset && typeof actorOrPreset === "object");
  const presetId = isObj ? (actorOrPreset.presetId ?? actorOrPreset.bodyPreset) : actorOrPreset;
  const groupEntry = npcArchetypeGroupForPreset(presetId);
  if (isObj && typeof actorOrPreset.jobId === "string" &&
      Object.hasOwn(NPC_JOB_BY_ID, actorOrPreset.jobId) &&
      groupEntry.jobs.includes(actorOrPreset.jobId)) {
    return actorOrPreset.jobId;
  }
  if (groupEntry.jobs.length === 1) return groupEntry.jobs[0];
  const rawSeed = isObj
    ? (actorOrPreset.companionId ?? actorOrPreset.wireId ?? actorOrPreset.id ?? actorId)
    : actorId;
  const seed = normalizeActorSeed(rawSeed);
  if (!seed) return groupEntry.jobs[0];
  const hash = fnv1a(`${seed}/${presetId || groupEntry.id}|job`);
  return groupEntry.jobs[hash % groupEntry.jobs.length];
}

export function npcJobForActor(actorOrPreset, actorId = null) {
  const id = npcJobIdForActor(actorOrPreset, actorId);
  const presetId = actorOrPreset && typeof actorOrPreset === "object"
    ? (actorOrPreset.presetId ?? actorOrPreset.bodyPreset)
    : actorOrPreset;
  const groupEntry = npcArchetypeGroupForPreset(presetId);
  return {
    ...NPC_JOB_BY_ID[id],
    archetypeGroup: groupEntry.id,
  };
}

const LOCALE_INDEX = { en: 0, pt: 1, es: 2, it: 3 };

export function npcJobLabel(actorOrPreset, actorId = null, locale = "en") {
  const entry = npcJobForActor(actorOrPreset, actorId);
  const idx = LOCALE_INDEX[locale] ?? 0;
  return entry.copy[idx] ?? entry.label;
}

export function npcJobHasAmbientRole(actor, role) {
  if (!actor || !role) return false;
  const entry = NPC_JOB_BY_ID[npcJobIdForActor(actor)];
  return Boolean(entry?.ambientRoles.includes(role));
}
