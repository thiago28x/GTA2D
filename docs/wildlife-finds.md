# Small wildlife collectibles

Green tree frogs, marsh frogs, green anoles and blue-tailed lizards are real catalog items localized in EN / PT-BR / ES / IT. Collect using E or the mobile interact button and see them in the existing bag (10 per stack). They are separate from the larger author-painted wildlife NPC system.

- **Frogs:** spawn on dry, non-sandy vegetated or marshy water margins and freshwater pond banks. They crouch, leap forward in short hops, land, pause and repeat.
- **Lizards:** spawn on open dry grass near authored foliage (or natural grass cells on maps without authored foliage), away from water, marsh, sand, roads and occupied ground. They skitter on alternating feet, with a swaying multi-joint tail.
- Habitats are found from actual map geometry and obstacle clearance at room creation: no per-frame searches or hardcoded placements. Each validated path consists of four cleared points, spaced 0.6 m apart.
- Per room stock caps: 16 frogs and 20 lizards, independent of the existing cap of 48 crabs. The same room-time 60-second rotation and 3-second deferred refill apply, with a 30 m buffer around **all** outdoor players and a 12 m draw radius. Claimed animals stay gone until the next wave. No animal is rendered or collectible in interiors.
- The shared world-find motion function evaluates the same x/z location on server and client for pickup; the vertical hop/rig animation is cosmetic. The authoritative existing bag transaction, range, exclusive claim and capacity rules remain in effect.
- Items Lab displays the new Small wildlife family plus Wetlands and existing Town Groves stock. Lab toggles are still isolated from real-room stock as with the other test items.

Extension points: catalog metadata in shared/collecting-items.js; terrain sampling in shared/wildlife-find-habitats.js; shared rotation in shared/beach-collectibles.js; deterministic movement in shared/world-find-motion.js; small rigs in game3d/wildlife-find-models.js. A new item should reuse those modules, not create another inventory or pickup system.