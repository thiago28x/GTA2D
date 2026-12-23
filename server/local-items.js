import { resolve } from "node:path";
import { createItemsLab } from "./services/items-lab.js";

const ROOT = resolve(import.meta.dir, "..");
const STATIC = new Map([
  ["/items.html", "items.html"],
  ["/items-lab.js", "items-lab.js"],
  ["/items-lab.css", "items-lab.css"],
  ["/assets/showroom/xmas-velvet-kiss.webp", "assets/showroom/xmas-velvet-kiss.webp"],
]);
const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};
const json = (body, status = 200) => Response.json(body, { status, headers: HEADERS });

export function serveItemsLab({ port = 5195, lab = createItemsLab() } = {}) {
  return Bun.serve({
    hostname: "127.0.0.1",
    port,
    maxRequestBodySize: 4096,
    async fetch(request, server) {
      const host = "127.0.0.1:" + server.port;
      const origin = "http://" + host;
      if (request.headers.get("host") !== host) return json({ ok: false, code: "LOOPBACK_ONLY" }, 403);
      const path = new URL(request.url).pathname;
      if (request.method === "GET") {
        if (path === "/") return Response.redirect(origin + "/items.html");
        if (path === "/api/items-lab") return json(lab.view());
        if (STATIC.has(path)) return new Response(Bun.file(resolve(ROOT, STATIC.get(path))), { headers: HEADERS });
      }
      if (request.method === "POST" && path === "/api/items-lab") {
        if (request.headers.get("origin") !== origin || request.headers.get("sec-fetch-site") === "cross-site") {
          return json({ ok: false, code: "WRONG_ORIGIN" }, 403);
        }
        if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
          return json({ ok: false, code: "JSON_REQUIRED" }, 415);
        }
        let input;
        try { input = await request.json(); } catch { return json({ ok: false, code: "INVALID_JSON" }, 400); }
        if (!input || typeof input !== "object" || Array.isArray(input)) return json({ ok: false, code: "INVALID_JSON" }, 400);
        const result = lab.mutate(input);
        return json({ ...result, state: lab.view() }, result.ok ? 200 : 409);
      }
      return json({ ok: false, code: "NOT_FOUND" }, 404);
    },
  });
}

if (import.meta.main) {
  if (process.env.NODE_ENV === "production") throw new Error("Items Lab is local development only.");
  const port = process.argv[2] === undefined ? 5195 : Number(process.argv[2]);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("Usage: bun run playtest:items [port 1024-65535]");
  const server = serveItemsLab({ port });
  console.log("[Items Lab] http://127.0.0.1:" + server.port + "/items.html (isolated, in memory)");
}
