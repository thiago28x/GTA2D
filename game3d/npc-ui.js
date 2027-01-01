import { gameText as t } from "./game-ui-locale.js";
import { waifuText } from "./waifu-copy.js";
/**
 * NPC dialogue box + phone contacts list. Both read the same registry card
 * summaries + per-player state the server sends (S2C.NPC_STATE / welcome).
 * Street talks can render a model portrait when custom art is unavailable.
 */

const STAGE_LABEL = { stranger: "Stranger", talking: "Talking", friend: "Friend" };
const RELATIONSHIP_STATUS_LABEL = {
  stranger: "Stranger",
  acquaintance: "Acquaintance",
  fling: "Fling",
  dating: "Dating",
  exclusive: "Serious / Exclusive",
};
const DATE_PREFERENCES = { diner: "diner dates", bar: "bar dates" };
const TALK_PREFERENCES = { day:"talking about her day",joke:"funny stories",
  music:"talking about music",food:"talking about food",plans:"making plans together" };
const LAST_OUTING = { first_ride:"a ride together",diner_date:"a diner date",bar_date:"a bar date",shop_date:"window shopping" };
const LAST_VENUE = {diner:"Seagrape Diner",bar:"Midnight Bar",donut:"Glazed",gator:"Gator Gal’s",
  tiki:"Salty Parrot",neon:"Rusty Anchor",fish:"Snapper Jack",surf:"Surf Shop",market:"Corner Market"};

const FAVORITE_FOOD={coffee:"Coffee",beer:"Cold Beer",rum:"Rum Runner",meal:"Meal",
  donut:"Glazed Donut",shake:"Key Lime Shake",cooler:"Fresh lime cooler"};
const JOURNAL_ACTIVITY={meal:"Shared a meal",coffee:"Coffee together",sip:"Drinks together",toast:"A shared toast",
  dance:"Dancing together",browse:"Window shopping"};

function appendJournal(body,companion) {
  const notes=companion.notes??{}, rows=Array.isArray(companion.journal)?companion.journal:[];
  const preferences=[
    ["Favorite order: ",FAVORITE_FOOD[notes.food]],
    ["Favorite topic: ",TALK_PREFERENCES[notes.pastime]],
    ["Favorite place: ",LAST_VENUE[notes.spot]],
  ].filter(([,value])=>value);
  if(!preferences.length && !rows.length)return;
  const details=document.createElement("details");
  details.className="contact-journal";
  const summary=document.createElement("summary");
  summary.textContent=t("Date journal");details.append(summary);
  const list=document.createElement("ul");
  for(const [label,value] of preferences){
    const row=document.createElement("li");row.textContent=t(label.trim())+" "+t(value);list.append(row);
  }
  for(const entry of rows){
    if(!entry || !Object.hasOwn(LAST_VENUE,entry.venue) || !Object.hasOwn(JOURNAL_ACTIVITY,entry.activity))continue;
    const row=document.createElement("li");
    row.textContent=t(LAST_VENUE[entry.venue])+" · "+t(JOURNAL_ACTIVITY[entry.activity]);
    list.append(row);
  }
  details.append(list);body.append(details);
}
function appendCompanionDetails(body, contact) {
  const hearts = Math.max(0, Math.min(5, Math.round(Number(contact.hearts) || 0)));
  const score = document.createElement("span");
  score.className = "contact-hearts";
  score.setAttribute("role", "img");
  score.setAttribute("aria-label", t(`${hearts} of 5 hearts`));
  score.textContent = "\u2665".repeat(hearts) + "\u2661".repeat(5 - hearts);
  const stats = document.createElement("span");
  const statusLabel = contact.relationshipStatus && RELATIONSHIP_STATUS_LABEL[contact.relationshipStatus]
    ? t(RELATIONSHIP_STATUS_LABEL[contact.relationshipStatus]) + " \u00b7 "
    : "";
  stats.textContent = statusLabel + t(`Affection ${contact.affection}/100`) + " \u00b7 " + t(`Trust ${contact.trust}/100`);
  const { favorite, preferred, lastOuting,lastVenue } = contact.companion;
  const preferences = [DATE_PREFERENCES[favorite], TALK_PREFERENCES[preferred]].filter(Boolean).map(label => t(label));
  if (preferences.length) {
    const likes = document.createElement("span");
    likes.textContent = t(`Likes: ${preferences.join(" \u00b7 ")}`);
    body.append(score, stats, likes);
  } else {
    body.append(score, stats);
  }
  if (LAST_OUTING[lastOuting]) {
    const memory = document.createElement("span");
    memory.className = "contact-detail";
    memory.textContent = t(`Last outing: ${t(LAST_OUTING[lastOuting])}`)+
      (lastOuting!=="first_ride" && Object.hasOwn(LAST_VENUE,lastVenue)?" · "+t(LAST_VENUE[lastVenue]):"");
    body.append(memory);
  }
  appendJournal(body,contact.companion);
}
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

