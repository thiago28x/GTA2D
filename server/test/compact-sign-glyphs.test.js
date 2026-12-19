import { describe, expect, test } from "bun:test";
import { PIXEL_FONT_5X7, signStrokeLayout, signTrianglePositions } from "../../buildings3d/sign-glyphs.js";

function hasInk(rectangles, x, y) {
  return rectangles.findIndex(([x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1) !== -1;
}

describe("compact geometric signage", () => {
  test("covers exactly the same area with non-increasing tessellation", () => {
    const labels = [...Object.keys(PIXEL_FONT_5X7), "STORM READY", "THAT SIDE IS FAKE",
      "POND HOPPER AIR", "FLOCK ONLY!", "Été —  L’ATELIER &  2026", "?"];
    for (const text of labels) for (const [w, h] of [[4,.5],[.8,1.5],[8,.2]]) {
      const original = signStrokeLayout(text, w, h);
      const compact = signStrokeLayout(text, w, h, true);
      expect(compact.label).toBe(original.label);
      expect(compact.rects.length).toBeLessThanOrEqual(original.rects.length);
      const all = [...original.rects, ...compact.rects];
      const edges = i => [...new Set(all.flatMap(rect => [rect[i], rect[i+2]]))].sort((a,b)=>a-b);
      const mids = values => values.slice(1).map((v,i) => (v+values[i])/2);
      for (const x of mids(edges(0))) for (const y of mids(edges(1))) {
        expect(hasInk(compact.rects,x,y)).toBe(hasInk(original.rects,x,y));
      }
    }
  });

  test("shrinks multi-line art lettering without changing front/back winding", () => {
    const original = signTrianglePositions("SUNSHINE STUNT LOT", 8, 1, .1, true);
    const compact = signTrianglePositions("SUNSHINE STUNT LOT", 8, 1, .1, true, true);
    expect(compact.verts.length).toBeLessThan(original.verts.length * .7);
    const z = compact.verts.filter((_v,i)=>i%3===2);
    expect(z.filter(d=>d===.1).length).toBe(z.filter(d=>d===-.1).length);
    for (let k=0;k<compact.verts.length;k+=9) {
      const [x0,y0,z0,x1,y1,,x2,y2] = compact.verts.slice(k,k+9);
      expect(((x1-x0)*(y2-y0)-(y1-y0)*(x2-x0))*z0).toBeGreaterThan(0);
    }
  });
});
