import { expect, test } from "bun:test";
import { fitSignType, harborSignColors, paintHarborSign } from "../../buildings3d/sign-lettering.js";

function mockCanvas() {
  const drawn = [];
  const ctx = {
    font: "",
    measureText(text) {
      const size = Number(this.font.match(/(\d+)px/)?.[1] ?? 1);
      return { width: text.length * size * .62 };
    },
    fillText(text, x, y) {
      drawn.push({ text, x, y, size: Number(this.font.match(/(\d+)px/)[1]), width: this.measureText(text).width });
    },
    fillRect() {}, strokeRect() {}, beginPath() {}, arc() {}, stroke() {},
  };
  return { width: 0, height: 0, drawn, getContext: () => ctx };
}

function luminance(hex) {
  const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const [r,g,b] = [1,3,5].map(i => linear(parseInt(hex.slice(i, i+2), 16) / 255));
  return .2126*r + .7152*g + .0722*b;
}

test("Rust Harbor names use the bulk of the fascia height with properly fitted glyphs", () => {
  const examples = [
    ["HALF-LIGHT / RECORDS & REPAIR", 10, 1.23, ["#315b6f","#b6f6e7","record"]],
    ["TIDE CUT / BARBERS", 8.23, 1.27, ["#3b6d86","#efe0af","stripes"]],
    ["LAST WASH / LAUNDROMAT", 8.4, 1.27, ["#a15e59","#f3d9b0","bubble"]],
  ];
  for (const [copy, w, h, brand] of examples) {
    const canvas = mockCanvas();
    paintHarborSign(canvas, copy, w, h, "#293037", "#e5d8bb", brand);
    expect(Math.abs(canvas.width / canvas.height - w / h)).toBeLessThan(.01);
    const title = canvas.drawn.find(row => row.text === copy.split(" / ")[0]);
    const tag = canvas.drawn.find(row => row.text === copy.split(" / ")[1]);
    expect(title.size).toBeGreaterThan(96);
    expect(title.size).toBeGreaterThan(tag.size * 2);
    expect(title.x - title.width / 2 - 16).toBeGreaterThanOrEqual(0);
    expect(canvas.width - (title.x + title.width / 2 + 16)).toBeGreaterThanOrEqual(0);
  }
});

test("short wayfinding signs don't spend their height on a tagline or logo", () => {
  const canvas = mockCanvas();
  paintHarborSign(canvas, "CALL / 25¢", 1.35, .53, "#5e554b", "#e5d8bb", ["#779898", "#ffdda4", "bolt"]);
  expect(canvas.drawn.map(row => row.text)).toEqual(["CALL"]);
  expect(canvas.drawn[0].size).toBeGreaterThan(100);
  const ctx = canvas.getContext("2d");
  const size = fitSignType(ctx, "NORTHSTAR", 160, 100);
  expect(size).toBeLessThan(100);
  expect(ctx.measureText("NORTHSTAR").width).toBeLessThanOrEqual(160);
});

test("brand colors still keep light type distinct from the sign's matte background", () => {
  for (const brand of [null, ["#a15e59", "#f3d9b0"], ["#3b6d86", "#efe0af"], ["#f1ffff", "#234851"]]) {
    const p = harborSignColors("#34464f", "#e5d8bb", brand);
    for (const ink of [p.title, p.subtitle]) {
      expect((luminance(ink) + .05) / (luminance(p.face) + .05)).toBeGreaterThan(7);
    }
  }
});

test("Morrow roadside wayfinding prioritizes both lines without shrinking the name", () => {
  const old = mockCanvas(), fixed = mockCanvas();
  const words = "MORROW / PENITENTIARY";
  paintHarborSign(old, words, 3.06, 1.16, "#555e64", "#e5d8bb");
  paintHarborSign(fixed, words, 3.41, 1.52, "#555e64", "#e5d8bb", null, {wayfinding:true});
  expect(fixed.drawn.map(t => t.text)).toEqual(["MORROW", "PENITENTIARY"]);
  expect(fixed.drawn[1].size * 1.52).toBeGreaterThan(old.drawn[1].size * 1.16 * 1.5);
  expect(fixed.drawn[0].size * 1.52).toBeGreaterThan(old.drawn[0].size * 1.16);
  expect(fixed.drawn[1].x - fixed.drawn[1].width / 2).toBeGreaterThan(16);
});