export function portraitElement(card, sizeClass = "", fallbackColor = null, getMeshPortrait = null) {
  const fallback = () => {
    let src;
    try { src = getMeshPortrait?.(); } catch { /* The dialogue still works without WebGL. */ }
    if (!src) return initialsTile(card, sizeClass, fallbackColor);
    const img = document.createElement("img");
    img.className = `npc-portrait npc-portrait-mesh ${sizeClass}`;
    img.alt = card.name;
    img.addEventListener("error", () => img.replaceWith(initialsTile(card, sizeClass, fallbackColor)), { once: true });
    img.src = src;
    return img;
  };
  if (card?.portrait) {
    const img = document.createElement("img");
    img.className = `npc-portrait ${sizeClass}`;
    img.alt = card.name;
    img.loading = "lazy";
    img.decoding = "async";
    // Try the street mesh before initials if custom art fails to load.
    img.addEventListener("error", () => {
      if (img.parentNode) img.replaceWith(fallback());
    }, { once: true });
    img.src = card.portrait;
    return img;
  }
  return fallback();
}

/**
 * Find an NPC's live model for a mesh portrait, wherever they currently
 * are: street entries or the interior cast (Thiago, 2026-12-22 — interior
 * and shop dialogue showed initials because only the street lookup
 * existed). Ids arrive in several shapes: street entry id, interior actor
 * id, named npcId, and the companion "town_<npcId>" form.
 */
export function findMeshPortraitBuilt(id, { streetEntries, interiorActors } = {}) {
  if (!id) return null;
  const street = streetEntries?.get(id)?.built;
  if (street) return street;
  const entry = interiorActors?.find(({ actor }) =>
    actor.id === id || actor.npcId === id || "town_" + actor.npcId === id);
  return entry?.built ?? null;
}

export function prettyRole(role) {
  return t(String(role ?? "").replaceAll("_", " "));
}

export class NpcUI {
  constructor({ contactsList, onStoryClosed = null, onDialogueOpen = null, canText, openText, findOnMap, language, touch = false }) {
    this.contactsList = contactsList;
    this.onStoryClosed = onStoryClosed;
    this.onDialogueOpen = onDialogueOpen;
    this.canText = canText;
    this.openText = openText;
    this.findOnMap=findOnMap;
    this.locateLabels=new Map();
    this.locateFeedback=null;
    this.language = language;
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
    this.lineEl = document.createElement("p");
    body.append(this.nameEl, this.lineEl);
    if (touch) {
      this.next = document.createElement("button");
      this.next.type = "button";
      this.next.className = "npc-dialogue-next";
      this.next.hidden = true;
      this.next.addEventListener("click", () => this.advanceDialogue());
      body.append(this.next);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.className = "npc-dialogue-close";
    close.textContent = "×";
    close.setAttribute("aria-label", t("Close dialogue"));
    close.addEventListener("click", () => this.hideDialogue());
    box.append(this.portraitSlot, body, close);
    document.body.append(box);
    this.box = box;
  }

  get dialogueOpen() {
    return !this.box.hidden;
  }

  _openBox() {
    const wasHidden = this.box.hidden;
    this.box.hidden = false;
    document.body.classList.add("npc-dialogue-open");
    // The dialogue owns the screen: anything that can overlap it (the
    // phone panel) closes the moment a conversation starts.
    if (wasHidden) this.onDialogueOpen?.();
  }

  showTalk(talk, getMeshPortrait = null) {
    if (!talk?.ok) return;
    this.getMeshPortrait = getMeshPortrait;
    this.portraitSlot.replaceChildren(portraitElement(talk.card, "", null, getMeshPortrait));
    this.nameEl.textContent = talk.card.name;
    this.lineEl.textContent = t(talk.line);
    this.storyOpen = Boolean(talk.story);
    this.conversation = this.storyOpen ? null : talk;
    if (this.next) {
      this.next.hidden = !this.conversation?.remaining?.length;
      this.next.textContent = t("NEXT");
    }
    this._openBox();
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => this.hideDialogue(), this.storyOpen ? 9000 : talk.remaining?.length ? 7000 : 3600);
  }

