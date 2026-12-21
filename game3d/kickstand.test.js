import { describe, expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";

mock.module("three", () => THREE);

if (typeof globalThis.Image === "undefined") {
  globalThis.Image = class {
    set src(_) {}
  };
}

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
const { batchVehicleBody } = await import("./static-batches.js");
const { WorldVehiclesManager } = await import("./world-vehicles.js");
const { VEHICLE_STATE } = await import("../shared/protocol.js");

const KICKSTAND_BIKES = ["harleyCruiser", "sportBike", "bicycle"];

describe("bike kickstands in game3d", () => {
  test("survive batchVehicleBody with their leg mesh still attached to KickstandPivot", () => {
    for (const id of KICKSTAND_BIKES) {
      const model = buildCar(id, { forwardAxis: "z" });
      expect(model.kickstand).toBeTruthy();
      expect(model.kickstand.children.length).toBeGreaterThan(0);

      batchVehicleBody(model);

      expect(model.kickstand.parent).toBe(model.bodyGroup);
      expect(model.kickstand.children.length).toBeGreaterThan(0);
      expect(model.kickstand.children.some((c) => c.isMesh)).toBe(true);
    }
  });

  test("retract when moving and deploy when stopped in WorldVehiclesManager.updateRemote", () => {
    const scene = new THREE.Scene();
    const mgr = new WorldVehiclesManager(scene);

    mgr.applyMetaList(
      KICKSTAND_BIKES.map((model, idx) => ({ n: idx + 1, model }))
    );
    mgr.updateInterest(
      KICKSTAND_BIKES.map((_, idx) => ({
        n: idx + 1,
        x: idx * 5,
        z: 0,
        h: 0,
        s: 0,
      }))
    );

    // Move all bikes via remote snapshots
    mgr.applySnapshot(
      KICKSTAND_BIKES.map((_, idx) => ({
        n: idx + 1,
        x: idx * 5,
        z: 5,
        h: 0,
        s: 8,
        st: VEHICLE_STATE.DRIVEN,
      }))
    );

    for (let i = 0; i < 40; i++) {
      mgr.updateRemote(0.05, 0);
    }

    for (let idx = 0; idx < KICKSTAND_BIKES.length; idx++) {
      const v = mgr.get(idx + 1);
      expect(v.kickstand.children.length).toBeGreaterThan(0);
      expect(v.suspension.kickstandT).toBeGreaterThan(0.95);
      expect(v.kickstand.rotation.z).toBeLessThan(-1.0);
      expect(v.kickstand.rotation.x).toBeLessThan(-0.35);
    }

    // Stop all bikes (e.g. player exited / parked)
    mgr.applySnapshot(
      KICKSTAND_BIKES.map((_, idx) => ({
        n: idx + 1,
        x: idx * 5,
        z: 5,
        h: 0,
        s: 0,
        st: VEHICLE_STATE.PARKED,
      }))
    );

    for (let i = 0; i < 40; i++) {
      mgr.updateRemote(0.05, 0);
    }

    for (let idx = 0; idx < KICKSTAND_BIKES.length; idx++) {
      const v = mgr.get(idx + 1);
      expect(v.suspension.kickstandT).toBeLessThan(0.05);
      expect(Math.abs(v.kickstand.rotation.z)).toBeLessThan(0.08);
      expect(Math.abs(v.kickstand.rotation.x)).toBeLessThan(0.05);
    }
  });
});
