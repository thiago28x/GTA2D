// Tiny authored garment patterns, shared by both torso and skirt paint.
export const FASHION_DRESS_STYLES = ["laceDress", "leopardDress"];
export function fashionFabricColor(style, x, y, base, accent, shade) {
  if (style === "laceDress") return ((x + y) % 4 === 0 || (x - y + 2) % 4 === 0) ? accent : base;
  if (style === "leopardDress") {
    const a = (x + 2 * Math.floor(y / 4)) % 6, b = y % 4;
    if ((b === 0 && a === 1) || (b === 1 && (a === 0 || a === 2)) || (b === 2 && a === 1) || (b === 3 && a === 4)) return accent;
    return b === 1 && a === 1 ? shade(base,-0.14) : base;
  }
  if (style === "sarong") return (x + y) % 7 < 2 ? accent : (x + 2 * y) % 4 === 0 ? shade(base,0.12) : base;
  return base;
}
export function fashionTorsoColor(style, x, y, w, h, front, skin, base, accent, under, shade) {
  if (FASHION_DRESS_STYLES.includes(style)) {
    if (front && y < 2 && x > 1 && x < w-2) return skin;
    return fashionFabricColor(style,x,y,base,accent,shade);
  }
  if (style === "halter") {
    const strap = front && Math.abs(x - (w-1)/2) <= y * 0.8 + 1;
    return y >= 9 || (y <= 3 && !strap) ? skin : y === 7 || (front && y === 5 && x === Math.floor(w/2)) ? accent : base;
  }
  if (style === "raveSuit") return (x+2*y) % 10 < 2 || y === h-1 ? accent : base;
  if (style === "leatherVest") {
    const center = Math.abs(x - (w-1)/2);
    return front && center <= 1 ? under : front && ((y >= 4 && y <= 10 && center < 2) || (y === 6 && (x === 1 || x === w-2))) ? accent
      : (x === 1 || x === w-2 ? shade(base,0.10) : base);
  }
  return null;
}
