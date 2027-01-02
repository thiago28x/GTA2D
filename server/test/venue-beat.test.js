import { expect, test } from "bun:test";
import { createVenueBeatDetector } from "../../game3d/venue-beat.js";

test("broad kick pulses follow transients, not steady music or silence", () => {
  const d = createVenueBeatDetector();
  for (let i=0;i<30;i++) expect(d.update(.024,.009,i/30).bass).toBe(0);
  const first = d.update(.098,.014,1);
  expect(first.bass).toBeGreaterThan(.60);
  const peak = first.bass;
  const decay = d.update(.024,.009,1.1);
  expect(decay.bass).toBeLessThan(peak);
  const afterDecay = decay.bass;
  expect(d.update(.16,.021,1.15).bass).toBeLessThan(afterDecay);
  expect(d.update(.18,.018,1.35).bass).toBeGreaterThan(.60);
  d.reset();
  expect(d.update(0,0,2)).toEqual({bass:0,accent:0});
});
