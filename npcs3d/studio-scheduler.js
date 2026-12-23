// Standalone NPC/emote preview scheduler. Pausing an animation does not
// freeze controls: camera/render mutations request one new frame.
export function createNpcStudioScheduler({ requestFrame, cancelFrame, render, rebuild, advance, playing }) {
  let frameId = null, lastTime = null, dirty = true, pendingRebuild = null;
  let visible = true, inFrame = false;
  function request() {
    if (!visible || inFrame || frameId !== null) return;
    frameId = requestFrame(frame);
  }
  function invalidate() {
    dirty = true;
    request();
  }
  function queueRebuild(refocus = false) {
    pendingRebuild = Boolean(pendingRebuild || refocus);
    invalidate();
  }
  function setVisible(next) {
    next = Boolean(next);
    if (next === visible) return;
    visible = next;
    lastTime = null;
    if (!visible) {
      if (frameId !== null) cancelFrame(frameId);
      frameId = null;
    } else invalidate();
  }
  function frame(now) {
    frameId = null;
    if (!visible) return;
    inFrame = true;
    const dt = lastTime === null ? 0 : Math.min(.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    try {
      if (pendingRebuild !== null) {
        const refocus = pendingRebuild;
        pendingRebuild = null;
        rebuild(refocus);
        dirty = true;
      }
      const wasPlaying = playing();
      if (wasPlaying) advance(dt);
      if (dirty || wasPlaying) {
        dirty = false;
        render();
      }
    } finally {
      inFrame = false;
    }
    if (playing() || dirty || pendingRebuild !== null) request();
    else lastTime = null;
  }
  return { invalidate, queueRebuild, setVisible };
}

// Read-only roster mode always uses the authored preset identities. Changing
// a custom editor color must not rebuild the identical entire crowd.
export function npcStudioConfigChangeNeedsRebuild(viewMode) {
  return viewMode !== "crowd";
}
