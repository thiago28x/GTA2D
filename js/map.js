(function (GTB) {
  "use strict";

  var EDGE = 270;
  var ROADS = [-180, 0, 180];
  var GRASS = [];
  (function () {
    var seed = 987654321;
    function rnd() {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    }
    for (var i = 0; i < 4200; i++) {
      GRASS.push([(rnd() * 2 - 1) * EDGE, (rnd() * 2 - 1) * EDGE, rnd()]);
    }
  })();

  function drawTree(c, x, y, size) {
    c.fillStyle = "rgba(0,0,0,0.16)";
    c.beginPath();
    c.ellipse(x + 1.6 * size, y + 2.6 * size, 6.4 * size, 4 * size, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#7a4a26";
    c.fillRect(x - 0.8 * size, y - size, 1.6 * size, 3.6 * size);
    ["#2e7d32", "#3d9142", "#4caf50"].forEach(function (color, i) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y - 3 * size - i * 2.1 * size, (6.6 - i * 1.3) * size, 0, Math.PI * 2);
      c.fill();
    });
    c.fillStyle = "rgba(255,255,255,0.20)";
    c.beginPath();
    c.arc(x - 2 * size, y - 7.6 * size, 1.9 * size, 0, Math.PI * 2);
    c.fill();
  }

  function drawHouse(c, x, y, roof, light, pathTop) {
    c.fillStyle = "#c9ccd1";
    c.fillRect(x + 7, pathTop ? y - 3 : y + 13, 7, 3);
    c.fillStyle = roof;
    c.fillRect(x, y, 23, 13);
    c.fillStyle = light;
    c.fillRect(x + 1.5, y + 1.5, 20, 10);
    c.fillStyle = "rgba(0,0,0,0.28)";
    c.fillRect(x, y + 5.9, 23, 1.1);
    c.fillStyle = "#6e6e6e";
    c.fillRect(x + 18, y + 2, 3, 3);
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

  function drawMap(c, cx, cy, scale, camDeg) {
    var s = GTB.state;
    c.save();
    c.translate(cx, cy);
    c.scale(scale, scale);
    c.rotate(-camDeg * Math.PI / 180);
    c.translate(-s.carX, -s.carY);

    c.fillStyle = "#4c9a3f";
    c.fillRect(-EDGE, -EDGE, EDGE * 2, EDGE * 2);
    GRASS.forEach(function (p) {
      if (Math.abs(p[0]) < 25 || Math.abs(p[1]) < 25) return;
      c.fillStyle = p[2] > 0.5 ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.08)";
      c.fillRect(p[0], p[1], 1.4, 1.4);
    });
    c.lineWidth = 0.7;
    c.strokeStyle = "rgba(0,0,0,0.25)";
    c.strokeRect(-EDGE, -EDGE, EDGE * 2, EDGE * 2);

    // Continuous sidewalks and roads form a 4-by-4 neighborhood.
    c.fillStyle = "#b7bcc2";
    ROADS.forEach(function (road) {
      c.fillRect(-EDGE, road - 20, EDGE * 2, 5);
      c.fillRect(-EDGE, road + 15, EDGE * 2, 5);
      c.fillRect(road - 20, -EDGE, 5, EDGE * 2);
      c.fillRect(road + 15, -EDGE, 5, EDGE * 2);
    });
    c.fillStyle = "#3b4046";
    ROADS.forEach(function (road) {
      c.fillRect(-EDGE, road - 15, EDGE * 2, 30);
      c.fillRect(road - 15, -EDGE, 30, EDGE * 2);
    });

    // Dashed center lines stop at every intersection.
    c.fillStyle = "#e9e4cd";
    ROADS.forEach(function (road) {
      for (var pos = -EDGE + 5; pos < EDGE - 3; pos += 10) {
        if (ROADS.some(function (crossing) { return Math.abs(pos - crossing) < 27; })) continue;
        c.fillRect(pos, road - 0.45, 4.6, 0.9);
        c.fillRect(road - 0.45, pos, 0.9, 4.6);
      }
    });

    // Parking bays along the south side of each horizontal road.
    c.strokeStyle = "rgba(255,255,255,0.45)";
    c.lineWidth = 0.5;
    ROADS.forEach(function (roadY) {
      for (var x = -EDGE + 8; x <= EDGE - 8; x += 11) {
        if (ROADS.some(function (roadX) { return Math.abs(x - roadX) < 34; })) continue;
        c.beginPath();
        c.moveTo(x, roadY + 7.5);
        c.lineTo(x, roadY + 14.6);
        c.stroke();
      }
    });

    // Crosswalks at every intersection.
    c.fillStyle = "rgba(255,255,255,0.80)";
    ROADS.forEach(function (ix) {
      ROADS.forEach(function (iy) {
        [-26, 18].forEach(function (offsetX) {
          for (var y = iy - 13; y < iy + 13; y += 4.4) c.fillRect(ix + offsetX, y, 8, 2.3);
        });
        [-26, 18].forEach(function (offsetY) {
          for (var x = ix - 13; x < ix + 13; x += 4.4) c.fillRect(x, iy + offsetY, 2.3, 8);
        });
      });
    });

    // Lot edges sit beyond the sidewalk, not on the road centerlines.
    // The gap between intervals is the road plus its sidewalks (40 units).
    var lots = [[-EDGE, -200], [-160, -20], [20, 160], [200, EDGE]];
    var roofs = [["#8f3b26", "#b5563a"], ["#3f5a78", "#55779c"], ["#6b4a2a", "#8a6238"]];
    for (var bx = 0; bx < lots.length; bx++) {
      for (var by = 0; by < lots.length; by++) {
        var left = lots[bx][0], right = lots[bx][1];
        var top = lots[by][0], bottom = lots[by][1];
        var width = right - left, height = bottom - top;
        var houseXs = width > 100 ? [left + 8, right - 31] : [left + (width - 23) / 2];

        // Put houses inside each lot, along its north and south road edges.
        var rows = [
          { y: top + 8, pathTop: true },
          { y: bottom - 21, pathTop: false }
        ];
        rows.forEach(function (row, yi) {
          houseXs.forEach(function (hx, xi) {
            var roof = roofs[(bx * 3 + by * 2 + xi + yi) % roofs.length];
            drawHouse(c, hx, row.y, roof[0], roof[1], row.pathTop);
          });
        });

        // Keep trees in the middle of the larger lots, clear of house rows.
        if (width > 100 && height > 100) {
          drawTree(c, left + width / 2, top + height / 2, 0.95);
        }
      }
    }
    c.restore();
  }

  GTB.map = { drawGround: drawGround, drawMap: drawMap };
})(window.GTB = window.GTB || {});
