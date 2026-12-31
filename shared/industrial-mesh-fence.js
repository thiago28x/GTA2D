// Industrial Mesh Fence dimensions in metres. The path tool repeats a single
// interior bay of the authored asset without stretching/copying its wire mesh.
export const SECURITY_FENCE_KIND = "security-fence-1";
export const INDUSTRIAL_FENCE = Object.freeze({
  length: 16, bay: 4, height: 2.1, post: .15,
  rails: Object.freeze([.27, 1.93]), railHeight: .08, railDepth: .13,
  wire: .032, wireOffset: .035, steel: "#414c4c", mesh: "#575d54",
});

export function forEachIndustrialFenceWire(length, emit, { start = 0, end = length } = {}) {
  const reach = 1.65, low = .28, high = 1.92;
  function cut(x, y0, y1) {
    const a = Math.max(x, start), b = Math.min(x + reach, end);
    if (b - a < 1e-6) return;
    const dy = y1 - y0;
    emit(a, y0 + (a - x) / reach * dy, b, y0 + (b - x) / reach * dy);
  }
  for (let x = .18; x < length - 1.75; x += .52) cut(x, low, high);
  for (let x = length - .18; x > 1.75; x -= .52) cut(x - reach, high, low);
}
