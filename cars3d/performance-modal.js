import * as THREE from "three";
import { CAR_CATALOG, buildCar } from "./builders.js";
import { showroomLotFor } from "./showroom-layout.js";
import { buildStockShowCar } from "./show-models/coachwork.js";
import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";
import { PERFORMANCE_LIMITS, PERFORMANCE_STEP } from "./performance-tuning.js";

import { createStudioSaveQueue } from "./studio-save-queue.js";

const THUMB_WIDTH = 96;
const THUMB_HEIGHT = 40;
const KMH_PER_MPS = 3.6;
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

function renderRow(vehicle, edit, commit, reset) {
  const row = document.createElement("tr");
  row.dataset.model = vehicle.id;
  row.innerHTML = `
    <th scope="row"><div class="performance-vehicle"><canvas aria-hidden="true"></canvas><span></span></div></th>
    <td>
      <div class="performance-track">
        <div class="performance-speed" aria-hidden="true"><div class="performance-accel"></div></div>
        <input type="range" class="performance-slider speed" data-field="maxSpeed" />
        <input type="range" class="performance-slider accel" data-field="accel" />
      </div>
      <div class="performance-values"><span></span><span></span><button type="button" class="performance-reset" hidden>Reset</button></div>
    </td>`;
  const canvas = row.querySelector("canvas");
  canvas.width = THUMB_WIDTH;
  canvas.height = THUMB_HEIGHT;
  row.querySelector(".performance-vehicle span").textContent = vehicle.name;
  const [speedText, accelText] = row.querySelectorAll(".performance-values span");
  const [speedSlider, accelSlider] = row.querySelectorAll("input");
  for (const [field, name, slider] of [["maxSpeed", "top speed", speedSlider], ["accel", "acceleration", accelSlider]]) {
    slider.min = 0;
    slider.max = PERFORMANCE_LIMITS[field];
    slider.step = PERFORMANCE_STEP;
    slider.setAttribute("aria-label", vehicle.name + " " + name);
    slider.addEventListener("input", () => edit(vehicle, field, slider.valueAsNumber));
    slider.addEventListener("change", () => commit(vehicle, slider));
  }
  const resetButton = row.querySelector("button");
  resetButton.setAttribute("aria-label", "Reset " + vehicle.name + " performance");
  resetButton.addEventListener("click", () => {
    speedSlider.focus();
    reset(vehicle);
  });
  return { row, canvas, speedText, accelText, speedSlider, accelSlider, resetButton };
}

