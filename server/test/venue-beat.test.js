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
  expect(d.update(0,0,2)).toEqual({bass:0,accent:0,bands:new Float32Array(8)});
});


test("each equalizer strip follows its own band, then falls smoothly", () => {
  const d=createVenueBeatDetector(), levels=new Float32Array(8);
  d.update(0,0,0,levels);
  levels[0]=.1;
  const low=d.update(.1,0,1/30,levels).bands[0];
  expect(low).toBeGreaterThan(.4);
  expect(d.update(.1,0,2/30,levels).bands[4]).toBe(0);
  levels[0]=0; levels[6]=.06;
  const switched=d.update(0,.06,3/30,levels).bands.slice();
  expect(switched[6]).toBeGreaterThan(.4);
  expect(switched[7]).toBe(0);
  let current=switched[0];
  expect(current).toBeGreaterThan(0);
  expect(d.update(0,.06,4/30,levels).bands[0]).toBeLessThan(current);
  d.reset();
  expect([...d.update(0,0,1,new Float32Array(8)).bands]).toEqual(Array(8).fill(0));
});
