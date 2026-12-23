import { test, expect } from "bun:test";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createGameServer } from "../index.js";
import { createLegacyDevServer } from "../../dev-server.ts";
import { createRegionMapLoader } from "../world/map-loader.js";
import { islandMapContentRevision } from "../world/map-writer.js";
import { EditorMapAuthoring, EditorMapSourceChanged, editorMapAuthoringText } from "../../game3d/editor-map-authoring.js";
import { EditorMapSession } from "../../game3d/editor-map-session.js";
import { createDefaultIslandMap } from "../../shared/island-map-schema.js";
import { EDITOR_MAP_REVISION_HEADER, editorMapSavePath } from "../../shared/editor-map-wire.js";

const regionId = "vice-key-1", route = editorMapSavePath(regionId);
const fixture = new URL("../../data/island-maps/vice-key-1.json", import.meta.url);
const synthetic = id => createDefaultIslandMap(id);
const revision = letter => letter.repeat(64);
function folder() {
  const mapsDir = mkdtempSync(join(tmpdir(), "editor-map-revision-"));
  const file = join(mapsDir, regionId + ".json");
  copyFileSync(fixture, file);
  return { file, mapsDir, source: createRegionMapLoader({mapsDir, warn: () => {}}),
    close: () => rmSync(mapsDir, { recursive: true, force: true }) };
}
async function runServer(legacy,source) {
  if (legacy) {
    const server = createLegacyDevServer({ port: 0, hostname: "127.0.0.1", mapSource: source, reload: {} });
    return { url: server.url.origin, close: () => server.stop(true) };
  }
  const server = await createGameServer({ host: "127.0.0.1", port: 0, databaseUrl: "", mapSource: source,
    liveViceKeyStory: false, devMode: true, trustProxy: false, trafficCount: 0, googleClientId: "", adminEmails: [],
    localDev: { checkout: { branch: "revision-fixture" }, reload: { inject: html => html } } });
  return { url: server.url, close: () => server.stop() };
}
for (const legacy of [false,true]) test(
  `${legacy?"legacy":"normal"} local server: two tabs cannot silently overwrite; newest revision, guard and corrupt recovery`, async() => {
    const f = folder();
    let server;
    try {
      server = await runServer(legacy, f.source);
      const request = (path,init) => fetch(server.url + path,init);
      const a = new EditorMapAuthoring({request}), b = new EditorMapAuthoring({request});
      const [sa,sb] = await Promise.all([a.read(regionId),b.read(regionId)]);
      expect(sa.revision).toBe(islandMapContentRevision(readFileSync(f.file)));
      expect(sa.revision).toBe(sb.revision);
      expect(sa.map.name).toBe(sb.map.name);
      a.commitRead(regionId,sa);b.commitRead(regionId,sb);
      const results = await Promise.allSettled([a.write(regionId,JSON.stringify({...sa.map,name:"Tab A"})),
        b.write(regionId,JSON.stringify({...sb.map,name:"Tab B"}))]);
      const [winner, loser] = results[0].status==="fulfilled" ? [0,1] : [1,0];
      const writer = [a,b][winner], blocked = [a,b][loser];
      expect(results[winner].status).toBe("fulfilled");
      expect(results[loser].reason).toBeInstanceOf(EditorMapSourceChanged);
      expect(blocked.blocked(regionId)).toBe(true);
      const bytes = readFileSync(f.file);
      expect(results[winner].value.revision).toBe(islandMapContentRevision(bytes));
      expect(JSON.parse(bytes).name).toBe(winner===0?"Tab A":"Tab B");
      await expect(blocked.write(regionId,JSON.stringify({...sb.map,name:"No overwrite"}))).rejects.toBeInstanceOf(EditorMapSourceChanged);
      expect(readFileSync(f.file).equals(bytes)).toBe(true);
      const after = await writer.write(regionId,JSON.stringify({...sa.map,name:"Own next revision"}));
      expect(after.revision).toBe(islandMapContentRevision(readFileSync(f.file)));

      const external = readFileSync(f.file,"utf8")+" ";
      writeFileSync(f.file,external);
      await expect(writer.write(regionId,JSON.stringify({...sa.map,name:"External change"}))).rejects.toBeInstanceOf(EditorMapSourceChanged);
      expect(readFileSync(f.file,"utf8")).toBe(external);
      const reloaded = await writer.read(regionId);writer.commitRead(regionId,reloaded);
      expect(writer.blocked(regionId)).toBe(false);
      expect(writer.canAutoSave(regionId)).toBe(false); // recovery always requires an explicit save

      expect((await request(route,{headers:{origin:"https://not-the-editor.invalid"}})).status).toBe(403);
      expect((await request(route,{headers:{"x-forwarded-for":"127.0.0.1"}})).status).toBe(403);
      const good = readFileSync(f.file,"utf8");
      writeFileSync(f.file,"{broken");
      expect((await request(route)).status).toBe(422);
      await expect(writer.write(regionId,good)).rejects.toBeInstanceOf(EditorMapSourceChanged);
      expect(readFileSync(f.file,"utf8")).toBe("{broken");
      const repair = await request(route,{method:"PUT",headers:{"Content-Type":"application/json"},body:good});
      expect(repair.status,await repair.clone().text()).toBe(200); // old programmatic repair
      const repaired = await writer.read(regionId);writer.commitRead(regionId,repaired);
      expect(repaired.map.name).toBe("Own next revision");
      expect(writer.blocked(regionId)).toBe(false);
      expect(writer.canAutoSave(regionId)).toBe(false);
      writer.finishManualSave(regionId);
      expect(writer.canAutoSave(regionId)).toBe(true);
    } finally { await server?.close(); f.close(); }
  }, 18000,
);

