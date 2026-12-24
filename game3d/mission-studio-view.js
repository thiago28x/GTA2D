// Optional same-origin bridge for the dedicated local game iframe. This does
// not persist graphics settings or expose mission authority to the renderer.
export function connectMissionStudioView(apply) {
  window.addEventListener("message", event => {
    const data = event.data;
    if (event.source !== window.parent || event.origin !== location.origin ||
        data?.type !== "mission-studio:view" || typeof data.fast !== "boolean" ||
        !["default", "clear", "hazy"].includes(data.sky) ||
        (data.time !== null && (!Number.isInteger(data.time) || data.time < 0 || data.time > 23))) return;
    apply(data);
  });
  window.parent.postMessage({ type: "mission-studio:ready" }, location.origin);
}
