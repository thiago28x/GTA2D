import { statSync } from "node:fs";

// Parse a single media range, without accepting an oversized value or a
// multipart response. An unsupported header falls back to the full response.
function mediaRange(header, size) {
  if (!header || header.length > 96 || !Number.isSafeInteger(size)) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const first = match[1] ? Number(match[1]) : null;
  const last = match[2] ? Number(match[2]) : null;
  if ((first !== null && !Number.isSafeInteger(first)) || (last !== null && !Number.isSafeInteger(last))) return null;
  if (!size || (first === null && !last) || (first !== null && (first >= size || (last !== null && last < first)))) {
    return { unsatisfiable: true };
  }
  const start = first === null ? Math.max(0, size - last) : first;
  const end = first === null || last === null ? size - 1 : Math.min(last, size - 1);
  return { start, end };
}

// Public static assets only. Keep the bytes in the browser, but check for
// edits on every use rather than guessing how long this checkout stays valid.
export function serveStaticAsset(req, file, contentType, { immutable = false } = {}) {
  let stat;
  try {
    stat = statSync(file.name, { bigint: true });
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return new Response("Not Found", { status: 404 });
    throw error;
  }
  if (!stat.isFile()) return new Response("Not Found", { status: 404 });
  const etag = `W/"${stat.size.toString(36)}-${stat.mtimeNs.toString(36)}-${stat.ctimeNs.toString(36)}"`;
  const headers = { "Content-Type": contentType, ETag: etag,
    "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "public, no-cache" };
  if (req.headers.get("If-None-Match")?.split(/\s*,\s*/).some((v) => v === "*" || v.replace(/^W\//, "") === etag.slice(2))) {
    return new Response(null, { status: 304, headers });
  }
  const media = /^(audio|video)\//.test(contentType);
  if (media) headers["Accept-Ranges"] = "bytes";
  // The validator above is weak: it must not be used to honor If-Range.
  // A conditional range therefore returns a full body, not mismatched bytes.
  const range = media && req.method === "GET" && !req.headers.has("If-Range")
    ? mediaRange(req.headers.get("Range"), Number(stat.size)) : null;
  if (range?.unsatisfiable) {
    return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${stat.size}` } });
  }
  if (range) {
    return new Response(file.slice(range.start, range.end + 1), { status: 206, headers: {
      ...headers, "Content-Range": `bytes ${range.start}-${range.end}/${stat.size}`,
      "Content-Length": String(range.end - range.start + 1),
    } });
  }
  headers["Content-Length"] = String(stat.size);
  // Bun's zero-copy file sender may independently apply a Range header.
  // Use an ordinary stream when we deliberately selected the complete body.
  const body = req.method === "HEAD" ? null : media && req.headers.has("Range")
    ? file.stream().pipeThrough(new TransformStream()) : file;
  return new Response(body, { headers });
}
