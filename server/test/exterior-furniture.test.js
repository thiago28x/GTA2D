import { describe, expect, mock, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as THREE from "../../game3d/vendor/three.module.min.js";

mock.module("three", () => THREE);
const { buildProceduralHouse } = await import("../../buildings3d/generator.js");
const { PRESETS } = await import("../../buildings3d/recipes.js");
import {
  EXTERIOR_FURNITURE_PREFIX,
  collectExteriorProps,
  defaultExteriorLayout,
  mergeExteriorPropOffsets,
  nextExteriorDupId,
  parseExteriorDupId,
} from "../../shared/exterior-furniture-layout.js";
import { readExteriorFurniture, saveExteriorFurniture } from "../exterior-furniture-store.js";

function withTempStore(run) {
  const dir = mkdtempSync(join(tmpdir(), "ext-furn-"));
  const file = join(dir, "exterior-furniture-offsets-data.js");
  writeFileSync(file, `${EXTERIOR_FURNITURE_PREFIX}{};\n`, "utf8");
  try {
    run(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function withCanvasStub(run) {
  const previous = globalThis.document;
  const ctx = () => new Proxy({}, {
    get: (_, prop) => prop === "createImageData"
      ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h })
      : prop === "measureText" ? () => ({ width: 10 })
      : () => {},
  });
  globalThis.document = {
    createElement: () => ({ width: 32, height: 32, getContext: ctx }),
  };
  try { run(); } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}

describe("exterior furniture editing", () => {
  test("Club Marea exposes grouped domino tables, chairs, and planters that offset cleanly", () => {
    withCanvasStub(() => {
    const base = buildProceduralHouse(PRESETS.clubMarea);
    const props = collectExteriorProps(base.group);
    expect([...props.keys()]).toEqual(expect.arrayContaining([
      "dominoChair:0:0",
      "dominoChair:0:1",
      "dominoChair:1:0",
      "dominoChair:1:1",
      "dominoTable:0",
      "dominoTable:1",
      "planter:0",
      "planter:1",
    ]));

    const chairParts = props.get("dominoChair:0:1");
    expect(chairParts).toHaveLength(1);
    const saved = defaultExteriorLayout("clubMarea")["dominoChair:0:1"] ?? [0, 0];
    const baseBox = new THREE.Box3().setFromObject(chairParts[0]);
    const dx = 0.45, dz = -0.3;

    const moved = buildProceduralHouse({
      ...PRESETS.clubMarea,
      propOffsets: { "dominoChair:0:1": [saved[0] + dx, saved[1] + dz] },
    });
    const movedChair = collectExteriorProps(moved.group).get("dominoChair:0:1")[0];
    const movedBox = new THREE.Box3().setFromObject(movedChair);
    const scale = PRESETS.clubMarea.modelScale ?? 1;
    expect(movedBox.min.x - baseBox.min.x).toBeCloseTo(dx * scale, 5);
    expect(movedBox.min.z - baseBox.min.z).toBeCloseTo(dz * scale, 5);
    expect(movedBox.max.x - baseBox.max.x).toBeCloseTo(dx * scale, 5);
    expect(movedBox.max.z - baseBox.max.z).toBeCloseTo(dz * scale, 5);
    base.dispose();
    moved.dispose();
    });
  });

  test("store supports free X/Z saves, conflict detection, validation, and reset cleanup", () => {
    withTempStore(file => {
      const ok = saveExteriorFurniture(file, {
        layout: "clubMarea",
        id: "dominoChair:0:1",
        offset: [1.25, -2.5, 1.57],
        expected: [0, 0],
      });
      expect(ok.status).toBe(200);
      expect(readExteriorFurniture(file)).toEqual({
        clubMarea: { "dominoChair:0:1": [1.25, -2.5, 1.57] },
      });

      const conflict = saveExteriorFurniture(file, {
        layout: "clubMarea",
        id: "dominoChair:0:1",
        offset: [0.5, 0.5],
        expected: [0, 0],
      });
      expect(conflict.status).toBe(409);

      const bad = saveExteriorFurniture(file, {
        layout: "clubMarea",
        id: "dominoChair:0:1",
        offset: [0.123, 0],
        expected: [1.25, -2.5, 1.57],
      });
      expect(bad.status).toBe(400);

      const reset = saveExteriorFurniture(file, {
        layout: "clubMarea",
        id: "dominoChair:0:1",
        offset: [0, 0],
        expected: [1.25, -2.5, 1.57],
      });
      expect(reset.status).toBe(200);
      expect(readFileSync(file, "utf8")).toBe(`${EXTERIOR_FURNITURE_PREFIX}{};\n`);
    });
  });

  test("collectExteriorProps avoids double-counting nested matching ids and merges overrides", () => {
    const root = new THREE.Group();
    const parent = new THREE.Group();
    parent.userData.buildingProp = "chair:0";
    const child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    child.userData.buildingProp = "chair:0";
    parent.add(child);
    root.add(parent);

    const collected = collectExteriorProps(root);
    expect(collected.get("chair:0")).toEqual([parent]);

    const merged = mergeExteriorPropOffsets("nonexistent_preset", { "chair:0": [2, 3] });
    expect(merged).toEqual({ "chair:0": [2, 3] });

    const dupId = nextExteriorDupId("chair:0", new Set(["chair:0", "chair:0__dup1"]));
    expect(dupId).toBe("chair:0__dup2");
    expect(parseExteriorDupId(dupId)).toEqual({ sourceId: "chair:0", index: 2 });
    expect(nextExteriorDupId("chair:0__dup2", new Set(["chair:0", "chair:0__dup1", "chair:0__dup2"]))).toBe("chair:0__dup3");
  });
});
