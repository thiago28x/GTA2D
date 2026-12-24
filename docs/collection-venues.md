# Grounded collections — Vice Key

The previous menu-to-XP feature branch was rejected and is not merged. This system builds directly on the existing dev inventory and pickup foundation. Collectibles have readable names, real sources, specific recipients and useful rewards. The Items Lab reference is `/items.html#collection-plan`.

## Playtest

- Beaches: pick up common shells with E, find Mara/Walter/June (shell collectors), trade a few for cash. Rare shells and historic artifacts go to Aster Coast Museum; jewelry goes to Definitely Yours pawn shop. The Compendium in the B bag explains each item and has a **Locate** action for its recipient.
- Museum: curator and separate wildlife research desk; rare donations and first species submissions earn permanent Collector XP. Five ranks unlock more demanding rotating commissions, not movement buffs. Donate only at the actual desk.
- Warehouses: look beside stockroom pallets and shelves in grocery, Redban, Bob's and fish packing interiors. One stable CAT find per eligible door per account per six-hour UTC window; door reentry cannot reroll. Deliver to Bob's parts counter to earn Mechanic XP. Common salvage sells for cash.
- Kitchen: shake real fruit trees, then use the home kitchen or separate grocery juice machine. Two fruit make a serving; fish and honey have home cooking recipes. Food/drink restores health immediately. Grocery produce trader is separate from the ordinary checkout.
- Wildlife: open Phone → Camera (desktop O shortcut), face an actual bird and frame it, then Capture/E. 18 bird species share three low-poly shapes with plumage/size variants, habitat and active-hour rules. One digital photo per species/account; digital photos do not consume physical bag slots. At fishing markers, E casts, wait for a bite and reel in; 15 fish species across pier/coast/backwater. Store catches in owned refrigerators, sell fish at real markets, submit rare specimens at the research desk, or cook at home.
- Clothing: enter a Laurel boutique and get an outfit; the owned selection is available from the existing home wardrobe/setup preview. No street clothing finds. Server validates purchased look variant, including profile saves.

## Economy and implementation

Rare delivery XP is first-acceptance only per recipient/item; repeat sales earn cash, with a limited rotating commission XP bonus. Separate collector/mechanic ranks. Daily sales are capped at $400 per account (one repeat taxi fare); beach collector limit 8 units/day and other recipients 16 units/day. Existing cash/HEAT programs are unchanged. Ordinary acquisition and photography do not award XP. Retired prototype IDs remain in legacy saves but do not take bag capacity or appear as new discoveries. Crabs can be caught by hand and sold at fish markets for small cash, without XP. Frogs and lizards remain decorative, never inventory pickups. Existing golden flamingo milestone hunt is separate.

Online state, inventory and delivery receipt use player flags JSON and the existing economy ledger with account row locks and replay validation. Solo uses the same local session contract. The room validates actual nearby recipient, visit ID, owner/tour access, storage find range/height/visibility, and photo/fishing authority. No client chooses a price, XP or outcome. The map uses authored museum/pawn placements and current door/fixture anchors; beach collector/fishing/bird sites are derived from actual valid habitats. The photo catalogue records species evidence rather than storing image uploads.

This is dev gameplay only; production not promoted. Equipment purchases and personalized physical house display furniture are future expansion, not generic XP conversion upgrades.
