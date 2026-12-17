// Canvas lettering for Harbor's physical sign faces. Layout uses the sign's
// real proportions so a wide fascia does not stretch the type horizontally.
const CANVAS_HEIGHT = 192;
const FONT = 'system-ui, "Arial", sans-serif';
const BADGES = {
  bolt: "ϟ", mug: "◕", diamond: "◆", gear: "✺", anchor: "⚓︎",
  bubble: "◌", leaf: "❧", record: "◉", wave: "≈", star: "★", stripes: "╱",
};

function mixHex(a, b, amount) {
  function rgb(color, fallback) {
    if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) return fallback;
    return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  }
  const from = rgb(a, [25, 33, 41]), to = rgb(b, from);
  return "#" + from.map((v, i) => Math.round(v + (to[i] - v) * amount)
    .toString(16).padStart(2, "0")).join("");
}

export function harborSignColors(background, ink, brand) {
  const accent = brand?.[0] ?? background;
  const pigment = brand?.[1] ?? ink;
  return {
    face: mixHex("#11171e", accent, .16),
    rim: mixHex("#33404a", accent, .40),
    accent: mixHex("#81939c", accent, .44),
    title: mixHex("#fff5dc", pigment, .12),
    subtitle: mixHex("#f0eadc", pigment, .085),
  };
}

export function fitSignType(ctx, text, maxWidth, targetSize, weight = 850) {
  const style = size => `${weight} ${size}px ${FONT}`;
  let lo = 1, hi = targetSize;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    ctx.font = style(mid);
    if (ctx.measureText(text).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  ctx.font = style(lo);
  return lo;
}

export function paintHarborSign(canvas, text, width, height, background, ink, brand, { wayfinding = false } = {}) {
  const lines = String(text ?? "").split(" / ");
  const title = lines.shift()?.trim() || "";
  const tagline = height >= .78 ? lines.join(" / ").trim() : "";
  const h = CANVAS_HEIGHT;
  const w = Math.max(192, Math.min(2048, Math.round(h * width / Math.max(.1, height))));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const colors = harborSignColors(background, ink, brand);
  ctx.fillStyle = colors.face;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = colors.rim;
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.fillStyle = colors.accent;
  ctx.fillRect(12, h - 17, w - 24, 8);

  // Leave the logo off narrow boards rather than shrinking the name for it.
  const badge = w >= 620 && title.length <= 18 ? BADGES[brand?.[2]] : null;
  const left = badge ? 154 : 23, right = w - 23;
  const available = right - left;
  const center = (left + right) * .5;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (badge) {
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.arc(73, 92, 38, 0, Math.PI * 2);
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 5;
    ctx.stroke();
    fitSignType(ctx, badge, 58, 53);
    ctx.fillText(badge, 73, 110);
  }
  ctx.fillStyle = colors.title;
  fitSignType(ctx, title, available, tagline ? (wayfinding ? 101 : 109) : 134);
  ctx.fillText(title, center, tagline ? (wayfinding ? 100 : 106) : 131);
  if (tagline) {
    ctx.fillStyle = colors.subtitle;
    fitSignType(ctx, tagline, available, wayfinding ? 58 : 38, wayfinding ? 850 : 750);
    ctx.fillText(tagline, center, wayfinding ? 163 : 155);
  }
  return canvas;
}
