# Turbo Vice — Lifestyle & Relationship Mechanics TODO

**Status:** Design backlog; none of the proposed features below are assumed implemented.
**Goal:** GTA-style action with Sims-style long-term lifestyle progression: buy homes, collect and customize vehicles, furnish properties, and develop relationships with adult NPCs.
**Priority:** Ordered from the lowest estimated implementation and maintenance risk to the highest. This is a reliability ranking, not a promise of zero bugs.

## Current foundation

See [night worker system](hooker.md) for existing night NPC spawning, names, vehicle-class reactions, curb interactions, heart effects, dialogue, and synthesized voices. The documented passenger pickup and further relationship mechanics are not yet implemented. Reuse NPC presentation, phone, interior, economy, and vehicle systems rather than creating a second simulation.

## Tier 1 — Very low risk: mostly saved data and UI

1. [ ] **Collectible display rooms.** Earn or buy trophies, mission souvenirs, records, watches, model cars, and odd antiques. Display them in predefined shelf slots. Save collectible IDs and slot assignments; no loose item physics.
2. [ ] **Luxury lifestyle score.** Derive status from owned homes, vehicles, collectibles, furnishings, and completed events. Different social circles can react to different status criteria. Calculate on demand; no continuous simulation.

## Tier 2 — Low risk: persistent records and simple transactions

3. [ ] **Furniture shopping.** Choose sofas, beds, TVs, arcade cabinets, stereos, pool tables, aquariums, and artwork for designated slots. Preview and purchase variants; avoid unrestricted placement, movable collision, or furniture physics.
4. [ ] **Persistent relationships.** Give adult named NPCs stable IDs, individual preferences, and simple affinity/trust values per player. Remember past encounters across sessions; do not simulate relationship decay every minute.
5. [ ] **Gifts with personality.** Flowers, designer outfits, novelty flamingos, and other items have different appeal to different characters. Use ordinary inventory/cash transactions and a bounded affinity adjustment.
6. [ ] **Gold diggers and personality differences.** Some NPCs prefer expensive cars, money, reputation, or reliability; others do not care about wealth. Implement deterministic preference checks using the existing car-class interaction foundation.
7. [ ] **NPC fashion.** Gift or unlock outfits and accessories using existing character presets. Store an outfit ID rather than persistent clothing meshes or arbitrary asset combinations.
8. [ ] **Phone social life.** Persistent contacts, invitations, missed calls, funny texts, and relationship milestones. Generate messages on explicit events or visits; avoid offline scheduling and unlimited message spam.
9. [ ] **Property ladder.** Buy a trailer, suburban home, waterfront villa, penthouse, or private island estate as progression allows. Use stable property IDs, server-owned purchase records, fixed interiors and a clear ownership/access policy. This is low-to-medium risk and a dependency for several earlier-listed features.

## Tier 3 — Moderate risk: controlled interactions in owned spaces

10. [ ] **Moving in together.** At high affinity, an adult partner may voluntarily agree to live at an owned property. Save the relationship and residence; instantiate the resident at an authored indoor position only when the property is visited. No globally simulated commute or chores.
11. [ ] **Personal garages.** Save owned cars and their paint, vinyls and upgrades in fixed parking slots. Define one authoritative vehicle identity and an atomic stored/active transition; prevent duplicate spawns, lost cars, and theft of another player's persistent collection. Start with one garage and one active car.
12. [ ] **Partner perks.** Make friends and partners occasionally offer a contact, rumor, discount, ride, side job or venue invitation. Begin with small event-driven rewards; use explicit limits and one-time receipts so they cannot be repeatedly farmed.
13. [ ] **The Vice King estate.** A purchasable ultimate waterfront mansion with garage collection, yacht berth, pool, trophy room, guest areas and helipad. Build it from the same property/furnishing/storage systems. Start with decorative amenity slots before adding complicated functionality.
14. [ ] **Dates without cutscenes.** Diner, beach, bar, yacht or sunset dates. First version: choose a destination and meet the NPC at an authored spot; resolve affinity at the end of a simple activity. Add joint travel only after passenger AI is reliable.
15. [ ] **The chaotic ex.** Breakups lead to funny messages and occasional authored encounters. Begin with phone dialogue and a simple optional encounter, not a permanently pursuing NPC or destructive retaliation.
16. [ ] **Relationship rivalries.** Different adult romantic interests may react to overlapping dating, depending on personality. Use explicit relationship state and authored messages/confrontations. Avoid a complex globally simulated social graph or surprise permanent penalties.

## Tier 4 — Higher risk: postpone until the core is stable

17. [ ] **Passenger pickup.** Interested NPCs board a passenger seat, react to driving, and request a drop-off. Requires reliable seat assignment, navigation/entry/exit, cancellation, disconnect handling, water/vehicle destruction cases, and multiplayer synchronization. Existing night worker curb interactions are the starting point.
18. [ ] **House parties.** Invite contacts, play music, and make it rain at home. Larger properties can host more guests; multiplayer friends can visit. Start with a capped, instanced set of decorative guests; do not run an unlimited autonomous crowd simulation. Keep invitations and visit permissions explicit.
19. [ ] **Pets.** Dogs, cats, or a deeply inconvenient pet alligator. Start with a decorative resident and name/accessory selection, then consider roaming and following. Full pet AI adds navigation, collision, persistence and multiplayer edge cases.
20. [ ] **Random domestic disasters.** Terrible neighbors, broken toilets, stolen flamingos, rogue raccoons and pool parties gone wrong. Use optional, event-triggered comic scenes if added; avoid recurring repair chores, offline destruction of purchased items, or timers that punish players for not logging in.

## Recommended implementation order (respecting dependencies)

The ranking above is risk-based; property ownership needs to precede features that depend on having a home.

Housing progression and storage design: [Housing ownership, HEAT and personal garages](housing-ownership-plan.md). The one-home/one-garage milestone is an initial test slice only; the approved end state allows multiple homes with additive garage capacity.

- **Milestone 1:** One ownable home with a fixed interior; authoritative property ownership, furniture slots, collectibles, and lifestyle score.
- **Milestone 2:** Named adult NPC contacts, affinity, gifts, preferences, and event-driven phone messages; one optional resident partner as a simple indoor spawn.
- **Milestone 3:** Persistent garage with fixed slots and exactly one active instance per owned vehicle; extend to more property tiers and estate amenities only after the first works.
- **Milestone 4:** Authored meetup dates, limited perks, parties, relationship drama, and other optional activities. Passenger travel, roaming pets and autonomous behavior come last.

### reliability rules

- Server stores small records (IDs, flags, counts and affinity values); instantiate visible furniture and NPCs only in occupied interiors.
- Reuse the current economy, interaction, NPC voice, and locale systems. Keep new UI and dialogue in English, PT-BR and Spanish.
- Prefer fixed anchors and slots over freeform placement, long-running NPC schedules or pathfinding.
- Make ownership, purchases, transfers, and storage changes atomic and idempotent; never create duplicate currency, items, or vehicles on retry/reconnect.
- Define access in multiplayer: visitors cannot take another player's saved collection; property ownership does not confer control over other players or NPCs.
- Relationships remain optional and characters can accept or decline. No upkeep debt, forced daily login or automatic loss of valuables/relationships while offline.
- No feature is considered approved for implementation merely because it appears on this list. Keep each milestone small and review it before expanding.

