# Traffic audit

## Reproduction and results

The original Vice Key simulation could freeze without a player present. With the room RNG seeded at 2027, 18 cars running for 3,600 steps at 20 Hz reached a longest continuous stop of 166.75 seconds. A stop here means speed below 0.5 world units per second.

| Vice Key run | Cars | Longest stop | Mean speed |
| --- | ---: | ---: | ---: |
| Original lane simulation | 18 | 166.75 s | 3.6 |
| Revised lane simulation | 18 | 5.7 s | 8.6 |
| Revised registry with buildings and parking | 30 | 6.5 s | 8.0 |

The first two runs use the same raw island map and seed without parked cars or players. Routes and spawn positions change with the new graph. The last run includes the actual static layout. These figures measure simulated motion, not rendering speed.

## What caused the queues

- Two overlapping cars could both brake for each other. The old lead lookup included cars behind the follower. It also read partially updated positions from vehicles that had already changed paths in the same tick.
- Cars chose turns on entry, followed a different default route while approaching, and lacked a shared right-of-way rule. Turning and merging traffic could stack at the same coordinates.
- The server used an older fixed grid. Some edited roads, junctions and bridges had different geometry. Some buildings on legacy layouts obstruct diagonal roads.
- Street parking occupied lanes. Traffic ignored sleeping cars and lost a fleet member each time a player took a car.
- The client built every vehicle from the welcome message. A vehicle leaving snapshot range kept its old transform, so it could appear frozen. Parked vehicles also legitimately skip updates, making a missing update alone insufficient to detect departure.

## Current behavior

Traffic follows sampled rendered roads. The graph excludes road segments obstructed by buildings or water. Waiting drivers reserve conflicting movements while independent routes can run together. NPCs read one tick of positions before applying movement. Vehicle size determines spacing. A blocked exit can trigger a route change.

NPCs look for clear passing space first. After a sustained blockage they can make a slow, tighter pass. A deliberately blocked intersection can still produce brief clipping and longer queues. In five camper-plus-pedestrian stress placements, the longest individual wait reached 19.7 seconds. The worst observed wait in the ten normal three-minute registry runs was 6.5 seconds. No normal run needed emergency relocation.

Players can steer off a wall or reverse out of a pin. Server and client replay share the contact solver. Occupied cars are never recycled. Abandoned ground vehicles receive a grace period and stay available within 10 metres of a player. A clear road car can resume driving in place. Offscreen cars can return to a free original stall or resume a traffic route under the same network ID. Boats keep their separate lifecycle.

The client instantiates only nearby cars. Departure removes the mesh from the scene and the car from local simulation. A cache retains up to 12 inactive cars, disposing older entries. Reconnection clears the cache. The server keeps its bounded vehicle registry and continues simulating distant traffic.

## Verification

Run `bun test server/test` for the full suite and `bun server/test/load-30.js 30 30` for the local multiplayer exercise. The traffic flow tests run all ten maps at their configured fleet sizes, check progress and spacing, and exercise overlap recovery, abandoned vehicles, and a blocked crossing. The suite also checks parking clearance, collision escape, prediction and interest changes.

A separate headless Chrome smoke test built 21 real vehicle meshes, removed them, checked cache eviction, restored cached and evicted cars at new coordinates, and cleared the scene. The 30-client local run recorded a 57.3 ms average input-to-snapshot delay and 93.0 ms at the 95th percentile. Production latency and subjective driving feel still require a live playtest.
