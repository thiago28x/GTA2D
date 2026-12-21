import { readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { supportsGlobalModelScale, MODEL_SCALE_MIN, MODEL_SCALE_MAX } from "../buildings3d/recipes.js";

export const MODEL_SCALE_ROUTE = "/__building-model-scale";
const prefix = "// Shared model scale overrides authored in Map Editor. Values multiply each preset's built-in scale.\nexport default ";

export function readModelScales(path) {
  const source = readFileSync(path, "utf8").replace(/\r\n/g, "\n").trimEnd();
  if (!source.startsWith(prefix) || !source.endsWith(";")) {
    throw new Error("Unrecognized model scale file; no changes written.");
  }
  const values = JSON.parse(source.slice(prefix.length, -1));
  if (!values || typeof values !== "object" || Array.isArray(values) ||
      Object.entries(values).some(([key, value]) => !supportsGlobalModelScale(key) || !validScale(value))) {
    throw new Error("Invalid shared model scales; no changes written.");
  }
  return values;
}

const validScale = x => Number.isFinite(x) && x >= MODEL_SCALE_MIN && x <= MODEL_SCALE_MAX &&
  Math.round(x * 100) / 100 === x;

export function saveModelScale(path, key, scale, expected) {
  if (!supportsGlobalModelScale(key) || !validScale(scale) || !validScale(expected)) {
    return { status: 400, body: { error: "Choose a supported model and a scale from 50% to 200%." } };
  }
  const values = readModelScales(path);
  if ((values[key] ?? 1) !== expected) {
    return { status: 409, body: { error: "This model changed in another editor. Reload before saving." } };
  }
  if (scale !== expected) {
    if (scale === 1) delete values[key];
    else values[key] = scale;
    const sorted = Object.fromEntries(Object.entries(values).sort(([a], [b]) => a.localeCompare(b)));
    const temp = path + "." + randomUUID() + ".tmp";
    try {
      writeFileSync(temp, prefix + JSON.stringify(sorted, null, 2) + ";\n", { flag: "wx" });
      renameSync(temp, path);
    } finally {
      try { unlinkSync(temp); } catch (error) { if (error.code !== "ENOENT") throw error; }
    }
  }
  return { status: 200, body: { ok: true, scale } };
}

export async function handleBuildingModelScale(req, path) {
  const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (req.method === "GET") return json({ ok: true });
  if (req.method !== "PUT") return json({ error: "Method not allowed." }, 405);
  if (!req.headers.get("content-type")?.split(";")[0].trim().match(/^application\/json$/i)) {
    return json({ error: "Expected a JSON request." }, 415);
  }
  let input;
  try { input = await req.json(); }
  catch { return json({ error: "Invalid JSON." }, 400); }
  try {
    const result = saveModelScale(path, input?.key, input?.scale, input?.expected);
    return json(result.body, result.status);
  } catch (error) {
    console.error("[model scale]", error);
    return json({ error: "Could not write the shared model scale file." }, 500);
  }
}
