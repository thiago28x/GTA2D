# Turbo Vice Scene Director

Direct disposable Solo takes in the actual game world. This is a local capture API, not an online NPC or dialogue editor. The host must be loopback, serving a developer checkout, and the page must explicitly opt into both Solo and director mode.

1. Start `bun run dev:memory`.
2. Open `http://127.0.0.1:5173/game.html?offline=1&director=1`.
3. Play the example via the browser console or capture runner:

```js
await window.__TV_DIRECTOR__.play("dance-floor-audit");
```

For filming, `prepare(sceneIdOrObject)` loads the authored location and holds the camera and actors on their marks. Start your capture, then call `play()`. `seek(seconds)` previews a specific moment and pauses; `status()` reports elapsed time and `stop()` or Escape clears the staged cast, text and camera override. The end of the take also cleans up automatically. Leaving the capture tab discards its Solo wallet, contact, outfit and room state. The ordinary game keeps its existing menus, cast and persistence.

## Author a take

The sample in [director-scenes.js](../game3d/director-scenes.js) is a 7.8-second exchange at Bad Influence Nightclub. Pass another version-1 scene object to `prepare` or `play` without changing game code. Required fields are `id`, `regionId`, `duration` (seconds), `venue`, `camera`, and `actors`. Choose the map through `regionId` in the page URL. Use `venue: {doorId: "..."}` for a placed entrance or `venue: {street: [x,z]}` for an outdoor mark. Optional `hour` locks the light, and `hideCrowd` removes ambient extras from the frame. Inside, positions are room-local; outside, use world coordinates near the street mark.

Each actor has an `id`, a stock NPC `preset`, `x`, `z`, and a `heading` in radians (zero faces +Z). The opening camera is `{eye:[x,y,z],target:[x,y,z],fov:45}`. Each cue has a numeric `at` time, a `type`, and these fields:

| Cue | Fields |
| --- | --- |
| `say` | `actor`, `text`, `seconds`. Literal overhead caption; no dialogue menus, chat broadcast or voice. |
| `emote` | `actor`, `clip` (such as `wave`, `shrug`, `sass`, `chuckle` or `shy`), optional `seconds`. |
| `move` | `actor`, `x`, `z`, optional `seconds` and `heading`. Use clear paths; no pathfinding or physics is applied to staged actors. |
| `face` | `actor`, `heading`, optional `seconds`. |
| `camera` | `eye`, `target`, optional `fov`. Instant cut. |

The capture runner controls viewport/aspect ratio and encoding; this backend doesn't upload or record anything on its own.