test("queued same-tab writes use the acknowledged revision and superseded reads never unlock another island", async() => {
  const other="mangrove-bay-2", session=new EditorMapSession(), received=[];
  let releaseA, releaseFirst;
  const aRead = new Promise(resolve=>{releaseA=resolve;});
  const firstReply = new Promise(resolve=>{releaseFirst=resolve;});
  const client = new EditorMapAuthoring({
    request: async(path,init) => {
      if(init?.method!=="PUT") {
        if(path===route) return aRead;
        return Response.json({ok:true,map:synthetic(other),revision:revision("b")});
      }
      received.push([path,init.headers[EDITOR_MAP_REVISION_HEADER],init.body]);
      if(received.length===1) return firstReply;
      return Response.json({ok:true,revision:revision("d")});
    },
  });
  const load=id=>{
    let source;
    return session.load(id,async key=>(source=await client.read(key)).map,map=>{client.commitRead(id,source);return map;});
  };
  const firstLoad=load(regionId);
  const next=await load(other);
  releaseA(Response.json({ok:true,map:synthetic(regionId),revision:revision("a")}));
  expect(await firstLoad).toBeNull();
  expect(next.regionId).toBe(other);
  const write1=session.save(other,()=>client.write(other,"first"));
  const write2=session.save(other,()=>client.write(other,"second"));
  await Promise.resolve();
  expect(received).toEqual([[editorMapSavePath(other),revision("b"),"first"]]);
  releaseFirst(Response.json({ok:true,revision:revision("c")}));
  await Promise.all([write1.promise,write2.promise]);
  expect(received.at(-1)).toEqual([editorMapSavePath(other),revision("c"),"second"]);
});

test("an ambiguous guarded receipt blocks automatic overwrite; old and read-only hosts keep strict loading", async () => {
  const replies=[new Response("not found",{status:404}),Response.json({ok:true,revision:revision("e")}),Response.json({ok:true})];
  const read = async(id,{strict})=>{expect(strict).toBe(true);return synthetic(id);};
  const c=new EditorMapAuthoring({request:async()=>replies.shift(),readMap:read});
  const legacy=await c.read(regionId);
  expect(legacy.revision).toBe(null);c.commitRead(regionId,legacy);
  const {revision:baseline}=await c.write(regionId,"older");
  expect(baseline).toBe(revision("e"));
  await expect(c.write(regionId,"newer")).rejects.toBeInstanceOf(EditorMapSourceChanged);
  const preview=await c.read(regionId,{readOnly:true});
  expect(preview.map.regionId).toBe(regionId);
  for(const lang of ["pt","es","it"]) expect(editorMapAuthoringText("Map file changed on disk",lang)).not.toBe("Map file changed on disk");
});

