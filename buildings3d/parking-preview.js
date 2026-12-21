import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { clearParkingSpotMeshes, makeParkingSpotMesh } from "../game3d/parking-spot-gizmos.js";
import { createParkingSpotManager } from "../game3d/parking-spot-manager.js";
import { getEffectiveParkingSpots, localOffsetToWorldSpot, pickVehicleForParkingSpot } from "../shared/parking-spots.js";

export function createBuildingParkingPreview({ section, renderer, getBuilding, getPresetKey, canPreview }) {
  const root = section.querySelector("#parkingSpotsControls");
  const drafts = new Map();
  const markers = new THREE.Group();
  markers.name = "BuildingParkingSpots";
  renderer.scene.add(markers);

  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let sample = null;
  let sampleKey = "";
  let currentKey = null;

  function recipeAssetType(key) {
    return key ? "house:" + key : null;
  }

  function selectedParkingTarget() {
    if (!section.open || !canPreview() || !getBuilding()) return null;
    const key = getPresetKey();
    if (!drafts.has(key)) drafts.set(key, { assetType: recipeAssetType(key), parkingSpots: null });
    return drafts.get(key);
  }

  function getTransform() {
    const group = getBuilding();
    return { pos: group.position.toArray(), rotY: group.rotation.y, scale: group.scale.x };
  }

  function renderParking() {
    clearParkingSpotMeshes(markers);
    const rec = selectedParkingTarget();
    const spots = getEffectiveParkingSpots(rec);
    const active = spots[manager.activeIndex];
    const t = rec ? getTransform() : null;
    spots.forEach((spot, i) => {
      markers.add(makeParkingSpotMesh(localOffsetToWorldSpot(t, spot), spot, i === manager.activeIndex, true));
    });

    // Show a representative vehicle, not a simulated spawn roll.
    const chosen = active && active.spawnChance !== 0 ? pickVehicleForParkingSpot(() => 0, active) : null;
    const key = chosen ? chosen.modelId + ":" + chosen.colorHex : "";
    if (key !== sampleKey) {
      sample?.group.removeFromParent();
      sample?.dispose();
      sample = chosen ? buildCar(chosen.modelId, { forwardAxis: "z", color: chosen.colorHex }) : null;
      sampleKey = key;
      if (sample) renderer.scene.add(sample.group);
    }
    if (sample) {
      const pose = localOffsetToWorldSpot(t, active);
      sample.group.position.set(pose.x, 0.06, pose.z);
      sample.group.rotation.y = pose.heading;
    }
    root.querySelector("#parkingPreviewState").textContent = chosen
      ? "Example vehicle · " + chosen.spec.name
      : active?.spawnChance === 0 ? "Empty · Spawning disabled" : "";
    renderer.render();
  }

  const setStatus = (message) => {
    root.querySelector("#parkingSaveState").textContent = message;
  };
  const draftHint = "Preview only. Copy Recipe JSON to export parking defaults.";
  const manager = createParkingSpotManager({
    root, canvas: renderer.canvas, selectedParkingTarget, getTransform,
    onChange: () => setStatus(draftHint),
    refreshParkingOverlay: renderParking,
    refreshParkingPreviewState: () => {},
    setStatus,
    showAllControl: false,
    placeLabel: "Place in preview",
    placePrompt: "Click ground… (Esc)",
    placeInstructions: "Click the preview ground to position this spot. Press Esc to cancel.",
  });

  function refresh() {
    section.hidden = !canPreview();
    const key = getPresetKey();
    if (key !== currentKey) {
      currentKey = key;
      manager.setPlaceMode(false);
      setStatus(draftHint);
    }
    manager.refresh();
  }

  section.addEventListener("toggle", refresh);
  renderer.canvas.addEventListener("pointerdown", (event) => {
    if (!manager.isPlacing || event.button !== 0 || event.shiftKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const rect = renderer.canvas.getBoundingClientRect();
    renderer.camera.updateMatrixWorld();
    ray.setFromCamera(new THREE.Vector2(
      (event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2
    ), renderer.camera);
    manager.placeAt(ray.ray.intersectPlane(ground, new THREE.Vector3()));
  }, { capture: true });
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !manager.isPlacing) return;
    event.preventDefault();
    manager.setPlaceMode(false);
    setStatus("Cancelled parking spot placement.");
  });

  return {
    refresh,
    clearRandomDraft() { drafts.delete(null); },
    recipeForExport(recipe) {
      const entry = drafts.get(getPresetKey()) ?? { assetType: recipeAssetType(getPresetKey()) };
      const spots = getEffectiveParkingSpots(entry);
      return spots.length || Array.isArray(entry.parkingSpots) || Array.isArray(recipe.defaultParkingSpots)
        ? { ...recipe, defaultParkingSpots: structuredClone(spots) }
        : recipe;
    },
  };
}
