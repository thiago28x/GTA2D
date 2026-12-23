#!/usr/bin/env node
// Offline-only static fixture for matched HTTP/1 or HTTP/2 startup benchmarks.
// The real production-mode server is scripts/serve-game-load-qa.mjs.
import { createServer } from "node:http";
import { createSecureServer } from "node:http2";
import { readFileSync, statSync } from "node:fs";
import { extname, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { parseArgs } from "node:util";
import { useGameBundle } from "../server/game-bundle.js";
const {values:o}=parseArgs({options:{
  root:{type:"string",default:process.cwd()},port:{type:"string",default:"8183"},version:{type:"string",default:"qa"},
  "bundle-dir":{type:"string"},"edge-cache":{type:"boolean"},"tls-key":{type:"string"},"tls-cert":{type:"string"},
}});
if (!!o["tls-key"] !== !!o["tls-cert"] || !/^[a-z0-9-]+$/i.test(o.version))throw Error("Provide both TLS files and a valid version");
const root=resolve(o.root),prefix="/game-ui/"+o.version;
const bundles=o["bundle-dir"]?resolve(o["bundle-dir"]):null;
const mime={".html":"text/html",".js":"application/javascript",".mjs":"application/javascript",".json":"application/json",".css":"text/css",".png":"image/png",".webp":"image/webp",".mp3":"audio/mpeg",".m4a":"audio/mp4",".svg":"image/svg+xml"};
const cache=new Map();
const dirs=new Set(["assets","buildings3d","cars3d","css","data","game3d","shared","npcs3d","auto-shop"]);
function handler(req,res){
  if(!["GET","HEAD"].includes(req.method)){res.writeHead(405);return res.end()}
  let path;
  try{path=decodeURIComponent(new URL(req.url,"http://localhost").pathname)}catch{res.writeHead(400);return res.end()}
  if(path==="/version"){res.writeHead(200,{"Content-Type":"application/json"});return res.end(JSON.stringify({commit:o.version,release:"v1"}))}
  const versioned=path.startsWith(prefix+"/");
  if(versioned)path=path.slice(prefix.length);
  path=path.replace(/^\/customs\//,"/auto-shop/");
  const parts=path.slice(1).split("/");
  if(parts.some(p=>!p||p.startsWith(".")||p.includes("\\")||p.includes("\0"))||
    !((parts.length===1&&["game.html","attribution.js"].includes(parts[0]))||(parts.length>1&&dirs.has(parts[0])))){
    res.writeHead(404);return res.end();
  }
  const isBundle=!!bundles&&/^\/game3d\/bundle\/[a-z0-9.-]+\.js$/i.test(path);
  const file=isBundle?resolve(bundles,parts.at(-1)):resolve(root,"."+path);
  if(!mime[extname(file)]){res.writeHead(404);return res.end()}
  try{
    let c=cache.get(file);
    if(!c){
      let body=readFileSync(file),type=mime[extname(file)];
      if(path==="/game.html"){
        let html=body.toString().replace(/(["'])(?:\/v4\/|\.\/)?(game3d|shared|css)\//g,(_,q,d)=>q+prefix+"/"+d+"/")
          .replace('"/auto-shop/": "/customs/"','"/auto-shop/": "/customs/", "'+prefix+'/auto-shop/": "'+prefix+'/customs/"');
        if(bundles)html=useGameBundle(html,prefix);
        body=Buffer.from(html);
      }
      const compressed=/^(text|application)\//.test(type)&&body.length>=1024?gzipSync(body):null;
      c={body,type,compressed,etag:'"'+statSync(file).mtimeMs+'-'+body.length+'"'};
      cache.set(file,c);
    }
    const headers={"Content-Type":c.type,"Cache-Control":path==="/game.html"?"no-store":isBundle?"public, max-age=31536000, immutable":o["edge-cache"]&&versioned&&/\.(js|css|webp|png)$/.test(path)?"public, max-age=14400":"public, no-cache","ETag":c.etag,"Vary":"Accept-Encoding"};
    if(req.headers["if-none-match"]===c.etag){res.writeHead(304,headers);return res.end()}
    const zip=c.compressed&&req.headers["accept-encoding"]?.includes("gzip"),data=zip?c.compressed:c.body;
    if(zip)headers["Content-Encoding"]="gzip";
    headers["Content-Length"]=data.length;res.writeHead(200,headers);res.end(req.method==="HEAD"?null:data);
  }catch{res.writeHead(404);res.end()}
}
const server=o["tls-key"]?createSecureServer({key:readFileSync(o["tls-key"]),cert:readFileSync(o["tls-cert"]),allowHTTP1:true},handler):createServer(handler);
server.listen(Number(o.port),"127.0.0.1",()=>console.log("Offline QA fixture:",(o["tls-key"]?"https":"http")+"://127.0.0.1:"+o.port+"/game.html?offline=1"));
