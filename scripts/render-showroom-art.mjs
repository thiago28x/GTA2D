// Usage: bun scripts/render-showroom-art.mjs
// Chrome must be installed; set CHROME_BIN if it isn't at a standard path.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { FEATURED_CARS } from "../server/services/showroom-catalog.js";
import { DEALERSHIP_CATALOG } from "../shared/vehicle-ownership.js";
const root = resolve(import.meta.dir, "..");
const output = join(root, "assets", "showroom");
const cars = [...new Map([...DEALERSHIP_CATALOG.map(c=>[c.modelId,c.defaultPaint]),...FEATURED_CARS]).entries()];
const homes = ["trailer_gulfstream","jacaranda_ranch","buttonwood_bend","cypress_screen_court","kingfisher_split","palm_bend_garage_house","suncoast_lanai_court","biscayne_l_wing","coral_split_level"];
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
import { buildStockShowCar } from "/cars3d/show-models/coachwork.js";
import { buildCar } from "/cars3d/builders.js";
import { buildHomeInterior } from "/game3d/home-interior.js";
import { interiorRoom } from "/shared/interiors.js";
const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, preserveDrawingBuffer:true });
renderer.setSize(720,400);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffe7cb,0x9c8ac4,2.3));
for (const [color,x,y,z,power] of [[0xffe9c7,3,7,5,3],[0x82efff,-3,4,-4,2.1],[0xff709f,-5,3,3,1.8]]) {
  const light = new THREE.DirectionalLight(color,power);light.position.set(x,y,z);scene.add(light);
}
const camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,1000);
function frame(group, direction, pad) {
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  const center = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3()).length();
  camera.position.copy(center).addScaledVector(direction.normalize(),size+20);
  camera.lookAt(center);camera.updateMatrixWorld(true);
  let w=0,h=0;
  for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
    const v=new THREE.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse);w=Math.max(w,Math.abs(v.x));h=Math.max(h,Math.abs(v.y));
  }
  const half=Math.max(w/1.8,h)*pad;
  Object.assign(camera,{left:-half*1.8,right:half*1.8,top:half,bottom:-half});camera.updateProjectionMatrix();
}
window.renderCar=(id,color)=>{
  scene.background=null;
  const model=buildStockShowCar(id,{color})||buildCar(id,{color,forwardAxis:"x"});
  scene.add(model.group);
  frame(model.group,new THREE.Vector3(1,.65,1.4),1.09);
  renderer.render(scene,camera);
  const result=renderer.domElement.toDataURL("image/webp",.91);
  scene.remove(model.group);model.dispose?.();return result;
};
window.renderInterior=(id)=>{
  scene.background=new THREE.Color("#2a2438");
  const model=buildHomeInterior(interiorRoom(id),scene);
  const az=.95;model.updateCutaway(az);
  frame(model.group,new THREE.Vector3(Math.sin(az),1.45,Math.cos(az)),1.06);
  renderer.render(scene,camera);
  const result=renderer.domElement.toDataURL("image/webp",.89);
  model.dispose(); return result;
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
  for (let i = 0; i < 120 && !await evaluate("!!window.renderCar"); i++) await Bun.sleep(100);
  for (const [id,color] of cars) {
    const data=await evaluate(`window.renderCar(${JSON.stringify(id)},${JSON.stringify(color)})`);
    if (!data?.startsWith("data:image/webp;base64,")) throw Error("WebP export failed for "+id);
    await Bun.write(join(output,id+".webp"),Buffer.from(data.split(",")[1],"base64"));
    console.log(id);
  }
  for (const id of homes) {
    const data=await evaluate(`window.renderInterior(${JSON.stringify(id)})`);
    if (!data?.startsWith("data:image/webp;base64,")) throw Error("WebP export failed for "+id);
    await Bun.write(join(output,id+"-interior.webp"),Buffer.from(data.split(",")[1],"base64"));
    console.log(id+" interior");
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
