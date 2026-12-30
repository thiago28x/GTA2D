# Heat and Afterhours Customs

Run `bun install --frozen-lockfile` and `bun run dev`. The regular local server uses Postgres by default and applies migrations 012 and 013 at startup. An explicit empty `DATABASE_URL` or an isolated story playtest selects memory mode, which has no Heat purchases. The portable lab still uses local play credits.

## In the game

1. Log in or create an account. On each UTC date, the first login, game connection or wallet visit adds 10 Heat. A saved session can earn it without signing in again.
2. Pick a car and paint at Vice Key Auto Sales. Buy & drive seats you in the car outside. Each purchase reserves one of four free public garage spaces. If all delivery spots are blocked, retrieve the car from the garage. You can also customize a stored car there. Drive to the Afterhours storefront at X 162.5, Z 6. Stop by the west doors and press E or tap Customs.
3. Preview any compatible build. Confirm each permanent Heat unlock, then confirm the cash work order. Cash parts are reusable on that car. Heat items carry over to every compatible car on the account. Pay ’n Spray remains separate.
4. To test with a larger balance, sign in with an account listed in `ADMIN_EMAILS` on the local server. In `/admin.html`, choose **Grant Heat** on the intended player. The route requires a direct loopback request and a real admin session. Impersonated sessions cannot transact in Heat.

## Garage recovery

Press E at the car’s home garage. **Retrieve & drive** puts you behind the wheel of a stored car. **Recall & drive** brings an unattended car back for free. Opening the garage returns missing or wrecked cars to their reserved spaces with their saved paint and upgrades. If the exit is blocked, the car stays stored until you try again.

The list refreshes every five seconds while another player is driving or a previous server may still have the car. A crashed server’s reservation becomes eligible for recovery 15 seconds after its last heartbeat.

## Afterhours exterior

The placeholder uses the `afterhoursCustoms` recipe in `buildings3d/recipes.js`. Replace its exterior in the building generator and retain `house:afterhoursCustoms` on map objects. Client and server derive the entrance six local units along +Z in `extractCustomsFromMap`. Update the collider in `shared/island-layout.js` if the footprint changes.

## Stripe card checkout

Use Stripe test mode and an isolated database before enabling live payments. Configure server environment variables only. The browser needs no Stripe key.

- `STRIPE_SECRET_KEY` holds the server API key.
- `STRIPE_WEBHOOK_SECRET` holds the signing secret for this endpoint. A local Stripe CLI listener has its own secret.
- `HEAT_PUBLIC_ORIGIN` is the public HTTPS origin serving the game and /payments.html, where players sign in. Test keys also permit HTTP loopback.

