import { mkdirSync, watch, writeFileSync } from "fs";
import { extname, join, resolve } from "path";
import { REGIONS_BY_ID } from "./shared/regions.js";
import { validateIslandMap } from "./shared/island-map-schema.js";

const ROOT = resolve(import.meta.dir);
const PORT = 5173;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const clients = new Set<ReadableStreamDefaultController<Uint8Array>>();
const encoder = new TextEncoder();

const LIVE_RELOAD_SCRIPT = `
<script>
(function () {
  var es = new EventSource("/__reload");
  es.onmessage = function (e) {
    if (e.data === "reload") location.reload();
  };
})();
</script>
`;

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
function notifyReload() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    const payload = encoder.encode("data: reload\n\n");
    for (const controller of clients) {
      try {
        controller.enqueue(payload);
      } catch {
        clients.delete(controller);
      }
    }
  }, 80);
}

for (const dir of [".", "assets", "assets/buildings", "buildings3d", "buildings3d/archetypes", "cars3d", "npcs3d", "game3d", "shared"]) {
  try {
    watch(join(ROOT, dir), (_event, filename) => {
      if (!filename || filename.startsWith(".")) return;
      if (/\.(html|js|css|png|jpg|json)$/i.test(filename)) {
        notifyReload();
      }
    });
  } catch {
    // Ignore missing optional folders
  }
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "PUT" && url.pathname.startsWith("/__save-map/")) {
      const regionId = decodeURIComponent(url.pathname.slice("/__save-map/".length)).trim();
      if (!REGIONS_BY_ID[regionId]) {
        return Response.json({ ok: false, error: `Unknown regionId '${regionId}'.` }, { status: 400 });
      }
      let rawBody: unknown;
      try {
        rawBody = await req.json();
      } catch {
        return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
      }
      const check = validateIslandMap(rawBody, regionId);
      if (!check.ok) {
        return Response.json({ ok: false, errors: check.errors }, { status: 400 });
      }
      const mapsDir = resolve(ROOT, "data", "island-maps");
      mkdirSync(mapsDir, { recursive: true });
      const targetFile = resolve(mapsDir, `${regionId}.json`);
      writeFileSync(targetFile, JSON.stringify(check.map, null, 2) + "\n", "utf8");
      return Response.json({ ok: true, regionId, path: `data/island-maps/${regionId}.json` });
    }
    if (url.pathname === "/__reload") {
      let streamController: ReadableStreamDefaultController<Uint8Array>;
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          streamController = controller;
          clients.add(controller);
          controller.enqueue(encoder.encode("data: connected\n\n"));
        },
        cancel() {
          clients.delete(streamController);
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    }

    const relPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const filePath = resolve(ROOT, "." + relPath);
    if (!filePath.startsWith(ROOT)) {
      return new Response("Forbidden", { status: 403 });
    }

    const file = Bun.file(filePath);
    if (!(await file.exists())) {
      return new Response("Not Found", { status: 404 });
    }

    const ext = extname(filePath).toLowerCase();
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store, must-revalidate",
    };

    if (ext === ".html") {
      const html = await file.text();
      const gameConfig = {
        version: process.env.GAME_VERSION || "0.1.0",
        devMode: process.env.DEV_MODE === "true",
        apiUrl: process.env.API_URL || "http://localhost:3001",
      };
      const configScript = `<script>window.__GAME_CONFIG__ = ${JSON.stringify(gameConfig)};</script>\n`;
      const withConfig = html.includes("</head>")
        ? html.replace("</head>", `${configScript}</head>`)
        : configScript + html;
      const injected = withConfig.includes("</body>")
        ? withConfig.replace("</body>", `${LIVE_RELOAD_SCRIPT}</body>`)
        : withConfig + LIVE_RELOAD_SCRIPT;
      return new Response(injected, { headers });
    }

    return new Response(file, { headers });
  },
});

console.log(`Live-reload server running at http://localhost:${PORT}`);
