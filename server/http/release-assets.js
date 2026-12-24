import { lstatSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const RELEASE_MANIFEST = ".turbo-vice-release.json";
export const RELEASE_HASH = /^[0-9a-f]{40}$/;
export const RELEASE_NUMBER = /^v[1-9][0-9]{0,17}$/;

export function readReleaseAssetManifest(directory, commit) {
  if (!RELEASE_HASH.test(commit || "")) return null;
  const root = resolve(directory, commit);
  try {
    if (!lstatSync(root).isDirectory()) return null; // Not a symlink.
    const marker = resolve(root, RELEASE_MANIFEST);
    if (!lstatSync(marker).isFile() || !lstatSync(resolve(root, "game.html")).isFile() ||
        !lstatSync(resolve(root, "landing.html")).isFile()) return null;
    const data = JSON.parse(readFileSync(marker, "utf8"));
    if (data.schema !== 1 || data.commit !== commit || !RELEASE_NUMBER.test(data.release || "") ||
        !Array.isArray(data.previous) || data.previous.length > 2 ||
        data.previous.some(sha => sha === commit || !RELEASE_HASH.test(sha))) return null;
    return { root, commit, release: data.release, previous: data.previous };
  } catch {
    return null;
  }
}

export function loadReleaseAssetIndex(directory, { commit, release }) {
  const active = readReleaseAssetManifest(directory, commit);
  if (!active || active.release !== release) {
    throw new Error("Prepared static assets do not match the running numbered release. Stage the release before starting.");
  }
  const roots = new Map([[commit, active.root]]);
  for (const sha of active.previous) {
    const peer = readReleaseAssetManifest(directory, sha);
    if (peer && BigInt(peer.release.slice(1)) <= BigInt(release.slice(1))) roots.set(sha, peer.root);
  }
  return { current: active.root, roots };
}
