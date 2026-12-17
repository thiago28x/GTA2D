const MAX_BODY = 16 * 1024;

export function corsHeaders(req, config) {
  const origin = req.headers.get("origin");
  const h = { Vary: "Origin" };
  if (origin && config.corsOrigins.includes(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    h["Access-Control-Allow-Methods"] = "GET, POST, PATCH, DELETE, OPTIONS";
    h["Access-Control-Max-Age"] = "600";
  }
  return h;
}

export function json(data, status, cors) {
  return Response.json(data, { status, headers: cors });
}

export const err = (status, error, message, cors) => json({ error, message }, status, cors);

export async function readJson(req) {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_BODY) return { bad: true };
  const text = await req.text();
  if (text.length > MAX_BODY) return { bad: true };
  if (!text) return { value: {} };
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? { value } : { bad: true };
  } catch {
    return { bad: true };
  }
}

export function bearer(req) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "");
  return m ? m[1] : null;
}
