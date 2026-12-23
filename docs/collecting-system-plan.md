# Collecting System Plan — "Everything Is Useful"

Status: design plan (2026-12-23, Thiago + Rumi). Nothing here is built yet.
This document is the spec to build from, in phases. Names/prices are starting
points for balancing, not final.

## 1. The core idea

Turbo Vice gets a full RPG collecting layer in the spirit of Breath of the
Wild: the world is flooded with collectable items, they rotate with server
time so players keep logging in, and — this is the non-negotiable rule —

> **No junk rule: an item only ships if it has at least two uses.**
> Eat it, cook it, craft it, gift it, return it, turn it in, upgrade with
> it, or display it. If an item can only be sold, it is junk and it is cut.

BOTW works because food → recipes, monster parts → armor upgrades, animals →
compendium. Every family below maps to that triangle, translated into Vice
Key lore: a Florida-Keys-style island of tourists, fishing, swamp, smugglers,
cars and Heat. No fantasy items, no generic "herbs and ore".

The system plugs into what already exists:

- `shared/items-catalog.js` — finished food/drink/gear already sold in shops.
  Collecting adds the **raw ingredients and materials underneath** them.
- Houses (`shared/property-catalog.js`) — gain storage + display, so buying a
  house has a gameplay reason beyond status/parking.
- Golden flamingos (20, already collectable) — become one relic set among
  several, and the template for hidden collectables.
- Heat, missions, NPC dating/companions — buffs, gifts and reputation feed
  these systems instead of inventing a parallel stat screen.
- Server-time rotation — the retention hook, designed to be nearly free on
  the server (section 8).

## 2. Item families

Six families. Each lists example items, where they spawn, and their sinks
(uses). Every item needs ≥2 sinks from its row.

### 2.1 Island pantry (ingredients)

Raw versions of what shops already sell finished. Spawn on trees/bushes,
docks, gardens, shallow water, fishing.

| Item | Source | Sinks |
|---|---|---|
| Mango, guava, key lime, coconut, island orange | fruit trees, stands' gardens | eat (small heal), cook, gift |
| Honeycomb, wild honey | hives near honey stand, mangrove edge | eat, cook, gift, sell |
| Conch, shrimp, crab, oyster | tide pools, docks, traps | cook, sell, Field Guide |
| Fish species (snapper, grouper, tarpon, mullet, …) | fishing spots, by zone/time | cook, sell, Field Guide, gift |
| Gator tail, frog legs | swamp (Mangrove Bay side), night | cook (strong buffs), sell, turn-in |
| Coffee beans, sugarcane, hot peppers | farms/gardens inland | cook, craft drinks, sell |
| Ghost orchid, bioluminescent plankton jar | night-only, swamp/beach | rare cook, gift (high charm), Field Guide |

Finished shop food stays buyable — collecting is the free-but-effort path,
shops are the convenience path. Same heal/buff definitions, one catalog.

### 2.2 Cooking (the recipe system)

Cook at diner counters, food stands (small fee or free with ingredients), and
home kitchens (best buffs, house perk). 2–4 ingredients per dish.

Buffs must plug into existing systems, not invent new stats:

- **Heat decay faster** (spicy/seafood dishes) — escape cops sooner.
- **Mission payout +%** (hearty meals) — one mission, consumed on completion.
- **Date charm +%** (sweet/fancy dishes, eaten before/with a date).
- **Sprint/swim stamina** (citrus/coffee) — traversal.
- **Fishing luck** (bait dishes) — rare species odds.
- **Full heal + armor chip** (top-tier dishes) — combat prep.

Recipes are discovered by cooking (BOTW-style experimentation: any combo
produces *something*, known combos produce named dishes with better buffs) and
logged in the Field Guide. Named dishes reuse existing catalog items where
possible (Key Lime Shake = key lime + coconut + sugarcane, etc.), so shop
menus and recipes share one definition.

### 2.3 Car parts & scrap (the "monster parts" family)

The armor you upgrade in this game is your car.

| Item | Source | Sinks |
|---|---|---|
| Spark plugs, belts, filters, batteries | junkyards, alleys, wrecked cars | repair discount, turn-in, sell |
| Chrome trim, hubcaps, hood ornaments | parked/wrecked cars, scrap piles | cosmetic unlocks, sell, display |
| Tires (worn → racing), brake kits | garages, docks, race areas | handling upgrade tiers |
| Turbo, ECU chip, nitrous bottle (rare) | smuggler caches, race wins, rare spawns | performance upgrade tiers |
| Vintage license plates (per region/year) | wrecks, barns, relic spots | collection set, house display |

Turn-ins at Pay 'n Spray / junkyard / Afterhours: part sets unlock upgrade
tiers and cosmetics that cash alone cannot buy (or buys at a steep premium).
This makes exploring alleys and junkyards worth it for car people, which is
most of the player base.

### 2.4 Outfit materials & crafting (the actual armor)

