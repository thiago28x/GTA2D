// Playable arcade minigames, pure logic + canvas painting so they can be
// unit-tested without a renderer. The cabinet screen is a tiny pixel canvas
// (see game3d/arcade-cabinet.js); games paint in that pixel space.
// One game per cabinet variant. "space" is live; racer/fruit stay in attract
// mode until their games are written here.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// --- Star Invaders: mega-simple Space Invaders ----------------------------
// Move with A/D or arrows, fire with Space/W. Clear the wave to level up,
// three lives, invaders reaching the ship ends the run.
export function createStarInvaders({ width = 96, height = 54 } = {}) {
  const COLS = 6, ROWS = 3;
  const state = {
    width, height, score: 0, lives: 3, level: 1, over: false, won: false,
    shipX: width / 2, cooldown: 0, invuln: 0, time: 0,
    bullets: [], bombs: [], invaders: [], dir: 1, stepTimer: 0,
  };
  function wave() {
    state.invaders = [];
    for (let row = 0; row < ROWS; row++)
      for (let col = 0; col < COLS; col++)
        state.invaders.push({ x: 14 + col * 12, y: 10 + row * 8, row, alive: true });
    state.dir = 1;
    state.bullets = [];
    state.bombs = [];
  }
  wave();

  function update(dt, input = {}) {
    if (state.over) return state;
    state.time += dt;
    state.cooldown = Math.max(0, state.cooldown - dt);
    state.invuln = Math.max(0, state.invuln - dt);
    const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    state.shipX = clamp(state.shipX + move * 55 * dt, 5, width - 5);
    if (input.fire && state.cooldown <= 0) {
      state.bullets.push({ x: state.shipX, y: height - 9 });
      state.cooldown = .28;
    }
    for (const b of state.bullets) b.y -= 85 * dt;
    state.bullets = state.bullets.filter(b => b.y > 2);
    for (const b of state.bombs) b.y += 34 * dt;
    state.bombs = state.bombs.filter(b => b.y < height - 2);

    // Formation marches sideways, drops and reverses at the edges, and
    // speeds up as it thins out.
    const alive = state.invaders.filter(i => i.alive);
    if (!alive.length) {
      state.level++;
      state.score += 100;
      wave();
      return state;
    }
    state.stepTimer -= dt;
    if (state.stepTimer <= 0) {
      state.stepTimer = Math.max(.08, .42 - state.level * .04 - (COLS * ROWS - alive.length) * .012);
      const edge = state.dir > 0
        ? Math.max(...alive.map(i => i.x)) >= width - 8
        : Math.min(...alive.map(i => i.x)) <= 8;
      if (edge) {
        state.dir *= -1;
        for (const i of alive) i.y += 4;
      } else {
        for (const i of alive) i.x += state.dir * 3;
      }
      // A random front invader drops a bomb.
      const shooter = alive[Math.floor(Math.random() * alive.length)];
      if (shooter && state.bombs.length < 3 && Math.random() < .75)
        state.bombs.push({ x: shooter.x, y: shooter.y + 4 });
    }
    if (alive.some(i => i.y >= height - 13)) {
      state.over = true;
      return state;
    }

    for (const b of state.bullets) {
      const hit = alive.find(i => Math.abs(i.x - b.x) < 5 && Math.abs(i.y - b.y) < 4);
      if (hit) {
        hit.alive = false;
        b.y = -99;
        state.score += (ROWS - hit.row) * 10;
      }
    }
    state.bullets = state.bullets.filter(b => b.y > 2);

    if (state.invuln <= 0) {
      const hit = state.bombs.find(b => Math.abs(b.x - state.shipX) < 5 && b.y > height - 10);
      if (hit) {
        state.bombs = state.bombs.filter(b => b !== hit);
        state.lives--;
        state.invuln = 1.2;
        if (state.lives <= 0) state.over = true;
      }
    }
    return state;
  }

  function paint(c) {
    c.fillStyle = "#10162b";
    c.fillRect(0, 0, width, height);
    for (let i = 0; i < 22; i++) {
      c.fillStyle = i % 3 ? "#39466e" : "#8fa3d9";
      c.fillRect((i * 37) % width, (i * 23 + Math.floor(state.time * 6)) % height, 1, 1);
    }
    const palette = ["#8cc6b0", "#e5a1a0", "#f2ce9c"];
    for (const inv of state.invaders) {
      if (!inv.alive) continue;
      c.fillStyle = palette[inv.row % palette.length];
      // Chunky invader: body, eyes, legs that shuffle with the march.
      c.fillRect(inv.x - 4, inv.y - 3, 8, 5);
      c.fillRect(inv.x - 5, inv.y - 1, 1, 3);
      c.fillRect(inv.x + 4, inv.y - 1, 1, 3);
      const leg = Math.floor(state.time * 4) % 2;
      c.fillRect(inv.x - 4 + leg, inv.y + 2, 2, 2);
      c.fillRect(inv.x + 2 - leg, inv.y + 2, 2, 2);
      c.fillStyle = "#10162b";
      c.fillRect(inv.x - 3, inv.y - 2, 2, 2);
      c.fillRect(inv.x + 1, inv.y - 2, 2, 2);
    }
    c.fillStyle = "#ffe9a8";
    for (const b of state.bullets) c.fillRect(b.x - .5, b.y - 3, 1, 4);
    c.fillStyle = "#ff7b7b";
    for (const b of state.bombs) c.fillRect(b.x - .5, b.y, 1, 3);
    if (state.invuln <= 0 || Math.floor(state.time * 10) % 2) {
      c.fillStyle = "#7df2c8";
      c.fillRect(state.shipX - 5, height - 6, 10, 3);
      c.fillRect(state.shipX - 2, height - 9, 4, 3);
      c.fillRect(state.shipX - .5, height - 11, 1, 2);
    }
    c.fillStyle = "#d5c89d";
    c.font = "bold 6px monospace";
    c.textAlign = "left";
    c.fillText(String(state.score).padStart(5, "0"), 2, 7);
    c.textAlign = "right";
    c.fillText("♥".repeat(Math.max(0, state.lives)), width - 2, 7);
    c.textAlign = "center";
    c.fillStyle = "#8fa3d9";
    c.fillText("LV " + state.level, width / 2, 7);
    if (state.over) {
      c.fillStyle = "rgba(8,10,24,.72)";
      c.fillRect(0, height / 2 - 11, width, 22);
      c.fillStyle = "#ff7b7b";
      c.font = "bold 9px monospace";
      c.fillText("GAME OVER", width / 2, height / 2 + 1);
      c.fillStyle = "#d5c89d";
      c.font = "bold 6px monospace";
      c.fillText("E TO STEP AWAY", width / 2, height / 2 + 9);
    }
  }

  return { state, update, paint };
}

const GAMES = { space: createStarInvaders };
export const createArcadeGame = variant => GAMES[variant]?.() ?? null;
