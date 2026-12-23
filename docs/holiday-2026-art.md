# Christmas in Vice ’26 — art prototypes

**Review status:** artwork studio remains available on dev. Open `/holiday2026.html` on a running dev server (also linked from the Cars, Buildings and NPC pages on dev). Select any of the ten models; orbit, zoom, switch day/dusk/night and compare 1px/2px/3px. The four cars have separate runtime models and seasonal purchase offers. The three homes and three dresses remain prototypes; normal traffic, existing housing, story NPCs, and wardrobe remain unchanged.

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

The canonical art review registry is `shared/holiday-2026-catalog.js`. `game3d/holiday-2026-meshes.js` lazily loads the owning builders; each returns a Three.js group and dispose function. Car purchases use the separate seasonal offer catalog and persistent ownership; the showroom meshes remain higher-detail inspection models. The road meshes preserve the editions and use a reduced geometry budget; none are ambient traffic. Property placements and NPC entitlement/wardrobe logic remain unspecified. Dress motion clearances and lower-spec validation remain necessary before enabling dress purchases.

## Reproducible review

Run `bun test server/test/holiday-2026.test.js` for the premium vehicle/catalog and dev route checks. Run `bun scripts/check-holiday-2026.mjs` with Chrome installed (or set `CHROME_BIN`) to build all ten through the same studio entry point, capture local day/rear/dusk screenshots, test pixel settings and the phone-sized layout, and write triangle counts. Set `HOLIDAY_REVIEW_OUT` to change the temporary evidence directory. Do not commit screenshots.

## Public seasonal showroom
The public `/showroom.html#christmas` shelf includes only the four cars and three partner outfits, with no dev-mode gate and public HEAT price/purchase controls for cars. The other three home prototypes remain in the internal art studio. Cards use lightweight, transparent WebP renders of the actual meshes; inspect opens a single on-demand, disposable 3D modal. Rebuild the checked-in product artwork with `bun scripts/render-holiday-showroom-art.mjs`. The car offer status reflects actual server availability; dresses are previews only. See [seasonal purchasing](holiday-2026-purchase-plan.md) for the subsequent HEAT-only car purchase, delivery and sale-window decisions; dresses remain preview-only pending the dating refactor. Run `bun scripts/check-holiday-showroom.mjs` to exercise the public entry point in production mode, including all seven WebGL previews, the narrow horizontal shelf, language layouts, and screenshots.
