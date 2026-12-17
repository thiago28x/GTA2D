import { expect, test } from "bun:test";
import { signStrokeLayout, signTrianglePositions } from "../../buildings3d/sign-glyphs.js";

test("thin and long names fit a world sign without stretching out of its face", () => {
  for (const text of ["FISH PACKING", "NET & LINE", "ICE STORAGE", "PAY ’N SPRAY"]) {
    const { label, rects } = signStrokeLayout(text, 5.4, 1.02);
    expect(label).toBe(text.replace("’", "'"));
    expect(rects.length).toBeGreaterThan(25);
    expect(rects.every(([x,y,ex,ey]) => x >= -2.7 && ex <= 2.7 && y >= -.51 && ey <= .51)).toBe(true);
  }
});

test("the opposite side gets separately oriented triangles", () => {
  const face = signTrianglePositions("FISH", 4, 1, .09, false);
  const back = signTrianglePositions("FISH", 4, 1, .09, true);
  expect(back.verts.length).toBe(face.verts.length * 2);
  for (let i = 0; i < back.verts.length; i += 36) {
    for (let j = 0; j < 18; j += 3) {
      expect(back.verts[i + j + 18]).toBeCloseTo(-back.verts[i + j], 6);
      expect(back.verts[i + j + 19]).toBeCloseTo(back.verts[i + j + 1], 6);
      expect(back.verts[i + j + 20]).toBeCloseTo(-back.verts[i + j + 2], 6);
    }
  }
});
