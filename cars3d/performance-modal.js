import * as THREE from "three";
import { CAR_CATALOG, buildCar } from "./builders.js";
import { showroomLotFor } from "./showroom-layout.js";
import { buildStockShowCar } from "./show-models/coachwork.js";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";

const THUMB_WIDTH = 96;
const THUMB_HEIGHT = 40;
const statFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const nameSort = new Intl.Collator("en", { numeric: true });
const stat = (value) => Number.isFinite(value) && value >= 0 ? value : null;
const label = (value, units) => value === null ? "—" : statFormat.format(value) + " " + units;

function makeSideProfileRenderer() {
  // A single scratch WebGL canvas is shared by all the 2D thumbnails.
  const gl = new THREE.WebGLRenderer({ alpha: true, antialias: false });
  gl.setSize(THUMB_WIDTH, THUMB_HEIGHT, false);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xe6ecff, 0x7b7694, 1.8));
  const sun = new THREE.DirectionalLight(0xfff1df, 2.2);
  sun.position.set(3, 5, 6);
  scene.add(sun);
  const bounds = new THREE.Box3();
  const meshBounds = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();

  return (id, canvas) => {
    // Both builders default to +X forward. Looking down -Z gives a true side view.
    const model = buildStockShowCar(id, { lights: false }) ?? buildCar(id);
    try {
      scene.add(model.group);
      model.group.updateMatrixWorld(true);
      bounds.makeEmpty();
      model.group.traverseVisible((obj) => {
        if (!obj.isMesh) return;
        const geometry = obj.geometry;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        bounds.union(meshBounds.copy(geometry.boundingBox).applyMatrix4(obj.matrixWorld));
      });
      bounds.getSize(size);
      bounds.getCenter(center);
      const aspect = THUMB_WIDTH / THUMB_HEIGHT;
      const halfHeight = Math.max(size.y, size.x / aspect, 1) * 0.59;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.position.set(center.x, center.y, center.z + 24);
      camera.updateProjectionMatrix();
      gl.render(scene, camera);
      canvas.getContext("2d").drawImage(gl.domElement, 0, 0);
    } finally {
      scene.remove(model.group);
      model.dispose();
    }
  };
}

function renderRow(vehicle) {
  const row = document.createElement("tr");
  row.dataset.model = vehicle.id;
  row.innerHTML = '<th scope="row"><div class="performance-vehicle"><canvas aria-hidden="true"></canvas><span></span></div></th>' +
    '<td><div class="performance-track" aria-hidden="true"><div class="performance-speed"><div class="performance-accel"></div></div></div>' +
    '<div class="performance-values"><span></span><span></span></div></td>';
  const canvas = row.querySelector("canvas");
  canvas.width = THUMB_WIDTH;
  canvas.height = THUMB_HEIGHT;
  row.querySelector(".performance-vehicle span").textContent = vehicle.name;

  const [speedText, accelText] = row.querySelectorAll(".performance-values span");
  speedText.textContent = "Top speed: " + label(vehicle.speed, "m/s");
  accelText.textContent = "Accel: " + label(vehicle.accel, "m/s²");
  return { row, canvas };
}

export function installPerformanceModal({ onOpen } = {}) {
  const dialog = document.getElementById("carPerformance");
  const launch = document.getElementById("btnCarPerformance");
  const list = document.getElementById("performanceRows");
  const sort = document.getElementById("performanceSort");
  const filter = document.getElementById("performanceFilter");
  const count = document.getElementById("performanceCount");
  const scroll = dialog.querySelector(".performance-scroll");
  let vehicles;
  let drawProfile;
  let frame;
  const pending = new Set();

  function drawNext() {
    frame = undefined;
    if (!dialog.open || !pending.size) return;
    const canvas = pending.values().next().value;
    pending.delete(canvas);
    observer.unobserve(canvas);
    try {
      drawProfile ??= makeSideProfileRenderer();
      drawProfile(canvas.closest("tr").dataset.model, canvas);
    } catch (error) {
      console.warn("Unable to preview vehicle:", error);
    }
    if (pending.size) frame = requestAnimationFrame(drawNext);
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) pending.add(target);
      else pending.delete(target);
    }
    if (dialog.open && pending.size && frame === undefined) frame = requestAnimationFrame(drawNext);
  }, { root: scroll, rootMargin: "100px 0px" });

  function arrangeRows() {
    const key = sort.value;
    const visible = vehicles.filter(({ isAirSea }) => filter.value === "all" || isAirSea === (filter.value === "air-sea"));
    visible.sort((a, b) => {
      const byName = nameSort.compare(a.name, b.name);
      return key === "name" ? byName : (b[key] ?? -1) - (a[key] ?? -1) || byName;
    });
    const peakSpeed = Math.max(1, ...visible.map(({ speed }) => speed ?? 0));
    const peakAccel = Math.max(1, ...visible.map(({ accel }) => accel ?? 0));
    for (const { row, speed, accel } of visible) {
      // Acceleration is a proportion of this vehicle's bar, not a second
      // absolute length measured against the speed scale.
      row.style.setProperty("--speed", (100 * (speed ?? 0) / peakSpeed) + "%");
      row.style.setProperty("--accel", (100 * (accel ?? 0) / peakAccel) + "%");
    }
    list.replaceChildren(...visible.map(({ row }) => row));
    count.textContent = visible.length + " vehicles";
    scroll.scrollTop = 0;
  }

  sort.addEventListener("change", arrangeRows);
  filter.addEventListener("change", arrangeRows);
  launch.addEventListener("click", () => {
    if (!vehicles) {
      vehicles = CAR_CATALOG.map((item) => {
        const spec = VEHICLE_SPECS[item.id];
        // No fallback to the default car: an uncatalogued model has no stats.
        return {
          id: item.id, name: spec?.name ?? item.name ?? item.label,
          speed: stat(spec?.maxSpeed), accel: stat(spec?.accel),
          isAirSea: showroomLotFor({ carId: item.id, category: spec?.category }) === "air-sea",
        };
      });
      for (const vehicle of vehicles) {
        Object.assign(vehicle, renderRow(vehicle));
        observer.observe(vehicle.canvas);
      }
      arrangeRows();
    }
    onOpen?.();
    dialog.showModal();
  });
  return dialog;
}
