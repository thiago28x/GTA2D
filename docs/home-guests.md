# Home visits and furniture routines

Inside a home you own, open **Phone → Messages → Waifus** and choose **Invite over** for a saved companion. She needs 12 trust and a recorded ride. A normal first ride gives eight, and a completed outing can earn the rest. Your first eligible entry shows a phone hint, and the phone explains when the trust or ownership requirement isn't met. The invitation is entirely gameplay: it does not require AI texting, change hearts, or spend anything.

She arrives at the front entrance, then picks short activities from furniture the house actually has. Click her in the room, press **E** nearby, or open her party portrait, then choose **At home**. Ask her to settle in, switch on the TV, cook, look around, or tidy up. Options only appear for plausible authored furniture; a blocked approach may need space. She sits on the original furniture and you can talk to her there. The player can also press **E** at an unoccupied couch, chair or entry bench in a home they own. Press **E** again or move to stand. Two people only sit on separate real pieces of furniture: narrow sofas aren’t forced to fit two rigs. Her tastes and the time of day influence what she does. She takes breaks, doesn't repeat the same task back to back, and occasionally follows one action with a related one, like cooking then doing the dishes. It’s not a task queue you have to manage. She waits for a clear footpath before getting off a seat or giving way at the fridge. A visitor can leave on her own, you can end the visit from the party card, or leaving the interior ends the visit. No visits during active missions. Passive activity barks are short overhead lines, not a persistent dialogue panel.

## Quick manual check

1. Complete a ride with a dateable NPC, then finish an outing if you need to reach **12 trust**. Enter a home you actually own, not an open-house tour. Open **Phone → Messages → Waifus → her contact → Invite over**. No AI key, texts or paid plan are required.
2. Leave a little room by the door. After a few seconds her portrait and name should show up. Let her start a routine, or click her in the room and choose **At home**. **E** opens the nearby choices; **Q** cycles a menu. Try a Gulfstream trailer for the kitchen/seat or Palm Bend for the couch/TV. She may use the real stove or make a snack at the counter. If a layout has neither reachable work spot, the cooking option is absent.
3. Bring a mango or other fruit in your bag. Walk up to the fridge and press **E**. **Q** highlights a row; **E** moves one item; **Esc** closes the panel. Put one mango away, then pick it back up from the right column and verify the bag count. Leave one item there and return later to verify persistence in an online save.
4. Try **E · Sit down** by a free seat and **E · Stand up** or movement to get back up. If the guest is on the sofa, use a separate bench if there is one. End the visit from her portrait or leave the house. Returning to the same home should not restore the visitor. In **NPC Studio → Emote viewer → Home life (visual preview)** you can replay individual poses without unlocking a contact.
5. In Palm Bend, walk up to the TV cabinet and press **E** (or tap its action) to turn the screen on or off. It's silent and the setting lasts for this visit only. A guest may join a TV that's already on. Turning it off while a guest is watching changes what she does without making her get up. Homes with no authored TV don't get this prompt.

## Authoring

- `shared/home-routines.js` resolves affordances against the same furniture footprints and cutaway floor polygons the interior renderer uses. Use the real prop type and world transform from your home plan, not a second waypoint list. Inaccessible actions are skipped. Garage bays stay reserved for cars.
- `shared/home-guest.js` runs the private visitor state and walks. It reserves one fixture at a time, avoids the host at entrances and approaches, and sends pose updates through the existing companion stream.
- `shared/home-dialogue.js` contains authored EN/PT-BR/ES/IT barks. They aren't generated and never change the relationship.
- Guest visits are private and transient, even when two players own deeds to the same address. Player identity and the actual deed stay on the server. A persistent contact is required, but no public street actor is created for a guest.
- Visual actions do not create, consume or move any inventory. Fridge storage is a separate player-directed transaction, not part of the visitor AI.

The same articulated NPC rig used for diner dates animates the home actions. The guest reaches for the fridge, takes a sip, stirs at the stove, mixes a cold snack, flips through her book, and settles onto the actual cushion. The fridge hinge, stovetop pan, countertop bowl, sink faucet and CRT react to the current fixture. The stove ring and safe working positions are defined against the furnishings and obstacles, not invented points in the room. In the tight Palm Bend kitchen, the guest can use the prep counter instead of reaching through another prop to use the stove. The guest never touches the player's item stacks. Run `node scripts/check-home-guest-rigs.mjs` to check all action clips, sip alignment, spoon/brush reach across the existing floor plans, and furniture transitions without a browser or GPU.

