# Fruit trees

## Play and author

- In Map Editor, select one authored palm or leafy tree and choose **Tree fruit**: **Auto**, **None**, or a compatible catalog fruit. Auto gives roughly one in eight compatible trees a stable fruit type without writing an override. Palms grow Fresh Coconut; leafy trees support the other five fruits.
- Within 1.5 m, melee swings turn toward the nearest unobstructed trunk. A tree with fruit gets a 35 cm preference. An aimed combat hit takes priority. Hold attack with fists or a bat to keep harvesting that tree until it runs out, moves out of reach, or a combat target interrupts. Release and press again to choose another tree.
- Outside assistance range, aim at the trunk with fists or a baseball bat. A valid fist hit releases up to two fruit; a bat releases up to three. Each tree has six fruit. Its crop refills 45 seconds after the first accepted hit. The room owns online stock; reconnects receive the current count. Solo uses the same rules.
- `/fruit-tree-test.html` uses the same crop yields and visual code, with a manual refill and the existing quick-test controls. It does not save anything. Game drops are shared room-local pickups: approach the fallen fruit and use E (or the mobile interact button). Each successful pickup is granted by the inventory ledger into the real B bag. Up to 12 slots, stacked by catalog limits; weapons are not bag items. Unclaimed fruit disappears after 22 seconds. No selling, housing or trading yet. The old random test finds are shown separately.

## Ownership and extension points

| Module | Responsibility |
| --- | --- |
| `shared/collecting-items.js` | Stable item ID, localized names, item color, and compatible tree kind. This is also the Items Lab catalog. |
| `shared/fruit-tree-config.js` | Asset eligibility, override validation, deterministic Auto assignment, and crop tuning. The editor and map schema use this same policy. |
| `shared/fruit-trees.js` | Spatial melee targets and compact crop state. A hit returns a fruit ID, released count, remaining count and refill interval. There is no inventory or rendering dependency. |
| `game3d/world-fruit-trees.js` | Resolves stable map IDs to actual foliage roots and keeps only those roots out of static batching. |
| `game3d/fruit-tree-effects.js` | Presentation only: instanced attached fruit, canopy shake, leaves, bounce/settle, and disposal. Preview and game share this module. |
| `game3d/editor-fruit-tree.js` | Selection controls and validated override editing; map records still own save/undo. |

For another fruit, add the item by ID to the catalog with `subtype: "treeFruit"`, a `treeKind`, localized labels, and a color. A new eligible tree asset should declare its crown anchor in model-local coordinates, so rotation, scaling, and shake move its attached fruit correctly. Do not bake fruit into decorative geometry: only current crop stock should be visible. The room-owned drop registry (shared/fruit-drops.js) supplies unique pickup IDs; shared/room-fruit-pickups.js uses the existing idempotent economy ledger to grant items under the account lock. Shared bag capacity rules live in shared/collecting-bag.js. Do not award items from the renderer or preview.