// Approved route plan (display only). Keep authoring locations in Map Editor,
// and runnable mission data in data/missions/story-workshop.json.
export const APPROVED_STORY_ROUTE = [
  {
    id: "vice-key", name: "Vice Key",
    note: "The opening cutscene is separate from the 11 numbered missions. Badges reflect the saved catalog and currently loaded playtest map.",
    missions: [
      { name: "Wake Up Broke", kind: "Opening", liveId: "wake_up_broke", revision: true, stops: ["Travis’s trailer"], beat: "Broke after Miami, the Corsa crashes, and Travis needs a replacement." },
      { name: "Get Travis a Car", kind: "Vehicle fetch / respray", liveId: "get_travis_a_car",
        stops: ["Jake Blue Stilt", "Pay ’n Spray", "Travis’s trailer", "Travis’s handoff"],
        beat: "Take Jake’s Caminbro, choose its new paint color, park at Travis’s trailer and hand over the keys." },
      { name: "Dockside Drop", kind: "Courier", liveId: "dockside_drop", stops: ["Redban Marina", "Redban’s van", "Citrus Fish Packing", "Sundial Bait & Ice"],
        beat: "Redban texts after Travis leaves. Meet him on foot, take his van, load the crate with Travis and shake the bikers before the handoff." },
      { name: "Marta’s Check-In", kind: "Passenger", liveId: "martas_check_in", stops: ["Vice Key Taxi Depot", "Bellflower Bend curb", "Laurel Bay hotel arrival"], beat: "Take Nico’s assigned cab, pick up Marta and drop her outside her shift. Full fare in two minutes, half if late." },
      { name: "Rosa’s Diner Run", liveId: "rosas_diner_run", kind: "Fetch / delivery", stops: ["Rosa’s counter", "Seagrape Diner pickup curb", "Laurel Bay arrival", "Hotel reception", "Seagrape Diner arrival", "Rosa’s counter"], beat: "Collect the order, drive to the hotel in 90 seconds, exchange food for empty crates at reception and return them to Rosa." },
      { name: "Ray’s Beach Pickup", liveId: "rays_beach_rescue", kind: "Rescue / passenger", stops: ["Surf shop interior", "Pearl Inlet lifeguard stand", "Pearl Inlet pickup curb", "Surf shop arrival"], beat: "Speak to Ray, find the swimmer on the actual beach, pick him up at the curb and drive him back." },
      { name: "Bob Fixes It", liveId: "bob_fixes_it", kind: "Escort / repair", stops: ["Bob’s workshop bench", "Workshop pickup curb", "Travis’s wrecked Corsa", "Workshop vehicle bay", "Bob’s workshop bench", "Test drive checkpoint"], beat: "Meet Bob, take him to the damaged Corsa, lead it back to the workshop and test-drive it after checking the repair." },
      { name: "Jake’s Marina Run", liveId: "jakes_boat_run", kind: "Delivery / escape", stops: ["Redban Marina curb", "Sundial Bait & Ice", "Surf shop", "Seagrape Diner curb"], beat: "Jake brings the crate to the parked car. Pass the two shops, lose the heat and stop for Rosa’s curbside handoff." },
      { name: "Luana’s Getaway Test", liveId: "luanas_getaway_test", kind: "Driving / escape", stops: ["Travis’s trailer", "Five getaway checkpoints", "Redban Marina"], beat: "Drive the five-checkpoint course with Luana, lose the two-star pursuit and drop her at the marina." },
      { name: "Parole Check", liveId: "parole_check", kind: "Story / choice", stops: ["Travis’s porch", "Travis’s trailer pickup", "Seagrape Diner arrival", "Seagrape Diner interior"], beat: "Answer Stephanie at the porch, drive her to the diner without police trouble and choose whether to keep the flyer." },
      { name: "Pay Redban", liveId: "pay_redban", kind: "Delivery / choice", stops: ["Redban’s mezzanine office", "Buyer choice at the office", "Bait shop or hotel interior", "Redban’s office desk"], beat: "Collect the parcel and select the clean or risky buyer. Deliver indoors, settle the debt at Redban’s desk and earn your trailer." },
      { name: "Leave Vice Key", liveId: "leave_vice_key", kind: "Finale", stops: ["Travis’s trailer", "Marina crossing / departure arrival"], beat: "Pick up Luana, lose the police and arrive at the crossing to unlock Mangrove Bay." },
    ],
  },
  {
    id: "mangrove-bay", name: "Mangrove Bay",
    note: "Planned story beats, not playable. Taxi starts at the existing Vice Key depot; Mangrove Bay is about water and seaplane cargo.",
    missions: [
      { name: "Redban’s Seaplane Drops", kind: "Cargo / flight", stops: ["Water takeoff (proposed)", "Grass-lined mangrove rivers (proposed)", "Water landing (proposed)"], beat: "Take Redban’s cargo across the mangrove channels and make the drops." },
      { name: "Kai’s Fishing Run", kind: "Local favor / boat tutorial", stops: ["Fishing docks", "Nearby water route", "Fishing docks"], beat: "Learn boating on a short fishing run." },
      { name: "Carl’s Radio Lead", kind: "Investigation", stops: ["Carl’s radio spot", "Evidence stops", "Carl’s radio spot"], beat: "Find a clue tying the Miami fall to the setup." },
    ],
  },
];
