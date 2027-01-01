import { buildNpc } from "../npcs3d/builders.js";
import { getNpc } from "../shared/npc-registry.js";
import { portraitElement } from "./npc-ui.js";
import { isSeatedOpenVehicle } from "./seated-rider.js";

const TRAVIS = "travis-philips";
const LUANA = "luana-caminos";
const SPRAY_PHASES = new Set(["spray_enter", "spray_closed", "spray_exit"]);
const HANDOFF_PHASES = new Set(["travis_enter", "travis_depart"]);
const SCENES = new Set([...SPRAY_PHASES, ...HANDOFF_PHASES]);
const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const finite = (v) => typeof v === "number" && Number.isFinite(v);

export function sprayDoorOpenFraction(phase, progress) {
  if (phase === "spray_enter") return ease(progress / .25);
  if (phase === "spray_closed") return 1 - ease(progress / .28);
  if (phase === "spray_exit") return ease(progress / .24);
  return 0;
}

// The game models face local +Z; +X is the driver's side.
export function travisSeatPoint(car, across, fore) {
  const c = Math.cos(car.heading), s = Math.sin(car.heading);
  return { x: car.x + c * across + s * fore, z: car.z - s * across + c * fore };
}

export function travisBoardingPose(car, start, progress) {
  const door = travisSeatPoint(car, 1.18, .12);
  const seat = travisSeatPoint(car, .36, .08);
  const walk = ease(progress / .72);
  const enter = ease((progress - .72) / .28);
  return {
    x: mix(mix(start.x, door.x, walk), seat.x, enter),
    z: mix(mix(start.z, door.z, walk), seat.z, enter),
    heading: progress < .67 ? Math.atan2(door.x - start.x, door.z - start.z) : car.heading - Math.PI / 2,
    enter,
  };
}

function showDialogue(node, who, text) {
  if (!text || typeof text !== "string") {
    node.card.hidden = true;
    node.key = "";
    return;
  }
  const display = who && typeof who === "object" ? who : null;
  const id = display?.npcId ?? display?.id ?? (typeof who === "string" ? who : TRAVIS);
  const registered = getNpc(id);
  const name = display?.name || registered?.name || (id === LUANA ? "Luana" : "Travis");
  const portraitUrl = display?.portrait || registered?.portrait;
  const key = JSON.stringify([id, name, portraitUrl, text]);
  if (node.key !== key) {
    const npc = { name, portrait: portraitUrl };
    const portrait = portraitElement(npc);
    if (portrait.tagName === "IMG") portrait.loading = "eager";
    node.slot.replaceChildren(portrait);
    node.speaker.textContent = npc.name.split(" ")[0].toUpperCase();
    node.line.textContent = text;
    node.key = key;
  }
  node.card.hidden = false;
}

function makeDialogue() {
  const card = document.createElement("div");
  card.className = "wake-intro-subtitle";
  card.hidden = true;
  card.setAttribute("aria-live", "polite");
  const slot = document.createElement("div");
  slot.className = "wake-intro-portrait";
  slot.setAttribute("aria-hidden", "true");
  const copy = document.createElement("div");
  copy.className = "wake-intro-copy";
  const speaker = document.createElement("strong"), line = document.createElement("span");
  copy.append(speaker, line);
  card.append(slot, copy);
  return { card, slot, speaker, line, key: "" };
}

function foundDoor(scene, garageId) {
  let exact = null, sole = null, count = 0;
  scene.traverse((child) => {
    if (child.name !== "sprayRollupDoor") return;
    count += 1;
    sole = child;
    for (let node = child; node; node = node.parent) {
      if (garageId && (node.userData?.stableId === garageId || node.name === garageId)) {
        exact = child;
        break;
      }
    }
  });
  return exact ?? (count === 1 ? sole : null);
}

function phaseKey(phase) {
  return [phase.phase, phase.vehicleId, phase.garageId, phase.startedAt].join(":");
}

