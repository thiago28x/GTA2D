// Shared pixel font for the older small prop textures and geometric building signs.
export const PIXEL_FONT_5X7 = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  0: ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  4: ["10010", "10010", "10010", "11111", "00010", "00010", "00010"],
  5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  6: ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

// Join equal runs on adjacent rows, using integer grid boundaries so the
// compact mesh covers exactly the same painted cell area. Some glyphs
// tessellate better as vertical runs; cache the smaller exact cover.
function compactRuns(lines) {
  const runs = [];
  let open = new Map();
  for (let row = 0; row < lines.length; row++) {
    const current = new Map();
    const line = lines[row];
    for (let x = 0; x < line.length;) {
      if (line[x] !== "1") { x++; continue; }
      const left = x++;
      while (line[x] === "1") x++;
      const key = left * (line.length + 1) + x;
      const rectangle = open.get(key) || [left, row, x, row];
      if (!open.has(key)) runs.push(rectangle);
      rectangle[3] = row + 1;
      current.set(key, rectangle);
    }
    open = current;
  }
  return runs;
}

const COMPACT_GLYPHS = new Map(Object.values(PIXEL_FONT_5X7).map(rows => {
  const horizontal = compactRuns(rows);
  const vertical = compactRuns(Array.from({ length: 5 }, (_, x) =>
    rows.map(row => row[x]).join(""))).map(([y0, x0, y1, x1]) => [x0, y0, x1, y1]);
  return [rows, horizontal.length <= vertical.length ? horizontal : vertical];
}));

export function signStrokeLayout(text, width, height, compact = false) {
  const label = String(text || "SHOP").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[‘’]/g, "'").replace(/[–—]/g, "-")
    .replace(/\s+/g, " ").trim().slice(0, 24) || "SHOP";
  const glyphs = [...label].map(char => {
    const rows = PIXEL_FONT_5X7[char] ?? PIXEL_FONT_5X7[" "];
    const columns = [...Array(5).keys()].filter(col => rows.some(row => row[col] === "1"));
    return { rows, start: columns[0] ?? 0, width: columns.length ? columns.at(-1) - columns[0] + 1 : 2 };
  });
  const gap = 1.15;
  const span = glyphs.reduce((sum, glyph) => sum + glyph.width, 0) + (glyphs.length - 1) * gap;
  // Fill the panel vertically, while limiting aspect distortion and keeping
  // visible gutters between letters in the low-res game renderer.
  const sy = Math.min(height * .79 / 7, width * .91 / span * 1.25);
  const sx = Math.min(width * .91 / span, sy * 1.15);
  const rects = [];
  let cursor = -span * sx / 2;
  for (const { rows, start, width: columns } of glyphs) {
    if (compact) {
      for (const [x0, y0, x1, y1] of COMPACT_GLYPHS.get(rows)) {
        rects.push([cursor + (x0 - start) * sx, (3.5 - y1) * sy,
          cursor + (x1 - start) * sx, (3.5 - y0) * sy]);
      }
      cursor += (columns + gap) * sx;
      continue;
    }
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < columns;) {
        if (rows[row][start + col] !== "1") { col++; continue; }
        const run = col++;
        while (col < columns && rows[row][start + col] === "1") col++;
        rects.push([cursor + run * sx, (2.5 - row) * sy, cursor + col * sx, (3.5 - row) * sy]);
      }
    }
    cursor += (columns + gap) * sx;
  }
  return { label, rects };
}

export function signTrianglePositions(text, width, height, depth, twoSided, compact = false) {
  const { label, rects } = signStrokeLayout(text, width, height, compact);
  const verts = [];
  for (const [x0, y0, x1, y1] of rects) {
    verts.push(x0,y0,depth, x1,y0,depth, x1,y1,depth, x0,y0,depth, x1,y1,depth, x0,y1,depth);
    // Rotate the same readable layout 180° around Y, not DoubleSide.
    if (twoSided) verts.push(-x0,y0,-depth, -x1,y0,-depth, -x1,y1,-depth,
      -x0,y0,-depth, -x1,y1,-depth, -x0,y1,-depth);
  }
  return { label, verts };
}
