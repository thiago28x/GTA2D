/* ============================================================
   physics.js — simple, forgiving arcade driving (WASD)
   ============================================================ */
(function (GTB) {
  "use strict";

  // Speeds and acceleration are tuned around one 60 Hz frame.
  var ACCEL = 0.055;
  var REVERSE_ACCEL = 0.035;
  var BRAKE = 0.13;
  var MAX_FWD = 2.8;
  var MAX_REV = -1.15;
  var COAST = 0.985;
  var STOP_SPEED = 0.008;
  var TURN_RATE = 2.2;
  // Keep the car inside the expanded 540 x 540 world (map edge is 270).
  var WORLD_LIMIT = 260;
  var CAR_RADIUS = 7.5;

  function updateCar(dt) {
    var s = GTB.state;
    // dt is measured in 60 Hz frames so these values feel the same on any display.
    dt = Math.max(0, Math.min(dt || 1, 3));

    var forward = !!s.keys.w;
    var reverse = !!s.keys.s;

    if (forward && reverse) {
      // Holding both pedals gives a firm, predictable stop.
      s.carVel = moveTowardZero(s.carVel, BRAKE * dt);
    } else if (forward) {
      // W brakes first when rolling backward, then accelerates forward.
      s.carVel = s.carVel < 0
        ? moveTowardZero(s.carVel, BRAKE * dt)
        : Math.min(MAX_FWD, s.carVel + ACCEL * dt);
    } else if (reverse) {
      // S is a strong brake while moving forward, then a gentle reverse gear.
      s.carVel = s.carVel > 0
        ? moveTowardZero(s.carVel, BRAKE * dt)
        : Math.max(MAX_REV, s.carVel - REVERSE_ACCEL * dt);
    } else {
      // Letting go of the pedals coasts smoothly, with a little rolling drag.
      s.carVel *= Math.pow(COAST, dt);
      if (Math.abs(s.carVel) < STOP_SPEED) s.carVel = 0;
    }

    // Steering builds with speed, but still works at a crawl for easy parking.
    var speedRatio = Math.min(1, Math.abs(s.carVel) / MAX_FWD);
    var steering = 0.45 + speedRatio * 0.55;
    var steerDir = s.carVel < -0.04 ? -1 : 1;
    if (s.keys.a) s.angle -= TURN_RATE * steering * steerDir * dt;
    if (s.keys.d) s.angle += TURN_RATE * steering * steerDir * dt;
    s.angle = GTB.util.norm360(s.angle);

    if (Math.abs(s.carVel) > 0) {
      var rad = s.angle * Math.PI / 180;
      var dirX = Math.sin(rad);
      var dirY = -Math.cos(rad);
      s.carX += dirX * s.carVel * dt;
      s.carY += dirY * s.carVel * dt;

      resolveBuildingCollisions(s, dirX, dirY);

      // Hitting the edge stops the car instead of letting it push against a wall.
      if (s.carX < -WORLD_LIMIT || s.carX > WORLD_LIMIT) {
        s.carX = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, s.carX));
        s.carVel = 0;
      }
      if (s.carY < -WORLD_LIMIT || s.carY > WORLD_LIMIT) {
        s.carY = Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, s.carY));
        s.carVel = 0;
      }
    }
  }

  function resolveBuildingCollisions(s, dirX, dirY) {
    if (!GTB.map || !GTB.map.getColliders) return;
    var colliders = GTB.map.getColliders();

    for (var i = 0; i < colliders.length; i++) {
      var box = colliders[i];
      var closestX = Math.max(box.minX, Math.min(box.maxX, s.carX));
      var closestY = Math.max(box.minY, Math.min(box.maxY, s.carY));
      var dx = s.carX - closestX;
      var dy = s.carY - closestY;
      var distSq = dx * dx + dy * dy;

      if (distSq >= CAR_RADIUS * CAR_RADIUS) continue;

      var nx, ny, pen;
      if (distSq > 1e-6) {
        var dist = Math.sqrt(distSq);
        nx = dx / dist;
        ny = dy / dist;
        pen = CAR_RADIUS - dist;
      } else {
        // Car center is inside the AABB: push out through nearest face
        var left = s.carX - box.minX;
        var right = box.maxX - s.carX;
        var top = s.carY - box.minY;
        var bottom = box.maxY - s.carY;
        var minSide = Math.min(left, right, top, bottom);
        if (minSide === left) { nx = -1; ny = 0; pen = left + CAR_RADIUS; }
        else if (minSide === right) { nx = 1; ny = 0; pen = right + CAR_RADIUS; }
        else if (minSide === top) { nx = 0; ny = -1; pen = top + CAR_RADIUS; }
        else { nx = 0; ny = 1; pen = bottom + CAR_RADIUS; }
      }

      s.carX += nx * pen;
      s.carY += ny * pen;

      // Damp speed proportionally to how head-on the impact is so grazing slides smoothly
      var vx = dirX * s.carVel;
      var vy = dirY * s.carVel;
      var intoWall = -(vx * nx + vy * ny);
      if (intoWall > 0 && Math.abs(s.carVel) > 0.01) {
        var impactRatio = Math.min(1, intoWall / Math.abs(s.carVel));
        s.carVel *= 1 - impactRatio * 0.75;
        if (Math.abs(s.carVel) < STOP_SPEED) s.carVel = 0;
      }
    }
  }

  function moveTowardZero(value, amount) {
    if (value > 0) return Math.max(0, value - amount);
    if (value < 0) return Math.min(0, value + amount);
    return 0;
  }

  GTB.physics = { updateCar: updateCar };
})(window.GTB = window.GTB || {});
