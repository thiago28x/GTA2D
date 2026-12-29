// Lucky Tide uses play chips only. No server, wallet, inventory, prizes,
// purchases, or exchange. Each hand exists only in this browser session.
export const CASINO_GAMES=Object.freeze({
  casinoSlot:"slots",casinoRouletteTable:"roulette",casinoBlackjackTable:"blackjack",
  casinoPokerTable:"poker",casinoBaccaratTable:"baccarat",casinoCrapsTable:"craps",
});
export const CASINO_STAKES=[20,40,100,200];
export const CASINO_PLAY_CHIPS=600;
export const SLOT_SYMBOLS=["cherry","bell","pearl","diamond","seven"];
export const SLOT_PAY=Object.freeze({cherry:3,bell:5,pearl:8,diamond:15,seven:35});
const DEFAULT_REEL=["cherry","cherry","cherry","cherry","bell","bell","bell","pearl","pearl","diamond","seven"];
export const SLOT_CABINETS=Object.freeze({
  flamingo:{title:"Flamingo",reel:DEFAULT_REEL,pay:SLOT_PAY},
  pearl:{title:"Pearl",reel:["cherry","cherry","cherry","cherry","bell","bell","pearl","pearl","pearl","diamond","seven"],
    pay:{cherry:3,bell:6,pearl:7,diamond:16,seven:40}},
  moon:{title:"Moon",reel:["cherry","cherry","cherry","bell","bell","bell","pearl","pearl","diamond","diamond","seven"],
    pay:{cherry:4,bell:7,pearl:10,diamond:20,seven:60}},
});
export const slotCabinet=variant=>Object.hasOwn(SLOT_CABINETS,variant)?SLOT_CABINETS[variant]:SLOT_CABINETS.flamingo;
export const SLOT_SPIN_MS=2850;
export const slotReelStop=(ms,i)=>ms*(.62+.165*i);
export function slotResultTier({reels,outcome}){
  if(outcome!=="win")return outcome;
  return reels.every(s=>s==="seven")?"jackpot":reels.every(s=>s==="diamond")?"big":"win";
}
export const ROULETTE_WHEEL=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const reds=new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
export const rouletteColor=n=>n===0?"green":reds.has(n)?"red":"black";
const pick=(a,rng)=>a[Math.min(a.length-1,Math.floor(rng()*a.length))];
const die=rng=>1+Math.min(5,Math.floor(rng()*6));
const SUITS=["♠","♥","♦","♣"];
const RANKS=["","", "2","3","4","5","6","7","8","9","10","J","Q","K","A"];
export const cardLabel=c=>RANKS[c.rank]+c.suit;

