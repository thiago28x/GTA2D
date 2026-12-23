# Overnight companion and date polish

## What was broken

The original diner "date spot" was only the north seat of the left table. Kit was already sitting across from that very seat. The companion used it if the exact point was clear, regardless of who had the other chair. The old midpoint check also treated rotated bar walls and furniture as axis-aligned boxes.

## Current loop

1. After the first successful ride, click/tap the companion's body or party portrait, open **Invite to an activity**, and pick an available venue. Her favorite hangout is offered first. The door still uses the normal room system.
2. In food/drink venues, order for two at the counter using the existing item catalog. The order card shows a personal pick when it is sold here. Then walk to the reserved table and choose **Sit together**. The companion walks there independently, faces the actual table/counter, and eases into the chair. The player can always stand by moving, and can sit again without paying or making service repeat.
3. The server carries a tray from the existing staff anchor, sets down two cups or plates, and walks back. In bars, some passes run behind the counter. The server always checks the same furniture footprint used by movement, including orients/offsets. If a temporary staff route is unusable, the short counter-service delivery keeps the date playable.
4. Pick a topic, then have coffee, eat, sip drinks, make an optional shared toast, or dance where the room has a clear floor. The table order produces different prop silhouettes (coffee, beer, rum, shake/cooler, donut, meal). Both characters have their own timed lift, sip/bite/chew and set-down poses.
5. Surf Shop and Corner Market are free, standing dates. Walk to the marked rack to compare boards/colors, plan a day off, choose snacks, or plan a picnic. No counter order, imaginary gift or money movement.
6. Finish the outing or use **End outing, stay together**. Leaving before the activity ends awards nothing. Walking out after the activity ends saves once, as before. Leaving the party is still a separate action.

**Venues:** Seagrape Diner, Glazed, Gator Gal’s, Midnight Bar, Salty Parrot, Rusty Anchor, Snapper Jack, Surf Shop and Corner Market. Each declares the actual Vice Key door and interior type. Neither a renamed nor a missing door can make an invalid venue purchasable. No new homes, stores, inventory transactions, payment gates, NPC spawns or OpenRouter prerequisite.

The paired chairs or standing marks are scoped to one private visit. A table with either end already occupied is not offered; residents are not relocated. When there is no valid pair, the outing shows a clear reason, with no charge or party loss.

## Social interactions and personality

- **Funny:** joke, facepalm, slow clap and fake tantrum.
- **Show off:** robot, air guitar, flex, victory jump and dramatic bow.
- **Expressive:** shrug, wave and sass.
- **Romantic:** compliment and, when she is comfortable, blow a kiss from a distance. A wave, laugh, shy look, blown kiss and cheer were added to the common emote library. No hand/finger animation, forced touch or closeness. Tight interiors and seated guests show only room-appropriate clips.
- Actual clips play on the user model and on the companion, with a brief natural reaction delay. Her temperament determines whether she laughs, claps, shrugs, gets shy, cheers, or answers in kind. The tree is identical from her 3D body and portrait. Emote buttons never award or deduct hearts, and do not call AI.
- Profiles are stable by existing contact ID: Quiet, Carnival, Crate Digger, Foodie, Daydreamer and Competitor. They affect favorite topics, order suggestions, which hangout is listed first, voice/personality lines, quick reactions, and comfort with flirtation. Kandy and Peaches retain their authored identities and signature lines. All new UI/banks have EN, PT-BR, ES and IT.
- Contacts keep the exact venue of the last completed outing alongside the existing trust/affection and heart display. The optional **Date journal** shows the last three real outings and a few things learned about her. Use **Get to know her** to discover her actual favorite order, topic or hangout. A matched choice on a completed outing can teach the same fact naturally. Repeated questions get a fresh callback without another note or relationship points. No DB migration is needed: the bounded structured memory lives in the existing relationship flags and does not include chat transcripts.

## Ownership and extension points

