# Mission Workshop: the small, reusable mission system

This is the implementation and rollout guide for the complete local Vice Key chapter playtest. The older [deep design](mission-system-plan.md) and [content plan](mission-content-plan.md) are a backlog, not a list of shipped mechanics.

## What is in this slice

| Story order | Mission | Category | How it runs |
| --- | --- | --- | --- |
| 1 | Wake Up Broke | Opening | The Corsa crash leaves Travis needing a car. The intro ends before the car job begins. |
| 2 | Get Travis a Car | Vehicle fetch | Take the yellow Caminbro from Jake Blue Stilt back to Travis's trailer. |
| 3 | Dockside Drop | Fetch / delivery | Separate SMS; marina pickup begins a 45-second delivery. |
| 4 | Marta's Check-In | Passenger | 120-second fare to Laurel Bay; $350 on time or $175 late. |
| 5 | Rosa's Diner Run | Fetch | Timed food delivery and empty crate return. |
| 6 | Ray's Beach Pickup | Passenger | Drive through four beach checkpoints, pick up the swimmer on shore, then return them to the surf shop. |
| 7 | Bob Fixes It | Escort / repair | Take Bob to the wreck; physically escort the Corsa to the garage. Drive that repaired Corsa on the test loop. Not a towing simulation. |
| 8 | Jake's Marina Run | Delivery / escape | Pick up a crate at the marina by car, then lose one-star heat before the diner handoff. |
| 9 | Luana's Getaway Test | Passenger / escape | Luana rides in the same car through five checkpoints and an actual two-star escape. |
| 10 | Parole Check | Story choice | Tell Stephanie your side, drive without drawing police, and keep or tear Raul's flyer. |
| 11 | Pay Redban | Branch / debt | Clean $1,500 delivery or $2,000 skim with heat. Pay $2,500 via one ledger settlement and unlock the Oyster Mill safehouse. Two optional courier runs can supply a shortfall. |
| 12 | Leave Vice Key | Finale | Lose the police and reach the crossing. Settled debt plus the completed finale opens an actual Mangrove Bay playtest room at any level. |

The **category is for browsing**, not a switch that changes gameplay. Gameplay comes from the ordered steps and their parameters. A fetch job and a passenger job both use the same zone check; the passenger job adds a matching pickup/drop-off pair and a late-pay rule. Combat, boat and plane are available as categories; those labels do not implement new objectives or claim that a vehicle has been tested.

## Preview and edit a route

Open Vice Key in [Map Editor](../map-editor.html), enter **Story Mode** and select a mission title. The purple dashes follow the game’s road navigator between ordered objectives. A shared marker such as **3/4** means both steps happen at that location. Return trips count toward the total distance even when they retrace the same street. A single-location scene gets one marker. A separate on-foot handoff uses a direct line.

Select a choice to preview its effect on the next step. For **Pay Redban**, compare the bait shop and hotel routes. The safehouse is a reward and adds no driving leg. An **!** flags a missing location, including destinations on alternate branches. When a step is missing or roads are disconnected, the line stops at the gap.

Select a step to inspect or move its pin. Check the other missions listed before changing a shared pin. **Fit route** returns to the full route, and **All editable pins** includes scene, vehicle and NPC positions. Save map changes with **Save File**. Reload the editor after saving mission definitions in the Workshop.

## Author a mission

1. Open [Mission Workshop](http://127.0.0.1:5206/mission-dashboard.html) on the development machine. Use it for mission data, not for moving buildings or placing markers.
2. Choose **+ Mission** or open an existing row. Pick a category, enter the title and briefing, choose an NPC, and list prerequisites by stable mission ID. Leave the ID stable after people start playing; increment the version deliberately when an edit changes the mission contract.
3. Add ordered steps using existing location IDs. For a simple delivery: first reach the pickup zone in a road car, then reach the drop zone in a road car. Set the timer on the **second** step so it starts when the player reaches the first. Add optional passenger pickup and matching drop-off when the job needs someone in the car. Set the cash reward once.
4. Save. Keep supported placeholders such as `${cash}`; the Workshop rejects invalid definitions rather than saving half a mission. If another tab saved first, reload its changes before editing again.
5. To change a world position, place and save the pin in **Story Mode** in the Map Editor. The dashboard refers to existing named anchors; it does not create arbitrary anchors or move world objects. A new named anchor needs a small registry entry before the Workshop can offer it. Workshop-owned draft phases and debt/boat/other room features are not production profile migrations. General attachment of a pin to any building is still a separate editor improvement. If the game was launched using a read-only `--map-source` snapshot, reload the saved map by restarting **only that preview**, when it is idle.
6. Start a fresh playtest after saving, then exercise the mission from its real offer. In-flight runs keep their accepted settings.

Editable data lives in [`story-workshop.json`](../data/missions/story-workshop.json): category, title, NPC, prerequisites, briefing/preview, reward, ordered steps, anchors, movement/vehicle rules, passenger pairing and optional time/late-pay rules. Wake's bespoke scene settings and existing menu taxi contracts are shown separately where they are read-only. The Workshop does not edit a live account, published maps or production data.

## Keep the system small

- **One source of truth for authored jobs.** `shared/story-workshop.js` validates and resolves the catalog for both the dashboard and game. References are stable IDs; the map owns coordinates and the game owns vehicle/NPC objects. Keep localization keys stable, and preserve required placeholders when editing copy.
- **One objective runner and one reward path.** Use `shared/missions.js` for step order, timers and outcomes. The server judges world position, allowed vehicle, completion and cash. The client shows the objective, SMS, passenger and payout result; it never decides a reward.
- **One narrow exception for the opening.** Leave Wake's bespoke cinematic in its adapter. Extract a reusable cinematic/interaction step only when another mission needs the same behavior. Don't build a scripting language, node graph, branching framework or plug-in loader now.
- **Reuse first, extend when an actual card needs it.** A checkpoint by car, a courier delivery and a ride should be data-only. For the first combat, boat or plane card, add the smallest missing mechanic and tests; keep it visible as planned until the complete game route works.

## Gates before more content

- [ ] For each new job: validate map anchor IDs, category, prerequisite IDs, ordered steps and reward; then play the real SMS-to-payout route.
- [ ] Test the edge that matters: wrong vehicle; duplicate accepts; timeout and retry or late completion; refresh during the mission; repeat finish without a second payout. Check that new edits do not affect an active run.
- [x] Route the authored Vice Key cards through reusable reach, passenger, wanted, choice and escort logic in the local playtest.
- [ ] Before production: use durable story progress and the reward ledger, test refresh/reconnect on real accounts, choose a migration rule for older saves, and wire the Island 2 unlock to story completion without revoking existing access.
- [ ] Author Mangrove Bay's seaplane cargo, fishing and story jobs separately. [Map 2 staging sites](mangrove-bay-infill.md) are reserved, not bound to live missions. The crossing only opens the map; taxi onboarding stays on Vice Key.

Run the focused checks with `bun test shared/missions.test.js server/test/story-workshop.test.js server/test/wake-up-broke.test.js server/test/dockside-playtest.test.js`. Run the full browser route before marking a new job playable.

Local start from this checkout: `bun server/local-game.js 5206 --mission-workshop`. Optionally pass `--map-source "<path-to-saved-Vice-Key-JSON>"` to read a separate, saved Vice Key map without allowing the preview to overwrite it.
