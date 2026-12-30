export const MIME = {
  ".html": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};

export const PUBLIC_ROOT_FILES = new Set([
  "game.html",
  "landing.html",
  "robots.txt",
  "llms.txt",
  "sitemap.xml",
  "6f8746e4f80f454e82530c64ec452f2a.txt", // IndexNow key (Bing/Yandex)
  "lobby.html",
  "payments.html",
  "showroom.html",
  "lobby.js",
  "setup.html",
  "setup.js",
  "admin.html",
  "admin.js",
  "translations.html",
  "translations.js",
  "attribution.js",
  "landing-i18n.js",
  "features.html",
  "features.js",
  "privacy.html",
  "models.html",
  "cars.html",
]);

// "/", "/index.html" and "/landing.html" all serve landing.html.
// (The file on disk named index.html is a legacy prototype page and is
// intentionally not served.)
export const LANDING_PATHS = new Set(["/", "/index.html", "/landing.html"]);

export const PUBLIC_STATIC_DIRS = new Set([
  "assets",
  "buildings3d",
  "cars3d",
  "css",
  "data",
  "game3d",
  "js",
  "npcs3d",
  "shared",
]);

// Detached browser prototype: expose only its runtime files on the local dev server.
export const AUTO_SHOP_FILES = new Set([
  "/auto-shop/index.html",
  "/auto-shop/shop.css",
  "/auto-shop/ui.js",
  "/auto-shop/catalog.js",
  "/auto-shop/dyno.js",
  "/auto-shop/garage.js",
  "/auto-shop/el-camino-shop.js",
  "/auto-shop/neon-preview.js",
  "/auto-shop/itasha-ember-vinyl.webp",
  "/auto-shop/tora-tiger-vinyl.webp",
  "/auto-shop/plasma-surge-vinyl.webp",
  "/auto-shop/sakura-wink-vinyl.webp",
  "/auto-shop/teal-diva-vinyl.webp",
  "/auto-shop/ghost-maid-vinyl.webp",
  "/auto-shop/straw-captain-hood.webp",
]);

export const MISSION_STUDIO_FILES = new Set(["/missions.html", "/mission-studio.css", "/mission-studio.js", "/mission-studio-copy.js"]);
export const MISSION_DASHBOARD_FILES = new Set(["/mission-dashboard.html", "/mission-dashboard.css", "/mission-dashboard.js"]);
// Public static modules only; this list does not grant access to any admin API.
export const ADMIN_ENTRY_FILES = new Set(["/admin.js", "/translations.js", "/shared/admin-ui-state.js", "/shared/changelog.js"]);

export function isAllowedStaticPath(relPath) {
  if (!relPath.startsWith("/") || relPath.includes("\\") || relPath.includes("\0")) return false;
  if (relPath === "/docs/npc-island-map.html") return true;
  const parts = relPath.slice(1).split("/");
  if (parts.length === 0 || parts.some((p) => !p || p === "." || p === ".." || p.startsWith("."))) {
    return false;
  }
  if (parts.length === 1) return PUBLIC_ROOT_FILES.has(parts[0]);
  return PUBLIC_STATIC_DIRS.has(parts[0]);
}

// Entry scripts already public at the root; these are also safe under an exact release.
export const VERSIONED_ROOT_ASSETS = new Set(["attribution.js", "landing-i18n.js", "lobby.js", "setup.js", "features.js"]);

// These are already public. Pin each exact entrypoint and its explicit
// stylesheet / import-map targets, not page links or new routes.
export const PUBLIC_RELEASE_ENTRY_ASSETS = new Map([
  ["/lobby.html", new Set(["lobby.js", "css/theme.css"])],
  ["/setup.html", new Set(["setup.js", "css/theme.css", "game3d/vendor/three.module.min.js"])],
  ["/features.html", new Set(["features.js"])],
  ["/showroom.html", new Set(["game3d/showroom.js", "game3d/vendor/three.module.min.js", "css/showroom.css"])],
  ["/payments.html", new Set(["game3d/payments.js"])],
]);
