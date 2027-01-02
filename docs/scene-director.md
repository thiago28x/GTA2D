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

## Agent quickstart

**Select the checkout.** Use the dev checkout containing the director commits. Keep production untouched. If port 5173 is in use, start a separate memory server using `bun server/local-game.js 5197` with `DATABASE_URL` empty, and use that same port in the URL. Don't stop another agent's server.

**Discover, don't guess.** Wait for `window.__TV_DIRECTOR__`, then use:

```js
const tv = window.__TV_DIRECTOR__;
tv.list();                       // built-in scene IDs
tv.venues();                     // real authored door IDs, labels and street anchors for this map
tv.presets();                    // supported stock looks, by stable ID
tv.emotes();                     // gesture IDs and native durations in seconds
await tv.prepare("dance-floor-audit");
tv.seek(5.3);                    // inspect the punchline or check caption/camera composition
```

For a new shoot, clone the sample as a plain scene object. Give it a new ID; replace the venue with a discovered door; cast by known preset ID; stage the poses; write the lines and timings. Custom IDs are just labels for the actors in that take. The stage clones their looks and never changes residents, relationship stats or normal dialogue. Prefer one speaker at a time and leave time to read the last line. For a new interior use its floor plan and a framing preview instead of assuming the nightclub coordinates fit. Camera and actor marks use the same coordinates. Take limits are 1–120 seconds, 16 actors, 180 cues and 100 characters per overhead line.

**Capture and deliver.** Use the normal game browser with a fresh throwaway profile. For Reels/Shorts, start with a portrait viewport at 540×960 (fast) or 1080×1920 (native). Prepare and seek to a few beats to confirm captions and faces are visible; when ready, start browser video or composited-frame capture, then call `await tv.play()`. The state changes to `finished` once the exact scene duration is reached. Stop recording and trim to the start/end of that take; exclude the initial load and the restored game HUD. For frame capture, retain presentation timestamps instead of treating uneven browser frame arrivals as a fixed framerate. Encode H.264 MP4 with yuv420p, fast start, and the requested duration. Example for portrait input, trimming a take that starts at 1.2 seconds:

```bash
ffmpeg -ss 1.2 -i capture.webm -t 7.8 -vf "scale=1080:1920:flags=neighbor,setsar=1" \
  -r 30 -c:v libx264 -pix_fmt yuv420p -movflags +faststart -an take.mp4
ffprobe -v error -show_entries stream=width,height,r_frame_rate:format=duration take.mp4
```

Keep original game audio off unless requested and cleared. Review the opening, punchline and last frame, then send the actual MP4 rather than the capture script. No dashboard, recording automation, upload, or publishing is triggered by this API.

**Common blockers.** No API: confirm exact localhost/127.0.0.1, a dev/local server and both query flags. Wrong map: change `regionId` in the URL. Missing door: call `venues()` again; renamed or deleted authored objects aren't guessed. Busy/timeout: wait for the room fade or reload the disposable tab. Esc or `stop()` resets the take. For a wide portrait camera, test the near foreground and cropped edges; adjust the camera and retake, not the production graphics.
