# Home visits and furniture routines

Inside a home you own, open **Phone → Messages → Waifus** and choose **Invite over** for a saved companion. She needs 12 trust and a recorded ride. A normal first ride gives eight, and a completed outing can earn the rest. Your first eligible entry shows a phone hint, and the phone explains when the trust or ownership requirement isn't met. The invitation is entirely gameplay: it does not require AI texting, change hearts, or spend anything.

She arrives at the front entrance, then picks short activities from furniture the house actually has. Click her in the room, press **E** nearby, or open her party portrait, then choose **At home**. Ask her to settle in, switch on the TV, cook, look around, or tidy up. Options only appear for plausible authored furniture; a blocked approach may need space. She sits on the original furniture and you can talk to her there. The player is not automatically seated. Her tastes and the time of day influence what she does. She takes breaks, doesn't repeat the same task back to back, and occasionally follows one action with a related one, like cooking then doing the dishes. It’s not a task queue you have to manage. She waits for a clear footpath before getting off a seat or giving way at the fridge. A visitor can leave on her own, you can end the visit from the party card, or leaving the interior ends the visit. No visits during active missions. Passive activity barks are short overhead lines, not a persistent dialogue panel.

## Authoring

- `shared/home-routines.js` resolves affordances against the same furniture footprints and cutaway floor polygons the interior renderer uses. Use the real prop type and world transform from your home plan, not a second waypoint list. Inaccessible actions are skipped. Garage bays stay reserved for cars.
- `shared/home-guest.js` runs the private visitor state and walks. It reserves one fixture at a time, avoids the host at entrances and approaches, and sends pose updates through the existing companion stream.
- `shared/home-dialogue.js` contains authored EN/PT-BR/ES/IT barks. They aren't generated and never change the relationship.
- Guest visits are private and transient, even when two players own deeds to the same address. Player identity and the actual deed stay on the server. A persistent contact is required, but no public street actor is created for a guest.
- Visual actions do not create, consume or move any inventory. Fridge storage is a separate player-directed transaction, not part of the visitor AI.

The same articulated NPC rig used for diner dates animates the home actions. The guest reaches for the fridge, takes a sip, stirs at the stove, flips through her book, and settles onto the actual cushion. The fridge hinge, stovetop pan and CRT react to the current fixture; nothing animates on the server every frame. Run `node scripts/check-home-guest-rigs.mjs` to check all action clips, sip alignment and furniture transitions without a browser or GPU.

## Player fridge

Walk up to the refrigerator in a home you own and press **E** (or tap **Open fridge**). **Q** cycles through the available item rows, **E** moves one, and **Esc** closes it. The left side lists edible bag items, the right side lists your stored items. You can retrieve or store them without buying food or using AI chat. The fridge itself opens and shuts when used. If a guest is opening it, she'll step away if there is room. This same request continues when she moves; if the space is too tight, clear it and try again.

- Eight cold-storage stack slots per deed. Stack size and bag limits come from the original catalog. Currently storable: the existing fruit and pantry finds, including honeycomb. Drinks become storable when represented as a stackable food/drink in the catalog; existing shops' instant-use drinks are not inventory items. No new item IDs or recipe rewards are added.
- The console and protocol cannot access a neighbor's fridge, even at the same exterior address. The server checks the current owned visit, actual fixture reach, and the real holder of the deed. The ordinary bag and home compartments change together in the same database transaction and create one zero-cash receipt. A timed-out move can be rechecked with the same request; it cannot be applied twice.
- Inventory contents are durable with Postgres, scoped to one deed, and tested across a game-server restart. Solo storage uses the same rules and the active save session's bag/deed lifetime. Tours and mission preview copies never share your storage.
- The visitor's drink, snack and cooking props are cosmetic. She can't take ingredients or make free items from your inventory. No freshness or decay timers.


## Studio preview

Use the existing **NPC Studio → Emote viewer → Home life (visual preview)** picker to replay six poses, including the fridge sip, page turn, TV, stove and seating. It uses clipped excerpts of the same prop mesh and NPC pose code on the selected rig, with only the relevant props. It does not call a guest, test ownership, or change your save. To test the actual gameplay route, invite a trusted contact from a deed-owned home instead.
