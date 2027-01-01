import { expect, mock, onTestFinished, spyOn, test } from "bun:test";
import fs from "node:fs";
import * as THREE from "./vendor/three.module.min.js";
import { installNpcPixelCanvas } from "../scripts/test-fixtures/npc-pixel-canvas.mjs";
import { getNpc } from "../shared/npc-registry.js";

mock.module("three", () => THREE);
const { MissionMarker, DocksideLoader } = await import("./mission-world.js");
const { docksideLocations } = await import("../shared/dockside-playtest.js");
const { LOAD_WALK_MS, LOAD_PAUSE_MS, UNLOAD_MS } = await import("../shared/dockside-mission.js");

const viceKeyMap = JSON.parse(fs.readFileSync("data/island-maps/vice-key-1.json", "utf8"));

test("Dockside Drop and car-required missions use green dashed parking rectangles while on-foot steps keep rings", () => {
  const loc = docksideLocations(viceKeyMap);
  expect(loc.MARINA_LOAD.parkingBox).toEqual({ width: 2.57, length: 4.24, heading: 0 });
  expect(loc.BAIT_SHOP.parkingBox.width).toBeCloseTo(2.57, 2);
  expect(loc.BAIT_SHOP.parkingBox.length).toBeCloseTo(4.24, 2);

  const scene = new THREE.Scene();
  const resolvedBox = { x: 42, z: -18, width: 3.1, length: 5.4, heading: 0.75 };
  const marker = new MissionMarker(scene, () => 0, {
    resolveParkingBox: (obj) => (obj.vehicleModel === "yellowTaxiCab" ? resolvedBox : null),
  });

  for (const [stage, anchor] of [["load", loc.MARINA_LOAD], ["delivery", loc.BAIT_SHOP]]) {
    marker.update({
      status: "active",
      stepIndex: stage === "load" ? 2 : 3,
      objective: { ...anchor, dockside: { stage, phase: "waiting", phaseStartedAt: 0 } },
    });
    marker.tick(0.05, { x: anchor.x, z: anchor.z });
    expect(marker.parkGroup.visible).toBe(true);
    expect(marker.parkBorders.length).toBeGreaterThan(4); // dashed perimeter segments, not 4 solid bars
    expect(marker.ring.visible).toBe(false);
    expect(marker.disc.visible).toBe(false);
    expect(marker.color).toBe(0x22f06a);
    expect(marker.parkGroup.rotation.y).toBeCloseTo(anchor.parkingBox.heading, 4);
  }

  // Car-required mission steps (e.g. taxi dropoff) also use the green dashed parking rectangle.
  marker.update({
    status: "active",
    stepIndex: 2,
    objective: { x: 40, z: -20, radius: 6, mode: "vehicle", role: "dropoff", vehicleModel: "yellowTaxiCab" },
  });
  expect(marker.parkGroup.visible).toBe(true);
  expect(marker.ring.visible).toBe(false);
  expect(marker.color).toBe(0x22f06a);
  expect(marker.group.position.x).toBeCloseTo(resolvedBox.x, 4);
  expect(marker.group.position.z).toBeCloseTo(resolvedBox.z, 4);
  expect(marker.parkGroup.rotation.y).toBeCloseTo(resolvedBox.heading, 4);

  // Passing a checkpoint is not parking, even if the car is required and
  // its authored stop shares an underlying parking location.
  marker.update({
    status:"active",stepIndex:2,objective:{ x:40,z:-20,radius:6,
      mode:"vehicle",vehicleKind:"roadCar",role:"ride",parkingBox:resolvedBox },
  });
  expect(marker.parkGroup.visible).toBe(false);
  expect(marker.ring.visible).toBe(true);
  marker.update({
    status:"active",stepIndex:2,objective:{ x:40,z:-20,radius:6,
      mode:"vehicle",vehicleModel:"yellowTaxiCab",driveThrough:true,parkingBox:resolvedBox },
  });
  expect(marker.parkGroup.visible).toBe(false);
  expect(marker.ring.visible).toBe(true);

  // Non-vehicle mission objectives still use the circular ring.
  marker.update({
    status: "active",
    stepIndex: 1,
    objective: { x: 10, z: 20, radius: 5, role: "dropoff" },
  });
  expect(marker.parkGroup.visible).toBe(false);
  expect(marker.ring.visible).toBe(true);
  expect(marker.color).toBe(0xf43f7f);
});

