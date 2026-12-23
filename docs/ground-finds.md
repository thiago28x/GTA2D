# Grounded treasure-hunt items

The old player-relative, client-only prototype has been removed. No billboard icons, ground rings, beams, walk-over grants, or separate test inventory remain. The B/mobile bag is the actual server-synchronized inventory. Fruits still come from trees, and animals retain their existing movement and collection behavior.

## Real finds

- Sandy tide lines: blue/orange/white conch shells, sea glass and rare pearls (up to 18 additional finds per room).
- Public auto workshops, garages, dealerships and salvage lots: spark plugs, hubcaps and chrome trim (up to 10).
- Dumpsters, vintage/market shops and little offshore islands: vintage postcards, records, gold doubloons and folded vintage dresses (up to 12).
- Dry groves: honeycomb chunks (up to 4).

These 13 catalog IDs are stackable and localized in English, PT-BR, Spanish and Italian. Seasonal items and premium wardrobe products remain lab/catalog-only; their current game spawning is not enabled. Existing catalog uses are not new sell, trade or equip implementations.

Each find is a small hand-built low-poly 3D object resting on actual terrain. Rare and uncommon finds can briefly glint within 6 metres, never a permanent marker. The ordinary draw radius is 12 metres. Approach and press E or use the mobile interact button; the prompt names the item. Collection is shared and exclusive, subject to bag capacity, no interiors, no vehicle pickups. Ground items have no locomotion.

## Habitat and lifecycle

Stock uses the same 60-second wave, deferred 3-second retry and 30-metre protection around every outdoor observer as the crab/frog/lizard system. Placements derive from actual coastline samples, building anchors/asset tags, trash props, small-islet polygons and vegetation habitats; clearance rejects roads, dry-land violations, physical colliders and fenced residential lots. Commercial pavements can hold discarded items; the road surface itself is excluded. Missing habitat means no stock rather than fake placements. Habitat slots rotate, so there is no guarantee of a particular variant at a particular stop.

Verified initial grounded stock (shore / garage / treasure / grove) on the five live maps using actual normalized map geometry:
- Vice Key: 18 / 4 / 12 / 4.
- Mangrove Bay: 15 / 1 / 7 / 4.
- Rust Harbor: 18 / 10 / 2 / 4.
- Pelican Strip: 18 / 0 / 2 / 4.
- Coral Heights: 18 / 0 / 2 / 4.

Extend catalog metadata, habitat sampling and model dispatch rather than adding another local pickup prototype. The existing Items Lab remains separate from the live room policy. No authored map changes.