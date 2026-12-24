/** Static audit of literal import.meta.url assets, including an exact release prefix.
 * Computed names and assets referenced by CSS/HTML are intentionally not inferred.
 */
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { AUTO_SHOP_FILES, isAllowedStaticPath } from "../server/http/static-policy.js";

const root = resolve(import.meta.dir, "..");
const files = new Set(execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0"));
const runtime = /^(game3d|buildings3d|cars3d|npcs3d|shared|data)\/.*\.m?js$/;
const literal = /new\s+URL\(\s*(["'`])([^"'\r\n`]+)\1\s*,\s*import\.meta\.url\s*\)/g;
const host = "https://release.invalid";
const prefix = "/game-ui/" + "a".repeat(40);
const problems = [];
let modules = 0, references = 0;

for (const file of files) {
  if (!runtime.test(file) || /\.(?:test|spec)\.m?js$/.test(file)) continue;
  modules++;
  const code = await readFile(resolve(root, file), "utf8");
  for (const [, , value] of code.matchAll(literal)) {
    if (value.includes("${")) continue;
    const base = new URL(file, host);
    const exact = new URL(value, host + prefix + base.pathname);
    if (exact.origin !== host) continue;
    references++;
    const ordinary = new URL(value, base);
    if (!exact.pathname.startsWith(prefix + "/") ||
        exact.pathname.slice(prefix.length) !== ordinary.pathname) {
      problems.push(`${file}: ${value} escapes the exact release URL`);
      continue;
    }
    let path = decodeURIComponent(ordinary.pathname);
    if (path.startsWith("/customs/")) {
      path = path.replace("/customs/", "/auto-shop/");
      if (!AUTO_SHOP_FILES.has(path)) {
        problems.push(`${file}: ${path} is not an exposed Customs asset`);
        continue;
      }
    } else if (!isAllowedStaticPath(path)) {
      problems.push(`${file}: ${path} is not in the public static set`);
      continue;
    }
    if (!files.has(path.slice(1))) problems.push(`${file}: ${path} is not tracked with this exact case`);
  }
}
console.log(`Audited ${references} literal same-origin asset URL(s) across ${modules} runtime module(s).`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
}
