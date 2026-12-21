import { execFileSync } from "node:child_process";
import { lstatSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const RELEASE_FILE = "deploy/release-number.txt";

export function prepareRelease(root, source) {
  if (!/^[a-f0-9]{40}$/.test(source || "")) throw new Error("Expected a full source commit.");
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  if (git("branch", "--show-current") || git("status", "--porcelain")) {
    throw new Error("Release preparation requires a clean, detached deployment worktree.");
  }
  const base = git("rev-parse", "HEAD");
  const exists = Boolean(git("ls-tree", "--name-only", base, "--", RELEASE_FILE));
  const current = exists ? git("show", base + ":" + RELEASE_FILE) : "0";
  if (!/^(?:0|[1-9][0-9]{0,17})$/.test(current) || (exists && current === "0")) {
    throw new Error("Invalid release number on production main.");
  }

  // Inspect the merged index before committing. A retry after main was pushed
  // (or a restart with identical tracked content) reuses the recorded release.
  git("merge", "--no-commit", "--no-ff", "-X", "theirs", source);
  const changed = Boolean(git("diff", "--cached", "--name-only", base,
    "--", ".", ":(exclude)" + RELEASE_FILE));
  if (!changed && exists) {
    if (lstatSync(git("rev-parse", "--path-format=absolute", "--git-path", "MERGE_HEAD"),
      { throwIfNoEntry: false })) git("merge", "--abort");
    return { commit: base, release: "v" + current, created: false };
  }

  const next = String(BigInt(current) + 1n);
  if (next.length > 18) throw new Error("Release number overflow.");
  const target = join(root, RELEASE_FILE);
  const file = lstatSync(target, { throwIfNoEntry: false });
  if (file && !file.isFile()) throw new Error("Release number path is not a regular file.");
  writeFileSync(target, next + "\n");
  git("add", "--", RELEASE_FILE);
  git("commit", "-m", "Deploy v" + next + " to production");
  return { commit: git("rev-parse", "HEAD"), release: "v" + next, created: true };
}

if (import.meta.main) {
  try {
    process.stdout.write(JSON.stringify(prepareRelease(process.cwd(), process.argv[2])) + "\n");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
