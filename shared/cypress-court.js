// Front is +Z. The projecting screen room sits between the garage and the
// walk, not inside either one: its roof shades an outdoor room on three sides.
export const palettes = [
  {name:"Cypress & Linen",wall:"#e4d9b3",wing:"#b8c3a0",roof:"#617266",trim:"#fff0cc",door:"#337673",garage:"#d2d9bb"},
  {name:"Rain Barrel Blue",wall:"#bfced3",wing:"#78959e",roof:"#505f70",trim:"#f6ebd4",door:"#a55440",garage:"#c3d4d2"},
  {name:"Grapefruit Grove",wall:"#edc6aa",wing:"#cc9987",roof:"#705b63",trim:"#fff0d6",door:"#754753",garage:"#edcfb8"},
  {name:"Lemon Chiffon",wall:"#ede0a6",wing:"#cdbf8e",roof:"#417872",trim:"#fbefd8",door:"#42746b",garage:"#e6e0bc"},
];

export const layout = {
  lot:[19.3,14.5],
  parts:[
    {role:"main",x:2.21,z:-2.96,w:9.45,d:5.65,h:2.88,ridge:1.05,roof:"hip"},
    {role:"lanai",x:.44,z:2.03,w:5.4,d:4.38,h:2.34,ridge:1.02,roof:"gableZ"},
    {role:"garage",x:-5.48,z:-1.61,w:6.43,d:5.90,h:2.48,ridge:.81,roof:"hip",bays:2},
  ],
  entry:[4.55,-.135,2.32,1.32,"flat"],
  windows:[],
  palms:[[7.85,2.50,.62]],
  palettes,
  palette:palettes[0],
};
