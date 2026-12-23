/** Static request/byte inventory, not a browser load-time benchmark. */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";

const root = resolve(process.argv[2] || import.meta.dir + "/..");
const origin = new URL("https://audit.invalid/");
const gameHtml = await readFile(resolve(root, "game.html"), "utf8");
const landingHtml = await readFile(resolve(root, "landing.html"), "utf8");
const imports = JSON.parse(gameHtml.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] || "{}").imports || {};
const transpiler = new Bun.Transpiler({ loader: "js" });
const stats = new Map();
const edges = new Map();

function modulePath(specifier, from) {
  let url = Object.hasOwn(imports, specifier) ? new URL(imports[specifier], origin) : new URL(specifier, from);
  for (const key of Object.keys(imports).filter(k => k.endsWith("/")).sort((a, b) => b.length - a.length)) {
    const prefix = new URL(key, origin);
    if (url.href.startsWith(prefix.href)) {
      url = new URL(imports[key] + url.href.slice(prefix.href.length), origin);
      break;
    }
  }
  if (url.origin !== origin.origin) throw new Error(`Unexpected external import: ${url}`);
  if (url.pathname.startsWith("/customs/")) url.pathname = url.pathname.replace("/customs/", "/auto-shop/");
  return url;
}

async function walk(entries, paths = new Set()) {
  for (const item of entries) {
    const key = item.pathname;
    if (paths.has(key)) continue;
    paths.add(key);
    const bytes = await readFile(resolve(root, "." + decodeURIComponent(key)));
    stats.set(key, { bytes: bytes.length, gzip: gzipSync(bytes).length });
    if (!/\.m?js$/.test(key)) continue;
    const children = transpiler.scanImports(bytes.toString("utf8"))
      .filter(entry => entry.kind === "import-statement")
      .map(entry => modulePath(entry.path, item));
    edges.set(key, children.map(child => child.pathname));
    await walk(children, paths);
  }
  return paths;
}
function totals(paths) {
  return [...paths].reduce((sum, key) => {
    const file = stats.get(key);
    return { requests: sum.requests + 1, rawBytes: sum.rawBytes + file.bytes, gzipEstimatedBytes: sum.gzipEstimatedBytes + file.gzip };
  }, { requests: 0, rawBytes: 0, gzipEstimatedBytes: 0 });
}

// Strongly connected components of the actual static import graph. Shared
// dependencies are not mistaken for import cycles when multiple entries meet.
function dependencyCycles() {
  let sequence = 0;
  const order = new Map(), active = new Set(), stack = [], cycles = [];
  function visit(file) {
    const index = sequence++;
    let low = index;
    order.set(file, index);
    active.add(file);
    stack.push(file);
    for (const child of edges.get(file) ?? []) {
      if (!order.has(child)) low = Math.min(low, visit(child));
      else if (active.has(child)) low = Math.min(low, order.get(child));
    }
    if (low === index) {
      const component = [];
      let item;
      do {
        item = stack.pop();
        active.delete(item);
        component.push(item);
      } while (item !== file);
      if (component.length > 1 || edges.get(file)?.includes(file)) cycles.push(component.sort());
    }
    return low;
  }
  for (const file of edges.keys()) if (!order.has(file)) visit(file);
  return cycles.sort((a, b) => a[0].localeCompare(b[0]));
}

const entryPoints = [];
for (const match of gameHtml.matchAll(/<script\b([^>]*\btype="module"[^>]*)>([\s\S]*?)<\/script>/g)) {
  const src = match[1].match(/\bsrc="([^"]+)"/)?.[1];
  if (src) entryPoints.push(modulePath(src, origin));
  else entryPoints.push(...transpiler.scanImports(match[2])
    .filter(entry => entry.kind === "import-statement").map(entry => modulePath(entry.path, origin)));
}
const shell = await walk(entryPoints);
const preload = await walk([...gameHtml.matchAll(/<link\b[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g)]
  .map(match => modulePath(match[1], origin)));
const runtime = await walk([modulePath("./game3d/main.js", origin)]);
const boot = await Bun.file(resolve(root, "game3d/bootstrap.js")).exists()
  ? await walk([modulePath("./game3d/bootstrap.js", origin)]) : shell;
const firstHero = new Map();
for (const match of landingHtml.matchAll(/<img\b[^>]*class="hero-slide-(?:img|bg)"[^>]*>/g)) {
  const tag = match[0];
  const src = tag.match(/\ssrc="([^"]+)"/)?.[1];
  if (!src || !/\.jpe?g$/i.test(src) || /\sloading="lazy"/.test(tag)) continue;
  firstHero.set(src, (await readFile(resolve(root, decodeURIComponent(src)))).length);
}
console.log(JSON.stringify({
  object: "Source graph over explicit static imports. Gzip numbers are per-file estimates, not elapsed time.",
  gameEntryBeforeViewportDecision: totals(shell),
  directModulePreloadsAndStaticDescendants: totals(preload),
  afterViewportAuthPreparation: totals(new Set([...shell, ...boot])),
  gameRuntimeStaticModuleGraph: totals(new Set([...shell, ...boot, ...runtime])),
  staticDependencyCycles: dependencyCycles(),
  eagerlyDiscoveredUniqueFullSizeHeroImages: { requests: firstHero.size,
    rawBytes: [...firstHero.values()].reduce((sum, size) => sum + size, 0) },
  viceKeyMapRawBytes: (await readFile(resolve(root, "data/island-maps/vice-key-1.json"))).length,
}, null, 2));
