import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { GRAPHICS_SETTINGS_KEY, PIXEL_SCALE_SETTINGS_KEY, SHADOW_MODE_SETTINGS_KEY } from "../../game3d/graphics-quality.js";

mock.module("three", () => THREE);
const { createRenderSettings, normalizeCameraSettings } = await import("../../game3d/render-settings.js");

function fixture({ saved = {}, blocked = false, isTouchDevice = false, deviceMemory = 16, missionStudio = false, hostname = "turbovice.online" } = {}) {
  const controls = new Map(), values = new Map(Object.entries(saved)), calls = [];
  const storage = {
    getItem(key) { if (blocked) throw Error("blocked"); return values.get(key); },
    setItem(key, value) { if (blocked) throw Error("blocked"); values.set(key, value); },
  };
  const at = id => {
    if (!controls.has(id)) {
      const listeners = new Map();
      controls.set(id, {
        addEventListener(name, callback) {
          if (!listeners.has(name)) listeners.set(name, []);
          listeners.get(name).push(callback);
        },
        fire(name) { listeners.get(name)?.forEach(callback => callback()); },
        setAttribute(key, value) { this[key] = value; },
      });
    }
    return controls.get(id);
  };
  const renderer = {
    scene: {},
    setCameraSettings: value => calls.push(["camera", structuredClone(value)]),
    setDrawDistance: preset => calls.push(["distance", preset.id]),
    setGraphicsQuality: value => calls.push(["quality", value.shadows, value.id]),
    setPixelScale: value => calls.push(["pixels", value]),
  };
  let locale = "EN";
  const settings = createRenderSettings({ document: { getElementById: at },
    storage, isTouchDevice, deviceMemory, missionStudio, hostname, translate: text => locale + ":" + text });
  const bound = settings.bindRenderer(renderer, {
    setAnimatedPools: active => calls.push(["pool", active]),
    makeContactShadows: scene => {
      expect(scene).toBe(renderer.scene);
      calls.push(["create-contact"]);
      return { update: (...args) => calls.push(["contact", ...args]), hide: () => calls.push(["hide-contact"]),
        dispose: () => calls.push(["dispose-contact"]) };
    },
    hdCarsEnabled: () => true,
    setHdCarsEnabled: checked => calls.push(["hd", checked]),
  });
  const change = (id, property, value, event = "change") => { const el = at(id); el[property] = value; el.fire(event); };
  return { at, values, calls, settings, bound, change, renderer, locale: value => { locale = value; } };
}

test("saved camera values and controls agree with the real renderer bounds", () => {
  expect(normalizeCameraSettings({ followSpeed: Infinity, drivingTilt: -8, walkingViewHeight: 200,
    mobileAutoFollow: false, extra: "ignore" })).toEqual({
    followSpeed: 2.2, drivingViewHeight: 7.5, walkingViewHeight: 8, bicycleViewHeight: 5,
    drivingTilt: 8, walkingTilt: 10, mobileAutoFollow: false,
  });
  const f = fixture({ saved: { viceKeyCameraSettingsV2: '{"followSpeed":4.1,"walkingTilt":"9","mobileAutoFollow":false}' } });
  expect(f.calls[0]).toMatchObject(["camera", { followSpeed: 4.1, walkingTilt: 10, mobileAutoFollow: false }]);
  expect(f.at("cameraSpeedValue").value).toBe("4.1x");
  expect(f.at("mobileAutoFollow").checked).toBe(false);
  f.change("walkingCameraTilt", "value", "16", "input");
  f.change("mobileAutoFollow", "checked", true);
  expect(JSON.parse(f.values.get("viceKeyCameraSettingsV3"))).toMatchObject({ walkingTilt: 16, mobileAutoFollow: true });
  expect(f.at("walkingCameraTiltValue").value).toBe("16°");
});