test("late conflict after switching islands preserves the outgoing accepted edit without overwriting an older unresolved draft",async()=>{
  const other="mangrove-bay-2";
  let failWrite;
  const failed=new Promise(resolve=>{failWrite=resolve;});
  const sent=[], conflicts=[], ordinary=[], client=new EditorMapAuthoring({
    request:async(path,init)=>{
      sent.push([path,init.body]);
      return failed;
    },
  });
  const store={write:(id,json)=>ordinary.push([id,json]),writeConflict:(id,json)=>conflicts.push([id,json])};
  const session=new EditorMapSession(),open=id=>session.load(id,async()=>synthetic(id),map=>{
    client.commitRead(id,{map,revision:revision("a")});return map;
  });
  await open(regionId);
  client.noteAccepted(regionId,"Vice R1");
  const write=session.save(regionId,async()=>{
    try { return await client.write(regionId,"Vice R1"); }
    catch(error){client.preserveConflict(regionId,"Vice R1",store);throw error;}
  });
  client.noteAccepted(regionId,"Vice R2 outgoing");
  await open(other);
  client.noteAccepted(other,"Mangrove edit");
  failWrite(Response.json({ok:false,code:"map_source_changed"},{status:409}));
  await expect(write.promise).rejects.toBeInstanceOf(EditorMapSourceChanged);
  expect(sent).toEqual([[route,"Vice R1"]]);
  expect(conflicts).toEqual([[regionId,"Vice R2 outgoing"]]);
  expect(client.latestAccepted(other)).toBe("Mangrove edit");
  client.setRecoveryPending(regionId,true);
  await open(regionId);
  expect(client.canAutoSave(regionId)).toBe(false);
  client.noteAccepted(regionId,"New disk edit alongside unresolved recovery");
  client.preserveConflict(regionId,"Earlier payload",store);
  expect(conflicts).toEqual([[regionId,"Vice R2 outgoing"]]);
  expect(ordinary).toEqual([[regionId,"New disk edit alongside unresolved recovery"]]);
  client.setRecoveryPending(regionId,false);
  client.noteAccepted(regionId,"Recovered conflict, then edited");
  client.preserveConflict(regionId,"Earlier payload",store);
  expect(conflicts.at(-1)).toEqual([regionId,"Recovered conflict, then edited"]);
});

test("after restoring the conflict, re-open still exposes distinct ordinary work, including blocked storage",async()=>{
  const {chooseOrdinaryRecoveryDraft}=await import("../../game3d/editor-map-authoring.js");
  const base=synthetic(regionId), conflict={...base,name:"conflict R1"}, ordinary={...base,name:"fresh edit R2"};
  const client=new EditorMapAuthoring(), file=JSON.stringify(base);
  client.preserveOrdinary(regionId,JSON.stringify(ordinary));
  client.noteAccepted(regionId,JSON.stringify(conflict)); // accepted restore is not ordinary work
  expect(chooseOrdinaryRecoveryDraft(file,conflict,client.latestAccepted(regionId),client.ordinaryDraft(regionId),null)).toEqual(ordinary);
  expect(chooseOrdinaryRecoveryDraft(file,conflict,client.latestAccepted(regionId),null,ordinary)).toEqual(ordinary);
  expect(chooseOrdinaryRecoveryDraft(file,conflict,"invalid text",file,conflict)).toBeNull();
  expect(client.ordinaryDraft("mangrove-bay-2")).toBeNull();
  client.discardAccepted(regionId);
  expect(client.ordinaryDraft(regionId)).toBeNull();
});
