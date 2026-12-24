// Production changelog, newest first. Shown on the admin page (Changelog tab).
// On every production deploy, add an entry at the top: bump the version to
// match deploy/release-number.txt, use the deploy date, and describe what
// players/admins actually got in that release in one or two plain sentences.
export const CHANGELOG = [
  { version: "v24", date: "2026-12-24", description: "Discord join reward: join the Turbo Vice Discord server from the showroom HEAT section and get 100 free HEAT, once per account." },
  { version: "v21", date: "2026-12-23", description: "Load speed: cold world startup roughly halved with split release bundles and sparse terrain sampling. My Homes pill and home icons on the map, bigger pulsing player chevron, contacts saving fix." },
  { version: "v20", date: "2026-12-22", description: "Street dialogue stays close and is dismissible, NPC and player chat routed through world speech bubbles, road chevrons extended along the driving route, animated pool water on High graphics, hotel ground pad no longer collides with cars." },
  { version: "v19", date: "2026-12-22", description: "Lobby fix: deduped REGIONS import so auto-join matches production." },
  { version: "v18", date: "2026-12-22", description: "Tank added (turret, cannon, crush, armor, wanted level, tracks). Companion rides for every night worker, economy balance pass closing cash exploits, color palettes for all boats, jump/UI/weapon sounds, new landing page." },
  { version: "v17", date: "2026-12-22", description: "Complete Italian language option." },
  { version: "v16", date: "2026-12-22", description: "Companion pickups are forgiving and explain car refusals, Countash seats fit companions, navigation turn chevrons laid flat with upcoming-intersection preview." },
  { version: "v15", date: "2026-12-22", description: "Mobile fixes: narrower NPC dialogue box, no landscape prompt, better orientation handling, HUD ghost rectangle removed, weapons hidden during dialogue." },
  { version: "v14", date: "2026-12-22", description: "Mobile joystick fix." },
  { version: "v13", date: "2026-12-22", description: "Dockside Drop opening reworked with Redban intro and warehouse loading. Vice Key companions, rides and playable dates. Bike color palettes, jump to get unstuck." },
  { version: "v12", date: "2026-12-22", description: "Cars modal toggles (P/M, click-outside/Esc, back arrow) and Prices mode, playable diner and bar dates defined, debugger removed for normal players." },
  { version: "v11", date: "2026-12-21", description: "Brazilian Portuguese and Spanish localization across gameplay UI, NPC dialogue, entry/friend/setup/payment screens and Afterhours Customs." },
  { version: "v10", date: "2026-12-21", description: "Night worker NPCs: beckon, car-class rejects, pacing, ambient lines and dawn walk-off. NPC pilots go overboard on boat takeovers, pink sedan renamed Junkerolla, driving path chevrons." },
  { version: "v9", date: "2026-12-21", description: "Production game module graph versioned by running commit, so players always load the exact deployed build." },
  { version: "v8", date: "2026-12-21", description: "Day-and-night patio dancers at Salty Parrot, varied bar patron dance routines, bike wheelies, stoppies and exhaust launch smoke." },
  { version: "v7", date: "2026-12-21", description: "Car speed tuning, performance slider changes persist to the vehicle catalog, adaptive quality controls for mobile, city rendering performance batching." },
  { version: "v6", date: "2026-12-20", description: "Admin tools stay visible with persistent, revocable sign-ins." },
  { version: "v5", date: "2026-12-20", description: "Management controls shared with verified production administrators." },
  { version: "v4", date: "2026-12-20", description: "Admin script URL versioned by running release." },
  { version: "v3", date: "2026-12-20", description: "Island availability controls for the verified production admin." },
  { version: "v2", date: "2026-12-20", description: "Production player moderation with verified Google admin sessions." },
  { version: "v1", date: "2026-12-20", description: "First production release. Versioned assets alongside a read-only public admin status page." },
];