Not all visits are chores. A talkative guest might do a tiny robot dance, play air guitar, or jokingly flex once a visit, but only after some time together and only where her whole rig fits a reachable living-floor spot. In a tight home she may give a smaller gesture or skip it. Quiet guests don't perform these standing bits, speak less often, and may just notice you settling into a seat. Short optional captions can refer to an actual reading lamp, entry bench or family boat photos. These moments are silent; there is no new song, sound, menu, affection gain or item reward.

`node scripts/audit-home-visits.mjs` simulates 1,296 complete visits across all nine deed layouts, six personalities and three times of day. In the checked run, 233 included a spontaneous bit and every guest used an actual doorway to leave. The audit found one narrow Biscayne mid-stride starting point with no adjacent routing node. The guest now reuses a safe endpoint of the walk she had already begun, rechecking furniture and the current host position on the way to the same door. A genuinely sealed doorway still gets one quiet wait line and bounded cleanup.

## Review checks

- Chromium on the real local `game.html` in PT-BR: seeded only a disposable Solo deed, saved contact, and two mangoes; used the normal E entry, phone invitation, keyboard furniture and bag controls, and E exit. The invite was disabled at 8 trust and available at 12. Different guests chose activities independently. Neither the browser nor the screenshots relied on a live account, payment, or provider.
- Disposable PostgreSQL and real WebSockets: two owners at the same address kept their visitors, seats and fridge contents separate; movement and leaving released seats, and the fridge survived a server restart.
- The TV switch does not write to the database. It only lights the acknowledged screen in the current visit, so a late packet neither changes your next home nor another owner's room.

For an optional repeatable real-game TV smoke, run `CHROMIUM_BIN=/path/to/chromium bun scripts/check-home-tv-browser.mjs`. It starts only a loopback server and temporary Solo profile, enters Palm Bend with the actual key prompt, and captures the TV, Kandy watching, and Kandy reading afterwards. It checks that the guest stays on the same seat and that a new visit has the TV off. PNGs are written to `gta2d-home-tv-qa` under your temporary folder, or to `HOME_BROWSER_OUT` if set.

## Player fridge

Walk up to the refrigerator in a home you own and press **E** (or tap **Open fridge**). **Q** cycles through the available item rows, **E** moves one, and **Esc** closes it. The left side lists edible bag items, the right side lists your stored items. You can retrieve or store them without buying food or using AI chat. The fridge itself opens and shuts when used. If a guest is opening it, she'll step away if there is room. This same request continues when she moves; if the space is too tight, clear it and try again.

- Eight cold-storage stack slots per deed. Stack size and bag limits come from the original catalog. Currently storable: the existing fruit and pantry finds, including honeycomb. Drinks become storable when represented as a stackable food/drink in the catalog; existing shops' instant-use drinks are not inventory items. No new item IDs or recipe rewards are added.
- The console and protocol cannot access a neighbor's fridge, even at the same exterior address. The server checks the current owned visit, actual fixture reach, and the real holder of the deed. The ordinary bag and home compartments change together in the same database transaction and create one zero-cash receipt. A timed-out move can be rechecked with the same request; it cannot be applied twice.
- Inventory contents are durable with Postgres, scoped to one deed, and tested across a game-server restart. Solo storage uses the same rules and the active save session's bag/deed lifetime. Tours and mission preview copies never share your storage.
- The visitor's drink, snack and cooking props are cosmetic. She can't take ingredients or make free items from your inventory. No freshness or decay timers.


## Studio preview

Use the existing **NPC Studio → Emote viewer → Home life (visual preview)** picker to replay six poses, including the fridge sip, page turn, TV, stove and seating. It uses clipped excerpts of the same prop mesh and NPC pose code on the selected rig, with only the relevant props. It does not call a guest, test ownership, or change your save. To test the actual gameplay route, invite a trusted contact from a deed-owned home instead.

### Future containers and catalog changes

The fridge is the only durable item container in this pass. Shelves, dressers and displays are furnishing affordances, not extra inventory. Future storage can use the same owner/visit/range checks, deed scope, player-row lock and atomic bag receipt. Add new containers only after the items/RPG stack and entitlement rules are agreed, without duplicating the item catalog or creating a second currency. Any future property sale or deed transfer must explicitly handle the contents before deleting or moving a deed.

A previously stored, still-known stack can be taken out even if its category is no longer fridge-eligible. This does not let players put that item back or withdraw an item they never stored. If an item ID is retired or ceases to be a bag stack, its quantity stays in the database and its row is shown as a reserved, unavailable slot. Restoring the catalog ID makes it recoverable again; this code does not silently delete or convert it.
