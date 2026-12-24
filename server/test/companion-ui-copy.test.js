import {expect,test} from "bun:test";
import {companionActionLabel,companionText,COMPANION_UI_COPY} from "../../game3d/companion-ui.js";
import {partyInteractionTree} from "../../game3d/interaction-tree.js";
import {createPartyHud} from "../../game3d/party-hud.js";
import {COMPANION_VENUES,dateIsFood,dateServingKind} from "../../shared/date-venues.js";
import {DATE_SOCIAL_ACTIONS,DATE_TOPICS} from "../../shared/date-social.js";
import {DISCOVERY_TOPICS} from "../../shared/companion-journal.js";
import {INTERIOR_TYPES} from "../../shared/interiors.js";
import {COMPANION_LINES} from "../../shared/companion-copy.js";

test("steady party HUD frames skip rebuilds; locale, visibility and seat state still refresh",()=>{
  const old=globalThis.document;
  let rebuilt=0,copied=0,lang="en";
  function element(){
    return {hidden:false,children:[],style:{},setAttribute(){},addEventListener(){},
      append(...next){this.children.push(...next);},
      replaceChildren(){rebuilt++;this.children=[];},
    };
  }
  globalThis.document={createElement:element};
  try{
    const root=element();
    const label=key=>{copied++;return companionText(key,lang);};
    const hud=createPartyHud(root,{label,choiceLabel:key=>label("party_"+key),onAction:()=>false});
    const snapshot=Object.freeze([{id:"isla",name:"Isla",status:"following",actions:[{id:"party_talk"}]}]);
    hud.update(snapshot,true);
    const initial=rebuilt,baseCalls=copied;
    for(let frame=0;frame<100;frame++)hud.update(snapshot,true);
    expect(rebuilt).toBe(initial);
    expect(copied-baseCalls).toBe(100); // Only the cheap locale check.
    lang="es";
    hud.update(snapshot,true);
    const status=()=>root.children[0].children[1].children[1].textContent;
    expect(status()).toBe("Siguiendo");
    const seated=Object.freeze([{...snapshot[0],status:"at_table",actions:[{id:"party_end_date"}]}]);
    hud.update(seated,true);
    expect(status()).toBe("En su mesa");
    hud.update(seated,false);expect(root.hidden).toBe(true);
    hud.update(seated,true);expect(root.hidden).toBe(false);
    expect(status()).toBe("En su mesa");
  }finally{
    if(old===undefined)delete globalThis.document;
    else globalThis.document=old;
  }
});

const langs=["en","pt","es","it"];
const visible=s=>typeof s==="string" && s.length>0 && !/[{}\uFFFD]/.test(s);
test("all real date orders, activity paths, journal topics and venue labels render in four languages",()=>{
  for(const [key,labels] of Object.entries(COMPANION_UI_COPY)){
    expect(labels).toHaveLength(4);
    for(const lang of langs)expect(companionText(key,lang).trim().length).toBeGreaterThan(0);
  }
  for(const line of Object.values(COMPANION_LINES)) {
    expect(line).toHaveLength(4);
    expect(line.every(s=>typeof s==="string" && s.length>0 && !s.includes("\uFFFD"))).toBe(true);
  }
  for(const lang of langs){
    for(const venue of Object.values(COMPANION_VENUES)){
      expect(visible(companionText("party_"+venue.key,lang))).toBe(true);
      for(const key of ["date","meet"])expect(visible(companionActionLabel({action:key,value:venue.key},null,lang))).toBe(true);
      for(const id of venue.items){
        if(venue.mode==="browse"){
          expect(visible(companionActionLabel({action:"browse",value:id},null,lang))).toBe(true);
          continue;
        }
        const item=INTERIOR_TYPES[venue.type].transactions[id],kind=dateServingKind(venue.key,id);
        const action=companionActionLabel({action:"order",value:id},{...item,price:item.price*2,preferred:true},lang);
        expect(visible(action)).toBe(true);
        expect(action.includes("$"+item.price*2)).toBe(true);
        const activity=dateIsFood(kind)?"meal":kind==="coffee"?"coffee":"sip";
        expect(visible(companionActionLabel({action:"activity",value:activity},null,lang))).toBe(true);
      }
    }
    for(const value of DATE_TOPICS)expect(visible(companionActionLabel({action:"talk",value},null,lang))).toBe(true);
    const label=key=>companionText(key,lang);
    const menu=partyInteractionTree([{id:"party_activity",choices:Object.keys(COMPANION_VENUES)},
      {id:"party_discover",choices:[...DISCOVERY_TOPICS]},{id:"party_activity_here"},
      {id:"party_social",choices:Object.keys(DATE_SOCIAL_ACTIONS)},{id:"party_end_date"},{id:"party_leave"}],
      label,id=>label("party_"+id));
    const check=nodes=>{for(const n of nodes){expect(visible(n.label)).toBe(true);if(n.children)check(n.children);}};
    check(menu);
  }
});
