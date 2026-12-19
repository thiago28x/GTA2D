/**
 * NPC dialogue box + phone contacts list. Both read the same registry card
 * summaries + per-player state the server sends (S2C.NPC_STATE / welcome).
 * Portrait falls back to an initials tile until art exists for a card.
 */

const STAGE_LABEL = { stranger: "Stranger", talking: "Talking", friend: "Friend" };
const TILE_COLORS = ["#e85d52", "#2eb8a6", "#f2c144", "#8e63c9", "#4688d9", "#e66ca4", "#3a6e4c"];

function initialsTile(card, sizeClass, fallbackColor) {
  const tile = document.createElement("div");
  tile.className = `npc-portrait npc-portrait-fallback ${sizeClass}`;
  const name = card?.name ?? "?";
  tile.textContent = name.replace(/^\d+\.\s*/, "").split(/[\s(]+/)
    .filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  if (fallbackColor) {
    tile.style.background = fallbackColor;
  } else {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    tile.style.background = TILE_COLORS[hash % TILE_COLORS.length];
  }
  tile.setAttribute("aria-label", name);
  return tile;
}

export function portraitElement(card, sizeClass = "", fallbackColor = null) {
  if (card?.portrait) {
    const img = document.createElement("img");
    img.className = `npc-portrait ${sizeClass}`;
    img.alt = card.name;
    img.loading = "lazy";
    img.decoding = "async";
    // Never show a broken-image icon: swap in the initials tile instead.
    img.addEventListener("error", () => {
      img.replaceWith(initialsTile(card, sizeClass, fallbackColor));
    }, { once: true });
    img.src = card.portrait;
    return img;
  }
  return initialsTile(card, sizeClass, fallbackColor);
}

export function prettyRole(role) {
  return String(role ?? "").replaceAll("_", " ");
}

export function heartsText(hearts = 0) {
  return "♥".repeat(hearts) + "♡".repeat(Math.max(0, 5 - hearts));
}

export class NpcUI {
  constructor({ contactsList, onStoryClosed = null }) {
    this.contactsList = contactsList;
    this.onStoryClosed = onStoryClosed;
    this.storyOpen = false;
    this.contacts = [];
    this.hideTimer = null;

    const box = document.createElement("aside");
    box.id = "npcDialogue";
    box.className = "npc-dialogue";
    box.hidden = true;
    box.setAttribute("aria-live", "polite");
    this.portraitSlot = document.createElement("div");
    this.portraitSlot.className = "npc-dialogue-portrait";
    const body = document.createElement("div");
    body.className = "npc-dialogue-body";
    this.nameEl = document.createElement("strong");
    this.nameEl.className = "npc-dialogue-name";
    this.metaEl = document.createElement("span");
    this.metaEl.className = "npc-dialogue-meta";
    this.lineEl = document.createElement("p");
    body.append(this.nameEl, this.metaEl, this.lineEl);
    const close = document.createElement("button");
    close.type = "button";
    close.className = "npc-dialogue-close";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close dialogue");
    close.addEventListener("click", () => this.hideDialogue());
    box.append(this.portraitSlot, body, close);
    document.body.append(box);
    this.box = box;
  }

  showTalk(talk) {
    if (!talk?.ok) return;
    this.portraitSlot.replaceChildren(portraitElement(talk.card));
    this.nameEl.textContent = talk.card.name;
    const stage = STAGE_LABEL[talk.stage] ?? talk.stage;
    const gained = talk.counted ? " · +affection" : "";
    this.metaEl.textContent = talk.venue
      ? prettyRole(talk.card.role) + " · " + talk.venue
      : `${prettyRole(talk.card.role)} · ${stage} · ${heartsText(talk.hearts)}${gained}`;
    this.lineEl.textContent = `“${talk.line}”`;
    this.storyOpen = Boolean(talk.story);
    this.conversation = this.storyOpen ? null : talk;
    this.box.hidden = false;
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.hideDialogue(), this.storyOpen ? 9000 : talk.remaining?.length ? 7000 : 3600);
  }

  advanceDialogue() {
    const talk = this.conversation;
    if (!talk) return false;
    const [line, ...remaining] = talk.remaining ?? [];
    if (line) this.showTalk({...talk,line,remaining});
    else this.hideDialogue();
    return true;
  }

  showRideLine({ speaker, line, startedAt, durationMs }) {
    if (!speaker || this.storyOpen) return;
    this.conversation = null;
    this.portraitSlot.replaceChildren(portraitElement(speaker));
    this.nameEl.textContent = speaker.name;
    this.metaEl.textContent = "";
    this.lineEl.textContent = "“" + line + "”";
    this.box.hidden = false;
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.hideDialogue(), Math.max(0, durationMs - (Date.now() - startedAt)));
  }

  hideDialogue() {
    this.conversation = null;
    const storyWasOpen = this.storyOpen;
    this.storyOpen = false;
    this.box.hidden = true;
    clearTimeout(this.hideTimer);
    if (storyWasOpen) this.onStoryClosed?.();
  }

  updateContacts(contacts = []) {
    this.contacts = contacts;
    if (!this.contactsList) return;
    this.contactsList.replaceChildren();
    if (!contacts.length) {
      const empty = document.createElement("div");
      empty.className = "people-empty";
      empty.textContent = "No contacts yet. Talk to a named local in the city.";
      this.contactsList.append(empty);
      return;
    }
    for (const contact of contacts) {
      const card = document.createElement("article");
      card.className = "contact-card";
      card.append(portraitElement(contact, "npc-portrait-sm"));
      const body = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = contact.name;
      const meta = document.createElement("span");
      meta.textContent = contact.met
        ? `${prettyRole(contact.role)} · ${STAGE_LABEL[contact.stage] ?? contact.stage} · ${heartsText(contact.hearts)}`
        : `${prettyRole(contact.role)} · not met yet`;
      body.append(title, meta);
      const detail = document.createElement("span");
      detail.className = "contact-detail";
      detail.textContent = contact.lastMemory
        ? contact.lastMemory
        : contact.lastLine
          ? `“${contact.lastLine}”`
          : contact.perk
            ? `Perk: ${contact.perk.replaceAll("_", " ")}`
            : contact.catchphrase ?? "";
      if (detail.textContent) body.append(detail);
      card.append(body);
      this.contactsList.append(card);
    }
  }
}
