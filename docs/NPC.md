# NPC Cars — Simple NPC Car System

## Overview

A lightweight system that adds **NPC cars** (3 simple conversible cars) driving around the game world in `GTA2D`. It follows the existing GTB sprite-stacking style: no 3D models, no external assets beyond the player car's 7 layers, and no server needed.

## Files Changed / Created

| File | Purpose |
|---|---|
| `js/npc.js` *(new)* | NPC module: config, init, update(dt), drawNPCCars(ctx, cx, cy, scale, camAngle, tilt, playerCarX, playerCarY) |
| `index.html`, `debugger.html` | Added `<script src="js/npc.js"></script>` before main.js |
| `main.js` | Calls `GTB.npc.init()` during boot |
| `render.js` | Calls `GTB.npc.update(dt)` each frame and draws NPCs after the player car |

## How It Works

### State (`GTB.state.npcCars`)
An array of objects created in `npc.js::init()`:
```js
{
  id: i,
  angle: random 0-359,
  carX: random -100..100,
  carY: random -100..100,
  carVel: random -1..1,
  color: palette[i % palette.length],
  turnRate: 1.5 + rand(0,1),
  accelVar: random(-0.05, 0.05)
}
```

### Update Loop (`update(dt)`)
Runs every render frame via `frame(timestamp)` → `previousFrameTime` delta.
For each NPC:
1. Decide action (accelerate forward, brake/reverse, keep speed) randomly every ~60–180 frames.
2. Interpolate velocity toward target smoothly.
3. Steering = base 1.5° + speedFactor * 1.0 (slower turning when fast).
4. Move: `carX += sin(angle*π/180) * carVel * dt`, `carY -= cos(...) * carVel * dt`.
5. Bounce off world limits (±260): clamp position and halve velocity on hit.

### Drawing (`drawNPCCars`)
Uses the **exact same transform as map.js**:
```
save(); translate(cx,cy); scale(1,tilt); rotate(-camAngle*π/180);
scale(worldScale,worldScale); translate(-playerCarX,-playerCarY);
draw each layer; restore();
```
- Player car uses `carScale = s.mapOn ? scale*0.4 : scale` (full size).
- NPCs use `carScale = 0.4` (smaller, visually distinct).
- Colors come from `GTB.NPC.colors` (red, blue, green, yellow).

## Running

No build step required. Open `index.html` directly in a browser:

- **Quick:** double-click `index.html` in `C:\Users\thiag\Documents\2027\GTA2D`.
- **Or serve locally:** `cd C:\Users\thiag\Documents\2027\GTA2D && py -m http.server 8000` then visit `http://localhost:8000/index.html`.

The server already serves all JS/CSS modules (verified: GET `/js/npc.js HTTP/200`, etc.).

## Controls

- **WASD** drives the player car (existing).
- **← →** rotates player.
- **← ↑ ↓ ↕** rotates NPCs too (pointer drag updates `s.angle` and `s.tilt`).
- **Spin / Orbit / Map buttons** toggle state flags.
- Press **Enter** to export PNG sprites or car frame.

## Extending

- Add more NPCs: change `GTB.NPC.count` in `npc.js`.
- Change colors: edit `GTB.NPC.colors`.
- Adjust AI: modify decision thresholds in `update()`.
- For ESM/migrations: add `type="module"` to `<script>` tags per README conventions.