  advanceDialogue() {
    const talk = this.conversation;
    if (!talk) return false;
    const [line, ...remaining] = talk.remaining ?? [];
    if (line) this.showTalk({...talk,line,remaining}, this.getMeshPortrait);
    else this.hideDialogue();
    return true;
  }

  showRideLine({ speaker, line, startedAt, durationMs }, getMeshPortrait = null) {
    if (!speaker || this.storyOpen) return;
    this.conversation = null;
    this.getMeshPortrait = null;
    if (this.next) this.next.hidden = true;
    this.portraitSlot.replaceChildren(portraitElement(speaker, "", null, getMeshPortrait));
    this.nameEl.textContent = speaker.name;
    this.lineEl.textContent = t(line);
    this._openBox();
    clearTimeout(this.hideTimer);
    // A laggy client may receive the caption after its window; still show
    // the line briefly instead of swallowing the dialogue entirely.
    this.hideTimer = setTimeout(() => this.hideDialogue(),
      Math.max(1600, durationMs - (Date.now() - startedAt)));
  }

  hideDialogue() {
    this.conversation = null;
    this.getMeshPortrait = null;
    const storyWasOpen = this.storyOpen;
    this.storyOpen = false;
    this.box.hidden = true;
    document.body.classList.remove("npc-dialogue-open");
    clearTimeout(this.hideTimer);
    if (storyWasOpen) this.onStoryClosed?.();
  }

  showLocateFeedback(id,text=""){
    const old=this.locateFeedback;
    if(old && old.id!==id){
      const oldLabel=this.locateLabels.get(old.id);
      if(oldLabel)oldLabel.hidden=true;
    }
    this.locateFeedback=text?{id,text}:null;
    const label=this.locateLabels.get(id);
    if(label){label.textContent=text?t(text):"";label.hidden=!text;}
  }

  updateContacts(contacts = []) {
    this.locateLabels.clear();
    this.contacts = contacts;
    if (!this.contactsList) return;
    this.contactsList.replaceChildren();
    if (!contacts.length) {
      const empty = document.createElement("div");
      empty.className = "people-empty";
      empty.textContent = t("No contacts yet. Talk to a named local in the city.");
      this.contactsList.append(empty);
      return;
    }
    const companions=contacts.filter(contact=>contact.companion);
    const ordered=[...companions,...contacts.filter(contact=>!contact.companion)];
    const heading=key=>{
      const label=document.createElement("h3");
      label.className="dockside-list-caption";
      label.textContent=waifuText(this.language?.(),key);
      this.contactsList.append(label);
    };
    if(companions.length) heading("savedContacts");
    for (const [index,contact] of ordered.entries()) {
      if(companions.length && index===companions.length)heading("otherContacts");
      const card = document.createElement("article");
      card.className = "contact-card";
      card.append(portraitElement(contact, "npc-portrait-sm"));
      const body = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = contact.name;
      const meta = document.createElement("span");
      meta.textContent = contact.met
        ? `${prettyRole(contact.role)} · ${t(STAGE_LABEL[contact.stage] ?? contact.stage)}`
        : `${prettyRole(contact.role)} · ${t("Not met yet")}`;
      body.append(title, meta);
      if (contact.companion) {
        appendCompanionDetails(body, contact);
        const actions=document.createElement("div");
        actions.className="waifu-contact-actions";
        if(this.findOnMap){
          const find=document.createElement("button");
          find.type="button";
          find.className="waifu-contact-text";
          find.textContent=t("Find on map");
          find.onclick=()=>this.findOnMap(contact.id);
          actions.append(find);
        }
        if (this.canText?.()) {
          const text = document.createElement("button");
          text.type = "button";
          text.className = "waifu-contact-text";
          const language=this.language?.();
          text.textContent = waifuText(language,"text");
          meta.textContent=waifuText(language,"waifus");
          text.onclick = () => this.openText?.(contact.id);
          actions.append(text);
        }
        body.append(actions);
        const found=document.createElement("span");
        found.className="contact-detail";
        found.setAttribute("role","status");
        const locate=this.locateFeedback?.id===contact.id?this.locateFeedback.text:"";
        found.textContent=locate?t(locate):"";
        found.hidden=!locate;
        this.locateLabels.set(contact.id,found);
        body.append(found);
      }
      const detail = document.createElement("span");
      detail.className = "contact-detail";
      detail.textContent = t(contact.lastMemory
        ? contact.lastMemory
        : contact.lastLine
          ? contact.lastLine
          : contact.perk
            ? `Perk: ${t(contact.perk.replaceAll("_", " "))}`
            : contact.catchphrase ?? "");
      if (detail.textContent) body.append(detail);
      card.append(body);
      this.contactsList.append(card);
    }
  }
}
