# Mission Studio

With the regular dev server running, open [http://localhost:5173/missions.html](http://localhost:5173/missions.html). If needed, start it with `bun run dev 5173`. No second listener or real sign-in: the same local port serves a separate memory-only Studio runtime.

- Select a mission, then click a beat or release the timeline slider. The playable viewport stays loaded. Use the normal game controls to reach the next objective.
- **Retry checkpoint** resets the run, its timer/choices/vehicle/passenger, the player's health/cash/wanted level, and the studio clock. Select preceding choice results below the timeline to test different routes. By default, earlier choices use the first authored option.
- **Scenario** changes health, game cash, wanted stars and time. **Sky** previews clear skies or haze (visual only). **Fast** is the default and lowers pixel resolution, shadow/outline detail, and draw distance without changing mission logic. Switch to **Full** when judging visuals.
- **Edge cases** can wreck the current mission vehicle, remove a tracked ride/escort by wrecking its vehicle, expire a timed beat (real late-pay/timeout rules), or abandon the run. Some objectives deliberately recover a lost vehicle or let you continue; the real mission shows that outcome.
- The **Live inspector** shows the runner's current objective, trigger/anchor, phase, timer, NPC/speaker and vehicle. The yellow underline marks the active beat; the teal outline marks the selected retry point.

## Shared runtime and isolation

`missions.html` embeds the regular `game.html` with the actual map, mission service, authored objectives, NPCs, road physics, interiors and game assets. Its slider selects discrete steps rather than scrubbing the entire simulation. The catalog comes from the installed mission runner, not a second list. The Studio reads and immediately closes the authored Vice Key JSON. It keeps a read-only copy for both the simulation and renderer, so the Windows editor remains free to atomically save the original file. Reload the Studio page to pick up a newly saved map; the snapshot and test account reset when the map bytes have changed.

The control endpoints and game socket are under a direct-loopback-only mount and reject ordinary game account tokens. Studio uses separate sessions, rooms and storage, and cannot write maps, call shop/payment endpoints, or pay mission rewards to any account. Jumped runs show outcomes without recording a completion or cash reward; to test actual chapter rewards and progression, play through from the opening in the existing mission workshop. Restart the local dev process only when you need a completely fresh sandbox (ambient world, local inventory and memory). Vice Key is the current story runtime; planned missions without real definitions and Mangrove Bay crossing are not simulated here.

## Adding missions

The normal authoring source is still `data/missions/story-workshop.json` and map story pins. New validated Vice Key steps appear automatically. Generic reach, vehicle, timer, passenger, pursuit and choice checkpoints use the real step definitions. The local checkpoint preparer in `server/services/mission-studio.js` also supplies explicit, real registry vehicles for Travis, Dockside, depot cabs and Bob's escort. New stateful scripts should add a narrowly scoped preparation case and a focused test. A missing pin or blocked spawn is reported instead of pointing to a different landmark or claiming the beat is playable.
