// Feature requests page — same flow as Waifu Dungeon's features.html:
// list with sort/category/status filters, submit, upvote, comments,
// comment upvotes; admins also get a status picker and delete.
import { API_URL, getToken } from "./game3d/auth.js";
import { FeatureBoardState } from "./shared/feature-board-state.js";

import { ENTRY_LOCALES, entryLanguage, entryTranslator, entryUrl, translateEntryPage } from "./shared/entry-i18n.js";

const language = entryLanguage();
const t = entryTranslator("features", language);
translateEntryPage(t, language);
for (const link of document.querySelectorAll(".topbar a[href]")) {
  link.href = entryUrl(link.getAttribute("href"), language);
}

const STATUSES = ["Request", "Working on it", "Added partially", "Finished", "Rejected"];
const COMMENT_PREVIEW = 5;

const featuresList = document.getElementById("featuresList");
const formContainer = document.getElementById("requestFormContainer");
const openBtn = document.getElementById("openRequestBtn");
const toast = document.getElementById("toast");

const state = new FeatureBoardState();
const PAGE_SIZE = 30;
let me = null, canModerate = false, authStatus = "checking", authGeneration = 0;
let initialized = false;
const cardCache = new Map();
const pageControls = el("div", "board-page-controls");
const moreBtn = el("button", "primary-btn", t("loadMore"));
moreBtn.type = "button";
pageControls.append(moreBtn);
featuresList.after(pageControls);
pageControls.hidden = true;
const moderatorLink = el("a", "board-moderator-link", t("moderationVerify"));
moderatorLink.href = entryUrl("admin.html", language);
moderatorLink.hidden = true;
featuresList.before(moderatorLink);
let readFailed = false;
let retryAppend = false;
moreBtn.addEventListener("click", () => fetchFeatures(readFailed ? retryAppend : true));
const filters = { sort: "newest", category: "", status: "" };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

let toastTimer;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}

