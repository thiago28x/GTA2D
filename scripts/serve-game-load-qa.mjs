#!/usr/bin/env bun
// Local, disposable production-mode game server. It never connects to a real
// database or payment/AI provider. Use bun --no-env-file to avoid loading .env.
import { resolve } from "node:path";
import { parseArgs } from "node:util";
const {values: o} = parseArgs({ options: {
  root:{type:"string",default:resolve(import.meta.dir,"..")},port:{type:"string",default:"5189"},
  native:{type:"boolean"},help:{type:"boolean"},
} });
if (o.help) {
  console.log("bun --no-env-file scripts/serve-game-load-qa.mjs [--root checkout] [--port 5189] [--native]");
  process.exit(0);
}
// Disable optional services even if someone exported their credentials before
// starting QA; do not read, log, or forward the values.
for (const key of Object.keys(process.env)) {
  if (/^(DATABASE_URL$|STRIPE_|OPENROUTER_|WAIFU_|VAPID_|AWS_|SES_|GOOGLE_CLIENT_ID$|META_PIXEL_ID$)/.test(key)) delete process.env[key];
}
const {createGameServer} = await import(resolve(o.root,"server/index.js"));
const game = await createGameServer({
  host:"127.0.0.1", port:Number(o.port), serveStatic:true, devMode:false,
  databaseUrl:"", apiUrl:"", trustProxy:false, liveViceKeyStory:false,
  googleClientId:"", metaPixelId:"", gameBundle:!o.native,
});
console.log("Isolated QA:",game.url+"/game.html?offline=1");
for(const signal of ["SIGINT","SIGTERM"])process.on(signal,async()=>{await game.stop();process.exit(0)});
