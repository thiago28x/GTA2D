/* ============================================================
   render.js — desenho do carro empilhado, anel de órbita e loop
   ============================================================ */
(function (GTB) {
  "use strict";

  var stage, ctx, angleOut, angleBadge, angleSlider, camOut;
  var fullscreen = false; // true em index.html; false no debugger.html
  var dpr = 1;
  var previousFrameTime = 0;

  function init() {
    stage = document.getElementById("stage");
    ctx = stage.getContext("2d");

    // Os elementos de HUD existem só no debugger.html.
    angleOut = document.getElementById("angleOut");
    angleBadge = document.getElementById("angleBadge");
    angleSlider = document.getElementById("angle");
    camOut = document.getElementById("camOut");

    fullscreen = document.body.classList.contains("game");
    if (fullscreen) {
      resize();
      window.addEventListener("resize", resize);
    }
  }

  // Ajusta o buffer do canvas ao viewport (com suporte a HiDPI).
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    stage.width = Math.max(1, Math.round(window.innerWidth * dpr));
    stage.height = Math.max(1, Math.round(window.innerHeight * dpr));
  }

  /* Empilha as fatias com deslocamento vertical para criar o volume. */
  function drawCar(c, cx, cy, scale, angDeg, gapPx, withShadow) {
    var layers = GTB.state.layers;
    var W = GTB.W, H = GTB.H;
    var rad = angDeg * Math.PI / 180;

    if (withShadow) {
      c.save();
      c.fillStyle = "rgba(0,0,0,0.30)";
      c.beginPath();
      c.ellipse(cx, cy + 3 * scale, 24 * scale, 11.5 * scale, rad, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    c.imageSmoothingEnabled = false;
    for (var z = 0; z < layers.length; z++) {
      c.save();
      c.translate(cx, cy - z * gapPx * scale);
      c.rotate(rad);
      c.drawImage(layers[z], -W * scale / 2, -H * scale / 2, W * scale, H * scale);
      c.restore();
    }
  }

  /* Anel da órbita + marcador da câmera, em espaço de tela. */
  function drawOrbitRing(c, cx, cy, scale, camDeg) {
    var ringR = 31 * scale + 30;
    var th = (camDeg - 90) * Math.PI / 180;
    var px = cx + Math.cos(th) * ringR;
    var py = cy + Math.sin(th) * ringR;

    c.save();
    c.setLineDash([4, 7]);
    c.beginPath();
    c.arc(cx, cy, ringR, 0, Math.PI * 2);
    c.lineWidth = 1;
    c.strokeStyle = "rgba(255,255,255,0.20)";
    c.stroke();
    c.setLineDash([]);

    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(cx + Math.cos(th) * (ringR - 16), cy + Math.sin(th) * (ringR - 16));
    c.strokeStyle = "rgba(255,255,255,0.35)";
    c.stroke();

    c.beginPath();
    c.arc(px, py, 6, 0, Math.PI * 2);
    c.fillStyle = "#d92b2b";
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = "#ffffff";
    c.stroke();

    c.fillStyle = "#c8cdd6";
    c.font = "10px ui-monospace, Menlo, monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("câmera", cx + Math.cos(th) * (ringR + 16), cy + Math.sin(th) * (ringR + 16));
    c.restore();
  }

  function updateHud() {
    var s = GTB.state;
    var a = Math.round(GTB.util.norm360(s.angle));
    if (angleOut) angleOut.textContent = a + "°";
    if (angleBadge) angleBadge.textContent = Math.round(GTB.util.norm360(s.angle - s.camAngle)) + "°";
    if (camOut) camOut.textContent = Math.round(GTB.util.norm360(s.camAngle)) + "°";
    if (angleSlider && document.activeElement !== angleSlider) angleSlider.value = a;
  }

  function frame(timestamp) {
    var s = GTB.state;
    // Cap long pauses so returning to a background tab never launches the car.
    var dt = previousFrameTime ? (timestamp - previousFrameTime) / (1000 / 60) : 1;
    previousFrameTime = timestamp;
    GTB.physics.updateCar(dt);
    if (GTB.npc && GTB.npc.update) GTB.npc.update(dt);

    // No debugger o canvas é fixo em 680×680; no jogo ele acompanha a janela.
    if (fullscreen) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var w = fullscreen ? stage.width / dpr : stage.width;
    var h = fullscreen ? stage.height / dpr : stage.height;

    // Mantém a composição original em telas pequenas e cresce em telas grandes.
    var fit = fullscreen ? Math.max(1, Math.min(w, h) / 680) : 1;
    var scale = 2.5 * s.zoom * fit;
    var cx = w / 2, cy = h / 2 + 26;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, s.tilt);
    ctx.translate(-cx, -cy);

    var carScale = s.mapOn ? scale * 0.4 : scale;
    if (s.mapOn) GTB.map.drawMap(ctx, cx, cy, scale, s.camAngle);
    else GTB.map.drawGround(ctx, cx, cy, scale, s.camAngle);

    drawCar(ctx, cx, cy, carScale, s.angle - s.camAngle, s.gap, true);
    if (GTB.npc && GTB.npc.drawNPCCars) GTB.npc.drawNPCCars(ctx, cx, cy, scale, s.camAngle, s.tilt, s.carX, s.carY);
    ctx.restore();

    // O anel/marcador da câmera é visualização de depuração.
    if (!fullscreen) drawOrbitRing(ctx, cx, cy, scale, s.camAngle);
    updateHud();

    if (s.spinning) s.angle = (s.angle + 0.55 * s.speed) % 360;
    if (s.orbiting) s.camAngle = (s.camAngle + 0.5 * s.orbitSpeed) % 360;

    requestAnimationFrame(frame);
  }

  GTB.render = {
    init: init,
    frame: frame,
    drawCar: drawCar,
    drawOrbitRing: drawOrbitRing
  };
})(window.GTB = window.GTB || {});
