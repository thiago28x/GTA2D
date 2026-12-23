import * as THREE from "three";
import { buildRoadCustoms, waitForVinylArt } from "../auto-shop/garage.js";
import { getOption } from "../auto-shop/catalog.js";
import { buildCar, buildCarFromSpec, CAR_SPECS } from "../cars3d/builders.js";
import { buildStockShowCar } from "../cars3d/show-models/coachwork.js";
import { PROFILES } from "../cars3d/show-models/profiles.js";
import { installedPaintFinish } from "../shared/respray-paints.js";
import { hdCarsEnabled } from "./car-detail-setting.js";

const hasShowModel = (id) => Boolean(id && Object.hasOwn(PROFILES, id));

export function buildResprayVehicle(vehicle, modelId, color, finish = installedPaintFinish(vehicle?.upgrades)) {
  const carId = vehicle?.carId || modelId;
  if (carId) {
    const setup = vehicle?.upgrades?.build;
    if (setup && (carId === "elCamino" || hasShowModel(carId))) {
      const previewSetup = { ...setup, options: { ...setup.options, paint: "stock", finish } };
      const custom = buildRoadCustoms(carId, previewSetup, color);
      if (custom) {
        custom.group.rotation.y = -Math.PI / 2;
        if (custom.ride) custom.bodyGroup.position.y += custom.ride;
        return custom;
      }
    }
    const show = hdCarsEnabled() && buildStockShowCar(carId, {
      color,
      lights: false,
      decal: vehicle?.appearanceDecal,
      wing: vehicle?.appearanceWing,
      coating: finish,
    });
    if (show) {
      show.group.rotation.y = -Math.PI / 2;
      return show;
    }
    return buildCar(carId, { forwardAxis: "z", color, decal: vehicle?.appearanceDecal, finish });
  }
  if (vehicle?.spec) {
    return buildCarFromSpec(vehicle.spec, { forwardAxis: "z", color, finish });
  }
  const fallback = hdCarsEnabled() && buildStockShowCar("redHatchback", { color, lights: false, coating: finish });
  if (fallback) {
    fallback.group.rotation.y = -Math.PI / 2;
    return fallback;
  }
  return buildCar("redHatchback", { forwardAxis: "z", color, finish });
}

const START = -10;
const BAY = 0.35;
const BACK = -6.6;
const ANIMATION_MS = 1090;
const colorValue = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value ?? "") ? value.toLowerCase() : fallback;
// Match the road renderer: installed Afterhours paint, then an explicit
// vehicle color, then the actual model's factory paint (not a universal swatch).
export function getResprayPaint(vehicle, modelId, quotedColor) {
  const id = vehicle?.carId || modelId;
  const build = vehicle?.upgrades?.build;
  const paint = build?.options?.paint;
  const installed = paint === "custom" ? build.baseColor
    : paint && paint !== "stock" ? getOption("paint", paint)?.color : null;
  return colorValue(installed, null)
    ?? colorValue(quotedColor, null)
    ?? colorValue(vehicle?.colorHex, null)
    ?? (Number.isInteger(vehicle?.colorHex) && vehicle.colorHex >= 0 && vehicle.colorHex <= 0xffffff
      ? "#" + vehicle.colorHex.toString(16).padStart(6, "0") : null)
    ?? (hasShowModel(id) ? PROFILES[id].paint : colorValue((id ? CAR_SPECS[id] : vehicle?.spec)?.palette?.body, null))
    ?? PROFILES.redHatchback.paint;
}
const unit = (value) => Math.max(0, Math.min(1, value));
const smooth = (value) => { const t = unit(value); return t * t * (3 - 2 * t); };

