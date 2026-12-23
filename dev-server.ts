import { extname, resolve } from "path";
import { clearMapCache, getRegionMapPath, inspectRegionMap, createRegionMapLoader } from "./server/world/map-loader.js";
import { isDirectMapEditorRequest, mapSaveRegion } from "./server/http/map-save-guard.js";
import { writeIslandMapFile } from "./server/world/map-writer.js";
import { readMapAuthoringSource, mapAuthoringRevisionConflict } from "./server/http/map-authoring-revision.js";
import { validatePropertyPlacements } from "./shared/property-map-validation.js";
import { validateIslandMap } from "./shared/island-map-schema.js";
import { createLocalReload } from "./server/local-reload.js";
import { serveStaticAsset } from "./server/static-cache.js";
import { saveVehiclePerformance, saveVehiclePrice, VEHICLE_PRICE_ROUTE } from "./server/vehicle-performance-store.js";
import { handleBuildingModelScale, MODEL_SCALE_ROUTE } from "./server/building-model-scale-store.js";
import { handleTrafficPopulation, TRAFFIC_POPULATION_ROUTE } from "./server/traffic-population-store.js";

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
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

type LegacyDevOptions = {
  port?: number;
  hostname?: string;
  mapSource?: Pick<ReturnType<typeof createRegionMapLoader>, "path" | "inspect" | "clear">;
  reload?: ReturnType<typeof createLocalReload>;
};

const legacyDevOptions = ({
  port = PORT,
  hostname,
  mapSource = { path: getRegionMapPath, inspect: inspectRegionMap, clear: clearMapCache },
  reload = createLocalReload(ROOT),
}: LegacyDevOptions = {}) => ({
  port,
  hostname,
  async fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname === MODEL_SCALE_ROUTE) {
      const ip = server.requestIP(req)?.address;
      const origin = req.headers.get("origin");
      if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
          !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip || "") ||
          (origin && origin !== url.origin) || req.headers.get("sec-fetch-site") === "cross-site" ||
          ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "cf-connecting-ip"]
            .some(header => req.headers.has(header))) {
        return Response.json({ error: "Direct local editor only." }, { status: 403 });
      }
      return handleBuildingModelScale(req, resolve(ROOT, "buildings3d", "model-scales-data.js"));
    }

    if (url.pathname === TRAFFIC_POPULATION_ROUTE) {
      const ip = server.requestIP(req)?.address;
      const origin = req.headers.get("origin");
      if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
          !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip || "") ||
          (origin && origin !== url.origin) || req.headers.get("sec-fetch-site") === "cross-site" ||
          ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "cf-connecting-ip"]
            .some(header => req.headers.has(header))) {
        return Response.json({ error: "Direct local editor only." }, { status: 403 });
      }
      return handleTrafficPopulation(req, resolve(ROOT, "shared", "vehicle-traffic-overrides-data.js"));
    }

    if ((req.method === "PUT" || req.method === "GET") && url.pathname.startsWith("/__save-map/")) {
      if (!isDirectMapEditorRequest(req, server.requestIP(req)?.address)) {
        return Response.json({ ok: false, error: "Direct local editor only." }, { status: 403 });
      }
      const regionId = mapSaveRegion(url.pathname);
      if (!regionId) return Response.json({ ok: false, error: "Unknown regionId." }, { status: 400 });
      if (req.method === "GET") return readMapAuthoringSource(mapSource.inspect(regionId));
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
      const previousSource = mapSource.inspect(regionId);
      const conflict = mapAuthoringRevisionConflict(req, previousSource);
      if (conflict) return conflict;
      const deedErrors = validatePropertyPlacements(check.map, { previousMap: previousSource.lastGood });
      if (deedErrors.length) return Response.json({ ok:false, errors:deedErrors }, { status:400 });
      let revision;
      try { revision = writeIslandMapFile(mapSource.path(regionId), check.map); }
      catch (error) { return Response.json({ ok: false, error: "Map write failed: " + String(error) }, { status: 500 }); }
      mapSource.clear(regionId);
      return Response.json({ ok: true, regionId, revision, path: `data/island-maps/${regionId}.json` });
    }
    if (req.method === "PUT" && url.pathname === "/__save-vehicle-performance") {
      let rawBody: unknown;
      try {
        rawBody = await req.json();
      } catch {
        return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
      }
      try {
        const result = await saveVehiclePerformance(resolve(ROOT, "shared", "vehicle-catalog.js"), rawBody);
        if (!result.ok) {
          return Response.json(result, { status: 400 });
        }
        return Response.json(result);
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : String(error) },
          { status: 500 }
        );
      }
    }
    if (req.method === "PUT" && url.pathname === VEHICLE_PRICE_ROUTE) {
      const ip = server.requestIP(req)?.address;
      const origin = req.headers.get("origin");
      if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
          !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip || "") ||
          (origin && origin !== url.origin) || req.headers.get("sec-fetch-site") === "cross-site" ||
          ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "cf-connecting-ip"]
            .some(header => req.headers.has(header))) {
        return Response.json({ error: "Direct local editor only." }, { status: 403 });
      }
      let rawBody: unknown;
      try {
        rawBody = await req.json();
      } catch {
        return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
      }
      try {
        const result = await saveVehiclePrice(resolve(ROOT, "shared", "vehicle-catalog.js"), rawBody);
        return Response.json(result, { status: result.ok ? 200 : 400 });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : String(error) },
          { status: 500 }
        );
      }
    }
    if (url.pathname === "/__reload") {
      server.timeout(req, 0);
      return reload.subscribe(req.signal);
    }

    const decodedPath = decodeURIComponent(url.pathname);
    const relPath = decodedPath === "/" || decodedPath === "/index.html" ? "/landing.html" : decodedPath;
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
      return new Response(reload.inject(withConfig, relPath), { headers });
    }

    return serveStaticAsset(req, file, headers["Content-Type"]);
  },
});

export function createLegacyDevServer(options: LegacyDevOptions = {}) {
  return Bun.serve(legacyDevOptions(options));
}

if (import.meta.main) {
  createLegacyDevServer();
  console.log(`Live-reload server running at http://localhost:${PORT}`);
}
