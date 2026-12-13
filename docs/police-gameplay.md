# Police pursuits

Choose **Play solo** on the landing page, or open `game.html?offline=1` from the static web server. The solo room starts with $500 and resets when you reload. Three.js 0.170.0 is bundled under `game3d/vendor` with its MIT license. Online play uses the normal lobby and account balance.

## How to play

Gunfire adds one point every 1.4 seconds while firing. Carjacking adds two. Hitting a civilian adds three, hitting an officer or cruiser adds six, and a rocket detonation adds three. Traffic impacts count against the driver. Parked cars are free. Swinging and missing with a melee attack is safe.

| Stars | Points | Maximum units per suspect | Time out of sight |
| --- | ---: | ---: | ---: |
| 1 | 1 | 1 | 5 s |
| 2 | 5 | 2 | 7 s |
| 3 | 10 | 3 | 9 s |
| 4 | 17 | 4 | 12 s |
| 5 | 26 | 5 | 15 s |

One star brings an arrest attempt. Move before the 1.5 second arrest meter fills. Officers open fire at two stars, can fire from moving cruisers at three and deploy SUVs and roadblocks from four. A stopped driver can be arrested at any level. Police target only their suspect.

Break sight behind a building or outrun the response. Flashing stars show the search countdown. The gold ring on the minimap marks your last known position. If a unit spots you or you commit another crime, the countdown restarts. Escape clears the case for free. Arrest and death respawn you with your gear and three seconds of protection. Both cost $25 per star up to your available cash.

## Implementation and verification

- `shared/room.js` runs in the browser for solo and on the server for MMO. Online missions are attached by `server/world/room.js`. Clients send weapon and heading. The room resolves hits, traffic theft, pedestrian impacts, police behavior, recovery and fines. Existing civilian vehicle damage effects remain local.
- `shared/police.js` contains response tuning. Each room budgets two units per capacity slot with a floor of ten, reserving first responders. Each client receives up to twelve nearby units, prioritizing its own. Entity updates are capped at 10 Hz and interpolated locally. Wanted state is scoped to the connection. Online fines use the account ledger.
- Run `bun test server/test/police.test.js` for simulation and solo tests. Use `bun server/test/load-30.js 30 15 --police` for a local WebSocket exercise. Check that all 30 clients become wanted.
- For manual verification fire once in solo, stand still through the arrest, then repeat and sprint around a corner. In a room with two players, have one steal a traffic car while the other watches. Both should see the chase. Only the driver should get stars.
