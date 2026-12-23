// Usage: bun scripts/render-holiday-showroom-art.mjs
// Chrome must be installed; set CHROME_BIN if it isn't at a standard path.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { HOLIDAY_2026_SHOWROOM } from "../shared/holiday-2026-catalog.js";
const root = resolve(import.meta.dir, "..");
const output = join(root, "assets", "showroom");
const chromeBin = process.env.CHROME_BIN || [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium",
].find(existsSync);
if (!chromeBin) throw Error("Set CHROME_BIN to your Chromium or Chrome executable");
await mkdir(output, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), "tv-home-listings-"));
const page = `<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/game3d/vendor/three.module.min.js"}}</script>
<canvas style="width:480px;height:460px"></canvas>
<script type="module">
import { createHolidayPreview } from "/game3d/holiday-showroom-preview.js";
window.renderHoliday=async item=>{
  const canvas=document.querySelector("canvas");
  const view=await createHolidayPreview(canvas,item,{artwork:true});
  const data=canvas.toDataURL("image/webp",.92);
  view.dispose();
  canvas.replaceWith(canvas.cloneNode());
  return data;
};
</script>`;
const server = Bun.serve({
  hostname: "127.0.0.1", port: 0,
  fetch(req) {
    const pathname = decodeURIComponent(new URL(req.url).pathname);
    if (pathname === "/") return new Response(page, { headers: { "Content-Type": "text/html" } });
    const file = resolve(root, "." + pathname);
    if (!file.startsWith(root + sep) || !/\.(js|png|webp)$/.test(file)) return new Response(null, { status: 404 });
    return new Response(Bun.file(file));
  },
});
const chrome = spawn(chromeBin, ["--headless=new", "--enable-unsafe-swiftshader", "--remote-debugging-port=0",
  "--user-data-dir=" + profile, `http://127.0.0.1:${server.port}/`], { stdio: "ignore" });
let ws;
try {
  let target;
  for (let i = 0; i < 140 && !target; i++) {
    try {
      const port = (await Bun.file(join(profile, "DevToolsActivePort")).text()).split("\n")[0];
      target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(({ type }) => type === "page");
    } catch {}
    if (!target) await Bun.sleep(100);
  }
  if (!target) throw Error("Unable to connect to Chrome");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let seq = 0;
  const evaluate = (expression) => new Promise((ok, no) => {
    const id = ++seq;
    const timeout = setTimeout(() => no(Error("Browser evaluation timed out")), 15000);
    ws.onmessage = ({ data }) => {
      const reply = JSON.parse(data);
      if (reply.id !== id) return;
      clearTimeout(timeout);
      const error = reply.error?.message || reply.result?.exceptionDetails?.exception?.description;
      if (error) no(Error(error)); else ok(reply.result.result.value);
    };
    ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, returnByValue: true, awaitPromise: true } }));
  });
  for (let i = 0; i < 120 && !await evaluate("!!window.renderHoliday"); i++) await Bun.sleep(100);
  for (const item of HOLIDAY_2026_SHOWROOM) {
    const data=await evaluate(`window.renderHoliday(${JSON.stringify(item)})`);
    if (!data?.startsWith("data:image/webp;base64,")) throw Error("WebP export failed for "+item.id);
    await Bun.write(join(output,item.id+".webp"),Buffer.from(data.split(",")[1],"base64"));
    console.log(item.id);
  }
} finally {
  ws?.close();
  const done = new Promise((ok) => chrome.once("close", ok));
  if (chrome.exitCode === null) {
    chrome.kill();
    await Promise.race([done, Bun.sleep(2000)]);
  }
  server.stop(true);
  await rm(profile, { recursive: true, force: true });
}
