# Casa del Azulejo · ground-floor interior

This hand-authored cutaway belongs to the existing `mansion_azulejo` exterior. It is the first entry in Building Studio's **Interiors → Upscale Homes** group. Choose **Casa del Azulejo**, or select its exterior and click **View Ground-Floor Interior**. The direct Studio path is `/models.html#mansion_azulejo`. Use WASD to walk, drag to orbit, and R to return to the framed view.

The center of the house is an open series of human-scale rooms after the covered loggia: a cobalt-and-cream ceramic entrance, furnished salon, terracotta dining room, and fitted kitchen. The left-hand tower contains the bedroom, off a short gallery with a separate bath. The right-hand carriage garage uses the existing two exterior bay openings, with the mat positions laid out accordingly.

- The walkable ground-floor footprint and main door are derived from the original exterior dimensions. The four masonry arches reference the original arcade, while the courtyard, balcony, roof volumes, and second story remain exterior architecture. This change adds no stairs or upper floor.
- The arches and dado trim are batched geometry and the ceramic pattern is baked into the existing floor texture. Camera cutaways hide the upper front arches when they would obscure the rooms. Furniture uses existing home prop types, including the existing wardrobe interaction; this is not a new routine or interaction system.
- This is **an unplaced asset**. The only exterior-to-interior autolink added is for this exact model. No authored map, ownership, property listing, other estate interior, or deployment changes are included.

## Verification

- `bun test server/test/azulejo-interior.test.js server/test/home-interiors.test.js server/test/map-interior-links.test.js`: exact front-door and garage alignment, movement between all ground-floor areas, accessible wardrobe and exit, and home/map-link regressions.
- Local Chromium: selected the original model and opened its interior in Building Studio. Separately, placed the model in a disposable offline fixture and used the game's normal E interaction to enter and exit the front door; no JavaScript exceptions or failed requests in either check. Review images use the actual model and game renderer.
