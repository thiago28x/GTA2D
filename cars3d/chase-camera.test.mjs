import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createChaseCameraRig,
  DEFAULT_CAMERA_SETTINGS,
  loadCameraSettings,
  normalizeCameraSettings,
} from "./chase-camera.js";

const settings = (over = {}) => ({ ...DEFAULT_CAMERA_SETTINGS, ...over });
const car = (over = {}) => ({
  x: 10, z: 4, heading: 0, groundY: 0, altitude: 0, speed: 12, ...over,
});

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const viewYaw = (pose) =>
  Math.atan2(pose.lookAt.x - pose.position.x, pose.lookAt.z - pose.position.z);

test("legacy defaults upgrade to calmer values, custom choices and bounds survive", () => {
  assert.deepEqual(normalizeCameraSettings({}), DEFAULT_CAMERA_SETTINGS);
  assert.deepEqual(
    normalizeCameraSettings({ follow: true, distance: 5.5, tilt: 2, speed: 3, lead: 4, fov: 60 }),
    DEFAULT_CAMERA_SETTINGS,
  );
  const custom = normalizeCameraSettings({ distance: 9, tilt: 4, speed: 1, lead: 2, fov: 48, follow: false });
  assert.equal(custom.distance, 9);
  assert.equal(custom.fov, 48);
  assert.equal(custom.follow, false);
  const clamped = normalizeCameraSettings({ distance: -3, tilt: 99, speed: "bad", fov: 200 });
  assert.equal(clamped.distance, 0);
  assert.equal(clamped.tilt, 15);
  assert.equal(clamped.speed, DEFAULT_CAMERA_SETTINGS.speed);
  assert.equal(clamped.fov, 120);
  const store = new Map([["cars3d.camera.v3", JSON.stringify({ distance: 5.5, tilt: 2 })]]);
  assert.equal(loadCameraSettings({ getItem: (k) => store.get(k) ?? null }).distance, DEFAULT_CAMERA_SETTINGS.distance);
});

test("turns cap yaw rate and acceleration, then settle on the new heading", () => {
  const rig = createChaseCameraRig();
  const c = car({ heading: 0 });
  let prevRate = 0, prevYaw = 0;
  for (let i = 0; i < 180; i++) {
    c.heading = i < 30 ? wrap(c.heading + 2.4 * 0.016) : c.heading;
    const pose = rig.step(c, settings(), 0.016);
    assert(Math.abs(pose.yawRate) <= 1.6, `yaw rate ${pose.yawRate}`);
    assert(Math.abs(pose.yawRate - prevRate) <= 3.2 * 0.016 + 1e-6, "yaw acceleration");
    const yaw = viewYaw(pose);
    if (i > 0) assert(Math.abs(wrap(yaw - prevYaw)) <= 1.6 * 0.016 + 1e-6, "view yaw jump");
    prevRate = pose.yawRate;
    prevYaw = yaw;
  }
  assert(Math.abs(wrap(rig.heading - c.heading)) < 0.01, "camera heading settles");
});

test("view line passes through the car along the damped heading at every frame", () => {
  const rig = createChaseCameraRig();
  const c = car();
  for (let i = 0; i < 120; i++) {
    c.heading = wrap(c.heading + (i < 50 ? 2.8 : -1.4) * 0.016);
    c.x += Math.sin(c.heading) * c.speed * 0.016;
    c.z += Math.cos(c.heading) * c.speed * 0.016;
    const pose = rig.step(c, settings(), 0.016);
    assert(Math.abs(wrap(viewYaw(pose) - pose.heading)) < 1e-6, "no counter-swing");
    const span = settings().distance + settings().lead;
    const t = settings().distance / span;
    const lineX = pose.position.x + (pose.lookAt.x - pose.position.x) * t;
    const lineZ = pose.position.z + (pose.lookAt.z - pose.position.z) * t;
    assert(Math.hypot(lineX - c.x, lineZ - c.z) < 1e-6, "car stays centred");
    assert(Math.abs(Math.hypot(c.x - pose.position.x, c.z - pose.position.z) - settings().distance) < 1e-6);
    assert.equal(pose.fov, settings().fov);
  }
});

test("height steps are damped, and reset snaps to a new car without spinning", () => {
  const rig = createChaseCameraRig();
  const c = car({ altitude: 0 });
  const first = rig.step(c, settings(), 0.016);
  c.altitude = 8;
  const afterStep = rig.step(c, settings(), 0.016);
  assert(Math.abs(afterStep.position.y - first.position.y) < 0.6, "no vertical jolt");
  let prev = afterStep.position.y;
  for (let i = 0; i < 120; i++) {
    const y = rig.step(c, settings(), 0.016).position.y;
    assert(y >= prev - 1e-6, "height rises smoothly");
    prev = y;
  }
  assert(Math.abs(prev - (8 + settings().tilt)) < 0.05, "height catches up");

  const other = car({ x: -40, z: 80, heading: 2.5 });
  rig.reset();
  const snap = rig.step(other, settings(), 0.016);
  assert.equal(snap.heading, 2.5);
  assert.equal(snap.yawRate, 0);
  assert(Math.abs(wrap(viewYaw(snap) - 2.5)) < 1e-6);
  assert(Math.hypot(snap.position.x - (other.x - Math.sin(2.5) * settings().distance),
    snap.position.z - (other.z - Math.cos(2.5) * settings().distance)) < 1e-6);

  other.heading = -1.2;
  other.polyRevision = 1;
  const afterReset = rig.step(other, settings(), 0.016);
  assert.equal(afterReset.heading, -1.2);
  assert.equal(afterReset.yawRate, 0);
});
