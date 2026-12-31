# Waifus, Companion Outings, and Night Workers

This document defines **Waifus** and preserves the existing companion and night-worker reference below. The Waifu inbox, AI messaging, billing, and optional device push are implemented behind a server flag. They are not live until configured and enabled.

> **Homes:** Trusted Waifus can now visit deed-owned homes through the gameplay phone. See [home visits and furniture routines](home-guests.md) for the implemented home flow. The older dependency notes below describe the initial diner/bar release, not the current home system.

## Waifus: product definition

**A Waifu is an ordinary adult NPC explicitly enabled for private AI texting.** Waifus are a separate contact category, not a new street population, occupation, or spawn routine. Eligible night workers, beachgoers, and town NPCs can use the same profile and inbox without changing where or when they appear. In this feature, **dateable** means the player can send messages to that NPC and receive LLM-generated replies or optional check-ins. It does not mean all adults are eligible, that a purchase unlocks a character, or that a conversation automatically starts a relationship.

Reuse each eligible NPC's stable contact ID, name, portrait, and preferences. Use the existing earned-contact flow: the **first successful ride** with an eligible NPC unlocks **Text**. Hearts and trust remain tied to actual gameplay, including rides and diner/bar outings; neither AI chatting nor subscription payments can change them. Players can enjoy those mechanics without switching on AI chat or subscribing.

### A. Player-started chats

- **Phone → Messages → Waifus → contact**, or **Contacts → Text**. Upgrade the existing phone inbox for the first release instead of creating a standalone chat screen. Keep it to a list of threads, name and portrait, messages, an input and Send, unread status, and a clear pending/retry state. Existing mission SMS stays separate.
- Create one private, persistent thread per signed-in player and Waifu ID. Players can switch between NPCs while a reply is pending; each thread resumes where it left off across devices, islands, and reconnects. No group chat, MMO broadcast, or cross-thread memories. Keep mute and delete controls simple.
- **The conversation doesn't have to be about the game.** Players can chat about music, bad movies, snacks, jokes, or whatever comes up. Give each NPC a short character profile and preferences so they sound different. Use a few recent turns from that thread. A verified game detail can be used when relevant, but don't funnel players toward dates, objectives, or game lore.
- Chat is fictional and playful. No AI message can award hearts, alter an NPC's schedule, spend money, grant an item, or confirm an outing or relationship. Real game actions remain separate, explicit, and server-validated.

### B. Waifu-started flirty texts

- An occasional short, sweet or silly check-in is a real message saved in the same private thread. For example: “Important question: pineapple on pizza. Your answer may affect our very serious friendship.” It can start a conversation without claiming the player did anything in the game. No guilt about being away, pressure to subscribe, or automated chains of follow-ups.
- Separate the **message** from how it's announced. Start with an optional in-game phone badge or small toast. Save the message even if the banner is suppressed, but never interrupt a mission, cutscene, or conversation with a pop-up, sound, or voice line. Use a quiet unread badge afterward rather than replaying a pile of alerts.
- **Device push is a separate opt-in**, not a real SMS or a phone-number requirement. Ask for notification permission only after the player enables push. Default the lock-screen preview to generic text such as “New message in Turbo Vice”; opening it goes to the private thread after sign-in. Coalesce in-game and device alerts, suppress duplicate push while active in the game, and respect quiet hours, account settings, per-thread mute and unsubscribed devices. On a supported HTTPS browser, the notification-only service worker uses Web Push. A device that does not support it can still use the inbox and in-game alerts.
- **Confirmed defaults:** proactive AI texts are a paid-only feature, off until explicitly enabled. Send occasional check-ins, typically one and never more than two per account per day across all Waifus combined (not per NPC). No second nudge in an unanswered thread and no backlog of expired nudges. Free accounts receive no proactive AI texts, so their demo allowance is reserved for replies to their own chat. Recheck the active subscription, preferences, daily limit, and timing before generation. A matching in-game alert and device push for one saved message never generate two copies.

### Access, pricing, and reliability

| Access | Waifu chat entitlement |
| --- | --- |
| Free demo | **10 successful LLM-generated replies to player-started chats total per account**, shared across all Waifu contacts. Proactive AI texts are paid-only. No reset from switching NPCs, deleting threads, reinstalling, or reconnecting. Show remaining messages before sending and on the paywall. |
| Paid | **$3.99 USD/month via Stripe**, with unlimited player-started Waifu chat (no monthly message quota). Bound message length, reply length, and request frequency for reliability and abuse prevention, not an undisclosed recurring quota. Optional AI check-ins remain capped. |

- A player-authored text, curated system notice, notification delivery, duplicate retry, or failed/rejected generation is not an extra generated message. Reserve capacity atomically before making the provider call, count once when a valid NPC message is saved, and release failed/expired reservations. Two tabs at nine used messages must not both take the final slot. Deduplicate sends and proactive triggers on the server. Don't accept a new send when the allowance is exhausted and invent a reply afterward.
- Preserve existing contacts and readable chat history when the demo ends or the subscription lapses. Show a clear subscribe/manage action, disclose the recurring price and cancellation, and check server-owned subscription status on every generation. Plan hosted checkout and account management, with verified, idempotent Stripe event handling and reconciliation. Don't grant access from a checkout return URL. Cancellation stops renewal; access stays until the paid period ends. Then fall back to any unused demo balance without resetting it. Keep this separate from existing Heat purchases.
- Call OpenRouter from the server only. Authorize the owner and earned Waifu contact before reading or generating; keep the key out of browsers and client builds. Send only the character profile, chosen language, and bounded recent thread context. Explain that selected chat content is sent to the model provider. Prefer verified no-retention routing, avoid logging chat contents, and never send billing info, account IDs, public chat, or other threads as prompt context. Clearing a thread removes its saved dialogue and future model context, not the quota count.
- Store messages as plain text, validate and moderate generated content before display, and keep the cast explicitly adult. Add server-wide cost/health safeguards, short timeouts and duplicate-safe retries. If the provider or feature is paused, show a temporary-unavailable state; no charge against the demo and no effect on the core game. No generation on browsing a contact or opening a thread. UI, consent, alerts, paywall, and authored copy ship in **EN, PT-BR, ES, and IT**; request the player's current language for each new reply without rewriting old history.

### Operator setup and rollout

