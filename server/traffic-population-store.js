import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { writeAtomicAuthoringFile } from "./world/map-writer.js";
import { readTextBounded } from "./http/util.js";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import { canEnableInTraffic } from "../shared/vehicle-traffic-overrides.js";

export const TRAFFIC_POPULATION_ROUTE = "/__save-traffic-population";
const prefix = "// Traffic population overrides authored in cars.html (Map 1 Traffic Population).\n"
  + "// { vehicleId: { weight, traffic? } } — weight replaces rarityWeight for\n"
  + "// ambient traffic only; traffic:true also grants traffic eligibility to a\n"
  + "// vehicle that is not in the traffic pool.\nexport default ";
const MAX_WEIGHT = 100000;

function validOverrides(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) return false;
  return Object.entries(values).every(([id, override]) => {
    const spec = Object.hasOwn(VEHICLE_SPECS,id) ? VEHICLE_SPECS[id] : null;
    if (!canEnableInTraffic(spec)) return false;
    if (!override || typeof override !== "object" || Array.isArray(override)) return false;
    if (!Number.isFinite(override.weight) || override.weight < 0 || override.weight > MAX_WEIGHT) {
      return false;
    }
    // Any land vehicle may be granted traffic eligibility; boats and
    // planes stay out of ambient traffic.
    if (Object.hasOwn(override,"traffic") && typeof override.traffic !== "boolean") return false;
    return Object.keys(override).every((key) => key === "weight" || key === "traffic");
  });
}

const revisionOf = source => createHash("sha256").update(source).digest("hex");

export function readTrafficOverrideState(path) {
  const bytes = readFileSync(path);
  const source = bytes.toString("utf8").replace(/\r\n/g, "\n").trimEnd();
  if (!source.startsWith(prefix) || !source.endsWith(";")) {
    throw new Error("Unrecognized traffic overrides file; no changes written.");
  }
  const overrides = JSON.parse(source.slice(prefix.length, -1));
  if (!validOverrides(overrides)) {
    throw new Error("Invalid traffic overrides; no changes written.");
  }
  return {ok:true,overrides,revision:revisionOf(bytes)};
}

export function readTrafficOverrides(path) {
  return readTrafficOverrideState(path).overrides;
}

export function saveTrafficOverrides(path, values, expectedRevision) {
  if (!validOverrides(values)) {
    return { status: 400, body: { ok:false,error: "Invalid traffic population overrides." } };
  }
  if(expectedRevision!==undefined &&
      (typeof expectedRevision!=="string" || !/^[a-f0-9]{64}$/.test(expectedRevision))) {
    return {status:400,body:{ok:false,error:"Invalid traffic revision."}};
  }
  // The complete read/compare/write is synchronous in this server process:
  // two browser tabs cannot both replace the same prior revision.
  const current=readTrafficOverrideState(path); // refuse unknown/corrupt source
  if(expectedRevision!==undefined && current.revision!==expectedRevision) {
    return {status:409,body:{ok:false,error:"revision_conflict",
      message:"Traffic overrides changed. Reload the current values before saving.",
      revision:current.revision}};
  }
  const sorted = Object.fromEntries(
    Object.entries(values)
      .map(([id, override]) => [id, override.traffic
        ? { weight: override.weight, traffic: true }
        : { weight: override.weight }])
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const next=prefix+JSON.stringify(sorted,null,2)+";\n";
  const revision=revisionOf(next);
  if(revision!==current.revision) writeAtomicAuthoringFile(path,next,{label:"Traffic overrides"});
  return { status: 200, body: { ok: true, overrides: sorted,revision } };
}

export async function handleTrafficPopulation(req, path, headers={}) {
  const json = (body, status = 200) =>
    Response.json(body, { status, headers: {...headers,"Cache-Control": "no-store"} });
  if (req.method === "GET") {
    try{return json(readTrafficOverrideState(path));}
    catch(error){return json({ok:false,error:error?.message??String(error)},500);}
  }
  if (req.method !== "PUT") return json({ ok:false,error: "Method not allowed." }, 405);
  if (!req.headers.get("content-type")?.split(";")[0].trim().match(/^application\/json$/i)) {
    return json({ ok:false,error: "Expected a JSON request." }, 415);
  }
  const {text,bad}=await readTextBounded(req,64*1024);
  if(bad)return json({ok:false,error:"Invalid or oversized JSON."},400);
  let input;
  try { input = JSON.parse(text); }
  catch { return json({ ok:false,error: "Invalid JSON." }, 400); }
  if(!input||typeof input!=="object"||Array.isArray(input))
    return json({ok:false,error:"Invalid JSON."},400);
  try {
    const result = saveTrafficOverrides(path, input.overrides,input.expectedRevision);
    return json(result.body, result.status);
  } catch (error) {
    return json({ ok:false,error: error instanceof Error ? error.message : String(error) }, 500);
  }
}
