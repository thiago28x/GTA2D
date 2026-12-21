import { describe, expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";

mock.module("three", () => THREE);

// Minimal DOM/Image shims for headless Three.js canvas textures in Bun tests.
if (typeof globalThis.Image === "undefined") {
  globalThis.Image = class {
    set src(_v) {}
  };
}
if (typeof globalThis.document === "undefined") {
  const noop = () => {};
  const fakeCtx = new Proxy({
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
  }, {
    get(target, prop) {
      return prop in target ? target[prop] : noop;
    },
  });
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx }),
  };
}

const { PROFILES } = await import("../../cars3d/show-models/profiles.js");
const { buildResprayVehicle } = await import("../../game3d/respray-stage.js");

describe("Pay 'n Spray stage vehicle models", () => {
  test("every high-poly show-model vehicle renders as high-poly in Pay 'n Spray", () => {
    for (const carId of Object.keys(PROFILES)) {
      const built = buildResprayVehicle({ carId }, carId, "#e3dfd3");
      try {
        expect(built.bodyGroup.name).toBe("sprung body");
        expect(built.group.rotation.y).toBeCloseTo(-Math.PI / 2, 5);
        expect(built.wheels.length).toBeGreaterThanOrEqual(4);
      } finally {
        built.dispose?.();
      }
    }
  });

  test("customized high-poly vehicles preserve their aftermarket build with the preview color", () => {
    const vehicle = {
      carId: "testarossaVice",
      upgrades: {
        build: {
          options: {
            paint: "custom", finish: "metallic", accent: "stock", vinyl: "stock",
            kit: "street", hood: "stock", wing: "gt", rim: "five", rimColor: "stock",
            diameter: "stock", tires: "stock", brakes: "sport", camber: "stock",
            suspension: "sport", glass: "stock", headlights: "stock", plate: "stock",
            neon: "stock",
          },
          baseColor: "#112233",
          accentColor: "#ffffff",
          plateText: "VICE",
          number: "9",
        },
      },
    };
    const built = buildResprayVehicle(vehicle, "testarossaVice", "#ff4488");
    try {
      expect(built.bodyGroup.name).toBe("sprung body");
      expect(built.group.rotation.y).toBeCloseTo(-Math.PI / 2, 5);
      expect(built.ride).toBeCloseTo(-0.025, 5);
      expect(built.bodyGroup.position.y).toBeCloseTo(-0.025, 5);
    } finally {
      built.dispose?.();
    }
  });

  test("vehicles without a high-poly show model fall back to the standard car builder", () => {
    const built = buildResprayVehicle({ carId: "corsaWind" }, "corsaWind", "#3366cc");
    try {
      expect(built.group).toBeDefined();
      expect(built.bodyGroup.name).not.toBe("sprung body");
    } finally {
      built.dispose?.();
    }
  });
});
