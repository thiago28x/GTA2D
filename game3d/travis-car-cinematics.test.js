import { expect, mock, test } from "bun:test";
import * as THREE from "./vendor/three.module.min.js";

mock.module("three", () => THREE);
const { createTravisCarCinematics, sprayDoorOpenFraction, travisBoardingPose, travisSeatPoint } = await import("./travis-car-cinematics.js");

test("the garage opens, closes for paint, then opens again without teleporting the door", () => {
  for (const [phase, begin, end] of [["spray_enter", 0, 1], ["spray_closed", 1, 0], ["spray_exit", 0, 1]]) {
    expect(sprayDoorOpenFraction(phase, 0)).toBe(begin);
    expect(sprayDoorOpenFraction(phase, .12)).toBeGreaterThan(0);
    expect(sprayDoorOpenFraction(phase, .12)).toBeLessThan(1);
    expect(sprayDoorOpenFraction(phase, 1)).toBe(end);
  }
  expect(sprayDoorOpenFraction("travis_enter", 1)).toBe(0);
});

test("Travis walks to the actual left door, then moves into the driver seat on rotated cars", () => {
  const car = { x: 20, z: 30, heading: Math.PI * .5 };
  const start = travisSeatPoint(car, 2.9, -.65);
  const door = travisBoardingPose(car, start, .72);
  const seat = travisBoardingPose(car, start, 1);
  expect(door.x).toBeCloseTo(20.12);
  expect(door.z).toBeCloseTo(28.82);
  expect(door.enter).toBe(0);
  expect(seat.x).toBeCloseTo(20.08);
  expect(seat.z).toBeCloseTo(29.64);
  expect(seat.enter).toBe(1);
  expect(travisBoardingPose(car, start, 0)).toMatchObject(start);
});


// Validate integration with actual THREE transforms and only stub DOM/presentation actors.
test("the same authoritative car survives the scene and the shutter moves after static transforms were frozen", () => {
  const previousDocument = globalThis.document;
  const classes = new Set();
  const el = (tag) => ({
    tagName: tag.toUpperCase(), children: [], hidden: false, style: {},
    classList: {
      contains: (k) => classes.has(k),
      add: (...keys) => keys.forEach((k) => classes.add(k)),
      remove: (k) => classes.delete(k),
    },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute() {}, remove() {}, addEventListener() {},
  });
  globalThis.document = { createElement: el, body: el("body") };
  try {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    const garage = new THREE.Group(), door = new THREE.Group(), panel = new THREE.Group();
    garage.userData.stableId = "test-garage";
    door.name = "sprayRollupDoor";
    door.userData.openOffsetY = 3.35;
    garage.add(door);
    door.add(panel);
    scene.add(garage);
    scene.updateMatrixWorld(true);
    garage.traverse((node) => { node.matrixAutoUpdate = node.matrixWorldAutoUpdate = false; });
    const car = { group: new THREE.Group(), colorHex: 0xffbd33, netId: 4 };
    scene.add(car.group);
    const renderer = { scene, camera, mode: "thirdPerson", setMode() {} };
    const control = createTravisCarCinematics({
      renderer, getVehicle: (id) => id === car.netId ? car : null, ground: () => 0,
      buildActor: () => ({ group: new THREE.Group(), setPose() {}, dispose() {} }),
    });
    const phase = (value, startedAt) => ({ travisScene: {
      phase: value, startedAt, durationMs: 1000, vehicleId: 4, garageId: "test-garage", x: 0, z: 0, heading: 0,
    } });
    control.update(0, phase("spray_enter", 0));
    control.update(500, phase("spray_enter", 0));
    scene.updateMatrixWorld(true);
    expect(panel.matrixWorld.elements[13]).toBeCloseTo(3.35);
    expect(control.playing).toBe(true);
    control.update(600, phase("spray_closed", 600));
    control.update(1000, phase("spray_closed", 600));
    scene.updateMatrixWorld(true);
    expect(panel.matrixWorld.elements[13]).toBeCloseTo(0);
    // Only the authoritative simulation can replace paint or move this group.
    expect(car.colorHex).toBe(0xffbd33);
    expect(car.group.position.toArray()).toEqual([0, 0, 0]);
    control.update(1100, phase("spray_exit", 1100));
    control.update(1500, phase("spray_exit", 1100));
    scene.updateMatrixWorld(true);
    expect(panel.matrixWorld.elements[13]).toBeCloseTo(3.35);
    control.update(1600, {});
    expect(control.playing).toBe(false);
    expect(door.position.y).toBe(0);
    control.update(1700, phase("travis_enter", 1700));
    expect(control.hidesTravis).toBe(true);
    control.update(1800, { storyReaction: {
      id: "luana-response", line: "Fine. I saw nothing.",
      speaker: { npcId: "luana-caminos", name: "Luana Carrera", portrait: "/luana-test.png" },
    } });
    const reactionCard = document.body.children[1].children[0];
    expect(reactionCard.children[0].children[0].src).toBe("/luana-test.png");
    expect(reactionCard.children[1].children[0].textContent).toBe("LUANA");
    expect(reactionCard.children[1].children[1].textContent).toBe("Fine. I saw nothing.");
    control.update(1900,{storyReaction:{id:"venue:receipt",line:"One action, one box."}});
    expect(document.body.children[1].hidden).toBe(true);

    expect(scene.children).toHaveLength(2);
    control.dispose();
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test("Travis is never rendered inside an enclosed car during boarding or departure, only in open-top vehicles", () => {
  const previousDocument = globalThis.document;
  const classes = new Set();
  const el = (tag) => ({
    tagName: tag.toUpperCase(), children: [], hidden: false, style: {},
    classList: {
      contains: (k) => classes.has(k),
      add: (...keys) => keys.forEach((k) => classes.add(k)),
      remove: (k) => classes.delete(k),
    },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    setAttribute() {}, remove() {}, addEventListener() {},
  });
  globalThis.document = { createElement: el, body: el("body") };
  try {
    const runWithCar = (carId) => {
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
      const car = { group: new THREE.Group(), netId: 7, carId };
      scene.add(car.group);
      let actorGroup = null;
      const control = createTravisCarCinematics({
        renderer: { scene, camera, mode: "thirdPerson", setMode() {} },
        getVehicle: (id) => id === car.netId ? car : null,
        ground: () => 0,
        buildActor: () => {
          actorGroup = new THREE.Group();
          return { group: actorGroup, setPose() {}, dispose() {} };
        },
      });
      const phase = (value, startedAt) => ({ travisScene: {
        phase: value, startedAt, durationMs: 1000, vehicleId: 7, x: 0, z: 0, heading: 0,
      } });
      // Start phase at t=0, then check walking (t=500 -> enter=0) and stepping inside (t=900 -> enter>0.5)
      control.update(0, phase("travis_enter", 0));
      control.update(500, phase("travis_enter", 0));
      const walkingVisible = actorGroup.visible;
      control.update(900, phase("travis_enter", 0));
      const enteringVisible = actorGroup.visible;
      // Driving away
      control.update(1200, phase("travis_depart", 1000));
      const departVisible = actorGroup.visible;
      control.dispose();
      return { walkingVisible, enteringVisible, departVisible };
    };

    expect(runWithCar("elCamino")).toEqual({
      walkingVisible: true,
      enteringVisible: false,
      departVisible: false,
    });
    expect(runWithCar("sandBuggy")).toEqual({
      walkingVisible: true,
      enteringVisible: true,
      departVisible: true,
    });
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
