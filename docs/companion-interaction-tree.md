# Companion interaction tree

Click or tap the actual body of your nearby, active Waifu companion to open a small menu around them, outdoors or inside. The **Companion options** world prompt opens it with E or the mobile action button at close range when she is visible. The party portrait is another way to open the same actions, including when you are riding and the body is hidden.

- **Talk**, **Get to know her**, **Start an outing here**, **Invite to an activity**, **End outing, stay together**, and **Leave party** have separate effects. A discovery is an authored preference note in Contacts, not a source of affinity. Supported rooms allow a spontaneous date here without a drive waypoint.
- **Funny**, **Romantic**, **Show off**, and **Expressive** expose the server's valid social emotes. The player performs the chosen one and the companion reacts in her own style. A nearby chair or a tight room restricts the clips to fitting upper-body gestures.
- **Expressive → Offer a high five** is a paired standing gesture. It uses the space between the actual hands and does not move either character. Chairs, walls, crowds, visible weapons, or standing out of reach give friendly feedback instead of an animation.
- **Romantic** has a compliment and, when the companion is comfortable, a blown kiss at a distance. Romantic actions do not change hearts, initiate touching, or invoke AI chat. See [date and personality coverage](overnight-waifu-polish.md).
- **Ask to wait**, **Ask to follow**, and **End ride here** are available when the existing party state allows them. An unavailable action is not rendered as a placeholder.
- Click/tap to choose, or use **Q** for the next choice and **E** to pick it. **Back** moves up one branch; **Esc** or a tap outside closes the menu. Interactive options never fire the equipped weapon.

## Modules

| Module | Responsibility |
| --- | --- |
| `game3d/interaction-tree.js` | Generic navigation through data nodes. The companion registration converts server-advertised actions into one tree for both the world and portrait menus. |
| `game3d/character-interaction.js` | Ray picks only the visible body mesh within four meters; the close-range keyboard shortcut opens the same tree within 2.1 m without changing how the pointer works. The pie menu follows the projected character and closes if the target or gameplay context changes. |
| `game3d/party-hud.js` | An alternate renderer for the same tree using the party portrait. |
| `game3d/companion-ui.js` | Localized labels in EN/PT-BR/ES/IT and the shared dispatch path for both menus. Only a current member’s advertised action and options can be dispatched. |
| `shared/room-companions.js` | Server-advertised actions and authoritative execution. Checks the active party session, NPC presence, visit, proximity, applicable stage, and banter cooldown. Authored replies are in `shared/companion-copy.js`. |

World clicks are resolved before desktop firing or mobile camera orbit. A tap on the nearby body is consumed; a drag from it does not become an attack. The menu is gated during missions, scene transitions, or blocking overlays. It does not add a new networking channel or call OpenRouter.

## Adding an interaction

1. **Use a stable action ID.** Advertise that ID in `partyFor` only when it is applicable. For fixed choices sent by the server, advertise `{id, choices: [...]}`. The server must still validate context independently when it receives the action.
2. **Register a leaf or branch in `PARTY_TREE`.** A leaf is `{id, action}`; a branch is `{id, children: [...]}`. A leaf with `choices: true` becomes a submenu populated from the server’s choices. Branches with no available children disappear. Prefer short pages and nested groups; the world renderer falls back to a list if a page grows beyond eight controls.
3. **Add UI labels and authored responses** to all four languages. The tree is renderer-agnostic: selecting a branch changes the path, selecting a leaf returns an action descriptor, and selecting Back pops one level. Neither renderer invents gameplay state.
4. **Check both entry points.** Try the world body and portrait, in a street and an interior. Confirm the world tap doesn’t fire, the menu closes beyond range or behind a blocker, unavailable actions aren’t offered, and Q/E/Esc work at every depth. Preserve the existing party and date rules.

To add another social clip, register common metadata in `shared/npc-emote-catalog.js`, animate the articulated rig in `npcs3d/emotes.js`, then add the localized player action to `shared/date-social.js`. That same action definition feeds the four groups. Test its usable space and seated behavior; a close-contact action needs a context and explicit consent rule. Do not add fake buttons or let generated AI text approve physical actions, relationship progress, money or items.
