// A connected gesture must be reachable without moving either physics body.
export const HIGH_FIVE_DURATION=1.62;
export const HIGH_FIVE_MIN=.65;
export const HIGH_FIVE_MAX=.98;
export function highFiveRange(a,b) {
  const span=Math.hypot(a.x-b.x,a.z-b.z);
  return span>=HIGH_FIVE_MIN && span<=HIGH_FIVE_MAX;
}
