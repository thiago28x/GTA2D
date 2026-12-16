import fs from "fs";
import { resolveGround, partsArea } from "./shared/ground-resolver.js";
for (const f of ["vice-key-1","rust-harbor-3"]) {
 const m=JSON.parse(fs.readFileSync(`data/island-maps/${f}.json`,"utf8"));
 const r=resolveGround(m);
 let invalid=0, valid=0;
 for (const [id,res] of r.carResults) { if(res.valid) valid++; else invalid++; }
 console.log(f, "owners",r.owners.length,"patches",r.patches.length,"carPads",r.carPads.length,"cars",r.carResults.size,"valid",valid,"invalid",invalid,"warn",r.diagnostics.filter(d=>d.type==="warning").length);
}
