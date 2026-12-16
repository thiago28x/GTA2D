# World Bible — Islands, Story, NPCs, Missions

**This is the canonical planning place for Turbo Heat's world.** Before adding
an NPC, mission, job, or map content, check this file. If your change moves an
NPC, a job family, or a story beat, update this file in the same commit.

**Status: plan only.** Nothing in this document is implemented by writing it.
It records Thiago's direction (2026-12-15) plus the story planning from
2026-12-14. Code catches up later, in the order at the bottom.

Related docs (this file links, does not duplicate):

- NPC cards, talk, relationships: [npc-registry.md](npc-registry.md)
- Mission engine design: [mission-system-plan.md](mission-system-plan.md)
- Mission content recipes: [mission-content-plan.md](mission-content-plan.md)
- Economy, jobs, property, online: [mmo-economy-and-online-features-plan.md](mmo-economy-and-online-features-plan.md)
- Police: [police-gameplay.md](police-gameplay.md),
  [police-crime-implementation-plan.md](police-crime-implementation-plan.md)
- Island districts/civic: [island-neighborhoods.md](island-neighborhoods.md),
  [island-civic-checklist.md](island-civic-checklist.md)

---

## 1. The whole game on one screen

Core fantasy: **you were somebody in Miami Core, you got framed and dumped on
the poorest island with nothing, and you climb back island by island.**

```mermaid
flowchart LR
    INTRO["MIAMI CORE intro (playable)<br/>glamour, supercars, one big score<br/>Raul betrays you, Catarina's money vanishes<br/>Stephanie raids, your face is everywhere"]
    FALL["THE FALL<br/>boat chase, crash, blackout<br/>wake on Vice Key: $0, broken car<br/>debt to Redban, ankle monitor"]
    I1["1 VICE KEY Lv1<br/>poor, trailer homes<br/>JOB: courier + mechanic tutorial<br/>BEAT: survive, pay Redban"]
    I2["2 MANGROVE BAY Lv3<br/>fishing map, swamp docks<br/>JOB: taxi (Nico)<br/>BEAT: Carl smells the setup"]
    I3["3 RUST HARBOR Lv6<br/>industrial port, nuclear plant, prison<br/>JOB: repo (Frank)<br/>BEAT: choose Law or Street"]
    I4["4 PELICAN STRIP Lv10<br/>neon motels, diners, beach tourism<br/>JOB: fame / promo / races<br/>BEAT: become somebody again"]
    I5["5 CORAL HEIGHTS Lv15<br/>pastel suburbs, property<br/>JOB: buy / flip / rent (Mike)<br/>BEAT: Raul is buying the islands"]
    PARK["6-10 PARKED<br/>Neon Marina, Sunset Blvd, Starlight Isle<br/>Emerald Keys, Miami Core<br/>clubs, heist prep, cartel, gated rich"]
    END["MIAMI CORE return<br/>final score / clear your name<br/>ENDINGS: Kingpin, Legit Empire<br/>Police Commissioner, Ghost"]
    INTRO --> FALL --> I1 --> I2 --> I3 --> I4 --> I5 --> PARK --> END
```

MMO shape, always:

- **Story chapters are personal and instanced** (solo or co-op). Nobody can
  block your story. Story state lives per player on the NPC registry cards.
- **Between chapters the world is shared:** jobs, roles, property, events.
- **No locked classes.** Roles are reputation tracks (section 5). Switching
  sides is allowed, at a cost. A double life is possible, with heat.

---

## 2. Islands 1-5 (live) and 6-10 (parked)

Gates are current code (`shared/regions.js`): Lv 1 / 3 / 6 / 10 / 15.
Themes below are Thiago's canonical version and override the current
region taglines where they differ.

