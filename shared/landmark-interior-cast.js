import {canPlayerMoveTo} from "./player-physics.js";
import {LANDMARK_COPY} from "./landmark-copy.js";
import {homePropSpec} from "./home-prop-catalog.js";
import {fixtureSeat} from "./furniture-seating.js";
import {interiorFloorHeight,pointInsideFloorOutline} from "./interior-floor-profile.js";

const actorColors=[
  "garota_cidade","downtown_exec","barista_girl","postman_al","night_clubber",
  "afro_groove","retro_rocker","artist_bob","jason_coastal","sailor_girl","beach_aunt","heavy_tourist",
];
const locals=["Ari","Nel","Dee","Nico","Fran","Sol","Lola","Inez","Rafi","Tess","Angie","Max",
  "Luz","Marcos","Rei","Ina","Dante","Lena","Rui","Nick","Marin","Paz","Jo","Santi","Gia","Zora"];
const greeting=n=>LANDMARK_COPY[n][0];
const work=(name,preset,role,kinds,first)=>({name,preset,role,kinds,lines:[greeting(first),greeting(first+1)]});
export const LANDMARK_CAST_PLANS=Object.freeze({
  badInfluence:{count:22,looks:["landmark_neon_dancer","landmark_neon_satin","night_clubber","fishnet_clubber","y2k_party","rave_girl","goth_baddie","neon_club","miami_glam","casino_sapphire_beads","diva_noite","biker_babe"],
    preferred:["dance","dance","chat","dance","sip","watch","dance","chat","walk","sip"],staff:[
      work("Nova","landmark_dj_night","DJ",["dj"],0),work("Jules","landmark_club_host","Bartender",["pour","serve"],0),
      work("Arielle","landmark_rose_barmaid","Staff",["clean","serve","queue"],0)]},
  velvetHour:{count:19,looks:["landmark_velvet_guest","landmark_jade_guest","casino_dress_velvet_emerald","casino_dress_deco_gold","diva_noite","landmark_matinee_guest","miami_glam","modelo_fashion"],
    preferred:["sip","dance","chat","watch","sip","dance","chat","watch","walk"],staff:[
      work("Marlowe","landmark_rose_barmaid","Bartender",["pour","serve"],2),work("Cleo","landmark_jazz_band","Musician",["playMusic"],2),
      work("Ellis","landmark_rose_barmaid","Staff",["serve","queue","clean"],2),work("Bette","landmark_velvet_guest","Musician",["playMusic"],2),work("Ames","casino_ivory_dinner","Musician",["playMusic"],2)]},
  matineeVice:{count:22,looks:["landmark_matinee_guest","jason_coastal","retro_rocker","artist_bob","downtown_exec","postman_al","barista_girl","landmark_cinema_staff"],
    preferred:["watch","watch","eat","queue","watch","chat","walk","watch","eat"],staff:[
      work("Ivy","landmark_cinema_usher","Usher",["serve","watch","queue"],4),work("Bruno","landmark_cinema_staff","Projectionist",["clean","watch","serve"],4),
      work("Bea","landmark_cinema_usher","Staff",["serve","queue","clean"],4)]},
  deepEndAquarium:{count:30,looks:["landmark_tank_visitor","landmark_marine_guide","beach_aunt","hiker_sam","sailor_girl","resort_sunhat","heavy_tourist","barista_girl"],
    preferred:["viewTank","point","viewTank","read","walk","chat","viewTank","queue","watch"],staff:[
      work("Coral","landmark_aquarist","Aquarist",["point","viewTank","clean","serve"],6),
      work("Reef","landmark_marine_guide","Guide",["point","watch","serve","read"],6),
      work("Mina","landmark_aquarist","Staff",["serve","queue","clean"],6),
      work("Neri","landmark_shark_guide","Shark Guide",["point","read","viewTank"],14)]},
  tidalWaveMall:{count:36,looks:["landmark_tank_visitor","landmark_marine_guide","beach_aunt","hiker_sam","sailor_girl","resort_sunhat","heavy_tourist","barista_girl"],
    preferred:["viewTank","read","walk","queue","sip","point","chat","eat","viewTank","watch","walk"],staff:[
      work("Marina","landmark_aquarist","Aquarist",["point","viewTank","clean","serve"],6),
      work("Rio","landmark_marine_guide","Guide",["point","watch","serve","read"],6),
      work("Juni","barista_girl","Staff",["serve","queue"],6),
      work("Kai","landmark_shark_guide","Shark Guide",["point","read","viewTank"],14),
      work("Tess","landmark_aquarist","Staff",["serve","queue"],6),
      work("Luca","landmark_marea_barista","Staff",["serve","queue"],6),
      work("Sol","barista_girl","Staff",["serve","queue"],6)]},
  clubMarea:{count:17,looks:["landmark_marea_dancer","landmark_neon_satin","garota_cidade","orchid_tide","miami_glam","midnight_marina","mango_cabana","neon_club","pool_party_diva","y2k_party"],
    preferred:["domino","sip","dance","domino","chat","sip","watch","walk","domino"],staff:[
      work("Yoli","landmark_marea_barista","Barista",["serve","pour"],8),
      work("Mateo","landmark_jazz_band","Musician",["playMusic"],8),
      work("Rafa Reyes","landmark_marea_sax","Saxophonist",["playSax"],16),
      work("Celia","landmark_marea_barista","Staff",["serve","clean","queue"],8),work("Luiz","landmark_marea_regular","Musician",["playMusic"],8)]},
  splitDecisionLanes:{count:21,looks:["landmark_lane_bowler","landmark_retro_bowler","heavy_tourist","retro_rocker","landmark_lane_host","barista_girl","artist_bob","jason_coastal"],
    preferred:["bowl","watch","bowl","arcade","eat","chat","bowl","queue","walk","watch"],staff:[
      work("Mack","landmark_lane_host","Attendant",["serve","clean","watch"],10),
      work("Toni","landmark_lane_host","Staff",["serve","queue","clean"],10)]},
  santaPalomaChapel:{count:11,looks:["landmark_chapel_visitor","landmark_chapel_gardener","beach_aunt","postman_al","downtown_exec","landmark_matinee_guest"],
    preferred:["pray","candle","read","kneel","pray","walk","watch","read"],staff:[
      work("Father Tomas","landmark_chapel_clergy","Clergy",["pray","serve","read","watch"],12),
      work("Lina","landmark_chapel_gardener","Staff",["clean","candle","serve"],12)]},
});

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const spotCache=new WeakMap();
const stanceMargin=.243;
export const isLandmarkActorType=type=>Object.hasOwn(LANDMARK_CAST_PLANS,type);
export function landmarkWalkable(room,point,r=stanceMargin){
  const w=room.cinemaPrivacy?.wing,hw=room.width*.5,hd=room.depth*.5;
  const left=w&&point.z>w.z1+r&&point.z<w.z2-r?w.x1:-hw;
  const front=room.cinemaPrivacy?.screenWall??-hd;
  return point.x>left+r&&point.x<hw-r&&point.z>front+r&&point.z<hd-r&&
    pointInsideFloorOutline(room.floorOutline,point.x,point.z)&&
    canPlayerMoveTo(point.x,point.z,room.colliders,[],r,0,{interior:true,elevY:0});
}

