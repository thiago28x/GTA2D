# Playing and extending shop interiors

An interior is a private room for one player. Its type determines the floor plan, cast, interaction points and (for shops) catalog. Multiple street doors can use the same type. Each entry starts a fresh visit.

## Try a room

Run `bun install` once and start the local server with `bun run dev`. On the origin printed in the terminal, open `/models.html`, select **Interiors**, choose a room, and click **Play in Game · Offline**. This opens `game.html` with the usual HUD, player, movement, inventory and a private $500 session. The cyan ring returns you to the outdoor spawn. Reload to start over. The model viewer has a separate preview wallet.

To go straight to a room, append `/game.html?offline=1&interior=tikiBar` to the local server origin. Substitute any type below. This works even if the current map has no matching building.

| Venue | Type |
| --- | --- |
| Salty Parrot, Rusty Anchor, Snapper Jack | `tikiBar`, `neonBar`, `fishBar` |
| Ammu-Nation, barber, surf shop | `ammuNation`, `barber`, `surf` |
| Gator Gal’s Drive-Thru (dine-in) | `gatorGals` |
| Grocery, diner, donut shop, generic bar | `grocery`, `diner`, `donut`, `bar` |
| Middle Class homes | The matching building preset key (such as `buttonwood_bend`) |

### Quick checks

- [Gator Gal’s](../game.html?offline=1&interior=gatorGals) — Order at the walk-up counter or talk to the booth guests. In Vice Key, use the full Drive-Thru building’s front dine-in door, not the car window. The smaller Express kiosk does not borrow this dining room.

- [Ammu-Nation](../game.html?offline=1&interior=ammuNation) — Walk around the armor rack, talk to Gus, and buy a Heavy Magnum. Check that the balance falls to $320 and the item reads **Owned**. Leave, press **5**, and check that you can equip it.
- [Barber](../game.html?offline=1&interior=barber) — Talk to the seated customers. Walk past them to Vic for a $25 appearance change.
- [Salty Parrot](../game.html?offline=1&interior=tikiBar), [Rusty Anchor](../game.html?offline=1&interior=neonBar), and [Snapper Jack](../game.html?offline=1&interior=fishBar) — Press **E** to talk, advance, or close the last line. **Esc** or walking away ends the conversation. Walk to the counter for the house special. At full health the special costs money and grants no extra HP.

Use **E** at the nearby prompt. At a counter, select with **Q** or the arrow keys and press **E** to buy. Click or tap an item to buy directly. **Esc** closes the menu.

## How a visit works

- The map's building anchors determine street access. `shared/interiors.js` resolves explicit interior overrides, preset keys and signs. The offline shortcut creates a temporary entrance at spawn. Online players must use a real door.
- `shared/room.js` parks the outdoor player at that door. The visit has its own ID, movement state, collision geometry, actors and conversation counts. `game3d/net.js` batches inputs and flushes them before interactions. `shared/interior-service.js` replays them against the same geometry and movement rules used on the client.
- `shared/interior-life.js` gives each local character a tier-0 crowd card, pose, position and dialogue. They share the street NPC rig and dialogue UI. Conversations are local to a visit and do not modify phone contacts or story relationships. The renderer animates each routine locally and turns the speaker toward the player.
- Checkout validates the visit, actor, range and catalog entry. The store records the price and any weapon grant or appearance change in the same transaction. Online ownership uses inventory items named `weapon:<id>`. Each join supplies fresh ammo for owned weapons. Health, armor and ammo are session state.

## Where to make changes

| Task | Start here |
| --- | --- |
| Change a price, effect, or counter radius | [Shop definitions](../shared/interiors.js) and [checkout](../shared/interior-service.js) |
| Move a customer or edit their lines | [Cast and interaction rules](../shared/interior-life.js) |
| Adjust sitting, drinking, pouring or haircut animations | [Interior actors](../game3d/interior-people.js) and [NPC joints](../npcs3d/builders.js) |
| Change dialogue or shop controls | [Game input](../game3d/main.js), [NPC dialogue](../game3d/npc-ui.js), [counter menu](../game3d/interior-menu.js) |
| Debug a missing purchase after reconnect | [Room join](../shared/room.js), [loadout](../shared/weapons.js), [economy ledger](../server/db/store.js) |

