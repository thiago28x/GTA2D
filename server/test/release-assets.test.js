import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stageReleaseAssets } from "../../deploy/stage-release-assets.js";
import { createGameServer } from "../index.js";
import { createDefaultIslandMap } from "../../shared/island-map-schema.js";
import { RELEASE_MANIFEST, loadReleaseAssetIndex } from "../http/release-assets.js";

test("numbered snapshots bind HTML, lazy modules and authored data to their committed release", async () => {
  const tmp = await mkdtemp(join(tmpdir(), "tv-static-snapshot-"));
  const root = join(tmp, "checkout"), directory = join(tmp, "snapshot");
  let game;
  try {
    for (const path of ["deploy", "game3d", "buildings3d", "assets/brand", "shared", "server", "data/island-maps", "auto-shop", "css", "game3d/vendor"]) {
      await mkdir(join(root, path), { recursive: true });
    }
    const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    git("init");
    git("config", "user.name", "Test Fixture");
    git("config", "user.email", "test@example.invalid");
    const commits = [];
    for (const i of [11, 12, 13, 14]) {
      await writeFile(join(root, "deploy/release-number.txt"), String(i));
      await writeFile(join(root, "game.html"), `<!doctype html><head><title>Release ${i}</title></head>
        <script type="module" src="./game3d/page-entry.js"></script>`);
      await writeFile(join(root, "landing.html"), `<!doctype html><head><title>Landing ${i}</title></head>
        <script src="attribution.js"></script><script src="landing-i18n.js?v=6"></script>
        <script type="module" src="./shared/landing-page.js"></script>`);
      await writeFile(join(root, "attribution.js"), `// attribution fixture ${i}\n`);
      await writeFile(join(root, "landing-i18n.js"), `// translation fixture ${i}\n`);
      const publicPages = {
        lobby: '<link href="css/theme.css"><script type="module" src="./lobby.js"></script>',
        setup: '<script type="importmap">{"imports":{"three":"./game3d/vendor/three.module.min.js"}}</script><script src="./setup.js"></script>',
        features: '<script src="features.js"></script>',
        showroom: '<link href="/css/showroom.css"><script src="/game3d/showroom.js"></script>',
        payments: '<script src="/game3d/payments.js"></script>',
      };
      for (const [page,markup] of Object.entries(publicPages)) {
        await writeFile(join(root,page+".html"),`<!doctype html><head><title>${page} ${i}</title>${markup}</head><a href="/game.html">Game</a>`);
      }
      for (const file of ["lobby.js","setup.js","features.js","game3d/showroom.js","game3d/payments.js",
        "game3d/vendor/three.module.min.js","css/theme.css","css/showroom.css"]) {
        await writeFile(join(root,file),`/* ${file} release ${i} */\n`);
      }
      await writeFile(join(root, "admin.html"), `<!doctype html><head><title>Admin ${i}</title></head>
        <script type="module" src="admin.js"></script>`);
      await writeFile(join(root, "admin.js"), `import "./shared/admin-ui-state.js"; // admin ${i}\n`);
      await writeFile(join(root, "shared/admin-ui-state.js"), `export const release = ${i};\n`);
      await writeFile(join(root, "shared/landing-page.js"), `// landing module fixture ${i}\n`);
      await writeFile(join(root, "game3d/page-entry.js"), `export const release = ${i};\n`);
      await writeFile(join(root, "buildings3d/harbor-mascots.js"), await Bun.file(new URL("../../buildings3d/harbor-mascots.js", import.meta.url)).text());
      await writeFile(join(root, "assets/brand/turbo-vice-logo -full-size.webp"), `mascot fixture ${i}`);
      await writeFile(join(root, "game3d/lazy.js"), `export const lazy = ${i};\n`);
      await writeFile(join(root, "auto-shop/garage.js"), `export const garage = ${i};\n`);
      await writeFile(join(root, "auto-shop/index.html"), `Customs fixture ${i}`);
      await writeFile(join(root, "data/island-maps/vice-key-1.json"), JSON.stringify({ ...createDefaultIslandMap("vice-key-1"), name: `Snapshot island ${i}`, release: i }));
      await writeFile(join(root, "server/private.js"), "not part of static assets");
      git("add", ".");
      git("commit", "-m", "Deploy fixture v" + i);
      commits.push(git("rev-parse", "HEAD"));
    }
    const [oldest, older, prior, current] = commits;
    // The active app must not take bytes from an editable checkout on link/use.
    await writeFile(join(root, "game3d/page-entry.js"), "dirty working copy");
    await writeFile(join(root,"features.html"),'<!doctype html><head><title>Mutable feature page</title><script src="features.js"></script></head>');
    await writeFile(join(root,"features.js"),"mutable feature script");
    const prepared = await stageReleaseAssets({ root, directory, commit: current });
    expect(prepared).toEqual({ commit: current, release: "v14", retained: [prior, older] });
    expect(await stageReleaseAssets({ root, directory, commit: current })).toEqual(prepared);
    expect(await Bun.file(join(directory, current, "server/private.js")).exists()).toBe(false);
    expect(await Bun.file(join(directory, current, "auto-shop/index.html")).text()).toBe("Customs fixture 14");
    expect(await Bun.file(join(directory, oldest, RELEASE_MANIFEST)).exists()).toBe(false);
    expect(() => loadReleaseAssetIndex(directory, { commit: current, release: "v13" })).toThrow("running numbered release");

    game = await createGameServer({
      host: "127.0.0.1", port: 0, databaseUrl: "", trafficCount: 0,
      serveStatic: true, devMode: false, liveViceKeyStory: false, releaseAssetsDirectory: directory,
      serverVersion: { commit: current, release: "v14" },
    });
    expect(game.room.map.name).toBe("Snapshot island 14");
    const rootPath = "/game-ui/" + current;
    const oldRoot = "/game-ui/" + prior;
    const read = (path, init) => fetch(game.url + path, init);
    const html = await read("/game.html", { headers: { "Accept-Language": "pt-BR;q=0, es-419;q=.5, it;q=.3" } });
    const gameHtml = await html.text();
    expect(html.headers.get("cache-control")).toContain("no-store");
    expect(gameHtml).toContain("Release 14");
    expect(gameHtml).toContain(`src="${rootPath}/game3d/page-entry.js"`);
    expect(gameHtml).toContain('"lang":"es"');

    const landing = await read("/landing.html");
    const landingHtml = await landing.text();
    expect(landingHtml).toContain("Landing 14");
    expect(landing.headers.get("cache-control")).toContain("no-store");
    expect(landingHtml).toContain(`src="${rootPath}/shared/landing-page.js"`);
    expect(landingHtml).toContain(`src="${rootPath}/landing-i18n.js?v=6"`);
    expect(await (await read(oldRoot + "/landing-i18n.js?v=6")).text()).toBe("// translation fixture 13\n");
    expect((await read(oldRoot + "/landing.html")).status).toBe(403);
    for (const [page,files] of Object.entries({
      lobby:["lobby.js","css/theme.css"],setup:["setup.js","game3d/vendor/three.module.min.js"],
      features:["features.js"],showroom:["game3d/showroom.js","css/showroom.css"],payments:["game3d/payments.js"],
    })) {
      const response=await read("/"+page+".html");
      const pageHtml=await response.text();
      expect(pageHtml).toContain(`<title>${page} 14</title>`);
      expect(pageHtml).toContain('href="/game.html"');
      expect(response.headers.get("cache-control")).toContain("no-store");
      for (const file of files) {
        expect(pageHtml).toContain(`"${rootPath}/${file}"`);
        const now=await read(rootPath+"/"+file), old=await read(oldRoot+"/"+file);
        expect(await now.text()).toBe(`/* ${file} release 14 */\n`);
        expect(await old.text()).toBe(`/* ${file} release 13 */\n`);
        expect(now.headers.get("cache-control")).toContain("immutable");
      }
      expect((await read(rootPath+"/"+page+".html")).status).toBe(403);
    }
    // Compatibility when a previously prepared optional entry was absent.
    await rm(join(directory,current,"features.html"));
    const fallback=await (await read("/features.html")).text();
    expect(fallback).not.toContain("<title>features 14</title>");
    expect(fallback).toContain('src="features.js"');
    expect(fallback).not.toContain(`src="${rootPath}/features.js"`);
    const adminPath = "/admin-ui/" + current + "/";
    const admin = await read("/admin.html");
    const adminHtml = await admin.text();
    expect(adminHtml).toContain("Admin 14");
    expect(adminHtml).toContain(`src="${adminPath}admin.js"`);
    expect(admin.headers.get("cache-control")).toContain("no-store");
    const adminJs = await read(adminPath + "admin.js");
    expect(await adminJs.text()).toContain("// admin 14");
    const adminHelper = await read(adminPath + "shared/admin-ui-state.js");
    expect(await adminHelper.text()).toBe("export const release = 14;\n");
    expect(adminHelper.headers.get("cache-control")).toContain("immutable");
    expect((await read(adminPath + "shared/landing-page.js")).status).toBe(404);
    expect((await read(adminPath + "shared/admin-ui-state.js", { method: "POST" })).status).toBe(405);
    expect((await read("/admin-ui/" + prior + "/shared/admin-ui-state.js")).status).toBe(404);

    const asset = await read(rootPath + "/game3d/page-entry.js");
    expect(asset.status).toBe(200);
    expect(await asset.text()).toBe("export const release = 14;\n");
    expect(asset.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const etag = asset.headers.get("etag");
    expect((await read(rootPath + "/game3d/page-entry.js", { headers: { "If-None-Match": etag } })).status).toBe(304);
    const head = await read(rootPath + "/game3d/page-entry.js", { method: "HEAD" });
    expect(head.headers.get("cache-control")).toContain("immutable");
    expect(await head.text()).toBe("");
    expect((await read(rootPath + "/game3d/page-entry.js", { method: "POST" })).status).toBe(405);

    // This simulates a tab that loaded v13 before the v14 process started.
    const lazy = await read(oldRoot + "/game3d/lazy.js");
    expect(lazy.status).toBe(200);
    expect(await lazy.text()).toBe("export const lazy = 13;\n");
    expect(lazy.headers.get("cache-control")).toContain("immutable");
    expect(await (await read(oldRoot + "/customs/garage.js")).text()).toBe("export const garage = 13;\n");
    const mascotUrl = game.url + oldRoot + "/buildings3d/harbor-mascots.js";
    const mascotCode = await (await fetch(mascotUrl)).text();
    const mascotAsset = new URL(mascotCode.match(/new URL\("([^"]+)"/)[1], mascotUrl);
    const mascotTexture = await fetch(mascotAsset);
    expect(mascotTexture.headers.get("content-type")).toBe("image/webp");
    expect(await mascotTexture.text()).toBe("mascot fixture 13");
    expect(await (await read(oldRoot + "/data/island-maps/vice-key-1.json")).json()).toMatchObject({ release: 13, name: "Snapshot island 13" });
    expect((await read(oldRoot + "/auto-shop/index.html")).status).toBe(403);
    expect(await (await read(oldRoot + "/customs/index.html")).text()).toBe("Customs fixture 13");
    expect((await read(oldRoot + "/server/private.js")).status).toBe(403);
    expect((await read("/game-ui/" + oldest + "/game3d/lazy.js")).status).toBe(404);
    expect((await read("/game-ui/" + "f".repeat(40) + "/game3d/lazy.js")).status).toBe(404);
    expect((await read("/game3d/main.js")).headers.get("cache-control")).toBe("public, no-cache");
  } finally {
    await game?.stop();
    await rm(tmp, { recursive: true, force: true });
  }
});