| Area | Module |
| --- | --- |
| NPC identity and existing relationship persistence | `shared/companions.js`, `shared/npc-service.js` |
| Venue/paired seating/path geometry | `shared/date-venues.js` |
| Authoritative outings, session/visit IDs, economy and social validation | `shared/room-companions.js` |
| Per-personality reactions and stable display labels | `shared/date-social.js`, `shared/date-dialogue.js`, `shared/companion-copy.js` |
| Shared clip metadata and articulated animation | `shared/npc-emote-catalog.js`, `npcs3d/emotes.js` |
| Two-menu rendering and command dispatch | `game3d/interaction-tree.js`, `game3d/companion-ui.js` |
| Private scene props and shared player/NPC poses | `game3d/date-scene.js`, `game3d/interior-people.js`, `game3d/companion-emotes.js` |

A private scene retains the ordinary walkable player coordinates. The chair only offsets the rendered avatar by a short distance, so movement, camera, touch and exit remain usable. Scene data is keyed by visit and outing; it cannot keep playing in a new room. The route search runs at order/escort time, not per frame. The only periodic pose updates are the existing private companion motion feed. Treat new action/clip IDs as stable; append translations rather than replacing an old localized line.

**Economy:** the existing per-outing idempotency key and catalog x2 selection stay authoritative; service animation is not a transaction. Leaving after ordering does not refund a valid completed charge. Surf/shop tours use no charge. AI chat, Stripe, food heal effects and ordinary shop checkout are separate.

## Implemented ideas beyond the bug fix

1. **Two distinct ways to hang out:** a proper dinner service vs. an unhurried free shop browse, with different choices and no repeat purchase step.
2. **Taste matters:** a companion recommends familiar food/drink, likes one topic, reacts in a recognizable style, and may favor a different type of date. A neutral topic never ruins the outing.
3. **Choose the tone:** order and talk, then a shared toast or a dance; the world interaction tree also gives the pair playful nonverbal moments.
4. **Keep going afterward:** end a date without breaking up the party, and retain the physical place in Contacts as a hook for a later meetup.

## Verification and next passes

- Verified via Bun, real disposable PostgreSQL and loopback WebSocket: ride unlock, diner/bar/shop flows, consent/context menus, charge-once, stale visit rejection, early exit, completed exit, toast and venue/contact persistence.
- Geometry regression samples routes at nine real map doors; covers occupied pairs, rotated fixtures, position/seat alignment and catalog items.
- JS syntax and Git diff checks. No live OpenRouter, Stripe, production DB, deployment or browser playtest.
- Manual smoke remains useful: first diner date from the player's seat, Gator Gal's booth serving, Rusty Anchor toast, cold reload plus story/multiplayer UI. Because the real game viewport may show silhouettes differently from object/route tests, this step stays listed rather than claimed.
### Phase 2: less friction and more repeatability

- **Arrive together without the route menu.** A nearby companion offers **Start an outing here** inside a supported room, including a second authored diner with the same interior type. It still uses that actual private visit, verified table or shop positions, and the venue's real catalog. Walking into a foyer or shop never silently commits a purchase. If a planned entrance disappears, the plan clears but the party stays together.
- **Actually dance together.** The dance floor now checks for two adjacent, reachable marks. Walk over to the soft marker to join her rhythm; walking elsewhere freely ends your visual dance, without interrupting her. The preferred style comes from her personality. When the floor is blocked, the drink or toast remains a complete low-friction date.
- **Save at the meaningful moment.** The completed activity is durable as soon as it ends. Acknowledge with the Finish button, leave through the door, or close the session after completion: the party transition and relationship write cannot double-award. Walk out before completion without earning a fake outing. Existing saves without the journal keep their hearts, trust, and old last-outing labels.
- **Real room-life props.** Ambient diners and bar guests lift fitted food/drink meshes, the server returns to its work point, and mugs/food lift off still-visible saucers/plates just for the actual gesture. Scene replay advances with real elapsed time even after a tab was hidden; queued actor updates are visit-scoped when the room is fading.

