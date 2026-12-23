# Mission Studio

Run `bun run playtest:missions` in GTA2D, then open [http://127.0.0.1:5194/missions.html](http://127.0.0.1:5194/missions.html). The same path on the regular local dev server shows the launch instructions. No real sign-in is required; the dedicated launcher uses a disposable, memory-only player and is only reachable on loopback.

- Select a mission, then click a beat or release the timeline slider. The playable viewport stays loaded. Use the normal game controls to reach the next objective.
- **Retry checkpoint** resets the run, its timer/choices/vehicle/passenger, the player's health/cash/wanted level, and the studio clock. Select preceding choice results below the timeline to test different routes. By default, earlier choices use the first authored option.
- **Scenario** changes health, game cash, wanted stars and time. **Sky** previews clear skies or haze (visual only). **Fast** is the default and lowers pixel resolution, shadow/outline detail, and draw distance without changing mission logic. Switch to **Full** when judging visuals.
- **Edge cases** can wreck the current mission vehicle, remove a tracked ride/escort by wrecking its vehicle, expire a timed beat (real late-pay/timeout rules), or abandon the run. Some objectives deliberately recover a lost vehicle or let you continue; the real mission shows that outcome.
- The **Live inspector** shows the runner's current objective, trigger/anchor, phase, timer, NPC/speaker and vehicle. The yellow underline marks the active beat; the teal outline marks the selected retry point.

## Shared runtime and isolation

`missions.html` embeds the regular `game.html` with the actual map, mission service, authored objectives, NPCs, road physics, interiors and game assets. Its slider selects discrete steps rather than scrubbing the entire simulation. The catalog comes from the installed mission runner, not a second list. The dedicated watch process imports the actual Vice Key map and story data. Reload the whole Studio page after a development rebuild to load the latest game and mission data into the test scene.

Only the Studio launcher serves the control endpoints, and only for a joined throwaway story profile. The page never writes the authored world, sends a paid provider request, or pays mission rewards to any account. Jumped runs show outcomes without recording a completion or cash reward; to test actual chapter rewards and progression, play through from the opening in the existing mission workshop. Restart the Studio process for a completely fresh sandbox (ambient world, local inventory and memory). Vice Key is the current story runtime; planned missions without real definitions and Mangrove Bay crossing are not simulated here.

## Adding missions

The normal authoring source is still `data/missions/story-workshop.json` and map story pins. New validated Vice Key steps appear automatically. Generic reach, vehicle, timer, passenger, pursuit and choice checkpoints use the real step definitions. The local checkpoint preparer in `server/services/mission-studio.js` also supplies explicit, real registry vehicles for Travis, Dockside, depot cabs and Bob's escort. New stateful scripts should add a narrowly scoped preparation case and a focused test. A missing pin or blocked spawn is reported instead of pointing to a different landmark or claiming the beat is playable.
