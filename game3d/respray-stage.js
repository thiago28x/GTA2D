import * as THREE from "three";
import { buildRoadCustoms } from "../auto-shop/garage.js";
import { getOption } from "../auto-shop/catalog.js";
import { buildCar, buildCarFromSpec, CAR_SPECS } from "../cars3d/builders.js";
import { buildStockShowCar } from "../cars3d/show-models/coachwork.js";
import { PROFILES } from "../cars3d/show-models/profiles.js";

const hasShowModel = (id) => Boolean(id && Object.hasOwn(PROFILES, id));

export function buildResprayVehicle(vehicle, modelId, color) {
  const carId = vehicle?.carId || modelId;
  if (carId) {
    const setup = vehicle?.upgrades?.build;
    if (setup && (carId === "elCamino" || hasShowModel(carId))) {
      const previewSetup = { ...setup, options: { ...setup.options, paint: "stock" } };
      const custom = buildRoadCustoms(carId, previewSetup, color);
      if (custom) {
        custom.group.rotation.y = -Math.PI / 2;
        if (custom.ride) custom.bodyGroup.position.y += custom.ride;
        return custom;
      }
    }
    const show = buildStockShowCar(carId, {
      color,
      lights: false,
      decal: vehicle?.appearanceDecal,
      wing: vehicle?.appearanceWing,
    });
    if (show) {
      show.group.rotation.y = -Math.PI / 2;
      return show;
    }
    return buildCar(carId, { forwardAxis: "z", color, decal: vehicle?.appearanceDecal });
  }
  if (vehicle?.spec) {
    return buildCarFromSpec(vehicle.spec, { forwardAxis: "z", color });
  }
  const fallback = buildStockShowCar("redHatchback", { color, lights: false });
  if (fallback) {
    fallback.group.rotation.y = -Math.PI / 2;
    return fallback;
  }
  return buildCar("redHatchback", { forwardAxis: "z", color });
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
    ctx.fillRect(Math.floor(random() * 128), Math.floor(random() * 128), 1 + Math.floor(random() * 16), 1 + Math.floor(random() * 4));
  }
  if (!floor) {
    ctx.fillStyle = "rgba(33,29,23,.18)";
    for (let y = 15; y < 128; y += 16) {
      ctx.fillRect(0, y, 128, 1);
      for (let x = (y % 32 === 15 ? 16 : 0); x < 128; x += 32) ctx.fillRect(x, y - 15, 1, 15);
    }
  } else {
    ctx.fillStyle = "rgba(26,20,16,.24)";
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
  const standard = (color, extra = {}) => new THREE.MeshStandardMaterial({color, roughness: 0.89, ...extra});
  const wall = standard("#ddd2ba", {map: concrete(doc, "#756c59")});
  const floor = standard("#e6dcc2", {map: concrete(doc, "#565146", true)});
  const rusty = standard("#783c27");
  const framing = standard("#363a35");
  const olive = standard("#54604e");
  const warm = new THREE.MeshBasicMaterial({color: "#fce3a0"});
  const paint = standard("#a88b52");
  const roller = standard("#62554a");
  const iron = standard("#37312e");
  function box(name, material, w,h,d,x,y,z, group = scene) {
    const item = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), material);
    item.name = name;
    item.position.set(x,y,z);
    group.add(item);
    return item;
  }
  box("Workshop concrete slab",floor,20,0.24,22,0,-0.12,-1.8);
  box("Back left cinderblock",wall,6.15,5.1,.32,-5.88,2.55,BACK);
  box("Back right cinderblock",wall,6.15,5.1,.32,5.88,2.55,BACK);
  box("Lintel",wall,5.6,1.1,.32,0,4.56,BACK);
  box("Left wall",wall,.32,5.1,16,-8.9,2.55,1.2);
  box("Garage recess",framing,5.55,4,.2,0,2,-12.1);
  for (const x of [-2.88,2.88]) {
    box("Steel shutter rail",framing,.16,4.1,.18,x,2.05,BACK+.2);
  }
  const shutter = new THREE.Group();
  shutter.name = "Interior roller shutter";
  shutter.position.z = BACK+.12;
  for (let row = 0; row < 17; row++) {
    box("Roller",row % 3 === 0 ? iron : roller,5.5,.232,.12,0,.12+row*.231,0,shutter);
  }
  scene.add(shutter);
  for (const x of [-3.05,3.05]) {
    for (const z of [-4.0,0.25,4.5]) box("Worn bay marking",paint,.077,.008,2.25,x,.016,z);
    box("Door clearance",paint,.16,.012,1.6,x,.018,-5.4);
  }
  for (const x of [-4.25, 4.25]) {
    box("Wall lamp housing",framing,1.35,.21,.31,x,3.78,BACK+.30);
    box("Warm work lamp",warm,1.13,.065,.19,x,3.65,BACK+.43);
    box("Wall cable conduit",framing,.038,.86,.035,x+.54,4.3,BACK+.19);
  }
  box("Workbench",rusty,2.25,.16,.73,-5.65,1.04,-5.65);
  box("Workbench cabinet",olive,1.94,.9,.56,-5.65,.46,-5.66);
  for (const y of [.35,.63,.89]) box("Drawer pull",framing,1.37,.06,.07,-5.65,y,-5.34);
  box("Dirty compressor",rusty,.9,.62,.62,5.4,.34,-5.22);
  for (const [index, x] of [-6.22,-5.83,-5.56,-5.23].entries()) {
    box("Paint tin",index % 2 ? olive : framing,.25,.28,.19,x,1.28,-5.6);
    box("Paint tin lid",index % 2 ? paint : iron,.27,.04,.21,x,1.41,-5.6);
  }
  const poster = doc.createElement("canvas");
  poster.width = 176;
  poster.height = 56;
  const brush = poster.getContext("2d");
  brush.fillStyle = "#3b291f";
  brush.fillRect(0,0,176,56);
  brush.strokeStyle = "#a58853";
  brush.lineWidth = 3;
  brush.strokeRect(5,5,166,46);
  brush.fillStyle = "#ecd9a2";
  brush.font = "900 22px monospace";
  brush.textAlign = "center";
  brush.textBaseline = "middle";
  brush.fillText("PAINT BAY",88,28);
  const board = new THREE.CanvasTexture(poster);
  board.colorSpace = THREE.SRGBColorSpace;
  board.magFilter = THREE.NearestFilter;
  box("Paint bay sign",new THREE.MeshBasicMaterial({map: board}),2.75,.85,.05,-5.36,3.28,BACK+.2);
  return shutter;
}

export function mountResprayStage(root, {vehicle, modelId, color} = {}) {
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
  let shade = initialColor;
  host.dataset.color = shade;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({antialias: false, powerPreference: "low-power"});
  } catch {
    host.remove();
    return {initialColor, setColor() {}, enter: async () => {}, exit: async () => {}, destroy() {}};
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
    const next = buildResprayVehicle(vehicle, modelId, value);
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
    setColor(hex) {
      const next = colorValue(hex, shade);
      if (dead || next === shade) return;
      shade = next;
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