async function api(path, options = {}, token = state.token) {
  const res = await fetch(`${API_URL}${path}`, {
    cache: "no-store",
    ...options,
    signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const errorBody = body || {};
    const field = ({
      "Title needs at least 3 characters.": "tooShort",
      "Details are required.": "noDetails",
      "Comment text required.": "noComment",
    })[errorBody.message];
    const e = new Error((language === "en" && errorBody.message) || t(field || errorBody.error) || t("generic"));
    e.status = res.status;
    throw e;
  }
  if (!body || typeof body !== "object") throw new Error(t("generic"));
  return body;
}

function currentAccount() {
  if (state.token === getToken()) return true;
  void syncAccount();
  return false;
}

function requireLogin() {
  if (!currentAccount() || authStatus === "checking") {
    showToast(t("sessionChecking"));
    return false;
  }
  if (me) return true;
  if (authStatus === "unavailable") {
    showToast(t("sessionUnavailable"));
    void syncAccount(true);
    return false;
  }
  showToast(t("loginFirst"));
  const account = state.account;
  setTimeout(() => {
    if (currentAccount() && state.account === account && !me) location.href = entryUrl("landing.html", language);
  }, 700);
  return false;
}

function showAccount() {
  document.getElementById("whoami").textContent = me?.username || "";
  document.getElementById("loginLink").hidden = !!me || authStatus === "checking";
  moderatorLink.hidden = !(me?.role === "admin" && !canModerate);
}

async function syncAccount(force = false) {
  const token = getToken();
  const changed = state.setAccount(token);
  if (!changed && initialized && !force) return;
  initialized = true;
  const generation = ++authGeneration;
  state.invalidateRead();
  me = null;
  canModerate = false;
  authStatus = token ? "checking" : "guest";
  if (changed) {
    cardCache.clear();
    featuresList.replaceChildren(el("div", "empty-state", t("loading")));
    setRequestFormPending(false);
    document.getElementById("featureForm").reset();
    formContainer.style.display = "none";
    openBtn.style.display = "";
    pageControls.hidden = true;
  } else if (state.rows.length) renderFeatures();
  showAccount();
  if (token) {
    try {
      const result = await api("/me", {}, token);
      if (generation !== authGeneration || !currentAccount()) return;
      me = result.user || null;
      authStatus = me ? "verified" : "guest";
    } catch (e) {
      if (generation !== authGeneration || !currentAccount()) return;
      authStatus = e.status === 401 || e.status === 403 ? "guest" : "unavailable";
    }
  }
  if (generation !== authGeneration || !currentAccount()) return;
  showAccount();
  void fetchFeatures();
}

function updatePageControls() {
  pageControls.hidden = !readFailed && !state.hasMore;
  moreBtn.disabled = !!state.read;
  moreBtn.textContent = t(state.read ? "loading" : readFailed ? "retry" : "loadMore");
}

async function fetchFeatures(append = false) {
  if (!currentAccount() || authStatus === "checking") return;
  const read = state.beginRead(append);
  readFailed = false;
  updatePageControls();
  const params = new URLSearchParams({ sort: filters.sort, limit: String(PAGE_SIZE), offset: String(read.offset) });
  if (filters.category) params.set("category", filters.category);
  if (filters.status) params.set("status", filters.status);
  try {
    const payload = await api(`/features?${params}`, { signal: read.controller.signal }, read.token);
    if (!currentAccount() || !state.completeRead(read, payload)) return;
    canModerate = !!me && !Array.isArray(payload) && payload.canModerate === true;
    showAccount();
    renderFeatures();
  } catch {
    if (!currentAccount() || !state.failRead(read)) return;
    readFailed = true;
    retryAppend = append;
    if (!state.rows.length) featuresList.replaceChildren(el("div", "empty-state", t("loadFailed")));
    else showToast(t("loadFailed"));
  }
  updatePageControls();
}

function setCardPending(id) {
  const card = cardCache.get(id)?.node;
  if (!card) return;
  for (const control of card.querySelectorAll("[data-write-control]")) control.disabled = state.pending.has(id);
}

// Serialize mutations per feature only. Other features remain usable; old
// account completions are ignored, and an in-flight list cannot undo a write.
async function mutate(feature, path, options, { message, refresh = false, onSuccess, onFailure } = {}) {
  if (!requireLogin()) return;
  const write = state.beginWrite(feature.id);
  if (!write) return;
  setCardPending(feature.id);
  try {
    const updated = await api(path, options, write.token);
    if (!currentAccount() || !state.isCurrentWrite(write)) return;
    if (options.method !== "DELETE" && updated?.id !== feature.id) throw new Error(t("generic"));
    state.finishWrite(write);
    onSuccess?.(updated);
    if (options.method === "DELETE") state.removeRow(feature.id);
    else if (state.sameList(write)) state.patchRow(updated);
    // A status/delete/popularity change can alter membership or ordering.
    const needRefresh = refresh || state.read || !state.sameList(write);
    if (needRefresh) {
      state.invalidateRead();
      // Do not display a just-moved item in the wrong filter.
      if (state.sameList(write) && filters.status && updated?.status && updated.status !== filters.status) state.removeRow(feature.id, false);
      renderFeatures();
      void fetchFeatures();
    } else renderFeatures();
    if (message) showToast(typeof message === "function" ? message(updated) : message);
  } catch (e) {
    if (!currentAccount() || !state.finishWrite(write)) return;
    setCardPending(feature.id);
    onFailure?.();
    showToast(e.status ? e.message : t("generic"));
    // An ambiguous transport failure may still have committed the mutation.
    if (!e.status) void fetchFeatures();
    if (e.status === 401) void syncAccount(true);
    if (e.status === 403 && me?.role === "admin") void fetchFeatures();
    if (e.status === 404) void fetchFeatures();
  }
}

function avatarNode(author) {
  const name = author?.username || t("anonymous");
  const url = author?.avatar;
  if (url && (/^\//.test(url) || /^https?:\/\//.test(url))) {
    const img = el("img", "avatar");
    img.loading = "lazy";
    img.decoding = "async";
    img.src = url;
    img.alt = name;
    img.onerror = () => img.replaceWith(el("span", "avatar", name[0]?.toUpperCase() || "?"));
    return img;
  }
  return el("span", "avatar", name[0]?.toUpperCase() || "?");
}

function authorMeta(author, date) {
  const wrap = el("span", "feature-meta author-meta");
  wrap.append(avatarNode(author), document.createTextNode(
    `${author?.username || t("anonymous")} • ${new Date(date).toLocaleDateString(ENTRY_LOCALES[language])}`));
  return wrap;
}

function commentNode(feature, comment) {
  const item = el("div", "comment-item");
  const header = el("div", "comment-header");
  header.append(authorMeta(comment.createdBy, comment.createdDate));
  const vote = el("button", `comment-upvote${comment.upvotedByMe ? " voted" : ""}`, `▲ ${comment.upvotes || 0}`);
  vote.type = "button";
  vote.title = t("upvoteComment");
  vote.dataset.writeControl = "";
  vote.dataset.focusKey = `comment-vote-${comment.id}`;
  vote.addEventListener("click", () => {
    state.rowView(feature.id).open = true;
    void mutate(feature, `/features/${encodeURIComponent(feature.id)}/comments/${encodeURIComponent(comment.id)}/upvote`, { method: "POST" });
  });
  header.append(vote);
  item.append(header, el("div", "comment-text", comment.text));
  return item;
}

function cardNode(feature) {
  const view = state.rowView(feature.id);
  const card = el("article", "feature-card");
  card.id = `card-${feature.id}`;
  card.dataset.featureId = feature.id;

  const header = el("div", "feature-header");
  const headLeft = el("div");
  const meta = el("div", "feature-meta");
  meta.append(el("span", `badge category-${feature.category}`, t(feature.category) || feature.category));
  const status = el("span", `status-text status-${feature.status.split(" ")[0]}`);
  status.append(el("span", "status-pill"), document.createTextNode(t(feature.status) || feature.status));
  meta.append(status);
  headLeft.append(meta, el("h3", "feature-title", feature.title));
  header.append(headLeft);
  if (canModerate) {
    const del = el("button", "delete-feature-btn", "🗑");
    del.type = "button";
    del.title = t("deleteTitle");
    del.dataset.writeControl = "";
    del.dataset.focusKey = "delete";
    del.addEventListener("click", () => {
      if (!canModerate || !confirm(t("deleteConfirm"))) return;
      void mutate(feature, `/features/${encodeURIComponent(feature.id)}`, { method: "DELETE" }, { refresh: true, message: t("deleted") });
    });
    header.append(del);
  }
  card.append(header, el("div", "feature-content", feature.textContent));

  const commentsSection = el("div", "comments-section");
  const comments = feature.comments || [];
  if (comments.length) {
    for (const c of comments.slice(0, view.expanded ? comments.length : COMMENT_PREVIEW)) commentsSection.append(commentNode(feature, c));
    if (!view.expanded && comments.length > COMMENT_PREVIEW) {
      const more = el("button", "comment-more toggle-comments-btn",
        t("showAll", { count: comments.length }));
      more.type = "button";
      more.addEventListener("click", () => {
        view.expanded = true;
        commentsSection.replaceChildren(...comments.map((c) => commentNode(feature, c)));
        setCardPending(feature.id);
      });
      commentsSection.append(more);
    }
  } else {
    commentsSection.append(el("div", "no-comments", t("noComments")));
  }
  if (view.open ?? comments.length > 0) commentsSection.classList.add("visible");

  const footer = el("div", "feature-footer");
  const left = el("span", "feature-meta author-meta");
  left.append(authorMeta(feature.createdBy, feature.createdDate),
    document.createTextNode("•"));
  const toggle = el("button", "toggle-comments-btn", t(comments.length === 1 ? "oneComment" : "manyComments", { count: comments.length }));
  toggle.type = "button";
  toggle.dataset.focusKey = "comments";
  toggle.addEventListener("click", () => { view.open = commentsSection.classList.toggle("visible"); });
  left.append(toggle);

  const upvote = el("button", `upvote-btn${feature.upvotedByMe ? " voted" : ""}`);
  upvote.type = "button";
  upvote.title = t("upvoteRequest");
  upvote.append(el("span", "", "▲"), el("span", "", String(feature.amountOfUpvotes || 0)));
  upvote.dataset.writeControl = "";
  upvote.dataset.focusKey = "vote";
  upvote.addEventListener("click", () => {
    void mutate(feature, `/features/${encodeURIComponent(feature.id)}/upvote`, { method: "POST" }, {
      refresh: filters.sort === "popular",
      message: (updated) => updated.upvotedByMe ? t("upvoted") : t("voteRemoved"),
    });
  });
  footer.append(left, upvote);
  card.append(footer);

  if (canModerate) {
    const row = el("div", "admin-row");
    row.append(document.createTextNode(t("statusLine", { status: "" }).trim()));
    const select = el("select");
    for (const s of STATUSES) {
      const opt = el("option", "", t(s));
      opt.value = s;
      opt.selected = s === feature.status;
      select.append(opt);
    }
    select.dataset.writeControl = "";
    select.dataset.focusKey = "status";
    select.addEventListener("change", () => {
      if (!canModerate) return;
      const value = select.value;
      void mutate(feature, `/features/${encodeURIComponent(feature.id)}/status`, {
        method: "PATCH", body: JSON.stringify({ status: value }),
      }, {
        refresh: true,
        message: (updated) => t("statusLine", { status: t(updated.status) || updated.status }),
        onFailure: () => { select.value = feature.status; },
      });
    });
    row.append(select);
    card.append(row);
  }

  card.append(commentsSection);

  const form = el("form", "add-comment-form");
  const label = el("label", "", t("commentLabel"));
  const input = el("input");
  input.type = "text";
  input.maxLength = 1000;
  input.placeholder = t("commentPlaceholder");
  input.required = true;
  input.value = view.draft;
  input.dataset.focusKey = "draft";
  input.addEventListener("input", () => { view.draft = input.value; });
  const post = el("button", "primary-btn", t("post"));
  post.type = "submit";
  form.append(label, input, post);
  post.dataset.writeControl = "";
  post.dataset.focusKey = "post";
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const sent = input.value;
    void mutate(feature, `/features/${encodeURIComponent(feature.id)}/comments`, {
      method: "POST", body: JSON.stringify({ text: sent }),
    }, {
      message: t("posted"),
      onSuccess: () => {
        view.open = true;
        if (view.draft === sent) view.draft = "";
      },
    });
  });
  card.append(form);
  return card;
}

