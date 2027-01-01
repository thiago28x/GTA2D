// The layout is touch-only: the desktop HUD keeps its original DOM and shortcuts.
export function mountMobileHud(doc) {
  const rail = doc.querySelector(".hud-top-right");
  const tools = doc.querySelector(".mobile-tool-row");
  const weapons = doc.getElementById("weaponHud");
  doc.getElementById("interactPrompt").setAttribute("aria-hidden", "true");
  const notices = doc.createElement("div");
  notices.className = "touch-hud-notices";
  rail.append(tools, weapons);
  notices.append(doc.getElementById("districtHud"), doc.getElementById("missionShortcut"), doc.getElementById("storyCrossing"));
  doc.body.append(notices);
  return notices;
}

export function mobileHudOwner({ cinematic, overlay, phone, choice, dialogue }) {
  if (cinematic) return "cinematic";
  if (overlay) return "overlay";
  if (phone) return "phone";
  if (choice) return "choice";
  if (dialogue) return "dialogue";
  return "game";
}

// Two-line speech labels can move slightly upward to clear a HUD lane or
// another speaker, but are omitted if moving farther would misidentify whom.
export function placeTouchSpeech(screenX, screenY, width, height, reserved) {
  const half = Math.min(184, width * .29) * .5;
  const x = Math.round(Math.max(half + 6, Math.min(width - half - 6, screenX)));
  const at = Math.round(screenY - 7);
  let y = Math.min(at, height - 6);
  const left = x - half - 4, right = x + half + 4;
  for (let i = 0; i <= reserved.length; i++) {
    const hit = reserved.find(box => left < box.right && right > box.left &&
      y - 36 < box.bottom && y + 3 > box.top);
    if (!hit) break;
    y = hit.top - 5;
  }
  if (y < 44 || at - y > 68) return null;
  return { x, y, bounds: { left, right, top: y - 36, bottom: y + 3 } };
}

export function touchSpeechObstacles(doc) {
  return Array.from(doc.querySelectorAll(".hud-top-right, #minimapHud, .touch-hud-notices, .mobile-stick, .mobile-button-cluster, #npcChatBubble, #npcDialogue, .mission-choice-panel, #companionPanel"))
    .map(el => el.getBoundingClientRect())
    .filter(rect => rect.width > 0 && rect.height > 0);
}
