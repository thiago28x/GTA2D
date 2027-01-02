// Contiguous, logarithmic-ish bands; the first four are the cyan bank,
// the last four the pink bank. The existing two onset channels still
// drive subtle reflected light, independent of the graphic meters.
export const VENUE_EQ_BAND_EDGES_HZ = Object.freeze([40, 82, 164, 320, 640, 1200, 2400, 4700, 9400]);
export const VENUE_EQ_BAND_COUNT = VENUE_EQ_BAND_EDGES_HZ.length - 1;
// High percussion carries far less RMS energy than a kick. Lowering the
// per-band reference in the upper octaves keeps pink from hugging the base.
const BAND_REFERENCE = [.0019,.0019,.0015,.0011,.0008,.00046,.00024,.00014];

// A cheap side-chain for music-reactive decoration. The audible route does not
// go through the analyser, and no buffers are allocated per frame.
export function createVenueBeatDetector() {
  const result = { bass:0, accent:0, bands:new Float32Array(VENUE_EQ_BAND_COUNT) };
  const floors = new Float32Array(VENUE_EQ_BAND_COUNT);
  let lowFloor = 0, highFloor = 0, last = -Infinity, hit = -Infinity;
  const smoothing = (dt, seconds) => 1 - Math.exp(-dt / seconds);
  const clamp01 = n => Math.max(0, Math.min(1, n));
  function reset() {
    last = hit = -Infinity;
    lowFloor = highFloor = result.bass = result.accent = 0;
    result.bands.fill(0);
    floors.fill(0);
  }
  function update(low, high, now, bandEnergy) {
    if (!Number.isFinite(last) || now < last || now - last > .5) {
      reset();
      lowFloor = low;
      highFloor = high;
      if (bandEnergy) floors.set(bandEnergy);
      last = now;
      return result;
    }
    // Keep the analysis at roughly 30–45 Hz independently of the render FPS.
    const dt = now - last;
    if (dt < .023) return result;
    last = now;
    if (bandEnergy) {
      const floorBlend = smoothing(dt,1.1);
      const attack = smoothing(dt,.042), release = smoothing(dt,.17);
      for (let i=0;i<VENUE_EQ_BAND_COUNT;i++) {
        const rms = bandEnergy[i];
        // Compression and slow per-band gain adaptation keep movement visible
        // across quiet hats and loud kicks without bringing up digital silence.
        const ratio = rms/(floors[i]+BAND_REFERENCE[i]);
        const level = clamp01(Math.pow(ratio,.68)*.51);
        result.bands[i] += (level-result.bands[i])*(level>result.bands[i]?attack:release);
        floors[i] += (rms-floors[i])*floorBlend;
      }
    }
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
