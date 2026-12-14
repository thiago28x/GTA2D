// [name, editor zone, world center x/z, radius x/z]. These are intended
// neighborhoods, not every square metre of buildable land. Coast and
// terrain clip each neighborhood; overlapping areas use the first entry.
export const DISTRICTS = {
  "vice-key-1": [
    ["West Trailer Row","trailer",-55,23,31,24], ["Parkway Main Street","shops",0,-1,42,15],
    ["North Shore Family Blocks","family",-35,-27,47,23], ["South Beach Waterfront","stilt",48,31,42,18],
    ["East Beach Visitor Lots","hotels",75,6,22,27], ["Headland Reserve","greenbelt",-87,-24,21,25],
  ],
  "mangrove-bay-2": [
    ["Dock Row Fishing Yard","marina",-91,39,29,22], ["Lowbank Cottages","stilt",-65,35,27,23],
    ["Cove Market","shops",-15,-1,44,21], ["West Worker's Lane","trailer",-45,28,25,19],
    ["Bayfront Village","family",50,10,44,28], ["Hammock Ridge","family",59,-42,37,22],
    ["Reedwater Keep-Clear","greenbelt",-38,51,30,26], ["East Landing","marina",98,29,23,22],
  ],
  "rust-harbor-3": [
    ["Northstar Freight Terminal","industrial",-73,-130,178,72], ["Breaker Dry Docks","industrial",199,-100,104,63],
    ["Salvage Mile","industrial",-168,-39,109,39], ["Shift Row","family",-175,50,103,63],
    ["Harrow Ward","family",-280,250,112,88], ["Tinwater Court","trailer",-407,199,32,21],
    ["Cinder Exchange","commercial",-128,322,75,58], ["Morrow Penitentiary","civic",-398,350,51,52],
    ["Grayside Station","industrial",374,285,94,67], ["Shale Freight Edge","industrial",337,424,94,51],
    ["Grayside Streets","family",178,331,94,100], ["Slip House Waterfront","shops",241,184,38,23],
    ["Towpath and Pocket Beaches","greenbelt",-286,457,99,23], ["Reedwalk Tidal Edge","greenbelt",-459,355,24,51],
  ],
  "pelican-strip-4": [
    ["Northern Motel Row","hotels",4,-126,64,41], ["Parkway Diner Strip","shops",11,-65,41,41],
    ["Lagoon Backstreets","trailer",-45,-8,33,65], ["Beachfront Hotels","hotels",48,12,40,53],
    ["South Row Family Lots","family",11,103,49,54], ["South Boardwalk","marina",31,144,31,28],
    ["West Dune Buffer","greenbelt",-63,-92,25,44],
  ],
  "coral-heights-5": [
    ["West Working Neighborhood","trailer",-99,-12,47,105], ["Mid Causeway Shops","shops",32,-29,66,35],
    ["Beach Avenue Tourism","hotels",125,-31,34,119], ["East Bungalow Grid","family",73,56,46,91],
    ["North Lagoon Villas","rich",56,-123,48,45], ["South Water Lots","stilt",10,143,63,39],
    ["West Lagoon Setback","greenbelt",-33,28,24,47],
  ],
  "neon-marina-6": [
    ["Marina Slipfront","marina",47,30,47,24], ["Parkway Nightlife","shops",-29,15,62,21],
    ["Yacht Club Condos","hotels",74,-12,50,27], ["West Canal Homes","stilt",-57,-26,52,25],
    ["Inland Boulevards","commercial",9,-14,41,26], ["West Shore Buffer","greenbelt",-106,-13,21,35],
  ],
  "sunset-blvd-7": [
    ["Oceanfront Nightlife","shops",19,17,55,18], ["South Hotel Front","hotels",32,43,59,32],
    ["North Mixed Blocks","commercial",5,-17,50,21], ["West Side Streets","family",-66,-15,57,28],
    ["West Trailer Lots","trailer",-86,18,26,25], ["Oceanfront Open Space","greenbelt",1,62,52,20],
  ],
  "starlight-isle-8": [
    ["West Hillside Villas","rich",-56,-18,50,35], ["Island Village Services","shops",10,-13,35,23],
    ["East Gate Estates","rich",85,-3,40,31], ["South Bluff Reserve","greenbelt",-17,31,58,24],
    ["View Road Lodge","hotels",37,8,28,22],
  ],
  "emerald-keys-9": [
    ["West Causeway Estates","rich",-43,1,40,29], ["Key Village Services","shops",4,9,35,23],
    ["East Private Estates","rich",63,14,29,31], ["South Landing","marina",57,44,25,20],
    ["South Canal Houses","stilt",3,39,41,18], ["West Key Preserve","greenbelt",-81,9,24,37],
  ],
  "miami-core-10": [
    ["Core Avenue Offices","commercial",-3,0,74,17], ["North Residential Towers","hotels",-26,-24,58,17],
    ["West Neighborhood Retail","shops",-102,0,43,21], ["East Waterfront and Condos","hotels",117,-15,38,39],
    ["North Promenade","greenbelt",133,-86,21,42], ["South Cross Street Homes","family",-107,22,31,18],
  ],
};

