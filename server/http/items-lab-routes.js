import { resolve } from "node:path";
import { createItemsLab } from "../services/items-lab.js";

const STATIC = new Map([
  ["/items.html", "items.html"],
  ["/items-lab.js", "items-lab.js"],
  ["/items-lab.css", "items-lab.css"],
  ["/fruit-tree-test.html", "fruit-tree-test.html"],
  ["/fruit-tree-test.css", "fruit-tree-test.css"],
  ["/fruit-tree-test.js", "fruit-tree-test.js"],
]);
const API = "/api/items-lab";
const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'sha256-VUe37/QtK+w7GPDFwpMH+zDdsuRga0GF9tSfwIbdEoc='; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};
const json = (body, status = 200) => Response.json(body, { status, headers: HEADERS });

export function createItemsLabRoutes({ root, lab } = {}) {
  return async function itemsLabRoutes(request, url, directLocal) {
    const path = url.pathname;
    if (path !== API && !STATIC.has(path)) return null;
    if (!directLocal || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
      return json({ ok: false, code: "LOOPBACK_ONLY" }, 403);
    }
    if (request.method === "GET" || request.method === "HEAD") {
      if (path === API) {
        lab ??= createItemsLab();
        return request.method === "HEAD" ? new Response(null, { headers: HEADERS }) : json(lab.view());
      }
      const file = Bun.file(resolve(root, STATIC.get(path)));
      return new Response(request.method === "HEAD" ? null : file, {
        headers: { ...HEADERS, "Content-Type": file.type },
      });
    }
    if (request.method !== "POST" || path !== API) return json({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405);
    if (request.headers.get("origin") !== url.origin || request.headers.get("sec-fetch-site") === "cross-site") {
      return json({ ok: false, code: "WRONG_ORIGIN" }, 403);
    }
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      return json({ ok: false, code: "JSON_REQUIRED" }, 415);
    }
    if (Number(request.headers.get("content-length")) > 4096) return json({ ok: false, code: "BODY_TOO_LARGE" }, 413);
    let input;
    try {
      // Stop reading as soon as a chunked request exceeds our tiny payload budget.
      const reader = request.body?.getReader();
      if (!reader) return json({ ok: false, code: "INVALID_JSON" }, 400);
      let size = 0, raw = "";
      const decoder = new TextDecoder();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 4096) {
            void reader.cancel().catch(() => {});
            return json({ ok: false, code: "BODY_TOO_LARGE" }, 413);
          }
          raw += decoder.decode(value, { stream: true });
        }
      } finally { reader.releaseLock(); }
      input = JSON.parse(raw + decoder.decode());
    } catch { return json({ ok: false, code: "INVALID_JSON" }, 400); }
    if (!input || typeof input !== "object" || Array.isArray(input)) return json({ ok: false, code: "INVALID_JSON" }, 400);
    lab ??= createItemsLab();
    const result = lab.mutate(input);
    return json({ ...result, state: lab.view() }, result.ok ? 200 : 409);
  };
}
