import { expect, test } from "bun:test";
import { createGameServer } from "../index.js";

test("client can stream real versioned M4A media without transferring the full file", async () => {
  const server = await createGameServer({
    host: "127.0.0.1", port: 0, databaseUrl: "", trafficCount: 0,
    liveViceKeyStory: false, devMode: false, serveStatic: true,
  });
  try {
    const { commit } = await (await fetch(server.url + "/version")).json();
    const path = (commit ? "/game-ui/" + commit : "") + "/assets/music/day/day-Neon%20Coastline%20Cruise.m4a";
    const head = await fetch(server.url + path, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.headers.get("Content-Type")).toBe("audio/mp4");
    expect(head.headers.get("Accept-Ranges")).toBe("bytes");
    expect(await head.text()).toBe("");
    const bytes = Number(head.headers.get("content-length"));
    expect(bytes).toBeGreaterThan(3_000_000);
    const first = await fetch(server.url + path, { headers: { Range: "bytes=0-1" } });
    expect(first.status).toBe(206);
    expect(first.headers.get("Content-Range")).toBe(`bytes 0-1/${bytes}`);
    expect((await first.arrayBuffer()).byteLength).toBe(2);
    const suffix = await fetch(server.url + path, { headers: { Range: "bytes=-16" } });
    expect(suffix.status).toBe(206);
    expect(suffix.headers.get("Content-Range")).toBe(`bytes ${bytes - 16}-${bytes - 1}/${bytes}`);
    expect((await suffix.arrayBuffer()).byteLength).toBe(16);
    const beyond = await fetch(server.url + path, { headers: { Range: `bytes=${bytes}-` } });
    expect(beyond.status).toBe(416);
    expect(beyond.headers.get("Content-Range")).toBe(`bytes */${bytes}`);
    const conditional = await fetch(server.url + path, { headers: {
      Range: "bytes=0-1", "If-None-Match": first.headers.get("ETag"),
    } });
    expect(conditional.status).toBe(304);
    const staleRange = await fetch(server.url + path, { headers: {
      Range: "bytes=0-1", "If-Range": '"stale"',
    } });
    expect(staleRange.status).toBe(200);
    await staleRange.body?.cancel();
  } finally {
    await server.stop();
  }
});

test("both beach music tracks stream with byte ranges", async () => {
  const server = await createGameServer({
    host: "127.0.0.1", port: 0, databaseUrl: "", trafficCount: 0,
    liveViceKeyStory: false, devMode: false, serveStatic: true,
  });
  try {
    const { commit } = await (await fetch(server.url + "/version")).json();
    for (const name of ["Island%20Breezes.m4a", "Seaside%20Drift.m4a"]) {
      const path = (commit ? "/game-ui/" + commit : "") + "/assets/music/beach/" + name;
      const head = await fetch(server.url + path, { method: "HEAD" });
      expect(head.status).toBe(200);
      expect(head.headers.get("Content-Type")).toBe("audio/mp4");
      expect(head.headers.get("Accept-Ranges")).toBe("bytes");
      expect(Number(head.headers.get("content-length"))).toBeGreaterThan(3_000_000);
      const first = await fetch(server.url + path, { headers: { Range: "bytes=0-15" } });
      expect(first.status).toBe(206);
      expect((await first.arrayBuffer()).byteLength).toBe(16);
    }
  } finally {
    await server.stop();
  }
});
