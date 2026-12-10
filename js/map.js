(function (GTB) {
  "use strict";

  var EDGE = 270;
  var BUILDING_NAMES = ["diner", "barber", "pawn", "marina"];
  var BUILDING_SPRITES = {};
  BUILDING_NAMES.forEach(function (name) {
    var img = new Image();
    img.src = "assets/buildings/" + name + ".png";
    BUILDING_SPRITES[name] = img;
  });

  // Paleta inspirada em reference art/map2.png
  var PALETTE = {
    grass: "#61a146",
    grassDark: "rgba(25, 58, 22, 0.14)",
    grassLight: "rgba(185, 232, 120, 0.12)",
    water: "#2fb5b3",
    waterShallow: "#6cdbd6",
    sand: "#cbb98a",
    curb: "#a89f8d",
    sidewalk: "#cec5b2",
    asphalt: "#4c4d57",
    lineDash: "#ebe6d2",
    lotConcrete: "#d4cbb8",
    pierWood: "#9e693f",
    pierDark: "#5b371e"
  };

  // Textura sutil de grama determinística
  var GRASS = [];
  (function () {
    var seed = 987654321;
    function rnd() {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    }
    for (var i = 0; i < 3200; i++) {
      GRASS.push([(rnd() * 2 - 1) * EDGE, (rnd() * 2 - 1) * EDGE, rnd()]);
    }
  })();

  // ============================================================
  // Sistema de Splines (Catmull-Rom) para ruas e costa
  // ============================================================
  function catmullPoint(p0, p1, p2, p3, t) {
    var t2 = t * t;
    var t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    ];
  }

  function sampleSpline(points, closed, stepsPerSeg) {
    if (points.length < 2) return points.slice();
    var out = [];
    var n = points.length;
    var count = closed ? n : n - 1;
    stepsPerSeg = stepsPerSeg || 14;

    for (var i = 0; i < count; i++) {
      var p0 = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      var p1 = points[i];
      var p2 = points[(i + 1) % n];
      var p3 = points[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
      for (var s = 0; s < stepsPerSeg; s++) {
        out.push(catmullPoint(p0, p1, p2, p3, s / stepsPerSeg));
      }
    }
    if (!closed) out.push(points[n - 1]);
    return out;
  }

  function tracePath(c, pts, closed) {
    if (!pts.length) return;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) {
      c.lineTo(pts[i][0], pts[i][1]);
    }
    if (closed) c.closePath();
  }

  // Dados do mini-mapa (pronto para evoluir para map.json)
  var ROAD_NETWORK = [
    {
      id: "avenida_costeira",
      width: 28,
      closed: false,
      points: [[-285, 82], [-170, 96], [-45, 92], [85, 76], [200, 95], [285, 130]]
    },
    {
      id: "rua_comercial",
      width: 26,
      closed: false,
      points: [[-285, -82], [-155, -72], [-20, -82], [115, -76], [285, -62]]
    },
    {
      id: "alca_oeste",
      width: 24,
      closed: false,
      points: [[-175, -275], [-168, -145], [-162, -62], [-185, 22], [-162, 102], [-192, 175]]
    },
    {
      id: "alca_leste",
      width: 24,
      closed: false,
      points: [[135, -275], [128, -140], [118, -70], [142, 8], [112, 82], [162, 148]]
    }
  ];

  // Pré-amostra das splines para render rápido a 60 FPS
  var SAMPLED_ROADS = ROAD_NETWORK.map(function (r) {
    return {
      id: r.id,
      width: r.width,
      closed: r.closed,
      pts: sampleSpline(r.points, r.closed, 16)
    };
  });

  // Linha costeira suave (sul do mapa)
  var COAST_PTS = sampleSpline(
    [[-290, 160], [-180, 178], [-60, 165], [65, 152], [175, 174], [290, 195]],
    false,
    14
  );

  // Pátios de estacionamento conectados às ruas
  var PARKING_LOTS = [
    { x: -120, y: -156, w: 96, h: 64, baysX: 5 },
    { x: 18, y: -152, w: 92, h: 60, baysX: 5 },
    { x: -118, y: 12, w: 175, h: 56, baysX: 8 },
    { x: 172, y: -18, w: 78, h: 74, baysX: 4 }
  ];

  // Construções posicionadas nos lotes (fallback imediato; atualizado por buildings.json)
  var BUILDINGS = [
    { sprite: "diner",  x: 205, y: -22, w: 54, cw: 46, cd: 26 },
    { sprite: "barber", x: -82, y: 18,  w: 44, cw: 36, cd: 22 },
    { sprite: "pawn",   x: 18,  y: 18,  w: 46, cw: 40, cd: 24 },
    { sprite: "marina", x: 112, y: 158, w: 52, cw: 46, cd: 26 },
    { sprite: "diner",  x: -75, y: -154, w: 50, cw: 44, cd: 24 },
    { sprite: "barber", x: 58,  y: -148, w: 44, cw: 36, cd: 22 }
  ];

  // Carrega assets/buildings/buildings.json automaticamente quando disponivel
  if (typeof fetch === "function") {
    fetch("assets/buildings/buildings.json")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data || !Array.isArray(data.buildings)) return;
        var loaded = [];
        data.buildings.forEach(function (entry) {
          if (!BUILDING_SPRITES[entry.id]) {
            var img = new Image();
            img.src = entry.file || ("assets/buildings/" + entry.id + ".png");
            BUILDING_SPRITES[entry.id] = img;
          }
          var cw = (entry.collider && entry.collider.w) || (entry.targetWidth * 0.82);
          var cd = (entry.collider && entry.collider.d) || (entry.targetWidth * 0.5);
          (entry.placements || []).forEach(function (p) {
            loaded.push({
              sprite: entry.id,
              x: p.x,
              y: p.y,
              w: entry.targetWidth || 48,
              cw: cw,
              cd: cd
            });
          });
        });
        if (loaded.length) BUILDINGS = loaded;
      })
      .catch(function () { /* Mantem fallback local se offline/file:// */ });
  }

  function getColliders() {
    var out = [];
    for (var i = 0; i < BUILDINGS.length; i++) {
      var b = BUILDINGS[i];
      var img = BUILDING_SPRITES[b.sprite];
      if (!img || !img.complete || !img.naturalWidth) continue;
      var cw = b.cw || b.w * 0.82;
      var cd = b.cd || b.w * 0.5;
      out.push({
        minX: b.x - cw * 0.5,
        maxX: b.x + cw * 0.5,
        minY: b.y - cd,
        maxY: b.y
      });
    }
    return out;
  }

  // Árvores tropicais e flamboyants floridos (vermelho-alaranjados como em map2.png)
  var TREES = [
    { x: -228, y: -128, s: 1.05, kind: "green" },
    { x: -220, y: 24,   s: 0.95, kind: "palm" },
    { x: -232, y: 126,  s: 1.0,  kind: "green" },
    { x: -115, y: -36,  s: 0.9,  kind: "flame" },
    { x: -35,  y: -40,  s: 0.95, kind: "flame" },
    { x: 48,   y: -38,  s: 0.9,  kind: "flame" },
    { x: -14,  y: 142,  s: 0.85, kind: "palm" },
    { x: 45,   y: 132,  s: 0.9,  kind: "palm" },
    { x: -135, y: 146,  s: 0.95, kind: "palm" },
    { x: 226,  y: 82,   s: 1.0,  kind: "green" },
    { x: 215,  y: -142, s: 1.05, kind: "green" },
    { x: -12,  y: -215, s: 1.1,  kind: "green" }
  ];

  function drawTree(c, x, y, size, kind) {
    c.save();
    c.fillStyle = "rgba(20, 24, 38, 0.22)";
    c.beginPath();
    c.ellipse(x + 2.2 * size, y + 2.5 * size, 6.8 * size, 3.8 * size, 0, 0, Math.PI * 2);
    c.fill();

    if (kind === "palm") {
      c.strokeStyle = "#8a5a32";
      c.lineWidth = 1.8 * size;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x, y + 1.5 * size);
      c.quadraticCurveTo(x + 2 * size, y - 5 * size, x + 0.5 * size, y - 10 * size);
      c.stroke();

      var topX = x + 0.5 * size;
      var topY = y - 10 * size;
      for (var i = 0; i < 6; i++) {
        var ang = (i * Math.PI) / 3 + 0.25;
        c.fillStyle = i % 2 === 0 ? "#4c9d3e" : "#64b64c";
        c.beginPath();
        c.ellipse(
          topX + Math.cos(ang) * 4.5 * size,
          topY + Math.sin(ang) * 3.2 * size,
          4.8 * size,
          1.7 * size,
          ang,
          0,
          Math.PI * 2
        );
        c.fill();
      }
      c.restore();
      return;
    }

    c.fillStyle = "#6e4222";
    c.fillRect(x - 1.1 * size, y - 2 * size, 2.2 * size, 4 * size);

    var palette = kind === "flame"
      ? ["#b8331e", "#df4a26", "#f56f36"]
      : ["#2e7532", "#40913f", "#5bb14d"];

    palette.forEach(function (color, i) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x - 0.5 * size, y - 3.6 * size - i * 2.1 * size, (6.8 - i * 1.25) * size, 0, Math.PI * 2);
      c.fill();
    });
    c.fillStyle = "rgba(255,255,255,0.18)";
    c.beginPath();
    c.arc(x - 2.3 * size, y - 8.2 * size, 2.0 * size, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawBuildingSprite(c, wx, wy, spriteName, camRad, tilt, targetW) {
    var img = BUILDING_SPRITES[spriteName];
    if (!img || !img.complete || !img.naturalWidth) return false;
    var aspect = img.naturalHeight / img.naturalWidth;
    var w = targetW;
    var h = w * aspect;

    c.save();
    c.translate(wx, wy);
    c.rotate(camRad);
    if (tilt && tilt > 0.2) c.scale(1, 1 / tilt);

    c.fillStyle = "rgba(18, 22, 36, 0.28)";
    c.beginPath();
    c.ellipse(w * 0.12, -h * 0.04, w * 0.48, h * 0.18, 0, 0, Math.PI * 2);
    c.fill();

    c.imageSmoothingEnabled = false;
    c.drawImage(img, -w / 2, -h * 0.92, w, h);
    c.restore();
    return true;
  }

  function drawGround(c, cx, cy, scale, camDeg) {
    var radius = 31 * scale;
    c.save();
    c.translate(cx, cy);
    c.rotate(-camDeg * Math.PI / 180);
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,255,255,0.05)";
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = "rgba(255,255,255,0.16)";
    c.stroke();
    for (var i = 0; i < 24; i++) {
      var angle = i * Math.PI / 12;
      var inner = radius - (i % 6 === 0 ? 12 : 6);
      c.beginPath();
      c.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      c.lineTo(Math.cos(angle) * (radius - 2), Math.sin(angle) * (radius - 2));
      c.lineWidth = i % 6 === 0 ? 2 : 1;
      c.strokeStyle = "rgba(255,255,255,0.28)";
      c.stroke();
    }
    var dirs = [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["O", -1, 0]];
    c.fillStyle = "rgba(255,255,255,0.42)";
    c.font = "700 13px ui-monospace, Menlo, monospace";
    c.textAlign = "center";
    c.textBaseline = "middle";
    dirs.forEach(function (d) {
      c.save();
      c.translate(d[1] * (radius - 24), d[2] * (radius - 24));
      c.rotate(Math.atan2(d[2], d[1]) + Math.PI / 2);
      c.fillText(d[0], 0, 0);
      c.restore();
    });
    c.restore();
  }

  function drawCoastAndPier(c) {
    // Área de água preenchendo abaixo da linha costeira
    c.save();
    c.beginPath();
    c.moveTo(-EDGE, EDGE);
    c.lineTo(-EDGE, COAST_PTS[0][1]);
    for (var i = 0; i < COAST_PTS.length; i++) {
      c.lineTo(COAST_PTS[i][0], COAST_PTS[i][1]);
    }
    c.lineTo(EDGE, EDGE);
    c.closePath();
    c.fillStyle = PALETTE.water;
    c.fill();

    // Borda arenosa/espuma rasa na costa
    c.lineJoin = "round";
    c.lineCap = "round";
    tracePath(c, COAST_PTS, false);
    c.lineWidth = 7;
    c.strokeStyle = PALETTE.sand;
    c.stroke();

    tracePath(c, COAST_PTS, false);
    c.lineWidth = 2.5;
    c.strokeStyle = PALETTE.waterShallow;
    c.stroke();

    // Píer de madeira avançando sobre a água
    var piers = [
      { x: -72, y: 162, w: 14, h: 68 },
      { x: 96,  y: 152, w: 16, h: 74 }
    ];
    piers.forEach(function (p) {
      c.fillStyle = "rgba(18, 52, 62, 0.28)";
      c.fillRect(p.x + 2, p.y + 3, p.w, p.h);
      c.fillStyle = PALETTE.pierWood;
      c.fillRect(p.x, p.y, p.w, p.h);
      c.strokeStyle = PALETTE.pierDark;
      c.lineWidth = 0.8;
      c.strokeRect(p.x, p.y, p.w, p.h);
      for (var py = p.y + 6; py < p.y + p.h; py += 7) {
        c.beginPath();
        c.moveTo(p.x, py);
        c.lineTo(p.x + p.w, py);
        c.stroke();
      }
    });
    c.restore();
  }

  function drawParkingLots(c) {
    c.save();
    PARKING_LOTS.forEach(function (lot) {
      c.fillStyle = PALETTE.curb;
      c.fillRect(lot.x - 2, lot.y - 2, lot.w + 4, lot.h + 4);
      c.fillStyle = PALETTE.lotConcrete;
      c.fillRect(lot.x, lot.y, lot.w, lot.h);

      // Vagas pintadas
      c.strokeStyle = "rgba(255, 255, 255, 0.65)";
      c.lineWidth = 0.8;
      var step = lot.w / (lot.baysX + 1);
      for (var i = 1; i <= lot.baysX; i++) {
        var vx = lot.x + i * step;
        c.beginPath();
        c.moveTo(vx, lot.y + lot.h - 14);
        c.lineTo(vx, lot.y + lot.h - 2);
        c.stroke();
      }
    });
    c.restore();
  }

  function drawSplineRoads(c) {
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";

    // Camada 1: borda externa do meio-fio
    SAMPLED_ROADS.forEach(function (r) {
      tracePath(c, r.pts, r.closed);
      c.lineWidth = r.width + 10;
      c.strokeStyle = PALETTE.curb;
      c.stroke();
    });

    // Camada 2: calçada
    SAMPLED_ROADS.forEach(function (r) {
      tracePath(c, r.pts, r.closed);
      c.lineWidth = r.width + 8;
      c.strokeStyle = PALETTE.sidewalk;
      c.stroke();
    });

    // Camada 3: asfalto contínuo (une cruzamentos sem emendas)
    SAMPLED_ROADS.forEach(function (r) {
      tracePath(c, r.pts, r.closed);
      c.lineWidth = r.width;
      c.strokeStyle = PALETTE.asphalt;
      c.stroke();
    });

    // Camada 4: faixa tracejada central acompanhando a curva
    c.setLineDash([7, 7]);
    c.lineWidth = 1.1;
    c.strokeStyle = PALETTE.lineDash;
    SAMPLED_ROADS.forEach(function (r) {
      tracePath(c, r.pts, r.closed);
      c.stroke();
    });
    c.setLineDash([]);
    c.restore();
  }

  function drawMap(c, cx, cy, scale, camDeg) {
    var s = GTB.state;
    c.save();
    c.translate(cx, cy);
    c.scale(scale, scale);
    c.rotate(-camDeg * Math.PI / 180);
    c.translate(-s.carX, -s.carY);

    // Base de grama tropical
    c.fillStyle = PALETTE.grass;
    c.fillRect(-EDGE, -EDGE, EDGE * 2, EDGE * 2);
    GRASS.forEach(function (p) {
      c.fillStyle = p[2] > 0.5 ? PALETTE.grassDark : PALETTE.grassLight;
      c.fillRect(p[0], p[1], 1.6, 1.6);
    });

    drawCoastAndPier(c);
    drawParkingLots(c);
    drawSplineRoads(c);

    c.lineWidth = 0.8;
    c.strokeStyle = "rgba(0,0,0,0.25)";
    c.strokeRect(-EDGE, -EDGE, EDGE * 2, EDGE * 2);

    // Ordenação por profundidade Y na câmera (Painter's algorithm)
    var camRad = camDeg * Math.PI / 180;
    var cosA = Math.cos(-camRad);
    var sinA = Math.sin(-camRad);
    var renderables = [];

    BUILDINGS.forEach(function (b) {
      renderables.push({
        type: "building",
        x: b.x,
        y: b.y,
        w: b.w,
        sprite: b.sprite,
        depth: (b.x - s.carX) * sinA + (b.y - s.carY) * cosA
      });
    });

    TREES.forEach(function (t) {
      renderables.push({
        type: "tree",
        x: t.x,
        y: t.y,
        s: t.s,
        kind: t.kind,
        depth: (t.x - s.carX) * sinA + (t.y - s.carY) * cosA
      });
    });

    renderables.sort(function (a, b) { return a.depth - b.depth; });
    renderables.forEach(function (item) {
      if (item.type === "tree") {
        drawTree(c, item.x, item.y, item.s, item.kind);
      } else {
        drawBuildingSprite(c, item.x, item.y, item.sprite, camRad, s.tilt, item.w);
      }
    });

    c.restore();
  }

  GTB.map = {
    drawGround: drawGround,
    drawMap: drawMap,
    getColliders: getColliders,
    roads: ROAD_NETWORK
  };
})(window.GTB = window.GTB || {});
