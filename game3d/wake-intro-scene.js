
import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { buildNpc } from "../npcs3d/builders.js";
import { getNpc } from "../shared/npc-registry.js";
import { portraitElement } from "./npc-ui.js";
import { WAKE_INTRO_CUES, WAKE_INTRO_END, WAKE_INTRO_VOICE_EN, WAKE_VERSION, wakeText } from "../shared/wake-up-broke.js";
import { viceKeyText } from "./vice-key-mission-i18n.js";
import { WAKE_CRASH_AT, WAKE_SEAT_SIDE, wakeCrashStage, wakeLuanaLoop } from "./wake-crash-stage.js";

const END = WAKE_INTRO_END;
const EXIT_START = 3.12;
const EXIT_END = 4.42;
const ease = (t) => THREE.MathUtils.smoothstep(t, 0, 1);
const addressCue = WAKE_INTRO_CUES.findIndex(([, , key]) => key === "wake.intro.travis.jake");
const addressAt = WAKE_INTRO_CUES[addressCue][0];
const addressEnd = WAKE_INTRO_CUES[addressCue + 1][0];
const look = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const turnToward = (from, to, amount) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

export function createWakeIntro({ replayable = false, renderer, layout, map, actors, playerGroup, getPlayerLook, ground, profileId, impactSfx, brakeSfx, audioReady, clearInput }) {
  const wrapper = document.createElement("section");
  wrapper.className = "wake-intro";
  wrapper.hidden = true;
  wrapper.setAttribute("aria-label", "Wake Up Broke opening cutscene");
  const top = document.createElement("div");
  top.className = "wake-intro-title";
  top.textContent = "VICE KEY / WAKE UP BROKE";
  const subtitle = document.createElement("div");
  subtitle.className = "wake-intro-subtitle";
  subtitle.hidden = true;
  subtitle.setAttribute("aria-live", "polite");
  const portraits = new Map();
  for (const [, id] of WAKE_INTRO_CUES) {
    if (portraits.has(id)) continue;
    const card = getNpc(id) ?? { name: id };
    const slot = document.createElement("div");
    slot.className = "wake-intro-portrait";
    slot.hidden = true;
    slot.setAttribute("aria-hidden", "true");
    const portrait = portraitElement(card);
    if (portrait.tagName === "IMG") portrait.loading = "eager";
    slot.append(portrait);
    subtitle.append(slot);
    portraits.set(id, slot);
  }
  let visiblePortrait = null;
  const copy = document.createElement("div");
  copy.className = "wake-intro-copy";
  const speaker = document.createElement("strong");
  const line = document.createElement("span");
  const skip = document.createElement("button");
  skip.type = "button";
  skip.textContent = viceKeyText(wakeText("wake.intro.skip"));
  copy.append(speaker, line);
  subtitle.append(copy);
  // Browsers keep audio locked until a click/keypress, and this scene
  // autoplays on load: hold the timeline behind a start prompt so the
  // screech, crash and voices are actually audible.
  const startPrompt = document.createElement("button");
  startPrompt.type = "button";
  startPrompt.className = "wake-intro-start";
  startPrompt.textContent = "▶ Click to start";
  startPrompt.hidden = true;
  wrapper.append(top, skip, startPrompt, subtitle);
  document.body.append(wrapper);

  const stage = wakeCrashStage(map, layout.crash);
  const travisMark = stage.point(-.3, 2.15);
  // Stand on the driver's side, behind Travis as he faces Luana. Offset
  // along the stopped car so the two silhouettes do not overlap on camera.
  const playerMark = stage.point(.55, 4.1);
  let playerActor = null;
  const rig = new THREE.Group();
  rig.name = "Wake Up Broke / Corsa hits Travis's trailer";
  const car = buildCar("corsaWind", { forwardAxis: "z", color: "#299890" });
  rig.add(car.group);
  const position = (group, { x, z }, y = 0) => group.position.set(x, ground(x, z) + y, z);
  const smokeGeo = new THREE.IcosahedronGeometry(.42, 0);
  const smokeColors = ["#b0a59a", "#786762", "#615755"];
  const puffs = Array.from({ length: 14 }, (_, i) => {
    const particle = new THREE.Mesh(smokeGeo, new THREE.MeshLambertMaterial({
      color: smokeColors[i % smokeColors.length], transparent: true, opacity: 0, depthWrite: false, flatShading: true,
    }));
    rig.add(particle);
    return particle;
  });
  const people = ["travis-philips", "luana-caminos"].map((id, i) => {
    const actor = actors.find((n) => n.npcId === id);
    const model = buildNpc(actor?.presetId ?? (i ? "luana_caminos" : "travis_philips"));
    model.group.visible = false;
    rig.add(model.group);
    model.group.name = i ? "Luana / passenger door" : "Travis / driver door";
    return { id, model, side: WAKE_SEAT_SIDE[id] };
  });
  rig.visible = false;
  renderer.scene.add(rig);

  // Keep a finished skip locally while the server acknowledges it. A refresh
  // during an unfinished cutscene still allows the scene to play.
  const seenKey = "tv-wake-corsa-intro:" + WAKE_VERSION + ":" + profileId;
  let seen = false;
  try { seen = sessionStorage.getItem(seenKey) === "1"; } catch {}
  let playing = false, waiting = false, gestureAt = 0, startedAt = 0, lastCue = -2, didImpact = false, didBrake = false, oldMode = null, hadHiddenHud = false, wasPlayerVisible = true;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // English voice lines for the crash intro, preloaded so each cue starts
  // with its subtitle. A blocked autoplay just leaves the subtitles.
  const voices = WAKE_INTRO_CUES.map(([, , key]) => {
    const voice = WAKE_INTRO_VOICE_EN[key];
    if (!voice) return null;
    const audio = new Audio(new URL(`../assets/voice/wake-intro/en/${voice.file}`, import.meta.url).href);
    audio.preload = "auto";
    return audio;
  });
  function stopVoices() {
    for (const audio of voices) {
      if (!audio) continue;
      audio.pause();
      audio.currentTime = 0;
    }
  }

  function finish(remember = true) {
    if (!playing) return;
    playing = false;
    waiting = false;
    startPrompt.hidden = true;
    stopVoices();
    seen = true;
    if (remember) try { sessionStorage.setItem(seenKey, "1"); } catch {}
    wrapper.hidden = true;
    if (playerGroup) playerGroup.visible = wasPlayerVisible;
    if (playerActor) {
      rig.remove(playerActor.group);
      playerActor.dispose();
      playerActor = null;
    }
    document.body.classList.remove("wake-cinematic");
    if (!hadHiddenHud) document.body.classList.remove("game-ui-hidden");
    if (oldMode && renderer.mode !== oldMode) renderer.setMode(oldMode);
    clearInput();
    // The cinematic car is not a live road obstacle or a change to the map.
    rig.visible = false;
    if (!replayable) {
      renderer.scene.remove(rig);
      car.dispose?.();
      for (const { model } of people) model.dispose();
      smokeGeo.dispose();
      for (const particle of puffs) particle.material.dispose();
    }
  }
  function skipWaiting() {
    waiting = false;
    seen = true;
    try { sessionStorage.setItem(seenKey, "1"); } catch {}
    wrapper.hidden = true;
    startPrompt.hidden = true;
  }
  skip.addEventListener("click", () => { if (waiting) skipWaiting(); else finish(); });
  const noteGesture = () => { if (waiting && !gestureAt) gestureAt = performance.now(); };
  window.addEventListener("pointerdown", noteGesture, true);
  window.addEventListener("keydown", (event) => {
    if (waiting) {
      if (event.key === "Escape") { skipWaiting(); return; }
      noteGesture();
      return;
    }
    if (!playing) return;
    if (event.key === "Tab" || (event.target === skip && event.key === " ")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape" || event.key === "Enter") finish();
  }, true);

  function update(now, eligible) {
    if (!eligible && waiting && !playing) {
      waiting = false;
      wrapper.hidden = true;
      startPrompt.hidden = true;
    }
    if (eligible && !seen && !playing && audioReady && !audioReady()
        && !(gestureAt && now - gestureAt > 1500)) {
      // Hold until the first gesture unlocks audio (1.5s fallback after
      // a gesture in case the context never reports running).
      waiting = true;
      wrapper.hidden = false;
      startPrompt.hidden = false;
      subtitle.hidden = true;
      return;
    }
    if (eligible && !seen && !playing) {
      waiting = false;
      startPrompt.hidden = true;
      playing = true;
      startedAt = now;
      rig.visible = true;
      if (playerGroup) wasPlayerVisible = playerGroup.visible;
      // Use the player's current selected appearance, not a generic stand-in.
      // The cinematic duplicate has no weapon or physics/network state.
      const avatar = getPlayerLook?.();
      if (avatar) {
        playerActor = buildNpc(avatar);
        playerActor.group.name = "Player / opening cast";
        position(playerActor.group, playerMark, .025);
        playerActor.group.rotation.y = look(playerMark, travisMark);
        rig.add(playerActor.group);
      }
      wrapper.hidden = false;
      hadHiddenHud = document.body.classList.contains("game-ui-hidden");
      document.body.classList.add("game-ui-hidden", "wake-cinematic");
      oldMode = renderer.mode;
      if (renderer.mode !== "thirdPerson") renderer.setMode("thirdPerson");
      clearInput();
    }
    if (!playing) return;
    if (playerGroup) playerGroup.visible = false;
    const t = (now - startedAt) / 1000;
    playerActor?.setPose("idle", t);
    const drive = stage.atTime(t);
    const hit = drive.hit;
    const jolt = hit ? Math.max(0, 1 - (t - WAKE_CRASH_AT) / .38) : 0;
    car.group.visible = drive.visible;
    position(car.group, drive, .05);
    car.group.rotation.set(hit ? .025 + .07 * jolt : .012, drive.heading, 0);
    for (const wheel of car.wheels) wheel.mesh.rotation.z = -drive.distanceTravelled / wheel.radius;
    const carPoint = (fore, left) => ({
      x: drive.x + Math.sin(drive.heading) * fore + Math.cos(drive.heading) * left,
      z: drive.z + Math.cos(drive.heading) * fore - Math.sin(drive.heading) * left,
    });
    for (let i = 0; i < puffs.length; i++) {
      const f = (t * .53 + i / puffs.length) % 1;
      const distance = hit ? 1.55 : 3.8;
      position(puffs[i], carPoint(1.32 - f * distance, Math.sin(i * 5 + f * 3) * f * .85),
        .74 + f * (hit ? 2.8 : 1.6));
      puffs[i].scale.setScalar((.27 + f * 1.65) * (hit ? 1 : .8));
      puffs[i].material.opacity = drive.visible ? (1 - f) * .49 : 0;
    }

    // Tire screech as Travis brakes too late, then the crash itself.
    if (!didBrake && t >= WAKE_CRASH_AT - .85) {
      didBrake = true;
      brakeSfx?.();
    }
    if (hit && !didImpact) {
      didImpact = true;
      impactSfx();
    }
    const circle = wakeLuanaLoop(Math.max(0, t - EXIT_END));
    const luanaPosition = stage.point(circle.fore, circle.left);
    for (const { id, model, side } of people) {
      model.group.visible = t > EXIT_START;
      const exit = ease((t - EXIT_START) / (EXIT_END - EXIT_START));
      const driver = id === "travis-philips";
      if (t < EXIT_END) {
        const fore = .14 + ((driver ? -.3 : -.86) - .14) * exit;
        const left = side * (.58 + ((driver ? 2.15 : 2.35) - .58) * exit);
        position(model.group, stage.point(fore, left), .025);
        model.group.rotation.y = stage.heading + side * Math.PI / 2;
        model.setPose("walk", t * 9);
      } else if (driver) {
        position(model.group, travisMark, .025);
        const towardLuana = look(travisMark, luanaPosition);
        // Turn during "I need a new ride" so he is looking directly at
        // the player for "Hey, kid", then return to Luana for her reply.
        const address = ease((t - addressAt - .5) / .72) *
          (1 - ease((t - addressEnd) / .62));
        model.group.rotation.y = turnToward(towardLuana, look(travisMark, playerMark), address);
        model.setPose("idle", t);
      } else {
        position(model.group, luanaPosition, .025);
        const next = wakeLuanaLoop(t - EXIT_END + .035);
        const facing = stage.point(next.fore, next.left);
        model.group.rotation.y = Math.atan2(facing.x - luanaPosition.x, facing.z - luanaPosition.z);
        model.setPose("panic", t * 2.3);
      }
    }

    let cue = -1;
    for (let i = 0; i < WAKE_INTRO_CUES.length; i++) if (t >= WAKE_INTRO_CUES[i][0]) cue = i;
    if (cue !== lastCue) {
      lastCue = cue;
      subtitle.hidden = cue < 0;
      if (cue >= 0) {
        const [, id, key] = WAKE_INTRO_CUES[cue];
        const nextPortrait = portraits.get(id);
        if (nextPortrait !== visiblePortrait) {
          if (visiblePortrait) visiblePortrait.hidden = true;
          visiblePortrait = nextPortrait;
          nextPortrait.hidden = false;
        }
        speaker.textContent = (getNpc(id)?.name ?? id).split(" ")[0].toUpperCase();
        line.textContent = viceKeyText(wakeText(key));
        const audio = voices[cue];
        if (audio) {
          audio.currentTime = 0;
          audio.play().catch(() => {});
        }
      }
    }

    const camera = renderer.camera;
    const bump = reduced ? 0 : Math.max(0, 1 - Math.abs(t - WAKE_CRASH_AT) * 5) * .15;
    const take = ease((t - 2.65) / 1.0);
    // The wide camera stays put as the Corsa cuts across it in one shot.
    const approachCamera = stage.point(-6.6, 11.0);
    const wide = stage.point(-7.8, 8.3);
    const approachFocus = stage.point(-3.2, -.15);
    const sceneCenter = stage.point(.20, .45);
    const cx = THREE.MathUtils.lerp(approachCamera.x, wide.x, take);
    const cz = THREE.MathUtils.lerp(approachCamera.z, wide.z, take);
    const tx = THREE.MathUtils.lerp(approachFocus.x, sceneCenter.x, take);
    const tz = THREE.MathUtils.lerp(approachFocus.z, sceneCenter.z, take);
    camera.position.set(cx + bump * Math.sin(t * 95), ground(cx, cz) + 3.25 + take * .45 + bump, cz);
    camera.lookAt(tx, ground(tx, tz) + .7 + take * .42, tz);
    camera.updateMatrixWorld();
    if (t >= END) finish();
  }

  return {
    update, cancel: () => finish(false),
    reset() {
      if (!replayable) return;
      finish(false);
      seen = didImpact = didBrake = false;
      waiting = false; gestureAt = 0;
      lastCue = -2;
    },
    get playing() { return playing; }, get finished() { return seen; },
  };
}