test("saved camera distances, sliders and renderer wheel callbacks share production and localhost limits", () => {
  const saved = { viceKeyCameraSettingsV3: JSON.stringify({
    walkingViewHeight: 15, drivingViewHeight: 35, bicycleViewHeight: 28,
  }) };
  const prod = fixture({ saved });
  expect(prod.at("walkingCameraPosition").max).toBe("8");
  expect(prod.at("drivingCameraPosition").max).toBe("14");
  expect(prod.at("bicycleCameraPosition").max).toBe("14");
  expect(prod.at("walkingCameraPositionValue").value).toBe("8.0 m");
  expect(prod.at("drivingCameraPositionValue").value).toBe("14.0 m");
  prod.renderer.onCameraDistanceChange({ walkingViewHeight: 5.6 });
  expect(prod.at("walkingCameraPosition").value).toBe("5.6");
  expect(prod.at("walkingCameraPositionValue").value).toBe("5.6 m");
  expect(JSON.parse(prod.values.get("viceKeyCameraSettingsV3"))).toMatchObject({
    walkingViewHeight: 5.6, drivingViewHeight: 14, bicycleViewHeight: 14,
  });
  prod.change("drivingCameraPosition", "value", "9.5", "input");
  expect(prod.calls.at(-1)).toMatchObject(["camera", { walkingViewHeight: 5.6, drivingViewHeight: 9.5 }]);
  prod.renderer.onCameraDistanceChange({ drivingViewHeight: 45 });
  expect(prod.at("drivingCameraPositionValue").value).toBe("14.0 m");
  const local = fixture({ saved, hostname: "localhost" });
  expect(local.at("walkingCameraPosition").max).toBe("30");
  expect(local.at("drivingCameraPosition").max).toBe("50");
  expect(local.at("walkingCameraPositionValue").value).toBe("15.0 m");
  expect(local.at("drivingCameraPositionValue").value).toBe("35.0 m");
  local.renderer.onCameraDistanceChange({ walkingViewHeight: 55 });
  expect(local.at("walkingCameraPosition").value).toBe("30");
  local.change("drivingCameraPosition", "value", "44.5", "input");
  expect(JSON.parse(local.values.get("viceKeyCameraSettingsV3"))).toMatchObject({
    walkingViewHeight: 30, drivingViewHeight: 44.5, bicycleViewHeight: 28,
  });
  expect(normalizeCameraSettings({ walkingViewHeight: 99 }, "localhost.example.com").walkingViewHeight).toBe(8);
});

test("storage blocked does not stop local camera, pixel, graphics or culling controls", () => {
  const f = fixture({ blocked: true, isTouchDevice: true, deviceMemory: 4 });
  expect(f.settings.graphicsQuality.target).toBe(30);
  f.change("cameraSpeed", "value", "4.0", "input");
  f.change("pixelScale", "value", "1", "input");
  f.change("drawDistance", "value", "3", "input");
  f.change("graphicsQuality", "value", "balanced");
  expect(f.calls).toContainEqual(["camera", expect.objectContaining({ followSpeed: 4 })]);
  expect(f.calls).toContainEqual(["pixels", 1]);
  expect(f.at("pixelScale")["aria-valuetext"]).toBe("1 pixel");
  expect(f.settings.drawDistance.limit.id).toBe(3);
  expect(f.settings.graphicsQuality.limit.id).toBe("balanced");
  expect(f.values.size).toBe(0);
});

test("shadow resources and live copy follow manual profile, visibility, locale and disposal", () => {
  const f = fixture({ saved: { [SHADOW_MODE_SETTINGS_KEY]: "contact", [PIXEL_SCALE_SETTINGS_KEY]: "3" } });
  expect(f.settings.initialProfile.shadows).toBe(false);
  expect(f.at("pixelScaleValue").value).toBe("3 px");
  expect(f.calls.filter(c => c[0] === "create-contact")).toHaveLength(1);
  f.bound.updateContactShadows(false, "camera", "player");
  f.bound.updateContactShadows(true, "camera");
  f.change("shadowMode", "value", "sun");
  f.bound.updateContactShadows(false, "camera");
  f.locale("PT");
  f.bound.applyDrawDistance(f.settings.drawDistance.preset);
  f.bound.applyGraphicsQuality();
  expect(f.at("graphicsQualityLabel").textContent).toBe("PT:Graphics quality limit");
  expect(f.at("drawDistanceLabel").textContent).toBe("PT:Maximum draw distance");
  expect(f.at("currentDrawDistanceLabel").textContent).toBe("PT:Current draw distance");
  expect(f.calls.filter(c => c[0] === "contact")).toEqual([["contact", "camera", "player"]]);
  expect(f.calls).toContainEqual(["hide-contact"]);
  expect(f.values.get(SHADOW_MODE_SETTINGS_KEY)).toBe("sun");
  f.bound.dispose();
  f.bound.dispose();
  expect(f.calls.filter(c => c[0] === "dispose-contact")).toHaveLength(1);
});

