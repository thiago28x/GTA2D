// The tower, courtyard loggia and carriage wing form three sides of a patio.
export const spec = {
  lot:[26,22],
  entry:{doorOffsetX:-1.29,doorWidth:1.24,loggia:{count:4,opening:1.87,pitch:2.10}},
  parts:[
    {role:"main",x:-1.8,z:-3.45,w:10.9,d:6,h:5.18,roof:"gableX",ridge:1.12},
    {role:"wing",x:-7.68,z:-.93,w:3.48,d:3.8,h:5.78,roof:"flat",ridge:0},
    {role:"garage",x:6.9,z:-2.91,w:6.76,d:6.64,h:3.00,roof:"hip",ridge:1.04,bays:2},
    {role:"porch",x:-1.59,z:.27,w:8.62,d:1.82,h:2.79,roof:"flat",ridge:0},
  ],
  palettes:[
    {name:"Cobalt & Almond",wall:"#f4e8ce",wing:"#e7dbc3",roof:"#476a9d",trim:"#fef1d7",door:"#654c45",garage:"#a68c70",accent:"#2f61a5"},
    {name:"Juniper & Saffron",wall:"#d2d5af",wing:"#b0bb93",roof:"#a85b41",trim:"#f4e1ad",door:"#376658",garage:"#82917b",accent:"#b5783e"},
    {name:"Rose & Petrol",wall:"#e8bdac",wing:"#d4aa98",roof:"#774e51",trim:"#f4e4c9",door:"#385b62",garage:"#978271",accent:"#397b7a"},
    {name:"Limestone & Garnet",wall:"#dcd8ca",wing:"#c5c8b8",roof:"#736c69",trim:"#f7e9cf",door:"#835244",garage:"#a09b8b",accent:"#974b44"},
  ],
};