function concrete(doc, base, floor = false) {
  const canvas = doc.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  let seed = floor ? 19 : 57;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let index = 0; index < 375; index++) {
    ctx.fillStyle = random() > 0.58 ? "rgba(225,207,174,.045)" : "rgba(24,19,13,.085)";
    ctx.fillRect(Math.floor(random() * 128), Math.floor(random() * 128), 1 + Math.floor(random() * (floor ? 6 : 12)), 1 + Math.floor(random() * 4));
  }
  if (!floor) {
    ctx.fillStyle = "rgba(30,34,33,.29)";
    for (let y = 15; y < 128; y += 16) {
      ctx.fillRect(0, y, 128, 1);
      for (let x = (y % 32 === 15 ? 16 : 0); x < 128; x += 32) ctx.fillRect(x, y - 15, 1, 15);
    }
  } else {
    ctx.fillStyle = "rgba(24,25,23,.32)";
    ctx.fillRect(0, 0, 128, 1);
    ctx.fillRect(0, 0, 1, 128);
    ctx.fillStyle = "rgba(37,27,22,.10)";
    for (let i = 0; i < 21; i++) {
      ctx.beginPath();
      ctx.ellipse(random() * 128, random() * 128, 1 + random() * 14, 1 + random() * 6, random() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(floor ? 4 : 3, floor ? 5 : 1);
  return tex;
}

function buildShop(scene, doc) {
  const standard = (color, extra = {}) => new THREE.MeshStandardMaterial({color, roughness: .88, ...extra});
  const wall = standard("#b8b9af", {map: concrete(doc, "#81847d")});
  const floor = standard("#c6bfaf", {map: concrete(doc, "#6a6963", true)});
  const steel = standard("#3e4446");
  const roller = standard("#656966");
  const iron = standard("#303637");
  const tube = new THREE.MeshBasicMaterial({color: "#e4faff"});
  function box(name, material, w,h,d,x,y,z, group = scene) {
    const item = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), material);
    item.name = name;
    item.position.set(x,y,z);
    group.add(item);
    return item;
  }

  // Like the grocery stockroom: batch the small fittings, and group stock
  // around a workstation instead of scattering props into the driving lane.
  const pieces = [];
  const part = (w,h,d,color,x,y,z) => pieces.push({w,h,d,color,x,y,z});
  const trim = "#313c3b", teal = "#3c5d56", gold = "#bd984c", rust = "#814338";
  const paper = "#d1be92", silver = "#9baba7";
  box("Workshop concrete slab",floor,20,0.24,22,0,-0.12,-1.8);
  box("Back left cinderblock",wall,6.15,5.1,.32,-5.88,2.55,BACK);
  box("Back right cinderblock",wall,6.15,5.1,.32,5.88,2.55,BACK);
  box("Lintel",wall,5.6,1.1,.32,0,4.56,BACK);
  box("Left wall",wall,.32,5.1,16,-8.9,2.55,1.2);
  box("Garage recess",steel,5.55,4,.2,0,2,-12.1);
  for (const x of [-5.9,5.9]) {
    part(6.1,.64,.045,teal,x,.32,BACK+.17);
    part(6.1,.045,.05,silver,x,.65,BACK+.173);
  }
  part(.045,.64,16,teal,-8.725,.32,1.2);
  part(.05,.045,16,silver,-8.722,.65,1.2);
  for (const x of [-2.88,2.88]) {
    box("Steel shutter rail",steel,.16,4.1,.18,x,2.05,BACK+.2);
    part(.055,3.95,.05,silver,x,2,BACK+.31);
    for (let row=0;row<7;row++) {
      part(.18,.135,.09,row%2?trim:gold,x,.09+row*.135,BACK+.34);
    }
  }
  part(5.88,.37,.28,trim,0,4.11,BACK+.18);
  const shutter = new THREE.Group();
  shutter.name = "Interior roller shutter";
  shutter.position.z = BACK+.12;
  for (let row = 0; row < 17; row++) {
    box("Roller",roller,5.5,.228,.12,0,.12+row*.231,0,shutter);
    box("Roller seam",iron,5.46,.026,.021,0,.022+row*.231,.062,shutter);
  }
  box("Shutter kick plate",steel,5.49,.22,.045,0,.115,.085,shutter);
  scene.add(shutter);
  for (const x of [-3.05,3.05]) {
    for (const z of [-4.0,.25,4.5]) part(.075,.008,2.25,gold,x,.016,z);
    part(.16,.012,1.6,gold,x,.018,-5.4);
  }
  for (const x of [-2,-1.19,-.38,.43,1.24,2.05]) part(.51,.009,.078,gold,x,.023,-4.42);
  // A recessed grated drain and small patches of old paint by the bench.
  part(2.05,.012,.24,trim,-4.25,.018,-1.95);
  for (let i=0;i<15;i++) part(.04,.012,.195,"#717878",-5.19+.135*i,.027,-1.95);
  for (let i=0;i<17;i++) {
    const x=-5.87+(i*37%23)*.06, z=-4.28+(i*31%29)*.043;
    part(.05+(i%5)*.034,.003,.055+(i%4)*.042,["#535954","#775449","#a69166"][i%3],x,.011,z);
  }
  // Cool caged fluorescents and a conduit run, as in the stockroom.
  for (const [x,y] of [[-4.51,2.44],[4.47,2.44]]) {
    part(2.07,.22,.28,trim,x,y,BACK+.28);
    box("Frosted fluorescent",tube,1.8,.077,.10,x,y-.055,BACK+.44);
    for (const dx of [-.88,-.45,0,.45,.88]) part(.037,.17,.14,silver,x+dx,y-.04,BACK+.46);
    part(.063,.76,.07,trim,x+.65,y+.49,BACK+.2);
    const spill = new THREE.PointLight("#c9eafa",3.5,4.3,2);
    spill.position.set(x,y-.23,BACK+.77);
    scene.add(spill);
  }
  for (const x of [-5.76,5.76]) part(5.3,.065,.09,trim,x,3.66,BACK+.215);
  // Mixing bench: stacked tins with shop labels, a masked-off cabinet and cartons.
  const bench = -4.66, z = -5.95;
  part(2.35,.13,.78,"#705446",bench,1.02,z);
  part(2.12,.84,.65,teal,bench,.54,z);
  part(2.04,.13,.62,trim,bench,.071,z);
  part(2.16,.008,.70,"#49473e",bench,.012,z+.03);
  for (const y of [.32,.58,.82]) {
    part(2.02,.025,.032,trim,bench,y-.10,z+.33);
    part(1.38,.045,.083,silver,bench,y,z+.365);
  }
  for (const dx of [-.98,.98]) {
    part(.105,1.99,.13,trim,bench+dx,1.71,BACK+.34);
  }
  const stock = [rust,"#577875","#aa8050","#d0b596"];
  for (const [tier,y] of [1.37,1.86].entries()) {
    part(2.1,.088,.43,trim,bench,y,BACK+.38);
    part(2.12,.034,.05,silver,bench,y-.023,BACK+.61);
    for (let i=0;i<5;i++) {
      if ((tier+i*3)%7===0) continue;
      const x=bench+(i-2)*.37, h=.215+(i%3)*.055;
      part(.265,h,.27,stock[(tier+i)%4],x,y+.044+h/2,BACK+.39);
      part(.282,.034,.287,silver,x,y+.04+h,BACK+.39);
      part(.183,.082,.014,paper,x,y+.10,BACK+.531);
      part(.104,.018,.018,trim,x,y+.11,BACK+.54);
    }
  }
  for (const [i,x] of [-5.3,-4.83,-4.32].entries()) {
    part(.29,.23,.25,stock[i],x,1.20,z+.05);
    part(.31,.037,.27,silver,x,1.327,z+.05);
    part(.17,.10,.015,paper,x,1.18,z+.183);
  }
  for (const [x,y,z] of [[-6.28,.225,-5.9],[-6.74,.205,-5.52],[-6.29,.65,-5.89]]) {
    part(.48,.4,.52,"#8a7256",x,y,z);
    part(.11,.014,.53,"#b9976b",x,y+.204,z);
    part(.20,.092,.015,paper,x+.065,y-.045,z+.264);
  }
  // Old air compressor, twin wheels and hose reel.
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(.325,.325,1.12,10), standard(rust));
  tank.rotation.z = Math.PI/2;
  tank.position.set(4.31,.48,-5.76);
  scene.add(tank);
  for (const x of [3.93,4.7]) part(.2,.24,.46,trim,x,.14,-5.76);
  part(.52,.30,.34,trim,4.32,.87,-5.76);
  for (let i=0;i<5;i++) part(.045,.055,.23,silver,4.13+.088*i,1.04,-5.75);
  const hose = new THREE.Mesh(new THREE.TorusGeometry(.27,.07,5,12),standard("#353239"));
  hose.position.set(3.9,1.58,BACK+.29);
  scene.add(hose);
  part(.12,.44,.10,gold,4.13,1.25,BACK+.28);
  const tile = doc.createElement("canvas");
  tile.width=256; tile.height=52;
  const g=tile.getContext("2d");
  g.fillStyle="#273834"; g.fillRect(0,0,256,52);
  g.fillStyle="#b99959"; g.fillRect(3,3,250,46);
  g.fillStyle="#283935"; g.fillRect(6,6,244,40);
  g.fillStyle="#f0d59b"; g.font="bold 20px monospace"; g.textAlign="center";
  g.fillText("PAINT / MIXING",128,27);
  g.font="bold 8px monospace"; g.fillText("MATCH BY CODE   •   KEEP LIDS CLOSED",128,39);
  const sign = new THREE.CanvasTexture(tile);
  sign.colorSpace=THREE.SRGBColorSpace;
  sign.magFilter=THREE.NearestFilter;
  box("Mixing station sign",new THREE.MeshBasicMaterial({map:sign}),2.15,.44,.035,bench,2.18,BACK+.65);

  const details = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),standard("#ffffff"),pieces.length);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  pieces.forEach(({w,h,d,color,x,y,z},index) => {
    dummy.position.set(x,y,z); dummy.scale.set(w,h,d); dummy.updateMatrix();
    details.setMatrixAt(index,dummy.matrix); details.setColorAt(index,tint.set(color));
  });
  details.name = "Batched workshop fittings and stock";
  scene.add(details);
  return shutter;
}