Verified phase 2: six targeted tests, 969 assertions. Real Solo loopback + local saved-state reload, disposable Postgres + WebSocket, all nine venue and dance routes, and actual Three scene-graph prop/pose disposal. Browser visual/manual gameplay still not performed.

### Phase 3: adversarial isolation and persistence

- **Two real game sockets:** complete the first ride with different adult companions, use the same diner door and table in separate visits, and confirm that each player's cast, contacts, two-seat checkout and finish stay private. An abandoned date in one visit doesn't disturb the other visit.
- **Reject stale or forged actions before touching money or points.** A packet for the other player's session or visit, a prior outing ID, a wrong vehicle mode, or an active/reward-pending mission cannot start a date order. A rejected target no longer debounces a quick invite to the next companion. If a planned door is changed or removed, update or cancel the route without dissolving the party.
- **Stay usable on keyboard and reconnect.** The two menu views scroll to the Q-selected option when a branch exceeds its viewport. Completed dates update Contacts once. A transient save retry reuses the same serialized upsert, never overwriting a newer note or replaying a reward. A socket closing during a Contact update cannot interrupt the room tick.

Eight selected tests and 1,033 assertions passed on the isolated feature branch. The two-account regression used the real signed-in game WebSocket handler with disposable PostgreSQL, not live production, and exercised separate receipts, persisted journal entries, and exact stale/mission/vehicle guards. The pure scene-graph tests verify transforms and disposal, not how a real browser frame looks.

### Phase 4: actual rig and room polish

- The actual local player was still built without elbows/knees. It now uses the existing compatible hinged rig. Normal poses reset the wrist mount, so a tilted drink cannot persist into a weapon or another activity. Old non-hinged rigs also stand safely instead of dereferencing a nonexistent joint.
- Arms now reach toward the real lip, cup rim, straw or bite using the same two-bone solver as the blocky emotes. The performer doesn't need hands with fingers. Two separate schedules give the companion a recognizable sipping rhythm, while small variations in seated knees, eye line and chair rises keep the pair from moving like mirrors.
- The waiter keeps the tray level in both walking and lowering poses, turns gradually, switches back to an empty-handed walk after delivery, and sets orders at the actual counter surface. The three purpose-built bars used a taller countertop than their orders previously assumed. Café chairs and existing stools got subtle toe rails; the cup, food, saucer and plate have separate presentation.
- The old ten showcase clips and newer five reaction clips were evaluated on each of the four rig archetypes. Long-footprint clips remain restricted at close spacing or indoors; favorites and coffee pauses have new authored variations, not extra requirements for hearts.

`node scripts/check-date-rigs.mjs` uses the real local player and real Three joints with a draw-free canvas, no browser. It checks the sit/stand transition, fallback for an old unhinged rig, 32 fitted mouth poses, cup grip recovery, a level tray, and 1,440 sampled emote poses across the four bodies. The earlier heuristic over- or under-shot by 17–28 cm at normal scale; the fitted lip targets miss by at most 2.2 cm in this test. These are mesh-transform checks, not a claim about a rendered gameplay frame.

### Phase 5: inputs, feedback and localization

| Situation | What the player can do |
| --- | --- |
| Nearby established companion | Click/tap her visible body or use the nearby **Companion options** shortcut. The party portrait uses the same actions, including when she is out of view. |
| Ready to order, sit, choose a topic or finish | The date card shows the valid choices with the total for two before any charge. E selects, Q changes the selection. The ordinary counter hint doesn't compete with this card. On touch, the action button runs a single ready choice or points to the visible buttons when there is a choice to make. |
| En route to seats, waiting for service, or browsing | The card names the actual next step. An in-progress date also offers **End outing, stay together**. Esc or the close button hides the card without changing the outing; stepping within range and pressing E can open it again. |
| Ready to go | Use the normal exit ring and E/tap, even if a companion is finishing a line. A native story/counter overlay still owns its controls until dismissed. **Leave party** remains a separate action. |
| Venue is full / cash is short | A full venue gives a reason and keeps the companion available. A failed order leaves cash untouched and the counter usable; it doesn't release the table or spawn food. A visible social/date choice never spends money on the bar's separate Q shortcut. |

