// A pinwheel of three clean volumes: the glazed pavilion floats beyond the
// limestone living floor while the two-bay motor wing stays at street level.
export const spec = {
  lot: [27.2, 20.8],
  parts: [
    {role:"main", x:-3.1,z:-3.1,w:10.5,d:6.6,h:3.33,roof:"flat",ridge:0},
    {role:"garage", x:5.8,z:-.76,w:7.4,d:6.8,h:2.98,roof:"flat",ridge:0,bays:2},
    {role:"wing", x:-4.6,z:-1.45,w:12.8,d:5.7,h:3.04,baseY:3.53,roof:"flat",ridge:0,open:true},
  ],
  palettes: [
    {name:"Salt & smoked teak",wall:"#dadbcc",wing:"#f3ead5",roof:"#59605a",trim:"#f0e1c7",door:"#8e624a",garage:"#ab9a83",accent:"#ad7957",glaze:"#527d81"},
    {name:"Blue hour",wall:"#bbc8cb",wing:"#d0d9d9",roof:"#445369",trim:"#ede5cf",door:"#486170",garage:"#97a5a8",accent:"#7d8da4",glaze:"#45687b"},
    {name:"Copper patina",wall:"#d7c7ae",wing:"#e1dac5",roof:"#486961",trim:"#f6dfbc",door:"#83644b",garage:"#aba688",accent:"#4f8b7e",glaze:"#477574"},
    {name:"Pink travertine",wall:"#d0aba1",wing:"#eed1be",roof:"#775e64",trim:"#f7e5ce",door:"#854f55",garage:"#b69793",accent:"#a96359",glaze:"#6e7685"},
  ],
};
