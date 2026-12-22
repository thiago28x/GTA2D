// A shallow fan-shaped lot: the garage follows the cul-de-sac while the
// main house and its converted Florida room stay square to the back fence.
export const palettes = [
  {name:"Marigold & Bottle Green", wall:"#edc680", wing:"#eddcba", roof:"#71645a", trim:"#fbefd0", door:"#366e66", garage:"#dacdb0"},
  {name:"Flamingo & Oxblood", wall:"#ddad9f", wing:"#ecd4bd", roof:"#735f67", trim:"#f7e8ca", door:"#864951", garage:"#cdb6a4"},
  {name:"Gulf Mist & Sienna", wall:"#adc3bd", wing:"#d1dcca", roof:"#526b6b", trim:"#f8e7cd", door:"#a45f49", garage:"#d2d7c7"},
  {name:"Denim & Honey", wall:"#acbccb", wing:"#d7d1c0", roof:"#4a5969", trim:"#f2e6cb", door:"#a56f37", garage:"#d8d2c0"},
];

export const layout = {
  lot:[19,14.3],
  parts:[
    {role:"main", x:-1.46,z:-2.55,w:7.8,d:5.75,h:2.88,ridge:1.03,roof:"hip"},
    {role:"wing", x:-4.08,z:.15,w:3.84,d:4.48,h:2.55,ridge:.69,roof:"hip"},
    {role:"garage", x:3.82,z:-.95,w:6.6,d:5.8,h:2.57,ridge:1.19,heading:.267,roof:"gableZ",bays:2},
  ],
  entry:[-.63,.325,2.26,1.25,"flat"],
  palms:[[-6.81,-2.75,.70]],
  windows:[],
  palettes,
  palette:palettes[0],
};
