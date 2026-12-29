import {homePropSpec} from "../shared/home-prop-catalog.js";
import {CASINO_GAMES,CASINO_STAKES,CASINO_PLAY_CHIPS,slotCabinet,SLOT_SYMBOLS,ROULETTE_WHEEL,rouletteColor,
  cardLabel,blackjackValue,baccaratValue,pokerValue,newCasinoGame,startCasinoRound,casinoMove,SLOT_SPIN_MS,slotReelStop,slotResultTier} from "../shared/casino-games.js";


export const CASINO_TITLES={slots:"Slots",roulette:"Roulette",blackjack:"Blackjack",poker:"Five-card draw",baccarat:"Baccarat",craps:"Craps"};
const modes={
  slots:"Match three symbols on the center line. A cherry on reel one returns the stake; two left cherries pay 2×.",
  roulette:"Choose one number (35:1), a dozen (2:1), or an outside bet (1:1). Zero only pays on a straight zero bet.",
  blackjack:"Get closer to 21 than the dealer without going over. Dealer stands on all 17s. Blackjack pays 3:2. Double for one card or split a pair once.",
  poker:"Hold any cards, then draw once. Your five-card hand plays the house. A winning flush or better pays extra.",
  baccarat:"Back Player, Banker or Tie. Hands draw automatically. Closest to nine wins. Banker pays 0.95:1, Player 1:1, Tie 8:1.",
  craps:"Pass wins on 7 or 11, loses on 2, 3 or 12; otherwise make the point before a seven. Don’t Pass reverses that (12 pushes). Field is one roll.",
};
const bets={red:"Red",black:"Black",odd:"Odd",even:"Even",low:"1–18",high:"19–36",first:"1st dozen",second:"2nd dozen",third:"3rd dozen",
  player:"Player",banker:"Banker",tie:"Tie",pass:"Pass",dont:"Don’t Pass",field:"Field"};
const symbols={cherry:"🍒",bell:"🔔",pearl:"●",diamond:"♦",seven:"7"};
const symbolNames={cherry:"Cherry",bell:"Bell",pearl:"Pearl",diamond:"Diamond",seven:"Seven"};
const defaults={roulette:"red",baccarat:"player",craps:"pass"};
const eventTimes={slots:SLOT_SPIN_MS,roulette:2600,blackjack:340,poker:440,baccarat:700,craps:800};
const cache=new WeakMap(),motionPreference=globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
function casinoFixtures(plan){
  if(cache.has(plan))return cache.get(plan);
  const fixtures=plan.props.flatMap((o,id)=>{
    const kind=CASINO_GAMES[o.type];
    return kind?[{...homePropSpec(o),kind,id,elevY:o.level==="mezzanine"?plan.mezzanine.y:0}]:[];
  });
  cache.set(plan,fixtures);return fixtures;
}

export function casinoFixtureAt(plan,player){
  if(!plan||player.isInVehicle)return null;
  let best=null, distance=Infinity;
  for(const p of casinoFixtures(plan)){
    if(Math.abs((player.elevY??0)-p.elevY)>.42)continue;
    const dx=player.x-p.x,dz=player.z-p.z,a=p.heading??0,c=Math.cos(a),s=Math.sin(a);
    const u=dx*c-dz*s,v=dx*s+dz*c;
    const along=Math.max(0,Math.abs(u)-p.w/2), side=Math.max(0,Math.abs(v)-p.d/2);
    // Resolve each cabinet in its own local frame. The player can use the
    // front or side without having to look at it; a back-to-back row still
    // prioritizes the front of the cabinet they can actually reach.
    const cabinet=p.kind==="slots",sideAccess=along>0&&along<.29&&v>-.24*p.d;
    if(cabinet&&(!sideAccess&&(v<-.07*p.d||Math.abs(u)>p.w*.70)))continue;
    const gap=Math.hypot(along,side);
    if(gap>(cabinet?1.04:.91))continue;
    const rank=gap+(cabinet?Math.abs(u)*.82+Math.max(0,p.d*.28-v)*1.2:Math.hypot(dx,dz)*.045);
    if(rank<distance){best=p;distance=rank;}
  }
  return best;
}
function element(tag,klass,text){
  const el=document.createElement(tag);
  if(klass)el.className=klass;if(text!=null)el.textContent=text;return el;
}
const fmt=n=>Number(n).toLocaleString();
const dieFaces=["⚀","⚁","⚂","⚃","⚄","⚅"];

