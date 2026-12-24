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
  const observers = [];
  try {
    game = await createGameServer({
      host: "127.0.0.1", port: 0, serveStatic: true, apiUrl: "", databaseUrl: "",
      localDev: { checkout, reload }, trafficCount: 0,
    });
    const status = await fetch(`${game.url}/__dev`);
    expect(await status.json()).toEqual(checkout);
    for (const page of ["landing.html", "lobby.html", "game.html", "map-editor.html"]) {
      const response = await fetch(`${game.url}/${page}`);
      expect(response.status).toBe(200);
      const html = await response.text();
      expect(html).toContain(`"apiUrl":"${game.url}"`);
      expect(html).not.toContain("new EventSource");
      if (page === "map-editor.html") expect(html).toContain('href="./css/map-editor.css"');
      if (page === "game.html") {
        expect(html).toContain('"branch":"local-test"');
        expect(html).toContain('id="branchOut"');
      }
    }
    expect((await fetch(`${game.url}/admin.html`)).status).toBe(200);
    expect((await fetch(`${game.url}/admin/users`)).status).toBe(200);
    const forwardedAdmin = await fetch(`${game.url}/admin.html`, {
      headers: { "X-Forwarded-For": "203.0.113.5" },
    });
    expect(forwardedAdmin.status).toBe(200);
    expect(forwardedAdmin.headers.get("cache-control")).toContain("no-store");
    expect(forwardedAdmin.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
    const forwardedHtml = await forwardedAdmin.text();
    expect(forwardedHtml).toContain('"localAdmin":false');
    const running = await (await fetch(game.url + "/version")).json();
    if (running.commit) {
      const scriptPath = "/admin-ui/" + running.commit + "/admin.js";
      expect(forwardedHtml).toContain('src="' + scriptPath + '"');
      const script = await fetch(game.url + scriptPath, {
        headers: { "X-Forwarded-For": "203.0.113.5" },
      });
      expect(script.status).toBe(200);
      expect(await script.text()).toContain("/admin/session");
      expect((await fetch(game.url + "/admin-ui/" + "0".repeat(40) + "/admin.js")).status).toBe(404);
    }
    expect((await fetch(`${game.url}/admin.html`, {
      headers: { "Sec-Fetch-Site": "cross-site" },
    })).status).toBe(200);
    expect((await fetch(`${game.url}/admin/users`, {
      headers: { "X-Forwarded-For": "203.0.113.5" },
    })).status).toBe(403);
    expect((await fetch(`${game.url}/admin/users`, {
      headers: { Origin: "https://attacker.example" },
    })).status).toBe(403);
    expect((await fetch(`${game.url}/admin.js`, {
      headers: { "X-Forwarded-For": "203.0.113.5" },
    })).status).toBe(200);
    expect((await fetch(`${game.url}/admin.html`, { method: "POST" })).status).toBe(405);
    const adminPage = await fetch(`${game.url}/admin.html`);
    expect(adminPage.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
    expect((await fetch(`${game.url}/me`)).status).toBe(401);
    for (const asset of ["/game3d/main.js", "/data/island-maps/vice-key-1.json", "/css/map-editor.css",
      "/game3d/editor-map-authoring.js", "/game3d/editor-performance-diagnostics.js"]) {
      const initial = await fetch(game.url + asset);
      const etag = initial.headers.get("etag");
      expect(initial.headers.get("cache-control")).toBe("public, no-cache");
      expect(etag).toBeTruthy();
      expect((await initial.text()).length).toBeGreaterThan(0);
      const repeated = await fetch(game.url + asset, { headers: { "If-None-Match": etag } });
      expect(repeated.status).toBe(304);
      expect(await repeated.text()).toBe("");
    }

    // Old EventSource tabs must release the HTTP connection instead of
    // restarting a permanent load stream. Cross-origin upgrades are denied.
    expect((await fetch(game.url + "/__reload")).status).toBe(404);
    const reloadUrl = game.url.replace("http:", "ws:") + "/__reload";
    const foreign = new WebSocket(reloadUrl, { headers: { Origin: "https://example.com" } });
    observers.push(foreign);
    await new Promise((resolve, reject) => {
      foreign.addEventListener("error", resolve, { once: true });
      foreign.addEventListener("open", () => reject(new Error("cross-origin reload socket accepted")), { once: true });
    });
    const nextMessage = (ws) => new Promise((resolve, reject) => {
      ws.addEventListener("message", ({ data }) => resolve(JSON.parse(data)), { once: true });
      ws.addEventListener("error", () => reject(new Error("dev reload socket failed")), { once: true });
    });
    const tabs = Array.from({ length: 8 }, () => new WebSocket(reloadUrl, { headers: { Origin: game.url } }));
    observers.push(...tabs);
    const ready = await Promise.all(tabs.map(nextMessage));
    expect(ready[0].serverId).toBeTruthy();
    expect(ready.every(({ serverId }) => serverId === ready[0].serverId)).toBe(true);
    const notices = Promise.all(tabs.map(nextMessage));
    const lobby = await fetch(game.url + "/lobby.js", { signal: AbortSignal.timeout(1000) });
    expect(lobby.status).toBe(200);
    await lobby.text();
    await writeFile(join(root, "notes.json"), "{}"); // Not a client file: do not announce it.
    await writeFile(join(root, "game.html"), "<!doctype html>");
    expect(await notices).toEqual(Array.from({ length: tabs.length }, () => ({ files: ["game.html"] })));
  } finally {
    for (const ws of observers) if (ws.readyState === WebSocket.OPEN) ws.close();
    reload.close();
    await game?.stop();
    await rm(join(root, "game.html"), { force: true });
    await rm(join(root, "notes.json"), { force: true });
    await rmdir(root);
  }
});

