#!/usr/bin/env bun
// Phase 2 static client bundle builder for the Capacitor Android APK.
// Produces mobile/www/ containing only player-facing pages, minified game3d/bundle/*,
// and runtime assets (excluding admin/authoring/web-checkout pages and heavy music tracks
// which stream from the HTTPS CDN).

import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { buildGameBundle, useGameBundle } from "../server/game-bundle.js";

const ROOT = resolve(import.meta.dir, "..");
const OUT_DIR = resolve(ROOT, "mobile/www");
const API_URL = (process.env.MOBILE_API_URL || process.env.CAPACITOR_SERVER_URL || "https://turbovice.online")
  .trim()
  .replace(/\/+$/, "");
const APP_VERSION = String(process.env.MOBILE_APP_VERSION || "1.0.0").trim();
const MOBILE_PLATFORM = ["android", "ios"].includes(String(process.env.MOBILE_PLATFORM || "").toLowerCase())
  ? String(process.env.MOBILE_PLATFORM).toLowerCase()
  : "android";

const PLAYER_HTML_PAGES = [
  "landing.html",
  "lobby.html",
  "setup.html",
  "game.html",
  "features.html",
  "privacy.html",
];

const ROOT_RUNTIME_SCRIPTS = [
  "lobby.js",
  "setup.js",
  "landing-i18n.js",
  "attribution.js",
  "features.js",
];

const RUNTIME_DIRS = [
  "css",
  "shared",
  "buildings3d",
  "cars3d",
  "npcs3d",
  "data",
  "game3d",
  "assets",
];

function shouldIncludePath(relPosix) {
  // Never bundle tests, raw music tracks (69+ MB streamed from CDN), or hidden/editor files.
  // Keep tiny UI sound effects under assets/music/sfx/ bundled locally (~31 KB).
  if (relPosix.includes("/.git") || relPosix.startsWith(".")) return false;
  if (relPosix.endsWith(".test.js") || relPosix.endsWith(".spec.js")) return false;
  if (relPosix.startsWith("assets/music/") && relPosix !== "assets/music/sfx" && !relPosix.startsWith("assets/music/sfx/")) {
    return false;
  }
  return true;
}

async function copyFilteredDir(srcDir, dstDir, rootDir) {
  const entries = await readdir(srcDir, { withFileTypes: true });
  await mkdir(dstDir, { recursive: true });
  for (const entry of entries) {
    const srcPath = join(srcDir, entry.name);
    const relPosix = relative(rootDir, srcPath).split(sep).join("/");
    if (!shouldIncludePath(relPosix)) continue;
    const dstPath = join(dstDir, entry.name);
    if (entry.isDirectory()) {
      await copyFilteredDir(srcPath, dstPath, rootDir);
    } else if (entry.isFile()) {
      await cp(srcPath, dstPath);
    }
  }
}

async function walkFiles(dir) {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...await walkFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function injectGameConfig(html, gameConfig, isGamePage) {
  let out = html;
  // Strip web CDN/nginx version prefixes (e.g. /v4/css/theme.css -> css/theme.css)
  // because mobile/www/ serves unprefixed local static files from https://localhost.
  out = out.replace(
    /\b(href|src)=["']\/v\d+\/((?:assets|buildings3d|cars3d|css|data|game3d|js|npcs3d|shared)\/[^"']+)["']/g,
    '$1="$2"',
  );
  if (isGamePage) {
    out = useGameBundle(out, "", "bundle");
  }
  const serialized = JSON.stringify(gameConfig).replace(/</g, "\\u003c");
  const configScript = `<script>window.__GAME_CONFIG__ = ${serialized};</script>\n`;
  return out.includes("</head>")
    ? out.replace("</head>", () => `${configScript}</head>`)
    : configScript + out;
}

async function main() {
  const started = Date.now();
  console.log(`[build-mobile-web] Building Capacitor web bundle -> ${OUT_DIR}`);
  console.log(`[build-mobile-web] API_URL=${API_URL} APP_VERSION=${APP_VERSION}`);

  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });

  // 1. Copy runtime directories (excluding tests & assets/music).
  for (const dir of RUNTIME_DIRS) {
    const src = resolve(ROOT, dir);
    try {
      const s = await stat(src);
      if (s.isDirectory()) {
        await copyFilteredDir(src, resolve(OUT_DIR, dir), ROOT);
      }
    } catch {}
  }

  // 2. Copy root runtime scripts.
  for (const file of ROOT_RUNTIME_SCRIPTS) {
    const src = resolve(ROOT, file);
    if (await Bun.file(src).exists()) {
      await cp(src, resolve(OUT_DIR, file));
    }
  }

  // 3. Build minified split game3d/bundle/* via existing Bun bundler.
  const bundleFiles = await buildGameBundle(ROOT);
  const bundleDir = resolve(OUT_DIR, "game3d/bundle");
  await mkdir(bundleDir, { recursive: true });
  const digest = createHash("sha256");
  for (const [name, blob] of [...bundleFiles].sort(([a], [b]) => a.localeCompare(b))) {
    const buf = Buffer.from(await blob.arrayBuffer());
    digest.update(name).update(buf);
    await writeFile(resolve(bundleDir, name), buf);
  }
  const bundleVersion = digest.digest("hex").slice(0, 12);

  const gameConfig = {
    version: APP_VERSION,
    appVersion: APP_VERSION,
    bundleVersion,
    devMode: false,
    platform: MOBILE_PLATFORM,
    apiUrl: API_URL,
    liveViceKeyStory: true,
    storyArrivalRegion: "mangrove-bay-2",
  };

  // 4. Emit player-facing HTML pages with injected __GAME_CONFIG__.
  for (const page of PLAYER_HTML_PAGES) {
    const src = resolve(ROOT, page);
    if (!await Bun.file(src).exists()) continue;
    const raw = await readFile(src, "utf8");
    const html = injectGameConfig(raw, gameConfig, page === "game.html");
    await writeFile(resolve(OUT_DIR, page), html, "utf8");
    if (page === "landing.html") {
      await writeFile(resolve(OUT_DIR, "index.html"), html, "utf8");
    }
  }

  // 5. Write bundle manifest for OTA / diagnostics.
  const allFiles = await walkFiles(OUT_DIR);
  let totalBytes = 0;
  for (const f of allFiles) {
    totalBytes += (await stat(f)).size;
  }
  const manifest = {
    schema: 1,
    appVersion: APP_VERSION,
    bundleVersion,
    apiUrl: API_URL,
    builtAt: new Date().toISOString(),
    fileCount: allFiles.length,
    totalBytes,
    excludedDirs: ["assets/music"],
  };
  await writeFile(resolve(OUT_DIR, "bundle-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

  const mb = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(
    `[build-mobile-web] Done in ${Date.now() - started}ms: ${allFiles.length} files (${mb} MB), bundleVersion=${bundleVersion}`,
  );
}

main().catch((err) => {
  console.error("[build-mobile-web] FAILED:", err);
  process.exit(1);
});
