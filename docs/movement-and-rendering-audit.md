# Player movement and city rendering audit

Baseline commit `65ee9f7` on dev. The measurements below use the client and room together unless marked as static scenery.

## Movement state

- Walking and swimming now use the same vehicle footprint as the server, including occupied vehicles. Both sides use the same road samples, poles and lamp positions.
- Boarding and leaving a car retire queued controls from the old mode. A snapshot that predates boarding cannot reconcile the newly selected car against a parked position. A fresh welcome clears the previous driving state.
- The server resolves vehicle contacts and publishes the final positions of both drivers. A client returning to an area receives updated parked positions even if the car stopped moving while out of range.

## Prediction and networking

### Delayed walking and vehicle updates

The room retains the newest 200 ms of queued controls. Superseded commands are retired without adding simulation time. A prolonged outage can still require a position correction. On foot, the client reconciles once per rendered frame against the newest usable snapshot and skips poses that need input history it no longer has.

Enter and exit requests carry a connection-local action ID. The room echoes it in the requesting player's snapshots after deciding the action, including rejections. The client keeps processing other world events while it waits. A later acknowledged input also proves that the ordered socket passed the request on older servers. A final partial walking input goes out before boarding. When that approach needs another simulation tick to reach the door, the room retries once with normal distance, occupancy and mission checks.

For a phone check, use the updated client and room at 2 px. Sprint, reverse direction, stop, and board a parked car at the edge of reach. Repeat during network jitter, then exit and immediately re-enter. Check for old steps playing after release and for unexpected seat changes. A second player taking the seat first must still prevent entry.

### Fixed-step movement

At 14 FPS the old 50 ms frame cap accounted for just 700 ms of movement per second. The server could also consume part of an input and acknowledge the whole sequence. That made some movement disappear from replay. During a late frame, the server could additionally apply idle braking.

Movement now catches up for up to 200 ms using steps no longer than 50 ms. The room uses elapsed time to schedule fixed ticks and caps catch-up at four ticks. Server time credit is bounded and ordinary movement commands wait for enough credit to run in full. On a mode transition, obsolete queued commands are intentionally discarded.

Replay includes the unsent fraction of a frame. Snapshots include the player's velocity and vehicle bump velocity when applicable. Walking integrates the acceleration ramp and driving samples the midpoint of a turn. These changes reduce differences between display and simulation rates. Roll out the client, shared modules and server together.

## Rendering

Static batches respect distance culling, fence detail levels, layers, materials and shadow flags. Road batches are split into 24 m cells. Windows with individual night lighting, wheel pivots, rotors and suspension remain independent. Only gameplay uses the merged geometry. The editor retains the individual pieces. Color and outline passes share one shadow update and one scene transform update. Pixel scale, draw distance, outline strength and shadow resolution are unchanged.

| Vice Key measurement | Baseline | Updated |
| --- | ---: | ---: |
| Static city draw calls per frame | 9,131 | 1,644 |
| Static ocean-facing draw calls per frame | 2,071 | 331 |
| Full game median draw calls per frame | 10,961 | 3,052 |
| Full game FPS in software Chromium | 4.57 | 9.84 |

The full game sample used a 960 x 540 headless Chromium viewport, Three.js r170, one localhost WebSocket connected to an in-memory GameRoom, 18 traffic vehicles and the normal parked fleet. The player stood at (-7, 0) with camera azimuth zero. The sample covered about three seconds after warmup. Draw calls include shadow, color, normal and postprocessing passes. The separate scenery sample used a center camera at (0, 0) and an ocean-facing camera at (0, 88). These short software rendering runs cannot predict FPS on a physical GPU.

Batching preserved triangle counts across all ten maps. In one static center view per map, 0.11% to 0.20% of pixels differed by more than 10 in any 8-bit RGB channel. All 59 vehicle models retained their bounds, triangles and wheel attachments. Batching added about 79 ms of one-time setup in the sampled Vice Key scene.

## Verification

Run `bun test server/test`. The focused suite is `bun test server/test/movement-sync.test.js`. It covers 8, 14, 40, 60 and 144 FPS, partial input, stops and turns, boarding, exiting, collisions, and parked cars returning to view.

For a local playtest with dev mode enabled, turn on **Dev Debug > Movement stats**. The HUD reports draws for the last frame, inputs awaiting acknowledgement, cumulative corrections and peak applied displacement in centimeters. Toggle it off and back on to reset between runs. Changes of controlled entity are excluded. The counter measures actual snapshot adjustments, so camera motion or a frame hitch can be visible while the counter stays at zero.

A short localhost walk and a separate straight drive produced zero measured corrections. In a deliberate parked-car impact, the largest observed adjustment along the travel axis was about 6.4 cm in the final run. Contacts with moving traffic, heavy damage, long stalls and remote multiplayer latency can still require corrections. The server does not simulate every client damage effect. Physical GPU timing and long multiplayer sessions remain unmeasured.
