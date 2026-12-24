import { expect, test } from "bun:test";
import { landHeight, sculptHeightCap } from "../../shared/island-math.js";
import { prepareGameBundle, serveGameBundle, useGameBundle, writeGameBundleSnapshot } from "../game-bundle.js";
import { createStaticRoutes } from "../http/static-routes.js";
import { resolve } from "node:path";
import { mkdtemp, symlink, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
const root = resolve(import.meta.dir, "../..");

const square = (x,z,r) => [[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]];
test("sparse height fast path preserves sculpting, holes, islets, and flat zones", () => {
  const terrain = { polygon: square(0,0,50), holes: [square(20,0,5)], islets: [[square(100,0,20)]],
    heightEdits: { "0,0": 8, "1,0": -4, "10,0": 9, "50,0": 6, "30,0": 9 } };
  const map = { terrain };
  expect(landHeight(0,0,map)).toBe(8);
  expect(landHeight(1,0,map)).toBe(2); // interpolated opposite-sign edits
  expect(landHeight(2,0,map)).toBe(0);
  expect(landHeight(20,0,map)).toBe(0); // water hole
  expect(landHeight(60,0,map)).toBe(0); // open water
  expect(landHeight(100,0,map)).toBe(Math.min(6,sculptHeightCap(100,0,terrain)));
  expect(landHeight(-25,-25,map)).toBe(0);
  terrain.flattenZones=[{bounds:[-5,-5,5,5],height:5,feather:2}];
  expect(landHeight(2,0,map)).toBe(1); // negative edit cuts a nonflat base
  expect(landHeight(0,0,map)).toBe(13);
  expect(landHeight(60,0,map)).toBe(0);
  terrain.flattenZones=[];
  terrain.heightEdits={ "0,0": 3 };
  expect(landHeight(0,0,map)).toBe(3); // editor replaces height grid on undo/brush
});

test("release bundle is split, fingerprinted, compressed, and cacheable", async () => {
  const bundle=await prepareGameBundle(root);
  expect(bundle.directory).toMatch(/^bundle-[0-9a-f]{24}$/);
  expect(bundle.assets.size).toBeLessThan(40);
  for(const name of ["page-entry.js","bootstrap.js","main.js","solo.js"])expect(bundle.assets.has(name)).toBe(true);
  const html=await Bun.file(resolve(root,"game.html")).text();
  const rewritten=useGameBundle(html,"/game-ui/test",bundle.directory);
  expect(rewritten).toContain('window.__GAME_BUNDLE_BASE__ = "/game-ui/test/game3d/'+bundle.directory+'/"');
  expect(rewritten).toContain('src="/game-ui/test/game3d/'+bundle.directory+'/page-entry.js"');
  expect(bundle.assets.get("page-entry.js").body.length).toBeLessThan(32768);
  expect(rewritten).toContain('navigator.maxTouchPoints > 0'); // no engine preload in shell
  expect(rewritten).toContain('entries = ["bootstrap.js", "main.js"]');
  const asset=bundle.assets.get("main.js");
  expect(asset.br.length).toBeLessThan(asset.body.length);
  expect(asset.body.toString()).toContain("Third-party licenses");
  expect(rewritten).not.toContain("GAME_LOAD_PRELOAD_START");
  expect(brotliDecompressSync(asset.br).equals(asset.body)).toBe(true);
  expect(gunzipSync(asset.gzip).equals(asset.body)).toBe(true);
  const url="http://localhost/game-ui/test/game3d/"+bundle.directory+"/main.js";
  const br=serveGameBundle(new Request(url,{headers:{"Accept-Encoding":"gzip, br"}}),asset);
  expect(br.headers.get("content-encoding")).toBe("br");
  expect(br.headers.get("cache-control")).toContain("immutable");
  expect(br.headers.get("vary")).toBe("Accept-Encoding");
  const gzip=serveGameBundle(new Request(url,{headers:{"Accept-Encoding":"br;q=0, gzip"}}),asset);
  expect(gzip.headers.get("content-encoding")).toBe("gzip");
  const identity=serveGameBundle(new Request(url,{headers:{"Accept-Encoding":"br;q=0,gzip;q=0"}}),asset);
  expect(identity.headers.get("content-encoding")).toBeNull();
  const head=serveGameBundle(new Request(url,{method:"HEAD"}),asset);
  expect(await head.text()).toBe("");
  expect(Number(head.headers.get("content-length"))).toBe(asset.body.length);
  const cached=serveGameBundle(new Request(url,{headers:{"If-None-Match":asset.etag}}),asset);
  expect(cached.status).toBe(304);
  expect(await cached.text()).toBe("");
});


test("sealed release requests select the exact retained bundle, never a newer graph", async () => {
  const current="a".repeat(40), previous="b".repeat(40), unknown="c".repeat(40);
  const bundle=await prepareGameBundle(root);
  const older={directory:"bundle-retained-test",assets:new Map([["old.js",{
    body:Buffer.from("old release"),etag:'W/"old-test"',
  }]])};
  const serve=createStaticRoutes({
    root, config:{}, activeVersion:{commit:current}, gameAssetRoot:"/game-ui/"+current,
    releaseAssets:{current:root,roots:new Map([[current,root],[previous,root]])},
    gameBundles:new Map([[current,bundle],[previous,older]]),
    isDirectLocalRequest:()=>false, resolvePublicOrigin:()=>"",
  });
  const fetchAsset=(sha,path,method="GET")=>{
    const url=new URL("http://localhost/game-ui/"+sha+"/game3d/"+path);
    return serve(new Request(url,{method}),url,{});
  };
  const active=await fetchAsset(current,bundle.directory+"/page-entry.js");
  expect(active.status).toBe(200);
  expect(active.headers.get("cache-control")).toContain("immutable");
  expect(await (await fetchAsset(previous,older.directory+"/old.js")).text()).toBe("old release");
  expect((await fetchAsset(previous,bundle.directory+"/page-entry.js")).status).toBe(404);
  expect((await fetchAsset(current,older.directory+"/old.js")).status).toBe(404);
  expect((await fetchAsset(unknown,bundle.directory+"/page-entry.js")).status).toBe(404);
  expect((await fetchAsset(previous,older.directory+"/old.js","POST")).status).toBe(405);
});


test("bundle bytes and relative asset paths are identical through a symlinked snapshot root", async () => {
  const tmp=await mkdtemp(resolve(tmpdir(),"tv-bundle-root-"));
  const alias=resolve(tmp,"alias");
  try {
    await symlink(root,alias,"dir");
    const [canonical,linked]=await Promise.all([prepareGameBundle(root),prepareGameBundle(alias)]);
    expect(linked.directory).toBe(canonical.directory);
    expect(linked.assets.size).toBe(canonical.assets.size);
    for(const [name,asset] of canonical.assets) expect(linked.assets.get(name).body.equals(asset.body)).toBe(true);
  } finally {
    await rm(tmp,{recursive:true,force:true});
  }
});


test("staged bundle can restore identical bytes without a source tree or compiler", async () => {
  const tmp=await mkdtemp(resolve(tmpdir(),"tv-staged-bundle-"));
  const corrupt=await mkdtemp(resolve(tmpdir(),"tv-corrupt-bundle-"));
  try {
    const original=await prepareGameBundle(root);
    await writeGameBundleSnapshot(tmp,original);
    expect(await Bun.file(resolve(tmp,"game3d","main.js")).exists()).toBe(false);
    const restored=await prepareGameBundle(tmp);
    expect(restored.directory).toBe(original.directory);
    for(const [name,asset] of original.assets) expect(restored.assets.get(name).body.equals(asset.body)).toBe(true);
    await writeGameBundleSnapshot(corrupt,original);
    await writeFile(resolve(corrupt,"game3d",original.directory,"main.js"),"tampered");
    await expect(prepareGameBundle(corrupt)).rejects.toThrow("digest mismatch");
  } finally {
    await rm(tmp,{recursive:true,force:true});
    await rm(corrupt,{recursive:true,force:true});
  }
});
