# Night Worker ("Hooker") System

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
| Car-class reactions (rejects on-foot, bikes, beaters, smoking/damaged, police) | Implemented |
| Ambient street lines & female voice cues | Implemented |
| Floating pixel-art heart particles while interacting (`beckon`) | Implemented |
| Dawn walk-off (instead of instant vanish when observed) | Implemented |
| Getting into the car / passenger seat | **Not implemented** |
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
    - `beater` — cheap/junker IDs (`homerPinkSedan`, `flintstoneCar`, `chevette`, `unoMille`, `corsaWind`, `palio`, `golQuadrado`, `monza`, `brasilia`, `fiorino`, `logan`, `saveiro`, `kombi`, `astroNah`, `pityCruiser`, `golfCart`, `goKart`, `beachBuggy`, `tractor`, `forklift`, `garbageTruck`), `price <= 2500`, or smoking/burning/exploded/`hp < 35%`
    - `police` — police or `emergency` category vehicles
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

## 6. Proposed companion system (not implemented)

**Goal:** Go from a curbside wave to a ride, a relationship that survives another night, and a playable date. Build the three mechanics once. Enable them first for a small cast of adult night workers; adult beachgoers and other NPCs can opt in later without new seat, save, or date logic. Keep the current horn, pull-up, heart, reject, ambient, and dawn behaviors for everyone else. This is a social loop, not the unimplemented paid service or a prerequisite for story progress.

### What to reuse and what to add

| Piece | Current foundation | Proposed change |
| --- | --- | --- |
| Who can hang out | Night workers are spawned by `NpcManager`; street names currently come from spawn order. | Define a tiny authored companion roster (start with Kandy and Peaches), with an immutable contact ID, adult flag, preferred locations, and personality. Reference an authored region/venue anchor, not a spawn index, mesh, coordinate or display name. The same contact ID survives street rerolls, dawn and map edits; if her venue is removed, she is temporarily unavailable rather than remapped to another NPC. |
| Who remembers you | [NpcService](../shared/npc-service.js), [relationship rules](../shared/npc-relationship.js), and the existing [NPC relationships table](../server/db/migrations/006_npc_relationships.sql) already support private, per-player named NPC progress. NpcService currently admits registry NPC IDs only. | Extend the lookup/load/contact path to recognize opted-in companion IDs and reuse the existing store. Leave named story NPC behavior and existing saved rows unchanged; do not add a second relationship database. |
| Who is in the car | [VehicleRegistry](../shared/vehicle-registry.js) tracks a driver, not a general passenger roster. [Rider configs](../shared/rider-config.js) provide vehicle-local seat poses. | Add one supported front-passenger slot, with a fitted seat and door-side anchor per supported model. Start with a short allowlist of ordinary cars, not every cabin, bike, boat or aircraft. Keep normal driver enter/exit semantics. |
| What the player sees | [Night worker dialogue](../shared/night-workers.js), [NPC chat](../game3d/npc-chat.js), shared room/snapshots and existing [mission route UI](../game3d/mission-road-route.js). | Add a localized contextual prompt, optional route pin, and passenger presence for nearby viewers. Keep offers, relationship stats, memories and date results private to the player. Render seated NPCs from the vehicle pose, not from a second simulated pedestrian. |

**Module boundary:** A room-side companion coordinator owns temporary offers, seats and outings. NPC-specific adapters decide when and how to offer an interaction and supply personality/dialogue/destination choices. The night-worker adapter reuses her existing approach and car-class checks; a future beach adapter can offer an on-foot conversation or a meetup instead. Both use the same boarding, relationship and date rules. Attach the feature to explicit contact IDs, not a whole population category.

### 1. Passenger pickup and drop-off

- A beckon signals interest, not automatic boarding. While stopped nearby in an eligible healthy car, with a clear passenger door and empty fitted seat, show **Invite for a ride** (same contextual interaction on desktop and touch). An accepted invitation locks the NPC and reserves the seat together on the authoritative room tick. A second player or repeated press gets no second passenger, no extra reward and no duplicate NPC.
- Keep the visible flow short: **curbside → boarding → riding → drop-off**. Play a brief step-in at the authored door anchor and a seat pose instead of long-range pathfinding or a physics shove. If the car moves early, the door is blocked, either party cancels, or boarding times out, release both claims and return her to a safe curb. Revalidate before settling into the seat.
- Give her one optional nearby drop-off request and a few rate-limited reactions to clear events, such as a smooth stretch of driving or a hard collision. Kandy likes a steady ride; Peaches likes a scenic detour. Let either ask to end the ride without creating a combat or chase mechanic. Finishing builds trust and affection, not cash or health.
- Drop off only after stopping on safe land beside a clear pedestrian exit anchor. If blocked, show **Find a safe place to stop**; never spawn her in traffic, water or a wall. Dawn stops new offers but does not erase an occupied passenger. Finish at a safe stop or expire after a short grace period. On disconnect, driver exit, vehicle loss/wreck, death/respawn, room change or expiry, end the outing cleanly, release both claims, and restore her at a safe authored anchor if the room can still render her. Otherwise retire the visual cleanly. No abandoned seat or orphan NPC can survive restart.

### 2. Relationships that persist

- Reuse the existing per-player relationship state. For this first cast, drive behavior with **affection**, **trust**, and one compact recent-memory tag such as `first_ride`, `safe_dropoff` or `diner_date`. Reuse the existing stage rules where possible; a date invitation requires enough trust plus a completed ride, not a separate romance stat or a gift purchase.
- Small gains come from a completed outing, not from honking or cycling buttons. Store one authoritative completion per outing with ordered writes for that player/contact key so a retry or reconnect cannot double-count or replace newer progress. Cancellation, interruptions, and declined invitations do not erase progress. No offline decay, chores or daily streak.
- A returning player gets a context line about the last shared activity. Other players' history never affects it. SQL holds finished progress only; in-flight seats and outings stay in the room and are not resumed after reconnect. For the existing solo loopback ([solo.js](../game3d/solo.js)), add a save adapter scoped to the local solo profile to preserve progress across reloads; do not sync solo changes into a live account. Until that adapter is in place, solo progress is session-only.

### 3. Dates inside diners and bars (first release)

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

Use locale keys for **every** new UI string, dialogue variant, memory label, and failure reason. Author English, PT-BR and Spanish in the same change, using the current locale system and preserving placeholders. Persist memory tags, not rendered prose, so contacts can switch language without stale text. Reuse existing voice cues for greetings and reactions; no recorded lines needed.

### Build order and release checks

1. **One ride:** two opted-in contacts, a few fitted cars, real boarding/seated pose, a contextual drop-off, and cleanup. Check what the driver and a nearby second player see, especially when two players invite the same NPC and when the vehicle breaks or the driver disconnects.
2. **Memory:** reconnect, relaunch solo, return the next night, and check that the same NPC remembers the correct player. Verify no double awards on retries, no impact to story NPCs and no permanent penalty on cancellation.
3. **Two dates:** playable diner and bar outings, with a meetup fallback, actual order, conversation, and venue-specific activity. Verify desktop and touch prompts in English, PT-BR and Spanish. Finish this slice before connecting beachgoers or adding venue types.

Budget for at most one live outing per player and one rider per supported car. Keep only active outings ticking, choose from authored anchors rather than free-roaming AI, and reuse the existing NPC and vehicle update flow. No background simulation for saved relationships.