test("DocksideLoader animates crate loading at Citrus Fish Packing and unloading at Sundial Bait & Ice", () => {
  const loc = docksideLocations(viceKeyMap);
  const scene = new THREE.Scene();
  const fixture = installNpcPixelCanvas(THREE);
  onTestFinished(() => fixture.restore());
  const loader = new DocksideLoader(scene, () => 0);

  // 1. Load stage: carry crate to van rear, lean/drop into van, walk back empty.
  const now = 1_800_000_000_000;
  const clock = spyOn(Date, "now").mockReturnValue(now);
  onTestFinished(() => clock.mockRestore());
  const loadObj = (elapsed) => ({
    status: "active",
    stepIndex: 2,
    objective: { ...loc.MARINA_LOAD, dockside: { stage: "load", phase: "loading", phaseStartedAt: now - elapsed } },
  });

  // Backed-in van: rear would be behind the back wall, so approach picks side-rear corner.
  const backedInVan = { x: loc.MARINA_LOAD.x, z: loc.MARINA_LOAD.z, heading: 0 };
  const approach = loader._vanApproach(backedInVan, loc.MARINA_LOAD, loc.MARINA_LOAD.door);
  expect(approach.spot.z).toBeGreaterThan(loc.MARINA_LOAD.z - loc.MARINA_LOAD.parkingBox.length * 0.5);

  // Mid-walk carrying crate: arms raised forward.
  const noseInVan = { x: loc.MARINA_LOAD.x, z: loc.MARINA_LOAD.z, heading: Math.PI };
  loader.update(loadObj(LOAD_WALK_MS * 0.5));
  loader.tick(0.05, noseInVan);
  expect(loader.group.visible).toBe(true);
  const carrier = loader.worker;
  expect(carrier.config.id).toBe(getNpc("travis-philips").bodyPreset);
  expect(loader.crate.parent).toBe(loader.worker.group);
  expect(loader.deliveryBay.visible).toBe(false);
  expect(loader.crate.visible).toBe(true);
  expect(loader.worker.parts.leftArmPivot.rotation.x).toBeLessThan(-0.8);

  // Mid-drop pause: crate slides forward into the van.
  loader.update(loadObj(LOAD_WALK_MS + LOAD_PAUSE_MS * 0.4));
  loader.tick(0.05, noseInVan);
  expect(loader.crate.visible).toBe(true);
  expect(loader.crate.position.z).toBeGreaterThan(0.6);

  // Travis walks around to the passenger side without the crate.
  loader.update(loadObj(LOAD_WALK_MS + LOAD_PAUSE_MS + 400));
  loader.tick(0.05, noseInVan);
  expect(loader.crate.visible).toBe(false);

  loader.update(loadObj(LOAD_WALK_MS + LOAD_PAUSE_MS + 3250));
  loader.tick(.05, noseInVan);
  expect(carrier.group.position.y).toBeGreaterThan(.4);
  loader.update({status:"active",objective:{...loc.BAIT_SHOP,dockside:{
    stage:"delivery",phase:"waiting",chase:{phase:"chasing",travisShots:1,travisTarget:1,
    bikers:[{id:1,hp:50,x:noseInVan.x,z:noseInVan.z+10}]},
  }}});
  loader.tick(.05,noseInVan);
  expect(loader.firing).toBe(true);
  expect(loader.muzzle.toArray().every(Number.isFinite)).toBe(true);

  // 2. Delivery stage: painted delivery bay visible, worker receives crate and drops it on pallet.
  const delVan = { x: loc.BAIT_SHOP.x, z: loc.BAIT_SHOP.z, heading: loc.BAIT_SHOP.parkingBox.heading };
  loader.update({
    status: "active",
    stepIndex: 3,
    objective: { ...loc.BAIT_SHOP, dockside: { stage: "delivery", phase: "unloading", phaseStartedAt: now - UNLOAD_MS * 0.85 } },
  });
  loader.tick(0.05, delVan);
  expect(loader.group.visible).toBe(true);
  expect(loader.crate.parent).toBe(loader.worker.group);
  expect(loader.travis).toBe(carrier);
  expect(carrier.group.visible).toBe(true);
  expect(carrier.group.parent).toBe(loader.group);
  expect(Math.hypot(carrier.group.position.x-delVan.x,carrier.group.position.z-delVan.z)).toBeLessThan(1.5);
  expect(loader.deliveryBay.visible).toBe(true);
  expect(loader.crate.visible).toBe(true);

  // Mission completes -> worker carries crate back and places it on the pallet.
  loader.update({ status: "succeeded", objective: null });
  loader.tick(0.4, delVan);
  expect(loader.postDelivery).not.toBeNull();
  expect(loader.crate.visible).toBe(true);

  loader.tick(2.1, delVan);
  expect(loader.deliveredCrate.visible).toBe(true);
});

test("Dockside cargo doors open for the handoff and close on reset and completion", () => {
  const fixture = installNpcPixelCanvas(THREE);
  onTestFinished(() => fixture.restore());
  const now = 1_800_000_000_000;
  const clock = spyOn(Date, "now").mockReturnValue(now);
  onTestFinished(() => clock.mockRestore());
  const loader = new DocksideLoader(new THREE.Scene(), () => 0);
  const loc = docksideLocations(viceKeyMap);
  const van = { carId: "cargoVan", colorHex: 0x38adbc, bodyGroup: new THREE.Group(), x: loc.MARINA_LOAD.x, z: loc.MARINA_LOAD.z, heading: 0 };
  const state = (stage, phase, elapsed) => ({ status: "active", objective: {
    ...(stage === "load" ? loc.MARINA_LOAD : loc.BAIT_SHOP),
    dockside: { stage, phase, phaseStartedAt: now - elapsed },
  } });
  loader.update(state("load", "loading", LOAD_WALK_MS));
  loader.tick(0.5, van);
  expect(loader.vanDoors.open).toBe(1);
  expect(loader.vanDoors.parts.leaves.map(({ hinge }) => Math.sign(hinge.rotation.y))).toEqual([-1, 1]);
  loader.update(state("load", "waiting", 0));
  loader.tick(0.5, van);
  expect(loader.vanDoors.parts).toBeNull();
  loader.update(state("delivery", "unloading", UNLOAD_MS * 0.8));
  loader.tick(0.5, van);
  expect(loader.vanDoors.open).toBe(1);
  loader.update({ status: "succeeded" });
  loader.tick(0.5, van);
  expect(loader.vanDoors.parts).toBeNull();
  expect(van.bodyGroup.children).toHaveLength(0);
});