| # | Island | Meaning / theme | Visual identity | Economy | Main job family (owner) | Secondary jobs | Story beat | Gate | You own when you leave |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Vice Key** | Really poor. Trailer homes, starting from scratch. The island that saved you. | Trailer lots, stilt houses, bait shacks, cheap sedans. Map still to be updated poorer. | Cash jobs, debt | **Courier / delivery tutorial** (Redban) | Mechanic intro (Bob), errands for locals | Survive. Pay Redban. Earn the right to leave. | Lv 1 | Trailer, first car, debt paid |
| 2 | **Mangrove Bay** | Fishing map. Swamp, docks, people who work the water. | Muddy docks, boardwalk shacks, pickups, boats | Fares + fish + quiet cargo | **Taxi** (Nico) | Fishing runs, smuggling boat runs (Carl/Travis), seaplane later | Carl's conspiracy is partly true: someone set you up. | Lv 3 | Taxi license, a boat |
| 3 | **Rust Harbor** | Big industrial port. Nuclear plants and a prison. Heavy, grey, dangerous. | Container yards, dry docks, cranes, cooling towers, prison walls, muscle cars | Industrial money, financed cars, bounties | **Repo** (Frank) | Tow truck, prison transport (Stephanie), getaway driving (Claudio), armored-truck event | Pick a side: Law (Stephanie) or Street (Frank/Lester). First big heist. | Lv 6 | Repo license, garage |
| 4 | **Pelican Strip** | Beach tourism and neon. Motels, diners, nightlife, being seen. | Neon motels, midnight diners, coupes, clubs | Fame converts to cash | **Fame: promo stunts, livestreams, races** (Bobby Ice / Dre) | Club security (Lancelot), checkpoint races, getaway for influencers (Roxie) | You are somebody again. Fame also makes you a target. | Lv 10 | Followers, a coupe, club share |
| 5 | **Coral Heights** | Pastel suburbs. Property, families, quiet money with dirty roots. | Bungalows, palm boulevards, SUVs, HOA signs | Property: buy, flip, rent | **Property empire** (Mike) | Legal cleanups (Ken), neighborhood defense (Carlos), contested courier (Catarina) | Raul is buying up the islands. Vice Key is on the list. | Lv 15 | House, rental property, a business |
| 6-10 | Neon Marina, Sunset Blvd, Starlight Isle, Emerald Keys, Miami Core | Parked. Clubs/yachts, film/heist prep, celebrity/cartel, gated rich, the city itself. | — | — | Club empire, heist board (Lester), cartel jobs, endgame | — | Truth, final choice, return. | placeholder | Mansion, crew, ending |

Island naming rule: the name says the fantasy in two words. Poor key,
fishing bay, rusted harbor, tourist strip, rich heights. If a new island
name does not say what you do there, rename it.

---

## 3. NPC distribution: who lives where, and why

All 24 storyline NPCs + 8 locals, spread across islands 1-5, ~6 per island.
Every NPC has **one home island** and one big role. Thiago's examples are the
template: all taxi missions belong to one NPC on island 2, all repo missions
to one NPC on island 3.

### Island 1 — Vice Key (7): the heart. Survival, tutorial, home.

| NPC | Big role | Why here |
|---|---|---|
| Jake Duval | Story lead | Your crew, your past. The fall is personal through him. |
| Luana Caminos | Story co-lead | Keeps you alive, pushes the comeback plan. |
| Redban | Job boss: courier/boat tutorial | He fished you out. Debt + first jobs + `dockside_drop`. |
| Bob the mechanic | Local heart, Trade unlock | Fixes your car, teaches mechanic work. |
| Marta | Local heart | Trailer-row neighbor. First friendly face. |
| Rosa | Local heart | Diner. Gossip hub, dating pool later. |
| Ray | Local heart | Lifeguard. Beach errands, island color. |

Antagonist pressure on Vice Key is off-island: Redban's debt, Stephanie's
parole checks (story visits only), Raul's shadow.

### Island 2 — Mangrove Bay (6): taxi + fishing + smuggling

| NPC | Big role | Why here |
|---|---|---|
| Nico Belic | **Job boss: ALL taxi missions** | Taxi is his whole deal. License, fares, dispatch. |
| Ramon Belic | Faction/side: Belic Cousins | Taxi family chaos, bowling, debt disasters. |
| Carl Hampton | Story lead | Conspiracy radio over a fishing dock. He connects your fall to the bigger plot. |
| Travis Philips | Antagonist pressure | Smuggling and chaos deliveries. The illegal alternative to taxi money. |
| Kai | Local heart | Fisher. Fishing runs, water tutorial. |
| Mrs. Alvarez | Local heart | Regular fare, neighborhood memory. |

### Island 3 — Rust Harbor (6): repo + prison + industrial heist

| NPC | Big role | Why here |
|---|---|---|
| Frank Clinton | **Job boss: ALL repo missions** | Repo is his trade. License, targets, garage. |
| Stephanie | Faction/side: Law | Corrections dept. Prison, parole, the cop path. She raided you in the intro. |
| Lester Crust | Story lead | Heist planner hiding in industrial sprawl. Plans the port score. |
| Claudio Speed | Side: getaway driver | Silent crew. Getaway jobs and heist driving. |
| Lamarr Davis | Side: street races / repo rival | Roast battles, races between container yards. |
| Big Vape | Antagonist pressure | Crew muscle around the docks and prison economy. |

### Island 4 — Pelican Strip (7): fame, music, nightlife

