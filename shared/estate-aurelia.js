// Aurelia is arranged like a private 1930s supper club: the ballroom and
// service court bracket a high lantern hall. Street and garage face +Z.
export const spec = {
  lot:[34,25],
  parts:[
    {role:"main",x:0,z:-4.35,w:11.9,d:7.8,h:6.12,roof:"flat",ridge:0},
    {role:"wing",x:-8.75,z:-4.40,w:5.76,d:6.94,h:3.80,roof:"flat",ridge:0},
    {role:"garage",x:9.20,z:-4.64,w:6.96,d:6.30,h:3.27,roof:"flat",ridge:0,bays:2},
  ],
  palettes:[
    {name:"Pearl & Patinated Bronze",wall:"#f0dcc3",wing:"#d4bea0",roof:"#4a6865",trim:"#fff2cd",door:"#386864",garage:"#cbbda3",accent:"#b78045"},
    {name:"Biscayne After Dark",wall:"#a6bab5",wing:"#849c99",roof:"#364958",trim:"#dfddc3",door:"#2d4856",garage:"#a2aea7",accent:"#c19c58"},
    {name:"Pomegranate Fizz",wall:"#e6baa8",wing:"#d49e8c",roof:"#68464f",trim:"#fbe3bd",door:"#694052",garage:"#d1b7a5",accent:"#a16b43"},
    {name:"Golden Hour",wall:"#e6ce99",wing:"#d5b87c",roof:"#42665c",trim:"#fff0c6",door:"#3d5e53",garage:"#d9cbac",accent:"#956846"},
  ],
};
