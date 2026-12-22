# Vice Key economy: what a price buys

**Initial housing audit (historical baseline).** The active balancing rules are now in [MMO economy balance](mmo-economy-balance.md); the table below records the pre-rebalance prices for comparison. Open **Admin → Economy** for the current price book. It reads the same catalog objects, venue menus, address definitions and mission rewards the game uses. Map 1 deed prices include valid saved map-editor overrides. The dashboard is read-only and does not create wallets, read player histories or initiate purchases.

## Denominators that actually work

- **One successful repeat Alvarez taxi shift pays $400 game cash.** The contract is `taxi_diner_shift` in `data/missions/contracts.json`. The live mission service permits repeated payment for this one after Marta's trial. Its timeout fails the fare. **Marta’s $350 trial is a first clear; its late payout is $175.** Do not extrapolate that trial into a recurring income stream.
- **One UTC login claim earns 10 HEAT.** A login day is not a game session, and HEAT cannot be bought with game cash. Wanted stars/Crime Points are not this currency.
- **USD only pays for HEAT packs.** A dual-price deed consumes *both* its game cash and its HEAT; the price book compares each component independently. The local test purchase gate is not a production shop.
- All comparisons below are arithmetic against gross payouts, **not recorded play time**. Ordinary accounts start with $500 (`server/db/schema.sql`); the isolated Wake Up Broke setup can start at $0. State which setup is being tested. Story cash, level-ups and collectibles can accelerate a first purchase but cannot be treated as infinite job income.

## Cross-system ladder at the pulled dev baseline

| What the player gets | Current cost or reward | Practical meaning |
|---|---:|---|
| Groceries / casual dates | Orange $4; diner meal $20; coffee $6 each; diner date $12 coffee or $40 meals; bar date $24 beers or $40 rum | Two portions really are charged at the venue unit price. Even the most expensive date order shown uses 10% of one fare. Leave these alone. |
| Routine maintenance | Sudden Foam $50; basic respray $100; street color $350 | ⅛–⅞ of a fare. Premium visual finishes run to $3,600 (9 fares): optional, clearly separate from a basic repair. |
| Starter cars | Dealer hatch $400; muscle $1,200; Skyline $3,500 | 1, 3, 8.75 fares. Model values in Cars 3D are $3,900, $38,000 and $165,000 respectively. Only the first set is charged. Preserve the editor authored values; treat the three stickers as starter offers for this trial. |
| First performance parts | Sport pads $2,200; Street ECU $3,400; quick-spool turbo $6,400 | 5.5, 8.5, 16 fares. A single early turbo absorbs **91% of the starter trailer target**. This is the clearest cash price mismatch. |
| Story home / starter trailer | Oyster Mill granted by story, 1 driveway; second, separately purchased trailer $7,000, 1 driveway | Settlement is not another sticker price. $7,000 = 17.5 gross fares or 18 whole successful fares from zero, before any other earnings or expenses. Existing 4 public bays remain usable. |
| Small homes / first two-car homes | $12,000–$16,500 for single-bay homes; $18,000 and $23,000 for cash-only two-bay homes | 30–41.25 fares for single bays, 45 and 57.5 for two bays. Cash-only two-bay homes have the same practical capacity as prestige homes. |
| Prestige Map 1 homes | $32,000 + 1,200 HEAT and $42,000 + 1,800 HEAT | Respectively 80 and 105 fares **plus** 120 or 180 distinct UTC login claims from zero if no paid HEAT is used. Clearly mark both currency costs, not an estimate in USD. |
| Premium decals / neon / vinyl | 300 / 500 / 800 HEAT | 30 / 50 / 80 login claims. $1.99 USD buys 200 HEAT, which cannot unlock the cheapest cosmetic alone; disclose the shortfall before checkout. |
| Level-ups, collectibles and transfers | One-time milestone awards; money pickups respawn; peer gifts/stakes move cash between players | A transfer or return of escrow is not new money. Track it separately from earned progression. First-clear debt/optional route bonuses should not be summed as unconditional rewards. |

**Reference data is not inventory.** 41 home model valuations ($4,500–$2.25m) are not 41 purchasable addresses. The playtest includes 10 validated Map 1 addresses: 1 story reward, 7 cash purchases, 2 dual-currency purchases. The dashboard separately displays 113 vehicle model references, the three dealer stickers, model-limited Afterhours parts, per-venue prices, shop specials and the four date order types. “Gameplay” denotes an actual gameplay pricing path, not a promise that every venue/model is near the player; stock, unlock, location, compatible model and storage rules still apply. `auto-shop/catalog.js`’s lab-only starter budget is not player income.

## Initial tuning proposals (historical; superseded by active balance rules)

1. **Test the first part tier, not a global discount.** Against the $400 baseline, try pads at **$400–800**, ECU at **$800–1,200**, turbo at **$1,600–2,400**. Retain race-tier options initially as aspirational sinks. Compare newcomer upgrade adoption and whether they still save for a first home. Don't inflate the dealer prices to match model-editor values.
2. **Test the $7,000 trailer against net cash.** Four to six substantial sessions from a zero starting balance require roughly **$1,167–1,750 saved per session**. Record start/end wallet, length, successful/failed repeat fares, first-clear income and expenses (especially first car, parts and other one-off purchases). Test a moderate player who upgrades and one who saves. Transfer, admin-grant and paid balances don't count as earned progression. If testers consistently miss the target *after normal spending*, compare actual net savings before adjusting either the deed or job rewards.
3. **Don't sell utility to solve a prestige problem.** Leave affordable homes cash-only, compare free 2-bay home access against premium 2-bay access, and label 120–180 login claims explicitly. If testers consider that unattainable, try a modest earnable HEAT objective or lower prestige requirements separately. Neither change is activated here. Avoid bundling or repricing HEAT packs during a housing playtest: a live payment change has different consequences.
4. **Stories and editor values are separate tools.** Completing Redban and receiving a driveway must never debit a deed price. Future mansion offers require a real map address, tested access and validated physical bays; no model-only estimate should unlock storage.

Implementation coverage and replay/garage tests: [housing ownership plan](housing-ownership-plan.md). Dashboard coverage: `bun test server/test/economy-dashboard.test.js`. The initial housing pass did not change existing prices; the subsequent balance pass did so as described in the active guide.
