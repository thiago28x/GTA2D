# NPC Registry

One card per NPC is the single source of truth. Missions, dialogue, phone
contacts, and later dating + LLM chat all read the same card.

## The three layers (never mixed)

1. **Card** — static identity in `data/npcs.json`, validated at load by
   `shared/npc-registry.js`. Fields: `id, name, tier, role, portrait,
   bodyPreset, voice, home/work/spawn anchors, spawnOffset, faction, traits,
   likes, hates, perk, missions[], dating{dateable, favoriteDate}, dialogue`.
2. **State** — per player + NPC, persisted (`npc_relationships` table /
   in-memory store), rules in `shared/npc-relationship.js`: stage
   (stranger → talking → friend), affection/trust/respect, storyStep, flags,
   memories, talkCount, lastTalkedAt, lastLine.
3. **Body in world** — client renders named NPCs at their spawn anchor with
   `bodyPreset` via the existing `NpcRenderer`; the server validates talk
   proximity against the same anchor position.

## Tiers

- **0 crowd archetype** — one per non-storyline body preset
  (`archetype-<presetId>`), generic lines, no name/portrait. Ambient
  pedestrians stay as they were.
- **1 named local** — Marta, Kai, Mrs. Alvarez, Bob, Rosa, Ray, Luna,
  DJ Groove. Schedule anchors, friendship, perks, contacts. Portrait is
  `null` for now: UI shows an initials tile until art is generated from the
  preset config (skin/hair/outfit colors) so face matches body.
- **2 storyline/dateable** — the 24 cast members with existing portraits in
  `assets/npcs/avatars/`. `data/storyline-npcs.json` stays the landing-page
  cast list; tests enforce tier-2 cards match its ids/names/portraits.
  Luana, Jake and Redban have unique portrait-tuned body presets
  (`luana_caminos`, `jake_duval`, `redban`, flagged `storyline: true` in
  `npcs3d/presets.js`) and are also playable in character select; the other
  21 still reuse crowd presets until they get the same treatment.

## Talking

Walk up to a named NPC, press **T** (or F/E when no car is near; mobile
button becomes TALK). Client sends `npc_action {action:"talk", npcId}`;
`shared/npc-service.js` (server-authoritative, also used by solo loopback)
checks proximity (4.5m), applies stage rules, returns line + state.
A talk only gains affection/trust once per 60s per NPC (anti-spam);
friend needs affection ≥ 30 and trust ≥ 15, so ~8 real conversations.

**P** key, HUD Contacts button, or Player Menu → Contacts lists met NPCs
first, then the rest, with portrait, stage, hearts, perk, last memory.

## Missions

Contracts reference people by `npcId` (`giver`, step `passenger`).
`resolveMissionNpc()` turns that into name/bodyPreset/portrait/role for the
mission card, HUD objective and passenger body. Legacy `{name, presetId}`
passengers still resolve. Taxi passengers are real locals now (Marta, Kai,
Mrs. Alvarez); Dockside Drop's giver is Redban. A named body hides while
that NPC is the active mission passenger.

## Later: dating + LLM (designed, not built)

- Dating adds stages after friend on the same state object; `dating` card
  field already carries `dateable` + `favoriteDate`.
- LLM chat prompt = card + state + memories. The game stays the brain
  (stage, gains, rewards decided by rules); the LLM is only the mouth.
- Voice ids are on cards (`voice`) for the NPC voice-bite pipeline; no
  audio is generated yet.

## Adding an NPC

Add a card to `data/npcs.json` (tier ≥ 1 needs home/work/spawn anchors from
`data/mission-anchors.json`, dialogue lines for stranger/talking/friend,
and a real `bodyPreset`). Validation throws on duplicate ids, unknown
presets/anchors/missions, or missing tier-2 portraits. Run
`bun test server/test/npc-registry.test.js`.