1. **Local prerequisite:** Use a PostgreSQL-backed server. The server applies migration `019_waifus.sql` at startup. The in-memory/solo workshop keeps its existing scripted interactions and does not make paid provider requests. Install dependencies with `bun install`. Never put secrets in the browser or commit them; add them only to the server environment.
2. **OpenRouter:** Create a separate key and budget guardrail, turn prompt logging off, and choose **ZDR only**, not **ZDR + Safety Retention**, in the account/guardrail policy. Pick a moderated model and explicit provider endpoint(s) supporting Chat Completions, the languages below, and the required [ZDR routing policy](https://openrouter.ai/docs/guides/features/zdr). Set `WAIFU_OPENROUTER_KEY`, `WAIFU_OPENROUTER_MODEL` (model ID), `WAIFU_OPENROUTER_PROVIDERS` (comma-separated provider slugs), and `WAIFU_ZDR_ONLY_CONFIRMED=1` only after verifying the policy. The adapter denies data collection, fails closed without matching routing, and caps provider token prices and input/output size. Set `WAIFU_DAILY_BUDGET_USD` (default 1); the server reserves a conservative per-attempt allowance shared across accounts, including failed calls. Keep a separate OpenRouter key-level hard budget for actual charges and review per-subscriber economics before launch. Test character behavior and reply moderation in EN/PT-BR/ES/IT.
3. **Stripe Sandbox:** Create a separate $3.99 USD/month recurring Price, configure a [customer portal](https://docs.stripe.com/customer-management) for payment management and cancellation at period end (do not allow product switching), then set `WAIFU_STRIPE_KEY` (test secret), `WAIFU_STRIPE_PRICE_ID`, `WAIFU_STRIPE_PORTAL_CONFIG`, `WAIFU_STRIPE_WEBHOOK_SECRET`, and the exact `WAIFU_PUBLIC_ORIGIN` (HTTPS, or loopback HTTP only in test mode). Point a [webhook](https://docs.stripe.com/billing/subscriptions/webhooks) at `/api/waifus/webhook` for `checkout.session.completed`, `checkout.session.expired`, `customer.subscription.created/updated/deleted`, `invoice.paid`, `invoice.payment_failed`, and `invoice.payment_action_required`. Verify checkout, renewal, cancellation, and replays in test mode first. The game uses signed events and reconciles current Stripe subscription/invoice state; it does not treat a browser redirect as payment proof. Live billing requires opt-in `WAIFU_STRIPE_LIVE=1` plus separate live-mode credentials/Price/portal/webhook configuration. Do not enable live billing until approved.
4. **Push (optional):** Generate a once-per-environment VAPID keypair with `bunx web-push generate-vapid-keys --json`. Set `WAIFU_VAPID_SUBJECT` to a monitored `mailto:` address and set `WAIFU_VAPID_PUBLIC_KEY` and `WAIFU_VAPID_PRIVATE_KEY`; only the public key reaches the browser. For Capacitor Android builds, migration `030_waifu_push_fcm.sql` (`waifu_push_fcm_devices`) and `POST /api/waifus/push/fcm-subscribe` / `fcm-unsubscribe` dispatch via FCM HTTP v1 when `WAIFU_FCM_SERVICE_ACCOUNT_JSON` (or `WAIFU_FCM_PROJECT_ID`, `WAIFU_FCM_CLIENT_EMAIL`, `WAIFU_FCM_PRIVATE_KEY`) and `mobile/android/app/google-services.json` are configured. Verify permission-denied behavior, foreground deduplication, quiet hours (9 PM–9 AM in player local time), and notification click routing on a [supported secure browser](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe) or Android device. In-game alerts work independently if push is unavailable. Check-ins need a previously used unmuted thread, an active subscription, explicit opt-in, and time to pass; the scheduler does not generate a backlog.
5. **Enable:** Set `WAIFU_ENABLED=1` and restart. Sign in, finish an eligible ride, open **Phone → Messages → Waifus**, and grant AI consent. To exercise the demo, verify ten successful replies total across contacts, the eleventh blocked, and thread history persisting across reconnect. Play As uses the same contacts, history, consent and message limits as the selected player. Billing and device push registration require the account owner's session. Signed-out sessions cannot use the API. Turning off the server flag stops Waifu messaging without changing rides or hearts. If only the AI service is unavailable, saved messages and billing management stay accessible.

### Implementation boundaries

- `server/services/waifu-chat.js` owns the demo counters, transcripts, read state, and scheduler in PostgreSQL. One pending generation per thread and two per account. Chat doesn't write NPC relationship state.
- `server/services/waifu-ai.js` sends only the adult character profile, bounded private context, the current locale, and the current text. It attaches no tools; content safety directions and response validation apply before delivery. The configured model and provider still need a safety review before launch.
- `server/services/waifu-billing.js` maps verified Stripe state to an entitlement, separate from Heat; `server/services/waifu-push.js` handles opted-in devices. Both can remain unconfigured without breaking trial chat.
- `game3d/waifu-app.js` extends the phone with independent threads and consent/settings. The game uses a small periodic refresh, not a new multiplayer channel. Notifications never appear as world speech or mission dialogue.

### Existing systems to reuse

- [NPC service](../shared/npc-service.js) and [Contacts UI](../game3d/npc-ui.js): persistent companion contacts and relationship display. Add Waifu eligibility and the Text action; keep relationships separate from message history and billing.
- [Phone inbox](../game3d/dockside-phone.js): the existing surface for scripted messages. Extend it to select and compose private threads; don't treat story SMS storage as a Waifu chat backend.
- [Room companions](../shared/room-companions.js): existing rides and playable outings. These are optional gameplay and do not depend on the AI service.
- [Heat payments](../server/services/heat-payments.js): existing Stripe integration for a different product, not an existing Waifu subscription or entitlement.

---

## Night worker implementation reference

Current status of the implemented night-worker NPC mechanics. All simulation runs authoritatively on the server inside `NpcManager` (owned by `shared/police.js`) and syncs to clients over the existing pedestrian snapshot and `S2C.PLAYER_EVENT` channels.

---

## Status Summary

| Feature | Status |
| --- | --- |
| Night-only spawning & dawn despawn | Implemented |
| Zone & venue placement (clubs, parking, suspicious, poor area; never rich) | Implemented |
| Glam presets with purse & dress/mini-skirt | Implemented |
| Street names (`Kandy`, `Cherry`, `Peaches`, etc.) | Implemented |
| Night crowd reduced to 30% + shady presets prioritized | Implemented |
| Short idle curb patrol / pacing | Implemented |
| Honk / pull-up beckoning | Implemented |
| Car-class reactions (rejects on-foot, bikes, beaters, police, unsafe or undriveable cars) | Implemented |
| Ambient street lines & female voice cues | Implemented |
| Floating pixel-art heart particles while interacting (`beckon`) | Implemented |
| Dawn walk-off (instead of instant vanish when observed) | Implemented |
| Getting into a supported car as a passenger | Implemented for all street night workers |
| Persistent relationships and playable dates | Implemented per contact; dates at Seagrape Diner and Midnight Bar |
| Cash payment / health boost ("Car Service") | **Not implemented** |
| Pimp / rival bodyguard or double-cross events | **Not implemented** |

---

## 1. Day/Night Schedule & Crowd Rules

Matches `game3d/day-night.js` world time (`[0, 1)`):
- **Night window**: `20:47` to `04:03` (`NIGHT_SUNSET_TIME = 1247 / 1440`, `NIGHT_SUNRISE_TIME = 243 / 1440`).
- **On entering night** (`syncNightWorkers(true)`):
  - Regular civilian population (excluding `night_worker`, `police_patrol`, `traffic_driver`) is reduced to **30%** (`NIGHT_CROWD_RATIO = 0.3`). The other 70% are shelved in `_shelvedDaytimeNpcs` so they are not ticked, hit, or sent in snapshots.
  - Prioritizes keeping existing shady/nightlife presets (`SHADY_NIGHT_PRESET_IDS`) and temporarily swaps any remaining daytime/normal presets (such as `beach_aunt`, `grandma_hat`, `heavy_tourist`, `bikini_*`) to shady presets, saving `_dayPresetId`.
  - Pauses `beachVacancies` repopulation during night.
  - Spawns night workers **on top** of the 30% cap (they do not count toward it).
- **On entering day** (`syncNightWorkers(false, observers)`):
  - Restores `_dayPresetId` and all shelved daytime civilians immediately.
  - Dead night workers and any night workers farther than `48m` from all observers are removed immediately.
  - Observed night workers transition into **Dawn Walk-Off** instead of vanishing on the spot.

---

## 2. Presets & Names

- **Presets (`NIGHT_WORKER_PRESET_IDS`)**:
  - `diva_noite` (Night Diva — dress, heels, glam makeup, purse)
  - `modelo_fashion` (Fashion Model — mini-skirt, heels, glam makeup, purse)
  - `garota_cidade` (City Girl — mini-skirt, crop top, purse)
- **Street names (`NIGHT_WORKER_NAMES`)**:
  - `Kandy`, `Cherry`, `Peaches`, `Bambi`, `Cinnamon`, `Angel`, `Luna`, `Roxy`, `Diamond`, `Lola`, `Trixie`, `Velvet`, `Sienna`, `Scarlet`, `Sugar`, `Misty`, `Jade`, `Ruby`.
  - Shown in the speech bubble header instead of the generic preset label.

---

## 3. Spawn Placement (`collectNightWorkerSpots`)

- **Venue priority**:
  1. **Clubs & bars**: `house:rh-club`, `house:midnightBar`, `house:neonBar`, `house:tikiBar`, `house:fishBar`, `house:rh-taproom`, `house:badCoconut`, `house:gatorGals`, `house:lastResort`.
  2. **Suspicious venues**: `house:rh-pawn`, `house:afterhoursCustoms`.
  3. **Parking lots**: `house:parkingSmall`, `house:parkingLarge`, `house:enclosedGaragePublic`.
  4. **Poor area sidewalks**: sidewalk nodes inside the `housing-budget` ("Poors") zone.
- **Hard exclusion**: Any spot inside `housing-rich` is strictly excluded (including venues like `parkingSmall`, `enclosedGaragePublic`, and `lastResort` on Vice Key).
- **Placement details**:
  - Offset in front of the building using `rotY`, snapping to a nearby non-rich sidewalk node within `14m` when available; otherwise pushed out of building colliders.
  - Must be on land/bridge with minimum spacing (`8m` between venues, `12m` for poor-area spots).
  - Caps: up to `10` venue spots and up to `4` poor-area spots.

On `vice-key-1.json`, this currently selects **13 spots**: 8 clubs/bars, 1 suspicious venue (`afterhoursCustoms`), 4 `housing-budget` sidewalks, and 0 `housing-rich` spots.

---

## 4. Routine & Interactions

### Short Idle Patrol / Pace
- Each night worker probes safe land/collider-free curb bounds (`±3.4m` perpendicular to `homeHeading`).
- Alternates between `idle` (`2.5–5.8s`, facing outward) and slow `pace` (`0.92–1.16 m/s`, `pose: "walk"`).
- Pauses pacing immediately when reacting to a player, then resumes after the player leaves.

### Honk / Pull-Up Beckoning & Car-Class Reactions
- **Horn sync**: `input.horn` flows from `game3d/main.js` (`H` key / mobile horn button, auto-cleared in `sfxHornStop()`) → `game3d/net.js` → `shared/protocol.js` (`sanitizeInput`) → `shared/room.js` (`player.honkTimer = 0.65s`).
- **Triggers**:
  - **Honk**: `<= 14m`, vehicle speed `<= 10 m/s`.
  - **Pull-up**: in vehicle, `<= 10m`, speed `<= 4.5 m/s`.
  - **On-foot approach**: `<= 5.5m` (always rejected).
  - **Release**: holds/refreshes for `4.0s` (`beckon`) or `3.2s` (`reject`), releasing when the player moves past `13.5m` or the timer expires.
- **Car-class rules (`classifyClientVehicle` / `evaluateNightWorkerApproach`)**:
  - **Reject (`pose: "reject"`)**:
    - `on_foot` — no vehicle
    - `bike` — `bicycle`, `bmxBike`, `scooter`, `harleyCruiser`, `dirtBike`, `sportBike`, `quadBike` (or category `bicycle` / `motorcycle`)
    - `beater` — cheap/junker IDs (`homerPinkSedan`, `flintstoneCar`, `chevette`, `unoMille`, `corsaWind`, `palio`, `golQuadrado`, `monza`, `brasilia`, `fiorino`, `logan`, `saveiro`, `kombi`, `astroNah`, `pityCruiser`, `golfCart`, `goKart`, `beachBuggy`, `tractor`, `forklift`, `garbageTruck`), `price <= 2500`; damage alone does not make a model a beater
    - `police` — police or `emergency` category vehicles
    - Unusable vehicles: burning, wrecked, sinking, or otherwise undriveable. Smoke and damage on a car that still runs do not cause a rejection.
  - **Accept (`pose: "beckon"`)**:
    - `luxury` — category `exotic`, `hypercar`, `luxury`, `sports`, or `price >= 30000` (uses flirty luxury lines)
    - `standard` — all other accepted cars/SUVs/sedans
- **3D Poses (`npcs3d/builders.js`)**:
  - `beckon`: hip sway + right-arm wave (purse stays on the left arm).
  - `reject`: aloof lean back + right-arm palm-out wave-off + head shake.
- **Heart Particles (`game3d/npc-renderer.js`)**:
  - Floating pixel-art heart sprites (shared 16×16 nearest-filtered texture, tinted `#ff4f8b` / `#ff7aa8` / `#ff2f73`) spawn every `0.34s` above her head **only while `npc.pose === "beckon"`**. They rise, sway, fade out over `1.35s`, and dispose cleanly.

### Ambient Street Lines
- Passing within `11m` (while she is not in `beckon`/`reject`) emits a venue-tailored line (`club`, `suspicious`, `parking`, `poor_area`) via `S2C.PLAYER_EVENT` (`event: "night_worker_line"`).
- Cooldowns: `16–22s` per NPC for ambient lines, `8.5s` for reaction lines, `3.5s` per listener for non-direct lines. Direct `beckon`/`reject` reactions bypass the ambient listener cooldown.
- On the client, displays the line with her 3D portrait + street name in `#npcChatBubble` and plays a matching female voice cue (`greet` for accept/ambient/dawn, `near` for reject). Ambient/dawn lines do not overwrite an active manual `E`-talk bubble.

### Dawn Walk-Off
- When observed at dawn (`<= 48m` from any player), she sets `leavingForDawn = true` and enters `dawn_walk_off`.
- Emits one `dawn` farewell line if a player is within `14m`.
- Walks away from the closest observer along land at `1.35 m/s` (`pose: "walk"`).
- Despawns once `> 48m` from all observers or after `22s`.

---

## 5. Key Files

- [shared/night-workers.js](../shared/night-workers.js) — schedule, crowd ratio, shady presets, names, venue classifier, spot collector, vehicle-class rules, line banks, and room-side line emitter
- [shared/npc-manager.js](../shared/npc-manager.js) — `night_worker` routine, curb pacing, reactions, dawn walk-off, and `syncNightWorkers`
- [shared/police.js](../shared/police.js) — room integration, observer vehicle/honk snapshots, and line emitter flushing
- [shared/protocol.js](../shared/protocol.js) / [shared/room.js](../shared/room.js) / [game3d/net.js](../game3d/net.js) — `horn` input sync and `player.honkTimer`
- [npcs3d/builders.js](../npcs3d/builders.js) — `beckon` and `reject` poses
- [game3d/npc-renderer.js](../game3d/npc-renderer.js) — interaction-only floating heart particles
- [game3d/npc-chat.js](../game3d/npc-chat.js) / [game3d/main.js](../game3d/main.js) — street name speech bubbles, horn input binding, and voice cue playback
- [server/test/night-workers.test.js](../server/test/night-workers.test.js) — unit tests covering presets, night boundaries, Vice Key zones, 30% shady crowd cap, car-class rules, pacing, reactions, ambient lines, dawn walk-off, horn input, and line emitter


---

## 6. Companion system

The implementation summary below describes existing outing gameplay. The detailed design notes that follow it are retained for context; their original proposals and dependency audit do not supersede the Waifus plan above.

**Implementation:** Every street night worker can accept a ride. Kandy (Midnight Bar) and Peaches (Salty Parrot) keep their established identities and relationship histories. Slow down in an eligible car within about 10 meters, then press **E** or tap **Invite for a ride**. Parking in an exact spot, aligning the passenger door, and unblemished health are not required. The companion walks to the passenger-side door and climbs in. Traffic and obstacles do not cancel a reserved pickup. If she rejects the car, the pickup panel says why. All sports cars, exotics, hypercars, and ordinary road cars with a passenger cabin have a front passenger seat; the NPC can still refuse beaters, police vehicles, bikes or an undriveable car. An accepted invitation adds the companion to the party HUD next to health. The portrait opens Talk, activity invite, wait/follow, and Leave Party. Parking and ordinary door transitions keep the party together; leaving a seat or ending a ride does not dismiss the companion. The first completed ride unlocks diner and bar outings with that contact. Meet inside or drive there together, order for two, talk, and share coffee/a meal or dance/chat. Companion UI and all 153 dialogue alternatives support English, PT-BR and Spanish. House dates, move-in and gifts are out of scope; home ownership is developed separately.

**Goal:** Go from a curbside wave to a ride, a relationship that survives another night, and a playable date. Build the three mechanics once. Adult night workers and eligible adult beach, swimwear and town pedestrians share the same companion loop. Ordinary pedestrians can respond whenever their usual population is present; their outfits, routines, and day/night schedule are not replaced by the night-worker routine. Their contacts are saved by stable region and pedestrian slot. Keep the current horn, pull-up, heart, reject, ambient, and dawn behaviors for everyone else. This is a social loop, not the unimplemented paid service or a prerequisite for story progress.

### What to reuse and what to add

| Piece | Current foundation | Proposed change |
| --- | --- | --- |
| Who can hang out | Night workers are spawned by `NpcManager`. | Each uses a stable region + venue ID or sidewalk location, never a transient spawn index. Names, looks, and preferences are derived from the contact ID. Kandy and Peaches keep their original IDs. A worker at a removed venue will not reappear elsewhere with someone else's history. |
| Who remembers you | [NpcService](../shared/npc-service.js), [relationship rules](../shared/npc-relationship.js), and the existing [NPC relationships table](../server/db/migrations/006_npc_relationships.sql) already support private, per-player named NPC progress. NpcService currently admits registry NPC IDs only. | Extend the lookup/load/contact path to recognize opted-in companion IDs and reuse the existing store. Leave named story NPC behavior and existing saved rows unchanged; do not add a second relationship database. |
| Who is in the car | [VehicleRegistry](../shared/vehicle-registry.js) tracks a driver, not a general passenger roster. [Rider configs](../shared/rider-config.js) provide vehicle-local seat poses. | One front-passenger slot for ordinary road cabins. The renderer fits it from the model's front window or authored open cockpit, with offsets for hand-built cabins. Keep normal driver enter/exit semantics. |
| What the player sees | [Night worker dialogue](../shared/night-workers.js), [NPC chat](../game3d/npc-chat.js), shared room/snapshots and existing [mission route UI](../game3d/mission-road-route.js). | Add a localized contextual prompt, optional route pin, and passenger presence for nearby viewers. Keep offers, relationship stats, memories and date results private to the player. Render seated NPCs from the vehicle pose, not from a second simulated pedestrian. |

**Module boundary:** A room-side companion coordinator owns temporary offers, seats and outings. NPC-specific adapters decide when and how to offer an interaction and supply personality/dialogue/destination choices. The night-worker adapter reuses her existing approach and car-class checks; a future beach adapter can offer an on-foot conversation or a meetup instead. Both use the same boarding, relationship and date rules. Attach the feature to explicit contact IDs, not a whole population category.

### 1. Passenger pickup and drop-off

- A beckon signals interest, not automatic boarding. While slow and nearby in a driveable car with an empty fitted seat, show **Invite for a ride** (same contextual interaction on desktop and touch). An accepted invitation locks the NPC and reserves the seat together on the authoritative room tick. A second player or repeated press gets no second passenger, no extra reward and no duplicate NPC.
- Keep the visible flow short: **curbside → boarding → riding → drop-off**. Play a short cosmetic step and transition directly to the seat. If the car becomes undriveable, pulls away beyond pickup range, or the outing is cancelled, release both claims and restore her at a safe position.
- Give her one optional nearby drop-off request and a few rate-limited reactions to clear events, such as a smooth stretch of driving or a hard collision. Kandy likes a steady ride; Peaches likes a scenic detour. Let either ask to end the ride without creating a combat or chase mechanic. Finishing builds trust and affection, not cash or health.
- Drop off only after stopping on safe land beside a clear pedestrian exit anchor. If blocked, show **Find a safe place to stop**; never spawn her in traffic, water or a wall. Dawn stops new offers but does not erase an occupied passenger. Finish at a safe stop or expire after a short grace period. On disconnect, driver exit, vehicle loss/wreck, death/respawn, room change or expiry, end the outing cleanly, release both claims, and restore her at a safe authored anchor if the room can still render her. Otherwise retire the visual cleanly. No abandoned seat or orphan NPC can survive restart.

### 2. Relationships that persist

- Reuse the existing per-player relationship state. For this first cast, drive behavior with **affection**, **trust**, and one compact recent-memory tag such as `first_ride`, `safe_dropoff` or `diner_date`. Reuse the existing stage rules where possible; a date invitation requires enough trust plus a completed ride, not a separate romance stat or a gift purchase.
- Small gains come from a completed outing, not from honking or cycling buttons. Store one authoritative completion per outing with ordered writes for that player/contact key so a retry or reconnect cannot double-count or replace newer progress. Cancellation, interruptions, and declined invitations do not erase progress. No offline decay, chores or daily streak.
- A returning player gets a context line about the last shared activity. Other players' history never affects it. SQL holds finished progress only; in-flight seats and outings stay in the room and are not resumed after reconnect. For the existing solo loopback ([solo.js](../game3d/solo.js)), add a save adapter scoped to the local solo profile to preserve progress across reloads; do not sync solo changes into a live account. Until that adapter is in place, solo progress is session-only.

### 3. Dates inside venues

> Current implementation and test coverage: [Overnight companion and date polish](overnight-waifu-polish.md). The original scope below is historical; the newer loop pairs real chairs, adds serving/drink animation and expands to bar, café, diner and free shop activities.

Dates are a short, playable social outing inside an existing interior, not a waypoint that automatically grants affection. Aim for about 30–60 seconds of interaction after arrival, at the player's pace. Ship Seagrape Diner and Midnight Bar first; Salty Parrot and Rusty Anchor can reuse the same bar activity with different anchors and dialogue once checked. Beach/yacht visits are later venue types, not first-release requirements.

**Shared date loop**

1. Invite a contact who has completed a ride and has enough trust. Choose **Diner date** or **Bar date** from the venues she is willing to visit. She can agree, suggest the other venue, or decline. Show the existing route marker without overriding or advancing story objectives; cancellation clears only the date marker.
2. Arrive together in a supported car, park safely, and enter the actual venue as normal. Alternatively arrange to meet there. On a successful interior transition, move the one companion representation from the outdoor outing to the player's private interior cast, then show her at a checked seat/standing anchor. No outdoor duplicate, long-distance follower AI or NPC pathfinding through doors.
3. Order something for two at the existing counter, walk to the marked social spot, exchange one short conversation choice, then do the venue-specific activity below. The NPC responds using her personality and previous outing memory. No long branching conversations and no forced cutscene.
4. **End date** finishes the outing after the agreed activity, with a brief goodbye and private affection/trust result. She can also agree to ride again if a safe passenger seat is available. If the player leaves early, cancels, disconnects or the venue is unavailable, cleanly close the date and release her; no reward for an incomplete outing. No automatic sexual interaction, relationship purchase, or mandatory romance.

| Beat | Diner (Seagrape Diner) | Bar (Midnight Bar) |
| --- | --- | --- |
| Order for two | At the counter choose coffee for two ($12) or two meals ($40), using current catalog prices. | Choose two cold beers ($24) or two Rum Runners ($40) at the counter. Other compatible venues can offer their current special/non-alcoholic drink instead. |
| Spend time together | NPC sits at a selected booth/table anchor. The player walks up and presses E / taps Talk. One dialogue choice: ask about her day, tell a funny story, or flirt. | NPC waits at a booth/counter anchor. Same conversation choice, with bar-specific replies. |
| Main activity | Press **Share a meal** (or **Have coffee together**) at the spot. Reuse seated/hand-prop poses where suitable; a short exchange and a small shared-food animation or line are enough. No need for a food simulation. | Press **Dance together** at a verified clear floor anchor. NPC plays existing dance loops; player can stop or leave normally. About 8 seconds of dancing followed by her reaction; offer **Keep chatting** at the booth on bars without a suitable dance space. No rhythm game or new dance scoring. |
| Finish | "That was actually nice." Return to the entrance or conclude at the table. | "Not bad. Nobody called an ambulance." End the date or stay in the bar as normal. |

**Personality without a giant dialogue tree:** Kandy prefers a relaxed meal, attentive conversation and a quiet table; Peaches prefers a lively bar, jokes and dancing. Each choice uses the same three generic response IDs with a small fixed per-contact reaction table (warm/neutral/awkward); a neutral or awkward response is recoverable, not a failed date. A good match gives a modest affection bonus, successful completion builds trust. Paying for expensive drinks does not guarantee a better relationship. Rotate a few localized lines and remember the venue/activity and previous outcome, not a full transcript. No new romance currency, jealousy simulation, hunger/thirst system, daily obligation or persistent NPC schedule.

**Implementation boundary:** [Interior types](../shared/interiors.js) already expose diner/bar counters and menus, [items catalog](../shared/items-catalog.js) owns shop prices, and [interior people](../game3d/interior-people.js) / [dance poses](../game3d/interior-dance.js) already support local casts and dancing. Date venues declare a building ID, allowed menu items, social/optional dance anchors and line keys. Reuse the existing private pocket-interior flow. The date-specific order is a server-validated quote bought once for two, based on the current menu prices; it counts toward the date only after an explicit accepted purchase and must never grant doubled player healing or charge again on retry. Ordinary shopping stays unchanged. If funds are insufficient, offer the cheaper option or cancel before charging; already-served orders aren't refunded. The dialogue and activity require the correct player/contact/interior/anchor; complete only once per outing, no rewards from repeating a button. Keep the temporary progression in the companion coordinator (invited → arrived → ordered → talked → activity → finished/cancelled), store only finished relationship progress, and use a configurable short repeat cooldown rather than a daily chore. No global shared date reservations needed for private interiors; the outdoor contact still has one authoritative claim.

**Additional acceptance checks:** the date must feel like the player is actually taking someone out; there is a visible companion, purchase choice, conversation and activity in the room, with a clear result and exit. Check both venues, no-space/blocked anchor fallback, insufficient cash, repeated confirmation, early exit, reconnect and existing story/normal counter transactions. E and touch use the same actions, Esc closes a prompt (not silently discarding an outing), and all prompts work in EN/PT-BR/ES. Do not ship a placeholder venue that just rewards arrival.

### 4. Dependency gate for future activities (original dev audit, 2026-12-22)

**For future activities. Before implementing any new companion activity, inspect the current branch for its supporting system, classify it as ready / extension needed / missing, and ask Luana before starting a missing subsystem or changing the agreed scope.** Do not recreate a feature that another branch is implementing. Recheck after merges. The following was confirmed by reading the current dev source; it is not a claim of end-to-end gameplay verification.

| Support | Status on dev | Decision |
| --- | --- | --- |
| Street night-worker offers, poses, hearts, schedule | Ready: shared/night-workers.js and shared/npc-manager.js | Reuse existing offers; stable authored contact IDs still need to be added for the selected companions. |
| Food/drink catalog, venue menu and prices | Ready: shared/items-catalog.js, shared/interiors.js, game3d/interior-menu.js | Date offers use catalog IDs and the venue's resolved menu prices, not new duplicated items or hardcoded prices. |
| Economy and counter interaction | Extension: shared/interior-service.js already checks visit, vendor, proximity, money, transaction IDs, and applies idempotent economy transactions. Ordinary healing purchases reject FULL_HP. | Add one explicit date-order action for two servings that reuses authoritative checkout and permits social purchases at full health. Never bypass regular shop rules for unrelated purchases. |
| Private diner and bar rooms, NPC cast and interaction | Ready foundation: shared/interior-service.js, shared/interior-life.js, game3d/interior-people.js | Need validated activity anchors, a companion cast adapter and date progression. Existing guestLines lookup expects static residents/dancers, so route companions through their own dialogue bank instead. |
| Seated NPCs, eating/pouring props, club dances | NPC routines available; paired player social animation / direct booth seating is not a verified existing feature. | Reuse NPC sit/hand-prop/dance routines, nearby E/touch player interaction. If an actual player dance/sit pose is needed, ask before extending the player animation controller; no synchronized two-character animation required. |
| Passenger seats | Missing general passenger ownership/replication: shared/vehicle-registry.js tracks drivers; shared/rider-config.js has model-specific rider poses, not a general second seat. | Implemented one reserved companion seat and boarding/cleanup lifecycle for eligible road cabins. Bikes, single-seat equipment, boats, and aircraft have no companion seat. |
| Affection, trust, memory and contacts | Partial: shared/npc-service.js, shared/npc-relationship.js, server/db/store.js and migration 006 support per-player named NPC state. | Extend registry/state lookup for stable companion IDs, persist localized memory keys and once-only outing outcomes. Existing solo.js passes a null NPC store: offline persistence needs a small local adapter. |
| Synthetic voice, portraits, localized message box | Ready foundation: game3d/npc-traffic-voice.js, game3d/main.js sfxNpcVoice, game3d/npc-chat.js and existing locale copy. | Add companion dialogue cue and line/variant keys, as specified below; no recorded voices or new audio service. |
| Property ownership and residential visits | Residential interiors exist (shared/home-interior-plans.js, shared/interiors.js); vehicle ownership exists separately. There is no verified completed home ownership system on dev; Luana is implementing it on another branch. | **Blocked for home dates, move-in, owned-home access, household storage, furnishing and parties.** Do not implement or duplicate home ownership in this work. Wait for the other branch to merge and verify the actual ownership/access/garage/item contracts. Diner/bar dates and rides do not depend on home ownership. |
| Inventory, owned gifts and collectible placement | Common item catalog exists, but server/services/inventory-service.js is still a TODO for atomic validated grants/consumption. A menu purchase is not the same as durable household inventory. | Do not add gifts, stored personal items or collectible placement until a suitable inventory/ownership contract is confirmed. Food/drink dates consume at the venue and do not need one. |

**Dependency-first release:** Diner/bar meetups use existing venues independent of the fitted passenger slot. The current build ships both. All house-based features remain deferred until the home branch is ready.

### 5. Dialogue variety and fake speech requirements

- Author content as data, not conditionals: stable dialogue ID, event key, speaker/personality, optional venue/stage/memory filter, English/PT-BR/Spanish text under the same ID. Reuse the existing translation mechanism; no unlocalized fallback string shipped. Add new lines for invitation/decline, boarding, driving, arriving, ordering, warm/neutral/awkward conversation, meal, dance/chat, completion, goodbye and remembered outings.
- For the first two contacts, target **6–8 alternate lines per frequent reaction category per contact**, with at least 3 for uncommon safety/failure cases (can use shared generic lines). At least **120 distinct localized dialogue IDs** across character-specific and shared pools for the initial feature, plus every UI/failure string. Write additional lines during implementation instead of just using the few examples below. Keep all three languages equally complete and match placeholders.
- Choose from the appropriate personality/venue/stage pool with a small per-player/contact shuffle bag; no immediate repetition, exhaust eligible alternatives before recycling. Remember at most the last few IDs or a compact cursor per active pool, not the entire conversation history. Use locale keys, not saved sentences. No additional AI generation, network request or large runtime simulation.
- **Every newly displayed companion NPC message box line plays her existing code-only fake speech**, including follow-up lines, not just first greetings. Use a dedicated short conversational cue built with npc-traffic-voice.js; preserve the higher register for woman/glam presets and stable speaker seed by contact ID. Pick a small set of cached syllable patterns (warm/neutral/awkward variants) with a short cadence suited to the displayed line. Trigger at actual message-box display, once per distinct message event; no speech for redraws/retries, hidden bubbles, UI button labels or the player's choices.
- Existing sfxNpcVoice applies a 2.8s same-speaker greeting cooldown and global throttling; do not use the greet cue for every sentence or remove throttling globally. Use a separate conversational cue, respect mute/SFX volume, tab/audio state, proximity, and cap overlapping clips to one per active dialogue. When a new visible line replaces an earlier one, stop/fade stale speech and start the next (or use a short bounded delay). No real voice recordings, speech API, or synthesized language pronunciation needed.
- Include a few alternative lines throughout every activity, not merely random greeting phrases. During later implementation verify that successive accepted dialogue messages change, correct voice plays once per line, and that changing the language retains the same dialogue meaning; repeat talk should not grant relationship gains or charge for another order.

### Example dialogue and UI copy

| Trigger | English | Português (Brasil) | Español |
| --- | --- | --- | --- |
| Kandy, invites you to offer a ride | Nice ride. Got room for one more? | Carrão. Tem lugar pra mais uma? | Bonito auto. ¿Hay sitio para una más? |
| Peaches, agrees to board | Shotgun. And I pick the radio. | Vou na frente. E eu escolho a rádio. | Voy de copiloto. Y yo elijo la emisora. |
| NPC declines today | Not tonight, hon. Maybe another time. | Hoje não, amor. Quem sabe outro dia. | Hoy no, cariño. Quizá otro día. |
| NPC, before boarding | Hold still a second. I’m getting in. | Para um segundinho. Tô entrando. | No te muevas un segundo. Ya subo. |
| Kandy, after a smooth ride | Look at you. Not a single curb. | Olha só. Não subiu em nenhuma calçada. | Mira nada más. No te subiste ni a una acera. |
| Peaches, after a hard bump | I said shotgun, not crash test dummy! | Eu disse que ia de carona, não que era boneca de teste! | ¡Dije que iba de copiloto, no que era un maniquí de pruebas! |
| NPC asks for drop-off | Drop me by the diner, would you? | Me deixa perto da lanchonete? | ¿Me dejas cerca del restaurante? |
| Kandy, goodbye at safe curb | Thanks for the ride. See you around. | Valeu pela carona. A gente se vê. | Gracias por traerme. Nos vemos. |
| Kandy, greeting after a previous ride | Hey, I remember you. Thanks for the lift last time. | Ei, lembro de você. Valeu pela carona da outra vez. | Oye, me acuerdo de ti. Gracias por llevarme la otra vez. |
| Peaches, suggests a diner date | Let's get something to eat. I skipped dinner. | Bora comer alguma coisa. Pulei o jantar. | Vamos a comer algo. Me salté la cena. |
| Kandy, at the diner | Finally, somebody who takes me somewhere with chairs. | Finalmente alguém que me leva a um lugar com cadeiras. | Por fin alguien que me lleva a un sitio con sillas. |
| NPC, after the order | Look at us, almost respectable. | Olha a gente, quase respeitável. | Míranos, casi respetables. |
| Kandy, warm conversation | You actually listen. That's rare around here. | Você escuta de verdade. Isso é raro por aqui. | De verdad sabes escuchar. Eso es raro por aquí. |
| Peaches, warm conversation | Okay, you got me. That was funny. | Tá bom, me pegou. Essa foi boa. | Vale, me ganaste. Esa estuvo buena. |
| NPC, awkward conversation | Wow. Let's pretend you didn't say that. | Nossa. Vamos fingir que você não disse isso. | Vaya. Hagamos como si no hubieras dicho eso. |
| Peaches, at the bar | Come on. Two left feet are still two feet. | Anda. Dois pés esquerdos ainda são dois pés. | Vamos. Dos pies izquierdos siguen siendo dos pies. |
| NPC, after dancing | Not bad. Nobody called an ambulance. | Nada mal. Ninguém chamou a ambulância. | Nada mal. Nadie llamó a una ambulancia. |
| NPC, finishing diner date | That was actually nice. Let's do it again sometime. | Foi bem gostoso, de verdade. Vamos repetir qualquer dia. | La verdad, estuvo muy bien. Repitamos algún día. |
| NPC, finishing bar date | Next time I'm picking the music. | Da próxima vez eu escolho a música. | La próxima vez elijo yo la música. |
| NPC, short on cash | Coffee's fine. I'm not here for a five-star review. | Um café tá ótimo. Não vim fazer avaliação de cinco estrelas. | Un café está bien. No vine a poner una reseña de cinco estrellas. |
| Player action | Diner date | Encontro na lanchonete | Cita en el restaurante |
| Player action | Bar date | Encontro no bar | Cita en el bar |
| Order action | Order for two – {price} | Pedir para dois – {price} | Pedir para dos – {price} |
| Order option | Coffee for two | Café para dois | Café para dos |
| Order option | Meal for two | Refeição para dois | Comida para dos |
| Order option | Two cold beers | Duas cervejas geladas | Dos cervezas frías |
| Order option | Two Rum Runners | Dois Rum Runners | Dos Rum Runners |
| Player action | Meet at the table | Encontrar na mesa | Reunirse en la mesa |
| Talk option | Ask about her day | Perguntar como foi o dia dela | Preguntar cómo le fue el día |
| Talk option | Tell a funny story | Contar uma história engraçada | Contar una historia graciosa |
| Talk option | Flirt | Paquerar | Coquetear |
| Activity | Share a meal | Comer juntos | Comer juntos |
| Activity | Have coffee together | Tomar café juntos | Tomar café juntos |
| Activity | Dance together | Dançar juntos | Bailar juntos |
| Activity | Keep chatting | Continuar conversando | Seguir conversando |
| Player action | End date | Encerrar encontro | Terminar cita |
| Date result | Great date! | Ótimo encontro! | ¡Gran cita! |
| Date result | Date complete | Encontro concluído | Cita completada |
| Date result | Date cancelled | Encontro cancelado | Cita cancelada |
| Failure reason | Not enough cash | Dinheiro insuficiente | Dinero insuficiente |
| Failure reason | This venue is unavailable | Este local está indisponível | Este lugar no está disponible |
| Failure reason | Wait before inviting again | Espere um pouco antes de convidar de novo | Espera un poco antes de volver a invitar |
| Result | Affection +{amount} | Afeição +{amount} | Afecto +{amount} |
| Result | Trust +{amount} | Confiança +{amount} | Confianza +{amount} |
| Player action | Invite for a ride | Convidar pra dar uma volta | Invitar a dar una vuelta |
| Player action | Ask on a date | Convidar pra um encontro | Invitar a una cita |
| Player action | End outing | Encerrar o passeio | Terminar la salida |
| Safety prompt | Find a safe place to stop | Procure um lugar seguro pra parar | Busca un lugar seguro para parar |
| Busy or invalid seat | Passenger seat unavailable | Banco do passageiro indisponível | Asiento del copiloto no disponible |
| Kandy, alternate invitation | Want to grab coffee? Somewhere with air conditioning. | Bora tomar um café? Em algum lugar com ar-condicionado. | ¿Tomamos un café? En algún lugar con aire acondicionado. |
| Kandy, alternate invitation | I could use a quiet booth and ten minutes without a car horn. | Eu queria uma mesa tranquila e dez minutos sem buzina. | Me vendría bien una mesa tranquila y diez minutos sin bocinazos. |
| Peaches, alternate invitation | Pick a bar. If the music's terrible, we leave. | Escolhe um bar. Se a música for horrível, a gente vai embora. | Elige un bar. Si la música es terrible, nos vamos. |
| Peaches, alternate invitation | Buy me a soda and I'll show you my worst dance move. | Me paga um refri e eu te mostro meu pior passo de dança. | Invítame a un refresco y te enseño mi peor paso de baile. |
| Kandy, food arrives | Hot food, no sirens. We're moving up in the world. | Comida quente, sem sirenes. A gente tá subindo na vida. | Comida caliente, sin sirenas. Estamos progresando. |
| Kandy, food arrives | Look, actual plates. Fancy. | Olha só, pratos de verdade. Que chique. | Mira, platos de verdad. Qué lujo. |
| Peaches, bar order | Cheers to making questionable decisions responsibly. | Um brinde a tomar decisões duvidosas com responsabilidade. | Brindemos por tomar decisiones dudosas con responsabilidad. |
| Peaches, bar order | This place has better music than your radio. Sorry. | Aqui toca música melhor que no seu rádio. Foi mal. | Aquí ponen mejor música que en tu radio. Perdón. |
| Kandy, neutral reply | Fair enough. Tell me something else. | Justo. Me conta outra coisa. | Está bien. Cuéntame otra cosa. |
| Peaches, neutral reply | I'll give you a six out of ten for effort. | Vou te dar seis de dez pelo esforço. | Te doy un seis de diez por el esfuerzo. |
| Kandy, remembered diner | Back for the good coffee? I remember. | Voltou pelo café bom? Eu lembro. | ¿Volviste por el buen café? Me acuerdo. |
| Peaches, remembered bar | Last time you danced like a shopping cart. Ready for round two? | Da última vez você dançou igual a um carrinho de supermercado. Bora pra segunda rodada? | La última vez bailaste como un carrito de supermercado. ¿Listo para la segunda ronda? |
| Kandy, alternate goodbye | Thanks for a night that didn't end in a police chase. | Valeu por uma noite que não terminou em perseguição policial. | Gracias por una noche que no acabó en una persecución policial. |
| Peaches, alternate goodbye | Same time next time? No promises about my dance moves. | Mesmo horário da próxima vez? Não prometo nada sobre meus passos de dança. | ¿A la misma hora la próxima vez? No prometo nada sobre mis pasos de baile. |

Use locale keys for **every** new UI string, dialogue variant, memory label, and failure reason. Author English, PT-BR and Spanish in the same change, using the current locale system and preserving placeholders. Persist memory tags, not rendered prose, so contacts can switch language without stale text. Reuse the existing synthetic voice engine for every companion message box line, as specified above; no recorded lines needed.

### Build order and release checks

1. **One ride:** all street night workers and road cabins, real boarding/seated pose, a contextual drop-off, and cleanup. Check what the driver and a nearby second player see, especially when two players invite the same NPC and when the vehicle breaks or the driver disconnects.
2. **Memory:** reconnect, relaunch solo, return the next night, and check that the same NPC remembers the correct player. Verify no double awards on retries, no impact to story NPCs and no permanent penalty on cancellation.
3. **Two dates:** playable diner and bar outings, with a meetup fallback, actual order, conversation, and venue-specific activity. Verify desktop and touch prompts in English, PT-BR and Spanish. The same available diner and bar destinations work with beachgoers and town contacts.

Budget for at most one live outing per player and one rider per supported car. Keep only active outings ticking, choose from authored anchors rather than free-roaming AI, and reuse the existing NPC and vehicle update flow. No background simulation for saved relationships.