export function installPerformanceModal({ tuning, onOpen, onTune, getSelectedCarId }) {
  const dialog = document.getElementById("carPerformance");
  const launch = document.getElementById("btnCarPerformance");
  const list = document.getElementById("performanceRows");
  const sort = document.getElementById("performanceSort");
  const filter = document.getElementById("performanceFilter");
  const count = document.getElementById("performanceCount");
  const saveStatus = document.getElementById("performanceSave");
  const toast = document.getElementById("performanceToast");
  const scroll = dialog.querySelector(".performance-scroll");
  let vehicles;
  let drawProfile;
  let frame;
  let toastTimer;
  let serverSaveState = "idle";
  const pending = new Set();
  const debounceTimers = new Map();
  const dirtyFields=new Map();
  let editVersion=0;
  const writes=createStudioSaveQueue(async payload=>{
    const response=await fetch("/__save-vehicle-performance",{
      method:"PUT",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)
    });
    const body=await response.json().catch(()=>({}));
    if(!response.ok||!body.ok||body.id!==payload.id||
      Object.entries(payload).some(([key,value])=>key!=="id"&&body.values?.[key]!==value))
      throw Error(body.message||body.error||`HTTP ${response.status}`);
    return body;
  });
  function markDirty(id,field){
    if(!dirtyFields.has(id))dirtyFields.set(id,new Map());
    dirtyFields.get(id).set(field,++editVersion);
  }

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

  function refreshRow(vehicle) {
    const spec = tuning.spec(vehicle.id);
    const speed = vehicle.speed = stat(spec?.maxSpeed);
    const accel = vehicle.accel = stat(spec?.accel);
    const { row, speedText, accelText, speedSlider, accelSlider, resetButton } = vehicle;
    row.style.setProperty("--speed", (100 * (speed ?? 0) / PERFORMANCE_LIMITS.maxSpeed) + "%");
    row.style.setProperty("--accel", (100 * (accel ?? 0) / PERFORMANCE_LIMITS.accel) + "%");
    // Convert only the readout; the slider, saved overrides and physics still use SI.
    const speedLabel = label(speed === null ? null : speed * KMH_PER_MPS, "km/h");
    const accelLabel = label(accel, "m/s²");
    for (const [slider, text, value, readout, prefix] of [
      [speedSlider, speedText, speed, speedLabel, "Top speed: "],
      [accelSlider, accelText, accel, accelLabel, "Accel: "],
    ]) {
      slider.disabled = value === null;
      slider.value = value ?? 0;
      slider.setAttribute("aria-valuetext", readout);
      text.textContent = prefix + readout;
    }
    resetButton.hidden = !tuning.isTuned(vehicle.id);
  }

  function showToast(message, isError = false) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.toggle("is-error", isError);
    toast.hidden = false;
    toast.style.animation = "none";
    void toast.offsetWidth;
    toast.style.animation = "";
    toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
  }

  function showSaveStatus() {
    let message;
    if(writes.pending){
      message="Saving game catalog changes…";
    }else if (serverSaveState === "error"||writes.failed) {
      message = tuning.saved
        ? "Could not write game catalog. Edits saved in this browser for the test track only."
        : "Could not write game catalog or browser storage. Edits apply for this session only.";
    } else {
      message = "Edits save to the game catalog (restart server to apply) and update the test track live.";
    }
    if (saveStatus.textContent !== message) saveStatus.textContent = message;
  }

  async function persistVehicle(vehicle,{isReset=false}={}){
    const timer=debounceTimers.get(vehicle.id);
    if(timer!==undefined){clearTimeout(timer);debounceTimers.delete(vehicle.id);}
    const versions=new Map(dirtyFields.get(vehicle.id)??[]);
    if(!versions.size)return;
    const spec=tuning.spec(vehicle.id),payload={id:vehicle.id};
    for(const field of versions.keys())if(Number.isFinite(spec?.[field]))payload[field]=spec[field];
    if(Object.keys(payload).length===1)return;
    const pending=writes.enqueue(vehicle.id,payload,null,{force:isReset});
    showSaveStatus();
    const result=await pending;
    if(result.superseded)return;
    if(result.ok){
      const current=dirtyFields.get(vehicle.id);
      for(const [field,version] of versions)if(current?.get(field)===version)current.delete(field);
      if(current&&!current.size)dirtyFields.delete(vehicle.id);
      serverSaveState=writes.failed?"error":"saved";
      showSaveStatus();
      if(!dialog.open||result.skipped)return;
      const values=[];
      if(payload.maxSpeed!==undefined)values.push(label(payload.maxSpeed*KMH_PER_MPS,"km/h"));
      if(payload.accel!==undefined)values.push(label(payload.accel,"m/s²"));
      showToast(isReset?`Reset ${vehicle.name} in game catalog (restart server to apply)`:
        `Saved ${vehicle.name} (${values.join(" · ")}) — restart server to apply`);
    }else{
      serverSaveState="error";showSaveStatus();
      if(dialog.open)showToast(`Failed to save ${vehicle.name} to game: ${result.error.message}`,true);
    }
  }

  function schedulePersist(vehicle) {
    const existing = debounceTimers.get(vehicle.id);
    if (existing !== undefined) clearTimeout(existing);
    debounceTimers.set(vehicle.id, setTimeout(() => {
      debounceTimers.delete(vehicle.id);
      void persistVehicle(vehicle);
    }, 350));
  }

  function edit(vehicle, field, value) {
    tuning.set(vehicle.id,field,value);
    markDirty(vehicle.id,field);
    refreshRow(vehicle);
    onTune?.(vehicle.id);
    showSaveStatus();
    schedulePersist(vehicle);
  }

  function commit(vehicle, slider) {
    arrangeRows({ keepRow: vehicle.row, focusTarget: slider });
    void persistVehicle(vehicle);
  }

  function reset(vehicle) {
    tuning.reset(vehicle.id);
    for(const field of ["maxSpeed","accel"])markDirty(vehicle.id,field);
    refreshRow(vehicle);
    onTune?.(vehicle.id);
    showSaveStatus();
    arrangeRows({ keepRow: vehicle.row, focusTarget: vehicle.speedSlider });
    void persistVehicle(vehicle, { isReset: true });
  }

  function matchesFilter(vehicle) {
    if (filter.value === "all") return true;
    if (filter.value === "road") return vehicle.lot !== "watercraft" && vehicle.lot !== "aircraft";
    return vehicle.lot === filter.value;
  }

  function arrangeRows({ keepRow, focusTarget } = {}) {
    const key = sort.value;
    const visible = vehicles.filter(matchesFilter);
    visible.sort((a, b) => {
      const byName = nameSort.compare(a.name, b.name);
      return key === "name" ? byName : (b[key] ?? -1) - (a[key] ?? -1) || byName;
    });
    const activeTarget = focusTarget ?? (keepRow && keepRow.contains(document.activeElement) ? document.activeElement : null);
    const beforeTop = keepRow ? keepRow.getBoundingClientRect().top : null;

    list.replaceChildren(...visible.map(({ row }) => row));
    count.textContent = visible.length + " vehicles";

    if (keepRow && keepRow.isConnected) {
      if (beforeTop !== null) {
        const afterTop = keepRow.getBoundingClientRect().top;
        scroll.scrollTop += afterTop - beforeTop;
      }
      if (activeTarget && keepRow.contains(activeTarget) && !activeTarget.disabled) {
        activeTarget.focus({ preventScroll: true });
      }
    } else {
      scroll.scrollTop = 0;
    }
  }

  function openModal(focusCarId = null) {
    if (!vehicles) {
      vehicles = CAR_CATALOG.map((item) => {
        const spec = VEHICLE_SPECS[item.id];
        return {
          id: item.id, name: spec?.name ?? item.name ?? item.label,
          lot: showroomLotFor({ carId: item.id, category: spec?.category }),
        };
      });
      for (const vehicle of vehicles) {
        Object.assign(vehicle, renderRow(vehicle, edit, commit, reset));
        refreshRow(vehicle);
        observer.observe(vehicle.canvas);
      }
    }
    const targetVehicle = focusCarId ? vehicles.find(({ id }) => id === focusCarId) : null;
    if (targetVehicle && filter.value !== "all" && !matchesFilter(targetVehicle)) {
      filter.value = "all";
    }
    // Sort on open, after committing a slider edit, or when changing sort/filter.
    arrangeRows();
    showSaveStatus();
    onOpen?.();
    dialog.showModal();
    if (targetVehicle && targetVehicle.row.isConnected) {
      targetVehicle.row.scrollIntoView({ block: "center" });
      const slider = !targetVehicle.speedSlider.disabled
        ? targetVehicle.speedSlider
        : (!targetVehicle.accelSlider.disabled ? targetVehicle.accelSlider : null);
      if (slider) slider.focus({ preventScroll: true });
    }
  }

  dialog.addEventListener("close",()=>{
    for(const vehicle of vehicles??[])if(debounceTimers.has(vehicle.id))void persistVehicle(vehicle);
  });
  dialog.addEventListener("click", (event) => {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  sort.addEventListener("change", () => arrangeRows());
  filter.addEventListener("change", () => arrangeRows());
  launch.addEventListener("click", () => openModal(getSelectedCarId?.()));
  return { dialog, open: openModal };
}
