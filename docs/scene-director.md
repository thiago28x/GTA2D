# Turbo Vice Scene Director

Direct disposable Solo takes in the actual game world. This is a local capture API, not an online NPC or dialogue editor. The host must be loopback, serving a developer checkout, and the page must explicitly opt into both Solo and director mode.

1. Start `bun run dev:memory`.
2. Open `http://127.0.0.1:5173/game.html?offline=1&director=1`.
3. Play the example via the browser console or capture runner:

```js
await window.__TV_DIRECTOR__.play("dance-floor-audit");
```

For filming, `prepare(sceneIdOrObject)` loads the authored location and holds the camera and actors on their marks. `play()` runs in real time; `seek(seconds)` previews a specific moment and pauses. Use the fixed-step workflow below for delivery; `status()` reports elapsed time and `stop()` or Escape clears the staged cast, text and camera override. The end of the take also cleans up automatically. Leaving the capture tab discards its Solo wallet, contact, outfit and room state. The ordinary game keeps its existing menus, cast and persistence.

## Author a take

The sample in [director-scenes.js](../game3d/director-scenes.js) is a 10.5-second exchange at Bad Influence Nightclub. Pass another version-1 scene object to `prepare` or `play` without changing game code. Required fields are `id`, `regionId`, `duration` (seconds), `venue`, `camera`, and `actors`. Choose the map through `regionId` in the page URL. Use `venue: {doorId: "..."}` for a placed entrance or `venue: {street: [x,z]}` for an outdoor mark. Optional `hour` locks the light, and `hideCrowd` removes ambient extras from the frame. Inside, positions are room-local; outside, use world coordinates near the street mark.

