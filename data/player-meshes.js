// Playable player looks = generic crowd/glam archetype presets from
// npcs3d/presets.js (police excluded). The 24 storyline cast are NPCs only:
// the player is a separate person in their story (you steal Jake's truck for
// Travis, you pick Luana up), so nobody plays as Luana/Jake/Travis/etc.
// Order = character select order. Server-authoritative copy. A saved look
// may also be an encoded custom look (shared/player-look.js) built on one
// of these presets.
import { decodePlayerLook, encodePlayerLook } from "../shared/player-look.js";
export const PLAYER_MESH_IDS = [
  "jason_coastal",
  "heavy_tourist",
  "lucia_casual",
  "resort_sunhat",
  "beach_surfer",
  "marina_fisher",
  "diner_waitress",
  "downtown_exec",
  "skater_kid",
  "afro_groove",
  "jogger_woman",
  "biker_heavy",
  "grandma_hat",
  "mechanic_bob",
  "lifeguard_ray",
  "artist_bob",
  "tropical_dad",
  "dock_worker",
  "barista_girl",
  "golfer_pro",
  "night_clubber",
  "postman_al",
  "chef_heavy",
  "yoga_maya",
  "retro_rocker",
  "beach_aunt",
  "trailer_jim",
  "pawn_clerk",
  "sailor_girl",
  "hiker_sam",
  "coral_breeze",
  "swimmer_max",
  // Glam archetypes: generic looks, keep the glam body type playable now
  // that the glam-bodied cast members are NPC-only.
  "musa_dia",
  "garota_cidade",
  "diva_noite",
  "neon_club",
  "modelo_fashion",
  "shorts_casa",
  "bikini_coral",
  "bikini_turquesa",
  "bikini_vermelho",
  "bikini_lilas",
  "bouncer_club",
];

// Accounts created before the cast became NPC-only may still have a cast
// preset saved as their playerMesh. Map each to the closest generic look
// (same body type / skin / hair vibe) so they keep a sensible appearance
// until they re-pick in character setup. Never offer these for selection.
export const LEGACY_CAST_MESH_REMAP = {
  luana_caminos: "garota_cidade",
  jake_duval: "jason_coastal",
  redban: "marina_fisher",
  carl_hampton: "hiker_sam",
  bobby_ice: "afro_groove",
  dre_king: "afro_groove",
  bia_lux: "neon_club",
  roxie: "bikini_lilas",
  raul_batista: "downtown_exec",
  stephanie: "barista_girl",
  tony_verano: "heavy_tourist",
  catarina: "bikini_vermelho",
  carlos_johnson: "lifeguard_ray",
  nico_belic: "retro_rocker",
  mike_townsend: "golfer_pro",
  frank_clinton: "dock_worker",
  travis_philips: "trailer_jim",
  claudio_speed: "retro_rocker",
  lancelot_dance: "beach_surfer",
  ramon_belic: "tropical_dad",
  lester_crust: "pawn_clerk",
  lamarr_davis: "afro_groove",
  big_vape: "dock_worker",
  ken_rosenburger: "pawn_clerk",
};

export const DEFAULT_AVATARS = [1, 2, 3, 4, 5, 6].map((n) => `/assets/avatars/default-${n}.svg`);

export function isValidMesh(id) {
  const decoded = decodePlayerLook(id);
  return !!decoded && PLAYER_MESH_IDS.includes(decoded.presetId);
}

/** Saved mesh -> playable look: itself if generic (custom overrides kept,
 *  canonicalized), remapped if legacy cast, else null. */
export function normalizePlayerMesh(id) {
  const decoded = decodePlayerLook(id);
  if (!decoded) return null;
  if (PLAYER_MESH_IDS.includes(decoded.presetId)) {
    return encodePlayerLook(decoded.presetId, decoded);
  }
  const remapped = Object.hasOwn(LEGACY_CAST_MESH_REMAP, decoded.presetId) ? LEGACY_CAST_MESH_REMAP[decoded.presetId] : null;
  return remapped ? encodePlayerLook(remapped, decoded) : null;
}
