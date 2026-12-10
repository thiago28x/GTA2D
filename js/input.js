/* ============================================================
   input.js — controles do painel, ponteiro, teclado e exportação

   Os elementos de painel/galeria/exportação existem só no
   debugger.html. No index.html (modo jogo) este módulo liga
   apenas ponteiro e teclado — a ausência dos demais é normal.
   ============================================================ */
(function (GTB) {
  "use strict";

  var spinBtn, orbitBtn, mapBtn, tiltSlider, tiltOut;

  function byId(id) {
    return document.getElementById(id);
  }

  function syncSpin() {
    if (!spinBtn) return;
    var on = GTB.state.spinning;
    spinBtn.setAttribute("aria-pressed", on ? "true" : "false");
    spinBtn.textContent = on ? "⏸ Pausar giro" : "▶ Girar sozinho";
  }

  function syncOrbit() {
    if (!orbitBtn) return;
    var on = GTB.state.orbiting;
    orbitBtn.setAttribute("aria-pressed", on ? "true" : "false");
    orbitBtn.textContent = on ? "⏸ Pausar órbita" : "▶ Orbitar câmera";
  }

  function syncMap() {
    if (!mapBtn) return;
    var on = GTB.state.mapOn;
    mapBtn.setAttribute("aria-pressed", on ? "true" : "false");
    mapBtn.textContent = on ? "Mapa ligado" : "Mapa desligado";
  }

  function syncTilt() {
    if (!tiltOut) return;
    var tilt = GTB.state.tilt;
    tiltOut.textContent = Math.round(tilt * 100) + "%";
    if (tiltSlider && document.activeElement !== tiltSlider) {
      tiltSlider.value = Math.round(tilt * 100);
    }
  }

  /* Galeria das fatias isoladas (atualizada quando a pintura muda). */
  function renderStrip() {
    var strip = byId("strip");
    if (!strip) return;

    var W = GTB.W, H = GTB.H;
    strip.innerHTML = "";

    GTB.state.layers.forEach(function (cv, i) {
      var wrap = document.createElement("div");
      wrap.className = "slice";

      var small = document.createElement("canvas");
      small.width = W * 2; small.height = H * 2;
      var sctx = small.getContext("2d");
      sctx.imageSmoothingEnabled = false;
      sctx.drawImage(cv, 0, 0, W * 2, H * 2);
      small.style.width = "56px"; small.style.height = "112px";
      small.setAttribute("role", "img");
      small.setAttribute("aria-label", "Fatia " + (i + 1) + " do carro, vista de cima");

      var label = document.createElement("span");
      label.textContent = "fatia " + (i + 1) + " · z=" + i;

      wrap.appendChild(small);
      wrap.appendChild(label);
      strip.appendChild(wrap);
    });
  }

  function bindControls() {
    var s = GTB.state;

    spinBtn = byId("spinBtn");
    if (spinBtn) {
      spinBtn.addEventListener("click", function () { s.spinning = !s.spinning; syncSpin(); });
      syncSpin();
    }

    orbitBtn = byId("orbitBtn");
    if (orbitBtn) {
      orbitBtn.addEventListener("click", function () { s.orbiting = !s.orbiting; syncOrbit(); });
      syncOrbit();
    }

    var camResetBtn = byId("camResetBtn");
    if (camResetBtn) camResetBtn.addEventListener("click", function () { s.camAngle = 0; });

    mapBtn = byId("mapBtn");
    if (mapBtn) {
      mapBtn.addEventListener("click", function () { s.mapOn = !s.mapOn; syncMap(); });
      syncMap();
    }

    var orbitSpeedSlider = byId("orbitSpeed");
    var orbitSpeedOut = byId("orbitSpeedOut");
    if (orbitSpeedSlider) {
      orbitSpeedSlider.addEventListener("input", function () {
        s.orbitSpeed = parseFloat(orbitSpeedSlider.value);
        if (orbitSpeedOut) orbitSpeedOut.textContent = s.orbitSpeed.toFixed(1) + "×";
      });
    }

    tiltSlider = byId("tilt");
    tiltOut = byId("tiltOut");
    if (tiltSlider) {
      tiltSlider.addEventListener("input", function () {
        s.tilt = parseFloat(tiltSlider.value) / 100;
        syncTilt();
      });
    }

    var resetBtn = byId("resetBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        s.angle = GTB.DEFAULTS.angle;
        s.carX = GTB.DEFAULTS.carX;
        s.carY = GTB.DEFAULTS.carY;
        s.carVel = GTB.DEFAULTS.carVel;
      });
    }

    var angleSlider = byId("angle");
    if (angleSlider) {
      angleSlider.addEventListener("input", function () {
        s.angle = parseFloat(angleSlider.value);
      });
    }

    var gapSlider = byId("gap");
    var gapOut = byId("gapOut");
    if (gapSlider) {
      gapSlider.addEventListener("input", function () {
        s.gap = parseFloat(gapSlider.value);
        if (gapOut) gapOut.textContent = s.gap + " px";
      });
    }

    var speedSlider = byId("speed");
    var speedOut = byId("speedOut");
    if (speedSlider) {
      speedSlider.addEventListener("input", function () {
        s.speed = parseFloat(speedSlider.value);
        if (speedOut) speedOut.textContent = s.speed.toFixed(1) + "×";
      });
    }

    var zoomSlider = byId("zoom");
    var zoomOut = byId("zoomOut");
    if (zoomSlider) {
      zoomSlider.addEventListener("input", function () {
        s.zoom = parseFloat(zoomSlider.value);
        if (zoomOut) zoomOut.textContent = s.zoom.toFixed(2).replace(/0$/, "") + "×";
      });
    }

    /* Paleta de pintura: reconstrói as 7 fatias e a galeria. */
    var swWrap = byId("swatches");
    if (swWrap) {
      GTB.PAINTS.forEach(function (p) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "swatch";
        b.style.background = p.hex;
        b.title = p.name;
        b.setAttribute("aria-label", "Pintura " + p.name);
        b.setAttribute("aria-pressed", p.hex === s.paintHex ? "true" : "false");
        b.addEventListener("click", function () {
          s.paintHex = p.hex;
          GTB.sprites.rebuild();
          renderStrip();
          swWrap.querySelectorAll(".swatch").forEach(function (sw) {
            sw.setAttribute("aria-pressed", "false");
          });
          b.setAttribute("aria-pressed", "true");
        });
        swWrap.appendChild(b);
      });
    }
  }

  /* Arrastar: ↔ gira o carro, ↕ muda a altura da câmera. */
  function bindPointer() {
    var stage = byId("stage");
    if (!stage) return;
    var dragging = false, lastX = 0, lastY = 0;

    stage.addEventListener("pointerdown", function (e) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      stage.setPointerCapture(e.pointerId);
    });

    stage.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var s = GTB.state;
      s.angle = (s.angle + (e.clientX - lastX) * 0.6) % 360;
      s.tilt = Math.min(1, Math.max(0.45, s.tilt + (lastY - e.clientY) * 0.003));
      syncTilt();
      lastX = e.clientX;
      lastY = e.clientY;
    });

    stage.addEventListener("pointerup", function () { dragging = false; });
    stage.addEventListener("pointercancel", function () { dragging = false; });
  }

  function bindKeyboard() {
    document.addEventListener("keydown", function (e) {
      var s = GTB.state;
      if (e.key === "ArrowLeft") s.angle = (s.angle - 4 + 360) % 360;
      if (e.key === "ArrowRight") s.angle = (s.angle + 4) % 360;

      var k = e.key.toLowerCase();
      if (k === "w" || k === "a" || k === "s" || k === "d") {
        s.keys[k] = true;
        if (s.spinning) { s.spinning = false; syncSpin(); }
      }
    });

    document.addEventListener("keyup", function (e) {
      var k = e.key.toLowerCase();
      if (k === "w" || k === "a" || k === "s" || k === "d") GTB.state.keys[k] = false;
    });

    window.addEventListener("blur", function () { GTB.state.keys = {}; });
  }

  function bindExport() {
    var dlFrame = byId("dlFrame");
    if (dlFrame) {
      dlFrame.addEventListener("click", function () {
        var s = GTB.state;
        var out = document.createElement("canvas");
        out.width = 760; out.height = 760;
        GTB.render.drawCar(out.getContext("2d"), 380, 400, 9, s.angle, s.gap, false);
        GTB.util.download(out, "carro-sprite-stacking.png");
      });
    }

    var dlSheet = byId("dlSheet");
    if (dlSheet) {
      dlSheet.addEventListener("click", function () {
        var S = 6;
        var out = document.createElement("canvas");
        out.width = GTB.W * S * GTB.state.layers.length;
        out.height = GTB.H * S;
        var octx = out.getContext("2d");
        octx.imageSmoothingEnabled = false;
        GTB.state.layers.forEach(function (cv, i) {
          octx.drawImage(cv, i * GTB.W * S, 0, GTB.W * S, GTB.H * S);
        });
        GTB.util.download(out, "carro-fatias-spritesheet.png");
      });
    }
  }

  function init() {
    renderStrip();
    bindControls();
    bindPointer();
    bindKeyboard();
    bindExport();
  }

  GTB.input = { init: init, renderStrip: renderStrip };
})(window.GTB = window.GTB || {});
