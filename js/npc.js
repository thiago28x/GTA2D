/* ============================================================
   npc.js — simple NPC cars that drive around the world
   ============================================================ */

(function (GTB) {
  "use strict";

  // NPC car configuration
  GTB.NPC = GTB.NPC || {};

  // Number of NPC cars
  GTB.NPC.count = 3;

  // NPC car colors from the palette
  GTB.NPC.colors = ["#d92b2b", "#2b59d9", "#1faa59", "#f0b400"];

  // Initialize NPC cars
  function init() {
    // Ensure state.npcCars array exists
    if (!GTB.state.npcCars) {
      GTB.state.npcCars = [];

      // World boundaries (same as player car)
      var WORLD_LIMIT = 260;

      for (var i = 0; i < GTB.NPC.count; i++) {
        var angle = Math.random() * 360;
        var speed = (Math.random() - 0.5) * 2; // -1 to 1
        var carX = Math.random() * 200 - 100; // random start in center area
        var carY = Math.random() * 200 - 100;

        GTB.state.npcCars.push({
          id: i,
          angle: angle,
          carX: carX,
          carY: carY,
          carVel: speed,
          color: GTB.NPC.colors[i % GTB.NPC.colors.length],
          // Random turning rate, slower than player for variety
          turnRate: 1.5 + Math.random() * 1.0,
          // Random acceleration changes
          accelVar: (Math.random() - 0.5) * 0.1
        });
      }
    }
  }

  // Update all NPC cars
  function update(dt) {
    var s = GTB.state;
    var WORLD_LIMIT = 260;

    // Initialize if needed
    if (!s.npcCars) {
      init();
    }

    s.npcCars.forEach(function (car) {
      // Simple AI: randomly decide to accelerate, brake, or turn
      // Change decision every 60-180 frames
      car.decisionTimer = (car.decisionTimer || 0) - dt;
      if (car.decisionTimer <= 0) {
        // Make a new random decision
        var choice = Math.random();
        if (choice < 0.45) {
          // Accelerate forward
          car.targetVel = 1.5 + Math.random() * 1.0;
        } else if (choice < 0.85) {
          // Brake / reverse
          car.targetVel = -(Math.random() * 1.0);
        } else {
          // Keep current speed
          car.targetVel = car.carVel;
        }
        // Random turn
        car.targetAngleTurn = (Math.random() - 0.5) * 30; // degrees per update
        car.decisionTimer = 60 + Math.random() * 120;
      }

      // Smoothly interpolate velocity toward target
      car.carVel = car.carVel + (car.targetVel - car.carVel) * 0.1;

      // Apply steering based on speed (slower turning when fast)
      var speedFactor = Math.min(1, Math.abs(car.carVel) / 2);
      var steering = 1.5 + speedFactor * 1.0;
      car.angle = car.angle + car.targetAngleTurn * steering;

      // Normalize angle
      car.angle = ((car.angle % 360) + 360) % 360;

      // Move the car
      var rad = car.angle * Math.PI / 180;
      car.carX += Math.sin(rad) * car.carVel * dt;
      car.carY -= Math.cos(rad) * car.carVel * dt;

      // World boundaries - wrap around or stop
      if (car.carX < -WORLD_LIMIT) {
        car.carX = WORLD_LIMIT;
        car.carVel = -car.carVel * 0.5; // bounce with energy loss
      }
      if (car.carX > WORLD_LIMIT) {
        car.carX = -WORLD_LIMIT;
        car.carVel = -car.carVel * 0.5;
      }
      if (car.carY < -WORLD_LIMIT) {
        car.carY = WORLD_LIMIT;
        car.carVel = -car.carVel * 0.5;
      }
      if (car.carY > WORLD_LIMIT) {
        car.carY = -WORLD_LIMIT;
        car.carVel = -car.carVel * 0.5;
      }
    });
  }

  // Draw an NPC car on the given context
  function drawNPCCar(ctx, cx, cy, scale, angDeg, gapPx) {
    var layers = GTB.state.layers;
    var W = GTB.W, H = GTB.H;
    var rad = angDeg * Math.PI / 180;

    for (var z = 0; z < layers.length; z++) {
      ctx.save();
      ctx.translate(cx, cy - z * gapPx * scale);
      ctx.rotate(rad);
      ctx.drawImage(layers[z], -W * scale / 2, -H * scale / 2, W * scale, H * scale);
      ctx.restore();
    }
  }

  // Draw all NPC cars - needs canvas context and rendering params passed in
  function drawNPCCars(ctx, cx, cy, scale, camAngle, tilt, playerCarX, playerCarY) {
    var s = GTB.state;

    if (!s.npcCars) return;

    // Apply same transform as map: translate to center, scale, rotate, translate to player pos
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, tilt);
    ctx.rotate(-camAngle * Math.PI / 180);
    // Now we're in world coords centered on player at (0,0)
    // Apply world-to-screen scale (same as map)
    ctx.scale(scale, scale);
    // Translate to player world position (so player is at 0,0 in world coords)
    ctx.translate(-playerCarX, -playerCarY);

    s.npcCars.forEach(function (car) {
      // car.carX, car.carY are absolute world coordinates
      // Relative to player: (car.carX - playerCarX, car.carY - playerCarY)
      // But since we already translated by -playerCarX, -playerCarY,
      // the NPC position is just its absolute world coords
      var carScale = 0.4; // NPC slightly smaller relative to player

      // Draw at NPC's world position (already transformed)
      drawNPCCar(ctx, car.carX, car.carY, carScale, car.angle - camAngle, s.gap / scale);
    });

    ctx.restore();
  }

  // Expose the function to be called from render
  GTB.npc = { init: init, update: update, drawNPCCars: drawNPCCars };
})(window.GTB = window.GTB || {});