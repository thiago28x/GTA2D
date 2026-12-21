import { test, expect } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareRelease } from "../../deploy/prepare-release.js";

test("preparation increments from main only when content changes and retries reuse the commit", () => {
  const dir = mkdtempSync(join(tmpdir(), "turbo-numbered-release-"));
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const write = (file, value) => writeFileSync(join(dir, file), value + "\n");
  const commit = (message) => {
    git("add", "-A");
    git("commit", "--allow-empty", "-qm", message);
    return git("rev-parse", "HEAD");
  };
  try {
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Release test");
    git("config", "user.email", "release@example.test");
    git("config", "commit.gpgSign", "false");
    write("game.txt", "first");
    const initial = commit("initial");
    git("switch", "-qc", "dev");
    mkdirSync(join(dir, "deploy"));
    write("deploy/release-number.txt", "500");
    write("game.txt", "second");
    const source1 = commit("first change");
    git("switch", "-q", "--detach", initial);

    const first = prepareRelease(dir, source1);
    expect(first).toMatchObject({ release: "v1", created: true });
    expect(prepareRelease(dir, source1)).toEqual({ ...first, created: false });
    expect(git("status", "--porcelain")).toBe("");

    git("switch", "-q", "dev");
    const sameTree = commit("metadata-only commit on dev");
    git("switch", "-q", "--detach", first.commit);
    expect(prepareRelease(dir, sameTree)).toEqual({ ...first, created: false });
    expect(git("status", "--porcelain")).toBe("");

    git("switch", "-q", "dev");
    write("game.txt", "third");
    const source2 = commit("second change");
    git("switch", "-q", "--detach", first.commit);
    const second = prepareRelease(dir, source2);
    expect(second).toMatchObject({ release: "v2", created: true });
    expect(prepareRelease(dir, source2)).toEqual({ ...second, created: false });
    expect(git("show", second.commit + ":deploy/release-number.txt")).toBe("2");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
