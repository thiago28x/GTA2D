import { BEACH_WALKERS } from "./beach-walkers.js";
import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import { npcArchetypeGroupForPreset, npcJobForActor } from "./npc-jobs.js";
import { WEAPONS_BY_ID } from "./weapons.js";

/**
 * Pure-JS overworld & interior social interaction rules.
 *
 * Differentiates two interaction modes for non-mission world NPCs:
 * 1. `menu_tree` — Sims-style radial menu for overworld & venue girls,
 *    with context-aware mood (`receptive` at bars/clubs/cinema/aquarium/
 *    bowling/beach vs `busy` while walking on a random street), per-NPC
 *    vibe/randomness, and relationship escalation (Chat/Jokes -> Flirt ->
 *    Bold Romance like Blow a kiss / Kiss).
 * 2. `short_text` — 1-tap short venue/profession banter for interior staff,
 *    venue regulars (e.g. Club Marea musicians, bowling attendants, aquarium
 *    guides, cinema staff), and street men (leaving room for future quests).
 *
 * Mission NPCs, active companions, and car pickups remain untouched.
 */

const FEMALE_GROUPS = new Set([
  "cute_girls",
  "hospitality_women",
  "wellness_women",
  "creative_women",
  "coastal_women",
  "senior_women",
]);

const STAFF_ROLES = new Set([
  "dj", "bartender", "staff", "musician", "saxophonist", "usher", "projectionist",
  "aquarist", "guide", "shark guide", "barista", "attendant", "clergy",
  "croupier", "cashier", "floor attendant", "dealer", "server", "waiter",
]);

const STAFF_PRESET_PREFIXES = ["casino_staff_"];
const STAFF_PRESETS = new Set([
  "landmark_dj_night", "landmark_club_host", "landmark_rose_barmaid",
  "landmark_jazz_band", "landmark_cinema_usher", "landmark_cinema_staff",
  "landmark_aquarist", "landmark_marine_guide", "landmark_shark_guide",
  "landmark_marea_sax", "landmark_marea_barista", "landmark_lane_host",
  "landmark_chapel_clergy", "landmark_chapel_gardener",
]);

const VENUE_BY_INTERIOR = Object.freeze({
  clubMarea: "club",
  badInfluence: "club",
  velvetHour: "club",
  midnightBar: "bar",
  neonBar: "bar",
  tikiBar: "bar",
  fishBar: "bar",
  matineeVice: "cinema",
  deepEndAquarium: "aquarium",
  tidalWaveMall: "aquarium",
  splitDecisionLanes: "bowling",
  luckyTideCasino: "casino",
  diner: "diner",
  gatorGals: "diner",
  donut: "diner",
  santaPalomaChapel: "chapel",
});

const VENUE_PATTERNS = [
  [/clubMarea|badInfluence|velvetHour|rh-club/i, "club"],
  [/midnightBar|neonBar|tikiBar|fishBar|rh-taproom|badCoconut|lastResort/i, "bar"],
  [/matineeVice|cinema|theater/i, "cinema"],
  [/deepEndAquarium|aquaParadise|aquarium|tidalWaveMall/i, "aquarium"],
  [/splitDecisionLanes|bowling/i, "bowling"],
  [/luckyTideCasino|casino/i, "casino"],
  [/diner|gatorGals|donut|cafe/i, "diner"],
];