Materials: shells, sea glass, driftwood, leather, fabric, chrome, gator hide,
feathers. Craft/upgrade outfits at surf shop, outfitters, barber (fashion),
home workbench.

Outfits are perk sets, worn like armor tiers:

- **Fishing gear** — rare catch odds, bigger fish.
- **Mechanic overalls** — cheaper repairs, parts drop more often.
- **Beach kit / lifeguard** — swim/sprint, tide loot quality.
- **Biker jacket** — Heat resistance, intimidation in missions.
- **Date-night outfit / jewelry** (shells + sea glass → jewelry) — charm.
- **Smuggler coat** — contraband carries without Heat ticks.

This is where beach material stops being junk: shells and sea glass are
jewelry inputs, driftwood is furniture/decor crafting for houses.

### 2.5 Lost & found (tourist items = tiny quests)

Wedding ring, camera, passport, sunglasses, phone, hotel keycard, message
bottle. **Not sell-junk.** Each is a micro-quest:

- Return to its owner NPC → cash + reputation, sometimes a date/contact unlock.
- Message bottle → treasure map → contraband or relic cache.
- Keep/sell anyway → small cash, tiny Heat/reputation cost (a real choice).

Owners are named NPCs where possible, so lost & found doubles as a discovery
system for the dating/social layer.

### 2.6 Contraband & relics

**Contraband:** rum barrels, cigar boxes, smuggler crates, exotic car parts.
Spawn at night in mangroves/docks/caches. Carrying raises Heat slowly
(smuggler coat negates). Two opposite sinks: turn in to smugglers (faction
rep, black-market access, rare parts) or hand to police (Heat wipe, clean
rep). Same item, real choice.

**Relics (the Korok layer):** golden flamingos (existing 20), vintage
postcards, vinyl records, snow globes, region license plates, golden
coconuts (hidden everywhere). Sinks: house trophy-shelf display (visible to
visiting players), collection-page completion rewards, and golden coconuts
specifically expand bag slots (section 3). Duplicates sell or gift.

### 2.7 Field Guide (the compendium)

"Vice Key Field Guide": fish species, birds, gators/wildlife (catch, feed or
photograph to log), recipes cooked, relics found, cars spotted, outfits
crafted. Completion % per category pays milestone rewards (cash, Heat,
bag slots, cosmetics). Wildlife are entries, not inventory items — no
carrying a gator in your bag.

## 3. Bag & house storage

- **Bag:** 12 slots at start, stackable commons (ingredients/materials stack
  to 20), uniques (relics, lost items, contraband) take a slot each.
  Expand via golden coconuts (Korok-style: find → trade for slots) and
  buyable backpacks (surf shop/outfitters). Hard cap ~40 slots so houses
  still matter.
- **House storage:** fridge (pantry, bigger stacks), chest (materials/relics),
  garage shelves (car parts). Capacity scales with house tier — trailer <
  cottage < ranch < estate. This is a core reason to climb the housing ladder.
- **Display:** trophy shelf / wall mounts for relics, plates, vinyl. Visiting
  players see them. Display is a use.
- No house yet? A small storage locker at the public garage / motel so early
  players are never hard-blocked.

## 4. NPC specialists (character upgrades)

No generic stat screen. Progression = relationships with specialists; turn in
item sets to raise their tier and unlock perks:

