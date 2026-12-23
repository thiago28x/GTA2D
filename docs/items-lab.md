# Items Lab

Run `bun run playtest:items` from the GTA2D checkout and open [items.html](http://127.0.0.1:5195/items.html). This is a separate loopback server, not a new game screen or a production admin route. Set a different local port with `bun run playtest:items 5196` if needed.

## What to try

- In **Treasure hunt**, click **A** or **B** on an item to claim it. A drop gives one unit to the first eligible player; other players cannot claim it again. A rejected full-bag claim doesn't consume it.
- Watch the 60-second server clock or click **Next rotation now**. The next rotation is previewed under each region. The button advances only the lab's clock. Old pending drops expire, but acquired stuff remains.
- Pick a **3-slot bag**, fill it, switch a mock player from **None** to **Trailer**, and **Stash** a stack to make room. Bags can be 3, 6, or 12 slots (default 12). Example test storage tiers add 8, 20, or 40 slots. Same item IDs stack up to the specified limit; different colors take separate slots. Transfers don't duplicate or destroy items, and a downgrade is rejected if items wouldn't fit.
- Filter **Fruits** for Key Lime, Fresh Coconut, Mango, Guava, Banana and Papaya. They have grove and small-island spawn policies in the lab. Tree shaking, regrowth, fruit recipes and live gathering are not connected yet; the existing Chilled Coconut shop item remains separate.
- Filter **Beach finds** to see Blue, Orange, and White Conch. Switch a variant's spawn off and it disappears from unclaimed stock immediately. Re-enabling does not reset its claims or reroll the current rotation; eligibility changes also apply to the next draw.
- **Holiday Postcard** is the limited-item example. The editable UTC window is start-inclusive and end-exclusive. It enters the eligible pool at the first rotation starting within its window. Claims at or after the end are rejected even if a stale UI still offers one. Test the schedule by entering a window spanning the current lab clock and stepping through rotations.

## Data and isolation

`shared/collecting-items.js` defines the starter catalog metadata, including localized names, distinct variant IDs, rarity, region tags, ownership type, intended NPC affinities, and where each item may eventually be bought or sold. The canonical `ITEMS` catalog registers these IDs and retains Honeycomb's existing menu behavior. No production shop was stocked and no gifts, recipes, services, home deeds, wardrobe changes, or showroom offers were wired. The Velvet Kiss preview shows the existing artwork, not a buy button.

The lab uses a single shared stock for both test players per regional window: 3 beach, 2 islet, 1 grove, 1 garage, with fewer drops if the eligible pool is smaller. A weighted server-side draw selects from eligible catalog items without repeating a type within a region. This is a prototype cadence, not a proposed live-game balance. Inventory, active/claimed drops, test clock, windows and switches are memory-only: reload keeps the lab state; restarting the lab resets it.

A fixed loopback bind, exact host, same-origin JSON writes, and an explicit static file list keep the lab separate from the game. The app opens no database, reads no player accounts and has no service for live maps, cash, HEAT or purchases. Its event-loop claim/grant operation is atomic for this single process; a shared durable stock and inventory transaction is a prerequisite for connecting it to multiple live servers.