| NPC | Big role | Why here |
|---|---|---|
| Bia Lux | Story lead (with Roxie) | Livestream fame arc. Your public comeback. |
| Roxie | Story co-lead / getaway | Brand deals and getaway driving. Fame with wheels. |
| Bobby Ice | **Job boss: promo stunts / club security** | Only Raw Records. Celebrity babysitting pays. |
| Dre King | Job boss 2: viral shoots / races | Promo that turns into police chases. |
| Lancelot Dance | Faction/side + antagonist pressure | Nightclub deals and double-crosses. |
| Luna | Local heart | Barista. Daytime Strip, dating pool later. |
| DJ Groove | Local heart | Clubs at night, race-night host. |

### Island 5 — Coral Heights (6): property, family, the developer

| NPC | Big role | Why here |
|---|---|---|
| Mike Townsend | **Job boss: property buy/flip/rent** | Family man with houses. Teaches the empire game. |
| Carlos Johnson | Story lead | Neighborhood defense. His block is what Raul wants to buy. |
| Raul Batista | Antagonist | The betrayer, now a "developer". Coral is his beachhead. |
| Catarina | Antagonist pressure | Cartel money laundered through suburb property. |
| Ken Rosenburger | Side: legal cleanups | Lawyer. Clears records, fights Raul on paper. |
| Tony Verano | Faction/side: old empire | Old-school turf and nightclub money retiring to the suburbs. |

Count check: 7 + 6 + 6 + 7 + 6 = 32 = 24 storyline + 8 locals. Nobody
left over, nobody doubled.

Parked-island note: when 6-10 open, NPCs do **not** move house. New cast or
promoted locals fill them; existing NPCs visit in story missions only.
(Lester's heist board and Tony's club empire grow toward Neon Marina /
Sunset Blvd without relocating them.)

---

## 4. Rules that prevent today's mess

Today all 32 named NPCs anchor on Vice Key, so nameplates overlap into soup.
These rules are the fix, for every future addition:

1. **One NPC, one home island.** They live, spawn, and show a nameplate only
   there. Other islands: story-mission visits only, no permanent spawn.
2. **Nameplates are proximity-faded.** Full name near, dot/icon mid-range,
   nothing far. Never 32 names on screen again.
3. **One job family = one owning NPC + one home island.** Taxi is Nico on
   Mangrove. Repo is Frank on Rust. No second taxi boss anywhere.
4. **Job variants, not copies.** Another island may reuse a mechanic (a fare,
   a tow) only as a variant owned by that island's boss, rethemed to the
   island. The family name and license stay with the home island.
5. **Every island has exactly:** 1 story-lead chain, 1 main job boss,
   1 side/faction contact, 1 antagonist pressure, locals for heart and
   dating later. If a slot is empty, that is the next NPC to write. If a
   slot has two, one of them moves or waits.
6. **Missions name their owner.** Every contract's giver is the job boss or
   story lead of its island. No anonymous mission boards for named work.
7. **Unlock = story + level + toll.** Level gates exist (Lv 1/3/6/10/15).
   Story chapter and a cash toll/license join them later. No grind walls:
   2-3 minute missions, real progress every session.

---

## 5. Roles and sides (reputation tracks, not classes)

```mermaid
flowchart LR
    subgraph LAW["LAW"]
        COP["Cop / corrections<br/>Stephanie, Rust Harbor"]
        TOW1["Legal tow + repo<br/>Frank license, clean record"]
    end
    subgraph STREET["STREET"]
        GET["Getaway / smuggler<br/>Claudio, Travis"]
        REP2["Illegal repo<br/>Frank, high heat"]
    end
    subgraph TRADE["TRADE"]
        MEC["Mechanic<br/>Bob, Vice Key"]
        TAX["Taxi<br/>Nico, Mangrove"]
        PROP["Property / club owner<br/>Mike, Coral"]
    end
    subgraph FAME["FAME"]
        INF["Influencer / promoter<br/>Bia, Bobby, Pelican"]
        RAC["Racer<br/>Dre, Lamarr"]
    end
    LAW <-. "chases, bounties,<br/>both sides paid" .-> STREET
    TRADE <-. "players are<br/>each other's customers" .-> FAME
```

- Friendship unlocks roles: Bob = mechanic, Nico = taxi license,
  Frank = repo license, Stephanie = Law path, Bobby/Bia = Fame,
  Mike = property, Lester = heist board.
- Player-vs-player is organic: cop players answer wanted calls, repo
  players take financed cars, mechanics repair, taxis extract.
- Anti-grief: duty mode opt-in, level brackets, story zones safe,
  both sides paid for a chase, no permanent loss of car or house.
- Online mission ideas already ranked (other threads) slot in by island:
  Getaway Driver (Rust/Pelican), Contested Courier (Coral), Armored Truck
  event (Rust), Player Bounty (Law track), checkpoint races (Pelican),
  tow truck (Rust), seaplane smuggler (Mangrove).

