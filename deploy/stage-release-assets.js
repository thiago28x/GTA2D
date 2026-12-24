import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { AUTO_SHOP_FILES, PUBLIC_STATIC_DIRS, VERSIONED_ROOT_ASSETS, PUBLIC_RELEASE_ENTRY_ASSETS } from "../server/http/static-policy.js";
import { prepareGameBundle, writeGameBundleSnapshot } from "../server/game-bundle.js";
import { RELEASE_HASH, RELEASE_MANIFEST, RELEASE_NUMBER, readReleaseAssetManifest } from "../server/http/release-assets.js";

const RELEASE_FILE = "deploy/release-number.txt";
const ARCHIVE_MAX_BYTES = 128 * 1024 * 1024;
const scopes = ["game.html", "landing.html", "admin.html", "admin.js",
  ...[...PUBLIC_RELEASE_ENTRY_ASSETS.keys()].map(path => path.slice(1)), ...VERSIONED_ROOT_ASSETS, ...PUBLIC_STATIC_DIRS,
  ...[...AUTO_SHOP_FILES].map(path => path.slice(1))];

// Deployment-only opt-in. Stage from Git objects, never copy the mutable or
// potentially dirty checkout. Archive only the game shell and public graph.
export async function stageReleaseAssets({ root, directory, commit }) {
  if (!directory) throw new Error("Specify a separate release asset directory.");
  if (!RELEASE_HASH.test(commit || "")) throw new Error("Specify the exact full release commit.");
  const cwd = resolve(root);
  const destination = resolve(directory);
  if (destination === cwd || destination.startsWith(cwd + "/") || destination.startsWith(cwd + "\\")) {
    throw new Error("Keep release snapshots outside the mutable deployment checkout.");
  }
  const git = (...args) => execFileSync("git", args, {
    cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 8 * 1024 * 1024,
  });
  const releaseFor = sha => {
    try {
      const release = "v" + git("show", sha + ":" + RELEASE_FILE).trim();
      return RELEASE_NUMBER.test(release) ? release : null;
    } catch { return null; }
  };
  const activeRelease = releaseFor(commit);
  if (!activeRelease) throw new Error("The commit does not have a numbered release.");
  const ancestors = git("log", "--first-parent", "--format=%H", "-n", "24", commit).trim().split("\n");
  const targets = ancestors.map(sha => ({ sha, release: releaseFor(sha) }))
    .filter(item => item.release && BigInt(item.release.slice(1)) <= BigInt(activeRelease.slice(1))).slice(0, 3);
  await mkdir(destination, { recursive: true, mode: 0o750 });

  // Stage earlier snapshots first, then publish the active directory by
  // atomic rename so the service never observes a half-extracted release.
  for (let i = targets.length - 1; i >= 0; i--) {
    const { sha, release } = targets[i];
    const previous = targets.slice(i + 1).map(item => item.sha);
    const existing = readReleaseAssetManifest(destination, sha);
    if (existing?.release === release) continue;
    const temp = await mkdtemp(resolve(destination, ".stage-"));
    try {
      const files = git("ls-tree", "-rlz", sha, "--", ...scopes).split("\0").filter(Boolean);
      let bytes = 0;
      const paths = files.map(line => {
        const separator = line.indexOf("\t");
        const info = line.slice(0, separator), path = line.slice(separator + 1);
        const [mode, type, , length] = info.trim().split(/\s+/);
        if (!path || type !== "blob" || !["100644", "100755"].includes(mode)) {
          throw new Error("Release assets must be ordinary files, not links or submodules.");
        }
        bytes += Number(length);
        return path;
      });
      if (!["game.html", "landing.html"].every(file => paths.includes(file)) ||
          !Number.isSafeInteger(bytes) || bytes > ARCHIVE_MAX_BYTES) {
        throw new Error("Release is missing its game shell or exceeds the static snapshot size cap.");
      }
      // Use the selected scope roots, not thousands of per-file arguments.
      const presentScopes = scopes.filter(scope => paths.some(path => path === scope || path.startsWith(scope + "/")));
      await extractArchive(sha, presentScopes, cwd, temp);
      if (await Bun.file(resolve(temp, "game3d/main.js")).exists()) {
        try { await writeGameBundleSnapshot(temp, await prepareGameBundle(temp)); }
        catch (error) { console.warn("Game bundle could not be staged; native source remains available.", String(error)); }
      }
      await writeFile(resolve(temp, RELEASE_MANIFEST), JSON.stringify({
        schema: 1, commit: sha, release, previous,
      }) + "\n");
      await rename(temp, resolve(destination, sha));
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
  return { commit, release: activeRelease, retained: targets.slice(1).map(item => item.sha) };
}

async function extractArchive(commit, paths, cwd, destination) {
  // Keep the Git archive bounded by the size preflight, and don't depend on
  // subprocess stream/back-pressure differences between Bun releases.
  const archive = resolve(destination, ".archive.tar");
  execFileSync("git", ["archive", "--format=tar", "--output", archive, commit, "--", ...paths], {
    cwd, stdio: ["ignore", "ignore", "inherit"], timeout: 60_000,
  });
  execFileSync("tar", ["-x", "-f", archive, "-C", destination], {
    stdio: ["ignore", "ignore", "inherit"], timeout: 60_000,
  });
  await rm(archive);
}

if (import.meta.main) {
  const [commit, directory = process.env.GAME_RELEASE_ASSETS_DIR] = process.argv.slice(2);
  const result = await stageReleaseAssets({ root: process.cwd(), directory, commit });
  console.log(JSON.stringify(result));
}
