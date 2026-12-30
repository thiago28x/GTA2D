import { describe, expect, test } from "bun:test";
import { createGameServer } from "../index.js";

// SEO contract: Google must be able to crawl and index the landing page.
// robots.txt/sitemap.xml were 403 (not in the static allowlist) and the
// landing had no canonical/OG/structured data, so the site was not indexed.
describe("SEO crawlability", () => {
  test("robots.txt, sitemap.xml and landing meta are served", async () => {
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
      const robots = await fetch(`${srv.url}/robots.txt`);
      expect(robots.status).toBe(200);
      expect(robots.headers.get("content-type")).toContain("text/plain");
      expect(await robots.text()).toContain("Sitemap: https://turbovice.online/sitemap.xml");

      const llms = await fetch(`${srv.url}/llms.txt`);
      expect(llms.status).toBe(200);
      expect(llms.headers.get("content-type")).toContain("text/plain");
      expect(await llms.text()).toContain("# Turbo Vice");

      const sitemap = await fetch(`${srv.url}/sitemap.xml`);
      expect(sitemap.status).toBe(200);
      expect(sitemap.headers.get("content-type")).toContain("xml");
      const xml = await sitemap.text();
      expect(xml).toContain("<loc>https://turbovice.online/</loc>");

      const landing = await (await fetch(`${srv.url}/`)).text();
      expect(landing).toContain('<link rel="canonical" href="https://turbovice.online/">');
      expect(landing).toContain('property="og:title"');
      expect(landing).toContain('"@type":"VideoGame"');
      expect(landing).not.toContain('name="robots" content="noindex');

      // App/thin pages stay out of the index.
      for (const page of ["/game.html", "/lobby.html", "/admin.html"]) {
        const html = await (await fetch(`${srv.url}${page}`)).text();
        expect(html).toContain('name="robots" content="noindex');
      }
    } finally {
      await srv.stop(true);
    }
  });
});