Standing and seated companions show lightweight overhead remarks for arriving, serving and reacting. A deliberate conversation can still use the existing faux-speech voice and portrait when close. Walk away to shrink that exact line to simple overhead text, or use E/Esc to close it without another line. Dates and incidental speech never interrupt an active mission, and players' existing nearby chat stays verbatim.

36 focused Bun tests and 4,202 assertions passed, including true Solo, two signed-in local WebSocket sessions, a full diner, insufficient cash with retry, menu routing, and the dynamic menu/price/journal/dialog text in EN, PT-BR, ES and IT. `node scripts/check-date-speech.mjs` checks real Three projection, overhead vs. focused lines, voice-once, walkaway, dismiss, clear and verbatim player chat without loading a browser. `node scripts/check-date-rigs.mjs` still validates the poses. Remaining manual review: actual rendered framing when seated and in narrow bars, tap targets and two-input play on mobile, and subjective serving/meal timing.

### Phase 6: merge rehearsal and frame work

- The verified remote `dev` revision `5ebdddb` was the exact base for this work. A detached temporary worktree merged the feature cleanly and produced the exact expected tree. The dry run was aborted and removed; neither `dev` nor `main` was updated.
- The party HUD skips tree rebuilding and serialization for an unchanged snapshot. Status, visibility and locale changes still render normally. The date clock reuses the staff path sample, no longer samples both route legs while returning, and precomputes shared dance timing. Seat posture no longer creates temporary joint arrays or property-name strings each frame, and drink cadence reuses its timing data. Props are still created lazily and disposed at scene transitions. This is a code-path improvement, not a measured gameplay FPS claim.
- The final matrix exercises all nine supported venues (seven serving, two browsing), all ten original emotes, and the five newer gestures/reactions: wave, chuckle, shy, blown kiss and cheer. Exact route poses, all four rigs, real vendored Three projection, UI labels, and multiplayer persistence were checked without browser automation. Final verification: 38 targeted tests, 4,226 assertions, both draw-free Node checks, static game bundle, syntax and diff checks.

### Phase 7: dialogue that remembers what actually happened

- One-key pickup now uses the returning companion's last completed activity for her greeting (coffee, meal, drink, toast, dance or shopping), or remembers the ride if that's all you've done. It uses the existing saved journal, not a caption inferred from the current map or a provider. A later short ride can't hide the last date's memory. The reunion appears as quiet overhead text and isn't immediately overwritten with generic passenger chatter.
- There are 104 new authored lines, each in EN, PT-BR, ES and IT. A real meal, beer, coffee or donut gets fitting copy; conversations at shop racks reflect the chosen activity. Slow clap, dramatic bow, robot and the other visual actions now have their own response banks. The six voices get their own longer banter pools and ways to say an advance is too soon. Repeating a question about her taste gives another truthful clue, not a duplicate Contact note or a dismissive “you already asked.”
- The same speaker/cue does not immediately draw the same line across shuffle boundaries. The per-player shuffle cache stays bounded; locale switches don't alter memories or line identities. The existing **Get to know her** clues and favorite-first activity menu already give the player a way to decide where to go next. No new gate, points, purchases, AI calls or menu branch.
- Focused verification: dialogue/locale checks plus actual Solo reload/reunion and diner/shop flow using disposable PostgreSQL (six tests, 2,744 assertions), and the existing draw-free speech check. The latter checks overhead versus voiced focused speech; no browser and no production services.

### Phase 8: a paired high five

