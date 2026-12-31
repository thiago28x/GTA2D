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
 *    bowling/beach vs `busy` while walking on a random street).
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

// --- Localized UI labels for the radial menu tree ---

export const WORLD_SOCIAL_UI_COPY = Object.freeze({
  ws_chat: ["Chat", "Conversar", "Charlar", "Chiacchiera"],
  ws_chat_job: ["Ask what she does", "Perguntar o que ela faz", "Preguntar a qué se dedica", "Chiedi cosa fa"],
  ws_chat_venue: ["Talk about this place", "Falar sobre este lugar", "Hablar de este lugar", "Parla di questo posto"],
  ws_flirt: ["Flirt", "Paquerar", "Coquetear", "Flirta"],
  ws_flirt_pickup: ["Cheesy pickup line", "Cantada brega", "Piropo cursi", "Battuta sdolcinata"],
  ws_flirt_compliment: ["Give a compliment", "Fazer um elogio", "Hacer un cumplido", "Fai un complimento"],
  ws_flirt_kiss: ["Blow a kiss", "Mandar um beijo", "Lanzar un beso", "Manda un bacio"],
  ws_silly: ["Be silly", "Fazer graça", "Hacer tonterías", "Fai lo scemo"],
  ws_silly_robot: ["Do the robot", "Dançar como robô", "Bailar como robot", "Balla come un robot"],
  ws_silly_guitar: ["Air guitar", "Guitarra imaginária", "Guitarra imaginaria", "Chitarra immaginaria"],
  ws_silly_flex: ["Flex", "Mostrar os músculos", "Sacar músculo", "Mostra i muscoli"],
  ws_silly_bow: ["Dramatic bow", "Reverência dramática", "Reverencia teatral", "Inchino teatrale"],
  ws_silly_tantrum: ["Fake tantrum", "Fingir birra", "Fingir rabieta", "Fingi un capriccio"],
  ws_tease: ["Joke & tease", "Zoar / brincar", "Bromear", "Scherza"],
  ws_tease_joke: ["Tell a bad joke", "Contar piada ruim", "Contar un chiste malo", "Racconta una freddura"],
  ws_tease_high_five: ["High five", "Toca aqui", "Choca esos cinco", "Dai il cinque"],
});

