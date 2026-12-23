# Showroom photography

Ten 960×540 WebP photos in `assets/showroom/photos/`: actual Vice Key map, game renderer and built-in near-camera vehicle meshes, with local fill and contact shadow for the shoot. No gameplay rendering changes. Preserve studio cutouts for garage icons/inspection fallbacks.

- Sunset: Partial Ocean View (gold Countash, hot Miami pink Vice Rosa), Beacon (ultraviolet Chirp), Laurel Bay (Countash Noel).
- Sunrise: Palm Diner (orange Camero, Santa’s Getaway), Salty Parrot (turquoise Gulf).
- Midnight/blue hour: Afterhours Customs (electric blue Skyline), Fishing Pier (Skyline Arctic), Salty Parrot (Mistletoe Lowrider).

The featured paint matches initial showroom delivery; normal cars can be resprayed. Always favor hot Miami pink for Ferrari-inspired models and bold tropical colors for regular showroom photography. Limited-edition liveries stay intact; cash dealer and ambient colors are untouched.

To reshoot: `bun scripts/render-showroom-photos.mjs`. Edit composition/time in `scripts/showroom-photo-shots.json`; the script uses the shared authoritative offer paint. Set `PHOTO_OUT` for scouting; inspect all output before replacing production art. It uses a loopback offline fixture and isolated headless Chrome, not the live game.

## Customization photos

`bun scripts/render-showroom-photos.mjs --customs` renders all 21 current HEAT cosmetic entitlements and all 17 real Pay ’n Spray paint presets onto cars. The live-compatible Skyline R34 and Camero SS carry the vinyls, decals and neon; the exotic stock models show actual color/finish materials. No standalone paint entitlement or new price: paint is the existing in-game vehicle service, with an explicit route to Pay ’n Spray. All paint/vinyl art is game-rendered; images remain static responsive WebP.

Known fixes during the shoot: image vinyl readiness must be keyed to each loaded texture (not a removed `itashaReady` variable), and road underglow must sit above the authored asphalt surface. See `auto-shop/garage.js`.
