# HUD / UI Rules (Thiago)

## Mobile spacing — minimum margins and paddings (2026-12-22)

Under the mobile flag (`body.touch-device`), HUD panels ALWAYS use minimum
margins and paddings. Screen space is scarce: boxes hug their content, no
wasted empty areas inside panels (the NPC dialogue box was the offender).

- Use the spacing variables defined in `css/theme.css` under
  `body.th-game.touch-device`: `--hud-edge` (6px, panel distance from screen
  edge), `--hud-pad` (6px, panel internal padding), `--hud-pad-sm` (4px),
  `--hud-gap` (6px). New mobile HUD UI uses these instead of inventing
  spacing values.
- Desktop (no `touch-device` class) stays pixel-identical. Mobile compaction
  is scoped to `body.touch-device` selectors only — never change shared or
  desktop rules to fix a mobile layout.

## NPC message box owns the bottom strip (2026-12-22)

While an NPC dialogue/message box is open (`body.npc-dialogue-open`), the
minimap AND the weapons HUD are temporarily hidden, on desktop and mobile.
Both restore when the dialogue closes. New bottom-corner HUD elements must
follow the same rule if they can overlap the dialogue box.

The phone never shares the screen with a dialogue (2026-12-22, Dockside
Drop: phone activated while talking to Redban): starting a dialogue closes
the phone panel (an unanswered offer stays unseen and re-pops after),
incoming SMS/offers during dialogue queue silently and surface after it
closes, accepting a mission from the phone closes the panel, and pressing
talk near a mission NPC never opens the phone.

## Corners only (2026-12-14)

Never put HUD elements in the bottom-center: the player/car sits there.
Permanent HUD lives in the corners (minimap bottom-left, weapon + car info
stacked bottom-right); transient prompts anchor to a corner stack.

## NPC dialogue box width on mobile (2026-12-22)

The mobile dialogue box is NOT full-width: Thiago marked it up at ~59% of
viewport width (landscape), centered, with a 320px floor for portrait and
the minimum edge margins as the cap:
`width: min(calc(100vw - (var(--hud-edge) * 2)), max(59vw, 320px))`.
Desktop dialogue stays 640px.


## Storefront and UI copy (2026-12-22)

- Be concise and direct. No forced humor, sassy remarks, or filler
  subheadings (for example, “game cash, not real dollars”). Use clear
  labels, actual item names, prices and availability.
- Show purchase price and primary action on the item card itself.
  Avoid hiding prices behind detail modals or adding unnecessary
  steps between selecting, confirming and buying. Keep genuine
  account, transaction and payment confirmation boundaries intact.


- Storefront action copy: use **Get** (or **Get {product name}** when the
  confirmation benefits from a specific label), **Get HEAT**, **Unlock**
  for access, and exactly **Sign in** for guests. Never label player-facing
  commercial actions “Buy”, “Buy now”, or “Sign in to buy/get”. Keep
  the displayed price, confirmation, factual receipts and ownership terms
  clear; this is a copy rule, not a change to authorization or payments.

## HUD Director — hierarchy & staggered notifications (2026-12-24)

All transient HUD popups and blocking layers plug into `game3d/hud-director.js`
instead of managing ad-hoc timers or competing for screen corners:

- **Priority tiers (`HUD_TIER`):** `CUTSCENE` (5) > `OVERLAY` (4) > `DIALOGUE` (3) > `PHONE` (2) > `TOAST` (1) > `HUD` (0).
  New cutscenes, modals, shops, or dialogues register with `hudDirector.setLock(id, tier, active)`.
- **Staggered toast queue (`TOAST_PRIORITY`):** `RECEIPT` (30) > `OBJECTIVE` (20) > `AMBIENT` (10).
  Only one toast is visible at a time, with a 400ms breath gap between consecutive toasts; higher tiers pause and requeue active toasts automatically.
- **Mission step notices & historical SMS:** In Vice Key, mission step/tip updates route into Vice Mobile via `docksidePhone.receiveMissionUpdate(...)` (keeping the top-left clear for `#routeChevron`). Persisted/reloaded texts from completed missions must carry `historical: true` (or `{ silent: true }`) so they populate the Phone Inbox without re-popping toasts on reload.