function renderFeatures() {
  const active = document.activeElement;
  const activeId = active?.closest?.("[data-feature-id]")?.dataset.featureId;
  const focusKey = active?.dataset.focusKey;
  const selection = typeof active?.selectionStart === "number" ? [active.selectionStart, active.selectionEnd] : null;
  const liveIds = new Set(state.rows.map((row) => row.id));
  for (const [id, entry] of cardCache) {
    if (!liveIds.has(id)) {
      entry.node.remove();
      cardCache.delete(id);
    }
  }
  if (!state.rows.length) {
    featuresList.replaceChildren(el("div", "empty-state", t("empty")));
    return;
  }
  // Keyed reconciliation: unchanged cards and their text inputs stay mounted.
  let cursor = featuresList.firstChild;
  for (const row of state.rows) {
    const signature = JSON.stringify(row);
    let entry = cardCache.get(row.id);
    if (!entry || entry.signature !== signature || entry.canModerate !== canModerate) {
      const node = cardNode(row);
      if (entry && cursor === entry.node) cursor = entry.node.nextSibling;
      entry?.node.remove();
      cardCache.set(row.id, entry = { node, signature, canModerate });
    }
    if (entry.node !== cursor) featuresList.insertBefore(entry.node, cursor);
    cursor = entry.node.nextSibling;
    setCardPending(row.id);
  }
  while (cursor) {
    const next = cursor.nextSibling;
    cursor.remove();
    cursor = next;
  }
  if (activeId && focusKey && active !== document.activeElement) {
    const target = [...(cardCache.get(activeId)?.node.querySelectorAll("[data-focus-key]") || [])]
      .find((node) => node.dataset.focusKey === focusKey);
    if (target && !target.disabled) {
      target.focus({ preventScroll: true });
      if (selection && target.setSelectionRange) target.setSelectionRange(...selection);
    }
  }
}

