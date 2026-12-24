import { describe, expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";

mock.module("three", () => THREE);

const { HOME_LISTINGS, hasOpenableGarageDoor } = await import("../shared/home-listings.js");
const { listProperties } = await import("../shared/property-catalog.js");
const { normalizeIslandMap } = await import("../shared/island-map-schema.js");
const { createGarageDoorController } = await import("./garage-doors.js");
const { batchStaticCity } = await import("./static-batches.js");
const { OwnedGarageBayMarkers } = await import("./mission-world.js");
const rawMap = (await import("../data/island-maps/vice-key-1.json", { with: { type: "json" } })).default;

describe("openable garage doors", () => {
  test("HOME_LISTINGS and property catalog expose hasOpenableGarageDoor accurately", () => {
    expect(HOME_LISTINGS.every((h) => typeof h.hasOpenableGarageDoor === "boolean")).toBe(true);

    // Middle-class Florida suburban homes -> true
    for (const id of [
      "biscayne_l_wing", "coral_split_level", "suncoast_lanai_court",
      "palm_bend_garage_house", "evergreen_family_house", "jacaranda_ranch",
      "cypress_screen_court", "kingfisher_split", "buttonwood_bend",
    ]) {
      expect(hasOpenableGarageDoor(id)).toBe(true);
      expect(HOME_LISTINGS.find((h) => h.id === id)?.hasOpenableGarageDoor).toBe(true);
    }

    // Luxury estates with garages -> true
    for (const id of [
      "mansion_maravilla", "mansion_magnolia", "mansion_azulejo",
      "mansion_tidelens", "mansion_aurelia",
    ]) {
      expect(hasOpenableGarageDoor(id)).toBe(true);
      expect(HOME_LISTINGS.find((h) => h.id === id)?.hasOpenableGarageDoor).toBe(true);
    }

    // Small cottages, trailers, stilt homes, and garage-less mansions -> false
    for (const id of [
      "trailer_gulfstream", "mobileHome", "ref1", "ref4", "ref6",
      "jake_blue_stilt", "mansion_colonial", "mansion_modern",
    ]) {
      expect(hasOpenableGarageDoor(id)).toBe(false);
    }

    // Placed Map 1 properties mirror the flag
    const props = listProperties(normalizeIslandMap(rawMap, "vice-key-1"));
    expect(props.find((p) => p.modelId === "trailer_gulfstream")?.hasOpenableGarageDoor).toBe(false);
    expect(props.find((p) => p.modelId === "palm_bend_garage_house")?.hasOpenableGarageDoor).toBe(true);
    expect(props.find((p) => p.modelId === "buttonwood_bend")?.hasOpenableGarageDoor).toBe(true);
  });

  test("garage door controller opens when a car pulls up in front, ignores behind-wall cars, and closes when leaving", () => {
    const world = new THREE.Group();
    const house = new THREE.Group();
    house.position.set(10, 0, 20);
    house.rotation.y = 0; // garage faces +Z

    const leaf = new THREE.Group();
    leaf.position.set(0, 2.1, 4); // world (10, 2.1, 24), facing +Z
    leaf.userData.openableGarageDoor = { bayIndex: 1, width: 2.7, height: 2.02, open: 0 };
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 2.02, 0.08),
      new THREE.MeshLambertMaterial({ color: 0xcccccc }),
    );
    leaf.add(panel);
    house.add(leaf);
    world.add(house);

    // Static batching must leave the animated garage door leaf unbatched & auto-updating.
    const dispose = batchStaticCity(
      { group: new THREE.Group(), cullables: [] },
      { group: world, cullables: [{ obj: house, tier: "building" }] },
    );
    expect(leaf.parent).toBe(house);
    expect(leaf.matrixAutoUpdate).toBe(true);
    expect(panel.matrixAutoUpdate).toBe(true);

    const ctrl = createGarageDoorController(world);
    expect(ctrl.doors).toHaveLength(1);

    // Car behind the house wall (z = 17, > 4.8 m behind door at z = 24) should not open the door.
    ctrl.update(0.2, [], { x: 10, z: 17 });
    expect(ctrl.doors[0].open).toBe(0);
    expect(leaf.scale.y).toBe(1);

    // Car pulls up in front of the garage (world z = 28, 4 m in front).
    for (let i = 0; i < 8; i++) ctrl.update(0.15, [], { x: 10, z: 28 });
    expect(ctrl.doors[0].open).toBe(1);
    expect(leaf.scale.y).toBeCloseTo(0.08, 3);

    // Car drives away (world z = 50) -> door smoothly closes back to 0.
    for (let i = 0; i < 8; i++) ctrl.update(0.15, [], { x: 10, z: 50 });
    expect(ctrl.doors[0].open).toBe(0);
    expect(leaf.scale.y).toBeCloseTo(1, 5);

    dispose();
  });

  test("auto-opens on foot only when the player owns the home", () => {
    const world = new THREE.Group();
    const house = new THREE.Group();
    house.position.set(0, 0, 0);
    house.userData.stableId = "added-2-house-cypress-screen-court";
    const leaf = new THREE.Group();
    leaf.position.set(0, 2.1, 4);
    leaf.userData.openableGarageDoor = { bayIndex: 1, width: 2.7, height: 2.02, open: 0 };
    house.add(leaf);
    world.add(house);

    const ctrl = createGarageDoorController(world);
    expect(ctrl.doors[0].placementId).toBe("added-2-house-cypress-screen-court");

    // Unowned home: walking up on foot does not open the door.
    for (let i = 0; i < 8; i++) ctrl.update(0.15, [], null, { x: 0, z: 7, isInVehicle: false });
    expect(ctrl.doors[0].open).toBe(0);

    // Owned home: walking up on foot auto-opens the door.
    ctrl.setOwnedPlacements(["added-2-house-cypress-screen-court"]);
    for (let i = 0; i < 8; i++) ctrl.update(0.15, [], null, { x: 0, z: 7, isInVehicle: false });
    expect(ctrl.doors[0].open).toBe(1);
    expect(leaf.scale.y).toBeCloseTo(0.08, 3);

    // Walking inside the garage keeps it open; walking away closes it.
    ctrl.update(0.15, [], null, { x: 0, z: 2, isInVehicle: false });
    expect(ctrl.doors[0].open).toBe(1);
    for (let i = 0; i < 8; i++) ctrl.update(0.15, [], null, { x: 0, z: 20, isInVehicle: false });
    expect(ctrl.doors[0].open).toBe(0);
  });

  test("OwnedGarageBayMarkers renders 2 separate green dashed rectangles for a 2-bay home and highlights when parked inside", () => {
    const scene = new THREE.Scene();
    const bays = new OwnedGarageBayMarkers(scene, () => 0);
    bays.setBays([
      { x: 0, z: 0, width: 2.6, length: 4.6, heading: 0, source: "garage-bay", bayIndex: 1 },
      { x: 3.2, z: 0, width: 2.6, length: 4.6, heading: 0, source: "garage-bay", bayIndex: 2 },
    ]);
    expect(bays.entries).toHaveLength(2);
    expect(bays.entries[0].dashes.length).toBeGreaterThan(4);
    expect(bays.entries[1].dashes.length).toBeGreaterThan(4);

    // Car pulled into Bay 1 highlights Bay 1 more strongly than Bay 2.
    bays.update({ x: 0, z: 0, isInVehicle: true, vehicle: { x: 0, z: 0 } }, 0.05, true);
    expect(bays.entries[0].holder.visible).toBe(true);
    expect(bays.entries[1].holder.visible).toBe(true);
    expect(bays.entries[0].fillMat.opacity).toBeGreaterThan(bays.entries[1].fillMat.opacity);

    // Far away hides both bays.
    bays.update({ x: 200, z: 200, isInVehicle: false }, 0.05, true);
    expect(bays.entries[0].holder.visible).toBe(false);
    expect(bays.entries[1].holder.visible).toBe(false);
  });

  test("Palm Bend exterior mesh clips main house walls and slab around its full garage interior", async () => {
    const prevDoc = globalThis.document;
    globalThis.document = {
      createElement: () => ({
        width: 32, height: 32,
        getContext: () => ({
          fillStyle: "", strokeStyle: "", lineWidth: 1,
          fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, arc() {},
        }),
      }),
    };
    try {
      const { PRESETS } = await import("../buildings3d/recipes.js");
      const { buildFloridaSuburban } = await import("../buildings3d/archetypes/floridaSuburban.js");
      const { FLORIDA_HOME_LAYOUTS } = await import("../shared/florida-suburban.js");
      const textures = [];
      const root = buildFloridaSuburban(PRESETS.palm_bend_garage_house, textures);
      root.updateMatrixWorld(true);
      const garage = FLORIDA_HOME_LAYOUTS.palmBend.parts.find((p) => p.role === "garage");
      const cg = Math.cos(garage.heading), sg = Math.sin(garage.heading);
      const mainGroup = root.children.find((c) => c.name === "main");
      expect(mainGroup).toBeTruthy();

      let intruding = 0;
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3();
      mainGroup.traverse((node) => {
        if (!node.isMesh || !node.geometry) return;
        const pos = node.geometry.attributes.position, idx = node.geometry.index;
        const count = idx ? idx.count : pos.count;
        for (let i = 0; i < count; i += 3) {
          const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
          a.fromBufferAttribute(pos, ia).applyMatrix4(node.matrixWorld);
          b.fromBufferAttribute(pos, ib).applyMatrix4(node.matrixWorld);
          c.fromBufferAttribute(pos, ic).applyMatrix4(node.matrixWorld);
          for (const [u, v, w] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3]]) {
            p.set(a.x * u + b.x * v + c.x * w, a.y * u + b.y * v + c.y * w, a.z * u + b.z * v + c.z * w);
            if (p.y < 0.02 || p.y >= 0.14 + garage.h - 0.02) continue;
            const dx = p.x - garage.x, dz = p.z - garage.z;
            const lx = dx * cg - dz * sg, lz = dx * sg + dz * cg;
            if (Math.abs(lx) < garage.w / 2 - 0.05 && Math.abs(lz) < garage.d / 2 - 0.05) intruding++;
          }
        }
      });
      expect(intruding).toBe(0);
      for (const tex of textures) tex.dispose?.();
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