// Resolve fixture-space authored marks into real sit, stand and path contacts.
// The chair center can be collidable: the unobstructed approach is different.
export function landmarkSpots(room){
  if(spotCache.has(room))return spotCache.get(room);
  const marks=[];
  const risers=room.props.filter(p=>p.type==="nightBandStage"||p.type==="chapelSanctuarySteps").map(homePropSpec);
  const supportHeight=({x,z})=>risers.reduce((height,p)=>{
    const dx=x-p.x,dz=z-p.z,a=p.heading??0,c=Math.cos(a),s=Math.sin(a);
    return Math.abs(dx*c-dz*s)<p.w/2&&Math.abs(dx*s+dz*c)<p.d/2
      ?Math.max(height,(p.y??0)+p.h):height;
  },interiorFloorHeight(room.floorProfile,x,z));
  const seating=room.props.filter(p=>p.type==="nightCafeChair").map(homePropSpec);
  for(const [fixture,raw] of room.props.entries()){
    for(const [i,s] of (raw.spots??[]).entries()){
      if(typeof s.kind!=="string")continue;
      const a=raw.heading??0, c=Math.cos(a), n=Math.sin(a);
      const local=(x=0,z=0)=>({x:raw.x+x*c+z*n,z:raw.z+z*c-x*n});
      const position=local(s.x,s.z),heading=a+(s.heading??0);
      const rise=Number(s.elevY??supportHeight(position));
      let fit=null;
      if(s.seat){
        fit=fixtureSeat(homePropSpec(raw),s.x,s.z,s.heading);
        // Musicians and the sacristy reader have distinct work and chair
        // props. Fit to the chair without changing their work attachment.
        if(!fit){
          const chair=seating.find(p=>distance(p,position)<.34);
          if(chair){
            const angle=chair.heading??0;
            const dz=(position.x-chair.x)*Math.sin(angle)+(position.z-chair.z)*Math.cos(angle);
            fit=fixtureSeat(chair,0,dz,heading-angle);
          }
        }
        fit??={height:Number(s.seat),edge:.19};
      }
      const seat=fit?.height??0;
      let approach=s.approach?local(s.approach.x,s.approach.z):position;
      if(!s.approach&&seat){
        const nx=Math.sin(heading),nz=Math.cos(heading);
        for(const [d,side] of [[.58,0],[.81,0],[1.06,0],[.55,-.46],[.55,.46],[.13,-.66],[.13,.66],[-.60,0]]){
          const p={x:position.x+nx*d+nz*side,z:position.z+nz*d-nx*side};
          if(landmarkWalkable(room,p)){approach=p;break;}
        }
      }
      if(!landmarkWalkable(room,approach)||(!seat&&!landmarkWalkable(room,position)))continue;
      if(distance(approach,room.spawn)<1.75||distance(position,room.exit)<1.42)continue;
      marks.push({id:fixture+":"+i,fixture,fixtureType:raw.type,position,approach,heading,seat,rise,fit,
        kind:s.kind,role:s.role??null,focus:s.focus?local(s.focus.x,s.focus.z):null});
    }
  }
  // A handful of non-seated circulation destinations help connect exhibits
  // and lounges without filling the major player route with idle NPCs.
  for(const [i,region] of room.regions.entries()){
    for(const [dx,dz] of [[.80,1.14],[-.72,.86],[.71,-.85],[-.86,-.794]]){
      const a={x:region.x+dx,z:region.z+dz};
      if(distance(a,room.spawn)<3||marks.some(p=>distance(p.approach,a)<.63)||!landmarkWalkable(room,a))continue;
      marks.push({id:"region:"+i,fixture:-1,position:a,approach:a,heading:Math.atan2(-dx,-dz),seat:0,
        rise:interiorFloorHeight(room.floorProfile,a.x,a.z),kind:"walk",role:null,focus:null});break;
    }
  }
  spotCache.set(room,marks);
  return marks;
}