function fnv1a(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededPickSubset(items, count, seed) {
  if (items.length <= count) return [...items];
  const pool = [...items];
  let s = (seed || 1) >>> 0;
  const out = [];
  while (out.length < count && pool.length) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const idx = s % pool.length;
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

export function venueKindFromTag(tag) {
  if (typeof tag !== "string" || !tag) return null;
  if (Object.hasOwn(VENUE_BY_INTERIOR, tag)) return VENUE_BY_INTERIOR[tag];
  for (const [pattern, venue] of VENUE_PATTERNS) {
    if (pattern.test(tag)) return venue;
  }
  return null;
}

export function isInteriorStaffActor(npc) {
  if (!npc) return false;
  if (npc.staff || npc.counter || npc.shopkeeper || npc.vendor) return true;
  if (typeof npc.role === "string" && STAFF_ROLES.has(npc.role.toLowerCase())) return true;
  const presetId = npc.presetId ?? npc.bodyPreset;
  if (typeof presetId === "string") {
    if (STAFF_PRESETS.has(presetId)) return true;
    if (STAFF_PRESET_PREFIXES.some((p) => presetId.startsWith(p))) return true;
  }
  return false;
}

export function isFemaleWorldNpc(npc) {
  const presetId = npc?.presetId ?? npc?.bodyPreset;
  if (!presetId) return false;
  const preset = NPC_PRESETS_BY_ID[presetId];
  if (preset?.storyline) return false;
  if (preset?.body === "glam" || preset?.body === "woman") return true;
  const group = npcArchetypeGroupForPreset(presetId);
  return FEMALE_GROUPS.has(group.id);
}

export function classifyWorldNpcInteraction(npc, { isActiveCompanion = false, isMissionNpc = false } = {}) {
  if (!npc || npc.dead) return "none";
  if (isMissionNpc || npc.missionStaged || npc.story) return "mission";
  const presetId = npc.presetId ?? npc.bodyPreset;
  if (NPC_PRESETS_BY_ID[presetId]?.storyline) return "mission";
  if (isActiveCompanion || npc.companion || npc.companionClaim) return "companion";
  if (isInteriorStaffActor(npc)) return "short_text";
  if (isFemaleWorldNpc(npc)) return "menu_tree";
  return "short_text";
}

export function worldSocialContext(npc, { interiorType = null, nearbyVenueType = null, isBeach = false } = {}) {
  const interiorVenue = venueKindFromTag(interiorType);
  if (interiorVenue) {
    return {
      mood: interiorVenue === "chapel" ? "busy" : "receptive",
      venue: interiorVenue,
      indoors: true,
    };
  }
  const nearVenue = venueKindFromTag(nearbyVenueType);
  if (nearVenue && nearVenue !== "chapel") {
    return { mood: "receptive", venue: nearVenue, indoors: false };
  }
  const presetId = npc?.presetId ?? npc?.bodyPreset;
  const onBeach = Boolean(
    isBeach ||
    npc?.routineId === "beach" ||
    BEACH_WALKERS.includes(presetId) ||
    (typeof npc?.pose === "string" && (npc.pose.includes("sunbathe") || npc.pose.includes("sunblock"))),
  );
  if (onBeach) {
    return { mood: "receptive", venue: "beach", indoors: false };
  }
  return { mood: "busy", venue: "street", indoors: false };
}

// --- Per-NPC vibe & encounter scaling ---

const SOCIAL_VIBES = Object.freeze(["bold", "playful", "chill", "guarded"]);

export function npcSocialVibe(npc) {
  const key = String(npc?.companionId ?? npc?.id ?? npc?.presetId ?? "npc").replace(/^town_/, "");
  return SOCIAL_VIBES[fnv1a(key + "|vibe") % SOCIAL_VIBES.length];
}

/**
 * Romance escalation stage for a given NPC encounter:
 * - 0: Cold / opening (chat, jokes, silly first — no bold romance yet)
 * - 1: Warmed up (light flirting unlocked: compliments, pickup line, wink)
 * - 2: Vibing (bold romance unlocked: blow a kiss, kiss, whisper, ask for number)
 */
export function romanceStageFor(npc, context, encounterState = null) {
  const warmth = Number(encounterState?.warmth ?? 0);
  const vibe = npcSocialVibe(npc);
  const receptive = context?.mood === "receptive";
  if (vibe === "bold") {
    if (warmth >= (receptive ? 1.5 : 2.5)) return 2;
    if (receptive || warmth >= 1) return 1;
    return 0;
  }
  if (vibe === "playful") {
    if (warmth >= (receptive ? 2 : 3)) return 2;
    if (warmth >= 1) return 1;
    return 0;
  }
  if (vibe === "guarded") {
    if (warmth >= (receptive ? 3.5 : 4.5)) return 2;
    if (warmth >= 2) return 1;
    return 0;
  }
  // chill (default)
  if (warmth >= (receptive ? 2.5 : 3.5)) return 2;
  if (warmth >= 1) return 1;
  return 0;
}

export function createWorldSocialMemory({ maxEntries = 120 } = {}) {
  const map = new Map();
  function keyFor(npc) {
    return String(npc?.companionId ?? npc?.id ?? "").replace(/^town_/, "");
  }
  return {
    get(npc) {
      const k = keyFor(npc);
      return k ? (map.get(k) ?? { warmth: 0, interactions: 0, positives: 0, gotNumber: false, lastLine: null }) : { warmth: 0, interactions: 0, positives: 0, gotNumber: false, lastLine: null };
    },
    record(npc, { delta = 0, positive = false, gotNumber = false, line = null } = {}) {
      const k = keyFor(npc);
      if (!k) return { warmth: 0, interactions: 0, positives: 0, gotNumber: false, lastLine: line };
      const prev = map.get(k) ?? { warmth: 0, interactions: 0, positives: 0, gotNumber: false, lastLine: null };
      const next = {
        warmth: Math.max(0, Math.min(6, prev.warmth + delta)),
        interactions: prev.interactions + 1,
        positives: prev.positives + (positive ? 1 : 0),
        gotNumber: prev.gotNumber || Boolean(gotNumber),
        lastLine: line ?? prev.lastLine,
      };
      map.delete(k);
      map.set(k, next);
      if (map.size > maxEntries) {
        const oldest = map.keys().next().value;
        map.delete(oldest);
      }
      return next;
    },
    clear() { map.clear(); },
  };
}

// --- Localized UI labels for the expanded radial menu tree ---

export const WORLD_SOCIAL_UI_COPY = Object.freeze({
  // Branches
  ws_chat: ["Chat", "Conversar", "Charlar", "Chiacchiera"],
  ws_joke: ["Jokes", "Piadas", "Chistes", "Scherzi"],
  ws_silly: ["Be silly", "Fazer graça", "Hacer tonterías", "Fai lo scemo"],
  ws_flirt: ["Romance", "Romance", "Romance", "Romantico"],

  // Chat options (blue)
  ws_chat_job: ["Ask what she does", "Perguntar o que ela faz", "Preguntar a qué se dedica", "Chiedi cosa fa"],
  ws_chat_venue: ["Talk about this place", "Falar sobre este lugar", "Hablar de este lugar", "Parla di questo posto"],
  ws_chat_day: ["Ask about her day", "Perguntar do dia dela", "Preguntar por su día", "Chiedi della sua giornata"],
  ws_chat_style: ["Compliment her style", "Elogiar o estilo dela", "Elogiar su estilo", "Complimenta il suo stile"],
  ws_chat_tips: ["Ask for local tips", "Pedir dicas da ilha", "Pedir consejos locales", "Chiedi consigli locali"],
  ws_chat_gossip: ["Island gossip", "Fofoca da ilha", "Chismes de la isla", "Pettegolezzi dell'isola"],
  ws_chat_music: ["Talk about music", "Falar sobre música", "Hablar de música", "Parla di musica"],

  // Joke & tease options (green)
  ws_joke_bad: ["Tell a bad joke", "Contar piada ruim", "Contar un chiste malo", "Racconta una freddura"],
  ws_joke_smart: ["Tell a smart joke", "Contar piada inteligente", "Contar un chiste ingenioso", "Battuta intelligente"],
  ws_joke_dark: ["Tell a dark joke", "Contar piada ácida", "Contar un chiste negro", "Battuta pungente"],
  ws_joke_island: ["Tell an island joke", "Piada da ilha", "Chiste de la isla", "Battuta sull'isola"],
  ws_joke_roast: ["Playful roast", "Zoada leve", "Broma picante", "Prendila in giro"],
  ws_joke_face: ["Make a funny face", "Fazer careta", "Hacer una mueca", "Fai una smorfia"],
  ws_joke_high_five: ["High five", "Toca aqui", "Choca esos cinco", "Dai il cinque"],

  // Silly options (purple/teal)
  ws_silly_robot: ["Do the robot", "Dançar como robô", "Bailar como robot", "Balla come un robot"],
  ws_silly_guitar: ["Air guitar", "Guitarra imaginária", "Guitarra imaginaria", "Chitarra immaginaria"],
  ws_silly_flex: ["Flex", "Mostrar os músculos", "Sacar músculo", "Mostra i muscoli"],
  ws_silly_bow: ["Dramatic bow", "Reverência dramática", "Reverencia teatral", "Inchino teatrale"],
  ws_silly_tantrum: ["Fake tantrum", "Fingir birra", "Fingir rabieta", "Fingi un capriccio"],
  ws_silly_victory: ["Victory jump", "Pulo de vitória", "Salto de victoria", "Salto di vittoria"],
  ws_silly_pose: ["Strike a pose", "Fazer pose", "Hacer una pose", "Mettiti in posa"],

  // Romance options (pink — scales up!)
  ws_flirt_compliment: ["Give a compliment", "Fazer um elogio", "Hacer un cumplido", "Fai un complimento"],
  ws_flirt_pickup: ["Cheesy pickup line", "Cantada brega", "Piropo cursi", "Battuta sdolcinata"],
  ws_flirt_smooth: ["Smooth line", "Cantada suave", "Frase seductora", "Frase galante"],
  ws_flirt_wink: ["Flirty wink", "Piscadinha", "Guiño coqueto", "Occhiolino"],
  ws_flirt_blow_kiss: ["Blow a kiss", "Mandar um beijo", "Lanzar un beso", "Manda un bacio"],
  ws_flirt_kiss: ["Kiss", "Beijar", "Besar", "Bacia"],
  ws_flirt_whisper: ["Whisper something sweet", "Sussurrar algo doce", "Susurrar algo dulce", "Sussurra qualcosa di dolce"],
  ws_flirt_number: ["Ask for her number", "Pedir o número dela", "Pedir su número", "Chiedi il suo numero"],

  // Relationship status badges & feedback pills
  rel_stranger: ["Stranger", "Desconhecida", "Desconocida", "Sconosciuta"],
  rel_acquaintance: ["Acquaintance", "Conhecida", "Conocida", "Conoscente"],
  rel_fling: ["Fling", "Ficante", "Aventura", "Flirt"],
  rel_dating: ["Dating", "Namorando", "Saliendo", "Insieme"],
  rel_exclusive: ["Serious / Exclusive", "Sério / Exclusivo", "Serio / Exclusivo", "Relazione seria"],
  ws_charisma_xp: ["+10 Charisma XP", "+10 XP de Carisma", "+10 XP de Carisma", "+10 XP Carisma"],
  ws_contact_added: ["Added to Phone → Waifus!", "Adicionada em Celular → Waifus!", "¡Añadida a Teléfono → Waifus!", "Aggiunta a Telefono → Waifus!"],
});

const EXTRA_CHAT_POOL = ["chat_day", "chat_style", "chat_tips", "chat_gossip", "chat_music"];
const JOKE_POOL = ["joke_bad", "joke_smart", "joke_dark", "joke_island", "joke_roast", "joke_face", "joke_high_five"];
const SILLY_POOL = ["silly_robot", "silly_guitar", "silly_flex", "silly_bow", "silly_tantrum", "silly_victory", "silly_pose"];
const LIGHT_FLIRT_POOL = ["flirt_compliment", "flirt_pickup", "flirt_smooth", "flirt_wink"];
const BOLD_ROMANCE_POOL = ["flirt_blow_kiss", "flirt_kiss", "flirt_whisper", "flirt_number"];

export function worldSocialInteractionTree(context, label, { npc = null, state = null } = {}) {
  const venue = context?.venue ?? "street";
  const vibe = npcSocialVibe(npc);
  const stage = romanceStageFor(npc, context, state);
  const baseSeed = fnv1a(String(npc?.companionId ?? npc?.id ?? npc?.presetId ?? "npc").replace(/^town_/, ""));
  const turnSalt = Math.floor((state?.interactions ?? 0) / 2);

  const leaf = (value, category) => ({
    id: "ws_" + value,
    label: label("ws_" + value),
    action: "world_social",
    value,
    category,
  });

  // 1. Chat (always available; job + optional venue + 2–3 varied topics)
  const chatChildren = [leaf("chat_job", "chat")];
  if (venue !== "street") chatChildren.push(leaf("chat_venue", "chat"));
  const extraChats = seededPickSubset(EXTRA_CHAT_POOL, venue === "street" ? 3 : 2, baseSeed ^ (turnSalt * 31 + 7));
  for (const v of extraChats) chatChildren.push(leaf(v, "chat"));

  // 2. Jokes (always available; 4 varied picks from 7-option pool)
  const jokeCount = vibe === "playful" ? 5 : 4;
  const jokeChildren = seededPickSubset(JOKE_POOL, jokeCount, baseSeed ^ (turnSalt * 53 + 19))
    .map((v) => leaf(v, "joke"));

  // 3. Be Silly (available for non-guarded right away, or after 1 interaction for guarded)
  const branches = [
    { id: "ws_chat", label: label("ws_chat"), category: "chat", children: chatChildren },
    { id: "ws_joke", label: label("ws_joke"), category: "joke", children: jokeChildren },
  ];

  if (vibe !== "guarded" || (state?.interactions ?? 0) >= 1) {
    const sillyCount = vibe === "playful" ? 5 : 4;
    const sillyChildren = seededPickSubset(SILLY_POOL, sillyCount, baseSeed ^ (turnSalt * 71 + 41))
      .map((v) => leaf(v, "silly"));
    branches.push({ id: "ws_silly", label: label("ws_silly"), category: "silly", children: sillyChildren });
  }

  // 4. Romance (scales with warmth & vibe! No blow-a-kiss/kiss at Stage 0 or Stage 1!)
  if (stage >= 1) {
    const romanceChildren = [];
    if (stage === 1) {
      const picks = seededPickSubset(LIGHT_FLIRT_POOL, 3, baseSeed ^ (turnSalt * 97 + 13));
      for (const v of picks) romanceChildren.push(leaf(v, "romance"));
    } else {
      const lightPicks = seededPickSubset(LIGHT_FLIRT_POOL, 2, baseSeed ^ (turnSalt * 97 + 13));
      const boldOthers = seededPickSubset(
        BOLD_ROMANCE_POOL.filter((v) => v !== "flirt_number"),
        2,
        baseSeed ^ (turnSalt * 113 + 29),
      );
      // Always guarantee "Ask for her number" is available at Stage 2 (3-6 positives)
      // unless she already gave it to the player.
      const boldPicks = state?.gotNumber ? boldOthers : [...boldOthers, "flirt_number"];
      for (const v of [...lightPicks, ...boldPicks]) romanceChildren.push(leaf(v, "romance"));
    }
    branches.push({ id: "ws_flirt", label: label("ws_flirt"), category: "romance", children: romanceChildren });
  }

  return branches;
}

// --- Profession-flavored chat lines for menu-tree girls ---

const GIRL_JOB_LINES = Object.freeze({
  influencer: {
    receptive: [
      "I'm an influencer. Stand to my left, you're great lighting.",
      "Content creator! Smile — you might accidentally make my story.",
    ],
    busy: [
      "Step left, you're blocking my golden hour and my sidewalk.",
      "I'm filming a walking vlog, not taking street interviews.",
    ],
  },
  nurse: {
    receptive: [
      "ER nurse. Buy me a drink and I'll forget my 12-hour shift.",
      "Nurse! Yes, your pulse is fine. Probably.",
    ],
    busy: [
      "Just got off a 12-hour shift. Don't ask me to look at a rash.",
      "Nurse on my way home. Please don't become my next patient.",
    ],
  },
  hair_stylist: {
    receptive: [
      "Hair stylist. Sit still, I'm already mentally fixing your haircut.",
      "I do hair! Come by the salon and I'll give you main-character volume.",
    ],
    busy: [
      "Hair stylist, running late. Honey, who cut your hair? Don't answer.",
      "No free sidewalk consultations, sweetie. Book an appointment.",
    ],
  },
  nail_tech: {
    receptive: [
      "Nail tech. Careful, these claws are fresh and expensive.",
      "I do nails all day — tonight I'm strictly holding cold drinks.",
    ],
    busy: [
      "Nail tech on the clock. Don't make me chip a set rushing past you.",
      "Busy day at the salon, babe. Keep it moving.",
    ],
  },
  fashion_stylist: {
    receptive: [
      "Fashion stylist. Bold outfit choice — I kind of respect it.",
      "I style shoots around Vice Key. You've got potential, honestly.",
    ],
    busy: [
      "Fashion stylist. No offense, I don't have time to fix that look today.",
      "Running to a fitting. Love the confidence though.",
    ],
  },
  event_promoter: {
    receptive: [
      "Event promoter! Stick around, I know where the real afterparty is.",
      "I run VIP lists. Impress me and you won't wait in line.",
    ],
    busy: [
      "Promoting three parties tonight. Catch me at the club, not the curb.",
      "I'm on the phone with a DJ in my head. Later!",
    ],
  },
  model: {
    receptive: [
      "Model. Relax, I don't charge for eye contact after sunset.",
      "Just wrapped a beach shoot. Finally off my heels — mostly.",
    ],
    busy: [
      "Late for a casting. No autographs on the sidewalk.",
      "Off duty, no cameras, no small talk.",
    ],
  },
  boutique_owner: {
    receptive: [
      "I own a little boutique near the strip. Come spend recklessly.",
      "Boutique owner! Everything looks better after two drinks, trust me.",
    ],
    busy: [
      "Heading to open my boutique. Window shopping only if you're fast.",
      "Inventory day. Ask me again when I'm not carrying mental spreadsheets.",
    ],
  },
  bartender: {
    receptive: [
      "Bartender off shift. Tonight somebody else pours my drink.",
      "I mix drinks all week. You look like a double rum and bad ideas.",
    ],
    busy: [
      "Heading to my bar shift. Save the charm for the tip jar.",
      "If you're not ordering a drink, let me pass, hun.",
    ],
  },
  barista: {
    receptive: [
      "Barista! Yes, I judge people by their coffee order. What's yours?",
      "I pull espresso shots all morning — now I'm finally wide awake.",
    ],
    busy: [
      "Running on three espressos and zero patience right now.",
      "Ask me at the counter, I'm on a caffeine errand.",
    ],
  },
  server: {
    receptive: [
      "Waitress off the clock! Nobody ask me for extra napkins tonight.",
      "I serve tables all day. Feels nice being the one relaxing.",
    ],
    busy: [
      "My feet hurt from a double shift. Let a girl walk.",
      "Section's closed, honey. Catch me at the diner.",
    ],
  },
  hostess: {
    receptive: [
      "Hostess! Good news — you don't need a reservation to talk to me.",
      "I seat VIPs all night. You've got front-table energy.",
    ],
    busy: [
      "Table for one? Keep walking, I'm off the podium.",
      "Rushing to my shift, sorry!",
    ],
  },
  fitness_coach: {
    receptive: [
      "Fitness coach. You look like you skip leg day, but I'll let it slide.",
      "Personal trainer! Careful, I might turn this hangout into cardio.",
    ],
    busy: [
      "Between clients! Keep your heart rate up and the sidewalk clear.",
      "No stopping mid-stride, I'm tracking my steps.",
    ],
  },
  spa_therapist: {
    receptive: [
      "Spa therapist. Your shoulders look tense — rough week on the island?",
      "I spend all day keeping people zen. Tonight I want some chaos.",
    ],
    busy: [
      "Protecting my peace on this walk. Namaste, goodbye.",
      "Late for a spa appointment. Breathe in, step aside.",
    ],
  },
  artist: {
    receptive: [
      "Artist! Don't move — the neon light hits your face just right.",
      "I paint coastal scenes. You look like a fun distraction.",
    ],
    busy: [
      "Chasing the sunset before the colors change. Talk later!",
      "Art brain is full right now, sorry!",
    ],
  },
  photographer: {
    receptive: [
      "Photographer. Act natural — no, not like that, that's hilarious.",
      "I shoot nightlife and surf. You've got a good angle.",
    ],
    busy: [
      "Losing the light! Catch me when my lens cap is on.",
      "On my way to a shoot, can't stop.",
    ],
  },
  tattoo_artist: {
    receptive: [
      "Tattoo artist. Tell me your worst impulsive idea and I'll ink it.",
      "I ink palms, sharks, and bad decisions. What's yours?",
    ],
    busy: [
      "Got a client in the chair in ten. Walk with me or don't.",
      "No free sketches on the street, tough guy.",
    ],
  },
  charter_crew: {
    receptive: [
      "Charter crew! I know every cove where the radio cuts out.",
      "I work the boats all day. Solid ground feels weirdly calm.",
    ],
    busy: [
      "Boat leaves on the tide, not on your schedule.",
      "Hauling gear to the dock. Catch me at the marina!",
    ],
  },
  dive_instructor: {
    receptive: [
      "Dive instructor. Ever seen a hammerhead up close? Better than coffee.",
      "I teach scuba on the reef. You look like you can hold your breath.",
    ],
    busy: [
      "Tanks to fill, tides to beat. Maybe after sunset!",
      "Walking off nitrogen, can't chat right now.",
    ],
  },
  tour_guide: {
    receptive: [
      "Tour guide! Want the tourist version of this island or the real one?",
      "I show visitors around all day. Locals are way more fun.",
    ],
    busy: [
      "Lost half my tour group already — can't stop!",
      "Tour starts in five, ask me later!",
    ],
  },
  retiree: {
    receptive: [
      "Retired and loving it, dear. I know better gossip than anyone here.",
      "Retired! Still outlasting half the kids on this dance floor.",
    ],
    busy: [
      "Retired doesn't mean slow, dear. Bingo starts in ten.",
      "Lovely to see you, sweetie, but I've got errands.",
    ],
  },
  baker: {
    receptive: [
      "Baker! Yes, I smell like vanilla and yes, that's unfair.",
      "I wake up at four to bake. Tonight I'm staying out late anyway.",
    ],
    busy: [
      "Dough's rising at home, can't stop to chat!",
      "Picking up sugar and butter, excuse me dear.",
    ],
  },
});

const EXTRA_CHAT_LINES = Object.freeze({
  chat_day: {
    receptive: [
      "Way better now that I'm off the clock. How's yours?",
      "Honestly? Sunshine, good music, zero complaints.",
    ],
    busy: [
      "Busy! Ask me again when the sun goes down.",
      "Long day, short patience. No offense!",
    ],
  },
  chat_style: {
    receptive: [
      "Oh, thank you! You actually noticed — rare around here.",
      "I threw this on in five minutes. Okay, maybe thirty.",
    ],
    busy: [
      "Thanks! Good eye, even while I'm power-walking.",
      "Appreciate it — still gotta run though!",
    ],
  },
  chat_tips: {
    receptive: [
      "Skip the tourist traps — hit Club Marea late or the pier at sunset.",
      "Best milkshakes are at Seagrape Diner. Don't tell everyone.",
    ],
    busy: [
      "Tip one: don't park in front of the marina. Tip two: let me pass.",
      "Check the boardwalk after dark, that's all I've got time for!",
    ],
  },
  chat_gossip: {
    receptive: [
      "Okay, don't repeat this, but half the yachts at the marina never leave port.",
      "I heard somebody tried to race a jet ski on a moped yesterday. Classic Vice Key.",
    ],
    busy: [
      "I have elite gossip, zero time to spill it on this sidewalk.",
      "Catch me over a drink and I'll tell you everything.",
    ],
  },
  chat_music: {
    receptive: [
      "Give me synthwave on the coast or live sax at Club Marea. Instant mood.",
      "If the bass doesn't rattle the car mirrors, turn it up.",
    ],
    busy: [
      "I've got a playlist stuck in my head right now, don't break my rhythm!",
      "Ask the DJ at Bad Influence, I'm on errands!",
    ],
  },
});

// --- Venue-flavored chat lines for menu-tree girls ---

const GIRL_VENUE_LINES = Object.freeze({
  club: [
    "This bass is shaking my whole drink and I love it.",
    "Club Marea has the best vibe on the island after dark.",
    "Wait for the sax solo — everybody loses their mind.",
  ],
  bar: [
    "Best cold drinks on the coast. Stick around for another round.",
    "This bar is half locals, half bad decisions. Perfect mix.",
    "Bartender pours heavy if you're nice. Take notes.",
  ],
  cinema: [
    "Shh — if you spoil the ending I'm throwing popcorn at you.",
    "Best AC on the island, plus giant buttered popcorn. Easy win.",
    "I'm mostly here for the trailers and the drama.",
  ],
  aquarium: [
    "Those jellyfish are hypnotizing. I could watch them for hours.",
    "Did you see the hammerhead? Way less scary than my ex.",
    "Honestly, an aquarium is a top-tier hangout spot.",
  ],
  bowling: [
    "Fair warning: I bowl strictly for snacks and trash talk.",
    "If you throw a gutter ball right now I'm pretending I don't know you.",
    "Retro bowling shoes are a crime, yet here we are.",
  ],
  casino: [
    "Feeling lucky tonight, or just here to look expensive?",
    "The slot chimes are dangerously hypnotic in here.",
    "Rule one: never bet rent money. Rule two: have fun.",
  ],
  diner: [
    "Late-night fries and milkshakes fix literally everything.",
    "This booth has heard more island secrets than the police.",
    "Pie first, sensible decisions later.",
  ],
  beach: [
    "Ocean breeze, warm sand, zero alarms. Never leaving.",
    "The water's perfect today. Race you to the pier?",
    "Watch out for the seagulls — they have zero respect.",
  ],
});

// --- Short-text lines for Interior Staff & Venue Regulars (NO menu tree) ---

const INTERIOR_STAFF_LINES = Object.freeze({
  clubMarea: {
    saxophonist: [
      "Give the sax a little room — the reed's finally warmed up.",
      "Play it slow at sunset, turn up the swing after midnight.",
      "Half the crowd comes for the cafecito, the rest stay for the horn.",
    ],
    musician: [
      "That bassline's been echoing off the bay since the eighties.",
      "Wait till the next chorus — the whole room claps on two and four.",
      "Good music keeps the domino table from flipping over.",
    ],
    barista: [
      "Double cafecito keeps you dancing till sunrise.",
      "Strong coffee, cold limes, loud band — that's Club Marea.",
    ],
    default: [
      "Grab a seat by the stage before the next set kicks in.",
      "Domino tiles are flying tonight. Watch your elbows.",
    ],
  },
  velvetHour: {
    musician: [
      "Smooth brass, low lights — this room practically plays itself.",
      "We take requests, as long as they've got a little soul.",
    ],
    default: [
      "Take it slow tonight. The band's just getting into the groove.",
      "Best acoustics on the whole strip right here.",
    ],
  },
  badInfluence: {
    dj: [
      "Hands up! Dropping the heavy bassline in thirty seconds.",
      "No requests unless it's faster than 128 BPM.",
    ],
    default: [
      "Neon's humming and the floor's packed. Enjoy the night.",
      "Hydrate between tracks, friend.",
    ],
  },
  splitDecisionLanes: {
    attendant: [
      "Lanes are freshly oiled — don't blame me for gutter balls.",
      "Bowling shoes up front, ego check at the foul line.",
      "Someone just bowled a 210 on lane three. Think you can beat it?",
    ],
    default: [
      "Keep your eye on the arrows, not the pins.",
      "Strike or spare, the arcade's waiting right behind you.",
    ],
  },
  deepEndAquarium: {
    aquarist: [
      "The reef fish recognize the feeding bucket before they recognize me.",
      "Keep the flash off by the jellies — they like the blue glow.",
      "See the little clownfish? Fiercest landlord in the whole tank.",
    ],
    "shark guide": [
      "That hammerhead cruises the glass every two minutes like clockwork.",
      "Sandbar sharks look tough, but they're basically lazy ocean patrols.",
    ],
    guide: [
      "Take your time along the reef tunnel — there's always a ray hiding.",
      "Kids love the sharks, adults always get stuck staring at the jellies.",
    ],
    default: [
      "Coolest air conditioning and coolest fish on the coast.",
      "Watch the shadows overhead — the big rays glide right past.",
    ],
  },
  tidalWaveMall: {
    aquarist: [
      "The mall tank takes a full crew to keep sparkling clean.",
      "Shoppers stop for two minutes and stay twenty watching the reef.",
    ],
    "shark guide": [
      "Our sharks get better foot traffic than half the boutiques.",
      "Watch the glass turn — the big one loves showing off.",
    ],
    default: [
      "Reef views, cold drinks, and zero sunburn in here.",
      "Best place on the island to cool off between drives.",
    ],
  },
  matineeVice: {
    projectionist: [
      "Thirty-five millimeter reel's still humming. Digital can't beat that grain.",
      "Don't tell anyone, I splice in an extra retro trailer every Friday.",
    ],
    usher: [
      "Popcorn's hot, butter's real, aisle seats go fast.",
      "Keep phones dim once the curtain pulls back, friend.",
    ],
    default: [
      "Nothing beats a dark theater and a loud soundtrack.",
      "Matinee crowd's always the friendliest.",
    ],
  },
  santaPalomaChapel: {
    clergy: [
      "Peace to you, traveler. Even Vice Key needs a quiet corner.",
      "Light a candle if you've got something heavy on your mind.",
    ],
    default: [
      "Quiet in here, isn't it? Take a breather.",
      "Fresh flowers by the alcove every morning.",
    ],
  },
});

// --- Short-text lines for Street Men (profession-flavored, future side-quest hook) ---

const STREET_MAN_JOB_LINES = Object.freeze({
  dock_worker: [
    "Crates never stop coming in. Marina's packed today.",
    "Watch the pallets, friend. Half this cargo's worth more than my truck.",
    "Sunrise shift at the docks builds character and sore shoulders.",
  ],
  fisherman: [
    "Tide's turning — snapper should start biting off the pier soon.",
    "Best catch of the week slipped my line. Classic.",
    "Salt air beats sitting in an office every single day.",
  ],
  charter_crew: [
    "Just scrubbed the deck. Tourists love boats until the swell hits.",
    "Weather's clean offshore today. Smooth sailing.",
  ],
  mechanic: [
    "Your engine's got a tiny rattle — bring it by before it gets expensive.",
    "Fixed a jet ski with wire and stubbornness this morning. Runs great.",
    "Give me a clean V8 over a fancy dashboard any day.",
  ],
  handyman: [
    "Half the shutters on this island are held together by my toolbox.",
    "Need something patched up? I've got tape, bolts, and bad advice.",
  ],
  delivery_courier: [
    "Rain, shine, or traffic — packages still gotta land.",
    "I know every shortcut on Vice Key by heart.",
  ],
  pawn_broker: [
    "Everything's got a price, friend. Even a good story.",
    "You wouldn't believe what folks try to pawn after payday.",
  ],
  security: [
    "Keep it chill out here and we'll get along fine.",
    "Long shift tonight. Eyes open, drama outside.",
  ],
  chef: [
    "Fresh catch hit the grill an hour ago. Smell that?",
    "Secret to island cooking? Garlic, lime, and zero hesitation.",
  ],
  surf_instructor: [
    "Clean swell rolling in today, bro. Great day to paddle out.",
    "Rule one of surfing: laugh when you wipe out.",
  ],
  dive_instructor: [
    "Visibility on the reef is crystal clear this morning.",
    "Saw a sea turtle the size of a coffee table out by the buoy.",
  ],
  lifeguard: [
    "Keep an eye on the flags — rip current's sneaky near the point.",
    "Sunscreen, water, shade. Repeat after me.",
  ],
  tour_guide: [
    "Best view on the island is right down by the lookout.",
    "Locals know the real spots aren't on the brochure.",
  ],
  fitness_coach: [
    "Ten thousand steps before noon — no excuses out here.",
    "Hydrate, stretch, keep moving.",
  ],
  dj: [
    "Testing a new synth loop for tonight's set. Wait till you hear it.",
    "Follow the bass after dark — that's where the island wakes up.",
  ],
  musician: [
    "Strings hate salt air, but the boardwalk crowd makes it worth it.",
    "Got a gig later if the amp decides to cooperate.",
  ],
  club_promoter: [
    "Big night on the strip tonight. Dress sharp.",
    "Everybody's heading to the neon district after sunset.",
  ],
  bartender: [
    "Ice machine's finally fixed. Tonight's gonna be smooth.",
    "If you want a good recommendation, ask me behind the bar.",
  ],
  barista: [
    "Cold brew's the only thing keeping this block upright.",
    "Double shot or nothing in this humidity.",
  ],
  photographer: [
    "Wait till golden hour — the whole bay turns pink.",
    "Best candid shots happen when nobody notices the camera.",
  ],
  tattoo_artist: [
    "Clean lines and bold ink — that's how you spot good work.",
    "Thinking about a palm tree or a classic anchor?",
  ],
  real_estate_agent: [
    "Waterfront prices went up again while we were talking.",
    "Looking for a place with a garage? Island market's hot.",
  ],
  business_exec: [
    "Supposed to be on vacation and I'm still checking my phone.",
    "This island has serious potential. And dangerous cocktails.",
  ],
  small_business_owner: [
    "Running your own shop on the coast beats mainland traffic.",
    "Foot traffic's good today — can't complain.",
  ],
  tourist: [
    "Back home it's freezing. I might accidentally miss my flight.",
    "Already took three hundred photos and it's only noon.",
  ],
  police_officer: [
    "Keep it under the speed limit and out of trouble, citizen.",
    "Quiet patrol so far. Let's keep it that way.",
  ],
  firefighter: [
    "Hydrants clear, gear checked. Stay safe out there.",
    "Grill safely, folks — palm trees burn faster than you think.",
  ],
  casino_staff: [
    "Tables are open inside. Play smart.",
    "House luck comes and goes — enjoy the atmosphere.",
  ],
  venue_staff: [
    "Welcome in! Let us know if you need anything.",
    "Busy crowd today, good energy all around.",
  ],
});

function pickLine(list, rng = Math.random, lastLine = null) {
  if (!Array.isArray(list) || !list.length) return null;
  let line = list[Math.floor(rng() * list.length)];
  if (list.length > 1 && line === lastLine) {
    line = list[(list.indexOf(line) + 1) % list.length];
  }
  return line;
}

export function pickShortTextLine({ npc, interiorType = null, rng = Math.random, lastLine = null } = {}) {
  const venueBank = interiorType ? INTERIOR_STAFF_LINES[interiorType] : null;
  if (venueBank) {
    const roleKey = typeof npc?.role === "string" ? npc.role.toLowerCase() : "";
    const pool = venueBank[roleKey] ?? venueBank.default;
    if (pool?.length) return pickLine(pool, rng, lastLine);
  }
  const job = npcJobForActor(npc);
  const jobPool = STREET_MAN_JOB_LINES[job.id];
  if (jobPool?.length) return pickLine(jobPool, rng, lastLine);
  return pickLine([
    "Beautiful day on the coast, huh?",
    "Island life moves at its own speed.",
    "Catch you around the neighborhood.",
  ], rng, lastLine);
}

// --- Resolution for expanded radial menu choices ---

const JOKE_LINES = Object.freeze({
  joke_bad: {
    receptive: [
      "That joke was terrible and I'm mad I laughed.",
      "Booo — okay, tell me another one.",
    ],
    busy: [
      "Wow. Even the seagulls groaned at that one.",
      "Keep your day job, comedian.",
    ],
  },
  joke_smart: {
    receptive: [
      "Ooh, clever! Didn't expect wordplay on Vice Key.",
      "Wait, that actually took me a second — solid ten out of ten.",
    ],
    busy: [
      "Smart. Still walking though, professor.",
      "Okay, that was mildly impressive.",
    ],
  },
  joke_dark: {
    receptive: [
      "Oh my god — I shouldn't be laughing at that!",
      "Unfiltered! Okay, I like your sense of humor.",
    ],
    busy: [
      "Yikes. Too dark for broad daylight, buddy.",
      "Whoa — save that one for midnight at the dive bar.",
    ],
  },
  joke_island: {
    receptive: [
      "Hahaha, why is that literally every tourist on this coast?",
      "Stop, that's way too accurate for Vice Key.",
    ],
    busy: [
      "Heard that one twice this week already!",
      "Heh. Classic island humor, I'll give you half a point.",
    ],
  },
  joke_roast: {
    receptive: [
      "Excuse me?! Bold move — now I'm definitely roasting you back.",
      "Hahaha okay, you've got nerve. I respect it.",
    ],
    busy: [
      "Bold of you to roast a stranger on the sidewalk.",
      "Watch it, tough guy.",
    ],
  },
  joke_face: {
    receptive: [
      "Pfft — stop making that face, I'm gonna spill my drink!",
      "Zero dignity. Honestly hilarious.",
    ],
    busy: [
      "Are you okay, or is your face stuck like that?",
      "Heh — okay, you almost got a smile out of me.",
    ],
  },
  joke_high_five: {
    receptive: [
      "Boom! Solid high five.",
      "Clean slap! Good energy.",
    ],
    busy: [
      "Leaving you hanging. Don't take it personally.",
      "Not high-fiving strangers on the sidewalk, sorry!",
    ],
  },
});

const SILLY_LINES = Object.freeze({
  robot: {
    receptive: [
      "Okay wait — you actually ate that robot dance!",
      "Not the robot! That's dangerously charming.",
    ],
    crack: ["Pfft — okay, fine, you got a laugh out of me."],
    busy: [
      "Did you just do the robot in the middle of the street?",
      "I'm pretending I didn't see that. Good luck.",
    ],
  },
  guitar: {
    receptive: [
      "Encore! Somebody get this guy on stage at Club Marea!",
      "Air guitar solo? Zero dignity, maximum points.",
    ],
    crack: ["Hahaha okay, that shred face was actually hilarious."],
    busy: [
      "Sir, there is no band here. Please.",
      "You're blocking the sidewalk with an invisible guitar.",
    ],
  },
  flex: {
    receptive: [
      "Okay, show-off. I see you've been lifting.",
      "Impressive — now carry my shopping bags.",
    ],
    nurse: ["Cute. I lift patients twice your size before lunch."],
    crack: ["Hahaha, points for confidence, I'll give you that."],
    busy: [
      "Put the guns away, champ. I'm walking here.",
      "Is this a beach or a crosswalk? Move along.",
    ],
  },
  bow: {
    receptive: [
      "Why thank you, Your Highness. Very theatrical.",
      "A dramatic bow? Oh, you're trouble.",
    ],
    crack: ["Okay, that bow was weirdly polite. Nice."],
    busy: [
      "Thank you, moving right along now.",
      "Very fancy. Still not stopping.",
    ],
  },
  tantrum: {
    receptive: [
      "Are you seriously throwing a fake tantrum? Iconic.",
      "Drama queen energy — I kind of respect it.",
    ],
    crack: ["Stop it, you look ridiculous — why am I laughing?"],
    busy: [
      "Nope. Too much drama for a Tuesday.",
      "Deep breaths, buddy. I'm out.",
    ],
  },
  victory: {
    receptive: [
      "Whoa, big jump! What are we celebrating?",
      "Ten out of ten landing. Love the energy!",
    ],
    crack: ["Hahaha alright, that hop was actually cute."],
    busy: [
      "Easy there, kangaroo. Watch the sidewalk.",
      "Too much energy for this hour.",
    ],
  },
  pose: {
    receptive: [
      "Ooh, main-character pose! Work those angles.",
      "Camera's not even on and you're serving looks.",
    ],
    crack: ["Okay, I respect the sheer drama of that pose."],
    busy: [
      "Strut somewhere else, superstar.",
      "No runway here, keep moving!",
    ],
  },
});

const FLIRT_LINES = Object.freeze({
  flirt_compliment: {
    receptive: [
      "Okay, smooth. You've got my attention.",
      "Stop, you're gonna make me blush. Keep going.",
    ],
    busy: [
      "Thanks, I guess. Still walking though.",
      "Sweet, but I've got places to be.",
    ],
    lucky: ["Alright, fine — that was actually kind of cute."],
  },
  flirt_pickup: {
    receptive: [
      "Wow, that was shamelessly cheesy. Somehow it worked.",
      "Ten out of ten for sheer nerve. Buy me a drink.",
    ],
    busy: [
      "Sir, on a random sidewalk? Really?",
      "Try me at Club Marea, not while I'm running errands.",
    ],
  },
  flirt_smooth: {
    receptive: [
      "Okay, now THAT was smooth. Where did you learn that?",
      "Careful, you're dangerously good at this.",
    ],
    busy: [
      "Smooth, I'll admit — still in a rush though.",
      "Nice delivery. Wrong time, wrong sidewalk.",
    ],
  },
  flirt_wink: {
    receptive: [
      "Did you just wink at me? Bold. I like it.",
      "Careful with that wink, you might actually get lucky.",
    ],
    busy: [
      "Got something in your eye, stranger?",
      "Nice wink. Still walking!",
    ],
  },
  flirt_blow_kiss: {
    receptive: [
      "Right back at you, troublemaker.",
      "Caught it! Careful, I might keep it.",
    ],
    busy: [
      "Whoa there, slow down Romeo.",
      "Okay, bold — maybe catch me after dark.",
    ],
  },
  flirt_kiss: {
    receptive: [
      "Mwah — okay, you definitely earned that one.",
      "Smooth move. Don't let it go to your head!",
    ],
    busy: [
      "Easy, Casanova! Buy me a drink first.",
      "Bold move — I like the confidence though.",
    ],
  },
  flirt_whisper: {
    receptive: [
      "Ooh, stop it — you're making me smile way too hard.",
      "Okay, you officially won this conversation.",
    ],
    busy: [
      "Smooth whisper, bad timing!",
      "Save the sweet talk for the bar tonight.",
    ],
  },
  flirt_number: {
    receptive: [
      "Maybe I'll give it to you — don't blow it now!",
      "If you remember my name tomorrow, it's a deal.",
    ],
    busy: [
      "Find me at Club Marea tonight and we'll talk!",
      "You've got nerve — maybe next time we cross paths.",
    ],
  },
});

// --- Sims-style personality likes & dislikes ---
// Making a dark joke to a shy/guarded personality drops reputation (--),
// while hitting what her personality loves gives a strong boost (++).
const VIBE_LIKES = Object.freeze({
  guarded: new Set(["chat_day", "chat_music", "chat_style", "chat_job", "joke_smart", "flirt_compliment", "flirt_whisper", "flirt_smooth", "flirt_number"]),
  playful: new Set(["joke_bad", "joke_smart", "joke_island", "joke_face", "joke_high_five", "silly_robot", "silly_guitar", "silly_victory", "flirt_number"]),
  bold: new Set(["joke_dark", "joke_roast", "flirt_pickup", "flirt_wink", "flirt_blow_kiss", "flirt_kiss", "silly_pose", "flirt_number"]),
  chill: new Set(["chat_venue", "chat_tips", "chat_music", "chat_job", "joke_island", "flirt_smooth", "flirt_compliment", "flirt_number"]),
});

const VIBE_DISLIKES = Object.freeze({
  guarded: new Set(["joke_dark", "joke_roast", "flirt_pickup", "silly_tantrum"]),
  playful: new Set(["silly_tantrum"]),
  bold: new Set(["silly_tantrum", "joke_bad"]),
  chill: new Set(["joke_dark", "silly_tantrum"]),
});

const NEGATIVE_REACTION_LINES = Object.freeze({
  joke_dark: [
    "Whoa... that's way too dark for me. Not cool.",
    "Yikes. Definitely not my kind of humor.",
  ],
  joke_roast: [
    "Excuse me? We barely even know each other.",
    "Not funny — kind of rude, actually.",
  ],
  flirt_pickup: [
    "Ugh, seriously? That line is painful.",
    "Nope. Instant turn-off, sorry.",
  ],
  silly_tantrum: [
    "Yeah, no. Too much drama for me.",
    "Okay, that's just awkward. I'm stepping back.",
  ],
  joke_bad: [
    "Oof. That was physically painful to hear.",
    "Please never tell that joke again.",
  ],
});

export function resolveWorldSocialAction({ npc, value, context, state = null, rng = Math.random, lastLine = null } = {}) {
  const receptive = context?.mood === "receptive";
  const job = npcJobForActor(npc);
  const vibe = npcSocialVibe(npc);
  const liked = VIBE_LIKES[vibe]?.has(value) ?? false;
  const disliked = VIBE_DISLIKES[vibe]?.has(value) ?? false;

  // Personality mismatch: e.g. dark joke or roast to a shy/guarded NPC -> reputation drop (--).
  if (disliked && (!receptive || vibe === "guarded" || value === "joke_dark" || value === "silly_tantrum")) {
    const playerEmote = value === "silly_tantrum" ? "tantrum"
      : value === "flirt_pickup" || value === "joke_roast" ? "sass"
      : "chuckle";
    return {
      line: pickLine(NEGATIVE_REACTION_LINES[value] ?? ["Yeah... let's not do that."], rng, lastLine),
      playerEmote,
      playerVoiceCue: "companion",
      reactionDelayMs: 1000,
      npcEmote: value === "joke_dark" || value === "joke_bad" ? "facepalm" : "sass",
      hearts: false,
      disgust: true,
      pairedHighFive: false,
      warm: false,
      sentiment: "negative",
      badge: "--",
      affectionDelta: -4,
      warmthDelta: -1,
      gotNumber: false,
    };
  }

  if (value === "chat_job") {
    const bank = GIRL_JOB_LINES[job.id];
    const pool = bank ? (receptive ? bank.receptive : bank.busy) : null;
    const fallback = receptive
      ? [`I work as a ${job.label.toLowerCase()}. Finally off the clock!`]
      : [`I'm a ${job.label.toLowerCase()}, and I'm kind of in a rush.`];
    const positive = receptive || liked;
    return {
      line: pickLine(pool ?? fallback, rng, lastLine),
      playerEmote: "wave",
      playerVoiceCue: "companion",
      reactionDelayMs: 950,
      npcEmote: positive ? "chuckle" : "shrug",
      hearts: false,
      disgust: false,
      pairedHighFive: false,
      warm: positive,
      sentiment: positive ? "positive" : "neutral",
      badge: positive ? "++" : "+",
      affectionDelta: positive ? 4 : 1,
      warmthDelta: positive ? 1 : 0.5,
      gotNumber: false,
    };
  }

  if (value === "chat_venue") {
    const pool = GIRL_VENUE_LINES[context?.venue] ?? GIRL_VENUE_LINES.bar;
    const positive = receptive || liked;
    return {
      line: pickLine(pool, rng, lastLine),
      playerEmote: "shrug",
      playerVoiceCue: "companion",
      reactionDelayMs: 950,
      npcEmote: positive ? "chuckle" : "shrug",
      hearts: false,
      disgust: false,
      pairedHighFive: false,
      warm: positive,
      sentiment: positive ? "positive" : "neutral",
      badge: positive ? "++" : "+",
      affectionDelta: positive ? 4 : 1,
      warmthDelta: positive ? 1 : 0.5,
      gotNumber: false,
    };
  }

  if (Object.hasOwn(EXTRA_CHAT_LINES, value)) {
    const bank = EXTRA_CHAT_LINES[value];
    const positive = receptive || liked;
    const styleBonus = value === "chat_style" && positive;
    return {
      line: pickLine(positive ? bank.receptive : bank.busy, rng, lastLine),
      playerEmote: value === "chat_style" ? "wave" : "shrug",
      playerVoiceCue: "companion",
      reactionDelayMs: 950,
      npcEmote: styleBonus ? "shy" : (positive ? "chuckle" : "shrug"),
      hearts: styleBonus,
      disgust: false,
      pairedHighFive: false,
      warm: positive,
      sentiment: positive ? "positive" : "neutral",
      badge: positive ? "++" : "+",
      affectionDelta: positive ? 4 : 1,
      warmthDelta: positive ? 1 : 0.5,
      gotNumber: false,
    };
  }

  if (Object.hasOwn(JOKE_LINES, value)) {
    const bank = JOKE_LINES[value];
    const playerEmote = value === "joke_high_five" ? (receptive ? "cheer" : "wave")
      : value === "joke_roast" ? "sass"
      : value === "joke_face" ? "tantrum"
      : "chuckle";
    const cracked = !receptive && (liked || rng() < 0.35);
    const positive = receptive || cracked;
    return {
      line: pickLine(positive ? bank.receptive : bank.busy, rng, lastLine),
      playerEmote,
      playerVoiceCue: value === "joke_high_five" ? "cheer" : "companion",
      reactionDelayMs: value === "joke_high_five" ? 850 : 1050,
      npcEmote: value === "joke_high_five"
        ? (positive ? "cheer" : "shrug")
        : (positive ? "chuckle" : (value === "joke_dark" ? "facepalm" : "clap")),
      hearts: false,
      disgust: !positive && value === "joke_roast",
      pairedHighFive: value === "joke_high_five" && positive,
      warm: positive,
      sentiment: positive ? "positive" : "negative",
      badge: positive ? "++" : "--",
      affectionDelta: positive ? (liked ? 5 : 4) : -2,
      warmthDelta: positive ? 1 : -0.5,
      gotNumber: false,
    };
  }

  if (typeof value === "string" && value.startsWith("silly_")) {
    const key = value.slice(6); // robot, guitar, flex, bow, tantrum, victory, pose
    const bank = SILLY_LINES[key];
    const playerEmote = key === "pose" ? "sass" : key;
    if (bank) {
      if (key === "flex" && job.id === "nurse") {
        return {
          line: pickLine(bank.nurse, rng, lastLine),
          playerEmote: "flex",
          playerVoiceCue: "cheer",
          reactionDelayMs: 1250,
          npcEmote: "sass",
          hearts: false,
          disgust: false,
          pairedHighFive: false,
          warm: receptive,
          sentiment: receptive ? "positive" : "neutral",
          badge: receptive ? "++" : "+",
          affectionDelta: receptive ? 4 : 1,
          warmthDelta: receptive ? 1 : 0.5,
          gotNumber: false,
        };
      }
      if (receptive || liked) {
        return {
          line: pickLine(bank.receptive, rng, lastLine),
          playerEmote,
          playerVoiceCue: "cheer",
          reactionDelayMs: 1250,
          npcEmote: (key === "guitar" || key === "victory") ? "cheer" : "chuckle",
          hearts: false,
          disgust: false,
          pairedHighFive: false,
          warm: true,
          sentiment: "positive",
          badge: "++",
          affectionDelta: liked ? 5 : 4,
          warmthDelta: 1,
          gotNumber: false,
        };
      }
      const cracked = rng() < 0.35;
      return {
        line: pickLine(cracked ? bank.crack : bank.busy, rng, lastLine),
        playerEmote,
        playerVoiceCue: "cheer",
        reactionDelayMs: 1200,
        npcEmote: cracked ? "chuckle" : (key === "tantrum" ? "sass" : "facepalm"),
        hearts: false,
        disgust: !cracked,
        pairedHighFive: false,
        warm: cracked,
        sentiment: cracked ? "positive" : "negative",
        badge: cracked ? "++" : "--",
        affectionDelta: cracked ? 3 : -2,
        warmthDelta: cracked ? 1 : -0.5,
        gotNumber: false,
      };
    }
  }

  if (Object.hasOwn(FLIRT_LINES, value)) {
    const bank = FLIRT_LINES[value];
    const isBold = BOLD_ROMANCE_POOL.includes(value);
    const playerEmote = (value === "flirt_blow_kiss" || value === "flirt_kiss") ? "kiss"
      : (value === "flirt_pickup" || value === "flirt_wink") ? "sass"
      : (value === "flirt_whisper" || value === "flirt_smooth") ? "bow"
      : "wave";
    const stage = romanceStageFor(npc, context, state);
    const gotNumber = value === "flirt_number" && (receptive || stage >= 2 || (state?.warmth ?? 0) >= 2.5);
    if (receptive || gotNumber || (liked && stage >= 1)) {
      return {
        line: pickLine(bank.receptive, rng, lastLine),
        playerEmote,
        playerVoiceCue: "companion",
        reactionDelayMs: 1000,
        npcEmote: (value === "flirt_blow_kiss" || value === "flirt_kiss") ? "kiss" : (gotNumber ? "cheer" : "shy"),
        hearts: true,
        disgust: false,
        pairedHighFive: false,
        warm: true,
        sentiment: "positive",
        badge: "♥ ++",
        affectionDelta: gotNumber ? 8 : (isBold ? 6 : 4),
        warmthDelta: isBold ? 1.5 : 1,
        gotNumber,
      };
    }
    const lucky = value === "flirt_compliment" && rng() < 0.25;
    return {
      line: pickLine(lucky && bank.lucky ? bank.lucky : bank.busy, rng, lastLine),
      playerEmote,
      playerVoiceCue: "companion",
      reactionDelayMs: 1000,
      npcEmote: lucky ? "chuckle" : (value === "flirt_pickup" ? "facepalm" : "sass"),
      hearts: lucky,
      disgust: !lucky,
      pairedHighFive: false,
      warm: lucky,
      sentiment: lucky ? "positive" : "negative",
      badge: lucky ? "♥ ++" : "--",
      affectionDelta: lucky ? 3 : -3,
      warmthDelta: lucky ? 1 : -0.5,
      gotNumber: false,
    };
  }

  return null;
}

// --- Weapon-brandishing minor reactions (rare & throttled, never flooding) ---

export const WEAPON_REACTION_COPY = Object.freeze({
  bat: ["Where you going with that bat?", "Onde você vai com esse taco?", "¿Adónde vas con ese bate?", "Dove vai con quella mazza?"],
  knife: ["Woah, don't stab me!", "Opa, não me esfaqueia!", "¡Oye, no me apuñales!", "Ehi, non accoltellarmi!"],
  gun: ["Hey, don't shoot me!", "Ei, não atira em mim!", "¡Oye, no me dispares!", "Ehi, non spararmi!"],
});

export function isGunWeapon(weaponId) {
  if (!weaponId || weaponId === "fists") return false;
  const spec = WEAPONS_BY_ID[weaponId];
  return Boolean(spec && spec.category !== "melee");
}

export function isFistsWeapon(weaponId) {
  return !weaponId || weaponId === "fists";
}

export function weaponReactionKind(weaponId) {
  if (!weaponId || weaponId === "fists") return null;
  if (weaponId === "bat") return "bat";
  if (weaponId === "knife") return "knife";
  if (isGunWeapon(weaponId)) return "gun";
  return null;
}

export function weaponReactionLine(weaponId) {
  const kind = weaponReactionKind(weaponId);
  return kind ? WEAPON_REACTION_COPY[kind][0] : null;
}

/**
 * Bounded proximity throttle so weapon reactions are a fun minor detail
 * rather than flooding every nearby pedestrian.
 */
export function createWeaponReactionThrottle({
  globalCooldownMs = 16000,
  npcCooldownMs = 45000,
  chance = 0.28,
  rng = Math.random,
} = {}) {
  let nextGlobalAt = 0;
  const perNpcUntil = new Map();
  let lastWeaponKind = null;

  return {
    tryTrigger(npcId, weaponId, now = Date.now()) {
      const kind = weaponReactionKind(weaponId);
      if (!kind || !npcId) return null;
      if (kind !== lastWeaponKind) {
        lastWeaponKind = kind;
        nextGlobalAt = Math.min(nextGlobalAt, now + 2500);
      }
      if (now < nextGlobalAt) return null;
      if ((perNpcUntil.get(npcId) ?? 0) > now) return null;
      perNpcUntil.set(npcId, now + 9000);
      if (rng() >= chance) return null;
      nextGlobalAt = now + globalCooldownMs;
      perNpcUntil.set(npcId, now + npcCooldownMs);
      if (perNpcUntil.size > 120) {
        for (const [id, until] of perNpcUntil) if (until <= now) perNpcUntil.delete(id);
      }
      return { kind, line: WEAPON_REACTION_COPY[kind][0] };
    },
    reset() {
      nextGlobalAt = 0;
      perNpcUntil.clear();
      lastWeaponKind = null;
    },
  };
}

// Export copy rows for game3d/game-ui-locale.js (EN, PT-BR, ES, IT).
export const WORLD_SOCIAL_COPY_ROWS = Object.freeze([
  ...Object.values(WORLD_SOCIAL_UI_COPY),
  ...Object.values(WEAPON_REACTION_COPY),
]);