function setRequestFormPending(pending) {
  for (const control of document.getElementById("featureForm").elements) control.disabled = pending;
  openBtn.disabled = pending;
}

openBtn.addEventListener("click", () => {
  if (!requireLogin()) return;
  formContainer.style.display = "block";
  openBtn.style.display = "none";
  document.getElementById("titleInput").focus();
});
document.getElementById("cancelBtn").addEventListener("click", () => {
  formContainer.style.display = "none";
  openBtn.style.display = "";
  document.getElementById("featureForm").reset();
});
for (const [id, key] of [["sortFilter", "sort"], ["categoryFilter", "category"], ["statusFilter", "status"]]) {
  document.getElementById(id).addEventListener("change", (e) => {
    filters[key] = e.target.value;
    state.resetView();
    cardCache.clear();
    featuresList.replaceChildren(el("div", "empty-state", t("loading")));
    void fetchFeatures();
  });
}
document.getElementById("featureForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!requireLogin()) return;
  const write = state.beginWrite(Symbol.for("new-feature"));
  if (!write) return;
  const payload = {
    title: document.getElementById("titleInput").value,
    category: document.getElementById("categoryInput").value,
    textContent: document.getElementById("contentInput").value,
  };
  setRequestFormPending(true);
  try {
    await api("/features", { method: "POST", body: JSON.stringify(payload) }, write.token);
    if (!currentAccount() || !state.finishWrite(write)) return;
    showToast(t("submitted"));
    e.target.reset();
    formContainer.style.display = "none";
    openBtn.style.display = "";
    state.invalidateRead();
    setRequestFormPending(false);
    void fetchFeatures();
  } catch (err) {
    if (!currentAccount() || !state.finishWrite(write)) return;
    showToast(err.status ? err.message : t("generic"));
    setRequestFormPending(false);
    if (!err.status) void fetchFeatures();
    if (err.status === 401) void syncAccount(true);
  }
});

window.addEventListener("storage", () => void syncAccount());
window.addEventListener("pageshow", () => void syncAccount());
window.addEventListener("focus", () => {
  // A separate admin tab can establish the required verified session.
  if (!currentAccount()) return;
  if (me?.role === "admin" && !canModerate && !state.read) void fetchFeatures();
});
await syncAccount();
