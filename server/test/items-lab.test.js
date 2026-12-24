import { describe, expect, test } from "bun:test";
import { ITEMS, resolveMenu } from "../../shared/items-catalog.js";
import { COLLECTING_ITEMS } from "../../shared/collecting-items.js";
import { isAllowedStaticPath } from "../http/static-policy.js";
import { resolve } from "node:path";
import { createGameServer } from "../index.js";
import { createItemsLabRoutes } from "../http/items-lab-routes.js";
import { createItemsLab, ROTATION_MS } from "../services/items-lab.js";

const base = Date.parse("2026-12-23T12:00:00Z");
const labAt = (ms = base) => {
  let time = ms;
  return { lab: createItemsLab({ now: () => time, runId: "test" }), jump: value => { time = value; } };
};
const claim = (lab, slot, playerId = "A") => lab.mutate({ action: "claim", playerId, dropId: slot.dropId });
const getItem = (lab, id) => lab.view().catalog.find(item => item.id === id);

describe("Items Lab", () => {
  test("uses catalog IDs, localizations, and distinct stackable conch variants without listing them at game shops", () => {
    const variants = Object.entries(COLLECTING_ITEMS).filter(([, item]) => item.group === "conch");
    expect(variants.map(([id]) => id)).toEqual(["conch-blue", "conch-orange", "conch-white"]);
    expect(new Set(variants.map(([, item]) => item.color)).size).toBe(3);
    for (const [id, item] of Object.entries(COLLECTING_ITEMS)) {
      expect(ITEMS[id].label).toBe(item.label);
      for (const lang of ["en", "pt-BR", "es", "it"]) expect(item.labels[lang]).toBeTruthy();
      if (item.spawn) expect(item.inventory.kind).toBe("stack");
    }
    expect(ITEMS.honeycomb.price).toBe(7);
    expect(ITEMS.honeycomb.heal).toBe(18);
    expect(resolveMenu("outfitters").boardwalkTee).toBeUndefined();
    expect(ITEMS["xmas-velvet-kiss"]).toMatchObject({ previewOnly: true, spawn: null, offerChannel: "showroom" });
    for (const path of ["/items.html", "/items-lab.css", "/items-lab.js", "/api/items-lab", "/server/local-items.js"]) {
      expect(isAllowedStaticPath(path)).toBe(false);
    }
  });

  test("rounds have limited regional stock, preview matches rollover, and old IDs can't claim", () => {
    const { lab, jump } = labAt();
    const first = lab.view();
    for (const region of first.regions) {
      const drops = first.rotation.drops.filter(d => d.region === region.id);
      expect(drops.length).toBeGreaterThan(0);
      expect(drops.length).toBeLessThanOrEqual(region.limit);
      expect(new Set(drops.map(d => d.itemId)).size).toBe(drops.length);
    }
    expect(new Set(first.rotation.drops.map(d => d.dropId)).size).toBe(first.rotation.drops.length);
    expect(claim(lab, first.rotation.drops[0]).ok).toBe(true);
    jump(first.rotation.end);
    expect(lab.view().rotation.drops).toEqual(first.rotation.next);
    expect(claim(lab, first.rotation.drops[0], "B").code).toBe("DROP_EXPIRED");
    const layouts = new Set();
    for (let i = 0; i < 8; i++) {
      const next = lab.view();
      layouts.add(next.rotation.drops.map(d => d.itemId).join(","));
      expect(lab.mutate({ action: "next" }).ok).toBe(true);
      expect(lab.view().rotation.start).toBe(next.rotation.end);
    }
    expect(layouts.size).toBeGreaterThan(1);
    expect(lab.view().players.A.bag.contents).toEqual([{ itemId: first.rotation.drops[0].itemId, quantity: 1 }]);
  });

  test("claim, disable, re-enable won't remint or transfer a drop; blocked stock stays unclaimed", () => {
    const { lab } = labAt();
    const drop = lab.view().rotation.drops[0];
    lab.mutate({ action: "toggle", itemId: drop.itemId, enabled: false });
    expect(lab.view().rotation.drops.find(d => d.dropId === drop.dropId)).toMatchObject({ enabled: false, claimedBy: null });
    expect(lab.view().rotation.next.some(d => d.itemId === drop.itemId)).toBe(false);
    expect(claim(lab, drop).code).toBe("SPAWN_DISABLED");
    lab.mutate({ action: "toggle", itemId: drop.itemId, enabled: true });
    expect(claim(lab, drop).ok).toBe(true);
    lab.mutate({ action: "toggle", itemId: drop.itemId, enabled: false });
    lab.mutate({ action: "toggle", itemId: drop.itemId, enabled: true });
    expect(claim(lab, drop, "B")).toMatchObject({ code: "ALREADY_CLAIMED", claimedBy: "A" });
    expect(lab.view().players.B.bag.contents).toEqual([]);
  });

  test("UTC windows are start-inclusive/end-exclusive and enforced on a stale drop mid-round", () => {
    const { lab, jump } = labAt();
    expect(getItem(lab, "holidayPostcard").policy.state).toBe("scheduled");
    expect(lab.mutate({ action: "window", itemId: "holidayPostcard", startsAt: "2026-02-31T00:00Z", endsAt: "2026-12-24T12:00Z" }).code).toBe("INVALID_WINDOW");
    for (const [id, item] of Object.entries(COLLECTING_ITEMS)) {
      if (id !== "holidayPostcard" && item.spawn?.regions.includes("islet")) {
        lab.mutate({ action: "toggle", itemId: id, enabled: false });
      }
    }
    const startsAt = new Date(base + ROTATION_MS).toISOString();
    const endsAt = new Date(base + ROTATION_MS + 5_000).toISOString();
    expect(lab.mutate({ action: "window", itemId: "holidayPostcard", startsAt, endsAt }).ok).toBe(true);
    expect(lab.view().rotation.next.find(d => d.itemId === "holidayPostcard")).toBeTruthy();
    jump(base + ROTATION_MS);
    expect(getItem(lab, "holidayPostcard").policy.state).toBe("eligible");
    const drop = lab.view().rotation.drops.find(d => d.itemId === "holidayPostcard");
    expect(drop).toBeTruthy();
    jump(base + ROTATION_MS + 5_000);
    expect(getItem(lab, "holidayPostcard").policy.state).toBe("ended");
    expect(claim(lab, drop).code).toBe("SPAWN_DISABLED");
  });

  test("a full bag rejects a unique find without consuming it; home transfers conserve items", () => {
    const { lab } = labAt();
    const unique = [...new Map(lab.view().rotation.drops.map(d => [d.itemId, d])).values()];
    expect(unique.length).toBeGreaterThanOrEqual(4);
    expect(lab.mutate({ action: "bag", playerId: "A", capacity: 3 }).ok).toBe(true);
    for (const drop of unique.slice(0, 3)) expect(claim(lab, drop).ok).toBe(true);
    expect(claim(lab, unique[3]).code).toBe("BAG_FULL");
    expect(lab.view().rotation.drops.find(d => d.dropId === unique[3].dropId).claimedBy).toBeNull();
    const move = { action: "move", itemId: unique[0].itemId, playerId: "A", from: "bag", quantity: "all" };
    expect(lab.mutate(move).code).toBe("HOME_FULL");
    expect(lab.mutate({ action: "tier", playerId: "A", tier: "trailer" }).ok).toBe(true);
    expect(lab.mutate(move).ok).toBe(true);
    expect(lab.mutate(move).code).toBe("ITEM_NOT_OWNED");
    expect(lab.mutate({ action: "tier", playerId: "A", tier: "none" }).code).toBe("STORAGE_NOT_EMPTY");
    expect(claim(lab, unique[3]).ok).toBe(true);
    expect(lab.mutate({ ...move, from: "home" }).code).toBe("BAG_FULL");
    const { bag, home, seen } = lab.view().players.A;
    expect(bag.used + home.used).toBe(4);
    expect(seen.length).toBe(4);
  });

  test("real HTTP concurrent claims have one winner and require local same-origin JSON", async () => {
    const { lab } = labAt();
    const server = await createGameServer({
      host: "127.0.0.1", port: 0, databaseUrl: "", devMode: true, trustProxy: false,
      serveStatic: true, trafficCount: 0, enabledRegions: { "vice-key-1": true },
      localDev: {
        checkout: { branch: "test", root: resolve(import.meta.dir, "../..") },
        reload: { inject: h => h },
        itemsLabRoutes: createItemsLabRoutes({ root: resolve(import.meta.dir, "../.."), lab }),
      },
    });
    const root = "http://127.0.0.1:" + server.port;
    try {
      for (const [path, mime] of [["/items.html", "text/html"], ["/items-lab.js", "javascript"], ["/items-lab.css", "text/css"], ["/assets/showroom/xmas-velvet-kiss.webp", "image/webp"]]) {
        const res = await fetch(root + path);
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toContain(mime);
        await res.arrayBuffer();
      }
      const initial = await (await fetch(root + "/api/items-lab")).json();
      const dropId = initial.rotation.drops[0].dropId;
      const post = (playerId, origin = root) => fetch(root + "/api/items-lab", {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claim", playerId, dropId }),
      });
      expect((await post("A", "http://example.invalid")).status).toBe(403);
      expect((await fetch(root + "/api/items-lab", { method: "POST", headers: { Origin: root }, body: "{}" })).status).toBe(415);
      expect((await fetch(root + "/game.html")).status).toBe(200);
      expect((await fetch(root + "/api/items-lab", { headers: { "X-Forwarded-For": "127.0.0.1" } })).status).toBe(403);
      expect((await fetch(root + "/api/items-lab", { headers: { Host: "example.invalid:" + server.port } })).status).toBe(403);
      expect((await fetch(root + "/api/items-lab", {
        method: "POST", headers: { Origin: root, "Content-Type": "application/json" }, body: " ".repeat(4097),
      })).status).toBe(413);
      const answers = await Promise.all([post("A"), post("B")]);
      expect(answers.map(res => res.status).sort()).toEqual([200, 409]);
      const both = await Promise.all(answers.map(res => res.json()));
      const loser = both.find(r => !r.ok);
      expect(loser.code).toBe("ALREADY_CLAIMED");
      const end = (await (await fetch(root + "/api/items-lab")).json()).players;
      expect(end[loser.claimedBy].bag.used).toBe(1);
      expect(end[loser.claimedBy === "A" ? "B" : "A"].bag.used).toBe(0);
    } finally { await server.stop(); }
  });
});