Subscribe the [Stripe webhook endpoint](https://docs.stripe.com/webhooks) at `/api/shop/webhook` to `checkout.session.completed`, `charge.refunded` and `charge.dispute.closed`. For local testing, substitute the actual dev port in the following command and restart the server with the listener's signing secret.

```sh
stripe listen --events checkout.session.completed,charge.refunded,charge.dispute.closed --forward-to localhost:5173/api/shop/webhook
```

Open the Heat balance and select a USD pack. The launch offers are 200 for $1.99, 500 for $4.99, 1,200 for $9.99 and 2,800 for $19.99. Complete a [Stripe test payment](https://docs.stripe.com/testing) in the checkout tab and return to the game. Only a signed paid event matching the stored session, currency and amount credits the wallet. The return page has no account effects. Verify `payment_orders.paid_at` and one `stripe_pack` ledger transaction. Resending the event must leave the balance unchanged.

Refunds reverse Heat proportionally to cumulative refunded cents. A dispute reverses Heat on a final loss. Recovery stops at zero, unlocks remain, and later top-ups do not repay the shortfall. Review this policy as the player base grows. Monitor `payment_orders.reversed - payment_orders.recovered` for forgiven Heat. Investigate failed webhook deliveries in Stripe and retry after resolving the error.

## Discord join reward

Joining the Turbo Vice Discord server awards 100 HEAT, once per game account
and once per Discord account. The showroom HEAT section shows the banner when
configured. Flow: `POST /api/discord/start` (signed-in player) returns a
Discord OAuth2 authorize URL (`identify guilds.join`, HMAC state bound to the
player); `GET /api/discord/callback` exchanges the code, adds the player to
the guild with the bot token (201 joined / 204 already member both count),
then credits the ledger (`reason='discord_join'`, idempotency key
`heat:discord:<discord_user_id>`) in the same transaction as the
`discord_links` row (migration 025), so leave/rejoin and alt accounts cannot
farm it. Env: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`,
`DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID`, `DISCORD_INVITE_URL`,
`DISCORD_REWARD_HEAT` (default 100). The Discord app needs redirect URI
`https://turbovice.online/api/discord/callback` and its bot must be in the
guild with Create Instant Invite permission.

## Adding other item types

Register a permanent unlock with a stable `category:item` ID and positive Heat price in `server/services/heat-catalog.js`. The current registry imports only premium decals, neons and vinyls. Keep performance and tradeable goods out of this catalog. Use `GET /api/shop/wallet` for balance, prices and owned IDs, and `POST /api/shop/buy` with `{ "itemId": "vinyl:itasha-ember", "expectedHeat": 800 }` to purchase. The optional displayed quote is strictly validated against the current server price; stale prices return `PRICE_CHANGED` before any debit (legacy callers may omit it). The player and item identify a permanent purchase. Each future feature must check `player_entitlements` on the server before equipping or using an item. Consumables would require separate quantity tracking and per-purchase keys.

Run `bun test server/test/heat.test.js server/test/vehicle-ownership*.test.js server/test/vehicle-closeup-lod.test.js auto-shop/shop.test.mjs` for isolated Postgres, multiplayer and catalog tests. The payment tests use Stripe SDK signatures and simulated provider responses.

## Payment receipts and admin reports

Open **Payments** in the lobby or **View payment history** in the Heat shop. A receipt shows the original pack, amount, date, order ID and any recorded reversal. The return page and shop check the same order. Only the signed webhook credits Heat. Leaving checkout can leave an unpaid attempt in the list until the session expires.

Sign in as an admin on loopback and open **Payments** in /admin.html. **Top spenders** ranks players by net USD for the selected purchase dates. **All payments** lists individual confirmed orders. Search by username, player ID or exact order ID. Time ranges are rolling windows. Reports include fully reversed purchases in gross sales and buyer counts. Net spend follows the game's cumulative reversal policy, counting the largest recorded refund or lost dispute per order, capped at the purchase amount. It excludes Stripe fees and is not a payout statement.

Migration 013 runs on server startup. It separates live and test purchases using the Stripe session mode. Older payments without a verified mode appear under **Unclassified**. Historical reversal amounts recorded only in Heat show unknown net spend.

## Heat follow-up checklist

### Before live checkout

- [ ] Complete an end-to-end Stripe test-mode purchase on the deployed game origin. Check desktop and mobile Safari, including blocked pop-ups, cancellation, returning signed out and closing the shop before confirmation. Match the receipt ID to the admin order, one wallet credit and the test revenue total.
- [ ] Test a webhook arriving after a server restart and a timeout after Stripe creates a session but before the database saves its ID. Verify retrying the same order recovers the session and credits exactly once. Add an alert for unmatched events and a support procedure for paid orders still awaiting confirmation.
- [ ] Test simultaneous purchases and installs from two devices, including a lost response after a successful unlock. Reopening the shop should show one debit and the same permanent entitlement on both devices.
- [ ] Check a partial refund followed by a lost dispute against the actual Stripe transactions. The current largest-reversal rule can undercount separate losses on one payment. Reconcile those cases before using the dashboard for accounting.

### Player experience

- [ ] Add a Heat activity list for daily rewards, grants, unlocks and reversals. Keep card receipts available separately. Verify that the entries add up to the displayed balance.
- [ ] Distinguish a newly awarded daily reward from an already collected reward in the lobby. Test leaving the lobby open across midnight UTC.
- [x] The existing 200 HEAT starter pack can unlock the Vice Flamingo decal (200 HEAT). Other decals remain 300, neon 500 and vinyl 800. The existing USD offers are unchanged.
- [ ] Localize receipts, shop prompts and payment errors into Portuguese and Spanish. Verify long labels on small screens.
- [ ] Check new cosmetics from a second player's camera at different distances and after a garage recall. Add release dates in `auto-shop/catalog.js` for items that should carry the 30-day **New** badge.

### As the player base grows

- [ ] Review forgiven Heat and repeat reversals before changing the forgiving refund policy. Track affected orders, total unrecovered Heat and repeat accounts. Preserve existing unlocks under the current policy.
- [ ] Reconcile unclassified historical orders with provider records where available. Keep unknown reversal amounts explicit until verified.
- [ ] Before adding another item category, test its server-side entitlement check and cross-car compatibility. Decide whether ownership is permanent or quantity-based before using the existing purchase endpoint.


## Christmas ’26 collector cars

The seasonal showroom uses separate HEAT-only offers rather than the generic aftermarket unlock endpoint. Price, sale cutoff and availability come from the authoritative seasonal catalog. A car purchase is one debit and one durable owned vehicle per account/SKU, with a receipt. It needs no cash or active game room; if all compatible garages are occupied, the car stays owned pending free assignment. Claim from the showroom or Vice Key garage. Existing wallet packs and verified Stripe workflow are unchanged; a top-up is not a car purchase and never automatically buys a car. Purchase expiration does not end ownership. No resale, transfer or automatic cash refund. See [the seasonal purchase plan](holiday-2026-purchase-plan.md).

For local dev playtesting, Admin → Create test user → Play as supports seasonal test purchases with granted test HEAT. Play As can view the selected player's wallet and park cars they already own. It never initiates Stripe checkout or grants daily HEAT. Test spending remains blocked for profiles with live or unclassified payment activity or unrecovered reversals. Normal signed-in accounts can purchase directly on production after deployment. Admin → Economy shows the real sold count, HEAT spent and pending garage delivery count per seasonal SKU; pack receipts remain separate.

### Collector purchase journey

The landing page displays the seasonal link and minimum price only while a server offer is available; the regular showroom link stays after expiration. Visitors see Sign in to buy and return to their selected item, with no auto-spend. Purchase confirmation explains the limited purchase window, one copy per account and permanent ownership; receipts identify the exact garage or pending assignment and give a Find car in game action. The game menu and phone link to the showroom without closing the game. Profile → My collector cars displays server-confirmed ownership, garage labels and route/assignment actions. An account-scoped browser hint is validated against the current authenticated account's actual receipt and authored garage before marking a route; it never spawns cars, grants items, changes the active account, or buys anything. Payment receipt sign-in preserves only a validated order UUID and returns to the same receipt.


## Permanent showroom cars

All six ordinary showroom vehicles have permanent direct HEAT offers: Gulf **200**, Camero SS **500**, Skyline R34 **800**, Vice Rosa **1,200**, Countash **1,800**, Baguette Chirp **2,800**. These are native HEAT prices in `shared/seasonal-car-offers.js`, separate from their cash dealer prices, where applicable. No seasonal cutoff or required active game room. Each offer grants a new ordinary-stock car once per account; existing cash dealer copies remain independent. Normal paint and supported upgrades are unchanged. The car is immediately assigned an accessible garage or kept permanently owned awaiting free garage assignment. Stock receipts use edition `showroom-permanent`, owned-car acquisition type `showroom`, and HEAT ledger reason `showroom_vehicle_purchase`; Christmas receipts retain their distinct edition and `seasonal_vehicle_purchase` reason. Both use the same atomic receipt, idempotency and free delivery APIs. Admin → Economy displays authoritative prices, non-test sales, HEAT spent, pending garage deliveries and test units separately by edition. `SHOWROOM_CARS_PAUSED=1` optionally pauses new permanent purchases without affecting ownership or claims; it does not control Christmas sales.
