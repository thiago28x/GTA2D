import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const RELEASE_FILE = "deploy/release-number.txt";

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

function checkoutRelease(root, commit) {
  if (!commit) return null;
  try {
    const number = execFileSync("git", ["show", commit + ":" + RELEASE_FILE], {
      cwd: root, encoding: "utf8", timeout: 2000, stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return /^[1-9][0-9]{0,17}$/.test(number) ? "v" + number : null;
  } catch {
    return null;
  }
}

// Take the snapshot once as the server loads. A pull must not change the
// reported release until a new process actually starts serving requests.
export function createVersionRoute(root) {
  const commit = checkoutRevision(root);
  const version = {
    commit,
    release: checkoutRelease(root, commit),
    startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
  };
  function handle(method, cors) {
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
  }
  return Object.freeze(Object.assign(handle, { commit, release: version.release }));
}
