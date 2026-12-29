// Preview in NPC Studio without adding these looks to outdoor or player pools.
import {CASINO_DRESS_STYLES,CASINO_DRESS_COLORS,casinoDressConfig} from "../shared/casino-wardrobe.js";
const gown={body:"glam",bustShape:"contoured",topStyle:"dress",bottomStyle:"skirt",shoesStyle:"heels",makeup:"glam"};
const tux={body:"regular",topStyle:"jacket",bottomStyle:"pants",undershirtColor:"#f7edda",shoesColor:"#231f2b",formalTie:"bow"};
const corePresets=[
  {...gown,id:"casino_velvet_rose",name:"Casino: Velvet Rose",skin:"#d69a6c",
    hair:"bun",hairColor:"#211822",lipColor:"#bd243e",topColor:"#a22946",bottomColor:"#a6314b",
    shoesColor:"#531525",atelierDress:"xmas-velvet-kiss",clutchColor:"#341d2e"},
  {...gown,id:"casino_champagne_deco",name:"Casino: Champagne Deco",skin:"#8d5636",
    hair:"bob",hairColor:"#211b20",lipColor:"#b1535e",topColor:"#ce9c66",bottomColor:"#aa754c",
    shoesColor:"#a46e45",atelierDress:"xmas-champagne-christmas",clutchColor:"#e5c696"},
  {...gown,id:"casino_emerald_silk",name:"Casino: Emerald Silk",skin:"#f5cba7",body:"woman",
    hair:"sidePartLong",hairColor:"#ae5531",lipColor:"#a93643",topColor:"#167961",bottomColor:"#27957d",
    shoesColor:"#225546",atelierDress:"xmas-mistletoe-muse",clutchColor:"#d1a66a"},
  {...gown,id:"casino_sapphire_beads",name:"Casino: Sapphire Beads",skin:"#5e3824",
    hair:"afro",hairColor:"#21191f",lipColor:"#b9517e",topColor:"#365e9b",bottomColor:"#436fae",
    shoesColor:"#283a61",atelierDress:"xmas-champagne-christmas",atelierPalette:{
      edge:["#294577",.52,.21],pale:["#e0e9ff",.38,.27],gold:["#a3bdf0",.42,.36]
    },clutchColor:"#293c60"},
  {...gown,id:"casino_amethyst_velvet",name:"Casino: Amethyst Velvet",skin:"#e8b48a",body:"woman",
    hair:"longWavy",hairColor:"#ddbb73",lipColor:"#ac4d79",topColor:"#784380",bottomColor:"#9a508d",
    shoesColor:"#502c61",atelierDress:"xmas-velvet-kiss",atelierPalette:{
      edge:["#a769a6",.64,.11],petal:["#c27db8",.61,.16],gold:["#ccacde",.4,.33],pale:["#f0defa",.46,.27]
    },clutchColor:"#68415e"},
  {...tux,id:"casino_black_tie",name:"Casino: Black Tie",skin:"#8d5636",
    hair:"short",hairColor:"#1c1921",beard:"stubble",topColor:"#272536",bottomColor:"#222331",patternColor:"#241c28"},
  {...tux,id:"casino_ivory_dinner",name:"Casino: Ivory Dinner Jacket",skin:"#b87a50",
    hair:"parted",hairColor:"#30202a",beard:"mustache",topColor:"#ded0b2",bottomColor:"#3b3039",patternColor:"#88304b"},
  {...tux,id:"casino_navy_suit",name:"Casino: Navy Pinstripe",skin:"#e8b48a",body:"heavy",
    hair:"parted",hairColor:"#b8bac7",beard:"none",glasses:"round",topColor:"#384964",bottomColor:"#2d3a52",
    formalTie:"long",patternColor:"#a7577a",shoesColor:"#33242a"},
  {...tux,id:"casino_staff_dealer",name:"Casino: Croupier",body:"woman",bustShape:"contoured",skin:"#bb7d61",
    hair:"bun",hairColor:"#271f25",topColor:"#783c51",bottomColor:"#292336",patternColor:"#f1c186",
    undershirtColor:"#fff2d7",formalTie:"bow"},
  {...tux,id:"casino_staff_cashier",name:"Casino: Cashier",skin:"#d49871",
    hair:"parted",hairColor:"#3e2c30",glasses:"round",topColor:"#245d5e",bottomColor:"#29313d",
    patternColor:"#d9a875",formalTie:"long"},
  {...tux,id:"casino_staff_server",name:"Casino: Floor Attendant",skin:"#916145",
    hair:"short",hairColor:"#2d2028",topColor:"#cfb992",bottomColor:"#333046",
    patternColor:"#944761",undershirtColor:"#fff0d0"},
];
const studioWardrobe=CASINO_DRESS_STYLES.flatMap(style=>{
  const muse=corePresets.find(p=>p.id===style.muse);
  return CASINO_DRESS_COLORS.map(color=>({
    ...muse,...casinoDressConfig(style.id,color.id),
    id:"casino_dress_"+style.id+"_"+color.id,
    name:"Casino: "+style.name+" · "+color.name,
  }));
});
export const CASINO_NPC_PRESETS=Object.freeze([...corePresets,...studioWardrobe].map(Object.freeze));
