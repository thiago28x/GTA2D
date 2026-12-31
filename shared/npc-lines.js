import { BEACH_WALKERS } from "./beach-walkers.js";
/**
 * Ambient NPC talk lines — first peek of the dating/interaction system.
 * Every NPC type gets its own little voice. Press E near anyone and they
 * say a line from their pool. (Dating proper comes later; this is the
 * foundation: approach -> interact -> personality.)
 */

const LINES = {
  bikini: {
    label: "Beach girl",
    lines: [
      "Hi cutie. You come to this beach often?",
      "Careful, the sun's not the only thing hot out here.",
      "You look like trouble. I like trouble.",
      "Buy me a coconut water and I might tell you my name.",
      "Nice tan lines, stranger. Working on yours?",
      "If you're lost, I can show you around. Slowly.",
      "You keep walking past. Either you're lost or you're shy.",
      "The water's perfect today. Almost as perfect as this view.",
      "I was just thinking this beach needed a handsome distraction.",
      "Do you always stare, or am I special?",
      "Help me with sunscreen? I can't reach my back. Tragic, I know.",
      "You swim? Race you to the buoy. Loser buys smoothies.",
      "That smile should be illegal in at least three counties.",
      "I'm collecting compliments today. You're up.",
      "Careful where you step, cutie. My heart's around here somewhere.",
      "You look like you give great piggyback rides in the ocean.",
      "Is it hot out here or did you just show up?",
      "I saved you a spot on my towel. Don't make it weird.",
      "Beach rule: whoever talks first buys ice cream. Oops.",
      "Your shoulders look strong. Good for carrying beach bags. Mine, specifically.",
      "I don't bite. The jellyfish do, so stay close to me.",
      "Tell me your name and I'll pretend I didn't already ask about you.",
      "Golden hour looks good on you. Everything probably does.",
      "You, me, two paddleboards, zero dignity. Deal?",
      "I'm not flirting. This is just my beach voice.",
      "If you bring me a cold drink, I might let you stay.",
      "Wow. Okay. Hi. Sorry, you surprised me. In a good way.",
      "You brought a towel for two or just optimism?",
      "The tide's coming in. So is my appetite for company.",
      "I bet you can't build a sandcastle worth sitting next to.",
      "Your sunglasses are hiding the interesting part.",
      "Walk with me to the pier. I walk slow on purpose.",
      "I only date guys who can open a coconut. Show me.",
      "The beach closes at sunset. I don't.",
      "You look like you need a swimming lesson. I volunteer.",
      "Careful, I'm the reason the lifeguard stays awake.",
      "Ice cream melts fast out here. So do excuses.",
      "Tell me your name before the seagulls steal my fries.",
      "I saved the best sunset spot. Company costs one compliment.",
      "You keep circling my towel like a very handsome shark.",
    ],
  },
  glam: {
    label: "Nightlife girl",
    lines: [
      "You have main-character energy. I can tell.",
      "Are you famous or just confident?",
      "Buy me a drink and I'll pretend this is a meet-cute.",
      "Everyone here is boring except you. Prove me right.",
      "I don't give my number. I give challenges.",
      "You dress like you have stories. I collect stories.",
      "Dance with me once and I'll decide if you're interesting.",
      "I saw you across the street. The street did you a favor.",
      "Buy the first round, I'll handle the conversation.",
      "You're either trouble or the solution. Jury's out.",
      "My friends said don't talk to strangers. You're the exception.",
      "That confidence is doing a lot of heavy lifting. It works.",
      "I only date men who can keep up. On the dance floor first.",
      "You look expensive. In a good way.",
      "Tell me something nobody else knows. I'll trade you.",
      "If we leave now, the night gets better. Just saying.",
      "I don't chase. I attract. You're here, aren't you?",
      "Your vibe just walked in before you did.",
      "Karaoke later. You're singing. I don't make the rules.",
      "Careful, I fall for good conversation and bad decisions.",
      "You smell like money and bad ideas. My favorite combo.",
      "One drink, one song, one chance. Don't waste them.",
      "Everyone here wants my attention. You might actually get it.",
      "I like a man who can hold eye contact. Don't blink first.",
      "The night is young and so are my standards. Kidding. Mostly.",
      "Walk me to the next bar and I'll tell you my real name.",
      "You keep looking over. Either buy me a drink or commit to the staring.",
      "I charge by the hour, but compliments are free. Start there.",
      "Nice shoes. A man who takes care of details. I notice details.",
      "I'm not lost, handsome. I'm exactly where the money walks by.",
      "You want company or conversation? Both cost less than you think.",
      "Careful, I remember faces. And wallets.",
      "That car outside yours? Then we're already having a good night.",
      "I don't do small talk. I do interesting talk. Impress me.",
      "Buy me something cold and I'll tell you where the night actually starts.",
      "You're either shy or broke. Blink twice if it's shy.",
      "I've seen every type walk this strip. You might be a new one.",
      "Walk slower. The night charges extra for rushing.",
      "My feet hurt, my standards don't. Keep that in mind.",
      "You smell like you tip well. Prove me right.",
      "One song inside and you'll forget your own address. In a good way.",
      "I like confident men. Nervous is cute too, if it's honest.",
      "Don't offer me a ride you can't afford to make interesting.",
      "The bouncer knows me. The bartender owes me. You're the only mystery left.",
      "Keep your hands respectful and your stories short. We'll get along.",
      "If you're going to stare, at least learn my name first.",
    ],
  },
  cop: {
    label: "Officer",
    lines: [
      "Too many criminals in this town. And somehow, here you are.",
      "Move along, citizen. I'm watching you. Professionally.",
      "Every day I arrest someone who looks exactly like you.",
      "This town used to be quiet. Then people like you showed up.",
      "Keep your hands where I can see them. And your car under the limit.",
      "I don't get paid enough for this island.",
    ],
  },
  mechanic: {
    label: "Mechanic",
    lines: [
      "Your car sounds like a blender full of coins, amigo.",
      "I once fixed a jet ski with duct tape and spite. Still runs.",
      "Bring me a V8 and I'll bring you religion.",
      "That rattle? That's your car begging for mercy.",
      "I don't do oil changes. I do exorcisms.",
      "Torque is just anger with a wrench.",
    ],
  },
  lifeguard: {
    label: "Lifeguard",
    lines: [
      "No running on my beach. Unless you're running toward me.",
      "I've saved 40 people this summer. Half of them on purpose.",
      "The water's fine. The jellyfish have opinions though.",
      "Sunscreen. Now. Doctor's orders. I'm not a doctor.",
    ],
  },
  surfer: {
    label: "Surfer",
    lines: [
      "Waves are pumping today, bro. Life is good.",
      "You surf? You have the aura of someone who wipes out gracefully.",
      "Salt water fixes everything. Even your problems, probably.",
      "Tide's coming in. So is my appetite.",
    ],
  },
  tourist: {
    label: "Tourist",
    lines: [
      "Is this the famous Turbo Coast? My cousin said there'd be flamingos.",
      "I've taken 400 photos today. My family is thrilled.",
      "Back home it's snowing. I'm never leaving.",
      "Do you know where the good seafood is? Asking for my stomach.",
    ],
  },
  exec: {
    label: "Executive",
    lines: [
      "I'm on vacation and still checking email. Send help.",
      "This island has untapped market potential. And great cocktails.",
      "My assistant booked this. Best mistake she ever made.",
      "Work-life balance is a myth I tell my therapist.",
    ],
  },
  grandma: {
    label: "Grandma",
    lines: [
      "You look thin, dear. Are you eating enough?",
      "In my day, this beach was just sand and gossip.",
      "I beat three teenagers at bingo yesterday. Ruthless.",
      "Sit, sit. Tell grandma everything.",
    ],
  },
  biker: {
    label: "Biker",
    lines: [
      "Nice day for a ride. Every day is.",
      "My bike has more miles than your car has excuses.",
      "Freedom smells like gasoline and sea air.",
      "You ride? No? We can fix that.",
    ],
  },
  waitress: {
    label: "Waitress",
    lines: [
      "Honey, you look like you need pie. Everyone needs pie.",
      "Coffee's fresh, gossip's fresher.",
      "Sit anywhere, sweetie. I'll find you.",
      "Tip your waitress and the island treats you right.",
    ],
  },
  chef: {
    label: "Chef",
    lines: [
      "Taste this. No questions. Just taste.",
      "Fresh catch this morning. I fought the fish personally.",
      "Butter is a food group. I will not be taking questions.",
      "You eat like someone who's never had my snapper.",
    ],
  },
  dock: {
    label: "Dock worker",
    lines: [
      "Boats come, boats go. I stay. Someone has to.",
      "Watch the crates, friend. Heavy and full of secrets.",
      "Sunrise shift builds character. And back pain.",
      "That yacht? Owner hasn't visited in two years. Tragic.",
    ],
  },
  fisher: {
    label: "Fisher",
    lines: [
      "Fish are biting if you know where to ask nicely.",
      "Caught one this big yesterday. It got away. Obviously.",
      "Patience, friend. The sea rewards the stubborn.",
      "Best office in the world, right here.",
    ],
  },
  fitness: {
    label: "Fitness local",
    lines: [
      "Morning run done. Now I judge everyone still sleeping.",
      "Hydrate or diedrate. That's the motto.",
      "You should join sunrise yoga. It changes people.",
      "Endorphins are free. Everything else here costs money.",
    ],
  },
  skater: {
    label: "Skater",
    lines: [
      "Watch this. Actually don't, I might eat pavement.",
      "The whole island is a skate park if you're brave.",
      "New trick unlocked. Old bruises too.",
      "You got a dollar for energy drinks? Asking for me.",
    ],
  },
  artist: {
    label: "Artist",
    lines: [
      "The light here... nobody believes me until they see it.",
      "I'm painting the sunset. It keeps moving. Rude.",
      "Every local is a portrait waiting to happen. Even you.",
      "Art is just crime with better PR.",
    ],
  },
  golfer: {
    label: "Golfer",
    lines: [
      "Eighteen holes and not one thought about work. Perfect.",
      "My handicap is a state secret.",
      "The greens here forgive nothing. Like my ex.",
      "Quiet on the tee, friend. The ball can hear fear.",
    ],
  },
  clubber: {
    label: "Clubber",
    lines: [
      "Tonight's the night. Every night is, but tonight especially.",
      "You know where the real party is? Follow the bass.",
      "Sleep is for the mainland.",
      "Neon looks good on you. Just saying.",
      "The DJ owes me a song. Stick around and collect with me.",
      "I came here to dance, not to watch. Fix that.",
      "Bass this loud should be illegal. Let's enjoy the crime.",
      "You look like you know where the afterparty is.",
      "My friends left an hour ago. Best decision they ever made.",
      "One more song and I'm somebody's bad decision.",
      "Glow sticks, bad choices, good stories. Pick two.",
      "The floor's sticky and so is my attention. Keep it.",
      "I don't check my phone at parties. Be more interesting than it.",
      "Dance first, names later. That's the house rule.",
      "You dance like rent's due. Relax, it's Saturday somewhere.",
      "If the lights come up and you're still here, you win.",
    ],
  },
  dad: {
    label: "Tropical dad",
    lines: [
      "Grilling later. You're invited if you bring ice.",
      "These sandals? Vintage. Like me.",
      "I fixed the boat, the grill, and my marriage. In that order.",
      "Island life, kid. Can't beat it.",
    ],
  },
  trailer: {
    label: "Trailer local",
    lines: [
      "Rent's cheap, beer's cold, neighbors are family. Mostly.",
      "My flamingo collection is insured. Don't laugh.",
      "Storm took my awning in '19. Still mad about it.",
      "You need anything fixed, I know a guy. It's me.",
    ],
  },
  pawn: {
    label: "Pawn clerk",
    lines: [
      "Everything's for sale, friend. Even this conversation.",
      "That watch? I'll give you forty. Final offer. Okay, fifty.",
      "People pawn the strangest things after a full moon.",
      "Cash today, regrets tomorrow. That's the business.",
    ],
  },
  postman: {
    label: "Postman",
    lines: [
      "Rain, shine, or hurricane — mail gets through.",
      "Everyone on this island gets postcards. Everyone.",
      "I know every address and half the secrets.",
      "Package for you? No. But nice to see you anyway.",
    ],
  },
  local: {
    label: "Local",
    lines: [
      "Beautiful day on the coast, huh?",
      "You new here? The island grows on you. Like moss.",
      "Watch out for the gators near the marina. Seriously.",
      "Best sunsets in the world. I checked. Twice.",
      "Everyone knows everyone here. By Friday, they'll know you.",
    ],
  },
};