function deck(rng){
  const cards=SUITS.flatMap(suit=>Array.from({length:13},(_,i)=>({rank:i+2,suit})));
  for(let i=cards.length-1;i>0;i--){
    const j=Math.min(i,Math.floor(rng()*(i+1)));[cards[i],cards[j]]=[cards[j],cards[i]];
  }
  return cards;
}
const draw=(g,n)=>g.deck.splice(0,n);
export function blackjackValue(cards){
  let value=cards.reduce((sum,c)=>sum+(c.rank===14?11:Math.min(c.rank,10)),0);
  let soft=cards.filter(c=>c.rank===14).length;
  while(value>21&&soft){value-=10;soft--;}
  return {value,soft:soft>0};
}
const baccaratPoint=c=>c.rank===14?1:Math.min(c.rank,10)%10;
export const baccaratValue=cards=>cards.reduce((sum,c)=>sum+baccaratPoint(c),0)%10;
const pokerNames=["High card","One pair","Two pair","Three of a kind","Straight","Flush","Full house","Four of a kind","Straight flush"];
export function pokerValue(cards){
  const counts=new Map();
  for(const c of cards)counts.set(c.rank,(counts.get(c.rank)??0)+1);
  const groups=[...counts.entries()].sort((a,b)=>b[1]-a[1]||b[0]-a[0]);
  const ranks=[...counts.keys()].sort((a,b)=>b-a);
  const lowAce=ranks.join(",")==="14,5,4,3,2";
  const straight=ranks.length===5&&(ranks[0]-ranks[4]===4||lowAce)?lowAce?5:ranks[0]:0;
  const flush=cards.every(c=>c.suit===cards[0].suit);
  const [a,b]=groups;
  const kind=straight&&flush?8:a[1]===4?7:a[1]===3&&b[1]===2?6:flush?5:straight?4:a[1]===3?3:
    a[1]===2&&b[1]===2?2:a[1]===2?1:0;
  const sequence=kind===4||kind===8?[straight]:kind===5?ranks:groups.map(([r])=>r);
  return {kind,name:pokerNames[kind],sequence};
}
function comparePoker(a,b){
  return a.kind-b.kind||a.sequence.map((n,i)=>n-(b.sequence[i]??0)).find(Boolean)||0;
}
function dealerDraw(g){
  const v=pokerValue(g.dealer);
  if(v.kind>=4)return;
  const keep=new Set(v.kind===0?[Math.max(...g.dealer.map(c=>c.rank))]:v.sequence.slice(0,v.kind===2?2:1));
  g.dealer=g.dealer.map(c=>keep.has(c.rank)?c:draw(g,1)[0]);
}
export function newCasinoGame(kind,variant=null){
  return {kind,variant,phase:"ready",stake:0,paid:0,choice:null,reels:null,wheel:null,dice:null,
    player:[],dealer:[],hands:[],active:0,hold:[],point:0,outcome:null,note:null,lastSpin:null};
}
function debit(bank,n){ if(bank.chips<n||n<=0)return false;bank.chips-=n;return true; }
function finish(g,bank,paid,note){
  bank.chips+=paid;g.paid=paid;g.note=note;g.phase="done";
  g.outcome=paid>g.stake?"win":paid===g.stake?"push":"lose";
}
function blackjackResolve(g,bank){
  const live=g.hands.some(h=>blackjackValue(h.cards).value<=21);
  if(live)while(blackjackValue(g.dealer).value<17)g.dealer.push(...draw(g,1));
  const dealer=blackjackValue(g.dealer).value;
  const dealerNatural=g.dealer.length===2&&dealer===21;
  let paid=0;
  for(const h of g.hands){
    const total=blackjackValue(h.cards).value,natural=g.hands.length===1&&h.cards.length===2&&total===21;
    if(total>21)h.outcome="lose";
    else if(natural&&!dealerNatural){h.outcome="win";paid+=h.bet*2.5;}
    else if((natural&&dealerNatural)||(!dealerNatural&&total===dealer)){h.outcome="push";paid+=h.bet;}
    else if(!dealerNatural&&(dealer>21||total>dealer)){h.outcome="win";paid+=h.bet*2;}
    else h.outcome="lose";
  }
  finish(g,bank,paid,live?"Dealer reveals":"All hands busted");
}
function nextHand(g,bank){
  const i=g.hands.findIndex((h,i)=>i>=g.active&&!h.stood);
  if(i<0)blackjackResolve(g,bank);else g.active=i;
}
function baccaratDeal(g){
  g.player=draw(g,2);g.dealer=draw(g,2);
  const p=baccaratValue(g.player),b=baccaratValue(g.dealer);
  if(p>=8||b>=8)return;
  const third=p<=5?draw(g,1)[0]:null;
  if(third)g.player.push(third);
  const n=third?baccaratPoint(third):null;
  if(n===null?b<=5:b<=2||b===3&&n!==8||b===4&&n>=2&&n<=7||b===5&&n>=4&&n<=7||b===6&&n>=6&&n<=7)
    g.dealer.push(...draw(g,1));
}
function rouletteWon(bet,n){
  if(typeof bet==="number")return bet===n;
  return n!==0&&(bet===rouletteColor(n)||bet==="odd"&&n%2===1||bet==="even"&&n%2===0||
    bet==="low"&&n<=18||bet==="high"&&n>=19||
    bet==="first"&&n<=12||bet==="second"&&n>=13&&n<=24||bet==="third"&&n>=25);
}
const rouletteBets=["red","black","odd","even","low","high","first","second","third"];

