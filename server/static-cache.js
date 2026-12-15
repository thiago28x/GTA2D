import { statSync } from "node:fs";

// Public static assets only. Keep the bytes in the browser, but check for
// edits on every use rather than guessing how long this checkout stays valid.
export function serveStaticAsset(req, file, contentType) {
  let stat;
  try {
    stat = statSync(file.name, { bigint: true });
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return new Response("Not Found", { status: 404 });
    throw error;
  }
  if (!stat.isFile()) return new Response("Not Found", { status: 404 });
  const etag = `W/"${stat.size.toString(36)}-${stat.mtimeNs.toString(36)}-${stat.ctimeNs.toString(36)}"`;
  const headers = { "Content-Type": contentType, "Cache-Control": "public, no-cache", ETag: etag };
  if (req.headers.get("If-None-Match")?.split(/\s*,\s*/).some((v) => v === "*" || v.replace(/^W\//, "") === etag.slice(2))) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(req.method === "HEAD" ? null : file, { headers });
}
