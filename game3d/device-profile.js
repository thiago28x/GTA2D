// Collects the player's device config (model/GPU/RAM/screen) and, after
// ~45s of measured play, reports it once per session to
// POST /api/device-profile so admin can see cheap-Samsung vs new-iPhone
// split and real FPS per device. Fire-and-forget: never blocks gameplay.

function gpuRenderer() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return null;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return typeof renderer === "string" ? renderer : null;
  } catch {
    return null;
  }
}

function platformName(uaDataPlatform, ua) {
  if (uaDataPlatform) return uaDataPlatform;
  if (/iPhone|iPad|iPod/.test(ua)) return "iOS";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows";
  if (/Mac OS X/.test(ua)) return "macOS";
  if (/Linux/.test(ua)) return "Linux";
  return null;
}

function browserName(uaData, ua) {
  const brand = uaData?.brands?.find((b) => !/not/i.test(b.brand));
  if (brand) return `${brand.brand} ${brand.version}`;
  const m = ua.match(/(Firefox|Edg|OPR|Chrome|Safari)\/([\d.]+)/);
  return m ? `${m[1]} ${m[2].split(".")[0]}` : null;
}

export async function collectDeviceProfile() {
  const ua = navigator.userAgent || "";
  const uaData = navigator.userAgentData || null;
  let model = null, platformVersion = null;
  try {
    const high = await uaData?.getHighEntropyValues?.(["model", "platformVersion"]);
    model = high?.model || null; // real model on Android Chrome; empty on iOS
    platformVersion = high?.platformVersion || null;
  } catch { /* hints unavailable */ }
  const touch = matchMedia?.("(pointer: coarse)")?.matches || navigator.maxTouchPoints > 0;
  const deviceType = /iPad|Tablet/.test(ua) || (touch && Math.min(screen.width, screen.height) >= 600)
    ? "tablet"
    : touch || /Mobi|Android|iPhone/.test(ua) ? "mobile" : "desktop";
  return {
    model,
    platform: platformName(uaData?.platform, ua),
    platformVersion,
    browser: browserName(uaData, ua),
    deviceType,
    gpu: gpuRenderer(),
    deviceMemoryGb: navigator.deviceMemory ?? null,
    cpuCores: navigator.hardwareConcurrency ?? null,
    screenWidth: screen.width,
    screenHeight: screen.height,
    devicePixelRatio: window.devicePixelRatio || 1,
    touch: !!touch,
  };
}

/**
 * Start one-per-session reporting. Feed measured FPS via sample(fps)
 * (the same 500ms windows the graphics auto-adjust uses); after enough
 * samples the profile + avg/p95 frame time + settled quality tier are
 * POSTed once. getQuality() returns { qualityTier, pixelScale }.
 */
export function startDeviceReporting({ apiUrl, getToken, getQuality, minSamples = 60 }) {
  const fpsSamples = [];
  let sent = false;
  return {
    sample(fps, playing) {
      if (sent || !playing || !Number.isFinite(fps) || fps <= 0) return;
      fpsSamples.push(fps);
      if (fpsSamples.length < minSamples) return;
      sent = true;
      const sorted = [...fpsSamples].sort((a, b) => a - b);
      const avgFps = fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;
      const p5Fps = sorted[Math.floor(sorted.length * 0.05)] || avgFps;
      const token = getToken?.();
      if (!token) return;
      collectDeviceProfile()
        .then((profile) => fetch(`${apiUrl}/api/device-profile`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            ...profile,
            avgFps: Math.round(avgFps * 10) / 10,
            p95FrameMs: Math.round((1000 / Math.max(1, p5Fps)) * 10) / 10,
            ...(getQuality?.() || {}),
          }),
          keepalive: true,
        }))
        .catch(() => { /* analytics must never break the game */ });
    },
  };
}