---

## 6. Story chapters, island by island

Choice flags tracked per player from chapter 1: **mercy, greed, loyalty,
law**. NPCs read them. Endings read them.

- **Intro — Miami Core.** Playable glamour, big score, Raul's betrayal,
  Catarina's missing money, Stephanie's raid, boat chase, blackout.
  Flag seeded: who you protected on the way out (loyalty).
- **Ch.1 Vice Key — "Broke".** Wake up, meet the heart cast, courier
  tutorial for Redban, Bob fixes the car, first parole check from
  Stephanie (visit), pay the debt, buy the trailer. Flag: how you paid
  (greed vs loyalty to locals).
- **Ch.2 Mangrove Bay — "Fares and Fish".** Nico's taxi license, Ramon's
  chaos, Carl's radio starts naming names from your fall, Travis offers
  smuggling money. Flag: legit fares or quiet cargo (law vs greed).
- **Ch.3 Rust Harbor — "Pick a Side".** Frank's repo license, Stephanie
  offers the Law path from inside the prison system, Lester plans a port
  heist, Big Vape squeezes the docks. Flag: Law, Street, or double life.
- **Ch.4 Pelican Strip — "Famous Again".** Bia/Roxie livestream comeback,
  Bobby/Dre promo money, Lancelot's club double-cross, fame draws Raul's
  attention back. Flag: fame for money or fame as a weapon (mercy).
- **Ch.5 Coral Heights — "The Buyout".** Mike's property game, Carlos's
  block defense, Ken fights on paper, Catarina's laundry, Raul revealed
  as the developer buying the islands, Vice Key on the list.
  Flag: sell out, buy in, or fight (all four flags tested).
- **Ch.6-10 parked, one line each:** Neon Marina — club empire vs Tony's
  old guard. Sunset Blvd — Lester's comeback score, Ken clears your name.
  Starlight Isle — Catarina and Raul, the full truth. Emerald Keys —
  Stephanie's HQ, endgame setup, mansion. Miami Core — the return.
- **Endings:** Kingpin (Street/greed), Legit Empire (Trade/Fame),
  Police Commissioner (Law), Ghost (low flags, vanish rich). Same final
  mission, different final choice. Theme: do not become Raul; the poorest
  island is home.

Dating/marriage and LLM chat plug into this later (registry cards already
carry dating fields). Locals are the dating pool first; story leads unlock
later. Game state is the brain, LLM is only the mouth.

---

## 7. Current state vs target, and implementation order

Current state (checked 2026-12-15):

- Islands 1-5 live with Lv gates; 6-10 parked. Themes in `shared/regions.js`
  taglines are close but Vice Key is not poor enough yet and Rust Harbor's
  nuclear plant + prison are not in the tagline.
- All 32 named NPCs anchor on Vice Key (overlapping nameplates). No island
  field on NPC cards.
- Only 4 contracts exist: `dockside_drop` (Redban, correct home) and 3 taxi
  fares (Marta/Kai/Mrs. Alvarez, wrong island and wrong owner under this
  plan). Repo exists as a job concept, no owning NPC wired.
- Perks on cards do nothing yet. No role tracks, no story chapters.

Gap list, in implementation order (later, each its own task):

1. **Registry island field:** add `homeIsland` to every NPC card per
   section 3, validate it, move spawn anchors to that island's map.
2. **Nameplate proximity fade** + home-island-only spawning. Kills the soup.
3. **Move taxi home:** retheme the 3 taxi contracts to Nico on Mangrove Bay
   (Marta/Kai/Mrs. Alvarez become passengers/locals, not owners). Vice Key
   keeps courier tutorial + mechanic only.
4. **Repo owner:** wire repo job family to Frank on Rust Harbor, license
   via friendship. Tow as variant.
5. **Job bosses per island:** Bobby/Dre fame jobs on Pelican, Mike property
   on Coral, each with repeatable contracts owned by that NPC.
6. **Perks that work:** friendship unlocks the role in section 5.
7. **Story chapter 1** (Vice Key) as instanced missions; intro last,
   it needs Miami Core polish. Flags mercy/greed/loyalty/law from day one.
8. **Map theme passes:** Vice Key poorer (trailers), Rust Harbor nuclear
   plant + prison landmarks, Mangrove fishing identity. Update
   `shared/regions.js` taglines to match section 2.
9. Roles/sides PvP (Law duty, bounties) only after jobs + perks exist.

Update rule, repeated: **if you move an NPC, a job, or a story beat, update
this file in the same commit.** A plan nobody updates is worse than none.