export class CasinoMenu{
  constructor({t,onEvent,onOpen,onClose}){
    this.t=t;this.onEvent=onEvent;this.onOpen=onOpen;this.onClose=onClose;
    this.bank={chips:CASINO_PLAY_CHIPS};this.rounds=new Map();this.stake=20;
    this.choices={...defaults};this.timer=0;this.ticker=0;this.busy=false;
  }
  get open(){return Boolean(this.fixture);}
  mount(){
    if(this.root)return;
    const root=this.root=element("div","casino-overlay");root.hidden=true;
    const panel=this.panel=element("section","casino-panel");
    panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-labelledby","casino-game-title");
    root.append(panel);
    root.addEventListener("pointerdown",e=>e.stopPropagation());
    root.addEventListener("pointerup",e=>e.stopPropagation());
    root.addEventListener("keydown",e=>{
      if(e.key!=="Tab")return;
      const list=[...panel.querySelectorAll("button:not(:disabled)")];
      const a=list[0],b=list.at(-1);
      if(e.shiftKey&&document.activeElement===a){e.preventDefault();b?.focus();}
      else if(!e.shiftKey&&document.activeElement===b){e.preventDefault();a?.focus();}
    });
    document.body.append(root);
  }
  show(fixture,visitId){
    if(!fixture)return;
    this.mount();
    if(this.visitId!==visitId){this.rounds.clear();this.visitId=visitId;}
    this.returnFocus=document.activeElement;this.fixture=fixture;
    if(!this.rounds.has(fixture.id))this.rounds.set(fixture.id,newCasinoGame(fixture.kind,fixture.variant));
    this.root.hidden=false;this.render();
    this.panel.querySelector(".casino-close")?.focus({preventScroll:true});
    this.onOpen?.(fixture);
  }
  close=()=>{
    if(!this.open)return false;
    clearTimeout(this.timer);clearInterval(this.ticker);this.busy=false;
    this.fixture=null;this.root.hidden=true;this.returnFocus?.focus?.({preventScroll:true});this.onClose?.();return true;
  };
  get game(){return this.rounds.get(this.fixture?.id);}
  primary=()=>{if(this.open&&!this.busy)this.panel.querySelector(".casino-primary:not(:disabled)")?.click();};
  button(parent,label,fn,{selected=false,disabled=false,klass="",key=label}={}){
    const b=element("button",klass,this.t(label));b.type="button";b.disabled=disabled;
    b.dataset.casinoKey=String(key);
    if(selected)b.setAttribute("aria-pressed","true");
    else if(klass.includes("casino-choice"))b.setAttribute("aria-pressed","false");
    b.addEventListener("click",fn);parent.append(b);return b;
  }
  choose(value){
    this.choices[this.fixture.kind]=value;this.render();
  }
  move(action,index){
    if(this.busy||!this.game||!casinoMove(this.game,this.bank,action,index))return;
    if(action==="hold"){this.render();return;}
    this.animate(action);
  }
  start(){
    if(this.busy||!this.game||!startCasinoRound(this.game,this.bank,this.stake,this.choices[this.fixture.kind]))return;
    this.animate("start");
  }
  animate(action){
    const g=this.game, ms=eventTimes[g.kind];
    this.busy=true;
    this.onEvent?.(this.fixture,{kind:g.kind,reels:g.reels,wheel:g.wheel,dice:g.dice,outcome:g.outcome,
      paid:g.paid,stake:g.stake,tier:g.kind==="slots"?slotResultTier(g):null,action,ms});
    this.render();
    if(g.kind==="slots"){
      const reels=[...this.panel.querySelectorAll(".casino-reel")],start=performance.now();
      this.ticker=setInterval(()=>{
        const elapsed=performance.now()-start;
        reels.forEach((r,i)=>{
          const stop=slotReelStop(ms,i);
          if(elapsed<stop&&motionPreference?.matches)return;
          const symbol=elapsed>=stop?g.reels[i]:SLOT_SYMBOLS[Math.floor(Math.random()*SLOT_SYMBOLS.length)];
          r.textContent=symbols[symbol];r.classList.toggle("settled",elapsed>stop);
        });
      },65);
    }
    this.timer=setTimeout(()=>{clearInterval(this.ticker);this.busy=false;if(this.open)this.render();},ms);
  }
  render(){
    const g=this.game;if(!g)return;
    const focusKey=document.activeElement?.dataset.casinoKey;
    const t=this.t,{fixture,busy}=this;
    this.panel.replaceChildren();
    this.panel.dataset.game=g.kind;
    this.panel.dataset.cabinet=fixture.variant??"";
    const head=element("header","casino-head");
    const title=element("div");title.append(element("div","casino-kicker","LUCKY TIDE • HIGH ROLLER CLUB"));
    const h=element("h2",null,g.kind==="slots"?slotCabinet(g.variant).title+" · "+t(CASINO_TITLES[g.kind]):t(CASINO_TITLES[g.kind]));h.id="casino-game-title";title.append(h);head.append(title);
    this.button(head,"×",this.close,{klass:"casino-close",key:"close"}).setAttribute("aria-label",t("Close"));
    this.panel.append(head);
    const meta=element("div","casino-meta");
    meta.append(element("strong",null,fmt(this.bank.chips)+" "+t("play chips")),
      element("small",null,t("Fictional chips only. No purchases, cash-out, or prizes.")));
    this.panel.append(meta);
    const scroll=element("div","casino-content");this.panel.append(scroll);
    const board=element("div","casino-board"+(busy?" casino-moving":""));scroll.append(board);
    this.drawBoard(board,g);
    const tier=!busy&&g.reels&&g.outcome?slotResultTier(g):null;
    const result=element("div","casino-result"+(!busy&&g.outcome?" casino-"+g.outcome:"")+
      (tier==="jackpot"||tier==="big"?" casino-featured-result":""));
    result.setAttribute("aria-live","polite");
    const bet=g.choice==null?null:(bets[g.choice]??String(g.choice));
    if(busy)result.textContent=t(g.kind==="slots"?"Reels spinning…":g.kind==="roulette"?"No more bets…":g.kind==="craps"?"Dice rolling…":"Dealing…");
    else if(g.outcome){
      const net=g.paid-g.stake;
      const label=tier==="jackpot"?"Jackpot":tier==="big"?"Big win":g.note;
      result.textContent=[bet?t(bet):null,label?t(label):null,net===0?t("Push"):(net>0?"+":"−")+fmt(Math.abs(net))+" "+t("play chips")].filter(Boolean).join(" · ");
    }else if(g.kind==="craps"&&g.point)result.textContent=t("Point")+": "+g.point+" · "+t(g.note);
    else result.textContent=t("Choose your play");
    scroll.append(result);
    if(g.phase!=="live"&&!busy){
      if(g.kind!=="slots"&&g.kind!=="blackjack"&&g.kind!=="poker")this.drawBets(scroll,g);
      const stakes=element("div","casino-select");stakes.setAttribute("aria-label",t("Stake"));scroll.append(stakes);
      for(const n of CASINO_STAKES)this.button(stakes,String(n),()=>{this.stake=n;this.render();},
        {selected:this.stake===n,disabled:n>this.bank.chips,klass:"casino-choice casino-chip",key:"stake"+n});
      if(this.bank.chips<CASINO_STAKES[0])this.button(stakes,"Refill free play chips",()=>{this.bank.chips=CASINO_PLAY_CHIPS;this.stake=20;this.render();});
    }
    const actions=element("footer","casino-actions");scroll.append(actions);
    if(busy)this.button(actions,"Please wait",()=>{},{disabled:true,klass:"casino-primary"});
    else if(g.phase==="live")this.liveActions(actions,g);
    else this.button(actions,g.kind==="slots"?"Pull lever":g.kind==="roulette"?"Spin wheel":g.kind==="craps"?"Roll dice":"Deal",
      ()=>this.start(),{klass:"casino-primary",key:"primary",disabled:this.stake>this.bank.chips});
    const rules=element("details","casino-rules");rules.append(element("summary",null,t("How to play")),element("p",null,t(modes[g.kind])));
    if(g.kind==="slots"){
      const pay=element("div","casino-pay");
      for(const key of SLOT_SYMBOLS)pay.append(element("span",null,symbols[key]+" "+t(symbolNames[key])+" ×"+slotCabinet(g.variant).pay[key]));
      rules.append(pay);
    }else if(g.kind==="craps")rules.append(element("p",null,t("Field pays on 2, 3, 4, 9, 10, 11 and 12; 2 and 12 pay double.")));
    scroll.append(rules);
    if(focusKey){
      const buttons=[...this.panel.querySelectorAll("button:not(:disabled)")];
      (buttons.find(b=>b.dataset.casinoKey===focusKey)??buttons.find(b=>b.classList.contains("casino-primary"))??buttons[0])?.focus({preventScroll:true});
    }
  }
  drawBoard(board,g){
    const t=this.t,busy=this.busy;
    if(g.kind==="slots"){
      const box=element("div","casino-reels");board.append(box);
      (busy?["cherry","bell","seven"]:g.reels??["cherry","bell","seven"]).forEach(s=>{
        const el=element("span","casino-reel",""+symbols[s]);el.dataset.symbol=s;el.setAttribute("aria-label",t(symbolNames[s]));
        box.append(el);
      });
      const stripe=element("div","casino-payline");box.append(stripe);
    }else if(g.kind==="roulette"){
      const wheel=element("div","casino-wheel");board.append(wheel);
      const colors=ROULETTE_WHEEL.map((n,i)=>{
        const a=i*100/37,b=(i+1)*100/37;
        return "var(--roulette-"+rouletteColor(n)+") "+a+"% "+b+"%";
      });
      wheel.style.background="conic-gradient("+colors.join(",")+")";
      if(!busy&&g.wheel!=null)wheel.style.transform="rotate("+(-(ROULETTE_WHEEL.indexOf(g.wheel)+.5)*360/37)+"deg)";
      const cover=element("b","casino-pocket "+(!busy&&g.wheel!=null?"casino-"+rouletteColor(g.wheel):""),busy||g.wheel==null?"—":String(g.wheel));
      board.append(element("div","casino-wheel-pointer","▼"),cover);
    }else if(g.kind==="craps"){
      const faces=element("div","casino-dice");board.append(faces);
      (busy?[1,3]:g.dice??[1,1]).forEach(d=>faces.append(element("span",null,dieFaces[d-1])));
      if(!busy&&g.dice)board.append(element("strong","casino-total",String(g.dice[0]+g.dice[1])));
    }else if(g.kind==="blackjack"){
      this.hand(board,"Dealer",g.dealer,busy||g.phase==="live"?"":blackjackValue(g.dealer).value,busy||g.phase==="live");
      const hands=g.hands.length?g.hands:[{cards:[]}];
      hands.forEach((h,i)=>this.hand(board,hands.length>1?t("Hand")+" "+(i+1):"You",h.cards,h.cards.length?blackjackValue(h.cards).value:"",false,null,
        g.phase==="live"&&i===g.active&&!busy,h.outcome));
    }else if(g.kind==="poker"){
      this.hand(board,"Dealer",g.dealer,!busy&&g.phase==="done"?t(pokerValue(g.dealer).name):"",g.phase!=="done"||busy);
      this.hand(board,"You",g.player,!busy&&g.player.length?t(pokerValue(g.player).name):"",false,
        g.phase==="live"&&!busy?g.hold:null);
      if(g.phase==="live"&&!busy)board.append(element("small","casino-hint",t("Tap cards to hold them, then draw.")));
    }else if(g.kind==="baccarat"){
      this.hand(board,"Player",g.player,!busy&&g.player.length?baccaratValue(g.player):"",busy);
      this.hand(board,"Banker",g.dealer,!busy&&g.dealer.length?baccaratValue(g.dealer):"",busy);
    }
  }
  hand(board,name,cards,total,hidden=false,hold=null,active=false,outcome=null){
    const row=element("div","casino-hand"+(active?" casino-active-hand":""));board.append(row);
    const info=[this.t(name),total===""?"":total,outcome?this.t({win:"Win",lose:"Loss",push:"Push"}[outcome]):""].filter(v=>v!=="").join(" · ");
    row.append(element("h3",null,info));
    const tray=element("div","casino-cards");row.append(tray);
    if(!cards.length){tray.append(element("span","casino-card casino-card-back","◇"));return;}
    cards.forEach((c,i)=>{
      const isBack=hidden&&(this.busy||this.game.kind!=="blackjack"||i>0);
      const label=isBack?"◇":cardLabel(c);
      const klass="casino-card"+(isBack?" casino-card-back":c.suit==="♥"||c.suit==="♦"?" casino-redcard":"");
      if(hold){
        const tile=this.button(tray,label,()=>this.move("hold",i),{selected:hold[i],klass:klass+" casino-choice",key:"hold"+i});
        tile.setAttribute("aria-label",this.t("Hold")+" "+label);
        if(hold[i])tile.append(element("small",null,this.t("Held")));
      }else tray.append(element("span",klass,label));
    });
  }
  drawBets(scroll,g){
    const wrap=element("div","casino-select");
    const choice=this.choices[g.kind];scroll.append(wrap);
    const opts=g.kind==="roulette"?["red","black","odd","even","low","high","first","second","third"]:
      g.kind==="baccarat"?["player","banker","tie"]:["pass","dont","field"];
    for(const key of opts)this.button(wrap,bets[key],()=>this.choose(key),
      {selected:choice===key,klass:"casino-choice casino-bet-"+key,key});
    if(g.kind!=="roulette")return;
    const numbers=element("div","casino-roulette-board");scroll.append(numbers);
    for(let n=0;n<=36;n++)this.button(numbers,String(n),()=>this.choose(n),{
      selected:choice===n,klass:"casino-choice casino-bet-"+rouletteColor(n),key:"num"+n});
  }
  liveActions(actions,g){
    if(g.kind==="blackjack"){
      const h=g.hands[g.active],canDouble=h.cards.length===2&&this.bank.chips>=h.bet;
      this.button(actions,"Hit",()=>this.move("hit"),{klass:"casino-primary",key:"primary"});
      this.button(actions,"Stand",()=>this.move("stand"));
      this.button(actions,"Double",()=>this.move("double"),{disabled:!canDouble});
      if(g.hands.length===1&&h.cards.length===2&&h.cards[0].rank===h.cards[1].rank)
        this.button(actions,"Split",()=>this.move("split"),{disabled:!canDouble});
    }else if(g.kind==="poker"){
      this.button(actions,"Draw",()=>this.move("draw"),{klass:"casino-primary",key:"primary"});
    }else if(g.kind==="craps")this.button(actions,"Roll again",()=>this.move("roll"),{klass:"casino-primary",key:"primary"});
  }
}
