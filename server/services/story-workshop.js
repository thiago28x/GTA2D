import { createHash, randomUUID } from "node:crypto";
import { readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { validateWorkshop, workshopMeta } from "../../shared/story-workshop.js";

const MAX_CATALOG_BYTES = 96 * 1024;
const digest = (raw) => createHash("sha256").update(raw).digest("hex");
const json = (body, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store" },
});

export function createStoryWorkshop(path) {
  const meta = workshopMeta();
  const read = () => {
    const bytes = readFileSync(path);
    if (bytes.length > MAX_CATALOG_BYTES) throw new Error("Mission catalog is too large.");
    return { revision: digest(bytes), catalog: validateWorkshop(JSON.parse(bytes.toString("utf8"))) };
  };
  let cached = read();
  return {
    // Rooms use the latest published catalog only at a new attachment.
    // Last known good remains playable if a hand-edited file is invalid.
    snapshot: () => cached.catalog,
    async handle(request, unplacedAnchors = []) {
      const responseMeta = { ...meta, unplacedAnchors };
      if (request.method !== "GET" && request.method !== "PUT") return json({ error: "Use GET or PUT." }, 405);
      let update;
      if (request.method === "PUT") {
        if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
          return json({ error: "A JSON request is required." }, 415);
        }
        try {
          if (Number(request.headers.get("content-length")) > MAX_CATALOG_BYTES) throw new Error("Mission catalog is too large.");
          const text = await request.text();
          if (Buffer.byteLength(text) > MAX_CATALOG_BYTES) throw new Error("Mission catalog is too large.");
          update = JSON.parse(text);
          if (!update || typeof update.revision !== "string") throw new Error("Load the latest catalog before saving.");
          validateWorkshop(update.catalog);
        } catch (error) {
          return json({ error: error.message }, 400);
        }
      }
      try {
        // No await between the revision check and atomic replace: tabs cannot
        // silently overwrite each other's latest accepted change.
        const current = read();
        if (!update) {
          cached = current;
          return json({ ...cached, meta: responseMeta });
        }
        if (update.revision !== current.revision) {
          return json({ error: "The catalog changed in another tab. Reload it before saving." }, 409);
        }
        const raw = JSON.stringify(update.catalog, null, 2) + "\n";
        if (Buffer.byteLength(raw) > MAX_CATALOG_BYTES) return json({ error: "Mission catalog is too large." }, 400);
        const temp = path + "." + randomUUID() + ".tmp";
        try {
          writeFileSync(temp, raw, { encoding: "utf8", flag: "wx" });
          renameSync(temp, path);
        } finally {
          try { unlinkSync(temp); } catch {}
        }
        cached = { revision: digest(raw), catalog: JSON.parse(raw) };
        return json({ ...cached, meta: responseMeta });
      } catch (error) {
        console.warn("[story-workshop]", error.message);
        return json({ error: "Could not read or save the story catalog. The last playable catalog is unchanged." }, 500);
      }
    },
  };
}
