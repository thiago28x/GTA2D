// Player device config: what hardware the game runs on (cheap Samsung vs
// new iPhone) plus measured performance. Client collects, server cleans
// and buckets into a perf tier. Pure functions, shared by both sides.

const cleanStr = (v, max = 120) => {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
  return s || null;
};
const cleanNum = (v, min, max, round = 2) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  const f = 10 ** round;
  return Math.round(n * f) / f;
};
const cleanInt = (v, min, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/** Normalize untrusted device profile sent by the game client. */
export function cleanDeviceProfile(raw = {}) {
  const r = raw && typeof raw === "object" ? raw : {};
  const platform = cleanStr(r.platform, 40);
  const deviceType = ["mobile", "desktop", "tablet"].includes(r.deviceType) ? r.deviceType : null;
  return {
    model: cleanStr(r.model, 80), // Android UA-CH model; null on iOS/desktop Safari
    platform, // Android / iOS / Windows / macOS / Linux
    platformVersion: cleanStr(r.platformVersion, 40),
    browser: cleanStr(r.browser, 60),
    deviceType,
    gpu: cleanStr(r.gpu, 120), // WebGL unmasked renderer, when exposed
    deviceMemoryGb: cleanNum(r.deviceMemoryGb, 0.25, 64, 2),
    cpuCores: cleanInt(r.cpuCores, 1, 128),
    screenWidth: cleanInt(r.screenWidth, 100, 10000),
    screenHeight: cleanInt(r.screenHeight, 100, 10000),
    devicePixelRatio: cleanNum(r.devicePixelRatio, 0.5, 5, 2),
    touch: r.touch === true,
    // Measured in-session performance (sent after ~45s of play).
    avgFps: cleanNum(r.avgFps, 1, 300, 1),
    p95FrameMs: cleanNum(r.p95FrameMs, 1, 1000, 1),
    qualityTier: cleanStr(r.qualityTier, 30),
    pixelScale: cleanInt(r.pixelScale, 1, 4),
  };
}

/** Stable per-device key for one account: same phone, same row. */
export function deviceProfileKey(p) {
  return [p.model || "", p.platform || "", p.gpu || "",
    p.screenWidth || "", p.screenHeight || "", p.devicePixelRatio || ""].join("|");
}

// GPU families that mean "old/cheap" vs "flagship", by renderer string.
const POTATO_GPU = /mali-(g5[0-9]|g4[0-9]|t[0-9])|adreno \(tm\) (5[0-9][0-9]|6[0-1][0-9])\b|powervr|videocore|apple a(9|10|11|12)\b/i;
const FLAGSHIP_GPU = /adreno \(tm\) (7[0-9][0-9]|8[0-9][0-9])\b|mali-g7[0-9][0-9]|xclipse|apple a(1[5-9]|2[0-9])\b|apple m[0-9]|rtx|radeon rx|geforce gtx 1[6-9]/i;

/**
 * Perf tier: potato / mid / flagship / unknown. Measured FPS and the
 * auto-quality outcome outrank spec signals; specs fill in before the
 * first perf sample arrives.
 */
export function devicePerfTier(p) {
  const gpu = p.gpu || "";
  let score = 0, signals = 0;
  if (FLAGSHIP_GPU.test(gpu)) { score += 2; signals++; }
  else if (POTATO_GPU.test(gpu)) { score -= 2; signals++; }
  if (p.deviceMemoryGb != null) {
    signals++;
    if (p.deviceMemoryGb <= 3) score -= 2;
    else if (p.deviceMemoryGb >= 8) score += 1;
  }
  if (p.avgFps != null) {
    signals++;
    if (p.avgFps < 24) score -= 2;
    else if (p.avgFps >= 55) score += 1;
  }
  if (p.qualityTier) {
    signals++;
    if (/low|performance/i.test(p.qualityTier)) score -= 1;
    else if (/high|ultra/i.test(p.qualityTier)) score += 1;
  }
  if (!signals) return "unknown";
  if (score <= -2) return "potato";
  if (score >= 2) return "flagship";
  return "mid";
}
