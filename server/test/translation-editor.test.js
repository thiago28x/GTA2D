import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { createGameServer } from "../index.js";
import { createTranslationCatalog } from "../translation-catalog.js";
import { createTranslationRoutes, validateTranslation } from "../http/translation-routes.js";
import { createTranslationStore } from "../translation-store.js";
import { entryTranslator } from "../../shared/entry-i18n.js";

const root = resolve(import.meta.dir, "../..");
const catalog = createTranslationCatalog(root);
const route = "/admin/translations";
const origin = "http://localhost:5173";

test("catalog reads actual multilingual UI, story and NPC dictionaries, not duplicate editor copy", () => {
  const groups = new Set([...catalog.values()].map(row => row.group));
  for (const group of ["game", "missions", "landing", "lobby", "entry:setup", "entry:payments", "shop", "showroom", "companions"]) {
    expect(groups.has(group)).toBe(true);
  }
  const footer = [...catalog.values()].find(row => row.key === "footer" && row.group === "landing");
  expect(footer.source).toContain("<br>");
  expect(validateTranslation(footer, "pt", "Rodapé.<br>Outra linha.")).toBeNull();
  expect(validateTranslation(footer, "pt", "Sem quebra.")).toMatch(/formatting/);
  expect(validateTranslation(footer, "pt", "<b>Rodapé</b><br>Outra linha.")).toMatch(/HTML/);
  const templated = [...catalog.values()].find(row => row.group === "lobby" && row.key === "playIsland");
  expect(validateTranslation(templated, "pt", "{name}: jogar")).toBeNull();
  expect(validateTranslation(templated, "pt", "Jogar sem nome")).toMatch(/placeholders/);
});

test("admin autosave enforces same-origin access and revision checks; reload and runtime use durable edits", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "tv-translations-"));
  const path = resolve(dir, "copy.json");
  const row = [...catalog.values()].find(row => row.group === "entry:setup" && row.key === "doc");
  const url = new URL(origin + route);
  const runtime = { local: false, admin: { id: "approved" }, origin };
  const req = (value, revision, requestOrigin = origin, secFetchSite = "same-origin") =>
    new Request(url, { method: "PATCH",
      headers: { origin: requestOrigin, "sec-fetch-site": secFetchSite, "content-type": "application/json" },
      body: JSON.stringify({ id: row.id, locale: "pt", revision, value }),
    });
  try {
    let app = await createTranslationRoutes(catalog, createTranslationStore({ path }));
    expect((await app.handle(req("Novo título", 0), url, { ...runtime, admin: null })).status).toBe(401);
    expect((await app.handle(req("Novo título", 0, "http://other.test", "cross-site"), url, runtime)).status).toBe(403);
    expect((await app.handle(req("Novo título", 0), url, runtime)).status).toBe(200);
    const conflict = await app.handle(req("Outra edição", 0), url, runtime);
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ revision: 1, value: "Novo título" });
    app = await createTranslationRoutes(catalog, createTranslationStore({ path }));
    const listUrl = new URL(url + "?lang=pt");
    const list = await app.handle(new Request(listUrl), listUrl, runtime);
    expect((await list.json()).rows.find(x => x.id === row.id)).toMatchObject({ revision: 1, value: "Novo título", source: row.source });
    globalThis.__TRANSLATION_OVERRIDES__ = JSON.parse(app.snapshot());
    expect(entryTranslator("setup", "pt")("doc")).toBe("Novo título");
    expect(entryTranslator("setup", "en")("doc")).toBe(row.source);
    expect(entryTranslator("setup", "es")("doc")).toBe(row.defaults.es);
  } finally {
    delete globalThis.__TRANSLATION_OVERRIDES__;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the game server serves the admin editor, rejects public writes, and injects the saved active copy", async () => {
  const dir = mkdtempSync(resolve(tmpdir(), "tv-translations-http-"));
  let server;
  try {
    server = await createGameServer({
      host: "127.0.0.1", port: 0, databaseUrl: "", trafficCount: 0, devMode: true,
      serveStatic: true, liveViceKeyStory: false, translationFile: resolve(dir, "copy.json"),
    });
    const url = server.url + route;
    expect((await fetch(server.url + "/translations.html")).status).toBe(200);
    const row = [...catalog.values()].find(row => row.key === "footer" && row.group === "landing");
    const body = JSON.stringify({ id: row.id, locale: "pt", value: "Rodapé $&.<br>Outra linha.", revision: 0 });
    const patch = headers => fetch(url, { method: "PATCH", headers: {
      ...headers, origin: server.url, "content-type": "application/json",
    }, body });
    expect((await patch({ "x-forwarded-for": "203.0.113.10" })).status).toBe(401);
    expect((await patch({})).status).toBe(200);
    const html = await (await fetch(server.url + "/landing.html?lang=pt")).text();
    const snapshot = JSON.parse(html.match(/window\.__TRANSLATION_OVERRIDES__ = (\{[^<]*\});<\/script>/)[1]);
    expect(snapshot.landing.footer.pt).toBe("Rodapé $&.<br>Outra linha.");
  } finally {
    await server?.stop();
    rmSync(dir, { recursive: true, force: true });
  }
}, 20000);