### Jake Blue Stilt

Climb either exterior staircase and enter at the upstairs sliding door. Only the raised living floor is modeled: the ground-level room, stilts and parking remain outdoor scenery. The game verifies the player is on the deck before entry and returns them at deck height on exit. For a shortcut, open [Models → Story homes → Jake Blue Stilt · Upstairs](../models.html#jake_blue_stilt).

### Travis’s 70s Motorhome

Open [Models → Story homes → Travis’s 70s Motorhome](../models.html#travis_motorhome_70s) or [play offline](../game.html?offline=1&interior=travis_motorhome_70s). On Vice Key, use the yard-side steps of Travis’s motorhome. The sandbox and story version share the same placement. Generic trailers don’t receive this room. The room is a walk-through, not a second Travis NPC, mission trigger or vehicle. The door position shares the exterior scale and stair location; the opening's crash face is unchanged.

### Map Editor links

Select the exterior, then open **Selection → Building interior** to see its automatic link or current override and preview the linked room in Models. **Use exterior default** removes a saved override. Model-specific rooms only appear as choices for their matching shells; detailed variants share the base preset’s room. The automatic link takes effect as soon as that exterior is placed, with no manual interior assignment.

### Middle Class ground floors

In Models, open **Interiors → Middle-class homes**, or use **View Ground-Floor Interior** from the exterior. For example, try [Buttonwood Bend](../models.html#buttonwood_bend) with its angled two-bay garage or [Suncoast Lanai Court](../models.html#suncoast_lanai_court) with its screened wing. Placed copies have a short-range marker at the real front entry. Property access follows the current home ownership/tour rules. Actual outdoor parked cars are projected into their corresponding indoor bays on entry. Original one-bay garages and the Coastal Bungalow’s open carport are not turned into two-bay garages; cottages without garages stay that way. No upper floors are generated.

- [Home plans](../shared/home-interior-plans.js) are keyed by the exact building preset key. The Florida suburban floor envelopes retain the exterior entry, garage count/heading and front silhouette. Garage pockets are widened separately from their exterior shells. Nine larger homes have authored kitchens, living rooms, two bedrooms, bathroom and storage; six extend the interior-only rear wall (Biscayne, Coral, Suncoast, Palm Bend, Jacaranda, Buttonwood) to recover space consumed by attached garage overlap. Cypress, Kingfisher and Evergreen retain their original envelope; the three compact references retain their exact plans. Author room divisions and placements in the three `home-interior-upgrades-*.js` modules. Player collision uses the same partitions and prop dimensions as the visual scene. Room finish polygons are clipped to habitable floors, never garage bays.
- [Home prop catalog](../shared/home-prop-catalog.js) defines versioned IDs, category, default dimensions, solidity, and optional local light output. Place a prop by `type`, `x`, `z` and optional `heading`, color, size or height offset. Share catalog IDs rather than copying geometry into each room. The [furniture](../game3d/home-furniture.js) and [utility](../game3d/home-utility-props.js) renderers own the visuals.
- [Home rendering](../game3d/home-interior.js) bakes bounce from small fixture lights into local surfaces. Keep light pools isolated, provide enough contrast to read doors, and don't use a bright ambient boost to compensate for an underlit room.
- Wardrobe: stand in front of a wardrobe and interact to open the same character customizer as setup.html, including the live 3D preview, body, skin, hair, clothing and colors. The username stays unchanged. The owner/normal permitted visit saves the look to the account (offline saves locally); read-only tours cannot change outfits. No cash or HEAT is charged. See `shared/home-wardrobe.js` and `shared/player-look.js`.
- Storage: the interior plan exposes actual clipped `storage` floor polygons and reusable `storageShelf` instances. These are physical rooms only; no collectible capacity, stockpiling, ownership grants, persistence or inventory transactions are added yet.
- Run `bun test server/test/home-interiors.test.js server/test/home-wardrobe.test.js` after moving a door, partition or solid furnishing. Walk the real route in-game and inspect a 2px cutaway screenshot before publishing visual changes.

### Grocery tile colors

Each placed grocery picks its wall tiles from `GROCERY_TILE_COLORS` in [building variations](../buildings3d/variations.js). The editor seed and placement ID determine the choice. Moving a store keeps its color. Clones can differ even with the same seed. Reload `/models.html#grocery` to cycle through the palette in the viewer. This preview only affects the current tab.

### Cast and dialogue

The Salty Parrot shuffles four distinct bikini presets among the bartender and guests once per visit. Keep the cast supplied by the visit so the renderer and interaction logic agree. Names, seats and jobs stay fixed.

The server sends one short exchange after checking distance. The client advances through its remaining lines without another request per keypress. The final line closes after 3.6 seconds. Check the speaker and the prompt together when debugging a conversation that closes unexpectedly. Another customer or the exit ring can take priority.

### Weapons and HUD

Players start with fists, knife, bat and pistol. Ammu-Nation sells the other firearms. The weapon wheel, fire and reload controls, weapon HUD and minimap are disabled indoors. Leaving restores the saved HUD preferences. Cashier robbery is still unimplemented. A future threat action should validate the indoor cashier and range on the server. Street combat uses outdoor coordinates.

### Testing persistence

Use a signed-in session and a real shop door to test account purchases. Rejoin with the same account and check the balance, owned weapons and appearance. The viewer and offline game each use [temporary storage](../game3d/solo-economy.js). Neither writes to the account.

## Adding a venue

1. Register the type, counter coordinates, catalog, and door mapping in `shared/interiors.js`. Add the exterior to the intended map in the map editor.
2. Match room geometry and collision footprints. The three custom bars use `shared/bar-layouts.js` and `game3d/bar-interiors.js`. Gator Gal’s uses `shared/gator-gals-room.js` and `game3d/gator-gals-interior.js`. Other shops use `game3d/interior-world.js` and `interiorColliders`.
3. Add a host and a resident list in `shared/interior-life.js`. Match seat heights to the furniture. Use an existing crowd preset and check the aisle near each occupied seat.
4. Run `bun test server/test/interior-service.test.js server/test/interiors-pickups.test.js`. The reachability test walks a grid from each entrance using the actual prompt selection rules. The economy test uses a disposable local PostgreSQL instance.

### Pelican Federal Bank

The `house:pelicanBank` asset is available in the Commercial catalog and automatically links to the `pelicanBank` interior on placement. Both meshes share the footprint in `shared/pelican-bank.js`. Preview in `/models.html#pelicanBank` or solo `/game.html?offline=1&interior=pelicanBank`. The fictional branch includes a lobby, teller furniture, office and stylized vault décor. No authored map placement, NPC cast, transactions, or mission logic is included.

### Five Vice Key mission-location interiors

Open Models → Interiors → **Mission locations**. The normal solo game also supports each room with `/game.html?offline=1&interior=<type>`.

| Type | Room | Walkable footprint | Existing exterior reference |
| --- | --- | --- | --- |
| `fishPacking` | Citrus Fish Packing Warehouse | 9.2 × 5.4 m | `viceFishPacking` |
| `redbanHangar` | Redban Marina & Boatyard, with office | 11.3 × 14.7 m, 5.67 m high + 2.745 m mezzanine | `redban` |
| `bobGarage` | Bob’s mechanic garage, empty service platform | 8.1 × 6.6 m | `bobMechanicShop` (Bob’s Garage) |
| `laurelLobby` | Laurel Bay Art Deco hotel lobby + linen storage | 11.4 × 7.1 m | `colony_deco_street` |
| `sundialBait` | Sundial Bait & Ice + compact rear stock pocket | 3.5 × 4.3 m | `baitShop` (walk-up kiosk with a staff entrance) |

The existing Vice Key placements now have genuine shared entrance bindings: Redban Boatyard, Bob's Redban Net Loft, Citrus Fish Packing, Laurel Bay Hotel and Sundial Bait & Ice. The new pedestrian doors are modeled in the exterior meshes. The same door IDs and transforms resolve in game, in Mission Studio and in the map editor; optional authored overrides remain supported. Existing maps were not rewritten. The Models selector and solo preview remain available independently.

The shared metric furniture catalog is still `shared/home-prop-catalog.js` (version 4); commercial/industrial props are part of the same registry, not separately copied meshes. `game3d/service-furniture.js` shares the grocery stockroom pallet recipe and reuses the native Redban exterior boat on its cradle. Steel and linen shelves, cartons, plastic totes, fish trays, coolers, desks, counters, lamps, workshop fixtures and luggage carts use catalog-defined dimensions. Existing residential chairs, lamps, plants, workbenches and tackle racks are reused directly. `shared/service-room-layout.js` derives collision from catalog placements and cutaway partitions. `game3d/service-interior.js` batches the props and masonry, and bakes local lighting, floor weathering and contact shade; no per-fixture dynamic lights.

All five regions were checked with the actual shared player-collision rules, and visually reviewed in the Models studio and in the solo game. A normal walk and exit worked in every preview. See `docs/vice-key-mission-location-audit.md` for the later mission interaction plan.

Redban’s expanded art pocket is roughly three times the original ground area and 1.8 times the height, with a shorter 4.275 m stair flight. Structural columns, girders, tall cargo pallets, steel stairs and an elevated office deck are reusable catalog props. The staircase and mezzanine use the existing shared elevated-platform movement on client/server, including upper-level furniture clearance; the entrance is now linked to the existing Redban exterior. No combat system was introduced.

### Occupied residential garage clearance

All nine suburban enclosed garages and the Casa del Azulejo carriage garage have generous interior-only parking pockets (minimum **5.8 × 9.5 m** single and **10.2 × 9.5 m** double). This is a gameplay-space expansion, not a change to the exterior shell, authored lot, physical driveway, door binding, heading, or garage capacity. Compact garage-less cottages and the open bungalow carport are unchanged. The original garage-to-house passage remains, utility fixtures hug the rear service strip, and the mat centers share the widened sectional leaves.

On entry, the room projects the actual outdoor parked cars to their interior mats once and sends that private visit snapshot. Both client and server use the same oriented body collider, including angled Palm Bend and Buttonwood Bend bays. The garage arrival sits in the doorway-side aisle instead of on top of a car.

The occupied-space regression walks from the house and garage arrival around **all four sides of every bay**, including two stretch-limousine collision footprints in double garages, with an extra 0.10 m player-radius margin inside the garage. The ordinary Map 1 entry test exercises actual placed cars and matching server collision. Full rendered cutaways of all ten occupied homes were inspected; the actual solo game entered a two-car Jacaranda garage and walked 1.49 m using normal controls, with identical client/server obstacle counts and no browser exceptions. The exterior parking/ownership rules are unchanged. Final focused run: 107 tests passed; the separate older interior pickup suite has one pre-existing rejection-code precedence mismatch for an unknown door while driving.

### Residential living circulation

The nine furnished suburban homes now use wider interior-only living/kitchen circulation bands, expanded doorways, and individual table offsets. Rear private rooms retain nearly their former depth; furniture keeps its normal dimensions and wall clearance. Casa del Azulejo expands just its salon and dining wing. Compact cottages, farmhouse, coastal bungalow, stilt and trailer plans, exterior door coordinates, models and owned bay counts are unchanged. Both geometry and movement collision use the same pocket plan.

## Magnolia Landing

Open **Interiors → Upscale homes → Magnolia Landing** in Building Studio or enter through the center of the columned porch on Vice Key. The linked model is `mansion_magnolia`. Its furnished ground floor has a central music hall, drawing room, glazed garden room, bedroom suite, dining room, kitchen, TV library and two-bay carriage garage. The piano and hearth are decorative. The upper floor is exterior architecture only. The pocket uses a wider plan for circulation and the standard expanded garage with aligned mats. The exterior placement, property offers and ownership remain unchanged.