test("automatic rendering never persists a degraded limit or trains from menu frames", () => {
  const f = fixture({ saved: {
    [GRAPHICS_SETTINGS_KEY]: '{"limit":"balanced","auto":true,"target":60}', viceKeyDrawDistanceV1: "4",
  }});
  for (let i = 0; i < 25; i++) f.bound.sample({ fps: 18, elapsedMs: 500, longFrameRatio: .75, playing: false });
  expect(f.settings.drawDistance.preset.id).toBe(4);
  expect(f.settings.graphicsQuality.profile.id).toBe("balanced");
  for (let i = 0; i < 25; i++) {
    f.bound.sample({ fps: 18, elapsedMs: 500, longFrameRatio: .75, playing: true });
    f.settings.drawDistance.advanceHaze(.5);
  }
  expect(f.settings.drawDistance.preset.id).toBeLessThan(4);
  f.bound.applyDrawDistance(f.settings.drawDistance.preset);
  expect(f.at("drawDistanceValue").value).toBe("265 m");
  expect(f.at("autoDistanceStatus").hidden).toBe(false);
  expect(f.at("currentDrawDistanceValue").value).toBe(`${f.settings.drawDistance.preset.buildingDist} m`);
  expect(f.values.get("viceKeyDrawDistanceV1")).toBe("4");
  expect(JSON.parse(f.values.get(GRAPHICS_SETTINGS_KEY)).limit).toBe("balanced");
  f.change("autoDrawDistance", "checked", false);
  expect(f.at("autoDistanceStatus").hidden).toBe(true);
  expect(f.at("drawDistanceLabel").textContent).toBe("EN:Draw distance");
  f.change("autoGraphicsQuality", "checked", false);
  expect(f.at("graphicsFrameTarget").disabled).toBe(true);
  expect(f.settings.drawDistance.preset.id).toBe(4);
});


test("Mission Studio Fast and Full never persist or change the real game's graphics settings", () => {
  const saved = { [PIXEL_SCALE_SETTINGS_KEY]:"1", [SHADOW_MODE_SETTINGS_KEY]:"sun",
    [GRAPHICS_SETTINGS_KEY]:'{"limit":"high","auto":true,"target":30}',
    viceKeyDrawDistanceV1:"3", viceKeyAutoDrawDistanceV1:"true" };
  const f=fixture({saved,missionStudio:true});
  expect(f.settings.graphicsQuality.limit.id).toBe("low");
  expect(f.settings.graphicsQuality.auto).toBe(false);
  expect(f.settings.drawDistance.limit.id).toBe(0);
  expect(f.at("pixelScaleValue").value).toBe("3 px");
  f.bound.setMissionStudioFast(false);
  expect(f.settings.graphicsQuality.limit.id).toBe("balanced");
  expect(f.settings.drawDistance.limit.id).toBe(2);
  expect(f.at("pixelScaleValue").value).toBe("2 px");
  f.bound.setMissionStudioFast(true);
  expect(f.settings.graphicsQuality.limit.id).toBe("low");
  expect(f.settings.drawDistance.limit.id).toBe(0);
  expect(f.at("pixelScaleValue").value).toBe("3 px");
  f.change("pixelScale","value","2","input");
  expect(Object.fromEntries(f.values)).toEqual(saved);
});

test("fresh profiles open with a wider walking camera and keep saved zoom choices", () => {
  for (const isTouchDevice of [false, true]) {
    const f = fixture({ isTouchDevice });
    expect(f.calls[0][1]).toMatchObject({ walkingViewHeight: 6.2, walkingTilt: 10, drivingViewHeight: 7.5, bicycleViewHeight: 5 });
    expect(f.at("walkingCameraPositionValue").value).toBe("6.2 m");
    f.renderer.onCameraDistanceChange({ walkingViewHeight: 3.2 });
    expect(fixture({ saved: Object.fromEntries(f.values), isTouchDevice }).calls[0][1].walkingViewHeight).toBe(3.2);
  }
});

test("old camera defaults upgrade without overriding customized fields or new saves", () => {
  const saved = { viceKeyCameraSettingsV2: JSON.stringify({
    walkingViewHeight: 6.2, walkingTilt: 21, drivingViewHeight: 12, drivingTilt: 18, mobileAutoFollow: false,
  }) };
  const f = fixture({ saved });
  expect(f.calls[0][1]).toMatchObject({
    walkingViewHeight: 6.2, walkingTilt: 10, drivingViewHeight: 12, drivingTilt: 13, mobileAutoFollow: false,
  });
  f.change("walkingCameraPosition", "value", "6.2", "input");
  const reload = fixture({ saved: Object.fromEntries(f.values) });
  expect(reload.calls[0][1].walkingViewHeight).toBe(6.2);
});

test("night reflections apply live, persist off and respect conservative defaults", () => {
  const bind = f => {
    const levels = [];
    f.settings.bindReflections(level => levels.push(level));
    return levels;
  };
  const desktop = fixture();
  const levels = bind(desktop);
  desktop.change("nightReflections", "value", "42", "input");
  expect(levels.at(-1)).toBe(.42);
  expect(desktop.at("nightReflectionsValue").textContent).toBe("42%");
  desktop.change("nightReflections", "value", "0", "input");
  expect(bind(fixture({ saved: Object.fromEntries(desktop.values) }))).toEqual([0]);
  expect(bind(fixture({ isTouchDevice: true, blocked: true }))).toEqual([0]);
});
