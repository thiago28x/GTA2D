import { expect, test } from "bun:test";
import { mkdtemp, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createGameServer } from "../index.js";
import { createLocalReload } from "../local-reload.js";

test("one local origin serves the game, map editor, API, and live-reload events", async () => {
  const root = await mkdtemp(join(tmpdir(), "turbo-vice-reload-"));
  const reload = createLocalReload(root);
  const checkout = { root, branch: "local-test" };
  let game;
  let events;
  try {
    game = await createGameServer({
      host: "127.0.0.1", port: 0, serveStatic: true, apiUrl: "", databaseUrl: "",
      localDev: { checkout, reload }, trafficCount: 0,
    });
    const status = await fetch(`${game.url}/__dev`);
    expect(await status.json()).toEqual(checkout);
    for (const page of ["landing.html", "game.html", "map-editor.html"]) {
      const response = await fetch(`${game.url}/${page}`);
      expect(response.status).toBe(200);
      const html = await response.text();
      expect(html).toContain(`"apiUrl":"${game.url}"`);
      expect(html).toContain('new EventSource("/__reload")');
      if (page === "game.html") {
        expect(html).toContain('"branch":"local-test"');
        expect(html).toContain('id="branchOut"');
      }
    }
    expect((await fetch(`${game.url}/me`)).status).toBe(401);
    for (const asset of ["/game3d/main.js", "/data/island-maps/vice-key-1.json"]) {
      const initial = await fetch(game.url + asset);
      const etag = initial.headers.get("etag");
      expect(initial.headers.get("cache-control")).toBe("public, no-cache");
      expect(etag).toBeTruthy();
      expect((await initial.text()).length).toBeGreaterThan(0);
      const repeated = await fetch(game.url + asset, { headers: { "If-None-Match": etag } });
      expect(repeated.status).toBe(304);
      expect(await repeated.text()).toBe("");
    }

    const response = await fetch(`${game.url}/__reload`, { signal: AbortSignal.timeout(2500) });
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    events = response.body.getReader();
    const decoder = new TextDecoder();
    expect(decoder.decode((await events.read()).value)).toContain("connected");
    await writeFile(join(root, "notes.json"), "{}"); // Not a client file: do not announce it.
    await writeFile(join(root, "game.html"), "<!doctype html>");
    expect(decoder.decode((await events.read()).value)).toBe('data: ["game.html"]\n\n');
  } finally {
    await events?.cancel().catch(() => {});
    reload.close();
    await game?.stop();
    await rm(join(root, "game.html"), { force: true });
    await rm(join(root, "notes.json"), { force: true });
    await rmdir(root);
  }
});