export function worldSocialInteractionTree(context, label) {
  const venue = context?.venue ?? "street";
  const chatChildren = [
    { id: "ws_chat_job", label: label("ws_chat_job"), action: "world_social", value: "chat_job" },
  ];
  if (venue !== "street") {
    chatChildren.push({ id: "ws_chat_venue", label: label("ws_chat_venue"), action: "world_social", value: "chat_venue" });
  }
  return [
    { id: "ws_chat", label: label("ws_chat"), children: chatChildren },
    {
      id: "ws_flirt",
      label: label("ws_flirt"),
      children: [
        { id: "ws_flirt_compliment", label: label("ws_flirt_compliment"), action: "world_social", value: "flirt_compliment" },
        { id: "ws_flirt_pickup", label: label("ws_flirt_pickup"), action: "world_social", value: "flirt_pickup" },
        { id: "ws_flirt_kiss", label: label("ws_flirt_kiss"), action: "world_social", value: "flirt_kiss" },
      ],
    },
    {
      id: "ws_silly",
      label: label("ws_silly"),
      children: [
        { id: "ws_silly_robot", label: label("ws_silly_robot"), action: "world_social", value: "silly_robot" },
        { id: "ws_silly_guitar", label: label("ws_silly_guitar"), action: "world_social", value: "silly_guitar" },
        { id: "ws_silly_flex", label: label("ws_silly_flex"), action: "world_social", value: "silly_flex" },
        { id: "ws_silly_bow", label: label("ws_silly_bow"), action: "world_social", value: "silly_bow" },
        { id: "ws_silly_tantrum", label: label("ws_silly_tantrum"), action: "world_social", value: "silly_tantrum" },
      ],
    },
    {
      id: "ws_tease",
      label: label("ws_tease"),
      children: [
        { id: "ws_tease_joke", label: label("ws_tease_joke"), action: "world_social", value: "tease_joke" },
        { id: "ws_tease_high_five", label: label("ws_tease_high_five"), action: "world_social", value: "tease_high_five" },
      ],
    },
  ];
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

// --- Resolution for radial menu choices (girls) ---

const FLIRT_LINES = Object.freeze({
  compliment: {
    receptive: [
      "Okay, smooth. You've got my attention.",
      "Stop, you're gonna make me blush. Keep going.",
      "Now that's how you start a conversation.",
    ],
    busy: [
      "Thanks, I guess. Still walking though.",
      "Sweet, but I've got places to be.",
      "Flattery won't pause my errands, stranger.",
    ],
    lucky: [
      "Alright, fine — that was actually kind of cute.",
    ],
  },
  pickup: {
    receptive: [
      "Wow, that was shamelessly cheesy. Somehow it worked.",
      "Did you practice that in the mirror? Because I'm laughing.",
      "Ten out of ten for sheer nerve. Buy me a drink.",
    ],
    busy: [
      "Sir, on a random sidewalk? Really?",
      "Bold move trying that next to a parking meter.",
      "Try me at Club Marea, not while I'm running errands.",
    ],
  },
  kiss: {
    receptive: [
      "Right back at you, troublemaker.",
      "Ooh, confident. I like that.",
      "Careful, I might actually remember your face.",
    ],
    busy: [
      "Whoa there, slow down Romeo. I'm busy.",
      "Nice try. Catch me at a bar after dark.",
      "I don't do sidewalk romance, sorry!",
    ],
  },
});

const SILLY_LINES = Object.freeze({
  robot: {
    receptive: [
      "Okay wait — you actually ate that robot dance!",
      "Not the robot! That's dangerously charming.",
    ],
    crack: [
      "Pfft — okay, fine, you got a laugh out of me.",
    ],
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
    crack: [
      "Hahaha okay, that shred face was actually hilarious.",
    ],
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
    nurse: [
      "Cute. I lift patients twice your size before lunch.",
    ],
    crack: [
      "Hahaha, points for confidence, I'll give you that.",
    ],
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
    crack: [
      "Okay, that bow was weirdly polite. Nice.",
    ],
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
    crack: [
      "Stop it, you look ridiculous — why am I laughing?",
    ],
    busy: [
      "Nope. Too much drama for a Tuesday.",
      "Deep breaths, buddy. I'm out.",
    ],
  },
});

const TEASE_LINES = Object.freeze({
  joke: {
    receptive: [
      "That joke was terrible and I'm mad I laughed.",
      "Booo — okay, tell me another one.",
      "Dad-joke energy. Honestly, kind of endearing.",
    ],
    busy: [
      "Wow. Even the seagulls groaned at that one.",
      "Keep your day job, comedian.",
    ],
  },
  high_five: {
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

export function resolveWorldSocialAction({ npc, value, context, rng = Math.random, lastLine = null } = {}) {
  const receptive = context?.mood === "receptive";
  const job = npcJobForActor(npc);

  if (value === "chat_job") {
    const bank = GIRL_JOB_LINES[job.id];
    const pool = bank ? (receptive ? bank.receptive : bank.busy) : null;
    const fallback = receptive
      ? [`I work as a ${job.label.toLowerCase()}. Finally off the clock!`]
      : [`I'm a ${job.label.toLowerCase()}, and I'm kind of in a rush.`];
    return {
      line: pickLine(pool ?? fallback, rng, lastLine),
      playerEmote: "wave",
      playerVoiceCue: "companion",
      reactionDelayMs: 950,
      npcEmote: receptive ? "chuckle" : "shrug",
      hearts: false,
      pairedHighFive: false,
      warm: receptive,
    };
  }

  if (value === "chat_venue") {
    const pool = GIRL_VENUE_LINES[context?.venue] ?? GIRL_VENUE_LINES.bar;
    return {
      line: pickLine(pool, rng, lastLine),
      playerEmote: "shrug",
      playerVoiceCue: "companion",
      reactionDelayMs: 950,
      npcEmote: receptive ? "chuckle" : "shrug",
      hearts: false,
      pairedHighFive: false,
      warm: receptive,
    };
  }

  if (value === "flirt_compliment") {
    if (receptive) {
      return {
        line: pickLine(FLIRT_LINES.compliment.receptive, rng, lastLine),
        playerEmote: "wave",
        playerVoiceCue: "companion",
        reactionDelayMs: 950,
        npcEmote: "shy",
        hearts: true,
        pairedHighFive: false,
        warm: true,
      };
    }
    const lucky = rng() < 0.22;
    return {
      line: pickLine(lucky ? FLIRT_LINES.compliment.lucky : FLIRT_LINES.compliment.busy, rng, lastLine),
      playerEmote: "wave",
      playerVoiceCue: "companion",
      reactionDelayMs: 950,
      npcEmote: lucky ? "chuckle" : "shrug",
      hearts: lucky,
      pairedHighFive: false,
      warm: lucky,
    };
  }

  if (value === "flirt_pickup") {
    if (receptive) {
      return {
        line: pickLine(FLIRT_LINES.pickup.receptive, rng, lastLine),
        playerEmote: "sass",
        playerVoiceCue: "companion",
        reactionDelayMs: 1050,
        npcEmote: "chuckle",
        hearts: true,
        pairedHighFive: false,
        warm: true,
      };
    }
    return {
      line: pickLine(FLIRT_LINES.pickup.busy, rng, lastLine),
      playerEmote: "sass",
      playerVoiceCue: "companion",
      reactionDelayMs: 1050,
      npcEmote: "facepalm",
      hearts: false,
      pairedHighFive: false,
      warm: false,
    };
  }

  if (value === "flirt_kiss") {
    if (receptive) {
      return {
        line: pickLine(FLIRT_LINES.kiss.receptive, rng, lastLine),
        playerEmote: "kiss",
        playerVoiceCue: "companion",
        reactionDelayMs: 1000,
        npcEmote: "kiss",
        hearts: true,
        pairedHighFive: false,
        warm: true,
      };
    }
    return {
      line: pickLine(FLIRT_LINES.kiss.busy, rng, lastLine),
      playerEmote: "kiss",
      playerVoiceCue: "companion",
      reactionDelayMs: 1000,
      npcEmote: "sass",
      hearts: false,
      pairedHighFive: false,
      warm: false,
    };
  }

  if (typeof value === "string" && value.startsWith("silly_")) {
    const emote = value.slice(6); // robot, guitar, flex, bow, tantrum
    const bank = SILLY_LINES[emote];
    if (bank) {
      if (emote === "flex" && job.id === "nurse") {
        return {
          line: pickLine(bank.nurse, rng, lastLine),
          playerEmote: emote,
          playerVoiceCue: "cheer",
          reactionDelayMs: 1250,
          npcEmote: "sass",
          hearts: false,
          pairedHighFive: false,
          warm: receptive,
        };
      }
      if (receptive) {
        return {
          line: pickLine(bank.receptive, rng, lastLine),
          playerEmote: emote,
          playerVoiceCue: "cheer",
          reactionDelayMs: 1300,
          npcEmote: emote === "guitar" ? "cheer" : "chuckle",
          hearts: false,
          pairedHighFive: false,
          warm: true,
        };
      }
      const cracked = rng() < 0.35;
      return {
        line: pickLine(cracked ? bank.crack : bank.busy, rng, lastLine),
        playerEmote: emote,
        playerVoiceCue: "cheer",
        reactionDelayMs: 1250,
        npcEmote: cracked ? "chuckle" : (emote === "tantrum" ? "sass" : "facepalm"),
        hearts: false,
        pairedHighFive: false,
        warm: cracked,
      };
    }
  }

  if (value === "tease_joke") {
    return {
      line: pickLine(receptive ? TEASE_LINES.joke.receptive : TEASE_LINES.joke.busy, rng, lastLine),
      playerEmote: "chuckle",
      playerVoiceCue: "companion",
      reactionDelayMs: 1050,
      npcEmote: receptive ? "chuckle" : "clap",
      hearts: false,
      pairedHighFive: false,
      warm: receptive,
    };
  }

  if (value === "tease_high_five") {
    return {
      line: pickLine(receptive ? TEASE_LINES.high_five.receptive : TEASE_LINES.high_five.busy, rng, lastLine),
      playerEmote: receptive ? "cheer" : "wave",
      playerVoiceCue: "cheer",
      reactionDelayMs: 850,
      npcEmote: receptive ? "cheer" : "shrug",
      hearts: false,
      pairedHighFive: receptive,
      warm: receptive,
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
        // Switching to a different weapon class allows a quicker first reaction
        // but still respects per-NPC cooldown.
        nextGlobalAt = Math.min(nextGlobalAt, now + 2500);
      }
      if (now < nextGlobalAt) return null;
      if ((perNpcUntil.get(npcId) ?? 0) > now) return null;
      // Record a short per-NPC retry gate even on a miss so standing next to
      // one person doesn't roll every frame.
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
