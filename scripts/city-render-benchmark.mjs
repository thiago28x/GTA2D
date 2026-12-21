#!/usr/bin/env node
// Local solo benchmark; requires Node >=22 and a Chromium binary.
// node scripts/city-render-benchmark.mjs --help
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { dirname, extname, resolve, sep } from "node:path";
import { arch, cpus, platform, release, tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: opt } = parseArgs({ options: {
  help: { type: "boolean" }, browser: { type: "string" }, baseline: { type: "string" },
  candidate: { type: "string" }, "baseline-ref": { type: "string" }, "candidate-ref": { type: "string" }, presets: { type: "string", default: "1,2,4,0" },
  runs: { type: "string", default: "3" }, seconds: { type: "string", default: "30" },
  warmup: { type: "string", default: "3" }, "prime-route": { type: "boolean" }, viewport: { type: "string", default: "2181x766" },
  mobile: { type: "boolean" }, dpr: { type: "string", default: "1" }, software: { type: "boolean" }, headed: { type: "boolean" },
  gpu: { type: "boolean" }, "clear-traffic": { type: "boolean" }, profile: { type: "string" }, screenshots: { type: "string" }, pose: { type: "string" }, hour: { type: "string", default: "11" }, region: { type: "string", default: "vice-key-1" },
  quality: { type: "string", default: "balanced" }, "baseline-quality": { type: "string" }, "candidate-quality": { type: "string" }, "auto-quality": { type: "boolean" }, "auto-distance": { type: "boolean" }, "fps-target": { type: "string" }, "baseline-query": { type: "string" },
  "candidate-query": { type: "string" }, "power-mode": { type: "string", default: "unrecorded" },
}});
if (opt.help) {
  console.log(`Usage: node scripts/city-render-benchmark.mjs [options] > report.json
  --browser /path/to/chromium  (or CHROME_BIN; defaults to chromium)
  --baseline /path/to/clean/baseline --candidate /path/to/candidate
  --baseline-ref COMMIT --candidate-ref COMMIT  Label exported checkouts
  --baseline-query cityLod=0&citySmallShadows=0&cityMaterialBatching=0  (uses candidate checkout if no baseline path)
  --candidate-query name=value  Local debug toggles, optional
  --presets 1,2,4,0  Low, Medium, Max, Near (default)
  --runs 3 --seconds 30 --warmup 3 --viewport 2181x766
  --prime-route  Discard one drive per variant/preset before recording
  --mobile --dpr 2  Enable touch/mobile emulation, optional device pixel ratio
  --software  Force SwiftShader  |  --headed  Use a foreground desktop window
  --gpu  Sample non-blocking GPU timer queries when supported
  --clear-traffic  Controlled run without moving traffic (parked cars remain)
  --profile street|shore|census  Stationary paired profiler or city census/stats
  --hour 11 --screenshots /output/path  Optional reference images after each run
  --pose x,z,azimuth  Optional stationary position and yaw (radians)
  --quality balanced --baseline-quality balanced --candidate-quality low
  --auto-quality --auto-distance --fps-target 30
  --power-mode plugged-in --region vice-key-1`);
  process.exit(0);
}
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const candidate = resolve(opt.candidate || repo);
const compare = Boolean(opt.baseline || opt["baseline-query"] || opt["baseline-quality"]);
const baseline = resolve(opt.baseline || candidate);
const windowSize = /^(\d+)x(\d+)$/.exec(opt.viewport);
if (!windowSize || windowSize.slice(1).some(n => Number(n) < 1 || Number(n) > 8192)) throw Error("Use --viewport WIDTHxHEIGHT.");
const [width, height] = windowSize.slice(1).map(Number);
const deviceScaleFactor = Number(opt.dpr);
const count = Number(opt.runs), seconds = Number(opt.seconds), warmup = Number(opt.warmup);
const presets = opt.presets.split(",").map(Number);
const hour = Number(opt.hour);
const fpsTarget = opt["fps-target"] == null ? null : Number(opt["fps-target"]);
const pose = opt.pose?.split(",").map(Number) ?? (opt.region === "rust-harbor-3" ? [-181, 32, Math.PI / 4]
  : [172.6, opt.profile === "shore" ? 92 : 65.94, opt.profile === "shore" ? Math.PI : Math.PI / 4]);