// Seed the civic stops first. Each point is a block to search, not a fixed
// construction location. Existing civic buildings always win.
export const CIVIC_TARGETS = {
  "vice-key-1":[[-12,3],[-73,12],[39,11]],
  "mangrove-bay-2":[[28,4],[-65,10],[-3,0]],
  "pelican-strip-4":[[8,38],[7,-75],[24,104]],
  "coral-heights-5":[[94,36],[-67,13],[38,71]],
  "neon-marina-6":[[96,-28],[17,22],[-7,2]],
  "sunset-blvd-7":[[-5,-23],[-65,-23],[26,1]],
  "starlight-isle-8":[[14,-4],[-49,-14],[66,-1]],
  "emerald-keys-9":[[14,8],[-52,4],[44,8]],
  "miami-core-10":[[28,-6],[-91,1],[95,5]],
};

export const INFILL = {
  // [id, x, z, editor preset, preferred scale]. Deliberately modest,
  // only where the saved layout has room. Existing buildings stay put.
  "vice-key-1":[
    ["corner-market",-9,10,"groceryStore",1.1],["starter-bait",44,32,"baitShop",.94],["beach-surf",68,27,"surfShop",1.0],
    ["family-01",-35,-16,"ref1",.92],["family-02",-49,-29,"ref4",.96],["family-03",-17,-30,"ref6",1.0],
    ["trailer-01",-57,19,"trailer_single_wide",.85],["trailer-02",-44,26,"trailer_gulfstream",.86],
    ["trailer-03",-65,27,"trailer_teardrop",.83],["boardwalk-01",46,42,"jake_blue_stilt",.94],
    ["boardwalk-02",63,44,"ref2",.90],["soda-stand",80,31,"juiceStand",.92],
    ["shore-homes",3,-18,"ref3",.94],["parkway-diner",18,8,"diner",1.05],
  ],
  "pelican-strip-4":[
    ["northern-inn",14,-139,"ocean_view_hotel",.93],["parkway-service",-10,-71,"hardwareStore",1.0],
    ["south-loop-shop",25,100,"surfShop",.94],["south-town-market",-12,111,"groceryStore",.97],
  ],
  "coral-heights-5":[
    ["mid-causeway-grocer",37,-12,"groceryStore",1.0],["beach-avenue-cafe",112,22,"diner",.95],
    ["hideaway-home",56,65,"ref1",1.0],["east-town-hardware",73,75,"hardwareStore",1.0],
    ["lagoon-landing",11,136,"baitShop",.90],
  ],
  "neon-marina-6":[
    ["slipfront-market",51,34,"juiceStand",.95],["marina-outfitter",30,28,"surfShop",.94],
    ["small-night-diner",-30,11,"diner",.94],["west-canal-house",-59,-24,"jake_blue_stilt",.86],
  ],
  "sunset-blvd-7":[
    ["south-afterhours-tacos",40,33,"tacoStand",.96],["boulevard-surf",47,22,"surfShop",.97],
    ["west-neighborhood-corner",-62,-13,"groceryStore",.95],
  ],
  "starlight-isle-8":[
    ["west-gate-villa",-76,-26,"mansion_colonial",.82],["west-hillside-villa",-53,-25,"mansion_spanish",.86],
    ["east-gate-villa",84,-15,"mansion_modern",.85],["lookout-lodge",51,7,"ocean_view_hotel",.76],
    ["village-market",7,-5,"groceryStore",.94],["village-cafe",-15,-5,"diner",.91],
  ],
  "emerald-keys-9":[
    ["west-estate-a",-42,12,"mansion_spanish",.86],["west-estate-b",-53,-9,"mansion_modern",.84],
    ["west-estate-c",-27,-9,"mansion_mediterranean",.84],["east-estate-a",65,18,"mansion_modern",.89],
    ["east-estate-b",64,0,"mansion_colonial",.82],["east-estate-c",79,23,"mansion_spanish",.82],
    ["landing-shop",41,37,"baitShop",.85],["landing-house",24,38,"jake_blue_stilt",.89],
    ["canal-house",-14,42,"ref2",.90],["key-market",9,19,"groceryStore",.91],
    ["gate-diner",-12,12,"diner",.87],
  ],
  "miami-core-10":[
    ["core-tower-a",-9,13,"collins_tower",.91],["core-tower-b",18,12,"collins_tower",.97],
    ["core-office",46,-1,"boulevard_pastel",1.07],["core-hotel",69,5,"fontaine_curve",.92],
    ["west-deli",-91,4,"groceryStore",.91],["west-barber",-102,-2,"barberShop",.90],
    ["northside-tower",106,-49,"collins_tower",.89],["waterfront-hotel",138,-22,"ocean_view_hotel",.88],
  ],
};
