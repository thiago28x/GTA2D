import { expect, mock, test } from "bun:test";
import { WalkCameraInput } from "../../game3d/camera-follow.js";
import * as THREE from "../../game3d/vendor/three.module.min.js";

mock.module("three", () => THREE);
const { CameraCollision } = await import("../../game3d/camera-collision.js");
const { PixelGameRenderer } = await import("../../game3d/renderer.js");
const point = (x, y, z) => new THREE.Vector3(x, y, z);

function block(x, y, z, width, height, depth) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth));
  mesh.position.set(x, y, z);
  return mesh;
}

function camera(...parts) {
  const building = new THREE.Group().add(...parts);
  return new CameraCollision({ cullables: [{ tier: "building", obj: building }] });
}

function follow(arm, z = 8, dt = 1 / 60) {
  const eye = point(0, 3, z), look = point(0, 1.5, -2);
  arm.resolve(point(0, 1, 0), eye, look, dt);
  return { eye, look };
}

test("the closest wall stops the camera on the first frame, even if the endpoint is past it", () => {
  const arm = camera(block(0, 2, 6, 8, 4, 1), block(0, 2, 4, 8, 4, 0.1));
  const { eye, look } = follow(arm);
  expect(eye.z).toBeLessThan(3.51);
  expect(eye.z).toBeGreaterThan(3.3);
  expect(look.z).toBeGreaterThan(-1);
  expect(follow(arm, 8, 0.5).eye.y).toBeGreaterThan(eye.y);
});

test("rotated, scaled building parts keep their clearance and height after batching", () => {
  const lot = new THREE.Group();
  lot.position.set(40, 3, -10);
  lot.rotation.y = Math.PI / 4;
  lot.scale.setScalar(2);
  lot.add(block(0, 1, 3, 8, 2, 1));
  const arm = camera(lot);
  lot.clear();
  const start = lot.localToWorld(point(0, 1, 0)), end = lot.localToWorld(point(0, 1, 5));
  const t = arm.cast(start, end, arm.grid.all);
  expect(t * 10).toBeCloseTo(5 - 0.45, 1);
  start.y = end.y = 8;
  expect(arm.cast(start, end, arm.grid.all)).toBe(1);
});

test("an open bay preserves normal framing and a grazing corner still triggers the sweep", () => {
  const pad = block(0, 1, 4, 12, 0.1, 6);
  pad.userData.groundPad = true;
  const arm = camera(pad, block(-3, 2, 4, 3, 4, 4), block(3, 2, 4, 3, 4, 4),
    block(0, 5, 4, 10, 0.2, 6));
  const { eye, look } = follow(arm);
  expect(eye.toArray()).toEqual([0, 3, 8]);
  expect(look.toArray()).toEqual([0, 1.5, -2]);
  arm.resolve(point(1.25, 1, 0), eye.set(1.25, 3, 8), look, 0.1);
  expect(eye.z).toBeLessThan(2);
});

test("a close wall folds the arm upward, with a second clearance check under a roof", () => {
  const wall = () => block(0, 2, 1.25, 8, 4, 1);
  const open = follow(camera(wall())).eye;
  expect(open.distanceTo(point(0, 1, 0))).toBeCloseTo(2.5);
  expect(open.z).toBeLessThan(0.31);
  const covered = follow(camera(wall(), block(0, 3.25, 0, 5, 0.2, 4))).eye;
  expect(covered.y).toBeLessThanOrEqual(2.7);
  expect(covered.z).toBeLessThan(0.31);
});

test("orbiting away restores distance gradually and independently of frame rate", () => {
  function recover(frames) {
    const arm = camera(block(0, 2, 3, 8, 4, 1));
    follow(arm);
    for (let i = 0; i < frames; i++) follow(arm, -8, 0.45 / frames);
    const fraction = arm.fraction;
    expect(fraction).toBeGreaterThan(0.5);
    expect(fraction).toBeLessThan(0.9);
    expect(follow(arm, -8, 5).eye.z).toBe(-8);
    return fraction;
  }
  expect(recover(15)).toBeCloseTo(recover(60), 8);
});

test("the camera looks along a low awning when there is no space above the player", () => {
  const arm = camera(block(0, 1.9, 1, 6, 0.1, 5));
  const { eye, look } = follow(arm);
  expect(eye.y).toBeLessThan(1.85);
  expect(eye.z).toBeCloseTo(2.5);
  expect(look.z).toBeLessThan(0);
});

test("a narrow doorway keeps the view facing out when neither arm fits", () => {
  const arm = camera(block(0, 1.9, 1, 6, 0.1, 5), block(0, 2, 1.25, 6, 4, 1));
  const { eye, look } = follow(arm);
  expect(eye.toArray()).toEqual([0, 1, 0]);
  expect(look.z).toBeLessThan(eye.z);
  expect(look.y).toBe(eye.y);
});

