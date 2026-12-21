import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

function checkoutRevision(root) {
  // Do not report a containing (unrelated) repository for a source archive.
  if (!existsSync(join(root, ".git"))) return null;
  try {
    const value = execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
      cwd: root, encoding: "utf8", timeout: 2000, stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return /^[a-f0-9]{40}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

// Take the snapshot once as the server loads. A pull must not change the
// reported release until a new process actually starts serving requests.
export function createVersionRoute(root) {
  const version = {
    commit: checkoutRevision(root),
    startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
  };
  return (method, cors) => {
    const headers = new Headers(cors);
    headers.set("Cache-Control", "no-store");
    if (method !== "GET" && method !== "HEAD") {
      headers.set("Allow", "GET, HEAD");
      return new Response(null, { status: 405, headers });
    }
    if (method === "HEAD") {
      headers.set("Content-Type", "application/json");
      return new Response(null, { headers });
    }
    return Response.json(version, { headers });
  };
}