if (!Number.isFinite(deviceScaleFactor) || deviceScaleFactor < 0.5 || deviceScaleFactor > 5 || !Number.isInteger(count) || count < 1 || !Number.isFinite(seconds) || seconds < 1 ||
    !Number.isFinite(warmup) || warmup < 0 || presets.some(n => !Number.isInteger(n) || n < 0 || n > 4) ||
    !Number.isFinite(hour) || hour < 0 || hour >= 24 || pose.length !== 3 || !pose.every(Number.isFinite) ||
    ![null, 30, 60].includes(fpsTarget) || ![opt.quality, opt["baseline-quality"], opt["candidate-quality"]].every(q => q == null || ["low", "performance", "balanced", "high"].includes(q)) ||
    (opt.profile && !["street", "shore", "census"].includes(opt.profile))) throw Error("Invalid runs, seconds, warmup, presets or profile.");
if (!opt.profile && (opt.region !== "vice-key-1" || opt.pose)) throw Error("The recorded drive is fixed. Use --profile to set a different map or pose.");
const browserBin = opt.browser || process.env.CHROME_BIN || "chromium";

const ROUTE = [
  [160, 71.7], [143, 73.6], [124, 78.8], [107, 77.7], [91, 74.5], [76, 72.3],
  [76, 65], [72, 55], [72.7, 47], [75, 39], [81.5, 32.8], [90, 37.9],
  [102.3, 43], [117, 46.6], [137, 43], [151, 37], [161, 30.5],
];