const TYPE_BY_PRESET = {
  ...Object.fromEntries(BEACH_WALKERS.map(id => [id, "bikini"])),
  musa_dia: "glam", garota_cidade: "glam", diva_noite: "glam", neon_club: "glam",
  modelo_fashion: "glam", shorts_casa: "glam", lucia_casual: "glam", coral_breeze: "glam",
  sailor_girl: "glam", barista_girl: "waitress", diner_waitress: "waitress",
  police_officer: "cop", police_sgt: "cop",
  mechanic_bob: "mechanic",
  lifeguard_ray: "lifeguard",
  beach_surfer: "surfer", swimmer_max: "surfer",
  heavy_tourist: "tourist", resort_sunhat: "tourist", beach_aunt: "tourist",
  downtown_exec: "exec",
  grandma_hat: "grandma",
  biker_heavy: "biker", retro_rocker: "biker",
  chef_heavy: "chef",
  dock_worker: "dock",
  marina_fisher: "fisher",
  jogger_woman: "fitness", yoga_maya: "fitness",
  skater_kid: "skater",
  artist_bob: "artist", afro_groove: "artist",
  golfer_pro: "golfer",
  night_clubber: "clubber",
  tropical_dad: "dad",
  trailer_jim: "trailer",
  pawn_clerk: "pawn",
  postman_al: "postman",
  hiker_sam: "fitness",
};

export function npcTypeForPreset(presetId) {
  return TYPE_BY_PRESET[presetId] || "local";
}

export function npcLabelForPreset(presetId) {
  return LINES[npcTypeForPreset(presetId)].label;
}

/** Pick a line for this NPC; pass lastLine to avoid immediate repeats. */
export function pickNpcLine(presetId, lastLine = null, rng = Math.random) {
  const { lines } = LINES[npcTypeForPreset(presetId)];
  let line = lines[Math.floor(rng() * lines.length)];
  if (lines.length > 1 && line === lastLine) {
    line = lines[(lines.indexOf(line) + 1) % lines.length];
  }
  return line;
}
