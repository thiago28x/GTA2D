import { expect, test } from "bun:test";
import { bootGamePage } from "../../game3d/page-entry.js";
import { BOOT_COPY, bootText } from "../../game3d/boot-copy.js";
import { requestRegionMap } from "../../shared/region-map-request.js";
import { fetchRegionMap, validateIslandMap } from "../../shared/island-map-schema.js";
import { DEFAULT_REGION_ID, getRegion, REGIONS } from "../../shared/regions.js";

test("the outer touch viewport never loads auth, maps or the game runtime", async () => {
  let mounted = false;
  await bootGamePage({
    mount() { mounted = true; return true; },
    load() { throw new Error("the outer shell loaded the game"); },
    onError(error) { throw error; },
  });
  expect(mounted).toBe(true);
});

test("the actual game viewport starts once and reports import or startup failures", async () => {
  let started = 0;
  const mount = () => false;
  const failures = [];
  const onError = exception => failures.push(exception.message);
  await bootGamePage({ mount, onError,
    load: async () => ({ async startGame() { started++; } }) });
  expect(started).toBe(1);
  await bootGamePage({ mount, onError, load: async () => { throw new Error("import"); } });
  await bootGamePage({ mount, onError,
    load: async () => ({ async startGame() { throw new Error("startup"); } }) });
  expect(failures).toEqual(["import", "startup"]);
});

test("startup copy is available before the main locale graph in all four languages", () => {
  const locales = ["en", "pt", "es", "it"];
  for (const row of BOOT_COPY) {
    expect(row).toHaveLength(locales.length);
    locales.forEach((locale, i) => {
      const expected = row[i].replace("${name}", "Vice Key");
      expect(bootText(row[0], { name: "Vice Key" }, locale)).toBe(expected);
    });
  }
});

test("map transport resolves only known routes and bounds failed speculative work", async () => {
  let path;
  let signal;
  const request = async (url, opts) => {
    path = url;
    signal = opts.signal;
    expect(opts.cache).toBe("no-cache");
    return { ok: true, json: async () => ({ regionId: DEFAULT_REGION_ID }) };
  };
  expect(getRegion("toString")).toBeNull();
  expect(getRegion("__proto__")).toBeNull();
  expect(validateIslandMap({ regionId: "constructor" }).ok).toBe(false);
  expect(await requestRegionMap("constructor", { request })).toEqual({ regionId: DEFAULT_REGION_ID });
  expect(path.pathname.endsWith("/data/island-maps/vice-key-1.json")).toBe(true);
  expect(signal).toBeInstanceOf(AbortSignal);
  expect(await requestRegionMap(DEFAULT_REGION_ID, { request: async () => ({ ok: false }) })).toBeNull();
  expect(await requestRegionMap(DEFAULT_REGION_ID, { request: async () => ({
    ok: true, json: async () => { throw new Error("bad JSON"); },
  }) })).toBeNull();
  expect(await requestRegionMap(DEFAULT_REGION_ID, { timeoutMs: 5, request: (_url, opts) =>
    new Promise(resolve => opts.signal.addEventListener("abort", () => resolve({ ok: false }), { once: true })),
  })).toBeNull();
});

test("all ten shipped maps validate; game rejects missing/wrong map while tools retain fallback", async () => {
  for (const { id } of REGIONS) {
    const request = Bun.file(new URL(`../../data/island-maps/${id}.json`, import.meta.url)).json();
    expect((await fetchRegionMap(id, { request, strict: true })).regionId).toBe(id);
  }
  const missing = Promise.resolve(null);
  const wrong = Promise.resolve({ regionId: "rust-harbor-3" });
  for (const request of [missing, wrong]) {
    await expect(fetchRegionMap(DEFAULT_REGION_ID, { request, strict: true })).rejects.toThrow("authored map");
    expect((await fetchRegionMap(DEFAULT_REGION_ID, { request })).regionId).toBe(DEFAULT_REGION_ID);
  }
});
