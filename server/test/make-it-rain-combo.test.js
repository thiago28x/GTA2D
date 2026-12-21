import { describe, test, expect } from "bun:test";
import {
  createVisit,
  interactInside,
  MAKE_IT_RAIN_ACTION,
  MAKE_IT_RAIN_COMBO_WINDOW_MS,
  makeItRainTier,
} from "../../shared/interior-service.js";

function makeStore(startingMoney = 500) {
  let money = startingMoney;
  const txs = [];
  return {
    get money() { return money; },
    txs,
    async applyEconomyTx(tx) {
      if (money + tx.deltaMoney < 0) return { ok: false, error: "INSUFFICIENT_FUNDS", money };
      money += tx.deltaMoney;
      txs.push(tx);
      return { ok: true, money, idempotentReplay: false };
    },
  };
}

describe("make it rain — Tiered Club Hype combo", () => {
  test("maps combo counts to the exact Club Hype tiers", () => {
    expect(makeItRainTier(1)).toMatchObject({ multiplier: 1, cost: 5, label: "WARMING UP" });
    expect(makeItRainTier(2)).toMatchObject({ multiplier: 1, cost: 5, label: "WARMING UP" });
    expect(makeItRainTier(3)).toMatchObject({ multiplier: 2, cost: 10, label: "BIG SPENDER" });
    expect(makeItRainTier(5)).toMatchObject({ multiplier: 2, cost: 10, label: "BIG SPENDER" });
    expect(makeItRainTier(6)).toMatchObject({ multiplier: 5, cost: 25, label: "VIP" });
    expect(makeItRainTier(9)).toMatchObject({ multiplier: 5, cost: 25, label: "VIP" });
    expect(makeItRainTier(10)).toMatchObject({ multiplier: 10, cost: 50, label: "HIGH ROLLER" });
    expect(makeItRainTier(15)).toMatchObject({ multiplier: 10, cost: 50, label: "HIGH ROLLER" });
  });

  test("escalates deductions through x1 -> x2 -> x5 -> x10 and resets after idle window", async () => {
    const store = makeStore(500);
    const visit = createVisit("bar", "bar-1");
    const player = { id: "p1", money: 500, interior: visit, law: { hp: 100 }, armor: 0, lastTransactAt: 0 };

    const expectedCosts = [5, 5, 10, 10, 10, 25, 25, 25, 25, 50];
    const expectedMults = [1, 1, 2, 2, 2, 5, 5, 5, 5, 10];
    for (let i = 0; i < expectedCosts.length; i++) {
      player.lastTransactAt = 0; // bypass 280ms cooldown in unit test
      const res = await interactInside(store, player, {
        visitId: visit.visitId,
        action: MAKE_IT_RAIN_ACTION,
        txId: `tx-${i}`,
      });
      expect(res.ok).toBe(true);
      expect(res.combo).toBe(i + 1);
      expect(res.cost).toBe(expectedCosts[i]);
      expect(res.multiplier).toBe(expectedMults[i]);
    }
    expect(player.money).toBe(500 - 190);

    // Expire combo window and verify reset back to x1 ($5).
    visit.rainCombo.lastAt = Date.now() - MAKE_IT_RAIN_COMBO_WINDOW_MS - 100;
    player.lastTransactAt = 0;
    const resetRes = await interactInside(store, player, {
      visitId: visit.visitId,
      action: MAKE_IT_RAIN_ACTION,
      txId: "tx-reset",
    });
    expect(resetRes.ok).toBe(true);
    expect(resetRes.combo).toBe(1);
    expect(resetRes.multiplier).toBe(1);
    expect(resetRes.cost).toBe(5);
  });

  test("insufficient funds returns needed cost without advancing combo", async () => {
    const store = makeStore(12);
    const visit = createVisit("tikiBar", "tiki-1");
    const player = { id: "p2", money: 12, interior: visit, law: { hp: 100 }, armor: 0, lastTransactAt: 0 };

    const r1 = await interactInside(store, player, { visitId: visit.visitId, action: MAKE_IT_RAIN_ACTION, txId: "a1" });
    expect(r1.ok).toBe(true);
    player.lastTransactAt = 0;
    const r2 = await interactInside(store, player, { visitId: visit.visitId, action: MAKE_IT_RAIN_ACTION, txId: "a2" });
    expect(r2.ok).toBe(true);
    player.lastTransactAt = 0;
    // Now at $2, next press is x2 ($10) -> should fail with cost 10 and keep combo at 2.
    const r3 = await interactInside(store, player, { visitId: visit.visitId, action: MAKE_IT_RAIN_ACTION, txId: "a3" });
    expect(r3).toMatchObject({ ok: false, code: "INSUFFICIENT_FUNDS", cost: 10, multiplier: 2, tierLabel: "BIG SPENDER" });
    expect(visit.rainCombo.count).toBe(2);
    expect(player.money).toBe(2);
  });

  test("rejects make_it_rain outside bars", async () => {
    const store = makeStore(100);
    const visit = createVisit("grocery", "groc-1");
    const player = { id: "p3", money: 100, interior: visit, law: { hp: 100 }, armor: 0, lastTransactAt: 0 };
    const res = await interactInside(store, player, { visitId: visit.visitId, action: MAKE_IT_RAIN_ACTION, txId: "g1" });
    expect(res).toMatchObject({ ok: false, code: "UNKNOWN_TRANSACTION" });
    expect(player.money).toBe(100);
  });
});