// Appended to main.js only by this benchmark's loopback HTTP fixture. Production
// code and multiplayer routes/inputs are untouched.
const instrumentation = "\n(" + function installBenchmark() {
  function configure(preset, quality, hour, autoQuality, autoDistance, fpsTarget) {
    const change = (id, value, event = "change") => {
      const node = document.getElementById(id);
      if (!node) return;
      if (typeof value === "boolean") node.checked = value;
      else node.value = String(value);
      node.dispatchEvent(new Event(event, { bubbles: true }));
    };
    change("autoDrawDistance", Boolean(autoDistance));
    if (document.getElementById("graphicsQuality")) {
      change("autoGraphicsQuality", Boolean(autoQuality));
      change("graphicsQuality", quality);
      if (fpsTarget !== null) change("graphicsFrameTarget", fpsTarget);
    } else {
      renderer.setPixelScale(2);
    }
    change("drawDistance", preset, "input");
    dayNight.setManualOverride(hour / 24);
  }
  const raf = () => new Promise(resolve => requestAnimationFrame(resolve));
  function readGpu(gl) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  }
  const gameReadyTime = gameReady.then(() => performance.now());
  window.__cityBench = {
    async stationary({ preset, quality, warmup, profile, hour, autoQuality, autoDistance, fpsTarget, pose }) {
      const gameReadyMs = await gameReadyTime;
      configure(preset, quality, hour, autoQuality, autoDistance, fpsTarget);
      window.__TV_DEBUG__.teleport(pose[0], pose[1]);
      renderer.azimuth = pose[2];
      await new Promise(resolve => setTimeout(resolve, warmup * 1000));
      const gl = renderer.renderer.getContext();
      const { info } = renderer.renderer;
      const reset = info.autoReset;
      let frame;
      try {
        info.autoReset = false;
        info.reset();
        const start = performance.now();
        renderer.render();
        frame = { cpuSubmitMs: performance.now() - start, calls: info.render.calls, triangles: info.render.triangles,
          distance: drawDistance.preset.id, pixelScale: renderer.pixelScale,
          renderWidth: renderer.colorTarget.width, renderHeight: renderer.colorTarget.height };
      } finally {
        info.autoReset = reset;
      }
      if (profile === "census") {
        const census = await window.__TV_DEBUG__.cityRenderCensus?.();
        return { gpu: readGpu(gl), gameReadyMs, frame, census: census ?? null };
      }
      if (!gl.getExtension("EXT_disjoint_timer_query_webgl2")) return { gpu: readGpu(gl), gameReadyMs, frame, gpuMs: null, reason: "GPU timer unavailable", rows: [] };
      return { gpu: readGpu(gl), gameReadyMs, frame, rows: await window.__TV_DEBUG__.profileRender(profile === "shore" ? 36 : 12) };
    },
    async drive({ preset, quality, duration, warmup, route, sampleGpu, hour, autoQuality, autoDistance, fpsTarget, clearTraffic }) {
      const gameReadyMs = await gameReadyTime;
      if (document.hidden || !document.hasFocus()) throw Error("Benchmark tab must be visible and focused");
      configure(preset, quality, hour, autoQuality, autoDistance, fpsTarget);
      const { soloRoom: room } = net;
      if (clearTraffic) {
        // Control cohort only: remove moving vehicles from this disposable solo
        // room and prevent ambient boats from refilling while we measure.
        for (const vehicle of room.vehicles.vehicles.values()) {
          if (vehicle.state === VEHICLE_STATE.TRAFFIC || vehicle.originalTraffic) room.vehicles.removeVehicle(vehicle.netId);
        }
        if (room.vehicles.boatTraffic) room.vehicles.boatTraffic.slots.length = 0;
      }
      window.__TV_DEBUG__.teleport(172.6, 65.94, -2.36);
      renderer.azimuth = Math.PI / 4;
      const car = room.vehicles.spawnVehicle({ modelId: "redHatchback", colorHex: "#a93239", x: 172.6, z: 65.94, heading: -2.36, tick: room.tickCount });
      if (!room.handleVehicleEnter(net.playerId, car.netId).ok) throw Error("Solo room could not enter benchmark car");
      const waitStart = performance.now();
      while (player.vehicle?.netId !== car.netId && performance.now() - waitStart < 10000) await raf();
      if (player.vehicle?.netId !== car.netId) throw Error("Benchmark vehicle was not received by the client");
      await new Promise(resolve => setTimeout(resolve, warmup * 1000));
      const driver = player.vehicle;
      const info = renderer.renderer.info;
      const gl = renderer.renderer.getContext();
      const ext = sampleGpu ? gl.getExtension("EXT_disjoint_timer_query_webgl2") : null;
      const original = renderer.render;
      const originalAutoReset = info.autoReset;
      const frames = [], gpuTimes = [], checkpoints = [], phases = [];
      const settingsNow = () => ({ distance: drawDistance.preset.id, pixelScale: renderer.pixelScale });
      const queries = [];
      let idx = 0, frameStart = null, lastMask = "", totalDistance = 0, leftCar = false, nextCheckpoint = 0;
      let lastX = driver.x, lastZ = driver.z, gpuDisjoint = false;
      const initialHp = driver.damage?.hp ?? 0;
      function pollQueries() {
        if (!ext) return;
        gpuDisjoint ||= Boolean(gl.getParameter(ext.GPU_DISJOINT_EXT));
        while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
          const query = queries.shift();
          gpuTimes.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(query);
        }
      }
      renderer.render = function (...args) {
        const start = performance.now();
        info.reset();
        const query = ext && !gpuDisjoint && frames.length % 12 === 0 && queries.length < 8 ? gl.createQuery() : null;
        if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
        try { original.apply(this, args); }
        finally {
          if (query) {
            gl.endQuery(ext.TIME_ELAPSED_EXT);
            queries.push(query);
          }
        }
        frames.push({ interval: frameStart === null ? null : start - frameStart,
          submit: performance.now() - start, calls: info.render.calls, triangles: info.render.triangles, waypoint: idx, x: driver.x, z: driver.z, speed: driver.speed, ...settingsNow() });
        frameStart = start;
        pollQueries();
      };
      info.autoReset = false;
      try {
        const origin = await raf();
        let elapsed = 0;
        while (elapsed < duration) {
          const active = player.vehicle === driver;
          const [tx, tz] = route[idx] ?? route.at(-1);
          const dx = tx - driver.x, dz = tz - driver.z;
          const aim = Math.atan2(dx, dz) - driver.heading;
          const angle = Math.atan2(Math.sin(aim), Math.cos(aim));
          if (active && idx < route.length && Math.hypot(dx, dz) < 4) idx++;
          // Follow a fixed sequence of checkpoints at city speed, but record
          // every input transition so traffic/collision diversions are visible.
          const targetSpeed = Math.abs(angle) > 0.65 ? 5 : 9;
          Object.assign(input, {
            up: active && idx < route.length && driver.speed < targetSpeed,
            brake: active && (idx >= route.length || driver.speed > targetSpeed + 1.5),
            left: active && idx < route.length && angle > 0.11,
            right: active && idx < route.length && angle < -0.11,
            down: false, sprint: false,
          });
          const mask = Object.keys(input).filter(key => input[key]).join("+");
          if (mask !== lastMask || !phases.length) { phases.push([elapsed, mask]); lastMask = mask; }
          if (elapsed >= nextCheckpoint) {
            checkpoints.push({ seconds: elapsed, x: driver.x, z: driver.z, heading: driver.heading, speed: driver.speed, waypoint: idx });
            nextCheckpoint += 5;
          }
          totalDistance += Math.hypot(driver.x - lastX, driver.z - lastZ);
          lastX = driver.x; lastZ = driver.z;
          leftCar ||= !active;
          elapsed = ((await raf()) - origin) / 1000;
        }
        totalDistance += Math.hypot(driver.x - lastX, driver.z - lastZ);
        checkpoints.push({ seconds: elapsed, x: driver.x, z: driver.z, heading: driver.heading, speed: driver.speed, waypoint: idx });
      } finally {
        Object.assign(input, { up: false, down: false, left: false, right: false, brake: false, sprint: false });
        renderer.render = original;
        info.autoReset = originalAutoReset;
      }
      // Don't block the benchmark; harvest the last measurements after it.
      if (ext) {
        for (let i = 0; i < 30 && queries.length; i++) { await raf(); pollQueries(); }
        for (const query of queries) gl.deleteQuery(query);
      }
      const damage = Math.max(0, initialHp - (driver.damage?.hp ?? initialHp));
      return { gpu: readGpu(gl), gameReadyMs, gpuTimes: gpuDisjoint ? [] : gpuTimes,
        gpuTiming: !sampleGpu ? "disabled" : gpuDisjoint ? "disjoint" : ext ? "timer query" : "unavailable",
        frames, checkpoints, phases, totalDistance, damage, leftCar, waypointsReached: idx };
    },
  };
}.toString() + ")();\n";

