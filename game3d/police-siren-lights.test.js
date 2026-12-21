import { describe, expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";

mock.module("three", () => THREE);

// Minimal canvas stub for procedural car textures in headless Bun tests
if (typeof globalThis.document === "undefined") {
  const stubCtx = {
    imageSmoothingEnabled: false,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    globalAlpha: 1,
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    fillText() {},
    drawImage() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (_, __, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  globalThis.document = {
    createElement: () => ({
      width: 128,
      height: 128,
      getContext: () => stubCtx,
    }),
  };
}

const { buildCar } = await import("../cars3d/builders.js");
const { isPoliceVehicle } = await import("../shared/vehicle-catalog.js");
const { batchVehicleBody } = await import("./static-batches.js");
const {
  SIREN_BLUE_HEX,
  SIREN_RED_HEX,
  createPoliceSirenRig,
  sampleSirenPattern,
} = await import("./police-siren-lights.js");

describe("police siren lights", () => {
  test("alternates red and blue double-strobe pulses", () => {
    const r1 = sampleSirenPattern(0.04, 0);
    expect(r1.red).toBe(1);
    expect(r1.blue).toBe(0);

    const gap = sampleSirenPattern(0.11, 0);
    expect(gap.red).toBeLessThan(0.5);
    expect(gap.blue).toBe(0);

    const r2 = sampleSirenPattern(0.18, 0);
    expect(r2.red).toBe(1);
    expect(r2.blue).toBe(0);

    const b1 = sampleSirenPattern(0.32, 0);
    expect(b1.red).toBe(0);
    expect(b1.blue).toBe(1);
  });

  test("attaches and animates on all police vehicles after body batching", () => {
    const policeIds = ["policeCruiser", "policeSUV", "swatVan"];
    for (const id of policeIds) {
      expect(isPoliceVehicle(id)).toBe(true);
      const model = buildCar(id, { forwardAxis: "z" });
      batchVehicleBody(model);

      const lb = model.policeLightbar;
      expect(lb).toBeTruthy();
      expect(lb.redMesh.parent).toBe(model.bodyGroup);
      expect(lb.blueMesh.parent).toBe(model.bodyGroup);

      const rig = createPoliceSirenRig(model, { seed: "zero" });
      expect(rig).toBeTruthy();
      expect(rig.active).toBe(false);

      // Force a known red flash frame
      rig.update(true, 0.04 - rig.phaseOffset, null, 0.5);
      expect(rig.active).toBe(true);
      expect(rig.redLevel).toBe(1);
      expect(rig.blueLevel).toBe(0);
      expect(rig.getActiveLightColorHex()).toBe(SIREN_RED_HEX);
      expect(rig.haloGroup.visible).toBe(true);
      expect(rig.poolGroup.visible).toBe(true);
      expect(lb.redMat.emissiveIntensity).toBeGreaterThan(2);

      // Force a known blue flash frame
      rig.update(true, 0.32 - rig.phaseOffset, null, 0.5);
      expect(rig.redLevel).toBe(0);
      expect(rig.blueLevel).toBe(1);
      expect(rig.getActiveLightColorHex()).toBe(SIREN_BLUE_HEX);
      expect(lb.blueMat.emissiveIntensity).toBeGreaterThan(2);

      // World light position is above roof
      model.group.updateMatrixWorld(true);
      const pos = rig.getActiveLightWorldPos(new THREE.Vector3());
      expect(pos.y).toBeGreaterThan(1.2);

      // Deactivating restores resting state
      rig.update(false, 0.5, null, 0.5);
      expect(rig.active).toBe(false);
      expect(rig.haloGroup.visible).toBe(false);
      expect(rig.poolGroup.visible).toBe(false);
      expect(lb.redMat.emissiveIntensity).toBe(1);
      expect(lb.blueMat.emissiveIntensity).toBe(1);

      rig.dispose();
      model.dispose();
    }
  });
});
