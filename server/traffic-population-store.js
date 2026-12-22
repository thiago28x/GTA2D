import { readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import { TRAFFIC_ENABLEABLE } from "../shared/vehicle-traffic-overrides.js";

export const TRAFFIC_POPULATION_ROUTE = "/__save-traffic-population";
const prefix = "// Traffic population overrides authored in cars.html (Map 1 Traffic Population).\n"
  + "// { vehicleId: { weight, traffic? } } — weight replaces rarityWeight for\n"
  + "// ambient traffic only; traffic:true also grants traffic eligibility to a\n"
  + "// vehicle that is not in the traffic pool.\nexport default ";
const LOCKED_CATEGORIES = new Set(["watercraft", "aircraft"]);
const MAX_WEIGHT = 100000;

function validOverrides(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) return false;
  return Object.entries(values).every(([id, override]) => {
    const spec = VEHICLE_SPECS[id];
    if (!spec || LOCKED_CATEGORIES.has(spec.category)) return false;
    if (!override || typeof override !== "object" || Array.isArray(override)) return false;
    if (!Number.isFinite(override.weight) || override.weight < 0 || override.weight > MAX_WEIGHT) {
      return false;
    }
    // Only the allowlisted fast cars may be granted traffic eligibility;
    // boats, planes and famous/movie cars stay out of ambient traffic.
    if (override.traffic && !TRAFFIC_ENABLEABLE.includes(id)) return false;
    return Object.keys(override).every((key) => key === "weight" || key === "traffic");
  });
}

export function readTrafficOverrides(path) {
  const source = readFileSync(path, "utf8").replace(/\r\n/g, "\n").trimEnd();
  if (!source.startsWith(prefix) || !source.endsWith(";")) {
    throw new Error("Unrecognized traffic overrides file; no changes written.");
  }
  const values = JSON.parse(source.slice(prefix.length, -1));
  if (!validOverrides(values)) {
    throw new Error("Invalid traffic overrides; no changes written.");
  }
  return values;
}

export function saveTrafficOverrides(path, values) {
  if (!validOverrides(values)) {
    return { status: 400, body: { error: "Invalid traffic population overrides." } };
  }
  readTrafficOverrides(path); // refuse to clobber an unrecognized file
  const sorted = Object.fromEntries(
    Object.entries(values)
      .map(([id, override]) => [id, override.traffic
        ? { weight: override.weight, traffic: true }
        : { weight: override.weight }])
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const temp = path + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temp, prefix + JSON.stringify(sorted, null, 2) + ";\n", { flag: "wx" });
    renameSync(temp, path);
  } finally {
    try { unlinkSync(temp); } catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  return { status: 200, body: { ok: true, overrides: sorted } };
}

export async function handleTrafficPopulation(req, path) {
  const json = (body, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (req.method !== "PUT") return json({ error: "Method not allowed." }, 405);
  if (!req.headers.get("content-type")?.split(";")[0].trim().match(/^application\/json$/i)) {
    return json({ error: "Expected a JSON request." }, 415);
  }
  let input;
  try { input = await req.json(); }
  catch { return json({ error: "Invalid JSON." }, 400); }
  try {
    const result = saveTrafficOverrides(path, input?.overrides);
    return json(result.body, result.status);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}