const types = { ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".html": "text/html",
  ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };
async function serve(directory) {
  if (!existsSync(resolve(directory, "game.html"))) throw Error("No game.html in " + directory);
  const server = createServer((req, res) => {
    try {
      const name = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname).replace(/^\/customs\//, "/auto-shop/");
      if (name.split("/").some(part => part.startsWith(".") || part === "node_modules")) { res.writeHead(404).end(); return; }
      const file = resolve(directory, "." + name);
      if (!file.startsWith(directory + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
      res.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
      if (name === "/game3d/main.js") res.end(readFileSync(file, "utf8") + instrumentation);
      else createReadStream(file).pipe(res);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return { server, origin: "http://127.0.0.1:" + server.address().port };
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const median = values => {
  const sorted = values.slice().sort((a,b) => a-b), m = Math.floor(sorted.length/2);
  return sorted.length ? (sorted[m] + sorted[Math.floor((sorted.length-1)/2)])/2 : null;
};
const p95 = values => values.length ? values.slice().sort((a,b) => a-b)[Math.ceil(values.length * .95)-1] : null;
const average = list => list.length ? list.reduce((a,b) => a+b, 0)/list.length : null;
const round = n => n === null ? null : Number(n.toFixed(2));
const hash = directory => spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: directory, encoding: "utf8" }).stdout?.trim() || null;
const dirty = directory => Boolean(spawnSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: directory, encoding: "utf8" }).stdout?.trim());
const results = [];
const temp = mkdtempSync(resolve(tmpdir(), "gta2d-city-bench-"));
let chrome, ws;
const servers = [];
try {
  const servedCandidate = await serve(candidate);
  servers.push(servedCandidate.server);
  const servedBaseline = compare && baseline !== candidate ? await serve(baseline) : servedCandidate;
  if (servedBaseline !== servedCandidate) servers.push(servedBaseline.server);
  const args = [
    "--remote-debugging-port=0", "--user-data-dir=" + temp, "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--mute-audio",
    "--window-size=" + width + "," + height, ...(opt.headed ? [] : ["--headless=new"]),
    ...(opt.software ? ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] : []),
    ...(process.env.CHROME_NO_SANDBOX === "1" ? ["--no-sandbox"] : []), "about:blank",
  ];
  let chromeErr = "", launchError;
  chrome = spawn(browserBin, args, { stdio: ["ignore", "ignore", "pipe"] });
  chrome.once("error", error => { launchError = error; });
  chrome.stderr.on("data", chunk => { chromeErr = (chromeErr + chunk.toString()).slice(-2500); });
  let port;
  for (let i = 0; i < 100; i++) {
    if (existsSync(resolve(temp, "DevToolsActivePort"))) { port = readFileSync(resolve(temp, "DevToolsActivePort"), "utf8").split("\n")[0]; break; }
    if (launchError || chrome.exitCode !== null) break;
    await sleep(150);
  }
  if (!port) throw Error("Could not start Chromium: " + (launchError || chromeErr));
  const devTools = "http://127.0.0.1:" + port;
  if (process.env.CITY_BENCH_DEBUG) console.error("DevTools", devTools);
  const version = await (await fetch(devTools + "/json/version", { signal: AbortSignal.timeout(8000) })).json();
  const tabs = await (await fetch(devTools + "/json/list")).json();
  ws = new WebSocket(tabs.find(tab => tab.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const requests = new Map(), errors = [];
  let seq = 0;
  ws.onmessage = ({data}) => {
    const msg = JSON.parse(data);
    if (process.env.CITY_BENCH_DEBUG && msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type)) console.error(msg.params.args.map(a => a.value ?? a.description).join(" "));
    if (process.env.CITY_BENCH_DEBUG && msg.method === "Network.responseReceived" && msg.params.response.status >= 400) console.error("HTTP", msg.params.response.status, msg.params.response.url);
    if (process.env.CITY_BENCH_DEBUG && msg.method === "Network.loadingFailed") console.error("Network error", msg.params.errorText, msg.params.blockedReason);
    if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (!msg.id) return;
    const call = requests.get(msg.id); requests.delete(msg.id);
    if (msg.error) call.reject(Error(msg.error.message)); else call.resolve(msg.result);
  };
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq; requests.set(id, {resolve, reject}); ws.send(JSON.stringify({id, method, params}));
  });
  const evaluate = async expression => {
    const response = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
    return response.result.value;
  };
  await cdp("Runtime.enable");
  await cdp("Page.enable");
  if (process.env.CITY_BENCH_DEBUG) await cdp("Network.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor, mobile: Boolean(opt.mobile)});
  if (opt.mobile) await cdp("Emulation.setTouchEmulationEnabled", {enabled: true, maxTouchPoints: 5});
  await cdp("Page.addScriptToEvaluateOnNewDocument", {source: `{
    let seed = 7261;
    Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  }`});
  const firstRun = opt["prime-route"] && !opt.profile ? -1 : 0;
  for (const preset of presets) for (let run = firstRun; run < count; run++) {
    const builds = compare ? ["baseline", "candidate"] : ["candidate"];
    if (run % 2) builds.reverse();
    for (const build of builds) {
      const endpoint = build === "baseline" ? servedBaseline : servedCandidate;
      const directory = build === "baseline" ? baseline : candidate;
      const query = new URLSearchParams(opt[build + "-query"] || "");
      query.set("offline", "1"); query.set("debug", "1"); query.set("regionId", opt.region);
      const url = endpoint.origin + "/game.html?" + query;
      errors.length = 0;
      if (process.env.CITY_BENCH_DEBUG) console.error("Opening", url);
      // The profile is disposable; each variant starts with the same browser
      // preferences, while asset/shader caches remain warm across repeats.
      await cdp("Storage.clearDataForOrigin", { origin: endpoint.origin, storageTypes: "local_storage" });
      await cdp("Page.navigate", {url});
      await cdp("Page.bringToFront");
      const deadline = Date.now() + 120000;
      for (;;) {
        if (errors.length) throw Error(errors.join("\n"));
        const boot = await evaluate(`location.href === ${JSON.stringify(url)} && ({ ready: !!window.__cityBench,
          error: document.getElementById("loadingScreen")?.classList.contains("error") && document.getElementById("loadingStatus")?.textContent })`).catch(() => null);
        if (boot?.ready) break;
        if (boot?.error) throw Error(boot.error + " (set CITY_BENCH_DEBUG=1 to log browser errors)");
        if (Date.now() >= deadline) throw Error("The offline game did not load: " + await evaluate("document.getElementById('loadingScreen')?.textContent || document.body.innerText.slice(0,300)"));
        await sleep(250);
      }
      if (process.env.CITY_BENCH_DEBUG) console.error("Instrumentation attached");
      const quality = opt[build + "-quality"] || opt.quality;
      const config = { preset, quality, duration: seconds, warmup, route: ROUTE,
        sampleGpu: Boolean(opt.gpu), profile: opt.profile, hour, pose, fpsTarget,
        autoQuality: Boolean(opt["auto-quality"]), autoDistance: Boolean(opt["auto-distance"]), clearTraffic: Boolean(opt["clear-traffic"]) };
      const raw = await evaluate("window.__cityBench." + (opt.profile ? "stationary" : "drive") + "(" + JSON.stringify(config) + ")");
      if (errors.length) throw Error(errors.join("\n"));
      if (run < 0) { console.error("Primed route", build, preset); continue; }
      const record = { build, commit: opt[build + "-ref"] || hash(directory), dirty: dirty(directory), query: Object.fromEntries(query), quality, preset, run: run + 1, ...raw };
      if (!opt.profile) {
        const intervals = raw.frames.map(f => f.interval).filter(n => n != null);
        const submits = raw.frames.map(f => f.submit);
        const elapsed = intervals.reduce((a,b) => a+b, 0);
        const settingsSeconds = {};
        for (const sample of raw.frames) {
          const setting = sample.distance + " / " + sample.pixelScale + "x";
          settingsSeconds[setting] = (settingsSeconds[setting] ?? 0) + (sample.interval ?? 0) / 1000;
        }
        const repeatedMovingFrames = raw.frames.filter((f, i, all) => i && Math.abs(f.speed) > 1 && Math.abs(all[i-1].speed) > 1
          && Math.hypot(f.x - all[i-1].x, f.z - all[i-1].z) < .001).length;
        record.summary = {
          settingsSeconds: Object.fromEntries(Object.entries(settingsSeconds).map(([setting, time]) => [setting, round(time)])),
          repeatedMovingFrames,
          renderedFrames: raw.frames.length, fps: round(elapsed ? 1000 * intervals.length / elapsed : null),
          medianFrameMs: round(median(intervals)), p95FrameMs: round(p95(intervals)),
          slowFrames: intervals.filter(n => n > 33.3).length,
          meanDrawCalls: round(average(raw.frames.map(f => f.calls))),
          meanTriangles: round(average(raw.frames.map(f => f.triangles))),
          medianCpuSubmitMs: round(median(submits)), p95CpuSubmitMs: round(p95(submits)),
          medianGpuMs: round(median(raw.gpuTimes)),
          diversion: raw.leftCar || raw.damage > 0 || (seconds >= 30 && raw.waypointsReached < 11),
        };
      }
      if (opt.screenshots) {
        const output = resolve(opt.screenshots);
        mkdirSync(output, { recursive: true });
        const restoreHud = await evaluate(`(() => {
          const wasHidden = document.body.classList.contains("game-ui-hidden");
          document.body.classList.add("game-ui-hidden");
          return !wasHidden;
        })()`);
        const capture = await cdp("Page.captureScreenshot", { format: "png" });
        if (restoreHud) await evaluate('document.body.classList.remove("game-ui-hidden")');
        const file = resolve(output, [build, opt.profile || "drive", opt.region, preset, run + 1, hour].join("-") + ".png");
        writeFileSync(file, Buffer.from(capture.data, "base64"));
        record.screenshot = file;
      }
      results.push(record);
      console.error(build, preset, run + 1, record.summary || record.frame || record.reason);
    }
  }
  const pairs = [];
  if (compare && !opt.profile) for (const b of results.filter(record => record.build === "baseline")) {
    const a = results.find(record => record.build === "candidate" && record.preset === b.preset && record.run === b.run);
    const stages = [...new Set(b.frames.map(f => f.waypoint))].filter(id => a.frames.some(f => f.waypoint === id));
    const perStage = stages.map(id => {
      const draws = result => average(result.frames.filter(f => f.waypoint === id).map(f => f.calls));
      return { waypoint: id, baselineDraws: round(draws(b)), candidateDraws: round(draws(a)) };
    });
    const checkpointGaps = b.checkpoints.slice(0, -1).map((pos, i) => {
      const other = a.checkpoints[i] ?? a.checkpoints.at(-1);
      return Math.hypot(pos.x - other.x, pos.z - other.z);
    });
    pairs.push({ run: b.run, preset: b.preset, stages: perStage,
      maxCheckpointGapMetres: round(Math.max(0, ...checkpointGaps)),
      terminalGapMetres: round(Math.hypot(b.checkpoints.at(-1).x - a.checkpoints.at(-1).x,
        b.checkpoints.at(-1).z - a.checkpoints.at(-1).z)),
      eitherDiverted: b.summary.diversion || a.summary.diversion });
  }
  console.log(JSON.stringify({ browser: version.Browser, host: {platform: platform(), kernel: release(), arch: arch(), cpu: cpus()[0]?.model}, powerMode: opt["power-mode"], viewport: {width,height,deviceScaleFactor,mobile: Boolean(opt.mobile)},
    region: opt.region, graphics: opt.quality, fpsTarget, autoQuality: Boolean(opt["auto-quality"]), autoDistance: Boolean(opt["auto-distance"]), hour, route: opt.profile ?? ROUTE, pose: opt.profile ? pose : null, seconds, warmup, primeRoute: Boolean(opt["prime-route"]), clearTraffic: Boolean(opt["clear-traffic"]), pairs, results }, null, 2));
} finally {
  ws?.close();
  if (chrome && chrome.exitCode === null) {
    chrome.kill("SIGTERM");
    await Promise.race([new Promise(resolve => chrome.once("exit", resolve)), sleep(1000)]);
    if (chrome.exitCode === null) chrome.kill("SIGKILL");
  }
  for (const server of servers) server.closeAllConnections(), server.close();
  rmSync(temp, {recursive: true, force: true});
}