| Specialist | Wants | Unlocks |
|---|---|---|
| Mechanic (Pay 'n Spray) | car parts | upgrade tiers, repair discounts |
| Chef (diner) | ingredients, recipes | better buffs, kitchen access |
| Fisher (docks) | fish species, bait | rare spots, fishing gear tiers |
| Lifeguard (beach) | tide loot, lost items | swim/sprint, tide table intel |
| Barber / fashion | jewelry, fabric, shells | charm outfits, date perks |
| Smuggler (night, mangroves) | contraband | black market, rare parts, coat |
| Collector (hotel) | relics, postcards, vinyl | bag slots, display pieces, cash |

Gifts to dateable NPCs use the same items with per-character favorites —
collecting feeds dating directly, and dating rewards (contacts, perks) feed
back into collecting.

## 5. Trading & market

- **NPC vendors** buy everything at base price; a **daily market board**
  (phone + market stalls) lists 3–5 "hot" items at 2–3x and 2 "cold" at
  0.5x, rotating with server day. Hoarding for a hot day is a strategy.
- **Player-to-player trade** is phase 3+: direct trade window, both confirm,
  server-validated, no auction house at first (economy + scam surface).
- Cash sinks stay ahead of faucets: cooking fees, crafting fees, backpacks,
  storage upgrades, outfit tiers. Collecting should be *a* way to earn, never
  strictly better than missions/races per hour (balance target in section 9).

## 6. Server-time rotation (the login hook)

Everything rotates deterministically from server time — no per-item state:

- **Tides:** two low tides per real day (server clock); tide pools/beach loot
  only exposed then. Lifeguard sells/forecasts the tide table.
- **Daily:** market hot/cold items, 3 "today only" spawn clusters (e.g.
  conch beds, scrap pile, fruiting trees), lost-item owner of the day.
- **Night:** contraband caches, ghost orchid, plankton, gator/frog spawns.
- **Weekly:** smuggler visit (rare parts/contraband prices), collector's
  wanted relic, fishing tournament species.
- **Seasonal:** fruit seasons, holiday items (Christmas already has cars/
  dresses — add collectable ornaments/candy that craft into seasonal decor),
  storm season washes up rare beach loot after storms.
- **Weather:** rain → frogs/honey, storm aftermath → doubloons/wreck loot.

A player who logs in tomorrow finds a measurably different island. A player
who logs in at a different *hour* also does. That is the retention loop, and
it pairs with email/push ("low tide in 1h", "smuggler tonight") later.

## 7. Spawning rules

- **Common nodes** (trees, tide pools, scrap piles): fixed authored points,
  respawn on a timer, per-player pickup (no fighting over a mango), seeded
  daily subset active so routes change.
- **Rare spawns:** seeded by (day, region, item) — same for everyone that
  day, first-come or per-player depending on rarity; collected flags stored
  per player only for rares/relics.
- **Hidden collectables** (golden coconuts, flamingos, plates): fixed
  authored hiding spots, per-player collected set, never respawn.
- Density target: something pickable every ~15–30 seconds of walking in
  settled areas, sparser but richer in swamp/mangrove/night zones. BOTW
  density is the reference; empty streets are the failure mode.

## 8. Server & data design (performance first)

- **Catalog-driven:** extend `shared/items-catalog.js` with family, stack,
  rarity, sinks, spawn tags. One definition for shop, bag, recipe, gift.
- **Inventory:** one row per (player, item) with quantity + location
  (bag/house), or a JSONB blob per player if simpler; server-authoritative,
  every grant/consume through the existing economy transaction path
  (`applyEconomyTx`-style idempotency) so dupes/retries can't duplicate items.
- **Spawns are computed, not stored:** seeded RNG from (server day/hour,
  region, node id) — client renders, server validates pickup claims against
  the same seed + distance + cooldown. No per-item rows, no ticking world
  simulation. Commons need no collected-state at all beyond a short
  per-player node cooldown.
- **Collected sets** (relics, Field Guide, recipes) are small per-player sets,
  same pattern as flamingos/`player_flags`.
- **Private interiors rule holds:** cooking/crafting/storage UIs are
  client-side menus with server-validated transactions, like shops today.
- Anti-cheat: pickup claims rate-limited, distance-checked, seed-checked;
  trade/craft/cook are atomic server transactions; market prices computed
  server-side from the day seed.

## 9. Economy guardrails

- Collecting income target: ~50–70% of mission income per hour for commons,
  spikes only from rares/market timing. It is the chill loop, not the grind.
- Every family has a non-cash sink (craft, gift, turn-in, display) so items
  leave the economy instead of only converting to cash.
- Bag/storage caps create natural hoarding limits; market rotation rewards
  selling, not infinite stockpiling.
- Contraband is the high-value exception, balanced by Heat risk.

## 10. UI

- **Bag** (phone or Tab): grid, family tabs, item card showing *its uses*
  ("Cooks into…", "Loved by…", "Turn in at…") — the no-junk rule made
  visible, so players always know why they picked something up.
- **Pickup toast:** icon + name + one-line use hint for new items.
- **Field Guide** page with category completion rings.
- **Market board** on phone + physical stalls.
- **House storage/display** menus inside home interiors.
- Map (M): optional "My Homes" already exists; add toggleable node hints only
  for *known* categories (e.g. tide pools at low tide), never exact rare
  locations — discovery stays discovery.

## 11. Phases

1. **MVP — pantry + bag + cooking.** Raw ingredients from trees/docks/water,
   bag UI, cook at diner/home, 6 buffs, sell to vendors, gifts to NPCs.
   Reuses catalog/shops/houses; mostly wiring. Proves the loop.
2. **Tide loot + outfits + Field Guide.** Tide table, shells/sea glass/
   driftwood, jewelry + outfit crafting, lost & found quests, Field Guide
   v1 (fish/recipes/relics), house storage + display, golden coconuts → bag.
3. **Car parts + contraband + specialists + market.** Scrap/part spawns,
   upgrade turn-ins, night caches + Heat carry, specialist tiers, daily
   market board, weekly smuggler/collector.
4. **Player trade + seasonal sets.** Trade window, holiday collectables,
   push/email hooks for tides/smuggler/market.

Each phase ships playable on its own; no phase depends on a later one.

## 12. Open questions for Thiago

- Bag size/cap and whether backpacks are cash, HEAT, or both.
- Cooking experimentation (any combo works) vs fixed recipe list only.
- Player trade: direct window only, or stall/auction later?
- Contraband Heat: passive tick while carrying, or only when cops see you?
- Field Guide wildlife: photograph, feed, or catch-and-release to log?
- How visible should rotation be in UI (tide countdown on phone?) vs
  discovered through NPCs.
