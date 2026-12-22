import { expect, test } from "bun:test";
import { buildJoinUrl, NetClient, NET_STATE } from "../../game3d/net.js";
import { serveStaticAsset } from "../static-cache.js";
import { mkdtemp, writeFile, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("quick reconnect keeps the last island but never resends a spent lobby ticket", () => {
  const original = "ws://localhost:5173/ws?ticket=one-use&roomId=old&regionId=vice-key-1&spawnX=12.5&spawnZ=-8&spawnHeading=1.57";
  expect(buildJoinUrl(original, null)).toBe(original);
  const url = new URL(buildJoinUrl(original, "rust-harbor-3"));
  expect(Object.fromEntries(url.searchParams)).toEqual({ regionId: "rust-harbor-3" });
});

test("an expired same-island reconnect falls back to the lobby", () => {
  let code;
  const net = new NetClient({
    wsUrl: "ws://unused.test/ws",
    initialResume: { until: Date.now() - 1, regionId: "vice-key-1" },
    onLobbyRedirect(reason) { code = reason; },
  });
  net.connect();
  expect(net.state).toBe(NET_STATE.AUTH_TERMINATED);
  expect(code).toBe("RESUME_EXPIRED");
});

test("static cache returns fresh bytes after editing a file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gta2d-cache-"));
  const path = join(dir, "fixture.js");
  try {
    await writeFile(path, "old");
    const first = serveStaticAsset(new Request("http://localhost/fixture.js"), Bun.file(path), "text/javascript");
    expect(await first.text()).toBe("old");
    const input = new Request("http://localhost/fixture.js", { headers: { "If-None-Match": first.headers.get("etag") } });
    expect(serveStaticAsset(input, Bun.file(path), "text/javascript").status).toBe(304);
    await writeFile(path, "new contents");
    const fresh = serveStaticAsset(input, Bun.file(path), "text/javascript");
    expect(fresh.status).toBe(200);
    expect(await fresh.text()).toBe("new contents");
  } finally {
    await rm(path, { force: true });
    await rmdir(dir);
  }
});