/** Presentation for the authoritative story car. No actors here can drive or change mission state. */
export function createTravisCarCinematics({ renderer, getVehicle, getTravis, ground,
  getGarageDoor, clearInput = () => {}, buildActor = buildNpc }) {
  const wrapper = document.createElement("section");
  wrapper.className = "wake-intro";
  wrapper.hidden = true;
  wrapper.setAttribute("aria-label", "Pay ’n Spray and Travis car handoff");
  const title = document.createElement("div");
  title.className = "wake-intro-title";
  const dialogue = makeDialogue();
  wrapper.append(title, dialogue.card);
  document.body.append(wrapper);

  const toast = document.createElement("aside");
  toast.style.cssText = "position:fixed;inset:0;z-index:54;pointer-events:none";
  toast.hidden = true;
  const reactionCard = makeDialogue();
  toast.append(reactionCard.card);
  document.body.append(toast);

  let active = false, oldMode = null, oldHud = false, oldCinematic = false;
  let lastPhaseKey = "", phaseReceived = 0, phaseInitialMs = 0;
  let door = null, doorBase = 0, doorGarageId = null, scanAt = 0;
  let actor = null, walkStart = null, handoffSeen = false;
  let reactionId = null, reactionUntil = 0, handoffLine = "", handoffSpeaker = TRAVIS;

  function resetDoor() {
    if (door) door.position.y = doorBase;
    door = null;
    doorGarageId = null;
    scanAt = 0;
  }

  function finish() {
    if (!active) return;
    active = false;
    wrapper.hidden = true;
    showDialogue(dialogue, TRAVIS, "");
    resetDoor();
    if (actor) {
      actor.group.removeFromParent();
      actor.dispose();
      actor = null;
    }
    walkStart = null;
    handoffLine = "";
    if (!oldHud) document.body.classList.remove("game-ui-hidden");
    if (!oldCinematic) document.body.classList.remove("wake-cinematic");
    if (oldMode && oldMode !== renderer.mode) renderer.setMode(oldMode);
    clearInput();
  }

  function start() {
    active = true;
    wrapper.hidden = false;
    oldHud = document.body.classList.contains("game-ui-hidden");
    oldCinematic = document.body.classList.contains("wake-cinematic");
    document.body.classList.add("game-ui-hidden", "wake-cinematic");
    oldMode = renderer.mode;
    if (renderer.mode !== "thirdPerson") renderer.setMode("thirdPerson");
    clearInput();
  }

  function updateDoor(scene, progress, now) {
    if (doorGarageId !== scene.garageId) resetDoor();
    doorGarageId = scene.garageId;
    if (door && !door.parent) resetDoor();
    if (!door && now >= scanAt) {
      scanAt = now + 350;
      door = getGarageDoor?.(scene.garageId) ?? foundDoor(renderer.scene, scene.garageId);
      if (door) {
        doorBase = door.position.y;
        // Static city batching freezes transforms even for unbatched groups.
        // Let only the movable shutter subtree update while we animate it.
        door.traverse((part) => {
          part.matrixAutoUpdate = true;
          part.matrixWorldAutoUpdate = true;
        });
      }
    }
    if (door) door.position.y = doorBase + (door.userData?.openOffsetY ?? 3.35) * sprayDoorOpenFraction(scene.phase, progress);
  }

  function updateReaction(now, reaction) {
    // Explicit venue/curbside actions use the single standard NPC box in
    // main.js. The original car/ride caption must not display them a second time.
    if (reaction?.id?.startsWith("venue:") || reaction?.id === "luana-caminos:get_travis_a_car:2") {
      reactionId = reaction.id;
      reactionUntil = 0;
      toast.hidden = true;
      return;
    }
    const id = reaction?.id;
    if (id !== undefined && id !== null && id !== reactionId && typeof reaction.line === "string") {
      reactionId = id;
      const elapsed = finite(reaction.startedAt) && reaction.startedAt > 1e12 ? Math.max(0, Date.now() - reaction.startedAt) : 0;
      reactionUntil = now + Math.max(0, Math.min(6500, reaction.durationMs ?? 4200) - elapsed);
      showDialogue(reactionCard, reaction.speaker ?? LUANA, reaction.line);
    }
    toast.hidden = active || now >= reactionUntil;
  }

  function carPose(scene) {
    const live = getVehicle?.(scene.vehicleId);
    const mesh = live?.group;
    const x = finite(mesh?.position.x) ? mesh.position.x : finite(live?.x) ? live.x : scene.x;
    const z = finite(mesh?.position.z) ? mesh.position.z : finite(live?.z) ? live.z : scene.z;
    const heading = finite(mesh?.rotation.y) ? mesh.rotation.y : finite(live?.heading) ? live.heading : scene.heading;
    if (![x, z, heading].every(finite)) return null;
    return {
      x, z, heading,
      y: finite(mesh?.position.y) ? mesh.position.y : ground(x, z),
      live: !!live,
      openTop: Boolean(live && isSeatedOpenVehicle(live)),
    };
  }

  function updateTravis(scene, car, progress, now) {
    const card = getTravis?.();
    if (!actor) {
      actor = buildActor(card?.presetId ?? getNpc(TRAVIS)?.bodyPreset ?? "travis_philips");
      actor.group.name = "Travis / El Caminbro driver";
      renderer.scene.add(actor.group);
    }
    if (scene.phase === "travis_enter") {
      walkStart ??= finite(card?.x) && finite(card?.z) &&
        Math.hypot(card.x - car.x, card.z - car.z) <= 10
        ? { x: card.x, z: card.z } : travisSeatPoint(car, 2.9, -.65);
      const pose = travisBoardingPose(car, walkStart, progress);
      actor.group.position.set(pose.x, mix(ground(pose.x, pose.z) + .02, car.y + .37, pose.enter), pose.z);
      actor.group.rotation.y = pose.heading;
      actor.setPose(pose.enter > .20 ? "sit_speedboat_idle" : "walk", now / 150);
      // Never render an NPC inside an enclosed cabin; hide once stepping past the door sill.
      actor.group.visible = car.openTop ? true : pose.enter < .15;
    } else {
      const seat = travisSeatPoint(car, .36, .08);
      actor.group.position.set(seat.x, car.y + .31, seat.z);
      actor.group.rotation.y = car.heading;
      actor.setPose("sit_speedboat_idle", now / 250);
      // Enclosed cabins never show their occupants (only open-top/roofless vehicles do).
      actor.group.visible = Boolean(car.live && car.openTop);
    }
    handoffSeen = true;
  }

  function frameCamera(scene, car, progress) {
    const camera = renderer.camera;
    if (!camera) return;
    let eye, target;
    if (SPRAY_PHASES.has(scene.phase)) {
      // Hold one yard-side framing while the actual car enters and returns.
      const origin = finite(scene.x) && finite(scene.z) && finite(scene.heading)
        ? { x: scene.x, z: scene.z, heading: scene.heading } : car;
      eye = travisSeatPoint(origin, 7.3, 9.5);
      target = travisSeatPoint(origin, 0, 2.5);
      if (door && camera.position.clone) {
        const local = door.getWorldPosition(camera.position.clone());
        const front = door.localToWorld(camera.position.clone().set(0, 0, 1));
        const viewHeading = Math.atan2(front.x - local.x, front.z - local.z);
        const approach = { x: local.x, z: local.z, heading: viewHeading };
        eye = travisSeatPoint(approach, 7.0, 10.9);
        target = travisSeatPoint(approach, 0, 2.4);
      }
    } else if (scene.phase === "travis_enter") {
      eye = travisSeatPoint(car, 6.1, 4.55);
      target = travisSeatPoint(car, 1 - ease(progress) * .55, .16);
    } else {
      eye = travisSeatPoint(car, 5.8, mix(-2.1, -5.8, ease(progress)));
      target = travisSeatPoint(car, 0, 1.2);
    }
    camera.position.set(eye.x, ground(eye.x, eye.z) + 2.8, eye.z);
    camera.lookAt(target.x, ground(target.x, target.z) + .78, target.z);
    camera.updateMatrixWorld();
  }

  function update(now, missionState) {
    const scene = missionState?.travisScene;
    if (!scene || !SCENES.has(scene.phase)) {
      finish();
      lastPhaseKey = "";
      if (missionState?.catalog?.some((mission) => mission.id === "get_travis_a_car" && mission.completed)) handoffSeen = true;
      updateReaction(now, missionState?.storyReaction);
      return;
    }
    if (!active) start();
    updateReaction(now, missionState?.storyReaction);
    const key = phaseKey(scene);
    if (key !== lastPhaseKey) {
      lastPhaseKey = key;
      phaseReceived = now;
      const wallOffset = finite(scene.startedAt) && scene.startedAt > 1e12 ? Date.now() - scene.startedAt : 0;
      const duration = finite(scene.durationMs) ? scene.durationMs : 1000;
      phaseInitialMs = Math.max(0, Math.min(duration, wallOffset));
    }
    const duration = finite(scene.durationMs) ? Math.max(1, scene.durationMs) : 1000;
    const progress = clamp((now - phaseReceived + phaseInitialMs) / duration);
    const spray = SPRAY_PHASES.has(scene.phase);
    title.textContent = spray ? "VICE KEY / PAY ’N SPRAY" : "VICE KEY / TRAVIS’S TRAILER";
    if (spray) {
      updateDoor(scene, progress, now);
      showDialogue(dialogue, scene.speaker ?? TRAVIS, scene.line);
    } else {
      resetDoor();
      if (scene.line) {
        handoffLine = scene.line;
        handoffSpeaker = scene.speaker ?? TRAVIS;
      }
      showDialogue(dialogue, handoffSpeaker, handoffLine);
    }
    const car = carPose(scene);
    if (car && !spray) updateTravis(scene, car, progress, now);
    if (car) frameCamera(scene, car, progress);
  }

  return {
    update,
    dispose() {
      finish();
      wrapper.remove();
      toast.remove();
    },
    get playing() { return active; },
    get hidesTravis() { return handoffSeen; },
  };
}
