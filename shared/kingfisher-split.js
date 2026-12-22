// Raised living room at one end, recessed half-landing in the hinge and a
// low double garage at the other. +Z is the street.
export const palettes = [
  {name:"Tidepool & Teak",wall:"#ddc4a1",wing:"#6d9188",roof:"#535c59",trim:"#f1dfbc",door:"#b85e3c",garage:"#c2cab6"},
  {name:"Burnt Sienna",wall:"#e3c2a2",wing:"#b77256",roof:"#62514a",trim:"#f5dfb6",door:"#376861",garage:"#e0ccb0"},
  {name:"Blue Heron",wall:"#c6d4cb",wing:"#597c8a",roof:"#505865",trim:"#f1e6ca",door:"#b8894d",garage:"#c7d0c8"},
  {name:"Citrus Grove",wall:"#e7cf9f",wing:"#82906d",roof:"#6b6356",trim:"#f2e5c8",door:"#9e593d",garage:"#d6cbb1"},
];

export const layout={
  lot:[17.2,13.8],
  parts:[
    {role:"main",x:3.52,z:-.90,w:5.78,d:6.46,h:4.16,ridge:1.25,roof:"gableZ"},
    {role:"wing",x:-.46,z:-1.85,w:2.42,d:5.46,h:2.83,ridge:.56,roof:"hip"},
    {role:"garage",x:-4.79,z:-.27,w:6.43,d:5.84,h:2.50,ridge:.75,roof:"gableX",bays:2},
  ],
  entry:[-.47,.88,2.28,1.27,"flat"],
  windows:[],
  palms:[[-7.20,-4.80,.54]],
  palette:palettes[0],palettes,
};
