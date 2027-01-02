import { COLLECTING_ITEMS } from "../../shared/collecting-items.js";
import { COLLECTION_CASH_DAILY_CAP } from "../../shared/collection-delivery.js";
import { ECONOMY_BALANCE_VERSION, vehicleRetailPrice, STREET_CASH_DAILY_CAP } from "../../shared/economy-balance.js";
// Read-only Map 1 economy projection. Amounts stay in their native units, not exchange rates.
// Never read player records, create wallets or call a checkout to build this report.
import workshopDefaults from "../../data/missions/story-workshop.json" with {type:"json"};
import { MISSIONS } from "../../shared/missions.js";
import { ALVAREZ_FARE } from "./mission-service.js";
import { materializeWorkshop, addCourierOvertime } from "../../shared/story-workshop.js";
import { DEALERSHIP_CATALOG, extractGaragesFromMap } from "../../shared/vehicle-ownership.js";
import { VEHICLE_SPECS } from "../../shared/vehicle-catalog.js";
import { listProperties } from "../../shared/property-catalog.js";
import { HOME_LISTINGS } from "../../shared/home-listings.js";
import { CARS, SLOTS, allowed } from "../../auto-shop/catalog.js";
import { heatCatalog } from "./heat-catalog.js";
import { publicSeasonalCars,publicShowroomCars } from "./seasonal-cars.js";
import { packs } from "./heat-payments.js";
import { DAILY_LOGIN_HEAT } from "../db/heat.js";
import { COMPANION_VENUES } from "../../shared/companions.js";
import { companionOrderCost } from "../../shared/room-companions.js";
import { INTERIOR_TYPES } from "../../shared/interiors.js";
import { STAND_MENUS, resolveMenu, shopForAnchor } from "../../shared/items-catalog.js";
import { MAKE_IT_RAIN_TIERS } from "../../shared/interior-service.js";
import { FOAM_PRICE } from "../../shared/sudden-foam.js";
import { RESPRAY_PAINTS } from "../../shared/respray-paints.js";
import { CRIME } from "../../shared/crime-levels.js";
import { GIVE_MAX, STAKE_MAX, STAKE_MIN_LEVEL } from "../../shared/player-interactions.js";
import { COLLECTIBLE_COUNT, COLLECTIBLE_REWARD, COLLECTIBLE_MILESTONES, PICKUP_TYPES, CASH_PICKUP_RANGE } from "../../shared/pickups.js";
import { CAPTURE_FINE_PER_STAR } from "../../shared/police.js";

const cashText = n => "$" + n.toLocaleString("en-US");
const count = n => n.toLocaleString("en-US",{maximumFractionDigits:2});

