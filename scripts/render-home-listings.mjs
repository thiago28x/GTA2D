// Usage: bun scripts/render-home-listings.mjs [model IDs...]
// Chrome must be installed; set CHROME_BIN if it isn't at a standard path.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { HOME_LISTINGS } from "../shared/home-listings.js";

const root = resolve(import.meta.dir, "..");
const output = join(root, "assets", "real-estate");
const requested = new Set(process.argv.slice(2));
const listings = HOME_LISTINGS.filter(({ id }) => !requested.size || requested.has(id));
if (requested.size && listings.length !== requested.size) throw Error("Unknown home listing ID");
const chromeBin = process.env.CHROME_BIN || [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium",
].find(existsSync);
if (!chromeBin) throw Error("Set CHROME_BIN to your Chromium or Chrome executable");
await mkdir(output, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), "tv-home-listings-"));
const page = `<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/game3d/vendor/three.module.min.js"}}</script>
<script type="module">
import * as THREE from "three";
import { PRESETS, buildProceduralHouse } from "/buildings3d/generator.js";
import { buildMangroveAsset } from "/buildings3d/archetypes/mangroveBay.js";
import { buildHarborAsset } from "/buildings3d/archetypes/rustHarbor.js";
import { MANGROVE_ASSETS } from "/shared/mangrove-assets.js";
import { HARBOR_ASSETS } from "/shared/rust-harbor.js";
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
const aspect = 16 / 9;
renderer.setSize(576, 324);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#c6e8f0");
scene.fog = new THREE.Fog("#d5edf0", 55, 160);
scene.add(new THREE.HemisphereLight("#e1f7ff", "#a1a080", 2.3));
const sun = new THREE.DirectionalLight("#fff2d7", 2.5);
sun.position.set(-28, 38, 24);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 140 });
sun.shadow.normalBias = .065;
sun.shadow.bias = -.0002;
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(360, 360),
  new THREE.MeshLambertMaterial({ color: "#a0ba9d" }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -.075;
floor.receiveShadow = true;
scene.add(floor);
const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, .1, 180);
window.renderListing = (id, type) => {
  const build = id.startsWith("mb-") ? { group: buildMangroveAsset(MANGROVE_ASSETS[id.slice(3)]) }
    : id.startsWith("rh-") ? { group: buildHarborAsset(HARBOR_ASSETS[id.slice(3)]) }
    : buildProceduralHouse(PRESETS[id]);
  const { group } = build;
  scene.add(group);
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  group.traverse((obj) => {
    if (!obj.isMesh || (obj.userData.groundPad && !(id === "trailer_gulfstream" && obj.userData.parking))) return;
    if (!obj.userData.groundPad) obj.castShadow = true;
    obj.receiveShadow = true;
    obj.geometry.computeBoundingBox();
    bounds.union(obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld));
  });
  if (bounds.isEmpty()) throw Error("Empty mesh: " + id);
  const target = bounds.getCenter(new THREE.Vector3());
  const radius = bounds.getSize(new THREE.Vector3()).length();
  camera.position.copy(target).addScaledVector(new THREE.Vector3(.73, .37, 1).normalize(), radius + 30);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  let width = 0, height = 0;
  for (const x of [bounds.min.x, bounds.max.x])
    for (const y of [bounds.min.y, bounds.max.y])
      for (const z of [bounds.min.z, bounds.max.z]) {
        const v = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        width = Math.max(width, Math.abs(v.x));
        height = Math.max(height, Math.abs(v.y));
      }
  const h = Math.max(width / aspect, height) * 1.12;
  Object.assign(camera, { left: -h * aspect, right: h * aspect, top: h, bottom: -h });
  camera.updateProjectionMatrix();
  floor.material.color.set(type === "trailer" ? "#b8ba9b" : type === "stilt" ? "#9eb9a8" : "#a5bb99");
  renderer.render(scene, camera);
  const result = renderer.domElement.toDataURL("image/webp", .88);
  scene.remove(group);
  build.dispose?.();
  return result;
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
    ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
  });
  for (let i = 0; i < 120 && !await evaluate("!!window.renderListing"); i++) await Bun.sleep(100);
  for (const home of listings) {
    const data = await evaluate(`window.renderListing(${JSON.stringify(home.id)}, ${JSON.stringify(home.type)})`);
    if (!data?.startsWith("data:image/webp;base64,")) throw Error("WebP export failed for " + home.id);
    await Bun.write(join(output, home.id + ".webp"), Buffer.from(data.split(",")[1], "base64"));
    console.log(home.id);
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
