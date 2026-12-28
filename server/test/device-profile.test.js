import { describe, expect, test } from "bun:test";
import { cleanDeviceProfile, devicePerfTier, deviceProfileKey } from "../../shared/device-profile.js";
import { memoryDeviceMethods } from "../db/device-store.js";

describe("device profile", () => {
  test("cheap Samsung buckets potato, new iPhone flagship", () => {
    const cheap = cleanDeviceProfile({
      model: "SM-A145M", platform: "Android", deviceType: "mobile",
      gpu: "ANGLE (ARM, Mali-G57 MC2, OpenGL ES 3.2)", deviceMemoryGb: 2,
      cpuCores: 8, screenWidth: 1080, screenHeight: 2408, devicePixelRatio: 2.75,
      touch: true, avgFps: 21, qualityTier: "low", pixelScale: 3,
    });
    expect(devicePerfTier(cheap)).toBe("potato");
    const iphone = cleanDeviceProfile({
      model: null, platform: "iOS", deviceType: "mobile",
      gpu: "Apple A17 Pro GPU", deviceMemoryGb: null, avgFps: 60, qualityTier: "balanced",
    });
    expect(devicePerfTier(iphone)).toBe("flagship");
  });

  test("cleaning drops junk and clamps ranges", () => {
    const p = cleanDeviceProfile({
      model: "  SM-S928B  ", deviceMemoryGb: 999, cpuCores: -3,
      avgFps: "fast", touch: "yes", deviceType: "fridge",
    });
    expect(p.model).toBe("SM-S928B");
    expect(p.deviceMemoryGb).toBeNull();
    expect(p.cpuCores).toBeNull();
    expect(p.avgFps).toBeNull();
    expect(p.touch).toBe(false);
    expect(p.deviceType).toBeNull();
    expect(devicePerfTier(p)).toBe("unknown");
  });

  test("same device, same key", () => {
    const a = cleanDeviceProfile({ model: "SM-A145M", gpu: "Mali-G57", screenWidth: 1080, screenHeight: 2408, devicePixelRatio: 2.75 });
    const b = cleanDeviceProfile({ model: "SM-A145M", gpu: "Mali-G57", screenWidth: 1080, screenHeight: 2408, devicePixelRatio: 2.75, avgFps: 30 });
    expect(deviceProfileKey(a)).toBe(deviceProfileKey(b));
  });

  test("memory store upserts and summarizes, excluding test/admin", async () => {
    const store = {
      players: new Map([
        ["p1", { id: "p1" }], ["p2", { id: "p2" }],
        ["t1", { id: "t1", isTest: true }],
      ]),
      ...memoryDeviceMethods,
    };
    const cheap = { model: "SM-A145M", platform: "Android", deviceType: "mobile", gpu: "Mali-G57", deviceMemoryGb: 2, avgFps: 21, qualityTier: "low" };
    await store.recordPlayerDevice("p1", cheap);
    await store.recordPlayerDevice("p1", cheap); // same device again
    await store.recordPlayerDevice("p2", { platform: "iOS", deviceType: "mobile", gpu: "Apple A17 Pro GPU", avgFps: 60 });
    await store.recordPlayerDevice("t1", cheap);
    const summary = await store.getDeviceSummary({ days: 30 });
    expect(summary.devices).toBe(2);
    expect(summary.players).toBe(2);
    expect(summary.tiers.potato).toBe(1);
    expect(summary.tiers.flagship).toBe(1);
    expect(summary.topModels[0].label).toBe("SM-A145M");
  });
});
