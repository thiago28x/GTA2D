# Christmas in Vice ’26 — art prototypes

**Review status:** mesh-only work on dev. Open `/holiday2026.html` on a running dev server (also linked from the Cars, Buildings, NPC and Showroom pages on dev). Select any of the ten models; orbit, zoom, switch day/dusk/night and compare 1px/2px/3px. The models are not sold, spawned, or otherwise connected to a live economy or event. Normal inventory, traffic, existing housing, story NPCs, and wardrobe remain unchanged.

| Category | ID | Design |
|---|---|---|
| Car | xmas-countash-noel | Candy-red metallic Countash, champagne coachlines, relief gold trim, festive wheel centers and bespoke plate. |
| Car | xmas-skyline-arctic | Ice-blue R34 with crystalline side relief, frost accents and signature rally lighting. |
| Car | xmas-mistletoe-lowrider | Emerald and ivory period cruiser, gold pinstriping and wire wheels. |
| Car | xmas-santas-getaway | Original vintage wood-paneled station wagon with a tied-down fir on its roof. |
| Property | xmas-holly-palms | Mediterranean holiday estate with decorated palms, belvedere, courtyard fountain and two garage bays. |
| Property | xmas-candy-bungalow | Cream/coral coastal cottage, standing-seam roof, peppermint motif, festive porch and garage. |
| Property | xmas-santas-hideout | Weathered festive trailer with candy-striped awning, outdoor parking, gifts and Santa-hat flamingo. |
| Outfit | xmas-velvet-kiss | Burgundy velvet evening gown, asymmetric tailoring and sculpted drapes. |
| Outfit | xmas-champagne-christmas | Gold sculptural cocktail dress with cut faceted sequin detailing. |
| Outfit | xmas-mistletoe-muse | Emerald satin, geometric wrap skirt and gold jewelry. |

The canonical art review registry is `shared/holiday-2026-catalog.js`. `game3d/holiday-2026-meshes.js` lazily loads the owning builders; each returns a Three.js group and dispose function. Cost, scarcity, event start/end dates, model ownership, property placements and NPC entitlement/wardrobe logic intentionally remain unspecified. The car showroom meshes are high-detail inspection models, not default traffic geometry. Before gameplay integration, author/verify suitable road meshes, collision and placement footprints, dress motion clearances and loading/performance on lower-spec devices.

## Reproducible review

Run `bun test server/test/holiday-2026.test.js` for the art-only catalog and dev route checks. Run `bun scripts/check-holiday-2026.mjs` with Chrome installed (or set `CHROME_BIN`) to build all ten through the same studio entry point, capture local day/rear/dusk screenshots, test pixel settings and the phone-sized layout, and write triangle counts. Set `HOLIDAY_REVIEW_OUT` to change the temporary evidence directory. Do not commit screenshots.
