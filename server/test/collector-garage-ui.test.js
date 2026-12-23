import {expect,test} from "bun:test";
import {readCollectorHint} from "../../game3d/collector-garage-ui.js";
test("collector navigation hints are short-lived, only known car identities, and never trust a garage",()=>{
  const now=Date.parse("2026-12-24T00:00:00Z"),data=new Map();
  const storage={getItem:key=>data.get(key)};
  const key="tv-seasonal-delivery:player-A";
  const write=value=>data.set(key,JSON.stringify(value));
  expect(readCollectorHint(storage,key,now)).toBeNull();
  write({sku:"xmas-countash-noel",at:now,garageId:"forged"});
  expect(readCollectorHint(storage,key,now)).toEqual({sku:"xmas-countash-noel",at:now});
  expect(readCollectorHint(storage,"tv-seasonal-delivery:player-B",now)).toBeNull();
  write({sku:"redHatchback",at:now});expect(readCollectorHint(storage,key,now)).toEqual({sku:"redHatchback",at:now});
  for(const bad of [{sku:"xmas-velvet-kiss",at:now},{sku:"xmas-countash-noel",at:now-8*86400_000},{sku:"xmas-countash-noel",at:now+60_001},{sku:"xmas-countash-noel",at:"wrong"}]){
    write(bad);expect(readCollectorHint(storage,key,now)).toBeNull();
  }
  data.set(key,"broken");expect(readCollectorHint(storage,key,now)).toBeNull();
});
