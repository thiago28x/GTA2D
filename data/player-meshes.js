// Valid player meshes = NPC preset ids from npcs3d/presets.js (police excluded). Server-authoritative copy.
export const PLAYER_MESH_IDS = [
  "luana_caminos",
  "jake_duval",
  "redban",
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
];

export const DEFAULT_AVATARS = [1, 2, 3, 4, 5, 6].map((n) => `/assets/avatars/default-${n}.svg`);

export function isValidMesh(id) {
  return PLAYER_MESH_IDS.includes(id);
}

