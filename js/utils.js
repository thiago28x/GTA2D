/* ============================================================
   utils.js — helpers puros de desenho, cor e exportação
   ============================================================ */
(function (GTB) {
  "use strict";

  // Clareia/escurece uma cor hexadecimal pelo fator f.
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
    var g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
    var b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  // Cria um canvas W×H em branco e devolve [canvas, ctx].
  function layer() {
    var c = document.createElement("canvas");
    c.width = GTB.W;
    c.height = GTB.H;
    return [c, c.getContext("2d")];
  }

  function R(ctx, x, y, w, h, col) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  }

  // Retângulo com cantos cortados = silhueta arredondada em pixel art.
  function body(ctx, x, y, w, h, col) {
    ctx.fillStyle = col;
    ctx.fillRect(x + 2, y, w - 4, h);
    ctx.fillRect(x, y + 2, w, h - 4);
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  }

  function download(canvas, name) {
    var a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = name;
    a.click();
  }

  // Normaliza qualquer ângulo (inclusive negativo) para [0, 360).
  function norm360(deg) {
    return ((deg % 360) + 360) % 360;
  }

  GTB.util = {
    shade: shade,
    layer: layer,
    R: R,
    body: body,
    download: download,
    norm360: norm360
  };
})(window.GTB = window.GTB || {});