export function mountResprayStage(root, {vehicle, modelId, color, finish = installedPaintFinish(vehicle?.upgrades)} = {}) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const host = doc.createElement("div");
  host.className = "respray-stage";
  host.dataset.phase = "ready";
  host.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;background:#3c362e";
  host.setAttribute("aria-hidden", "true");
  root.prepend(host);
  const initialColor = getResprayPaint(vehicle, modelId, color);
  const still = win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  let shade = initialColor, coating = finish;
  host.dataset.finish = coating;
  host.dataset.color = shade;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({antialias: false, powerPreference: "low-power"});
  } catch {
    host.remove();
    return {initialColor, initialFinish: finish, setColor() {}, enter: async () => {}, exit: async () => {}, destroy() {}};
  }
  renderer.domElement.className = "respray-stage-canvas";
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;image-rendering:pixelated";
  renderer.setClearColor("#3d4035");
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const hint = doc.createElement("div");
  hint.textContent = "Drag to rotate";
  hint.style.cssText = "position:absolute;display:none;transform:translateX(-50%);white-space:nowrap;padding:6px 10px;border:1px solid #9d8052;background:#2b2723e8;color:#ffe7a6;font:800 11px/1.3 ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase";
  host.append(renderer.domElement, hint);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog("#393830", 18, 42);
  const camera = new THREE.OrthographicCamera(-8,8,5,-5,.1,70);
  const shutter = buildShop(scene, doc);
  const colorHolder = new THREE.Group();
  scene.add(colorHolder);
  colorHolder.position.z = START;
  scene.add(new THREE.HemisphereLight("#fff1d7", "#665c53", 2.55));
  const key = new THREE.DirectionalLight("#ffe3b3", 2.35);
  key.position.set(4,9,5);
  scene.add(key);
  const fill = new THREE.DirectionalLight("#bacbd3", 1.2);
  fill.position.set(-4,5,-4);
  scene.add(fill);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({color: "#1f1914", transparent:true, opacity:.29, depthWrite: false}),
  );
  shadow.rotation.x = -Math.PI/2;
  shadow.position.y = .02;
  const turntable = new THREE.Group();
  colorHolder.add(turntable);
  turntable.add(shadow);

  let built, frame = 0, preview = 0, complete = null, dead = false;
  let drag = null, turnRadius = 0;
  function setAngle(angle) {
    turntable.rotation.y = Math.atan2(Math.sin(angle), Math.cos(angle));
  }
  function onDragStart(event) {
    if (host.dataset.phase !== "parked" || drag || event.button !== 0
        || event.target.closest(".mod-paint-panel")) return;
    root.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX };
    root.style.cursor = "grabbing";
  }
  function onDragMove(event) {
    if (event.pointerId !== drag?.id) return;
    setAngle(turntable.rotation.y + (event.clientX - drag.x) * .012);
    drag.x = event.clientX;
    draw();
  }
  function endDrag(event) {
    if (!drag || (event && event.pointerId !== drag.id)) return;
    const {id} = drag;
    drag = null;
    if (root.hasPointerCapture(id)) root.releasePointerCapture(id);
    root.style.cursor = host.dataset.phase === "parked" ? "grab" : "";
  }
  root.style.touchAction = "pan-y";
  const dragEvents = {pointerdown: onDragStart, pointermove: onDragMove, pointerup: endDrag,
    pointercancel: endDrag, lostpointercapture: endDrag};
  for (const [type, listener] of Object.entries(dragEvents)) root.addEventListener(type, listener);

  function replaceCar(value) {
    const next = buildResprayVehicle(vehicle, modelId, value, coating);
    if (built) { turntable.remove(built.group); built.dispose?.(); }
    built = next;
    const bounds = new THREE.Box3();
    built.group.updateMatrixWorld(true);
    built.group.traverse((obj) => {
      if (!obj.isMesh || obj.material?.depthWrite === false) return;
      bounds.expandByObject(obj);
    });
    if (bounds.isEmpty()) bounds.setFromObject(built.group);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = Math.min(1, 5.65 / Math.max(size.z, 0.1), 3.55 / Math.max(size.x, 0.1));
    built.group.scale.setScalar(scale);
    const center = bounds.getCenter(new THREE.Vector3());
    built.group.position.set(-center.x * scale, Math.max(0, -bounds.min.y * scale) + .065, -center.z * scale);
    turnRadius = Math.hypot(size.x, size.z) * scale / 2;
    turntable.add(built.group);
    if(next.waitingForArt)void waitForVinylArt(next.pendingVinyl).then(ready=>{
      if(ready&&!dead&&built===next){replaceCar(shade);draw();}
    });
    shadow.scale.set(Math.max(size.x * scale, 1) * .61, Math.max(size.z * scale, 1) * .56, 1);
  }
  function draw() {
    if (!dead) {
      renderer.render(scene,camera);
    }
  }
  function resize() {
    const w = Math.max(host.clientWidth, 1), h = Math.max(host.clientHeight, 1);
    renderer.setSize(Math.round(w * .74), Math.round(h * .74), false);
    const stacked = w <= 550;
    const panelWidth = stacked ? 0 : 350 + Math.min(72, Math.max(14, w * .05));
    const previewWidth = w - panelWidth;
    const halfH = Math.max(stacked ? 3.4 : 2.55, turnRadius * 1.14 * h / previewWidth);
    const halfW = halfH * w / h;
    const shift = halfW * panelWidth / w;
    const lift = stacked ? halfH * .56 : halfH * .10;
    hint.style.left = (50 * previewWidth / w) + "%";
    hint.style.top = stacked ? "12px" : "84%";
    camera.left = -halfW + shift;
    camera.right = halfW + shift;
    camera.top = halfH - lift;
    camera.bottom = -halfH - lift;
    camera.position.set(7.4,4.4,9.2);
    camera.lookAt(0,1.1,-.6);
    camera.updateProjectionMatrix();
    draw();
  }
  function animate(leaving) {
    if (dead) return Promise.resolve();
    win.cancelAnimationFrame(frame);
    if (complete) complete();
    host.dataset.phase = leaving ? "exit" : "enter";
    hint.style.display = "none";
    endDrag();
    root.style.cursor = "";
    const fromAngle = turntable.rotation.y;
    const from = colorHolder.position.z;
    const to = leaving ? START : BAY;
    const start = win.performance.now();
    return new Promise((resolve) => {
      complete = resolve;
      const step = (now) => {
        const t = still ? 1 : unit((now - start) / ANIMATION_MS);
        const movement = leaving ? smooth((t-.23)/.74) : smooth((t-.12)/.83);
        if (leaving) setAngle(fromAngle * (1 - smooth(t/.24)));
        colorHolder.position.z = THREE.MathUtils.lerp(from, to, movement);
        shutter.position.y = 4.13 * (leaving ? smooth(t/.26) : (1 - smooth((t-.78)/.22)));
        shutter.visible = shutter.position.y < 4.11;
        for (const wheel of built?.wheels ?? []) {
          const mesh = wheel?.mesh || wheel?.pivot || wheel;
          const radius = wheel?.radius || wheel?.position?.y || .24;
          if (mesh?.rotation) mesh.rotation.z = -colorHolder.position.z / Math.max(.12, radius);
        }
        draw();
        if (t < 1 && !dead) frame = win.requestAnimationFrame(step);
        else {
          host.dataset.phase = leaving ? "exited" : "parked";
          if (!leaving && !dead) {
            hint.style.display = "block";
            root.style.cursor = "grab";
          }
          complete = null;
          resolve();
        }
      };
      step(start);
    });
  }
  const observer = typeof win.ResizeObserver === "function" ? new win.ResizeObserver(resize) : null;
  observer?.observe(host);
  replaceCar(shade);
  resize();
  return {
    initialColor,
    initialFinish: finish,
    setColor(hex, nextFinish = coating) {
      const next = colorValue(hex, shade);
      if (dead || (next === shade && nextFinish === coating)) return;
      shade = next;
      coating = nextFinish;
      host.dataset.finish = coating;
      host.dataset.color = shade;
      win.cancelAnimationFrame(preview);
      preview = win.requestAnimationFrame(() => {
        if (dead) return;
        replaceCar(shade);
        draw();
      });
    },
    enter: () => animate(false),
    exit: () => animate(true),
    destroy() {
      if (dead) return;
      dead = true;
      observer?.disconnect();
      win.cancelAnimationFrame(frame);
      win.cancelAnimationFrame(preview);
      complete?.();
      endDrag();
      root.style.cursor = "";
      root.style.touchAction = "";
      for (const [type, listener] of Object.entries(dragEvents)) root.removeEventListener(type, listener);
      if (built) { turntable.remove(built.group); built.dispose?.(); }
      const disposed = new Set();
      scene.traverse((object) => {
        for (const resource of [object.geometry,object.material?.map,object.material]) {
          if (resource && !disposed.has(resource)) { disposed.add(resource); resource.dispose?.(); }
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      host.remove();
    },
  };
}