test("crossing the clearance margin never sends the camera through a wall or traps it facing away", () => {
  const arm = camera(block(0, 2, 1, 8, 4, 2));
  for (const gap of [0.46, 0.45, 0.44, 0.1]) {
    const start = point(0, 1, -gap);
    const into = arm.cast(start, point(0, 1, 6), arm.grid.all);
    expect(into).toBeGreaterThan(0);
    expect(into * (6 + gap)).toBeLessThan(gap);
    expect(arm.cast(start, point(0, 1, -6), arm.grid.all)).toBe(1);
  }
});

function chaseCamera() {
  // Exercise the real chase camera without creating a WebGL context.
  return Object.assign(Object.create(PixelGameRenderer.prototype), {
    canvas: { clientWidth: 1280, clientHeight: 720 },
    cameraCollision: camera(block(0, 3, 4, 10, 6, 1)),
    perspectiveCamera: new THREE.PerspectiveCamera(54, 16 / 9, 0.5, 500),
    orthoCamera: new THREE.OrthographicCamera(), overviewPan: { x: 0, z: 0 },
    mode: "thirdPerson", azimuth: 0, elevation: 0.3, zoom: 1, distance: 140,
    isOrbiting: true, shakeOffset: { offsetX: 0, offsetY: 0 },
    cameraSettings: { followSpeed: 2, drivingViewHeight: 10, walkingViewHeight: 6 },
    target: point(0, 1, 0), desiredTarget: point(0, 1, 0), lookTarget: point(0, 1, 0),
    _currentFov: 54, _currentSpeedFactor: 0, worldTime: 0.5,
    sunLight: new THREE.DirectionalLight(), _sunDirection: new THREE.Vector3(),
    _sunProjection: new THREE.Vector3(), postUniforms: {
      uSunScreenPosition: { value: new THREE.Vector2() }, uSunVisibility: {}, uAspect: {},
    },
  });
}

test("walking toward the camera turns the view behind the same held direction", () => {
  const renderer = chaseCamera();
  renderer.isOrbiting = false;
  renderer.cameraSettings.walkingTilt = 21;
  renderer.walkCameraInput = new WalkCameraInput();
  for (let i = 0; i < 300; i++) {
    const walk = renderer.walkCameraInput.resolve({ down: true }, renderer.azimuth);
    expect(walk.azimuth).toBeCloseTo(0, 6);
    renderer.updateCamera(0, 0, 1 / 60, 0, true, 0, 0, false, {
      moveHeading: walk.heading, moveSpeed: 5.6,
    });
  }
  expect(renderer.camera.position.z).toBeLessThan(0);
  expect(Math.cos(renderer.azimuth)).toBeCloseTo(-1, 3);
});

test("walking and driving use the arm while overview, interiors and cinematics reset it", () => {
  for (const walking of [true, false]) {
    for (const mode of ["overview", "interior", "cinematic"]) {
      const renderer = chaseCamera();
      renderer.updateCamera(0, 0, 0.1, 0, walking, 20);
      expect(renderer.camera.position.z).toBeLessThan(3.1);
      expect(renderer.cameraCollision.fraction).toBeLessThan(1);
      renderer.mode = mode === "overview" ? "overview" : "thirdPerson";
      renderer.interiorCamera = mode === "interior";
      renderer.updateCamera(0, 0, 0.1, 0, walking, 20, 0, mode === "cinematic");
      expect(renderer.cameraCollision.fraction).toBe(1);
      // Interiors have their own shorter framing. Compare each mode with
      // its unobstructed view instead of assuming a common minimum distance.
      const clear = chaseCamera();
      clear.cameraCollision = null;
      clear.updateCamera(0, 0, 0.1, 0, walking, 20);
      clear.mode = renderer.mode;
      clear.interiorCamera = renderer.interiorCamera;
      clear.updateCamera(0, 0, 0.1, 0, walking, 20, 0, mode === "cinematic");
      expect(renderer.camera.position.z).toBeCloseTo(clear.camera.position.z, 6);
      expect(renderer.azimuth).toBe(0);
      expect(renderer.elevation).toBe(0.3);
    }
  }
});

function streetCamera({ walking = false, bicycle = false, speed = 0 } = {}) {
  const renderer = chaseCamera();
  renderer.cameraCollision = null;
  renderer.cameraSettings = {};
  renderer.setCameraSettings();
  renderer.isOrbiting = false;
  for (let frame = 0; frame < 120; frame++) {
    renderer.updateCamera(0, 0, 1 / 60, Math.PI, walking, speed, 0, false, { isBicycle: bicycle });
  }
  renderer.camera.updateMatrixWorld();
  return renderer;
}

