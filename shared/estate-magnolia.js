// A Georgian main block and columned river porch, with a lower carriage-house
// and a garden room on the opposite side. The positive Z face meets the street.
const palettes = [
  {name:"Magnolia & Ink",wall:"#e8dec3",wing:"#d9b99a",roof:"#556163",trim:"#fff2d5",door:"#36534e",garage:"#c7c5ae",accent:"#a26c50"},
  {name:"Old Savannah Brick",wall:"#b97760",wing:"#ba8772",roof:"#50535b",trim:"#f4e6cc",door:"#324b50",garage:"#c6b8a2",accent:"#81655a"},
  {name:"Sea Island Blue",wall:"#abc4cc",wing:"#d3cdc0",roof:"#525c70",trim:"#fbefd6",door:"#374c72",garage:"#c6cfce",accent:"#927d70"},
  {name:"Garden District Sage",wall:"#adbd9b",wing:"#d8c79d",roof:"#59645b",trim:"#fff0c8",door:"#794f4b",garage:"#c7c8aa",accent:"#ac7656"},
];
const porch={role:"porch",x:-2.45,z:2.77,w:6.18,d:2.23,h:5.68,roof:"gableZ",ridge:1.0};
const edge=porch.z+porch.d/2;
const landing={x:porch.x,z:porch.z,w:porch.w+.27,d:porch.d+.28,top:.44};
const tread=.32;
const steps=[1,2,3].map((rise,i)=>({
  x:porch.x,z:landing.z+landing.d/2+(2.5-i)*tread,w:4.36-i*.15,d:tread+.01,top:landing.top*rise/4,
}));
const columns=[-2.71,-.92,.92,2.71].map(dx=>({x:porch.x+dx,z:edge-.095,w:.56,d:.60}));
const terrace={x:porch.x,z:-9.03,w:9.6,d:3.72,top:.16};
const pool={...terrace,w:8.98,d:3.10,top:.20};
const gardens=[-1,1].map(side=>({x:porch.x+side*2.78,z:7.56,w:2.58,d:2.56}));
const tree={x:-11.27,z:5.36,w:.46,d:.46};
export const spec = {
  landing,steps,columns,terrace,pool,gardens,tree,
  surfaces:[landing,...steps,terrace,pool],
  obstacles:[...columns,...gardens,tree],
  lot:[30,25.2],
  parts:[
    {role:"main",x:-2.45,z:-2,w:13.4,d:7.7,h:6.07,roof:"hip",ridge:2.14},
    {role:"wing",x:-10.5,z:-2.9,w:2.88,d:4.4,h:3.13,roof:"hip",ridge:.85},
    {role:"garage",x:7.68,z:-2.66,w:6.95,d:6.05,h:3.12,roof:"hip",ridge:1.23,bays:2},
    porch,
  ],
  palettes,
};
