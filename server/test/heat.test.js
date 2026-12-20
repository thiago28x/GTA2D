import { expect, test } from "bun:test";
import Stripe from "stripe";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";
import { createGameServer } from "../index.js";
import { createShopRoutes } from "../http/shop-routes.js";
import { checkout, processEvent } from "../services/heat-payments.js";
import { CARS, stock } from "../../auto-shop/catalog.js";
import { applyUpgradesToSpec } from "../../shared/vehicle-registry.js";
import { C2S, PROTOCOL_VERSION, S2C } from "../../shared/protocol.js";
import { extractCustomsFromMap } from "../../shared/vehicle-ownership.js";

test("Heat and live builds use separate ledgers, serialize purchases and survive Stripe retries", async () => {
  const pg = await startDisposablePostgres();
  let server, ws;
  try {
    server = await createGameServer({
      databaseUrl: pg.databaseUrl,
      host: "127.0.0.1",
      port: 0,
      adminEmails: ["boss@test.dev"],
      trafficCount: 0,
      serveStatic: true,
    });
    const { url, store } = server,
      sql = store.sql;
    const post = async (path, body, token) => {
      const res = await fetch(url + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify(body),
      });
      return res.json();
    };
    const signup = (name) =>
      post("/auth/signup", { email: name + "@test.dev", password: "Password123!", username: name });
    const admin = await signup("boss"),
      { user, token } = await signup("driver");
    const read = async () =>
      (await fetch(url + "/api/shop/wallet", { headers: { Authorization: "Bearer " + token } })).json();
    const grant = { playerId: user.id, amount: 1090, idempotencyKey: "grant-one" };
    const first = await read();
    expect(first.dailyReward.amount).toBe(10);
    expect(first.dailyReward.nextAt).toBeGreaterThan(Date.now());
    expect((await read()).balance).toBe(10);
    expect((await post("/api/shop/grant", grant, token)).error).toBe("FORBIDDEN");
    await Promise.all([1, 2].map(() => post("/api/shop/grant", grant, admin.token)));
    expect((await read()).balance).toBe(1100);
    const buy = (itemId) => post("/api/shop/buy", { itemId, price: 1 }, token);
    expect((await buy("engine:race")).error).toBe("UNKNOWN_HEAT_ITEM");
    const vinyl = "vinyl:itasha-ember";
    await Promise.all([buy(vinyl), buy(vinyl)]);
    expect((await read()).balance).toBe(300);
    expect((await buy("neon:prism-pulse")).error).toBe("INSUFFICIENT_HEAT");
    expect((await buy("decal:salty-parrot")).balance).toBe(0);

    const car = CARS.find((c) => c.id === "redHatchback"),
      build = stock(car);
    build.options.vinyl = "itasha-ember";
    expect(applyUpgradesToSpec(car.base, { build })).toEqual(car.base);
    build.options.engine = "street";
    await sql`UPDATE players SET money=4000 WHERE id=${user.id}`;
    const [vehicle] = await sql`INSERT INTO owned_vehicles(owner_player_id,vehicle_model,status,garage_id)
      VALUES (${user.id},'redHatchback','stored','vk-public-garage-1') RETURNING id`;
    ws = new WebSocket(server.wsUrl + "?token=" + token);
    await new Promise((resolve, reject) => {
      ws.onopen = () =>
        ws.send(JSON.stringify({ type: C2S.JOIN, protocol: PROTOCOL_VERSION, regionId: "vice-key-1" }));
      ws.onmessage = ({ data }) => {
        const msg = JSON.parse(data);
        if (msg.type === S2C.WELCOME) resolve();
        if (msg.type === S2C.ERROR) reject(Error(msg.code));
      };
      ws.onerror = reject;
    });
    const player = server.room.players.get(user.id);
    const { garages } = await (
      await fetch(url + "/api/vehicles", { headers: { Authorization: "Bearer " + token } })
    ).json();
    const garage = garages.find((g) => g.id === "vk-public-garage-1");
    player.x = garage.x;
    player.z = garage.z;
    const retrieve = await post("/api/garages/" + garage.id + "/retrieve", { vehicleId: vehicle.id }, token);
    expect(retrieve.ok, JSON.stringify(retrieve)).toBe(true);
    const shop = extractCustomsFromMap(server.room.map)[0];
    const install = (key, expectedCash = 3400) =>
      post(
        "/api/vehicles/" + vehicle.id + "/upgrade",
        {
          garageId: shop.id,
          build,
          expectedCash,
          idempotencyKey: key,
        },
        token,
      );
    expect((await install("away")).error).toBe("TOO_FAR");
    const entity = server.room.getOwnedVehicleEntity(vehicle.id);
    player.x = entity.x = shop.x;
    player.z = entity.z = shop.z;
    build.options.neon = "prism-pulse";
    expect((await install("fake")).error).toBe("ENTITLEMENT_REQUIRED");
    build.options.neon = "stock";
    expect((await install("fake", 0)).error).toBe("PRICE_CHANGED");
    expect((await install("real")).money).toBe(600);
    expect((await install("real")).idempotentReplay).toBe(true);
    expect(entity.upgrades.build.options.vinyl).toBe("itasha-ember");
    expect(entity.spec.accel).toBeGreaterThan(car.base.accel);
    build.options.engine = "stock";
    expect((await install("swap", 0)).money).toBe(600);
    build.options.engine = "street";
    expect((await install("back", 0)).money).toBe(600);

    // Losing the live entity must never lose a paid build or charge again.
    server.room.despawnOwnedVehicle(vehicle.id);
    player.x = garage.x;
    player.z = garage.z;
    const recovered = await post("/api/garages/" + garage.id + "/retrieve", { vehicleId: vehicle.id }, token);
    expect(recovered.vehicle.id).toBe(vehicle.id);
    expect(recovered.vehicle.upgrades.build.options.vinyl).toBe("itasha-ember");
    expect(recovered.vehicle.upgrades.build.options.engine).toBe("street");
    expect(server.room.getOwnedVehicleEntity(vehicle.id).driverId).toBe(user.id);
    expect((await read()).cash).toBe(600);
    expect((await read()).balance).toBe(0);

    const stripe = new Stripe("sk_test_fake");
    const secret = "whsec_test";
    const route = createShopRoutes({ store, provider: { stripe, secret } });
    const webhook = async (event, valid = true) => {
      const payload = JSON.stringify(event);
      const signature = await stripe.webhooks.generateTestHeaderStringAsync({
        payload,
        secret: valid ? secret : "invalid",
      });
      const req = new Request(url + "/api/shop/webhook", {
        method: "POST",
        body: payload,
        headers: { "stripe-signature": signature },
      });
      return (await route(req, new URL(req.url), {})).status;
    };
    let session;
    stripe.checkout.sessions.create = async (options) => {
      session = {
        id: "cs_" + options.metadata.heat_order,
        metadata: options.metadata,
        mode: "payment",
        currency: "usd",
        amount_total: options.line_items[0].price_data.unit_amount,
        payment_intent: "pi_" + options.metadata.heat_order,
        payment_status: "paid",
      };
      return { ...session, url: "https://checkout.stripe.com/example" };
    };
    stripe.paymentIntents.retrieve = async (id) => ({ id, metadata: session.metadata });
    const provider = { stripe, origin: url };
    await checkout(sql, provider, user.id, 500, "pack-one");
    const paid = { type: "checkout.session.completed", id: "evt_paid", data: { object: session } };
    expect(await webhook(paid, false)).toBe(400);
    expect((await read()).balance).toBe(0);
    expect(await webhook(paid)).toBe(200);
    expect(await webhook(paid)).toBe(200);
    expect(await webhook({ ...paid, id: "evt_same_session" })).toBe(200);
    expect((await read()).balance).toBe(500);
    await buy("neon:prism-pulse");
    const refund = (id) => ({
      type: "charge.refunded",
      id,
      data: { object: { amount_refunded: 499, payment_intent: session.payment_intent } },
    });
    await processEvent(sql, stripe, refund("evt_refund"));
    expect((await read()).balance).toBe(0);
    expect((await read()).owned).toContain("neon:prism-pulse");
    await checkout(sql, provider, user.id, 500, "pack-two");
    await processEvent(sql, stripe, refund("evt_first"));
    await webhook({ ...paid, id: "evt_late", data: { object: session } });
    expect((await read()).balance).toBe(0);
    await checkout(sql, provider, user.id, 500, "pack-three");
    await webhook({ ...paid, id: "evt_paid_three", data: { object: session } });
    const partial = refund("evt_partial");
    partial.data.object.amount_refunded = 100;
    expect(await webhook(partial)).toBe(200);
    expect((await read()).balance).toBe(400);
    expect(await webhook({ ...partial, id: "evt_repeat_partial" })).toBe(200);
    expect((await read()).balance).toBe(400);
    const dispute = {
      type: "charge.dispute.closed",
      id: "evt_dispute",
      data: {
        object: {
          status: "lost",
          payment_intent: session.payment_intent,
          amount: 499,
        },
      },
    };
    expect(await webhook(dispute)).toBe(200);
    expect(await webhook(dispute)).toBe(200);
    expect((await read()).balance).toBe(0);
    const [sum] = await sql`SELECT sum(amount) AS total FROM economy_entries e JOIN economy_accounts a
      ON a.id=e.account_id WHERE a.owner_player_id=${user.id} AND currency_code='HEAT'`;
    expect(Number(sum.total)).toBe(0);
  } finally {
    ws?.close();
    await server?.stop();
    await pg.stop();
  }
}, 25000);
