# Afterhours Customs

A detached Turbo Vice mod-shop prototype served by the regular local dev server. It is not linked from the game or served in production. The shop does not call game APIs and uses no login, database, analytics, or external assets. Its only image assets are the transparent premium vinyl WebPs beside `garage.js` (`itasha-ember-vinyl.webp`, `tora-tiger-vinyl.webp`, `plasma-surge-vinyl.webp`, `sakura-wink-vinyl.webp`, `teal-diva-vinyl.webp`, `ghost-maid-vinyl.webp`, `straw-captain-hood.webp`); the portable build inlines them. The offline lab and portable build use browser storage and play credits.

**Portable build:** from the repository root, run `bun auto-shop/export-local.mjs`, then open `Afterhours-Customs.html` in a browser with WebGL. That single file also works offline; keep it in the same location to reuse its browser save, if your browser allows storage for local files.

**Dev preview:** with the regular `bun run dev` server running, open `http://localhost:5173/auto-shop/index.html`. No second server is needed.

- Twelve preview models of the native vehicles, separate installed builds, $260,000 of play credits for the garage, preview before buying, and free swaps back to owned parts.
- Powertrain, brakes, armor mass, tires, suspension, and aero affect a repeatable virtual dyno. Numbers are prototype estimates, not changes to GTA2D gameplay.
- Body kits, spoilers, hood panels, vanity plates, camber, physical rim styles, tints, paint, vinyls and lighting render in the standalone bay. The Impaled ’64 has a compatible hydraulic setup.
- Preview settings and the shop wallet use browser-local storage only. Gear → Reset garage restores factory parts and starting credits.

Run the model tests with `node --test auto-shop/shop.test.mjs`.

## Close-up car models

The shop keeps the game catalog IDs and save format, but uses separate high-detail
meshes so parked cars and traffic don't have to render these parts. The only
runtime downloads are the local image vinyl webps above. The El Caminbro is the exception: it reuses the live car’s
body shell with workshop paint, rims and removable parts. Find its custom stripe
picker in **Paint & vinyl → Stripe color**, its cover, liner or roll bar in
**Body & lights → Cargo bed**, and its three quick previews beneath the car name. `profiles.js` describes body sections, glass rails and
wheel fitment. `coachwork.js` builds the sheet metal, wheels and upgrade geometry;
`signatures.js` fits the lights, grilles and details to each body. Toggle **Lights**
on the Tofu, Vice Rosa and Countash to raise or close the pop-ups.

### Reference photos

These are shape and lighting references for the original stylized geometry.
No photos, logos or external vehicle meshes are embedded in the shop.

| Bay | Car | Details studied |
| --- | --- | --- |
| 01 | Skyline R34 | [Twin rear rings in two sizes](https://collectingcars.com/for-sale/2001-nissan-skyline-r34-gt-r-v-spec-ii-1), high wing |
| 02 | AE86 Tofu | [Trueno](https://gazoo.com/ilovecars/introduce/1980s/toyota/22/06/16/gs22chiba/) hatch, two-tone flanks and rectangular pop-ups |
| 03 | Camero SS | [1969 Camaro](https://www.admcars.com/1969-chevrolet-camaro-super-sport-x22-4-spd-c-446.htm) hood stripes and three-part tail lenses |
| 04 | Nine-Eleven GT | [911 GT3](https://www.caranddriver.com/photos/g35510332/2022-porsche-911-gt3-revealed-gallery/) fender lamps, four-point running lights, center exhausts and rear blade |
| 05 | Vice Rosa | [Testarossa](https://www.joemacari.com/stock/1986-ferrari-testarossa/10001365) door strakes, black rear slats and pop-up lights |
| 06 | Countash | [Countach](https://www.whichcar.com.au/news/our-picks-from-the-70-million-gosford-classic-car-auction) upper scoops, wedge, swept wing and tail clusters |
| 07 | McLovin 720S | [720S](https://www.supervettura.com/Car-Details/2017-McLaren-720S-Coupe/145) eye sockets, thin rear arcs and high outlets |
| 08 | Baguette Chirp | [Chiron](https://theweek.com/geneva-motor-show/70093/bugatti-chiron-2017-whats-it-like-to-drive) square LEDs, horseshoe grille and C-shaped side trim |
| 09 | GT-40oz Gulf | [GT40](https://rmsothebys.com/auctions/mo12/lots/r176-1968-ford-gt40-gulfmirage-lightweight-racing-car/) race lamps, vents and stripe placement |
| 10 | Impaled ’64 | [Impala](https://www.garagekeptmotors.com/used-vehicle-1964-chevrolet-impala-ss-c-2635/) proportions, chrome band and six round taillights |

For a visual smoke test, orbit all eleven cars from Front, Side and Rear. Try a
widebody with large rims, custom headlights at night, a livery, a plate and an
aftermarket wing. Compare against the installed build, install and reload; the
other ten cars should not change.