// All payouts below are total chips returned, including the original stake.
export function startCasinoRound(g,bank,stake,choice,rng=Math.random){
  if(!["ready","done"].includes(g.phase)||!CASINO_STAKES.includes(stake))return false;
  if(g.kind==="roulette"&&!(rouletteBets.includes(choice)||Number.isInteger(choice)&&choice>=0&&choice<=36) ||
    g.kind==="baccarat"&&!["player","banker","tie"].includes(choice) ||
    g.kind==="craps"&&!["pass","dont","field"].includes(choice))return false;
  if(!debit(bank,stake))return false;
  Object.assign(g,newCasinoGame(g.kind,g.variant),{stake,choice,phase:"live"});
  if(g.kind==="slots"){
    const cab=slotCabinet(g.variant);
    g.reels=Array.from({length:3},()=>pick(cab.reel,rng));
    const [a,b,c]=g.reels;
    const pay=a===b&&b===c?cab.pay[a]:a==="cherry"&&b==="cherry"?2:a==="cherry"?1:0;
    finish(g,bank,stake*pay,pay>2?"Triple match":pay===2?"Two cherries":pay===1?"One cherry":"No match");
  }else if(g.kind==="roulette"){
    g.wheel=pick(ROULETTE_WHEEL,rng);
    const pay=typeof choice==="number"?36:["first","second","third"].includes(choice)?3:2;
    finish(g,bank,rouletteWon(choice,g.wheel)?stake*pay:0,"Ball landed");
  }else if(g.kind==="blackjack"){
    g.deck=deck(rng);g.hands=[{cards:draw(g,2),bet:stake,stood:false}];g.dealer=draw(g,2);
    if(blackjackValue(g.hands[0].cards).value===21||blackjackValue(g.dealer).value===21)blackjackResolve(g,bank);
  }else if(g.kind==="poker"){
    g.deck=deck(rng);g.player=draw(g,5);g.dealer=draw(g,5);g.hold=Array(5).fill(false);
  }else if(g.kind==="baccarat"){
    g.deck=deck(rng);baccaratDeal(g);
    const p=baccaratValue(g.player),b=baccaratValue(g.dealer),winner=p>b?"player":b>p?"banker":"tie";
    const paid=choice===winner?choice==="tie"?stake*9:choice==="banker"?stake*1.95:stake*2:
      winner==="tie"?stake:0;
    finish(g,bank,Math.round(paid),winner==="tie"?"Tie":winner==="player"?"Player wins":"Banker wins");
  }else if(g.kind==="craps")rollCraps(g,bank,rng);
  return true;
}
function rollCraps(g,bank,rng){
  g.dice=[die(rng),die(rng)];const n=g.dice[0]+g.dice[1];
  const pay=(won,note)=>finish(g,bank,won?g.stake*2:0,note);
  if(g.choice==="field"){
    const factor=[2,12].includes(n)?3:[3,4,9,10,11].includes(n)?2:0;
    finish(g,bank,g.stake*factor,"Field roll");return;
  }
  const pass=g.choice==="pass";
  if(!g.point){
    if(n===7||n===11)pay(pass,"Natural");
    else if(n===12&&!pass)finish(g,bank,g.stake,"Bar twelve");
    else if([2,3,12].includes(n))pay(!pass,"Craps");
    else{g.point=n;g.note="Point established";}
  }else if(n===g.point)pay(pass,"Point made");
  else if(n===7)pay(!pass,"Seven out");
  else g.note="Roll again";
}
export function casinoMove(g,bank,action,index,rng=Math.random){
  if(g.phase!=="live")return false;
  if(g.kind==="blackjack"){
    const h=g.hands[g.active];
    if(action==="hit"){
      h.cards.push(...draw(g,1));
      h.stood=blackjackValue(h.cards).value>=21;
    }else if(action==="stand")h.stood=true;
    else if(action==="double"&&h.cards.length===2&&debit(bank,h.bet)){
      g.stake+=h.bet;h.bet*=2;h.cards.push(...draw(g,1));h.stood=true;
    }else if(action==="split"&&g.hands.length===1&&h.cards.length===2&&h.cards[0].rank===h.cards[1].rank&&debit(bank,h.bet)){
      const second=h.cards.pop(),aces=second.rank===14;
      h.cards.push(...draw(g,1));h.stood=aces||blackjackValue(h.cards).value===21;
      const nh={cards:[second,...draw(g,1)],bet:h.bet};
      nh.stood=aces||blackjackValue(nh.cards).value===21;g.hands.push(nh);g.stake+=h.bet;
    }else return false;
    nextHand(g,bank);
  }else if(g.kind==="poker"){
    if(action==="hold"&&Number.isInteger(index)&&index>=0&&index<5){
      g.hold[index]=!g.hold[index];
    }else if(action==="draw"){
      g.player=g.player.map((c,i)=>g.hold[i]?c:draw(g,1)[0]);dealerDraw(g);
      const player=pokerValue(g.player), dealer=pokerValue(g.dealer), result=comparePoker(player,dealer);
      const bonus=player.kind>=7?4:player.kind>=5?3:2;
      finish(g,bank,result>0?g.stake*bonus:result===0?g.stake:0,player.name);
    }else return false;
  }else if(g.kind==="craps"&&action==="roll")rollCraps(g,bank,rng);
  else return false;
  return true;
}
