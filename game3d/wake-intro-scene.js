
import * as THREE from "three";
import { buildCar } from "../cars3d/builders.js";
import { buildNpc } from "../npcs3d/builders.js";
import { getNpc } from "../shared/npc-registry.js";
import { portraitElement } from "./npc-ui.js";
import { WAKE_INTRO_CUES, WAKE_VERSION, wakeText } from "../shared/wake-up-broke.js";

const IMPACT = 2.65;
const END = 23.6;
const HEADING = .98;
const FORWARD = [Math.sin(HEADING), Math.cos(HEADING)];
const RIGHT = [Math.cos(HEADING), -Math.sin(HEADING)];
const ease = (t) => THREE.MathUtils.smoothstep(t, 0, 1);

export function createWakeIntro({ renderer, layout, actors, ground, profileId, impactSfx, clearInput }) {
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
  skip.textContent = wakeText("wake.intro.skip");
  copy.append(speaker, line);
  subtitle.append(copy);
  wrapper.append(top, skip, subtitle);
  document.body.append(wrapper);

  const origin = layout.crash;
  const rig = new THREE.Group();
  rig.name = "Wake Up Broke / Corsa crash";
  const car = buildCar("corsaWind", { forwardAxis: "z", color: "#299890" });
  rig.add(car.group);
  const loc = (fore, side) => [
    origin.x + FORWARD[0] * fore + RIGHT[0] * side,
    origin.z + FORWARD[1] * fore + RIGHT[1] * side,
  ];
  const position = (group, fore, side, y = 0) => {
    const [x, z] = loc(fore, side);
    group.position.set(x, ground(x, z) + y, z);
  };
  const concrete = new THREE.MeshLambertMaterial({ color: "#a9977f", flatShading: true });
  const blockShape = new THREE.BoxGeometry(1.45, .58, .48);
  const wall = new THREE.Group();
  for (let row = 0; row < 2; row++) for (let col = -1; col <= 1; col++) {
    const block = new THREE.Mesh(blockShape, concrete);
    block.position.set(col * 1.48 + (row ? .10 : 0), .30 + row * .6, 0);
    wall.add(block);
  }
  position(wall, 2.34, 0);
  wall.rotation.y = HEADING;
  rig.add(wall);
  const loosened = wall.children[4];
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
    return { id, name: i ? "Luana" : "Travis", model, side: i ? 1 : -1 };
  });
  rig.visible = false;
  renderer.scene.add(rig);

  // Keep a finished skip locally while the server acknowledges it. A refresh
  // during an unfinished cutscene still allows the scene to play.
  const seenKey = "tv-wake-corsa-intro:" + WAKE_VERSION + ":" + profileId;
  let seen = false;
  try { seen = sessionStorage.getItem(seenKey) === "1"; } catch {}
  let playing = false, startedAt = 0, lastCue = -2, didImpact = false, oldMode = null, hadHiddenHud = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function finish() {
    if (!playing) return;
    playing = false;
    seen = true;
    try { sessionStorage.setItem(seenKey, "1"); } catch {}
    wrapper.hidden = true;
    document.body.classList.remove("wake-cinematic");
    if (!hadHiddenHud) document.body.classList.remove("game-ui-hidden");
    if (oldMode && renderer.mode !== oldMode) renderer.setMode(oldMode);
    clearInput();
    // The staged wreck and wall never become live road obstacles.
    renderer.scene.remove(rig);
    car.dispose?.();
    for (const { model } of people) model.dispose();
    blockShape.dispose(); concrete.dispose(); smokeGeo.dispose();
    for (const particle of puffs) particle.material.dispose();
  }
  skip.addEventListener("click", finish);
  window.addEventListener("keydown", (event) => {
    if (!playing) return;
    if (event.key === "Tab" || (event.target === skip && event.key === " ")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape" || event.key === "Enter") finish();
  }, true);

  function update(now, eligible) {
    if (eligible && !seen && !playing) {
      playing = true;
      startedAt = now;
      rig.visible = true;
      wrapper.hidden = false;
      hadHiddenHud = document.body.classList.contains("game-ui-hidden");
      document.body.classList.add("game-ui-hidden", "wake-cinematic");
      oldMode = renderer.mode;
      if (renderer.mode !== "thirdPerson") renderer.setMode("thirdPerson");
      clearInput();
    }
    if (!playing) return;
    const t = (now - startedAt) / 1000;
    const travel = t < IMPACT ? -16 * (1 - (t / IMPACT) ** 1.18) : 0;
    position(car.group, travel, 0, .05);
    car.group.rotation.set(t < IMPACT ? .015 : -.07, HEADING - (t >= IMPACT ? .07 : 0), t < IMPACT ? .03 : .07);
    for (let i = 0; i < puffs.length; i++) {
      const f = playing ? (t * .53 + i / puffs.length) % 1 : (now * .00017 + i / puffs.length) % 1;
      const distance = t < IMPACT ? 3.8 : 1.55;
      position(puffs[i], travel + 1.47 - f * distance, Math.sin(i * 5 + f * 3) * f * .85,
        .74 + f * (t < IMPACT ? 1.6 : 2.8));
      puffs[i].scale.setScalar((.27 + f * 1.65) * (t < IMPACT ? .8 : 1.0));
      puffs[i].material.opacity = (1 - f) * (playing ? .49 : .20);
    }
    if (!playing) return;

    const hit = t >= IMPACT;
    if (hit && !didImpact) {
      didImpact = true;
      impactSfx();
    }
    if (hit) {
      loosened.rotation.z = -.17;
      loosened.position.y = .79;
    }
    for (const { model, side } of people) {
      model.group.visible = t > 3.2;
      const exit = ease((t - 3.2) / .72);
      position(model.group, -.65 + (side < 0 ? -.45 : .24) * exit, side * (1.05 + exit * 1.24), .025);
      model.group.rotation.y = HEADING + (side < 0 ? Math.PI / 2 : -Math.PI / 2) +
        Math.sin(t * (side < 0 ? 5.5 : 3.7)) * .13;
      model.group.position.y += Math.sin(t * 7 + side) * .021;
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
        line.textContent = wakeText(key);
      }
    }

    const camera = renderer.camera;
    const bump = reduced ? 0 : Math.max(0, 1 - Math.abs(t - IMPACT) * 5) * .15;
    const talking = t > 4.1;
    const [cx, cz] = talking ? loc(-4.3 - (t - 4.1) * .019, 6.6) : loc(travel - 5.4, 5.8);
    const [tx, tz] = talking ? loc(-.34, .04) : loc(travel + .9, .03);
    camera.position.set(cx + bump * Math.sin(t * 95), ground(cx, cz) + (talking ? 2.88 : 2.65) + bump, cz);
    camera.lookAt(tx, ground(tx, tz) + (talking ? .87 : .6), tz);
    camera.updateMatrixWorld();
    if (t >= END) finish();
  }

  return { update, get playing() { return playing; }, get finished() { return seen; } };
}
