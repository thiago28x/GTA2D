// Long, low postwar ranch. Both garage doors face the street (+Z).
const palettes = [
  { name:"Jacaranda & honey", wall:"#e8c984", wing:"#f4dfab", roof:"#42595b", trim:"#fff0ce", door:"#566d79", garage:"#ccd0ae" },
  { name:"Agave & russet", wall:"#afc4a3", wing:"#e6dab8", roof:"#475b55", trim:"#f8ebce", door:"#ac533e", garage:"#b8c8b6" },
  { name:"Shell & midnight", wall:"#e2afa2", wing:"#ead4ba", roof:"#515464", trim:"#faf0d7", door:"#385766", garage:"#cac0ad" },
  { name:"Chambray & ochre", wall:"#a2bbcb", wing:"#d1d9c5", roof:"#52505b", trim:"#f4e6c6", door:"#ab6b33", garage:"#c0cacf" },
];

export const layout = {
  lot: [19.4,14.6],
  parts: [
    {role:"main",x:-2.13,z:-2.46,w:9.65,d:5.80,h:2.63,ridge:.90,roof:"gableX"},
    {role:"wing",x:-4.55,z:-.05,w:4.75,d:4.64,h:2.80,ridge:1.22,roof:"gableZ"},
    {role:"garage",x:4.82,z:-1.98,w:6.55,d:5.80,h:2.47,ridge:.70,roof:"hip",bays:2},
  ],
  entry: [-.89,.44,2.29,1.38,"flat"],
  windows: [],
  palms: [],
  palettes, palette:palettes[0],
};
