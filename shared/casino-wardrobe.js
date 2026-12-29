// Color-led eveningwear for casino patrons. This wardrobe is independent of
// the holiday samples, companion outfits and outdoor pedestrian palette.
export const CASINO_DRESS_STYLES=Object.freeze([
  {id:"velvet",name:"Velvet Kiss",atelierDress:"xmas-velvet-kiss",muse:"casino_velvet_rose",fabric:[.84,.05,.90,.03]},
  {id:"deco",name:"Champagne Christmas",atelierDress:"xmas-champagne-christmas",muse:"casino_champagne_deco",fabric:[.45,.17,.54,.12]},
  {id:"wrap",name:"Mistletoe Muse",atelierDress:"xmas-mistletoe-muse",muse:"casino_emerald_silk",fabric:[.53,.13,.58,.11]},
].map(Object.freeze));

// Each entry has a metal and contrast bead. The individual gowns carry
// hand-picked silk, lining, hem, ornament/sash, heels and clutch colors.
const colorways=[
  {id:"emerald",name:"Emerald",group:"green",metal:"#d6b674",bead:"#d0efca",jewel:"#50c8a2",
    velvet:["#145d48","#23785a","#4d9d74","#76ba8c","#183b32","#255345"],
    deco:  ["#23846b","#2a685b","#639d73","#82bd98","#244b3c","#293f39"],
    wrap:  ["#146b52","#2b9571","#28795e","#79ae83","#285640","#ae9a68"]},
  {id:"ruby",name:"Ruby",group:"rose",metal:"#e5af78",bead:"#ffd6c8",jewel:"#ed6b74",
    velvet:["#921b36","#ad2948","#bd4f66","#de6d7f","#561725","#3b2531"],
    deco:  ["#aa2c3a","#8a263c","#c5595a","#d77c83","#782e38","#622a36"],
    wrap:  ["#9e2943","#bc5160","#87243d","#d67777","#63313b","#5d2c41"]},
  {id:"rose",name:"Rosé Pink",group:"rose",metal:"#e4a79b",bead:"#fff0df",jewel:"#f59aba",
    velvet:["#b95180","#d276a0","#e3a0b8","#f4b8cc","#81365e","#6f3855"],
    deco:  ["#d580a3","#bc527e","#e2a0b1","#f1b4c7","#934d68","#995977"],
    wrap:  ["#c76890","#e78fac","#a85175","#ef9db5","#834769","#945b78"]},
  {id:"ivory",name:"Pearl Ivory",group:"pale",metal:"#bbac95",bead:"#fff8e8",jewel:"#e2d1b1",
    velvet:["#ece0ca","#d3c5b0","#ac9f89","#f4ead5","#897764","#a6927e"],
    deco:  ["#e9e7dc","#c9c6ba","#b6a995","#efdfc4","#958578","#b8a99b"],
    wrap:  ["#f3eada","#d7c7ae","#aa997f","#c2ac8c","#a98c6e","#948474"]},
  {id:"gold",name:"Champagne Gold",group:"pale",metal:"#eac36f",bead:"#ffedaa",jewel:"#ffcd73",
    velvet:["#aa783d","#c28e4c","#d9af68","#e7c081","#80572d","#855d36"],
    deco:  ["#cea15c","#a5743d","#d2ab60","#efcb80","#935b31","#b28854"],
    wrap:  ["#c5974d","#d8af67","#aa7b3e","#f1ca7a","#8b663c","#a27141"]},
  {id:"amethyst",name:"Amethyst",group:"cool",metal:"#c5adcf",bead:"#f2dbf9",jewel:"#bf92e9",
    velvet:["#713984","#8e4d9f","#a86ab3","#ca8fcd","#4b2e58","#5a315c"],
    deco:  ["#85569c","#703c86","#ad8dbb","#cf9ad5","#633970","#72547d"],
    wrap:  ["#773d91","#a16bae","#75348b","#b580c0","#533168","#6d4381"]},
  {id:"sapphire",name:"Sapphire",group:"cool",metal:"#a2bde4",bead:"#dae8ff",jewel:"#72b5f4",
    velvet:["#284d8c","#3966a5","#638ac6","#8cabd6","#22365d","#263c65"],
    deco:  ["#365fa5","#31518c","#759ac9","#a8c5eb","#23487b","#273a65"],
    wrap:  ["#24558d","#4c7daf","#2d5086","#83a5d0","#26385f","#45618b"]},
];
const rows=colorways.map(({id,name,group,...colors})=>Object.freeze({id,name,group,colors}));
export const CASINO_DRESS_COLORS=Object.freeze(rows);
const stylesById=Object.fromEntries(CASINO_DRESS_STYLES.map(s=>[s.id,s]));
const colorsById=Object.fromEntries(rows.map(c=>[c.id,c]));

export const CASINO_DRESS_OPTIONS=Object.freeze(CASINO_DRESS_STYLES.flatMap(style=>
  rows.map(color=>Object.freeze({style:style.id,color:color.id,pair:style.id+"/"+color.id,group:color.group}))));

export function casinoDressConfig(styleId,colorId){
  if(!Object.hasOwn(stylesById,styleId)||!Object.hasOwn(colorsById,colorId))return null;
  const style=stylesById[styleId], {colors}=colorsById[colorId];
  const [silk,nap,edge,ornament,shoes,clutch]=colors[styleId];
  return {atelierDress:style.atelierDress,topColor:silk,bottomColor:nap,shoesColor:shoes,clutchColor:clutch,
    atelierPalette:{
      edge:[edge,.69,.11],petal:[ornament,.67,.10],sash:[ornament,.54,.15],
      gold:[colors.metal,.40,.31],pale:[colors.bead,.49,.20],jewel:[colors.jewel,.32,.21],
    },
  };
}