export function buildEconomyDashboard({map, workshop=workshopDefaults, housingEnabled=false, premiumEnabled=false, hasWallet=false}={}) {
  const rows=[], findings=[];
  const fare = MISSIONS[ALVAREZ_FARE];
  const base = fare.reward.cash;
  const add=(group,id,name,state,flow,amounts,note,source)=>rows.push({group,id,name,state,flow,...amounts,note,source});
  const sink=(g,i,n,s,a,d,src)=>add(g,i,n,s,"Cost",a,d,src);
  const income=(i,n,s,a,d,src)=>add("Income",i,n,s,"Earn",a,d,src);
  const properties=listProperties(map,"vice-key-1");
  for (const p of properties) {
    const state=p.storyOnly?"Story reward":housingEnabled&&(!p.heatPrice||premiumEnabled)?"Dev purchases":"Disabled";
    add("Homes · Map 1",p.id,p.name,state,p.storyOnly?"Grant":"Cost",p.storyOnly?{}:{cash:p.cashPrice,...(p.heatPrice?{heat:p.heatPrice}:{})},
      [p.modelId,p.capacity+" additional "+(p.storageKind==="outdoor"?"outdoor parking space":p.capacity===1?"garage bay":"garage bays"),
       p.storyOnly?"Earned through Pay Redban; never sold.":p.heatPrice?"Both currencies required; no exclusive bay bonus. Test-account restrictions apply.":"Private deed; capacity stacks."].join(" · "),"shared/property-catalog.js");
  }
  for (const h of HOME_LISTINGS) sink("Homes · model guide",h.id,h.name,"Reference",{cash:h.price},
    "Model asking value only; not an address or a checkout price. "+h.type,"shared/home-listings.js");
  for (const g of extractGaragesFromMap(map,{includeProperties:false})) sink("Garages",g.id,g.label,g.garage.buyable?"Gameplay":"Included",
    {cash:g.garage.buyable?g.garage.price:0},g.garage.capacity+" spaces · "+(g.garage.buyable?"Garage license":"Public parking"),"Map 1 garage configuration");
  for (const c of DEALERSHIP_CATALOG) sink("Cars · dealer",c.modelId,c.name,"Gameplay",{cash:c.price},
    "Retail is 10% of model appraisal (rounded). Requires an open bay. Model appraisal: "+(Number.isFinite(VEHICLE_SPECS[c.modelId]?.price)?cashText(VEHICLE_SPECS[c.modelId].price):"no cash price")+".","shared/vehicle-ownership.js");
  for (const [id,c] of Object.entries(VEHICLE_SPECS)) {
    const dealer=DEALERSHIP_CATALOG.find(x=>x.modelId===id);
    sink("Cars · model guide",id,c.name||id,"Reference",Number.isFinite(c.price)?{cash:c.price}:{},
      (dealer?"Dealer sticker: "+cashText(dealer.price)+". ":"Not sold by the cash dealer. ")+(c.price==null?"No cash model valuation. ":"")+c.category,"shared/vehicle-catalog.js");
    const futurePrice=vehicleRetailPrice(c.price);
    if(!dealer && futurePrice!==null) sink("Cars · future retail",id,c.name||id,"Projection",{cash:futurePrice},
      "Projected 10%-of-appraisal retail if this model becomes eligible. Not currently for sale; "+c.category,"shared/economy-balance.js");
  }
  for (const slot of SLOTS) for(const part of slot.options) {
    const id=slot.id+":"+part.id, heat=heatCatalog.get(id);
    const offered=DEALERSHIP_CATALOG.some(d=>{const c=CARS.find(v=>v.id===d.modelId);return c&&allowed(c,slot.id,part.id)});
    const state=heat?(hasWallet?"Wallet":"Wallet gated"):offered?"Gameplay":"Model gated";
    sink(heat?"HEAT · cosmetics":"Afterhours",id,part.label,state,heat?{heat}:{cash:part.price},
      slot.name+" · "+(heat?"Account unlock; not a free cash part.":!offered?"Requires a compatible car not sold at the cash dealer.":part.id==="stock"?"Factory option; no charge.":"New part price; reinstalling an owned option is free."),
      heat?"server/services/heat-catalog.js":"auto-shop/catalog.js");
  }
  for(const offer of publicSeasonalCars({storageReady:hasWallet})) sink("HEAT · seasonal cars",offer.id,offer.name,
    offer.available?"Limited edition":offer.unavailable==="SEASON_ENDED"?"Ended":"Unavailable",{heat:offer.heatPrice},
    "One permanent collectible per account, HEAT only. Offer ends "+offer.endsAt.slice(0,10)+" UTC; pending cars can be claimed later.","shared/seasonal-car-offers.js");
  for(const offer of publicShowroomCars({storageReady:hasWallet})) sink("HEAT · showroom cars",offer.id,offer.name,
    offer.available?"Permanent offer":"Unavailable",{heat:offer.heatPrice},
    "One HEAT-purchased copy per account, no expiry; normal cash dealership options remain separate. Pending cars can be assigned to a garage later.","shared/seasonal-car-offers.js");
  for(const pack of packs) sink("HEAT · packs","pack:"+pack.heat,count(pack.heat)+" HEAT pack",hasWallet?"Provider gated":"Wallet gated",
    {usdCents:pack.cents},"Grants "+count(pack.heat)+" HEAT. Requires configured checkout; never game cash.","server/services/heat-payments.js");
  income("heat:daily","Daily HEAT login",hasWallet?"Wallet":"Wallet gated",{heat:DAILY_LOGIN_HEAT},"Once per UTC day, not once per play session.","server/db/heat.js");
  income("heat:discord","Discord join HEAT",hasWallet?"Wallet":"Wallet gated",{heat:100},"One-time per game account and per Discord account; OAuth guilds.join verified.","server/db/discord-reward.js");

  const addMenu=(id,label,menu,source)=>{for (const [key,p] of Object.entries(menu)) if (Number.isFinite(p.price))
    sink("Shops & venues",id+":"+key,p.label,"Gameplay",{cash:p.price},label+" · per item; venue price after any menu override.",source);};
  for(const [id,v] of Object.entries(INTERIOR_TYPES)) addMenu("interior:"+id,v.label,v.transactions||{},"shared/interiors.js → shared/items-catalog.js");
  for(const [preset,id] of Object.entries(STAND_MENUS)) addMenu("stand:"+preset,shopForAnchor({presetKey:preset}).label,resolveMenu(id),"shared/items-catalog.js");
  for(const [itemId,item] of Object.entries(COLLECTING_ITEMS)) for(const offer of item.sinks??[]){
    if(offer.kind==="wardrobe")sink("Clothing",offer.id+":"+itemId,item.label,"Gameplay",{cash:offer.price},"Permanent wardrobe ownership at the outfitters.","shared/collecting-items.js");
    else if(offer.kind!=="recipe"&&offer.price>0)income("collection:"+offer.id+":"+itemId,item.label+" · "+offer.id,"Capped delivery",{cash:offer.price},"Per item delivered in person. Total collection cash capped at "+cashText(COLLECTION_CASH_DAILY_CAP)+"/UTC day.","shared/collecting-items.js");
  }
  const browseLabels = { boards:"Compare surfboards", colors:"Compare colors", day_off:"Plan a day off",
    snack:"Choose a snack", picnic:"Plan a picnic" };
  for(const v of Object.values(COMPANION_VENUES)) for(const id of v.items) {
    // Browsing is a free conversation choice, not a paid shop transaction.
    if(v.mode==="browse") {
      sink("Dates",v.key+":"+id,browseLabels[id]||id,"Included",{cash:0},v.name+" · Free browse activity; ordinary shop items are separate.","shared/date-venues.js → shared/room-companions.js");
      continue;
    }
    const p=INTERIOR_TYPES[v.type]?.transactions?.[id];
    if(!Number.isSafeInteger(p?.price)||p.price<=0) {
      findings.push({title:"Date menu item unavailable",text:v.name+" · "+id+" has no valid paid menu price."});
      continue;
    }
    sink("Dates",v.key+":"+id,p.label+" for two","Gameplay",{cash:companionOrderCost(p.price)},v.name+" · 2 × "+cashText(p.price)+" single-item menu price; no cash prize.","shared/room-companions.js → shared/interiors.js");
  }
  for(const p of RESPRAY_PAINTS) sink("Paint & services",p.id,p.name,"Gameplay",{cash:p.price},"Pay ’n’ Spray · "+p.tier+"; offers depend on story/car.","shared/respray-paints.js");
  sink("Paint & services","foam","Sudden Foam repair / wash","Gameplay",{cash:FOAM_PRICE},"One combined repair and wash at the service point.","shared/sudden-foam.js");
  for(const t of MAKE_IT_RAIN_TIERS) sink("Paint & services","rain:"+t.minCombo,"Make it rain: "+t.label,"Gameplay",{cash:t.cost},"Per action starting at combo "+t.minCombo+".","shared/interior-service.js");

  const trackedMissions=addCourierOvertime(materializeWorkshop(workshop, { enabledOnly: true }));
  for(const m of [...trackedMissions,fare]) {
    const cash=m.reward.cash, debt=m.reward.debtCash||0, late=m.steps.findLast(s=>s.modifiers?.latePayoutPercent!=null)?.modifiers.latePayoutPercent;
    income(m.id,m.title,m===fare?"Repeatable":"First clear",{cash},"Gross successful payout. "+(debt?"Settlement costs "+cashText(debt)+" (net "+cashText(cash-debt)+"). ":"")
      +(late!=null?"Late payout "+cashText(Math.floor(cash*late/100))+". ":"")+(m===fare?"After taxi unlock; timeout fails this fare.":"Does not pay again on replay."),
      m===fare?"data/missions/contracts.json":"Story workshop → shared/story-workshop.js");
    if(debt)sink("Story costs",m.id+":debt",m.title+" · debt settlement","First clear",{cash:debt},"Debited with this mission’s gross award; not a separate charge for the story trailer.","Story workshop reward.debtCash");
    for(const step of m.steps) for(const o of step.options||[]) if(o.route?.bonusCash)
      income(m.id+":"+step.id+":"+o.id,m.title+" · "+o.id,"Conditional",{cash:o.route.bonusCash},"Optional route bonus, in addition to the base award.","Story workshop route.bonusCash");
  }
  income("pickup:cash","Street cash pickup","Repeatable",{cash:CASH_PICKUP_RANGE.min},"Range "+cashText(CASH_PICKUP_RANGE.min)+"–"+cashText(CASH_PICKUP_RANGE.max)+" by location; "+PICKUP_TYPES.money.respawnMs/60000+" min respawn; "+cashText(STREET_CASH_DAILY_CAP)+" per account per rolling 24 hours across regions. Amount column shows minimum.","shared/pickups.js");
  income("collectible","Hidden collectible","First clear",{cash:COLLECTIBLE_REWARD},"Per unique collectible; milestone bonus below stacks.","shared/pickups.js");
  for(const [n,reward] of Object.entries(COLLECTIBLE_MILESTONES))
    income("collectible:"+n,n+" collectibles · bonus",+n<=COLLECTIBLE_COUNT?"First clear":"Cross-map",{cash:reward},COLLECTIBLE_COUNT+" collectibles per map at most; counted across unique IDs.","shared/pickups.js");
  income("level","Crime level-up · multiplier","First clear",{cash:CRIME.levelUpCashPerLevel},"Per new level number (e.g. level 2 pays "+cashText(2*CRIME.levelUpCashPerLevel)+"); not per crime. Wanted heat is not HEAT currency.","shared/crime-levels.js");
  sink("Other cash flows","capture","Capture fine · per wanted star","Conditional",{cash:CAPTURE_FINE_PER_STAR},"Per star when captured; capped at available wallet cash.","shared/police.js");
  for(const [id,name,max] of [["gift","Give cash · limit",GIVE_MAX],["challenge","Race / duel stake · limit",STAKE_MAX]])
    add("Other cash flows",id,name,id==="gift"?"Disabled":"Variable","Transfer",{cash:max},id==="gift"?"Direct cash gifts are disabled.":"Maximum per player; both must be level "+STAKE_MIN_LEVEL+" for cash stakes. Free challenges are always available. Funded escrow is not job income.","shared/player-interactions.js");

  const starter=properties.filter(p=>!p.storyOnly&&!p.heatPrice).sort((a,b)=>a.cashPrice-b.cashPrice)[0];
  const ecu=SLOTS.find(s=>s.id==="engine").options.find(x=>x.id==="street");
  const turbo=SLOTS.find(s=>s.id==="turbo").options.find(x=>x.id==="street");
  findings.push({title:"Entry performance now fits the housing ladder",text:ecu.label+" "+cashText(ecu.price)+" ("+count(ecu.price/base)+" fares), "+turbo.label+" "+cashText(turbo.price)+" ("+count(turbo.price/base)+" fares). Street brakes cost "+cashText(SLOTS.find(s=>s.id==="brakes").options.find(p=>p.id==="street").price)+". Sport and race tiers remain larger, permanent cash sinks."});
  if(starter) findings.push({title:"Starter home pacing",text:starter.name+" costs "+cashText(starter.cashPrice)+" = "+count(starter.cashPrice/base)+" gross fares ("+Math.ceil(starter.cashPrice/base)+" whole fares from zero). A 4–6 session target needs "+cashText(Math.ceil(starter.cashPrice/6))+"–"+cashText(Math.ceil(starter.cashPrice/4))+" net saved per session. Measure actual savings after spending."});
  const cheapest=Math.min(...heatCatalog.values()),small=packs.reduce((a,b)=>a.heat<b.heat?a:b);
  if(small.heat<cheapest)findings.push({title:"Smallest HEAT pack doesn’t unlock a cosmetic alone",text:count(small.heat)+" HEAT vs a "+count(cheapest)+" HEAT minimum. Show the gap before checkout; "+Math.ceil((cheapest-small.heat)/DAILY_LOGIN_HEAT)+" daily claims bridge it without another purchase."});
  else findings.push({title:"HEAT starter pack buys a complete unlock",text:count(small.heat)+" HEAT covers the entry Vice Flamingo decal. Larger cosmetic and housing costs remain earnable via login claims; no pack prices changed."});
  findings.push({title:"One scalable car-price rule",text:"Dealer sticker prices derive from 10% of the editable Cars 3D appraisals. A $1M model projects to $100k, without making entry cars unattainable. Future retail rows are projections, never sale listings."});
  findings.push({title:"Control MMO inflation with actual cash flow",text:"Seven-day ledger totals separate new gameplay cash, destroyed cash and player transfers. Street pickup cash is capped at "+cashText(STREET_CASH_DAILY_CAP)+" per account per rolling 24 hours; paid HEAT never creates cash."});
  return {balanceVersion:ECONOMY_BALANCE_VERSION,region:"Vice Key · Map 1",fareCash:base,fareName:fare.title,dailyHeat:DAILY_LOGIN_HEAT,rows,findings};
}
