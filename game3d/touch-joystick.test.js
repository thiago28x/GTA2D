import { describe, expect, test } from "bun:test";
import { createTouchPedals, sampleTouchPedals, sampleTouchStick, touchDriveInput,
  touchLegacyInput, touchWalkInput, usesTouchRoadControls } from "./touch-joystick.js";
import { getCameraRelativeMoveDir, stepPlayerOnFoot } from "../shared/player-physics.js";
import { stepVehicle } from "../shared/vehicle-physics.js";
import { getVehicleSpec } from "../shared/vehicle-catalog.js";
import { sanitizeInput, hasSafeMovementScalars } from "../shared/protocol.js";
import { moveInside } from "../shared/interior-service.js";
import { mountMobileDrivingSliders, readMobileDriving } from "./mobile-drive-settings.js";
import { NET_STATE, NetClient } from "./net.js";

const car = () => ({ x: 0, z: 0, heading: 0, speed: 0 });
const person = () => ({ x: 0, z: 0, heading: 0, speed: 0, vx: 0, vz: 0, animPhase: 0 });
const hatch = getVehicleSpec("redHatchback");

describe("mobile thumb controls", () => {
  test("radial walking has a dead zone and no automatic sprint even at full travel", () => {
    const light = sampleTouchStick(12, -12, 40), full = sampleTouchStick(60, -60, 40);
    expect(sampleTouchStick(2, -3, 40)).toMatchObject({ moveX: 0, moveY: 0 });
    expect(light.moveX).toBe(light.moveY);
    expect(Math.hypot(light.moveX, light.moveY)).toBeGreaterThan(0.2);
    expect(Math.hypot(light.moveX, light.moveY)).toBeLessThan(0.4);
    expect(Math.hypot(full.moveX, full.moveY)).toBeCloseTo(1);
    expect(touchWalkInput({}, full).sprint).toBe(false);
    expect(touchWalkInput({}, light, true).sprint).toBe(true);
    expect(getCameraRelativeMoveDir({ up: true }, 0)).toEqual({ x: 0, z: -1, moving: true });
  });

  test("same diagonal and light walking speed in client, server and interior packets", () => {
    const touch = touchWalkInput({}, sampleTouchStick(13, -14, 40));
    const wire = sanitizeInput({ ...touch, dt: 0.05, azimuth: 0 });
    expect(wire).toMatchObject({ moveX: touch.moveX, moveY: touch.moveY });
    const local = person(), server = person(), indoor = { position: person(), obstacles: [],
      visitId: "test", credit: 1, lastMove: 0 };
    const steps = Array.from({length: 16}, () => [0.05, 0, 9, touch.moveX, touch.moveY]);
    for (const _ of steps) {
      stepPlayerOnFoot(local, touch, 0.05, { azimuth: 0, interior: true });
      stepPlayerOnFoot(server, wire, 0.05, { azimuth: 0, interior: true });
    }
    expect(moveInside(indoor, { visitId: "test", steps }, 2000)).toBe(true);
    expect(local).toEqual(server);
    expect(local).toEqual(indoor.position);
    expect(local.speed).toBeGreaterThan(0.9);
    expect(local.speed).toBeLessThan(2.4);
    expect(local.animState).toBe("walk");
    expect(moveInside(indoor, { visitId: "test", steps: [[0.05, 0, 9, 2, 0]] }, 2100)).toBe(false);
    expect(hasSafeMovementScalars({ moveX: [] })).toBe(false);
    expect(sanitizeInput({ moveX: 40, moveY: -40 })).toMatchObject({ moveX: 1, moveY: -1 });
  });

  test("horizontal steering is independent of vertical finger drift and pedals", () => {
    const steer = sampleTouchStick(30, -2, 40, true);
    expect(steer).toEqual(sampleTouchStick(30, -200, 40, true));
    expect(steer.dy).toBe(0);
    expect(sampleTouchStick(5, 80, 40, true).steer).toBe(0);
    const pedals = createTouchPedals();
    expect(touchDriveInput({}, steer, pedals, 0, 0.05, 0, { steering: 100 })).toMatchObject({ steer: steer.steer, throttle: 0 });
    pedals.gas = true;
    expect(touchDriveInput({}, steer, pedals, 0, 0.05, 0, { steering: 100 })).toMatchObject({ steer: steer.steer, throttle: 0.23 });
  });

  test("gentle thumb corrections and speed-sensitive steering leave tight turns available at a crawl", () => {
    const input = {}, pedals = createTouchPedals();
    const quarter = sampleTouchStick(10, 0, 40, true);
    const full = sampleTouchStick(40, 0, 40, true);
    const steer = (stick, speed) => touchDriveInput(input, stick, pedals, speed, 0.05, 0, { steering: 100 }).steer;
    expect(Math.abs(quarter.steer)).toBeLessThan(0.01);
    expect(Math.abs(steer(quarter, 11))).toBeLessThan(0.003);
    expect(steer(full, 3)).toBe(-1);
    expect(steer(full, 7)).toBeCloseTo(-0.64);
    expect(steer(full, 11)).toBeCloseTo(-0.28);
    expect(steer(full, -3)).toBe(-1);
    expect(steer(null, 11)).toBe(0);
    expect(touchDriveInput(input, null, pedals, 12, 0.05, 0.075).steer).toBe(0.075);
  });

  test("accelerator starts soft then ramps up, brake stops without drifting and only then reverses", () => {
    const p = createTouchPedals(), s = car(), dt = 0.05;
    p.gas = true;
    for (let i = 0; i < 6; i++) stepVehicle(s, touchDriveInput({}, null, p, s.speed, dt), dt, [], hatch);
    expect(s.speed).toBeGreaterThan(0.25);
    expect(s.speed).toBeLessThan(0.6);
    for (let i = 0; i < 24; i++) stepVehicle(s, touchDriveInput({}, null, p, s.speed, dt), dt, [], hatch);
    expect(s.speed).toBeGreaterThan(3);
    expect(s.speed).toBeLessThan(6);
    p.brake = true; // beats the accelerator
    while (s.speed > 0) {
      const input = touchDriveInput({}, null, p, s.speed, dt);
      expect(input).toMatchObject({ throttle: 0, serviceBrake: true });
      expect(input.brake).not.toBe(true);
      stepVehicle(s, sanitizeInput({ ...input, dt }), dt, [], hatch);
      expect(s.speed).toBeGreaterThanOrEqual(0);
    }
    for (let i = 0; i < 4; i++) expect(sampleTouchPedals(p, 0, dt)).toEqual({ throttle: 0, serviceBrake: true });
    const reverse = touchDriveInput({}, null, p, 0, dt);
    expect(reverse.throttle).toBeLessThan(0);
    stepVehicle(s, reverse, dt, [], hatch);
    expect(s.speed).toBeLessThan(0);
    p.brake = false;
    expect(touchDriveInput({}, null, p, s.speed, dt)).toMatchObject({ throttle: 0, serviceBrake: true });
    p.gas = false;
    expect(touchDriveInput({}, null, p, 0, dt)).toMatchObject({ throttle: 0, serviceBrake: false });
  });

  test("forward acceleration is adjustable without changing eventual top speed, brake or reverse", () => {
    const dt = 0.05;
    const run = acceleration => {
      const s = car(), server = car(), p = createTouchPedals();
      p.gas = true;
      let launch;
      for (let i = 0; i < 1000; i++) {
        const input = touchDriveInput({}, null, p, s.speed, dt, 0, { acceleration });
        stepVehicle(s, input, dt, [], hatch);
        stepVehicle(server, sanitizeInput({ ...input, dt }), dt, [], hatch);
        if (i === 5) launch = s.speed;
      }
      expect(server).toEqual(s);
      expect(s.speed).toBeCloseTo(hatch.maxSpeed);
      return launch;
    };
    const soft = run(10), normal = run(50), old = run(100), fast = run(200);
    expect(soft / old).toBeCloseTo(0.1, 2);
    expect(normal / old).toBeCloseTo(0.5, 2);
    expect(fast / old).toBeCloseTo(2, 2);
    for (const input of [{ throttle: 0, serviceBrake: true }, { throttle: -0.4 }]) {
      const a = { ...car(), speed: input.serviceBrake ? 9 : 0 }, b = { ...a };
      stepVehicle(a, { ...input, mobileAccelScale: 0.25 }, dt, [], hatch);
      stepVehicle(b, { ...input, mobileAccelScale: 1 }, dt, [], hatch);
      expect(a).toEqual(b);
    }
    expect(sanitizeInput({ throttle: 1, steer: 0, mobileAccelScale: 40 }).mobileAccelScale).toBe(2);
    expect(sanitizeInput({ throttle: 1, steer: 0, mobileAccelScale: 0 }).mobileAccelScale).toBe(0.1);
    expect(sanitizeInput({ up: true, mobileAccelScale: 0.25 }).mobileAccelScale).toBeUndefined();
    expect(hasSafeMovementScalars({ mobileAccelScale: [] })).toBe(false);
  });

  test("mobile steering setting changes thumb steering without multiplying road assist", () => {
    const stick = sampleTouchStick(25, 0, 40, true);
    const low = touchDriveInput({}, stick, createTouchPedals(), 8, 0.05, 0, { steering: 10 });
    const high = touchDriveInput({}, stick, createTouchPedals(), 8, 0.05, 0, { steering: 300 });
    expect(Math.abs(low.steer)).toBeLessThan(Math.abs(high.steer));
    expect(touchDriveInput({}, null, createTouchPedals(), 8, 0.05, 0.05, { steering: 300 }).steer).toBe(0.05);
    expect(touchDriveInput({}, sampleTouchStick(40, 0, 40, true), createTouchPedals(), 3, 0.05, 0, { steering: 300 }).steer).toBe(-1);
  });

  test("online inputs preserve the slider value and do not blend across setting changes", () => {
    const messages = [];
    const client = new NetClient({ wsUrl: "ws://127.0.0.1" });
    client.ws = { readyState: 1, send: text => messages.push(JSON.parse(text)) };
    client.state = NET_STATE.ONLINE;
    const input = { throttle: 0.5, steer: 0, mobileAccelScale: 0.5 };
    client.recordInput(input, 0, 0.02);
    expect(messages).toHaveLength(0);
    client.recordInput({ ...input, mobileAccelScale: 0.75 }, 0, 0.05);
    expect(messages.map(msg => sanitizeInput(msg).mobileAccelScale)).toEqual([0.5, 0.75]);
    expect(client.pendingInputs.map(input => input.mobileAccelScale)).toEqual([0.5, 0.75]);
  });

  test("slider settings migrate legacy Road Assist, persist and reset to defaults", () => {
    const elements = new Map();
    const panel = { querySelector(id) {
      if (!elements.has(id)) elements.set(id, { addEventListener(event, call) { this[event] = call; } });
      return elements.get(id);
    } };
    const backing = new Map([["turboViceRoadAssistV1", "off"]]);
    const storage = { getItem: key => backing.get(key) ?? null, setItem: (key, value) => backing.set(key, value) };
    const values = mountMobileDrivingSliders(panel, storage);
    expect(values).toEqual({ steering: 240, acceleration: 35, roadAssist: 0 });
    const slider = panel.querySelector("#mobileAccelerationResponse");
    expect(slider.value).toBe("35");
    slider.valueAsNumber = 42;
    slider.input();
    expect(values.acceleration).toBe(40);
    expect(panel.querySelector("#mobileAccelerationResponseValue").value).toBe("40%");
    expect(readMobileDriving(storage)).toEqual({ steering: 240, acceleration: 40, roadAssist: 0 });
    const assist = panel.querySelector("#mobileRoadAssistStrength");
    expect(assist.value).toBe("0");
    expect(assist.max).toBe("100");
    assist.valueAsNumber = 80;
    assist.input();
    expect(readMobileDriving(storage).roadAssist).toBe(80);
    backing.set("turboVice.mobileDriving.v1", JSON.stringify({ roadAssist: 200, acceleration: 40 }));
    expect(readMobileDriving(storage)).toEqual({ steering: 240, acceleration: 40, roadAssist: 100 });
    panel.querySelector("#resetMobileDrivingTuning").click();
    expect(readMobileDriving(storage)).toEqual({ steering: 240, acceleration: 35, roadAssist: 100 });
    expect(backing.get("turboViceRoadAssistV1")).toBe("off");
  });

  test("physical keyboard falls through; water and air retain the old stick mapping", () => {
    const keyboard = {up: true, right: true, brake: true};
    expect(touchDriveInput(keyboard, null, createTouchPedals(), 10, 0.05)).toBe(keyboard);
    for (const spec of [{ category: "aircraft" }, { category: "watercraft" }, { flight: "amphibian" }]) {
      expect(usesTouchRoadControls(spec)).toBe(false);
    }
    expect(usesTouchRoadControls(hatch)).toBe(true);
    expect(touchLegacyInput({}, sampleTouchStick(36, -15, 40))).toEqual({ up: true, down: false, left: false, right: true });
  });
});

test("stock Jeep leaves room to steer on launch and still pulls past traffic at 35%", () => {
  const jeep = getVehicleSpec("offroadJeep"), s = car(), p = { ...createTouchPedals(), gas: true };
  for (let i = 1; i <= 160; i++) {
    stepVehicle(s, touchDriveInput({}, null, p, s.speed, 0.05), 0.05, [], jeep);
    if (i === 40) expect(s.speed).toBeLessThan(6);
    if (i === 80) expect(s.speed).toBeLessThan(12);
  }
  expect(s.speed).toBeGreaterThan(jeep.trafficCruiseSpeed + 5);
  expect(jeep.maxSpeed).toBeLessThan(getVehicleSpec("blueSportGT").maxSpeed * 0.75);
});
