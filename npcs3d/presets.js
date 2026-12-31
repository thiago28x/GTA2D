import { BEACH_FASHION } from "../shared/beach-walkers.js";
import {
  NPC_BEARDS,
  NPC_BODY_ORDER,
  NPC_BOTTOM_STYLES,
  NPC_GLASSES,
  NPC_HAIRS,
  NPC_HATS,
  NPC_TOP_STYLES,
} from "./archetypes.js";
import {CASINO_NPC_PRESETS} from "./casino-presets.js";
import {LANDMARK_NPC_PRESETS} from "./landmark-presets.js";

/**
 * Coastal island color palettes tuned to stay readable against our
 * indigo shadow shader (#3a3868) and #272136 pixel outline ink.
 */
export const NPC_PALETTES = {
  skin: ["#f5cba7", "#e8b48a", "#d69a6c", "#b87a50", "#8d5636", "#5e3824"],
  top: [
    "#f2f0e6", "#2eb8a6", "#e85d52", "#f2c144", "#4688d9",
    "#8e63c9", "#54a852", "#f28b50", "#e66ca4", "#3d4c66",
    "#d4493b", "#6cc4d4", "#d9a23b", "#3a6e4c",
  ],
  bottom: [
    "#3f618c", "#d8c49a", "#2f3542", "#597ea8", "#b85c48",
    "#4e6e58", "#c79b6b", "#e85c88", "#2d9ca8", "#6d5285",
  ],
  hair: ["#241f29", "#5c3b24", "#9e6835", "#dec268", "#a8442a", "#c9ced6", "#d95b8f"],
  hat: ["#e3cf9d", "#d94a3d", "#2c6ea8", "#f0e8d5", "#3d7a58", "#303645", "#e89838"],
  shoes: ["#edece6", "#2c2f38", "#7d4f32", "#c9463c", "#395e8a", "#d9b468"],
};

// Random/procedural citizens use only the first four tones. Authored presets
// below keep their literal skin (incl. #8d5636/#5e3824) untouched.
export const RANDOM_SKIN_TONES = NPC_PALETTES.skin.slice(0, 4);

export const DEFAULT_NPC_CONFIG = {
  id: "custom",
  name: "Custom Citizen",
  body: "regular",
  skin: "#e8b48a",
  topStyle: "tshirt",
  topColor: "#2eb8a6",
  patternColor: "#f2c144",
  undershirtColor: "#f2f0e6",
  bottomStyle: "shorts",
  bottomColor: "#3f618c",
  shoesColor: "#edece6",
  hair: "short",
  hairColor: "#5c3b24",
  beard: "none",
  hat: "none",
  hatColor: "#e3cf9d",
  glasses: "none",
  makeup: "none",
  lipColor: null,
  earrings: false,
  bowColor: null,
  necklace: false,
  handbagColor: null,
  shoesStyle: "shoes",
  stockings: "none",
};

/**
 * 44 distinct townspeople + 24 storyline cast — each defined as a single
 * compact config line (just like Grenzo's 1-line JSON citizen system).
 * Presets flagged `storyline: true` are named cast bodies tuned to their
 * portraits in assets/npcs/avatars/; they are not crowd archetypes. These
 * are config-level placeholder bodies: final meshes will be modeled later
 * and swapped in behind the same preset ids (see docs/npc-registry.md).
 */
