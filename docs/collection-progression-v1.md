# Incremental collecting V1

**Review branch:** `feature/collection-progression`, based on dev `eeeaf36`. Keep isolated until Ana has playtested it. No production deploy, quests, NPC/story dependencies, trading, dates, cooking, payments, discovery dates or location history.

## Player loop

Find materials → unlock entries in the permanent Compendium → spend materials on competing upgrades or convert duplicates into collector XP → return for the next six-hour pool. Bag (B or touch icon) contains Inventory, Compendium and Upgrades. The 27 currently obtainable catalog types have rarity, stack size, at least one material recipe, and an XP/disposal path. Unavailable clothing/seasonal-preview entries do not count against completion.

- Collector level is separate from existing crime progression. First discovery: 25 XP. Convert one or all duplicates (keeps one): common 5, uncommon 10, rare 20 XP per unit. Consuming the last unit requires explicit confirmation; discoveries remain unlocked. Only physically gathered honeycomb can grant conversion XP.
- Six-hour UTC **eligibility** windows (00/06/12/18 UTC); one-minute bounded replenishment still moves and refills eligible shared stock only away from observers. Beaches, shore, salvage, treasure, wetland and grove cycles cover all variants. Fruit trees retain stable crop types and ordinary 45-second crop recovery. Auto trees supplement missing fruit varieties without altering existing assigned or authored fruit/None choices or writing map JSON. Golden flamingos retain existing yard milestones.
- A player can claim up to three copies per rare item per window across rooms and restarts; a genuinely new golden-flamingo yard milestone is exempt (existing once-only cash receipt remains intact). Luck never increases shared stock or bypasses the rare cap.
- No new cash or HEAT generation, premium multipliers, paid materials or trading. Bag begins at 12 stack slots; progression can reach 32 without any purchase.

## Permanent upgrades (10 ranks each)

Each has three alternative recipes. The current rank determines ingredient cost and effects. Costs scale by `ceil(base × (1 + 0.24 × rank))` except one-copy dress/ornament shortcuts. Every upgrade has an attainable non-premium route from the initial bag, verified at all ranks, and at least one recipe uses available materials in every Vice Key rotation. Ingredients overlap across recipes and competing XP conversion.

| Upgrade | Effect per rank | Rank 1 example |
| --- | --- | --- |
| Endurance | +3% sprint speed (there is no stamina simulation yet) | 10 mango + 5 honeycomb |
| Lucky Hands | +2 percentage points chance of an extra personal rare copy, within the same claim cap | 5 blue conch + 1 pearl |
| Motorhead | +2% road vehicle acceleration, no top-speed or aircraft/boat bonus | 5 spark plug + 3 hubcap |
| Deep Pockets | +2 stack slots | 3 hubcap + 5 sea glass |
| Island Native | +5% swim speed | 5 coconut + 3 red crab |
| Treasure Hunter | +10% detection radius for small world finds; physical pickup range unchanged | 8 sea glass + 1 doubloon |

The authoritative on-foot/indoor/swim/road-vehicle simulation and client prediction apply the same bounded ranks. Distant hints use shared tiny glint geometry rather than additional detailed models. These are V1 tuning values, not measured economy balance; adjust after representative play sessions.

## Persistence and authority

Collection metadata is additive in the existing JSONB player_flags row `collection:v1`, initialized once from existing inventory and flamingo flags behind the account lock. First discovery and personal bonus are committed with the physical pickup inventory/receipt. Mutations require the authenticated room player, exact revision, relevant quantities/rank, allowed recipe and request ID. Debits, rank/XP and receipt are atomic; recent receipts replay without another debit and older stale revisions cannot spend. Player data is delivered only to that player. Solo uses the same rules in its disposable session; online database state survives reconnect and process restart. No destructive database migration.

## Validation and review

- Real authored Vice Key simulation: all six fruit types are harvestable; all 27 playable entries appear across a simulated week. Each six-hour window exposes 20 distinct items including fruit, so one sweep cannot complete the book. Existing roads and map geometry were untouched.
- Focused tests exercise alternate recipe coverage and bag affordability at every rank, clock windows, personal bonus/cap, first-time flamingo flags, last-copy and bulk conversion, duplicate/stale/concurrent requests, private WebSocket receipts and rejoin, disposable PostgreSQL rollback and restart, and real movement effects.
- Actual Chromium game: used the E interaction for an animated crab, opened the bag, confirmed last-copy conversion (25→30 XP), saw the entry remain unlocked, used seeded recipe materials to click Deep Pockets and observed 12→14 slots. Treasure Hunter also updated the actual player rank to 1, and Escape restored control. Desktop 1280×800 and real touch taps on the 844×390 landscape game (Bag and Upgrades) checked; no browser runtime exceptions. Recipe seed was a QA fixture, not a claim of a full grind playthrough.
- Deferred after V1: actual handheld performance and session-length balance, player-facing storage/display, additional recipes, market and story integration. No production or dev merge in this feature branch.

### Regression results

- Final focused run: **41 passed, 0 failed** (3,128 assertions, 12 files), including real WebSocket account isolation, PostgreSQL rollback/restart, all recipe paths present in each Map 1 rotation, lazy detection rendering and release bundling.
- The broader run on the immediately preceding integrated candidate: **1,411 passed / 14 failed** (1,425 tests). Ten failures match previously documented map/art/traffic/steering debt. Two WebSocket lifecycle failures were reproduced on untouched `eeeaf36` in the same cloud environment; the remaining story admission and global-chat timing failures both passed the final focused rerun. No new reproducible collectibles regression was found. The whole suite is not green.