test("the detached auto shop is served only on the local dev origin", async () => {
  const config = { host: "127.0.0.1", port: 0, serveStatic: true, apiUrl: "", databaseUrl: "", trafficCount: 0 };
  const reload = createLocalReload(import.meta.dir);
  let dev;
  let production;
  try {
    dev = await createGameServer({ ...config, localDev: { checkout: { branch: "local-test" }, reload } });
    production = await createGameServer(config);
    let entryHtml;
    for (const path of ["/auto-shop/", "/auto-shop/index.html"]) {
      const page = await fetch(dev.url + path);
      expect(page.status).toBe(200);
      expect(page.headers.get("content-type")).toContain("text/html");
      entryHtml = await page.text();
      expect(entryHtml).toContain("Afterhours Customs");
      expect(entryHtml).not.toContain("__GAME_CONFIG__");
      expect((await fetch(production.url + path)).status).toBe(403);
    }
    const css = await fetch(dev.url + "/auto-shop/shop.css");
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toContain("text/css");
    expect((await fetch(production.url + "/auto-shop/shop.css")).status).toBe(403);

    // Image assets are not JS imports, so the crawl below cannot see them;
    // image vinyl webps must be allowlisted explicitly or they 403.
    for (const name of ["itasha-ember-vinyl.webp", "tora-tiger-vinyl.webp", "plasma-surge-vinyl.webp", "sakura-wink-vinyl.webp", "teal-diva-vinyl.webp", "ghost-maid-vinyl.webp", "straw-captain-hood.webp"]) {
      const vinyl = await fetch(dev.url + "/auto-shop/" + name);
      expect(vinyl.status, name).toBe(200);
      expect(vinyl.headers.get("content-type")).toContain("image/webp");
      expect((await vinyl.arrayBuffer()).byteLength).toBeGreaterThan(0);
      expect((await fetch(production.url + "/auto-shop/" + name)).status).toBe(403);
    }

    // Loading the HTML alone is not enough: one missing import stops the shop boot.
    const pageUrl = new URL("/auto-shop/index.html", dev.url);
    const entry = entryHtml.match(/<script type="module" src="([^"]+)"/)[1];
    const { imports } = JSON.parse(entryHtml.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
    const transpiler = new Bun.Transpiler({ loader: "js" });
    const pending = [new URL(entry, pageUrl)];
    const checked = new Set();
    while (pending.length) {
      const url = pending.pop();
      if (checked.has(url.href)) continue;
      checked.add(url.href);
      expect(url.origin).toBe(pageUrl.origin);
      const asset = await fetch(url);
      expect(asset.status, url.pathname).toBe(200);
      expect(asset.headers.get("content-type")).toContain("javascript");
      for (const { kind, path } of transpiler.scanImports(await asset.text())) {
        if (kind !== "import-statement" && kind !== "dynamic-import") continue;
        const resolved = Object.hasOwn(imports, path) ? new URL(imports[path], pageUrl) : new URL(path, url);
        pending.push(resolved);
      }
      if (url.pathname.startsWith("/auto-shop/")) {
        expect((await fetch(production.url + url.pathname)).status).toBe(403);
      }
    }
    for (const name of ["profiles.js", "coachwork.js", "signatures.js"]) {
      for (const server of [dev, production]) {
        const asset = await fetch(server.url + "/cars3d/show-models/" + name);
        expect(asset.status).toBe(200);
        expect(asset.headers.get("content-type")).toContain("javascript");
        await asset.text();
      }
    }
    for (const path of ["README.md", "export-local.mjs", "shop.test.mjs", "%2e%2e%2fserver%2findex.js"]) {
      expect((await fetch(dev.url + "/auto-shop/" + path)).status).toBe(403);
    }
    expect((await fetch(dev.url + "/auto-shop/index.html", {
      headers: { "X-Forwarded-For": "203.0.113.5" },
    })).status).toBe(403);
  } finally {
    reload.close();
    await dev?.stop();
    await production?.stop();
  }
});

