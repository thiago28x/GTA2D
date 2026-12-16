# Afterhours Customs

A detached Turbo Vice mod-shop prototype served by the regular local dev server. It is not linked from the game or served in production. The shop does not call game APIs and uses no login, database, analytics, or external assets.

**Portable build:** from the repository root, run `bun auto-shop/export-local.mjs`, then open `Afterhours-Customs.html` in a browser with WebGL. That single file also works offline; keep it in the same location to reuse its browser save, if your browser allows storage for local files.

**Dev preview:** with the regular `bun run dev` server running, open `http://localhost:5173/auto-shop/index.html`. No second server is needed.

- Ten native 3D vehicles, separate installed builds, $260,000 of play credits for the garage, preview before buying, and free swaps back to owned parts.
- Powertrain, brakes, armor mass, tires, suspension, and aero affect a repeatable virtual dyno. Numbers are prototype estimates, not changes to GTA2D gameplay.
- Body kits, spoilers, hood panels, vanity plates, camber, physical rim styles, tints, paint, vinyls and lighting render in the standalone bay. The Impaled ’64 has a compatible hydraulic setup.
- Preview settings and the shop wallet use browser-local storage only. Gear → Reset garage restores factory parts and starting credits.

Run the model tests with `node --test auto-shop/shop.test.mjs`.
