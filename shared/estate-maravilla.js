// A cream-stone hill villa: a high belvedere over a lower orchard loggia.
// The front (+Z) garden axis is intentionally separate from the garage apron.
export const spec = {
  lot:[28,23.2],
  parts:[
    {role:"main", x:-1.65,z:-3.50,w:11.0,d:7.00,h:5.72,roof:"hip",ridge:1.32},
    {role:"wing", x:-8.57,z:-1.23,w:3.70,d:6.34,h:3.28,roof:"hip",ridge:.90},
    {role:"garage", x:7.36,z:-2.55,w:7.22,d:6.22,h:3.17,roof:"hip",ridge:.87,bays:2},
    {role:"wing", x:-6.10,z:-3.46,w:3.50,d:3.84,h:8.02,roof:"hip",ridge:1.18},
    {role:"porch", x:-2.09,z:1.48,w:8.25,d:3.00,h:2.91,roof:"flat",ridge:0},
  ],
  palettes:[
    {name:"Apricot & Cotto",wall:"#f0c492",wing:"#deac7d",roof:"#ae543a",trim:"#ffe6bc",door:"#3e7369",garage:"#a58261",accent:"#477d74"},
    {name:"Sorrel & Travertine",wall:"#ded1b9",wing:"#c4af94",roof:"#715350",trim:"#fff0d4",door:"#714251",garage:"#99796a",accent:"#805769"},
    {name:"Citron & Cypress",wall:"#ebdca7",wing:"#ccbb87",roof:"#626b54",trim:"#fff0d0",door:"#47644e",garage:"#aaa482",accent:"#547b63"},
    {name:"Rosewater & Marine",wall:"#e7b4a6",wing:"#d09682",roof:"#625d6c",trim:"#f9dfc6",door:"#376571",garage:"#ab8981",accent:"#547784"},
  ],
};