test("outdoor walking starts with close street framing and keeps wheel zoom separate from cars", () => {
  const renderer = streetCamera({ walking: true });
  let wheel;
  renderer.canvas.addEventListener = (name, handler) => {
    if (name === "wheel") wheel = handler;
  };
  renderer._setupPointerControls();
  const wheelChanges = [];
  renderer.onCameraDistanceChange = change => wheelChanges.push(change);
  function settle(walking, bicycle = false, speed = 0) {
    for (let i = 0; i < 120; i++) renderer.updateCamera(0, 0, 1 / 60, Math.PI, walking, speed, 0, false, { isBicycle: bicycle });
    renderer.camera.updateMatrixWorld();
    return renderer.camera;
  }
  const start = renderer.camera.position.clone();
  const head = point(0, 1.2, 0).project(renderer.camera).y;
  const feet = point(0, 0, 0).project(renderer.camera).y;
  expect(head).toBeLessThan(1);
  expect(feet).toBeGreaterThan(-1);
  expect((head - feet) / 2).toBeWithin(0.55, 0.65);
  wheel({ deltaY: 1, preventDefault() {} });
  expect(settle(true).position.z).toBeGreaterThan(start.z);
  wheel({ deltaY: -1, preventDefault() {} });
  wheel({ deltaY: -1, preventDefault() {} });
  const closer = settle(true).position.clone();
  expect(closer.z).toBeLessThan(start.z);
  expect(settle(false).position.z).toBeCloseTo(streetCamera().camera.position.z, 2);
  expect(settle(true).position.z).toBeCloseTo(closer.z, 2);
  const walkDistance = renderer.cameraSettings.walkingViewHeight;
  expect(wheelChanges.at(-1)).toEqual({ walkingViewHeight: walkDistance });
  settle(false);
  wheel({ deltaY: 1, preventDefault() {} });
  expect(renderer.cameraSettings.drivingViewHeight).toBeGreaterThan(7.5);
  expect(renderer.cameraSettings.walkingViewHeight).toBe(walkDistance);
  const carDistance = renderer.cameraSettings.drivingViewHeight;
  settle(false, true);
  wheel({ deltaY: 1, preventDefault() {} });
  expect(renderer.cameraSettings.bicycleViewHeight).toBeGreaterThan(5);
  expect(renderer.cameraSettings.drivingViewHeight).toBe(carDistance);
  for (let i = 0; i < 90; i++) wheel({ deltaY: 1, preventDefault() {} });
  expect(renderer.cameraSettings.bicycleViewHeight).toBe(14);
  settle(false);
  for (let i = 0; i < 90; i++) wheel({ deltaY: 1, preventDefault() {} });
  expect(renderer.cameraSettings.drivingViewHeight).toBe(14);
  expect(settle(false, false, 26).position.z).toBeLessThanOrEqual(14);
  settle(true);
  for (let i = 0; i < 90; i++) wheel({ deltaY: 1, preventDefault() {} });
  expect(renderer.cameraSettings.walkingViewHeight).toBe(8);
});

test("pedal bikes sit closer and lower than cars and the chase camera eases back at speed", () => {
  const bike = streetCamera({ bicycle: true });
  const car = streetCamera();
  expect(bike.camera.position.z).toBeLessThan(car.camera.position.z);
  expect(bike.camera.position.y).toBeLessThan(car.camera.position.y);
  for (const [renderer, rear] of [[bike, 1], [car, 2.2]]) {
    expect(point(0, 0, rear).project(renderer.camera).y).toBeGreaterThan(-1);
  }
  const parked = car.camera.position.z;
  car.updateCamera(0, 0, 1 / 60, Math.PI, false, 26);
  expect(car.camera.position.z).toBeGreaterThan(parked);
  expect(car.camera.position.z).toBeLessThan(streetCamera({ speed: 26 }).camera.position.z);
});

test("walking toward or away from the camera keeps the walker visible during motion", () => {
  for (const velocity of [-5.6, 5.6]) {
    const renderer = streetCamera({ walking: true });
    for (let frame = 1; frame <= 60; frame++) {
      const z = velocity * frame / 60;
      renderer.updateCamera(0, z, 1 / 60, 0, true);
      renderer.camera.updateMatrixWorld();
      const head = point(0, 1.2, z).project(renderer.camera).y;
      const feet = point(0, 0, z).project(renderer.camera).y;
      expect(feet).toBeGreaterThan(-1);
      expect(head).toBeLessThan(1);
      expect((head - feet) / 2).toBeWithin(0.55, 0.65);
    }
  }
});
