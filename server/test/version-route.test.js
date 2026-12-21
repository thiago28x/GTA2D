import { test, expect } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createVersionRoute } from "../http/version-route.js";

test("running release does not follow changes to checkout HEAD", async () => {
  const dir = mkdtempSync(join(tmpdir(), "turbo-version-test-"));
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
  try {
    git("init", "-q");
    const commit = (name) => {
      git("-c", "user.name=Version test", "-c", "user.email=version@example.test",
        "-c", "commit.gpgSign=false", "commit", "--allow-empty", "-qm", name);
      return git("rev-parse", "HEAD");
    };
    const first = commit("first");
    const runningRoute = createVersionRoute(dir);
    const second = commit("second");
    const response = runningRoute("GET", {});
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ commit: first, startedAt: expect.any(String) });
    expect((await createVersionRoute(dir)("GET", {}).json()).commit).toBe(second);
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
    expect((await response.json()).commit).toBeNull();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