test("versioned game imports its public Customs assets without exposing the offline shop", async () => {
  const production = await createGameServer({ host: "127.0.0.1", port: 0,
    serveStatic: true, databaseUrl: "", trafficCount: 0, devMode: false });
  try {
    const page = new URL("/game.html", production.url);
    const html = await (await fetch(page)).text();
    const { commit } = await (await fetch(production.url + "/version")).json();
    const assetRoot = commit ? "/game-ui/" + commit : ".";
    const game = new URL(assetRoot + "/game3d/main.js", page);
    const entry = new URL(assetRoot + "/game3d/page-entry.js", page);
    if (!commit) expect(html).toContain('src="' + assetRoot + '/game3d/page-entry.js"');
    expect(html).not.toContain('rel="modulepreload"');
    if (commit) {
      const bundleBase = html.match(/window\.__GAME_BUNDLE_BASE__ = "([^"]+)"/)?.[1];
      expect(bundleBase).toBeTruthy();
      expect(html).toContain('src="' + bundleBase + 'page-entry.js"');
      const viewport = await fetch(new URL(bundleBase + "page-entry.js", page));
      expect(viewport.status).toBe(200);
      expect((await viewport.text()).length).toBeLessThan(32768);
      const bundle = await fetch(new URL(bundleBase + "bootstrap.js", page));
      expect(bundle.status).toBe(200);
      expect(bundle.headers.get("cache-control")).toContain("immutable");
      expect((await fetch(new URL(bundleBase + "bootstrap.js", page), { method:"POST" })).status).toBe(405);
      expect((await fetch(new URL(bundleBase.replace(commit, "0".repeat(40)) + "bootstrap.js", page))).status).toBe(404);
    }
    const entrySource = await (await fetch(entry)).text();
    expect(entrySource).toContain('from "./mobile-orientation.js"');
    expect(entrySource).toContain('import("./bootstrap.js")');
    const bootstrap = await (await fetch(new URL("./bootstrap.js", entry))).text();
    expect(bootstrap).toContain('import("./main.js")');
    expect((await fetch(new URL("./mobile-orientation.js", game))).status).toBe(200);
    const { imports } = JSON.parse(html.split('<script type="importmap">')[1].split("</script>")[0]);
    const carViewer = new URL("./vehicle-closeups.js", game);
    const viewer = await fetch(carViewer);
    expect(viewer.status).toBe(200);
    expect(await viewer.text()).toContain('from "../auto-shop/garage.js"');
    const raw = new URL("../auto-shop/garage.js", carViewer);
    const shopPrefix = new URL("../auto-shop/", game).pathname;
    expect(imports[shopPrefix]).toBe(new URL("../customs/", game).pathname);
    const module = new URL(imports[shopPrefix] + raw.pathname.slice(shopPrefix.length), page);
    for (const file of ["garage.js", "catalog.js", "el-camino-shop.js", "neon-preview.js"]) {
      const asset = await fetch(new URL(file, module));
      expect(asset.status, file).toBe(200);
      expect(asset.headers.get("content-type")).toContain("javascript");
      await asset.text();
    }
    expect((await fetch(raw)).status).toBe(403);
    expect((await fetch(new URL("index.html", raw))).status).toBe(403);
  } finally {
    await production.stop();
  }
});

test("normal dev server can edit the model appraisal on a separate file, never from a forwarded origin",async()=>{
  const root=await mkdtemp(join(tmpdir(),"tv-price-editor-"));
  const catalogPath=join(root,"vehicle-catalog.js");
  await Bun.write(catalogPath,await Bun.file(new URL("../../shared/vehicle-catalog.js",import.meta.url)).text());
  const reload=createLocalReload(root);let game;
  try{
    game=await createGameServer({host:"127.0.0.1",port:0,serveStatic:true,devMode:true,trustProxy:false,databaseUrl:"",
      localDev:{checkout:{root,branch:"test"},reload,vehicleCatalogPath:catalogPath},trafficCount:0});
    const req=(price,headers={})=>fetch(game.url+"/__save-vehicle-price",{method:"PUT",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify({id:"redHatchback",price})});
    const denied=await req(40000,{"X-Forwarded-For":"203.0.113.5"});
    expect(denied.status).toBe(403);
    expect((await req(9900000)).status).toBe(200);
    expect(await Bun.file(catalogPath).text()).toMatch(/redHatchback:\s*\{[^}]*price:\s*9900000/);
    expect((await req(20000000)).status).toBe(400);
  }finally{reload.close();await game?.stop();await rm(root,{recursive:true,force:true});}
});
