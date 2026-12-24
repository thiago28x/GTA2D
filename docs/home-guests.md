# Home visits and furniture routines

Inside a home you own, open **Phone → Messages → Waifus** and choose **Invite over** for a saved companion. She needs 12 trust and a recorded ride. A normal first ride gives eight, and a completed outing can earn the rest. The invitation is entirely gameplay: it does not require AI texting, change hearts, or spend anything.

She arrives at the front entrance, then picks short activities from furniture the house actually has. Her tastes influence what she does, but she takes breaks and does not repeat the same task back to back. A visitor can leave on her own, you can end the visit from the party card, or leaving the interior ends the visit. No visits during active missions.

## Authoring

- `shared/home-routines.js` resolves affordances against the same furniture footprints and cutaway floor polygons the interior renderer uses. Use the real prop type and world transform from your home plan, not a second waypoint list. Inaccessible actions are skipped. Garage bays stay reserved for cars.
- `shared/home-guest.js` runs the private visitor state and walks. It reserves one fixture at a time, avoids the host at entrances and approaches, and sends pose updates through the existing companion stream.
- `shared/home-dialogue.js` contains authored EN/PT-BR/ES/IT barks. They aren't generated and never change the relationship.
- Guest visits are private and transient, even when two players own deeds to the same address. Player identity and the actual deed stay on the server. A persistent contact is required, but no public street actor is created for a guest.
- Visual actions do not create, consume or move any inventory. Fridge storage is a separate player-directed transaction, not part of the visitor AI.

The same articulated NPC rig used for diner dates animates the home actions. The guest reaches for the fridge, takes a sip, stirs at the stove, flips through her book, and settles onto the actual cushion. The fridge hinge, stovetop pan and CRT react to the current fixture; nothing animates on the server every frame. Run `node scripts/check-home-guest-rigs.mjs` to check all action clips, sip alignment and furniture transitions without a browser or GPU.
