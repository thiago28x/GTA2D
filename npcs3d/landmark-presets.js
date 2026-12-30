// Venue-specific adult looks. Only studio and landmark casts import these.
const adult=(id,name,extra={})=>Object.freeze({id,name,body:"regular",skin:"#8d5636",
  hair:"short",hairColor:"#2b222c",topStyle:"jacket",topColor:"#38535d",bottomStyle:"pants",
  bottomColor:"#303442",patternColor:"#e1b89a",undershirtColor:"#ece2cf",shoesColor:"#352a37",...extra});
const glam=(id,name,extra)=>adult(id,name,{body:"glam",topStyle:"dress",bottomStyle:"skirt",bustShape:"contoured",
  hair:"bob",hairColor:"#221c28",makeup:"glam",shoesStyle:"heels",earrings:true,...extra});

export const LANDMARK_NPC_PRESETS=Object.freeze([
  adult("landmark_dj_night","Landmark: DJ Nova",{skin:"#5e3824",topStyle:"striped",topColor:"#4c275b",patternColor:"#40c3ba",hair:"afro",glasses:"round"}),
  adult("landmark_club_host","Landmark: Neon Bar Lead",{skin:"#b87a50",body:"heavy",topColor:"#382e4a",undershirtColor:"#d77bb1",hair:"parted",beard:"stubble"}),
  glam("landmark_neon_dancer","Landmark: Orchid Dancer",{skin:"#8d5636",hair:"twinBraids",hairColor:"#79458c",topStyle:"raveSuit",topColor:"#d554b2",patternColor:"#9cf3bf",bottomStyle:"cuteShorts",bottomColor:"#5a386f",shoesStyle:"platformBoots",shoesColor:"#52345f"}),
  glam("landmark_neon_satin","Landmark: Neon Satin Guest",{skin:"#e8b48a",hair:"sidePartLong",hairColor:"#3e273d",topStyle:"halter",topColor:"#8adac9",bottomStyle:"flareJeans",bottomColor:"#4c497c",shoesStyle:"platformSandals"}),
  adult("landmark_rose_barmaid","Landmark: Velvet Bartender",{body:"woman",skin:"#b87a50",hair:"bun",topColor:"#893e53",bottomColor:"#442637",formalTie:"bow"}),
  adult("landmark_jazz_band","Landmark: House Musician",{skin:"#5e3824",hair:"afro",topColor:"#d2ab78",undershirtColor:"#6c4442",bottomColor:"#403745",formalTie:"bow"}),
  glam("landmark_velvet_guest","Landmark: Mulberry Evening Guest",{skin:"#d69a6c",hair:"longWavy",hairColor:"#5b342b",topColor:"#82254f",bottomColor:"#8b3d61",lipColor:"#a83455",handbagColor:"#b77757"}),
  glam("landmark_jade_guest","Landmark: Jade Evening Guest",{skin:"#5e3824",hair:"short",topColor:"#286d60",bottomColor:"#406e62",lipColor:"#c57165"}),
  adult("landmark_cinema_usher","Landmark: Matinee Usher",{skin:"#d69a6c",hair:"parted",topColor:"#8c4047",patternColor:"#f2ba7b",formalTie:"bow"}),
  adult("landmark_cinema_staff","Landmark: Projectionist",{skin:"#e8b48a",hair:"spiky",topStyle:"longsleeve",topColor:"#405868",glasses:"round",bottomColor:"#653d43"}),
  glam("landmark_matinee_guest","Landmark: Matinee Guest",{skin:"#b87a50",hair:"highPonytail",topStyle:"sundress",topColor:"#e6a46b",bottomColor:"#c67f57",makeup:"soft"}),
  adult("landmark_aquarist","Landmark: Reef Aquarist",{body:"woman",skin:"#8d5636",hair:"ponytail",topStyle:"striped",topColor:"#296987",patternColor:"#8bddcb",bottomColor:"#4d6268"}),
  adult("landmark_marine_guide","Landmark: Gallery Guide",{skin:"#f5cba7",hair:"parted",glasses:"round",topStyle:"longsleeve",topColor:"#456c83",undershirtColor:"#d8eee2",bottomColor:"#485969"}),
  adult("landmark_shark_guide","Landmark: Shark Gallery Guide",{body:"woman",skin:"#5e3824",hair:"highPonytail",topStyle:"openShirt",topColor:"#42687b",undershirtColor:"#d2ddd6",patternColor:"#84b6ae",bottomColor:"#374451",shoesColor:"#4c5161"}),
  adult("landmark_tank_visitor","Landmark: Reef Visitor",{body:"woman",skin:"#d69a6c",hair:"bob",hairColor:"#b56849",topStyle:"sundress",topColor:"#76bdb8",bottomStyle:"skirt",bottomColor:"#4e8387",hat:"sunHat",hatColor:"#dcc799"}),
  adult("landmark_marea_sax","Landmark: Rafa Reyes, Marea Saxophonist",{skin:"#976044",hair:"parted",hairColor:"#332b32",beard:"mustache",topColor:"#39736c",undershirtColor:"#fff0cc",patternColor:"#d7c088",bottomColor:"#333541",shoesColor:"#4c312e",formalTie:"none"}),
  adult("landmark_marea_barista","Landmark: Cafecito Barista",{body:"woman",skin:"#b87a50",hair:"bun",hairColor:"#392520",topStyle:"striped",topColor:"#d2655d",patternColor:"#ecad76",bottomColor:"#3f736c"}),
  adult("landmark_marea_regular","Landmark: Domino Regular",{body:"heavy",skin:"#8d5636",hair:"parted",hairColor:"#939088",topStyle:"openShirt",topColor:"#ece0b5",bottomColor:"#367571",beard:"mustache",hat:"cap",hatColor:"#b75254"}),
  glam("landmark_marea_dancer","Landmark: Marea Dancer",{skin:"#b87a50",hair:"longWavy",topStyle:"halter",topColor:"#df7953",bottomColor:"#546f53",makeup:"soft"}),
  adult("landmark_lane_host","Landmark: Bowling Attendant",{skin:"#8d5636",hair:"parted",topStyle:"striped",topColor:"#397f85",patternColor:"#eb9b79",bottomColor:"#2e4251"}),
  adult("landmark_lane_bowler","Landmark: League Bowler",{body:"heavy",skin:"#e8b48a",hair:"short",topStyle:"openShirt",topColor:"#d78062",undershirtColor:"#f7d7a7",bottomColor:"#465967",shoesColor:"#dd9b7b",beard:"mustache"}),
  adult("landmark_retro_bowler","Landmark: Retro Bowling Guest",{body:"woman",skin:"#5e3824",hair:"ponytail",topStyle:"striped",topColor:"#69a29d",patternColor:"#ead6a3",bottomStyle:"flareJeans",bottomColor:"#6a485b",shoesColor:"#dfae81"}),
  adult("landmark_chapel_clergy","Landmark: Chapel Clergy",{skin:"#b87a50",hair:"short",hairColor:"#8c8a87",topColor:"#373643",undershirtColor:"#fff3da",bottomColor:"#3e3b45",glasses:"round"}),
  adult("landmark_chapel_visitor","Landmark: Chapel Visitor",{body:"woman",skin:"#8d5636",hair:"bun",hairColor:"#918176",topStyle:"longsleeve",topColor:"#ad7b83",bottomStyle:"skirt",bottomColor:"#605465",shoesColor:"#4f4652"}),
  adult("landmark_chapel_gardener","Landmark: Chapel Custodian",{skin:"#d69a6c",hair:"parted",hairColor:"#ac9e8d",topStyle:"longsleeve",topColor:"#74816b",bottomColor:"#6d5d59",beard:"stubble"}),
]);