export const NPC_PRESETS = [
  { id: "jason_coastal", name: "Coastal Tank Top", body: "regular", skin: "#e8b48a", topStyle: "tank", topColor: "#f2f0e6", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#3f618c", shoesColor: "#edece6", hair: "short", hairColor: "#5c3b24", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  { id: "heavy_tourist", name: "Hawaiian Tourist", body: "heavy", skin: "#e8b48a", topStyle: "hawaiian", topColor: "#3f9c5e", patternColor: "#f2d24b", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#d8c49a", shoesColor: "#edece6", hair: "short", hairColor: "#5c3b24", beard: "none", hat: "bucketHat", hatColor: "#e3cf9d", glasses: "sunglasses" },
  { id: "lucia_casual", name: "Beach Girl", body: "woman", bustShape: "contoured", skin: "#d69a6c", topStyle: "tank", topColor: "#e85d52", patternColor: "#f2c144", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#4f74a3", shoesColor: "#edece6", hair: "ponytail", hairColor: "#241f29", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "sunglasses" },
  { id: "resort_sunhat", name: "Resort Guest", body: "woman", bustShape: "contoured", skin: "#f5cba7", topStyle: "dress", topColor: "#f2c144", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "skirt", bottomColor: "#f2c144", shoesColor: "#d9b468", hair: "long", hairColor: "#dec268", beard: "none", hat: "sunHat", hatColor: "#e8d29c", glasses: "sunglasses" },
  { id: "police_officer", name: "Local Police Officer", body: "regular", skin: "#d69a6c", topStyle: "police", topColor: "#3b5880", patternColor: "#f2c84b", undershirtColor: "#1d2738", bottomStyle: "pants", bottomColor: "#283347", shoesColor: "#242730", hair: "short", hairColor: "#241f29", beard: "mustache", hat: "policeCap", hatColor: "#21314d", glasses: "aviator" },
  { id: "beach_surfer", name: "Blond Surfer", body: "regular", skin: "#e8b48a", topStyle: "shirtless", topColor: "#e8b48a", patternColor: "#e66ca4", undershirtColor: "#f2f0e6", bottomStyle: "swim", bottomColor: "#e66ca4", shoesColor: "#d9b468", hair: "parted", hairColor: "#dec268", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  { id: "marina_fisher", name: "Marina Fisherman", body: "heavy", skin: "#d69a6c", topStyle: "openShirt", topColor: "#4688d9", patternColor: "#4688d9", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#4e6e58", shoesColor: "#7d4f32", hair: "none", hairColor: "#c9ced6", beard: "full", hat: "cap", hatColor: "#d94a3d", glasses: "none" },
  { id: "diner_waitress", name: "Diner Waitress", body: "woman", bustShape: "contoured", skin: "#f5cba7", topStyle: "tshirt", topColor: "#6cc4d4", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "skirt", bottomColor: "#2f3542", shoesColor: "#edece6", hair: "bun", hairColor: "#a8442a", beard: "none", hat: "visor", hatColor: "#e85d52", glasses: "none" },
  { id: "downtown_exec", name: "Downtown Executive", body: "regular", skin: "#8d5636", topStyle: "jacket", topColor: "#3d4c66", patternColor: "#3d4c66", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#2f3542", shoesColor: "#2c2f38", hair: "short", hairColor: "#241f29", beard: "stubble", hat: "none", hatColor: "#303645", glasses: "round" },
  { id: "skater_kid", name: "Skateboarder", body: "regular", skin: "#f5cba7", topStyle: "striped", topColor: "#f2f0e6", patternColor: "#e85d52", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#2f3542", shoesColor: "#c9463c", hair: "spiky", hairColor: "#9e6835", beard: "none", hat: "cap", hatColor: "#2c6ea8", glasses: "none" },
  { id: "afro_groove", name: "Boardwalk DJ", body: "regular", skin: "#5e3824", topStyle: "hawaiian", topColor: "#8e63c9", patternColor: "#6cc4d4", undershirtColor: "#f2c144", bottomStyle: "pants", bottomColor: "#d8c49a", shoesColor: "#edece6", hair: "afro", hairColor: "#241f29", beard: "mustache", hat: "none", hatColor: "#e3cf9d", glasses: "sunglasses" },
  { id: "jogger_woman", name: "Seaside Jogger", body: "woman", bustShape: "contoured", skin: "#8d5636", topStyle: "tank", topColor: "#2eb8a6", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#2f3542", shoesColor: "#e85d52", hair: "afro", hairColor: "#241f29", beard: "none", hat: "visor", hatColor: "#f0e8d5", glasses: "none" },
  { id: "biker_heavy", name: "Biker", body: "heavy", skin: "#e8b48a", topStyle: "jacket", topColor: "#2d313d", patternColor: "#2d313d", undershirtColor: "#d4493b", bottomStyle: "pants", bottomColor: "#3f618c", shoesColor: "#2c2f38", hair: "none", hairColor: "#5c3b24", beard: "full", hat: "beanie", hatColor: "#303645", glasses: "aviator" },
  { id: "grandma_hat", name: "Senior Resident", body: "woman", skin: "#f5cba7", topStyle: "longsleeve", topColor: "#e66ca4", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "skirt", bottomColor: "#6d5285", shoesColor: "#edece6", hair: "bun", hairColor: "#c9ced6", beard: "none", hat: "sunHat", hatColor: "#f0e8d5", glasses: "round" },
  { id: "mechanic_bob", name: "Garage Mechanic", body: "heavy", skin: "#b87a50", topStyle: "tshirt", topColor: "#3d4c66", patternColor: "#f2c144", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#2f3542", shoesColor: "#7d4f32", hair: "short", hairColor: "#241f29", beard: "mustache", hat: "cap", hatColor: "#3d7a58", glasses: "none" },
  { id: "lifeguard_ray", name: "Lifeguard", body: "regular", skin: "#d69a6c", topStyle: "tank", topColor: "#e85d52", patternColor: "#f2c144", undershirtColor: "#f2c144", bottomStyle: "swim", bottomColor: "#d4493b", shoesColor: "#edece6", hair: "parted", hairColor: "#dec268", beard: "none", hat: "visor", hatColor: "#e85d52", glasses: "sunglasses" },
  { id: "artist_bob", name: "Local Artist", body: "woman", bustShape: "contoured", skin: "#e8b48a", topStyle: "striped", topColor: "#2f3542", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#b85c48", shoesColor: "#2c2f38", hair: "bob", hairColor: "#d95b8f", beard: "none", hat: "beanie", hatColor: "#d94a3d", glasses: "round" },
  { id: "tropical_dad", name: "Vacationing Dad", body: "heavy", skin: "#f5cba7", topStyle: "hawaiian", topColor: "#e85d52", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#597ea8", shoesColor: "#7d4f32", hair: "parted", hairColor: "#9e6835", beard: "mustache", hat: "none", hatColor: "#e3cf9d", glasses: "sunglasses" },
  { id: "dock_worker", name: "Dockworker", body: "heavy", skin: "#5e3824", topStyle: "tank", topColor: "#f2c144", patternColor: "#2f3542", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#4e6e58", shoesColor: "#7d4f32", hair: "none", hairColor: "#241f29", beard: "stubble", hat: "beanie", hatColor: "#e89838", glasses: "none" },
  { id: "barista_girl", name: "Cafe Barista", body: "woman", bustShape: "contoured", skin: "#b87a50", topStyle: "openShirt", topColor: "#3a6e4c", patternColor: "#3a6e4c", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#3f618c", shoesColor: "#edece6", hair: "ponytail", hairColor: "#241f29", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "round" },
  { id: "golfer_pro", name: "Golf Tourist", body: "regular", skin: "#f5cba7", topStyle: "tshirt", topColor: "#54a852", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#d8c49a", shoesColor: "#edece6", hair: "short", hairColor: "#c9ced6", beard: "none", hat: "cap", hatColor: "#f0e8d5", glasses: "sunglasses" },
  { id: "night_clubber", name: "Neon Clubber", body: "woman", bustShape: "contoured", skin: "#d69a6c", topStyle: "dress", topColor: "#8e63c9", patternColor: "#e66ca4", undershirtColor: "#f2f0e6", bottomStyle: "skirt", bottomColor: "#8e63c9", shoesColor: "#2c2f38", hair: "long", hairColor: "#241f29", beard: "none", hat: "none", hatColor: "#303645", glasses: "sunglasses" },
  { id: "postman_al", name: "Island Mail Carrier", body: "regular", skin: "#b87a50", topStyle: "tshirt", topColor: "#6cc4d4", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#2f3542", shoesColor: "#2c2f38", hair: "short", hairColor: "#241f29", beard: "none", hat: "cap", hatColor: "#2c6ea8", glasses: "none" },
  { id: "chef_heavy", name: "Kitchen Chef", body: "heavy", skin: "#e8b48a", topStyle: "longsleeve", topColor: "#f2f0e6", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#2f3542", shoesColor: "#2c2f38", hair: "none", hairColor: "#5c3b24", beard: "mustache", hat: "none", hatColor: "#f0e8d5", glasses: "none" },
  { id: "yoga_maya", name: "Yoga Instructor", body: "woman", bustShape: "contoured", skin: "#d69a6c", topStyle: "tank", topColor: "#f28b50", patternColor: "#f2c144", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#6d5285", shoesColor: "#edece6", hair: "bun", hairColor: "#5c3b24", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  { id: "retro_rocker", name: "Retro Rocker", body: "regular", skin: "#f5cba7", topStyle: "jacket", topColor: "#2f3542", patternColor: "#2f3542", undershirtColor: "#e85d52", bottomStyle: "pants", bottomColor: "#2f3542", shoesColor: "#2c2f38", hair: "spiky", hairColor: "#241f29", beard: "stubble", hat: "none", hatColor: "#303645", glasses: "sunglasses" },
  { id: "beach_aunt", name: "Beach Aunt", body: "heavy", skin: "#8d5636", topStyle: "dress", topColor: "#2eb8a6", patternColor: "#f2c144", undershirtColor: "#f2f0e6", bottomStyle: "skirt", bottomColor: "#2eb8a6", shoesColor: "#d9b468", hair: "afro", hairColor: "#241f29", beard: "none", hat: "sunHat", hatColor: "#e3cf9d", glasses: "sunglasses" },
  { id: "trailer_jim", name: "Trailer Park Neighbor", body: "regular", skin: "#e8b48a", topStyle: "openShirt", topColor: "#d4493b", patternColor: "#d4493b", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#597ea8", shoesColor: "#7d4f32", hair: "parted", hairColor: "#a8442a", beard: "full", hat: "cap", hatColor: "#e89838", glasses: "none" },
  { id: "pawn_clerk", name: "Pawn Shop Owner", body: "heavy", skin: "#d69a6c", topStyle: "longsleeve", topColor: "#d9a23b", patternColor: "#d9a23b", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#2f3542", shoesColor: "#7d4f32", hair: "none", hairColor: "#c9ced6", beard: "stubble", hat: "none", hatColor: "#303645", glasses: "round" },
  { id: "sailor_girl", name: "Sailor Girl", body: "woman", bustShape: "contoured", skin: "#f5cba7", topStyle: "striped", topColor: "#f2f0e6", patternColor: "#3f618c", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#3f618c", shoesColor: "#edece6", hair: "bob", hairColor: "#dec268", beard: "none", hat: "bucketHat", hatColor: "#f0e8d5", glasses: "none" },
  { id: "police_sgt", name: "Police Sergeant", body: "heavy", skin: "#8d5636", topStyle: "police", topColor: "#3b5880", patternColor: "#f2c84b", undershirtColor: "#1d2738", bottomStyle: "pants", bottomColor: "#283347", shoesColor: "#242730", hair: "short", hairColor: "#241f29", beard: "none", hat: "policeCap", hatColor: "#21314d", glasses: "sunglasses" },
  { id: "hiker_sam", name: "Backpacker", body: "regular", skin: "#b87a50", topStyle: "tshirt", topColor: "#f28b50", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#4e6e58", shoesColor: "#7d4f32", hair: "short", hairColor: "#5c3b24", beard: "full", hat: "bucketHat", hatColor: "#3d7a58", glasses: "none" },
  { id: "coral_breeze", name: "Coral Beachgoer", body: "woman", bustShape: "contoured", skin: "#5e3824", topStyle: "hawaiian", topColor: "#e66ca4", patternColor: "#f2c144", undershirtColor: "#f2f0e6", bottomStyle: "shorts", bottomColor: "#f2f0e6", shoesColor: "#d9b468", hair: "long", hairColor: "#241f29", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "aviator" },
  { id: "swimmer_max", name: "Pier Swimmer", body: "heavy", skin: "#b87a50", topStyle: "shirtless", topColor: "#b87a50", patternColor: "#2d9ca8", undershirtColor: "#f2f0e6", bottomStyle: "swim", bottomColor: "#2d9ca8", shoesColor: "#edece6", hair: "short", hairColor: "#241f29", beard: "none", hat: "cap", hatColor: "#f2c144", glasses: "sunglasses" },
  // --- Glam collection (#35-44): slim-waist archetype, long hair, makeup ---
  { id: "musa_dia", name: "Daytime Muse", body: "glam", bustShape: "contoured", skin: "#f5cba7", topStyle: "sundress", topColor: "#f2c144", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "skirt", bottomColor: "#f2c144", shoesColor: "#d9b468", hair: "longWavy", hairColor: "#dec268", beard: "none", hat: "sunHat", hatColor: "#f0e8d5", glasses: "none", makeup: "soft", earrings: true },
  { id: "garota_cidade", name: "City Girl", body: "glam", bustShape: "contoured", skin: "#e8b48a", topStyle: "cropTop", topColor: "#f2f0e6", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "miniSkirt", bottomColor: "#4f74a3", shoesColor: "#edece6", hair: "longWavy", hairColor: "#5c3b24", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none", makeup: "soft", handbagColor: "#c79b6b" },
  { id: "diva_noite", name: "Night Diva", body: "glam", bustShape: "contoured", skin: "#f5cba7", topStyle: "dress", topColor: "#1d1f28", patternColor: "#1d1f28", undershirtColor: "#1d1f28", bottomStyle: "miniSkirt", bottomColor: "#1d1f28", shoesColor: "#1d1f28", shoesStyle: "heels", hair: "longWavy", hairColor: "#241f29", beard: "none", hat: "none", hatColor: "#303645", glasses: "none", makeup: "glam", lipColor: "#c22233", earrings: true, necklace: true, handbagColor: "#c22233" },
  { id: "neon_club", name: "Neon Club", body: "glam", bustShape: "contoured", skin: "#d69a6c", topStyle: "cropTop", topColor: "#e83e9e", patternColor: "#e83e9e", undershirtColor: "#f2f0e6", bottomStyle: "miniSkirt", bottomColor: "#23252d", shoesColor: "#e83e9e", shoesStyle: "heels", hair: "twinBraids", hairColor: "#d95b8f", beard: "none", hat: "none", hatColor: "#303645", glasses: "none", makeup: "glam", lipColor: "#e83e9e", earrings: true },
  { id: "modelo_fashion", name: "Fashion Model", body: "glam", bustShape: "contoured", skin: "#e8b48a", topStyle: "longsleeve", topColor: "#f0e6d4", patternColor: "#f0e6d4", undershirtColor: "#f2f0e6", bottomStyle: "miniSkirt", bottomColor: "#7a2d3a", shoesColor: "#d9b48a", shoesStyle: "heels", hair: "sidePartLong", hairColor: "#9e6835", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "sunglasses", makeup: "glam", lipColor: "#b84a52", earrings: true, handbagColor: "#23252d" },
  { id: "shorts_casa", name: "Comfy at Home", body: "glam", bustShape: "contoured", skin: "#f5cba7", topStyle: "tshirt", topColor: "#f2b8c6", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "cuteShorts", bottomColor: "#f2f0e6", shoesColor: "#f28ba0", hair: "twinBraids", hairColor: "#5c3b24", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none", makeup: "soft", bowColor: "#f28ba0" },
  { id: "bikini_coral", name: "Coral Bikini", body: "glam", bustShape: "contoured", skin: "#d69a6c", topStyle: "bikiniTop", topColor: "#f0644a", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "bikiniBottom", bottomColor: "#f0644a", shoesColor: "#d9b468", hair: "longWavy", hairColor: "#3a2418", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "sunglasses", makeup: "soft" },
  { id: "bikini_turquesa", name: "Turquoise Bikini", body: "glam", bustShape: "contoured", skin: "#f5cba7", topStyle: "bikiniTop", topColor: "#1fb8c4", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "bikiniBottom", bottomColor: "#1fb8c4", shoesColor: "#edece6", hair: "highPonytail", hairColor: "#dec268", beard: "none", hat: "visor", hatColor: "#f0e8d5", glasses: "none", makeup: "soft" },
  { id: "bikini_vermelho", name: "Red Bikini", body: "glam", bustShape: "contoured", skin: "#e8b48a", topStyle: "bikiniTop", topColor: "#d92332", patternColor: "#f4cc4d", undershirtColor: "#f2f0e6", bottomStyle: "bikiniBottom", bottomColor: "#d92332", shoesColor: "#d9b468", hair: "sidePartLong", hairColor: "#18141c", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none", makeup: "glam", lipColor: "#c22233", earrings: true, necklace: true },
  { id: "bikini_lilas", name: "Lilac Bikini", body: "glam", bustShape: "contoured", skin: "#8d5636", topStyle: "bikiniTop", topColor: "#b48ce8", patternColor: "#f2f0e6", undershirtColor: "#f2f0e6", bottomStyle: "bikiniBottom", bottomColor: "#b48ce8", shoesColor: "#edece6", hair: "longWavy", hairColor: "#241f29", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "aviator", makeup: "soft", bowColor: "#b48ce8" },
  // --- Storyline leads: unique bodies tuned to assets/npcs/avatars/ portraits ---
  // Luana: long loose dark-brown waves, gold hoops, crimson open shirt, dark jeans.
  { id: "luana_caminos", name: "Luana Carrera", storyline: true, body: "glam", bustShape: "contoured", skin: "#d69a6c", topStyle: "openShirt", topColor: "#c22233", patternColor: "#c22233", undershirtColor: "#2f1a1e", bottomStyle: "pants", bottomColor: "#2f3a56", shoesColor: "#1d1f28", shoesStyle: "heels", hair: "longWavy", hairColor: "#3a2418", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none", makeup: "glam", lipColor: "#b84a52", earrings: true },
  // Jake: spiky dirty-blond hair, stubble, pink palm shirt over a white tank, jeans.
  { id: "jake_duval", name: "Jake Driftwood", storyline: true, body: "regular", skin: "#d69a6c", topStyle: "hawaiian", topColor: "#d96a9e", patternColor: "#9e3a68", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#3f618c", shoesColor: "#edece6", hair: "spiky", hairColor: "#7a5a34", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  // Redban: grey hair + full grey beard, wide straw hat, black hibiscus shirt, gold chain.
  { id: "redban", name: "Redban Sunburn", storyline: true, body: "regular", skin: "#b87a50", topStyle: "hawaiian", topColor: "#1d1f28", patternColor: "#f0644a", undershirtColor: "#1d1f28", bottomStyle: "pants", bottomColor: "#c9b18c", shoesColor: "#7d4f32", hair: "long", hairColor: "#9aa0a8", beard: "full", hat: "sunHat", hatColor: "#d9b468", glasses: "none", necklace: true },
  // --- Rest of the storyline cast: one unique preset per character, ---
  // --- config-matched to each portrait (hair/skin/outfit/accessories). ---
  // Carl: camo cap, scruffy beard, tie-dye tee.
  { id: "carl_hampton", name: "Carl Tinfoil", storyline: true, body: "regular", skin: "#e8b48a", topStyle: "hawaiian", topColor: "#3aa655", patternColor: "#f28b50", undershirtColor: "#3aa655", bottomStyle: "shorts", bottomColor: "#6b7a4f", shoesColor: "#7d4f32", hair: "parted", hairColor: "#5c3b24", beard: "full", hat: "cap", hatColor: "#5a6e46", glasses: "none" },
  // Bobby Coldchain: short black hair, goatee stubble, purple jacket, gold chains.
  { id: "bobby_ice", name: "Bobby Coldchain", storyline: true, body: "regular", skin: "#5e3824", topStyle: "jacket", topColor: "#6a2d91", patternColor: "#6a2d91", undershirtColor: "#1d1f28", bottomStyle: "pants", bottomColor: "#23252d", shoesColor: "#1d1f28", hair: "short", hairColor: "#14141c", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none", necklace: true },
  // Dre Kingpin: braids, shades, loud multicolor hoodie colors.
  { id: "dre_king", name: "Dre Kingpin", storyline: true, body: "regular", skin: "#8d5636", topStyle: "hawaiian", topColor: "#2b6fd4", patternColor: "#e83e9e", undershirtColor: "#f2c144", bottomStyle: "pants", bottomColor: "#2f3542", shoesColor: "#edece6", hair: "twinBraids", hairColor: "#241f29", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "sunglasses", necklace: true },
  // Bia Gloss: long black waves, pink sequin dress, glam makeup.
  { id: "bia_lux", name: "Bia Gloss", storyline: true, body: "glam", bustShape: "contoured", skin: "#e8b48a", topStyle: "dress", topColor: "#e85d9e", patternColor: "#f2c9dd", undershirtColor: "#e85d9e", bottomStyle: "miniSkirt", bottomColor: "#e85d9e", shoesColor: "#e85d9e", shoesStyle: "heels", hair: "longWavy", hairColor: "#18141c", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none", makeup: "glam", lipColor: "#d94a7a", earrings: true },
  // Roxie: caramel waves, teal dress, gold hoops + chain.
  { id: "roxie", name: "Roxie Glitter", storyline: true, body: "glam", bustShape: "contoured", skin: "#8d5636", topStyle: "dress", topColor: "#14919b", patternColor: "#0e6e75", undershirtColor: "#14919b", bottomStyle: "miniSkirt", bottomColor: "#0e6e75", shoesColor: "#d9b468", shoesStyle: "heels", hair: "longWavy", hairColor: "#6e3f1d", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none", makeup: "glam", lipColor: "#b84a52", earrings: true, necklace: true },
  // Raul Blaze: slicked black hair, stubble, black suit.
  { id: "raul_batista", name: "Raul Blaze", storyline: true, body: "regular", skin: "#e8b48a", topStyle: "jacket", topColor: "#191b22", patternColor: "#191b22", undershirtColor: "#23252d", bottomStyle: "pants", bottomColor: "#191b22", shoesColor: "#14141c", hair: "parted", hairColor: "#18141c", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  // Stephanie: dark ponytail, navy police uniform (no cap in portrait).
  { id: "stephanie", name: "Stephanie Miranda", storyline: true, body: "woman", bustShape: "contoured", skin: "#e8b48a", topStyle: "police", topColor: "#22304f", patternColor: "#f2c84b", undershirtColor: "#22304f", bottomStyle: "pants", bottomColor: "#1d2738", shoesColor: "#14141c", hair: "ponytail", hairColor: "#2a1c14", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  // Tony Verano: slicked grey-temple hair, teal hawaiian, gold chain, white pants.
  { id: "tony_verano", name: "Tony Verano", storyline: true, body: "regular", skin: "#e8b48a", topStyle: "hawaiian", topColor: "#177e89", patternColor: "#0f5a63", undershirtColor: "#177e89", bottomStyle: "pants", bottomColor: "#f2f0e6", shoesColor: "#7d4f32", hair: "parted", hairColor: "#4a4444", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none", necklace: true },
  // Catarina: side-part black waves, red dress with gold trim.
  { id: "catarina", name: "Catarina Veneno", storyline: true, body: "glam", bustShape: "contoured", skin: "#e8b48a", topStyle: "dress", topColor: "#a31621", patternColor: "#d9a441", undershirtColor: "#a31621", bottomStyle: "miniSkirt", bottomColor: "#a31621", shoesColor: "#7a0f18", shoesStyle: "heels", hair: "sidePartLong", hairColor: "#18141c", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none", makeup: "glam", lipColor: "#c22233", earrings: true, necklace: true },
  // Carlos Culdesac: short black hair, white tank, green bandana colors, jeans.
  { id: "carlos_johnson", name: "Carlos Culdesac", storyline: true, body: "regular", skin: "#8d5636", topStyle: "tank", topColor: "#f2f0e6", patternColor: "#2e7d46", undershirtColor: "#2e7d46", bottomStyle: "pants", bottomColor: "#3f618c", shoesColor: "#edece6", hair: "short", hairColor: "#14141c", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  // Nico Jetlag: messy dark hair, stubble, brown jacket.
  { id: "nico_belic", name: "Nico Jetlag", storyline: true, body: "regular", skin: "#e8b48a", topStyle: "jacket", topColor: "#6e4526", patternColor: "#6e4526", undershirtColor: "#3a3a3a", bottomStyle: "pants", bottomColor: "#2f3542", shoesColor: "#2c2f38", hair: "short", hairColor: "#3a2a1c", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  // Mike Midlife: parted brown hair, clean shaven, light blue polo, khakis.
  { id: "mike_townsend", name: "Mike Midlife", storyline: true, body: "regular", skin: "#f5cba7", topStyle: "openShirt", topColor: "#8fb8d8", patternColor: "#8fb8d8", undershirtColor: "#8fb8d8", bottomStyle: "pants", bottomColor: "#c9b18c", shoesColor: "#7d4f32", hair: "parted", hairColor: "#5c3b24", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  // Frank Foreclosure: short black hair, full beard, olive shirt, gold chain.
  { id: "frank_clinton", name: "Frank Foreclosure", storyline: true, body: "regular", skin: "#5e3824", topStyle: "openShirt", topColor: "#556b2f", patternColor: "#556b2f", undershirtColor: "#2f3542", bottomStyle: "pants", bottomColor: "#23252d", shoesColor: "#edece6", hair: "short", hairColor: "#14141c", beard: "full", hat: "none", hatColor: "#e3cf9d", glasses: "none", necklace: true },
  // Travis Hazmat: balding, stubble, dirty white tee.
  { id: "travis_philips", name: "Travis Hazmat", storyline: true, body: "regular", skin: "#f5cba7", topStyle: "tshirt", topColor: "#e8e2d4", patternColor: "#c9c2b2", undershirtColor: "#e8e2d4", bottomStyle: "pants", bottomColor: "#4a4a42", shoesColor: "#2c2f38", hair: "none", hairColor: "#3a2a1c", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  // Claudio Getaway: slicked black hair, clean, black leather jacket.
  { id: "claudio_speed", name: "Claudio Getaway", storyline: true, body: "regular", skin: "#e8b48a", topStyle: "jacket", topColor: "#23252d", patternColor: "#23252d", undershirtColor: "#14141c", bottomStyle: "pants", bottomColor: "#1d1f28", shoesColor: "#14141c", hair: "short", hairColor: "#14141c", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  // Lancelot Backstab: wavy dark hair, light stubble, pink suit, gold chain.
  { id: "lancelot_dance", name: "Lancelot Backstab", storyline: true, body: "regular", skin: "#b87a50", topStyle: "jacket", topColor: "#e8a0b8", patternColor: "#e8a0b8", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#e8a0b8", shoesColor: "#edece6", hair: "parted", hairColor: "#241f29", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none", necklace: true },
  // Ramon Bowling: heavy build, messy hair, orange/teal geometric shirt.
  { id: "ramon_belic", name: "Ramon Bowling", storyline: true, body: "heavy", skin: "#e8b48a", topStyle: "hawaiian", topColor: "#e8762d", patternColor: "#177e89", undershirtColor: "#e8762d", bottomStyle: "shorts", bottomColor: "#d8c49a", shoesColor: "#7d4f32", hair: "parted", hairColor: "#3a2418", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none" },
  // Lester Basement: receding hair, round glasses, green plaid shirt.
  { id: "lester_crust", name: "Lester Basement", storyline: true, body: "regular", skin: "#f5cba7", topStyle: "striped", topColor: "#3a7d44", patternColor: "#2c5f34", undershirtColor: "#3a7d44", bottomStyle: "pants", bottomColor: "#5a4a3a", shoesColor: "#2c2f38", hair: "parted", hairColor: "#6e5136", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "round" },
  // Lamarr Roast: short black hair, stubble, purple hoodie, gold chain.
  { id: "lamarr_davis", name: "Lamarr Roast", storyline: true, body: "regular", skin: "#5e3824", topStyle: "longsleeve", topColor: "#7b4fd0", patternColor: "#7b4fd0", undershirtColor: "#7b4fd0", bottomStyle: "pants", bottomColor: "#2f3542", shoesColor: "#edece6", hair: "short", hairColor: "#14141c", beard: "stubble", hat: "none", hatColor: "#e3cf9d", glasses: "none", necklace: true },
  // Big Vape Nimbus: heavy, bald, full beard, purple shirt, gold chain.
  { id: "big_vape", name: "Big Vape Nimbus", storyline: true, body: "heavy", skin: "#5e3824", topStyle: "openShirt", topColor: "#5b2a86", patternColor: "#5b2a86", undershirtColor: "#1d1f28", bottomStyle: "pants", bottomColor: "#23252d", shoesColor: "#1d1f28", hair: "none", hairColor: "#14141c", beard: "full", hat: "none", hatColor: "#e3cf9d", glasses: "none", necklace: true },
  // Ken Loophole: parted light-brown hair, round glasses, beige suit.
  { id: "ken_rosenburger", name: "Ken Loophole", storyline: true, body: "regular", skin: "#f5cba7", topStyle: "jacket", topColor: "#c9b18c", patternColor: "#c9b18c", undershirtColor: "#f2f0e6", bottomStyle: "pants", bottomColor: "#a08b68", shoesColor: "#7d4f32", hair: "parted", hairColor: "#7a5a34", beard: "none", hat: "none", hatColor: "#e3cf9d", glasses: "round" },
  { id: "bouncer_club", name: "Club Bouncer", body: "heavy", skin: "#5e3824", topStyle: "tshirt", topColor: "#282a30", patternColor: "#282a30", undershirtColor: "#282a30", bottomStyle: "pants", bottomColor: "#222832", shoesColor: "#161a20", hair: "none", hairColor: "#14141c", beard: "stubble", hat: "none", hatColor: "#303645", glasses: "sunglasses" },
];

// Extended looks remain out of the regular crowd, player and storyline rosters.
export const NPC_STUDIO_PRESETS = [
  ...NPC_PRESETS,
  ...CASINO_NPC_PRESETS,
  ...LANDMARK_NPC_PRESETS,
  { id: "firefighter", name: "Firefighter", body: "heavy", skin: "#b87a50", topStyle: "turnoutCoat", topColor: "#ad7841", patternColor: "#e2ed55", undershirtColor: "#353238", bottomStyle: "turnoutPants", bottomColor: "#a27446", shoesColor: "#292930", hair: "short", hairColor: "#382725", beard: "none", hat: "fireHelmet", hatColor: "#e4a521", glasses: "none" },
  { id: "fishnet_clubber", name: "Fishnet Clubber", body: "glam", bustShape: "contoured", skin: "#e8b48a",
    topStyle: "clubCorset", topColor: "#292331", patternColor: "#4af0d6", bottomStyle: "miniSkirt", bottomColor: "#23202e",
    stockings: "fishnet", shoesStyle: "platformBoots", shoesColor: "#2c2836",
    hair: "bob", hairColor: "#69429a", makeup: "glam", lipColor: "#b02f65", earrings: true, necklace: true },
  { id: "goth_baddie", name: "Goth Baddie", body: "glam", bustShape: "contoured", skin: "#f5cba7", topStyle: "laceDress", topColor: "#35283c", patternColor: "#171321", bottomStyle: "miniSkirt", bottomColor: "#35283c", stockings: "fishnet", shoesStyle: "thighHighBoots", shoesColor: "#24202e", hair: "sidePartLong", hairColor: "#181322", makeup: "glam", lipColor: "#3a183d", choker: true, earrings: true },
  { id: "y2k_party", name: "Y2K Party Girl", body: "glam", bustShape: "contoured", skin: "#e8b48a", topStyle: "halter", topColor: "#f3469d", patternColor: "#ffd2ed", bottomStyle: "flareJeans", bottomColor: "#6485b7", shoesStyle: "platformSandals", shoesColor: "#f66fb9", hair: "highPonytail", hairColor: "#b97949", makeup: "glam", lipColor: "#e66aaf", earrings: true, handbagColor: "#e980c8" },
  { id: "miami_glam", name: "Miami Glam", body: "glam", bustShape: "contoured", skin: "#d69a6c", topStyle: "leopardDress", topColor: "#d7a46b", patternColor: "#59362e", bottomStyle: "miniSkirt", bottomColor: "#d7a46b", shoesStyle: "heels", shoesColor: "#f054a5", hair: "longWavy", hairColor: "#f4d582", bigHair: true, makeup: "glam", lipColor: "#f057a6", earrings: true, necklace: true, handbagColor: "#ef57ac" },
  { id: "rave_girl", name: "Rave Girl", body: "glam", bustShape: "contoured", skin: "#8d5636", topStyle: "raveSuit", topColor: "#6242d9", patternColor: "#adf24b", bottomStyle: "cuteShorts", bottomColor: "#6242d9", shoesStyle: "platformBoots", shoesColor: "#3c2659", legWarmers: true, hair: "twinBraids", hairColor: "#2dd6d2", bowColor: "#ef51a4", makeup: "glam", lipColor: "#f055a7" },
  { id: "biker_babe", name: "Biker Babe", body: "woman", bustShape: "contoured", skin: "#b87a50", topStyle: "leatherVest", topColor: "#302d36", patternColor: "#dcb48a", undershirtColor: "#993b42", bottomStyle: "cuteShorts", bottomColor: "#497092", shoesStyle: "tallBoots", shoesColor: "#2c242a", hair: "long", hairColor: "#412b26", bandanaColor: "#ad383d", makeup: "soft", lipColor: "#933b49" },
  { id: "pool_party_diva", name: "Pool Party Diva", body: "glam", bustShape: "contoured", skin: "#d69a6c", topStyle: "bikiniTop", topColor: "#f46b96", patternColor: "#f5df75", bottomStyle: "sarong", bottomColor: "#65d8c8", shoesStyle: "wedges", shoesColor: "#d9b787", hair: "bun", hairColor: "#3b2630", glasses: "sunglasses", oversizedGlasses: true, earrings: true, makeup: "glam", lipColor: "#e65c84", handbagColor: "#66c7bf" },
  { id: "mango_cabana", name: "Mango Cabana", body: "glam", bustShape: "contoured", skin: "#714029",
    topStyle: "bikiniTop", topColor: "#ffac19", patternColor: "#ffe58b", bottomStyle: "sarong", bottomColor: "#e13e34",
    shoesStyle: "wedges", shoesColor: "#bb743c", hair: "bob", hairColor: "#281b22", hat: "sunHat", hatColor: "#f4d28c",
    glasses: "sunglasses", oversizedGlasses: true, makeup: "glam", lipColor: "#fa6547", earrings: true, handbagColor: "#ffac19" },
  { id: "lagoon_sprinter", name: "Lagoon Sprinter", body: "glam", bustShape: "contoured", skin: "#bb774e",
    topStyle: "bikiniTop", topColor: "#20e1cb", bottomStyle: "cuteShorts", bottomColor: "#23468e",
    shoesColor: "#f8fbec", hair: "highPonytail", hairColor: "#512625", hat: "visor", hatColor: "#ccf455", makeup: "soft" },
  { id: "orchid_tide", name: "Orchid Tide", body: "glam", bustShape: "contoured", skin: "#593528",
    topStyle: "bikiniTop", topColor: "#cf68ff", patternColor: "#ff9fce", bottomStyle: "sarong", bottomColor: "#531a88",
    shoesStyle: "platformSandals", shoesColor: "#ff9fce", hair: "afro", hairColor: "#241826", glasses: "round",
    earrings: true, necklace: true, makeup: "glam", lipColor: "#e54e91" },
  { id: "cherry_surf", name: "Cherry Surf", body: "glam", bustShape: "contoured", skin: "#f5cba7",
    topStyle: "bikiniTop", topColor: "#e12249", bottomStyle: "bikiniBottom", bottomColor: "#e12249",
    shoesStyle: "platformSandals", shoesColor: "#fff3df", hair: "twinBraids", hairColor: "#ab4627",
    hat: "bucketHat", hatColor: "#fff3df", makeup: "soft", lipColor: "#cc2649", handbagColor: "#278db6" },
  { id: "midnight_marina", name: "Midnight Marina", body: "glam", bustShape: "contoured", skin: "#de9f76",
    topStyle: "bikiniTop", topColor: "#242036", patternColor: "#ffca51", bottomStyle: "sarong", bottomColor: "#096857",
    shoesStyle: "wedges", shoesColor: "#242036", hair: "longWavy", hairColor: "#f6dfac", bigHair: true, glasses: "aviator",
    necklace: true, makeup: "glam", lipColor: "#b82b43", handbagColor: "#242036" },
];

export const NPC_PRESETS_BY_ID = Object.assign(Object.create(null), Object.fromEntries(
  NPC_STUDIO_PRESETS.map((p) => [p.id, p])
));

function makeRng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

export function normalizeNpcConfig(raw = {}) {
  const base = typeof raw === "string"
    ? (NPC_PRESETS_BY_ID[raw] || DEFAULT_NPC_CONFIG)
    : raw;

  const merged = { ...DEFAULT_NPC_CONFIG, ...base };
  if (!NPC_BODY_ORDER.includes(merged.body)) merged.body = "regular";
  if (!NPC_TOP_STYLES.includes(merged.topStyle)) merged.topStyle = "tshirt";
  if (!NPC_BOTTOM_STYLES.includes(merged.bottomStyle)) merged.bottomStyle = "shorts";
  if (!NPC_HAIRS.includes(merged.hair)) merged.hair = "short";
  if (!NPC_HATS.includes(merged.hat)) merged.hat = "none";
  if (!NPC_GLASSES.includes(merged.glasses)) merged.glasses = "none";
  if (!NPC_BEARDS.includes(merged.beard)) merged.beard = "none";
  return merged;
}

// Resolve only on rig creation. A finite set of colorways keeps cached paint
// bounded even as visitors respawn. The wire adds "town_" to local actor IDs.
export function beachPedestrianLook(presetId, actorId) {
  const styleIndex = BEACH_FASHION.indexOf(presetId);
  if (styleIndex < 0 || !actorId) return presetId;
  const preset = NPC_PRESETS_BY_ID[presetId];
  const key = String(actorId).replace(/^town_/, "") + "/" + presetId;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  const variant = (hash >>> 0) % 12;
  const rng = makeRng(Math.imul(variant + 1 + 12 * styleIndex, 0x9e3779b1));
  const topColor = pick(NPC_PALETTES.top, rng);
  const bottomColor = preset.bottomStyle === "bikiniBottom" ? topColor : pick(NPC_PALETTES.bottom, rng);
  return {
    ...preset, skin: RANDOM_SKIN_TONES[variant % RANDOM_SKIN_TONES.length],
    hairColor: pick(NPC_PALETTES.hair, rng), hatColor: pick(NPC_PALETTES.hat, rng),
    topColor, bottomColor, patternColor: topColor, shoesColor: pick(NPC_PALETTES.shoes, rng),
    handbagColor: preset.handbagColor ? (preset.handbagColor === preset.topColor ? topColor : bottomColor) : null,
  };
}

export function generateRandomNpcConfig(seed = Date.now()) {
  const rng = makeRng(seed);
  const body = pick(NPC_BODY_ORDER, rng);
  const skin = pick(RANDOM_SKIN_TONES, rng);
  const topStyle = pick(NPC_TOP_STYLES.filter((t) => !["hibiscus", "sunsetPalm", "cropTop", "bikiniTop", "sundress", "turnoutCoat", "clubCorset", "laceDress", "halter", "leopardDress", "raveSuit", "leatherVest"].includes(t)), rng);
  const topColor = topStyle === "police" ? "#3b5880" : pick(NPC_PALETTES.top, rng);
  let patternColor = pick(NPC_PALETTES.top, rng);
  if (patternColor === topColor) patternColor = "#f2f0e6";

  const bottomStyle = topStyle === "dress"
    ? "skirt"
    : (topStyle === "police" ? "pants" : pick(NPC_BOTTOM_STYLES.filter((b) => !["miniSkirt", "cuteShorts", "bikiniBottom", "turnoutPants", "flareJeans", "sarong"].includes(b)), rng));
  const bottomColor = topStyle === "dress"
    ? topColor
    : (topStyle === "police" ? "#283347" : pick(NPC_PALETTES.bottom, rng));

  const hairPool = body === "woman" || body === "glam"
    ? ["ponytail", "bun", "long", "bob", "afro", "short", "longWavy", "highPonytail", "sidePartLong", "twinBraids"]
    : NPC_HAIRS.filter((h) => !["longWavy", "highPonytail", "sidePartLong", "twinBraids"].includes(h));
  const hair = pick(hairPool, rng);
  const hairColor = pick(NPC_PALETTES.hair, rng);
  const beard = body === "woman" || body === "glam" ? "none" : (rng() < 0.42 ? pick(NPC_BEARDS.slice(1), rng) : "none");
  const hat = topStyle === "police"
    ? "policeCap"
    : (rng() < 0.48 ? pick(NPC_HATS.filter((h) => !["none", "policeCap", "fireHelmet"].includes(h)), rng) : "none");
  const hatColor = pick(NPC_PALETTES.hat, rng);
  const glasses = rng() < 0.38 ? pick(NPC_GLASSES.slice(1), rng) : "none";

  return normalizeNpcConfig({
    id: `seed_${seed >>> 0}`,
    name: `Seed #${(seed >>> 0) % 10000}`,
    body,
    skin,
    topStyle,
    topColor,
    patternColor,
    undershirtColor: rng() < 0.7 ? "#f2f0e6" : "#2f3542",
    bottomStyle,
    bottomColor,
    shoesColor: pick(NPC_PALETTES.shoes, rng),
    hair,
    hairColor,
    beard,
    hat,
    hatColor,
    glasses,
  });
}

/**
 * Formats a compact 1-line JSON config string (Grenzo style) for display/copying.
 */
export function serializeNpcOneLine(config) {
  const c = normalizeNpcConfig(config);
  const compact = {
    body: c.body,
    skin: c.skin,
    top: `${c.topStyle}:${c.topColor}`,
    ...(c.topStyle === "hawaiian" || c.topStyle === "striped" || c.topStyle === "turnoutCoat" || c.topStyle === "clubCorset" || ["laceDress","halter","leopardDress","raveSuit","leatherVest"].includes(c.topStyle) || ["turnoutPants","sarong"].includes(c.bottomStyle) ? { pat: c.patternColor } : {}),
    ...(c.topStyle === "hawaiian" || c.topStyle === "openShirt" || c.topStyle === "jacket" || c.topStyle === "turnoutCoat" ? { under: c.undershirtColor } : {}),
    bottom: `${c.bottomStyle}:${c.bottomColor}`,
    shoes: c.shoesColor,
    ...(["platformBoots","thighHighBoots","tallBoots","platformSandals","wedges"].includes(c.shoesStyle) ? { shoesStyle: c.shoesStyle } : {}),
    ...(c.stockings === "fishnet" ? { stockings: c.stockings } : {}),
    ...Object.fromEntries(["choker","bigHair","legWarmers","bandanaColor","oversizedGlasses","bustShape","formalTie","atelierDress","atelierPalette","clutchColor"].filter(k => c[k]).map(k => [k,c[k]])),
    hair: c.hair === "none" ? "none" : `${c.hair}:${c.hairColor}`,
    ...(c.beard !== "none" ? { beard: c.beard } : {}),
    ...(c.hat !== "none" ? { hat: `${c.hat}:${c.hatColor}` } : {}),
    ...(c.glasses !== "none" ? { glasses: c.glasses } : {}),
  };
  return JSON.stringify(compact);
}
