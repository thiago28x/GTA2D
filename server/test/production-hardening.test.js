import { describe, expect, test } from "bun:test";
import { createGameServer } from "../index.js";

describe("production HTTP hardening & config injection", () => {
  test("injects window.__GAME_CONFIG__ into HTML and blocks sensitive static paths", async () => {
    const srv = await createGameServer({
      port: 0,
      host: "127.0.0.1",
      serveStatic: true,
      apiUrl: "https://turbovice.online",
      gameVersion: "1.2.3",
      devMode: false,
      trafficCount: 0,
      colliders: [],
      parkedVehicles: [],
    });

    try {
      // Root, /index.html and /landing.html all serve landing.html
      // with injected __GAME_CONFIG__
      const resRoot = await fetch(`${srv.url}/`);
      expect(resRoot.status).toBe(200);
      expect(resRoot.headers.get("cache-control")).toContain("no-store");
      const html = await resRoot.text();
      const config = JSON.parse(html.match(/window\.__GAME_CONFIG__ = (\{[^<]*\});<\/script>/)[1]);
      expect(config).toMatchObject({version:"1.2.3",devMode:false,apiUrl:"https://turbovice.online"});
      expect(html).toContain("Turbo Vice — Free Online Crime Game in Your Browser");
      expect(html).toContain('href="showroom.html"');

      const resLanding = await fetch(`${srv.url}/landing.html`);
      expect(resLanding.status).toBe(200);
      const landingHtml = await resLanding.text();
      expect(landingHtml).toContain("https://turbovice.online");
      expect(landingHtml).toBe(html);

      const resIndex = await fetch(`${srv.url}/index.html`);
      expect(resIndex.status).toBe(200);
      expect(await resIndex.text()).toBe(html);

      // Public client JS is allowed
      const resJs = await fetch(`${srv.url}/game3d/auth.js`);
      expect(resJs.status).toBe(200);
      expect(resJs.headers.get("content-type")).toContain("application/javascript");

      const resNpcMap = await fetch(`${srv.url}/docs/npc-island-map.html`);
      expect(resNpcMap.status).toBe(200);
      expect(resNpcMap.headers.get("content-type")).toContain("text/html");

      // Sensitive files & server code MUST be blocked
      for (const blocked of [
        "/.env",
        "/.env.example",
        "/.git/config",
        "/package.json",
        "/server/index.js",
        "/VPS-ssh.txt",
        "/../package.json",
      ]) {
        const r = await fetch(`${srv.url}${blocked}`);
        expect(r.status).toBe(403);
      }

      // Malformed URI returns 400 instead of 500
      const badUri = await fetch(`${srv.url}/%E0%A4%A`);
      expect(badUri.status).toBe(400);
    } finally {
      await srv.stop();
    }
  });

  test("/health hides internal metrics for proxied public requests", async () => {
    const srv = await createGameServer({
      port: 0,
      host: "127.0.0.1",
      trafficCount: 0,
      colliders: [],
      parkedVehicles: [],
    });

    try {
      // Direct loopback gets full metrics
      const localRes = await fetch(`${srv.url}/health`);
      expect(localRes.status).toBe(200);
      const localBody = await localRes.json();
      expect(localBody.ok).toBe(true);
      expect(typeof localBody.memoryMb).toBe("number");
      expect(typeof localBody.dbMode).toBe("string");

      // Proxied external request gets minimal health response
      const pubRes = await fetch(`${srv.url}/health`, {
        headers: { "X-Forwarded-For": "203.0.113.10" },
      });
      expect(pubRes.status).toBe(200);
      const pubBody = await pubRes.json();
      expect(pubBody).toEqual({ ok: true, players: 0 });
    } finally {
      await srv.stop();
    }
  });
});
