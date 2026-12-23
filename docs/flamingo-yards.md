# Golden flamingos and road-safe collectible placement

Golden flamingos are now normal golden lawn ornaments (about 65 cm tall), with a real stackable Bag item, localized EN/PT-BR/ES/IT. The former floating, auto-claimed marina/tower/commercial/pier flamingos have been retired. Only the authored building recipe categories **family** and **rich** qualify; trailers, stilt homes, businesses, hotels, civic lots and other nonresidential ground do not. A home needs an actual accessible, dry yard spot outside house collision, driveways, other paved surfaces, props, and the road reserve. For islands that don't render automatic lots, tight read-only property bounds are computed from the existing authored houses, coast and roads; no map edits.

Up to six shared lawn flamingos can be stocked per room, one per selected eligible property. They rotate in the same 60-second protected stock waves, with deferred 3-second refills away from every outdoor player, 30 m protection, 12 m visibility and the normal E/mobile interaction. A nearby player can steal an ornament before another player; they do not auto-collect. No interior pickups or automatic crime penalty.

## Previous rewards and achievements

Existing permanent flags and cash/milestone awards are retained. A successful real claim atomically adds one ornament to the bag and, **only on the first rewarded theft from that house per account**, gives the existing $100, plus the existing 5/10/15/20 milestone bonus where applicable. A returning ornament at the same house can be collected again, but cannot mint repeated cash or increment the unique-home achievement. The historical house/back flag ID is preserved, so a house previously rewarded by the former system doesn't pay twice. Old non-house flags also count toward milestone progress. A full bag leaves the ornament and all rewards untouched. The on-screen flamingo counter is now the number of lifetime rewarded unique locations, including legacy flags; the bag shows actual ornaments held.

The memory, Postgres, and local solo economy implementations perform the bag grant, per-house reward and globally unique spawn receipt as one transaction. The previous store method remains for legacy flag compatibility; the old world placement is disabled. Historical ornaments were not retroactively minted into existing bags.

## Roads and paths

All world-item habitat samplers now reject the entire canonical road corridor, not merely the asphalt. Road widths, curve samples, sidewalks, planted medians, junctions, turnaround bulbs, canonical ground reserve and a conservative clearance margin are included. Wildlife path segment midpoints are checked as well. Fruit landing positions are rotated to dry, road-free ground instead of dropping on nearby roads; if no safe spot exists, no loose fruit is created there. This does not change conventional health, ammo, weapon or cash pickup mechanics.

Actual authored maps: 42 qualifying Vice Key yards (6 stock), 14 Mangrove Bay yards (6 stock), 0 Rust Harbor yards, 3 Pelican Strip yards (3 stock), and 5 Coral Heights yards (5 stock), at the time of the placement check. The existing local Items Lab also shows the Lawn ornaments category. No map files changed.

Implementation: shared/collectible-road-guard.js, shared/flamingo-yards.js, shared/beach-collectibles.js, server/db/collectibles-store.js, game3d/ground-find-models.js. Focused tests cover the road exclusions, safe yard class, fruit redirect, shared exclusive claim, full bag, old flags/milestones and solo mode.