function prefIndex(kinds,kind){
  const i=kinds.indexOf(kind);
  return i<0?12:i;
}
// Nightlife uses a wide variety of the existing adult party/evening
// presets without changing the normal street roster or the crew.
const lateVenueLooks=Object.freeze({
  badInfluence:["landmark_neon_dancer","landmark_neon_satin","fishnet_clubber","goth_baddie","y2k_party","rave_girl","neon_club","night_clubber","miami_glam","diva_noite"],
  velvetHour:["landmark_velvet_guest","landmark_jade_guest","casino_dress_velvet_emerald","casino_dress_velvet_ruby","casino_dress_deco_gold","casino_dress_wrap_amethyst","modelo_fashion","diva_noite","miami_glam"],
  clubMarea:["landmark_marea_dancer","landmark_neon_satin","miami_glam","orchid_tide","midnight_marina","y2k_party","neon_club","mango_cabana"],
});
export function landmarkGuestCast(type,room,{night=false}={}){
  const roster=LANDMARK_CAST_PLANS[type];
  if(!roster)return [];
  const marks=landmarkSpots(room), taken=[], actors=[];
  const free=p=>!taken.some(q=>q.id===p.id||distance(q.position,p.position)<.51);
  const namedRole=(p,r)=>p.role&&p.role.toLowerCase()===r.toLowerCase();
  for(const staff of roster.staff){
    const choice=marks.filter(p=>free(p)&&(namedRole(p,staff.role)||!p.role&&staff.kinds.includes(p.kind)))
      .sort((a,b)=>(Number(namedRole(b,staff.role))-Number(namedRole(a,staff.role)))||prefIndex(staff.kinds,a.kind)-prefIndex(staff.kinds,b.kind))[0];
    if(!choice)continue;
    taken.push(choice);
    actors.push({id:type+"/crew/"+staff.name,name:staff.name,presetId:staff.preset,
      role:staff.role,lines:staff.lines,vendor:false,landmarkGuest:true,landmarkStaff:true,
      landmarkSpot:choice.id,routine:choice.kind,seat:choice.seat,...choice.position,heading:choice.heading,elevY:choice.rise});
  }
  const prospects=marks.filter(s=>!s.role);
  const amount=Math.min(Math.round(prospects.length*.69),roster.count);
  // Keep each venue character distinctive: use every eligible look before repeating.
  const nightlife=lateVenueLooks[type];
  const party=night?nightlife:null;
  const lookPool=[...new Set([...(party??[]),...roster.looks,...(nightlife?[]:actorColors)])];
  const guestLooks=new Map();
  for(let i=0;i<amount;i++){
    const wish=roster.preferred[i%roster.preferred.length];
    const options=prospects.filter(free).sort((a,b)=>
      Number(b.kind===wish)-Number(a.kind===wish)||
      taken.filter(q=>q.fixture===a.fixture).length-taken.filter(q=>q.fixture===b.fixture).length);
    const pick=options[0];
    if(!pick)break;
    taken.push(pick);
    const preferred=roster.looks[i%roster.looks.length];
    // Avoid a cluster of identical generic extras without removing any look.
    const cost=id=>{
      const count=guestLooks.get(id)??0;
      const nearby=actors.reduce((n,a)=>n+(a.presetId===id?Math.max(0,1-distance(a,pick.position)/6):0),0);
      return count*12+nearby*3+(id===preferred?0:roster.looks.includes(id)?0.35:0.7);
    };
    // Two of every three late-night guest positions use evening looks;
    // the remaining guests still come from the venue's curated roster.
    const pool=party&&i%3!==2?party:lookPool;
    const presetId=pool.reduce((best,id)=>cost(id)<cost(best)?id:best,pool[0]);
    guestLooks.set(presetId,(guestLooks.get(presetId)??0)+1);
    actors.push({id:type+"/guest/"+i,name:locals[(i+type.length)%locals.length],presetId,
      role:"Guest",vendor:false,landmarkGuest:true,ambientOnly:true,landmarkSpot:pick.id,preferred:wish,
      routine:pick.kind,seat:pick.seat,...pick.position,heading:pick.heading,elevY:pick.rise});
  }
  return actors;
}
