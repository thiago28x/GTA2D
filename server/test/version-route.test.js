import { test, expect } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createVersionRoute } from "../http/version-route.js";

test("running release does not follow changes to checkout HEAD", async () => {
  const dir = mkdtempSync(join(tmpdir(), "turbo-version-test-"));
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
  try {
    git("init", "-q");
    mkdirSync(join(dir, "deploy"));
    const commit = (name, version) => {
      writeFileSync(join(dir, "deploy/release-number.txt"), version + "\n");
      git("add", "deploy/release-number.txt");
      git("-c", "user.name=Version test", "-c", "user.email=version@example.test",
        "-c", "commit.gpgSign=false", "commit", "--allow-empty", "-qm", name);
      return git("rev-parse", "HEAD");
    };
    const first = commit("first", 1);
    const runningRoute = createVersionRoute(dir);
    const second = commit("second", 2);
    const response = runningRoute("GET", {});
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ commit: first, release: "v1", startedAt: expect.any(String) });
    expect(await createVersionRoute(dir)("GET", {}).json()).toMatchObject({ commit: second, release: "v2" });
    expect(runningRoute("POST", {}).status).toBe(405);
    expect(await runningRoute("HEAD", {}).text()).toBe("");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("running release reports an unknown commit for a source archive", async () => {
  const dir = mkdtempSync(join(tmpdir(), "turbo-version-no-git-test-"));
  try {
    const response = createVersionRoute(dir)("GET", {});
    expect(await response.json()).toMatchObject({ commit: null, release: null });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
