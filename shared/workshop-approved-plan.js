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
        beat: "Steal Jake’s yellow Caminbro. Choose a paint color, then the garage door closes and the car comes out repainted. Bring it back, step out, and let Travis drive off to deliver the stuff." },
      { name: "Dockside Drop", kind: "Courier", liveId: "dockside_drop", stops: ["Redban Marina", "Redban’s van", "Citrus Fish Packing", "Sundial Bait & Ice"],
        beat: "Redban texts after Travis leaves. Meet him on foot, take his van, load the parcel, then deliver within 45 seconds." },
      { name: "Marta’s Check-In", kind: "Passenger", liveId: "martas_check_in", stops: ["Vice Key Taxi Depot", "Trailer Row", "Laurel Bay Art Deco Hotel"], beat: "Nico dispatches the fare. Take his reserved cab, pick up Marta and get her to work. $350 on time, $175 late." },
      { name: "Rosa’s Diner Run", liveId: "rosas_diner_run", kind: "Fetch", stops: ["Seagrape Diner", "Hotel", "Seagrape Diner"], beat: "Deliver food, then bring back the empty crates." },
      { name: "Ray’s Beach Rescue", liveId: "rays_beach_rescue", kind: "Driving", stops: ["Surf shop", "Beach loop", "Surf shop"], beat: "Four checkpoints; bring the swimmer back safe." },
      { name: "Bob Fixes It", liveId: "bob_fixes_it", kind: "Tow / repair", stops: ["Marina", "Travis’s trailer", "Marina garage"], beat: "Bring Bob to the wrecked Corsa, tow or escort it back, then test-drive it." },
      { name: "Jake’s Boat Run", liveId: "jakes_boat_run", kind: "Delivery / escape", stops: ["Marina", "Bait shop", "Surf shop", "Road behind Seagrape Diner"], beat: "Run Jake’s crate, lose the heat, and make the handoff behind the diner. The first version is by car." },
      { name: "Luana’s Getaway Test", liveId: "luanas_getaway_test", kind: "Driving / escape", stops: ["Travis’s trailer", "Street checkpoints", "Marina"], beat: "Take Luana along and finish without a wanted level." },
      { name: "Parole Check", liveId: "parole_check", kind: "Story / choice", stops: ["Travis’s trailer", "Seagrape Diner"], beat: "Meet Stephanie, drive clean, and decide what to do with Raul’s flyer." },
      { name: "Pay Redban", liveId: "pay_redban", kind: "Delivery / choice", stops: ["Marina", "Bait shop or hotel", "Marina"], beat: "Deliver straight or skim and risk it. Settle the $2,500 debt and get your own trailer." },
      { name: "Leave Vice Key", liveId: "leave_vice_key", kind: "Finale", stops: ["Travis’s trailer", "Marina crossing"], beat: "Get the crew out. The story unlocks Mangrove Bay, with no XP gate." },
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
