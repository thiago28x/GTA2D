# Heat and Afterhours Customs

Run `bun install --frozen-lockfile` and `bun run dev`. The regular local server uses Postgres by default and applies migration 012 at startup. An explicit empty `DATABASE_URL` or an isolated story playtest selects memory mode, which has no Heat purchases. The portable lab still uses local play credits.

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
- `HEAT_PUBLIC_ORIGIN` is the public HTTPS origin of the game API. Test keys also permit HTTP loopback.

Subscribe the [Stripe webhook endpoint](https://docs.stripe.com/webhooks) at `/api/shop/webhook` to `checkout.session.completed`, `charge.refunded` and `charge.dispute.closed`. For local testing, substitute the actual dev port in the following command and restart the server with the listener's signing secret.

```sh
stripe listen --events checkout.session.completed,charge.refunded,charge.dispute.closed --forward-to localhost:5173/api/shop/webhook
```

Open the Heat balance and select a USD pack. The launch offers are 200 for $1.99, 500 for $4.99, 1,200 for $9.99 and 2,800 for $19.99. Complete a [Stripe test payment](https://docs.stripe.com/testing) in the checkout tab and return to the game. Only a signed paid event matching the stored session, currency and amount credits the wallet. The return page has no account effects. Verify `payment_orders.paid_at` and one `stripe_pack` ledger transaction. Resending the event must leave the balance unchanged.

Refunds reverse Heat proportionally to cumulative refunded cents. A dispute reverses Heat on a final loss. Recovery stops at zero, unlocks remain, and later top-ups do not repay the shortfall. Review this policy as the player base grows. Monitor `payment_orders.reversed - payment_orders.recovered` for forgiven Heat. Investigate failed webhook deliveries in Stripe and retry after resolving the error.

## Adding other item types

Register a permanent unlock with a stable `category:item` ID and positive Heat price in `server/services/heat-catalog.js`. The current registry imports only premium decals, neons and vinyls. Keep performance and tradeable goods out of this catalog. Use `GET /api/shop/wallet` for balance, prices and owned IDs, and `POST /api/shop/buy` with `{ "itemId": "vinyl:itasha-ember" }` to purchase. The player and item identify a permanent purchase. Each future feature must check `player_entitlements` on the server before equipping or using an item. Consumables would require separate quantity tracking and per-purchase keys.

Run `bun test server/test/heat.test.js server/test/vehicle-ownership*.test.js server/test/vehicle-closeup-lod.test.js auto-shop/shop.test.mjs` for isolated Postgres, multiplayer and catalog tests. The payment tests use Stripe SDK signatures and simulated provider responses.
