import { extname, resolve, sep } from "node:path";
import { serveStaticAsset } from "../static-cache.js";
import { serveGameBundle, useGameBundle } from "../game-bundle.js";
import { MIME, LANDING_PATHS, PUBLIC_STATIC_DIRS, AUTO_SHOP_FILES, MISSION_DASHBOARD_FILES, MISSION_STUDIO_FILES, ADMIN_ENTRY_FILES, VERSIONED_ROOT_ASSETS, PUBLIC_RELEASE_ENTRY_ASSETS, isAllowedStaticPath } from "./static-policy.js";

function acceptLanguage(req) {
  const parts = (req.headers.get("accept-language") || "").split(",").map(part => {
    const [tag, ...params] = part.trim().split(";");
    const weight = params.map(item => item.trim()).find(item => /^q=/i.test(item));
    const q = weight ? Number(weight.slice(2)) : 1;
    return { language: /^(pt|es|it|en)(?:-|$)/i.exec(tag)?.[1].toLowerCase(), q };
  }).filter(({ language, q }) => language && Number.isFinite(q) && q > 0 && q <= 1)
    .sort((a, b) => b.q - a.q);
  return parts[0]?.language ?? null;
}

export function createStaticRoutes({
  root, config, activeVersion, productionRelease, gameAssetRoot, localDev, allowMissionReset,
  storyWorkshop, reviewMap, liveViceKeyStory, docksidePlaytest, wakeUpBroke,
  getStoryError, storyArrivalRegion, isDirectLocalRequest, resolvePublicOrigin, releaseAssets, gameBundles = new Map(), missionStudio = false, allowLocalPlaytestControls = false, translationSnapshot = () => "",
}) {
  return async function serve(req, url, srv) {
    let relPath;
    try {
      const decodedPath = decodeURIComponent(url.pathname);
      relPath = LANDING_PATHS.has(decodedPath) ? "/landing.html" : decodedPath;
      if (relPath === "/auto-shop/") relPath = "/auto-shop/index.html";
    } catch {
      return new Response("Bad Request", { status: 400 });
    }
    let selectedRoot = releaseAssets && ["/game.html", "/landing.html", "/admin.html"].includes(relPath)
      ? releaseAssets.current : root;
    let entryAssets = PUBLIC_RELEASE_ENTRY_ASSETS.get(relPath);
    if (entryAssets && releaseAssets) {
      // A staged directory made by an older version of the stager may
      // legitimately lack these optional pages. Keep that legacy page and
      // its links unversioned together rather than reference missing files.
      const complete = await Promise.all([relPath.slice(1), ...entryAssets]
        .map(path => Bun.file(resolve(releaseAssets.current, path)).exists()));
      if (complete.every(Boolean)) selectedRoot = releaseAssets.current;
      else entryAssets = null;
    }
    let immutable = false;
    // Only a prepared commit snapshot can outlive a release or be immutable.
    if (relPath.startsWith("/game-ui/")) {
      const match = /^\/game-ui\/([0-9a-f]{40})(\/.+)$/.exec(relPath);
      const snapshot = match ? releaseAssets?.roots.get(match[1]) : null;
      if (!match || !gameAssetRoot || (!snapshot && gameAssetRoot !== "/game-ui/" + match[1])) {
        return new Response("Not Found", { status: 404 });
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
      }
      relPath = match[2];
      const bundle = gameBundles.get(match[1]);
      if (bundle && relPath.startsWith("/game3d/" + bundle.directory + "/")) {
        const name = relPath.slice(("/game3d/" + bundle.directory + "/").length);
        const asset = bundle.assets.get(name);
        return asset ? serveGameBundle(req, asset) : new Response("Not Found", { status: 404 });
      }
      if (snapshot) { selectedRoot = snapshot; immutable = true; }
      const dir = relPath.split("/")[1];
      if (!PUBLIC_STATIC_DIRS.has(dir) && dir !== "customs" && !VERSIONED_ROOT_ASSETS.has(relPath.slice(1))) {
        return new Response("Forbidden", { status: 403 });
      }
    }
    // Keep older versioned clients on the regular static allowlist.
    if (/^\/v[234]\//.test(relPath)) relPath = relPath.slice(3);
    // The admin shell uses a release-specific path so browser and CDN
    // caches cannot reuse JavaScript from a previous running release.
    const versionedAdmin = relPath.startsWith("/admin-ui/");
    if (versionedAdmin) {
      const prefix = "/admin-ui/" + activeVersion.commit;
      const entry = relPath.startsWith(prefix + "/") ? relPath.slice(prefix.length) : null;
      if (!activeVersion.commit || !ADMIN_ENTRY_FILES.has(entry)) {
        return new Response("Not Found", { status: 404 });
      }
      relPath = entry;
      if (releaseAssets) { selectedRoot = releaseAssets.current; immutable = true; }
    }
    // The remote shell contains no operational data and does not enable
    // the local admin API. Only its static GET/HEAD files are public.
    if ((relPath === "/admin.html" || relPath === "/translations.html" || ADMIN_ENTRY_FILES.has(relPath)) && req.method !== "GET" && req.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const customs = relPath.startsWith("/customs/");
    if (customs) relPath = relPath.replace("/customs/", "/auto-shop/");
    const localAutoShop = (customs || localDev) && AUTO_SHOP_FILES.has(relPath) &&
      (customs || isDirectLocalRequest(req, srv)) &&
      (req.method === "GET" || req.method === "HEAD");
    const localMissionDashboard = storyWorkshop && MISSION_DASHBOARD_FILES.has(relPath)
      && isDirectLocalRequest(req, srv) && (req.method === "GET" || req.method === "HEAD");
    const localMissionStudio = MISSION_STUDIO_FILES.has(relPath) && allowLocalPlaytestControls
      && isDirectLocalRequest(req, srv) && (req.method === "GET" || req.method === "HEAD");
    const holidayReview = (config.devMode || localDev) && relPath === "/holiday2026.html" && ["GET","HEAD"].includes(req.method);
    if (!holidayReview && !localAutoShop && !localMissionDashboard && !localMissionStudio && !isAllowedStaticPath(relPath) && !(localDev && relPath === "/map-editor.html")) {
      return new Response("Forbidden", { status: 403 });
    }
    const filePath = resolve(selectedRoot, "." + relPath);
    const rootPrefix = selectedRoot.endsWith(sep) ? selectedRoot : selectedRoot + sep;
    if (!filePath.startsWith(rootPrefix)) {
      return new Response("Forbidden", { status: 403 });
    }
    const file = Bun.file(filePath);
    const ext = extname(filePath).toLowerCase();
    const contentType = MIME[ext] || "application/octet-stream";
    if (localMissionDashboard || ext !== ".html") return serveStaticAsset(req, file, contentType, { immutable });
    if (await file.exists()) {
      let html = await file.text();
      if (relPath === "/admin.html" && activeVersion.commit) {
        html = html.replace('src="admin.js"', 'src="/admin-ui/' + activeVersion.commit + '/admin.js"');
      }
      if (relPath === "/game.html" && gameAssetRoot) {
        // Both the unversioned source and old release templates resolve
        // every game import through this release prefix, not a fixed /v4/.
        html = html.replace(/(["'])(?:\/v4\/|\.\/)?(game3d|shared|css)\//g,
          (_, quote, dir) => quote + gameAssetRoot + "/" + dir + "/");
        html = html.replace('"/auto-shop/": "/customs/"',
          `"/auto-shop/": "/customs/", "${gameAssetRoot}/auto-shop/": "${gameAssetRoot}/customs/"`);
        const bundle = gameBundles.get(activeVersion.commit);
        if (bundle) html = useGameBundle(html, gameAssetRoot, bundle.directory);
      }
      if (gameAssetRoot && ["/game.html", "/landing.html"].includes(relPath)) {
        html = html.replace(/src="(attribution\.js|landing-i18n\.js)(?=[?"])/g,
          (_, file) => `src="${gameAssetRoot}/${file}`);
      }
      if (relPath === "/landing.html" && gameAssetRoot) {
        html = html.replace('src="./shared/landing-page.js"', `src="${gameAssetRoot}/shared/landing-page.js"`);
      }
      if (entryAssets && gameAssetRoot) {
        html = html.replace(/(["'])(?:\.\/|\/)?([A-Za-z0-9._/-]+)(?=[?"'])/g,
          (match, quote, path) => entryAssets.has(path) ? quote + gameAssetRoot + "/" + path : match);
      }
      const editorMount = localMissionStudio && relPath === "/missions.html" && localDev?.missionStudioRouter?.mount;
      const gameConfig = {
        version: config.gameVersion,
        devMode: config.devMode,
        apiUrl: resolvePublicOrigin(req, url, config) + (editorMount || (missionStudio ? (localDev.missionStudioMount || "") : "")),
        ...(editorMount ? { missionStudio: true, missionStudioMount: editorMount } : {}),
        lang: acceptLanguage(req),
        ...(productionRelease ? { release: productionRelease } : {}),
        ...(relPath === "/admin.html" ? { localAdmin: isDirectLocalRequest(req, srv) } : {}),
        ...(relPath === "/admin.html" && localDev && config.devMode && !config.trustProxy && process.env.NODE_ENV !== "production" && isDirectLocalRequest(req, srv) ? { localUserDeletion: true } : {}),
        ...(config.googleClientId ? { googleClientId: config.googleClientId } : {}),
        ...(config.metaPixelId ? { metaPixelId: config.metaPixelId } : {}),
        ...(localDev ? { localDev: true, branch: localDev.checkout.branch } : {}),
        ...(relPath === "/game.html" && allowMissionReset?.(req, srv, url) ? { missionResetLabel: "Reset mission (dev)" } : {}),
        ...(reviewMap && !liveViceKeyStory ? { readOnlyMap: true } : {}),
        ...(missionStudio && isDirectLocalRequest(req, srv) ? { missionStudio: true, ...(localDev.missionStudioMount ? { missionStudioMount: localDev.missionStudioMount } : {}) } : {}),
        ...(liveViceKeyStory && !getStoryError() ? { liveViceKeyStory: true, storyArrivalRegion: storyArrivalRegion } : {}),
        ...(storyWorkshop && isDirectLocalRequest(req, srv)
          ? { storyWorkshop: true, ...(missionStudio ? {} : { storyArrivalRegion }), wakeCopy: storyWorkshop.snapshot().wake.copy } : {}),
        ...(docksidePlaytest && !getStoryError() && isDirectLocalRequest(req, srv) ? { docksidePlaytest: true, wakeUpBroke } : {}),
      };
      const serialized = JSON.stringify(gameConfig).replace(/</g, "\\u003c");
      const translationPages = relPath === "/map-editor.html" || relPath === "/game.html" || relPath === "/landing.html" ||
        relPath === "/auto-shop/index.html" || PUBLIC_RELEASE_ENTRY_ASSETS.has(relPath);
      const savedCopy = translationPages ? translationSnapshot() : "";
      const configScript = `<script>window.__GAME_CONFIG__ = ${serialized};${savedCopy ? "window.__TRANSLATION_OVERRIDES__ = " + savedCopy + ";" : ""}</script>\n`;
      const injected = html.includes("</head>")
        ? html.replace("</head>", () => `${configScript}</head>`)
        : configScript + html;
      return new Response(localDev ? localDev.reload.inject(injected, relPath) : injected, {
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "no-store, must-revalidate",
          ...(["/admin.html", "/translations.html"].includes(relPath) ? {
            "Content-Security-Policy": "frame-ancestors 'none'",
            "X-Frame-Options": "DENY",
          } : {}),
        },
      });
    }
    return new Response("Not Found", { status: 404 });
  };
}
