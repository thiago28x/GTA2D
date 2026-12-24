# Turbo Vice: Living islands and home life — quick playtest

**Review build only:** `overnight/sims-integration-20261224`. This is not a production release. Keep the separate items/RPG work intact when integrating.

## 1. Watch the streets for a few minutes

| Map | Where to try | Possible moments |
|---|---|---|
| Vice Key | Seagrape Crescent, Sundial Lookout, Aster Coast, Myrtle Loop | Sunbathing on real towels, sunscreen, bad selfies, stretching, shopping, gossip, dance-offs |
| Mangrove Bay | Dock Row, Cove Ridge, Bayfront Loop, Mudlark Bait & Ice | Fishing, net repairs, birdwatching, swatting mosquitoes, bait checks, receipt jokes, nighttime lanterns |
| Rust Harbor | Grayside Boulevard, Electric Avenue, Freightway, North Steps, Deadbolt Pawn | Shift inspections and clipboards, coffee breaks, bench naps/chats, lunchbox jokes, pawn-shop price checks |

Walk or drive normally; stop nearby on foot if a scene catches your eye. Time, location, character type, safe space and chance decide what occurs. The point is a town that feels alive over multiple visits, not a list of guaranteed spawns. Optional jokes should not interrupt missions, party interactions or normal E dialogue. No additional population or rewards are required.

Want to inspect a rare animation right away? **NPC Studio → Emote viewer → World routines** shows the same pose code on actual game rigs. The visual preview doesn't change a save or guarantee it occurs in a given street.

## 2. Invite a companion home

1. Finish a ride with a dateable companion. A typical first ride gives eight trust; complete an outing to reach **12 trust**.
2. Enter a home you actually own, not a property tour. A Gulfstream trailer is a nice kitchen example; Palm Bend has a useful couch and TV.
3. Open **Phone → Messages → Waifus → contact → Invite over**. The UI explains a missing trust or home requirement. No paid AI text or API key is needed.
4. Give her a little room near the door and watch. She should choose her own furnishing routines: cook, prepare a snack, drink, read, tidy, water a plant, browse the room, relax or wash dishes as the layout permits. Outgoing personalities occasionally use a playful pose; quiet personalities may simply read or relax.
5. Press **E** nearby or use her party portrait → **At home** to make a request. A narrow blocked route should produce a space request, not a teleport or unexplained acceptance. Let her choose a real action instead of issuing rapid repeated commands.
6. Check a free seat with **E**, then move or press **E** to stand. Use a different real seat while she occupies the sofa. At a real TV cabinet, **E** switches it on/off; a quiet guest watching can switch to reading on the same cushion when switched off. All of this stays private to the current visit.

A normal visit lasts up to around seven minutes. Ending it from the party menu or leaving the home ends the visit. She should not return automatically when re-entering. Leave clear space by the door if you'd like to watch her depart naturally. **NPC Studio → Emote viewer → Home life (visual preview)** is a shortcut for the poses, not a way to unlock a guest.

## 3. Fridge and touch controls

Bring one or two **existing** bag items, e.g. mango or another fruit. Walk to the fridge and press **E**. **Q** selects a row, **E** moves one item, **Escape** closes. Confirm the correct quantity on each side. Online storage belongs to the deed and persists; Solo storage follows its existing active save/session semantics. Eight stack slots use the current bag item definitions. Existing instant-use shop juice is not a stackable bag item yet; when the separate item work adds eligible stackable drinks, the fridge supports that contract. The guest's cooking/drinks are cosmetic and never spend or grant inventory or increase hearts.

On touch, the bag button sits beside the action cluster instead of covering it. Tap the action and fridge rows. The home screens are localized in EN, PT-BR, ES and IT, including a live language switch.

## What is not changed

- Authored maps, item catalog, RPG skills, collecting rewards, shop prices, relationship rewards, and the number of naturally existing street NPCs.
- Live production or anyone's save. No new audio or paid AI calls.

For reproducible checks and exact limitations see [home visits](home-guests.md), [island routines](island-life-routines.md), and [overnight integration, tests and self-critique](overnight-sims-integration.md). The broad test suite is not entirely green; consult the recorded baseline and pressure findings before release.
