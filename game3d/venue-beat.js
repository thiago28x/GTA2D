// A cheap side-chain for music-reactive decoration. The audible route does not
// go through the analyser, and no buffers are allocated per frame.
export function createVenueBeatDetector() {
  const result = { bass:0, accent:0 };
  let lowFloor = 0, highFloor = 0, last = -Infinity, hit = -Infinity;
  const smoothing = (dt, seconds) => 1 - Math.exp(-dt / seconds);
  const clamp01 = n => Math.max(0, Math.min(1, n));
  function reset() {
    last = hit = -Infinity;
    lowFloor = highFloor = result.bass = result.accent = 0;
  }
  function update(low, high, now) {
    if (!Number.isFinite(last) || now < last || now - last > .5) {
      reset();
      lowFloor = low;
      highFloor = high;
      last = now;
      return result;
    }
    // Keep the analysis at roughly 30–45 Hz independently of the render FPS.
    const dt = now - last;
    if (dt < .023) return result;
    last = now;
    lowFloor += (low-lowFloor)*smoothing(dt,.40);
    highFloor += (high-highFloor)*smoothing(dt,.32);
    // Relative transients keep the look musical at different music volumes.
    const kick = clamp01((low-lowFloor)/(lowFloor+.0028)*1.5);
    const treble = clamp01((high-highFloor)/(highFloor+.0017)*1.55);
    // Broad pulses rather than flashes. Don't retrigger the kick between beats.
    result.bass *= Math.exp(-dt/.155);
    if (kick > .21 && now-hit >= .25) {
      hit = now;
      result.bass = Math.max(result.bass,.35+.65*kick);
    }
    const target = Math.max(treble*.70,result.bass*.42);
    result.accent += (target-result.accent)*smoothing(dt,target > result.accent ? .043 : .14);
    return result;
  }
  return { reset, update };
}
