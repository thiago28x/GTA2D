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
3. **Body in world** — only mission-placed named NPCs get a body (Wake Up
   Broke cast at their story positions, Redban at the dockside meet point),
   rendered with `bodyPreset` via the existing `NpcRenderer`; the server
   validates talk proximity against that placed position. A registry card
   alone never spawns a standing body at its spawn anchor.

## Tiers

- **0 crowd archetype** — one per non-storyline body preset
  (`archetype-<presetId>`). Complete card (anchors, traits, likes/hates,
  perk, dating, generic stage dialogue) but no world presence, contact
  entry or talk. Ambient pedestrians stay as they were.
- **1 named local** — Marta, Kai, Mrs. Alvarez, Bob, Rosa, Ray, Luna,
  DJ Groove. Schedule anchors, friendship, perks, contacts. Marta, Rosa,
  Mrs. Alvarez, Kai, Bob and Ray have portraits in
  `assets/npcs/avatars/` (shown wherever the card resolves by npcId:
  missions, phone, contacts); Luna and DJ Groove are still `null`
  (initials tile) until they join a mission. Their body presets are
  shared with tier-0 archetypes and are playable generic looks, so
  preset resolution returns the archetype, never the named local: a
  player wearing that look does not borrow the local's face in
  nav/setup.
- **2 storyline/dateable** — the 24 cast members with existing portraits in
  `assets/npcs/avatars/`. `data/storyline-npcs.json` stays the landing-page
  cast list; tests enforce tier-2 cards match its ids/names/portraits.
  **All 24 are fully configured**: each has its own body preset
  (`<npc_id_with_underscores>`, flagged `storyline: true` in
  `npcs3d/presets.js`, name = real character name, hair/skin/outfit/
  accessories config-matched to the portrait, distinct from every crowd
  preset and from each other) and a complete card. **Cast are NPC-only,
  never playable**: the player is a separate person in their story (you
  steal Jake's truck for Travis, you pick Luana up), so character select
  offers only generic crowd/glam archetype looks (`data/player-meshes.js`
  order = select order). Accounts saved with a cast body from before this
  rule remap to the closest generic look via `LEGACY_CAST_MESH_REMAP`.

Every one of the 76 cards is complete and load-validated: name, tier, role,
existing `bodyPreset`, voice, home/work/spawn anchors that resolve, faction,
traits, likes, hates, perk, dating, and stranger/talking/friend dialogue
(hand-written for tier 1+2, generic for tier 0).

## Cast bodies: placeholder config, final meshes later

The 24 storyline presets are **config-level placeholder bodies** built from
the modular voxel system. Detail is intentionally not the point yet: Thiago
will model the final meshes himself later. The seam for that swap is the
preset id: cards, missions and contacts all reference the
body only by `bodyPreset` / preset id, and the client builds the body from
that id (`NpcRenderer` / `buildNpc` in `npcs3d/`). A modeled mesh later only
needs to take over rendering for that preset id (or replace its config);
no card, mission or save data changes, because nothing else knows what the
body looks like.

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

Add a card to `data/npcs.json` with every field filled (any tier):
home/work/spawn anchors from `data/mission-anchors.json`, dialogue lines for
stranger/talking/friend, traits/likes/hates/perk/dating, and a real
`bodyPreset`. Tier 2 also needs a portrait in `assets/npcs/avatars/` and its
own `storyline: true` preset named after the character; add it to
`data/player-meshes.js` (cast block) and `npcs3d/preset-names.pt-BR.json`.
Validation throws on duplicate ids, unknown presets/anchors/missions,
incomplete cards, or missing tier-2 portraits. Run
`bun test server/test/npc-registry.test.js`.

## Future visual polish: female torso contour

The current rounded profile is approved. If a more squared, tapered silhouette is preferred later, adjust the shared `createContouredBodice` profile in `npcs3d/fashion-fit.js` (the arc and column depth weights). Keep the preset-level opt-in, garment fit, existing size and excluded body presets intact. No change is planned yet.