Each actor has an `id`, a Director or stock NPC `preset`, `x`, `z`, and a `heading` in radians (zero faces +Z). The opening camera is `{eye:[x,y,z],target:[x,y,z],fov:45}`. Each cue has a numeric `at` time, a `type`, and these fields:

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
tv.presets();                    // supported looks, by stable ID
tv.emotes();                     // gesture IDs and native durations in seconds
await tv.prepare("dance-floor-audit");
tv.seek(8.9);                    // inspect the punchline or check caption/camera composition
```

For a new shoot, clone the sample as a plain scene object. Give it a new ID; replace the venue with a discovered door; cast by known preset ID; stage the poses; write the lines and timings. Custom IDs are just labels for the actors in that take. The stage clones their looks and never changes residents, relationship stats or normal dialogue. Prefer one speaker at a time and leave time to read the last line. For a new interior use its floor plan and a framing preview instead of assuming the nightclub coordinates fit. Camera and actor marks use the same coordinates. Take limits are 1–120 seconds, 16 actors, 180 cues and 100 characters per overhead line.

## Capture casting

Use `capture_blue_hawaiian` for the protagonist in every take unless the requested story explicitly calls for another look. It is the normal player rig in a blue tropical-print shirt, jeans and light shoes; it is only a staged preset and never updates a player profile. For nightlife, start with established adult feminine party looks such as `miami_glam`, `y2k_party`, `fishnet_clubber`, `goth_baddie`, `neon_club` and `rave_girl`, not generic street or beach presets. Cast the speaking lead deliberately and check faces, outfits, and any extra in the portrait frame. If an extra blocks the actors, move the shot or stage the desired background in the disposable take; don't replace the real venue staff.

## Recording: Music ON, zero stutter

Use a fresh throwaway Solo profile in a focused browser. Record the actual engine mix with **Music ON**, music and SFX sliders above zero, and no browser mute. Use only authorized project audio; never substitute a soundtrack. Do not ship a silent version or a take with capture lag. The Director API does not record or upload by itself.

1. **Prepare and warm up.** Start in portrait (540×960 captures cleanly upscaled to 1080×1920; use native if practical). Use an actual click/key gesture before `tv.prepare(scene)` to unlock the audio context. Wait for the scene and transition to settle. At a club, verify the correct venue track is playing and its media clock is advancing. Preview the start and dialogue beats; let shaders, actors and overlays draw before filming.
2. **Record the game mix at normal speed.** In the disposable capture tab, mirror the browser's actual WebAudio output by connecting each engine node routed to `audioContext.destination` to a `MediaStreamAudioDestinationNode` as well. Leave the original output connected. Record that stream with `MediaRecorder` (stereo Opus), begin at the `tv.play()` cue, and keep a short tail. Record the audio-clock offset between recorder start and the take start; trim only that offset at mux. A verified browser/system capture of the same in-game mix is also fine. Don't download or lay in the song separately: this should preserve venue music, ambience and effects at their in-game balance.
   For Bad Influence's music-reactive wall, include `debug=1` in the local Director URL. Sample `__TV_DEBUG__.getClubMusicPulse()` (`bass`, `accent` and a copy of the eight `bands` values) on each real-time render of the audio pass, with the same AudioContext clock and take start used for the audio trim. Keep these measurements with that particular audio file; a separate playback of the same song can start mid-loop at a different position.

3. **Frame-step the video separately.** Prepare the same scene again after the audio pass. In the capture tab only, hold native `requestAnimationFrame` delivery and queue callbacks for manual dispatch. Advance both the rAF timestamp and `performance.now()` by exactly `1000 / 30` ms for each tick so ambient dancers, particles and lighting advance with the actors. Discard some warmup renders (the verified nightclub retake used 12). At frame `i`, call `tv.seek(i / 30)`, run exactly one queued tick, then wait for the real composited PNG screenshot before advancing to the next frame. Include DOM captions, not just the WebGL canvas. For Bad Influence, interpolate the recorded pulse measurements at that same `i / 30` take time and call `__TV_DEBUG__.setClubMusicPulseForCapture({bass,accent,bands})` before each stepped frame. Pass `null` afterward to restore live response. Don't let the fixed-step export resample an unrelated real-time playback clock. Export one frame for each target time; never fill missed timestamps by repeating frames from a real-time recording. Slow capture is fine; delivered playback must be smooth.
4. **Mux and verify.** Encode equal-duration video and audio as H.264/AAC MP4 with yuv420p and fast start. Example for the 10.5-second take, with numbered PNGs starting at 0000 and `AUDIO_OFFSET` set to the measured trim in seconds:

```bash
ffmpeg -framerate 30 -i frames/%04d.png \
  -ss "${AUDIO_OFFSET:-0}" -i engine-sound.webm \
  -map 0:v:0 -map 1:a:0 -t 10.5 -vf "scale=1080:1920:flags=neighbor,setsar=1" \
  -r 30 -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart take.mp4
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,channels,duration take.mp4
ffmpeg -v error -i take.mp4 -map 0:v:0 -f framemd5 -
ffmpeg -hide_banner -i take.mp4 -vn -af "silencedetect=n=-50dB:d=0.12,volumedetect" -f null -
```

Check decoded frame count, uniform frame timestamps and no unintended repeated frames, especially the first three seconds. Play the opening, middle and end and listen for the intended location audio, no silent gaps or clipping, and timing aligned to the take. Gain can be adjusted in the export without changing the engine mix. Check captions and framing before delivering the actual MP4. The corrected Dance Floor Audit was verified at 1080×1920, 10.5 seconds, **315 distinct decoded frames at 30 fps** (90 in the first three seconds), with the actual Bad Influence music in the stereo engine recording.

**Common blockers.** No API: confirm exact localhost/127.0.0.1, a dev/local server and both query flags. Wrong map: change `regionId` in the URL. Missing door: call `venues()` again; renamed or deleted authored objects aren't guessed. Busy/timeout: wait for the room fade or reload the disposable tab. Esc or `stop()` resets the take. If a club is silent, check Music ON, a focused tab, an unlocked running AudioContext, and that the actual venue audio element is advancing. If the browser stutters, retake with fixed steps instead of hiding gaps in the encode. For a wide portrait camera, test the near foreground and cropped edges; adjust the camera and retake, not the production graphics.
