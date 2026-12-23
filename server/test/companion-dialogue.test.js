import {expect,test} from "bun:test";
import {COMPANION_LINES,pickCompanionLine} from "../../shared/companion-copy.js";
import {DATE_CONTEXT_BANKS,contextualDateBank} from "../../shared/date-context-copy.js";
import {EXTRA_PERSONA_BANKS} from "../../shared/date-persona-extra.js";

const rng=()=>.45;
const generic="companion:civilian:vice-key-1:resident";
test("date dialogue resolves grounded semantic variations without altering return cues",()=>{
  const banks=new Map();
  for(const [cue,field,values] of [
    ["board","reunion",["ride","coffee","meal","sip","toast","dance","browse"]],
    ["ordered","servingKind",["coffee","donut","fish","meal","shake","rum","beer","cooler"]],
    ["date_browse","browse",["boards","colors","day_off","snack","picnic"]],
    ["social_perform","gesture",["robot","guitar","flex","victory","bow","tantrum","clap","facepalm","shrug","sass"]],
    ["meal","servingKind",["donut","meal","fish"]],
    ["chat","servingKind",["beer","shake"]],
  ]){
    for(const value of values){
      const details={[field]:value};
      const kind=contextualDateBank(cue,details);
      expect(DATE_CONTEXT_BANKS[kind]?.length).toBeGreaterThan(1);
      const line=pickCompanionLine(generic,cue,banks,rng,"quiet",details);
      expect(line).toContain("/"+kind+"/");
      expect(COMPANION_LINES[line]).toHaveLength(4);
    }
  }
  expect(pickCompanionLine("companion:kandy","board",banks,rng,"quiet")).toStartWith("companion:kandy/board/");
  expect(pickCompanionLine("companion:peaches","board",banks,rng,"carnival",{reunion:"unknown"})).toStartWith("companion:peaches/board/");
  expect(pickCompanionLine(generic,"social_wave",banks,rng,"quiet",{gesture:"wave"})).toContain("/social_wave/");
  expect(pickCompanionLine(generic,"ordered_favorite",banks,rng,"quiet",{servingKind:"coffee"})).toStartWith("style:quiet/ordered_favorite/");
});

test("each personality has multiple real variants per discovered preference and bounded no-repeat bags",()=>{
  const bags=new Map();
  for(const id of Object.keys(EXTRA_PERSONA_BANKS)){
    for(const cue of ["party_chat","awkward","discover_food","discover_pastime","discover_spot"]){
      const a=pickCompanionLine(generic,cue,bags,rng,id);
      const b=pickCompanionLine(generic,cue,bags,rng,id);
      const c=pickCompanionLine(generic,cue,bags,rng,id);
      expect(a).toStartWith("style:"+id+"/"+cue+"/");
      expect(a).not.toBe(b);
      expect(b).not.toBe(c);
      expect(COMPANION_LINES[a].every(line=>line.length>0 && line.length<=140)).toBe(true);
    }
  }
  for(let n=0;n<250;n++)pickCompanionLine(generic+n,"board",bags,rng,"quiet",{reunion:"dance"});
  expect(bags.size).toBe(128);
  const fixed=new Map();
  const line=()=>pickCompanionLine(generic,"board",fixed,rng,"quiet",{reunion:"ride"});
  const shuffled=[line(),line(),line()];
  expect(new Set(shuffled).size).toBe(3);
  expect(shuffled[2]).not.toBe(line());
});
