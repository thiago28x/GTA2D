import { getRegion } from "../../shared/regions.js";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const LOCAL_IPS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const PROXY_HEADERS = ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "cf-connecting-ip"];

// Map changes are a local editor capability, never an API authenticated
// solely by a proxy's loopback connection or a DNS-rebinding hostname.
export function isDirectMapEditorRequest(req, remoteAddress) {
  const url = new URL(req.url);
  if (!LOCAL_HOSTS.has(url.hostname) || !LOCAL_IPS.has(remoteAddress) ||
      req.headers.get("sec-fetch-site") === "cross-site" || PROXY_HEADERS.some(name => req.headers.has(name))) return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).origin === url.origin; }
  catch { return false; }
}

export function mapSaveRegion(pathname) {
  const prefix = "/__save-map/";
  if (!pathname.startsWith(prefix)) return null;
  try { return getRegion(decodeURIComponent(pathname.slice(prefix.length)).trim())?.id ?? null; }
  catch { return null; }
}
