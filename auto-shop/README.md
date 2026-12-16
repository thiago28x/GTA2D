# Afterhours Customs

A private, local-only Turbo Vice mod-shop lab. It lives outside the game server's public static directories and is not linked from the game. It does not use a login, game backend, database, analytics, or external assets.

**Portable build:** from the repository root, run `bun auto-shop/export-local.mjs`, then open `Afterhours-Customs.html` in a browser with WebGL. That single file also works offline; keep it in the same location to reuse its browser save, if your browser allows storage for local files.

**Source preview:** serve the repository root with any local static server (for example, `python -m http.server 5174 --bind 127.0.0.1`) and open `http://127.0.0.1:5174/auto-shop/index.html`. The regular game server is not needed.

- Ten native 3D vehicles, separate installed builds, $260,000 of play credits for the garage, preview before buying, and free swaps back to owned parts.
- Powertrain, brakes, armor mass, tires, suspension, and aero affect a repeatable virtual dyno. Numbers are prototype estimates, not changes to GTA2D gameplay.
- Body kits, spoilers, hood panels, vanity plates, camber, physical rim styles, tints, paint, vinyls and lighting render in the standalone bay. The Impaled ’64 has a compatible hydraulic setup.
- Preview settings and the shop wallet use browser-local storage only. Gear → Reset garage restores factory parts and starting credits.

Run the model tests with `node --test auto-shop/shop.test.mjs`.