- **Expressive → Offer a high five** lets two standing characters turn toward each other and lift opposite hands to the same point in space. The hands are still solid blocks. The pose fits their real world-space size, works without moving either body, and does not lock input. Walking, jumping, leaving the room, or an interrupted party cancels the pose.
- It needs an open patch and the two characters within roughly a meter. Near chairs, obstacles, traffic or with a weapon in hand, player-facing feedback explains what to change. No relationship progress for repeating it. The existing romantic **Blow a kiss** remains; a hug or cheek kiss was not added because full-body contact needs coordinated stepping and room checks this first version deliberately avoids.
- Draw-free verification sampled 144 peak fits across every combination of the four supported rigs and three separations/heights: the two hand-block surfaces were 0.3–0.9 cm apart along the meeting direction. The 400 additional frames cover approach and recovery without a hand entering either head. The local Solo regression exercises actual accepted, out-of-reach and seated requests and verifies no additional affection. This is mesh geometry verification, not a visual browser playtest.

### Phase 9: normal diners and bar guests

- There are 11 serving destinations at existing occupied seats: two each at Seagrape Diner, Glazed, Gator Gal’s and Midnight Bar, and one each at Salty Parrot, Rusty Anchor and Snapper Jack. Servers occasionally carry a single serving to a café table; bartenders use their own side of the counter. No extra guest spawns or changed seats. Existing diners still eat and sip on staggered cycles, and the fish-house meals now look like fish.
- The served resident alternates between the item on the table and the same kind of item in hand without a duplicate. The host takes only one decorative trip at a time. The plan is built during room setup, not each frame; movement interpolates the validated track. A blocked route pauses briefly or yields safely. Ordinary counter interaction and an active companion visit take priority. The visual routine never touches money, inventory, relationship state, or the authoritative cast.
- Focused checks cover every serving route, fallback in non-dining rooms, actual tray and table geometry, hand/table transitions, and cleanup when a date or counter interaction takes priority. Manual framing and pacing are still worth checking in a regular diner before inviting a companion.

### Phase 10: outside-date regression check

- Keep the high-five's palm anchors on articulated rigs only, separate from the visible mesh. The ordinary street atlas still batches each rigid arm, and an animated companion's visible hand still batches with her forearm. The paired action can target the physical palm after the actual outdoor renderer builds the atlas.
- Compared 656 full-mesh pose samples across the four body types, covering ordinary walking/running, swimming and water panic, vehicle seats and exits, falls/recovery, and existing held-item/aim visual poses. Rigid and articulated rigs agree for those poses. The actual local player still holsters in a shop; remote avatars still walk, swim, hide in an enclosed car, and reappear on exit. Ordinary pedestrians still fall and recover in the existing renderer. The original emote preview shares the verified clip library.
- Seven selected game tests also passed (2,576 assertions): native counter purchases and talking while seated, protected interiors, an existing story passenger objective, localized labels, and two private authentic game sockets. The production-target module graph builds with no new package, lockfile, migration, provider setup, or deployment change. No renderer ran in a browser.
- For manual play, first enter a regular diner and wait for an ambient delivery, then return with a companion and order for two. Verify the framing around both chairs, a crowded bar counter, the mobile touch options, a standing high five, and regular camera/body behavior after a vehicle exit. These are feel checks, not claims from the draw-free comparisons.

### Phase 11: find a saved companion again

- **Contacts → Find on map** checks her stable identity against the live public cast in the current island. It marks the position she was seen at when you asked, using the existing normal waypoint. She can walk away from the pin; pressing Find again asks for a new one. There is no teleport, schedule, automatic reservation, lookup of a private date, or paid chat dependency.
- The server requires your own successful ride/contact. If she's absent, on another island, normally out after dark, already with you, temporarily busy, or you're on a mission, you get an appropriate localized answer with no position. It never marks a guessed replacement or the location of another player's claimed companion. The route and social pickup remain separate.
- Verified in the real Solo connection: a current party member returns “with you” without coordinates; after disconnect/reload the saved contact marks the actual public NPC. Isolated checks cover no contact, night/day, other island, ambiguity, missing/corrupt coordinates, hidden/claimed actors, and all four interface languages. No live account or browser required.

**Not added:** collectible gifts, household items, home integration, or provider calls. The current inventory service is a stub with no atomic entitlement/consume contract. A real gift should wait for those foundations rather than pretending a checkout line granted an item.
