// Feature requests page — same flow as Waifu Dungeon's features.html:
// list with sort/category/status filters, submit, upvote, comments,
// comment upvotes; admins also get a status picker and delete.
import { API_URL, getToken } from "./game3d/auth.js";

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

let me = null;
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

async function api(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const field = ({
      "Title needs at least 3 characters.": "tooShort",
      "Details are required.": "noDetails",
      "Comment text required.": "noComment",
    })[body.message];
    const e = new Error((language === "en" && body.message) || t(field || body.error) || t("generic"));
    e.status = res.status;
    throw e;
  }
  return body;
}

function requireLogin() {
  if (me) return true;
  showToast(t("loginFirst"));
  setTimeout(() => { location.href = entryUrl("landing.html", language); }, 700);
  return false;
}

async function loadMe() {
  if (!getToken()) {
    document.getElementById("loginLink").hidden = false;
    return;
  }
  try {
    me = (await api("/me")).user;
    document.getElementById("whoami").textContent = me.username;
  } catch {
    document.getElementById("loginLink").hidden = false;
  }
}

async function fetchFeatures() {
  const params = new URLSearchParams({ sort: filters.sort });
  if (filters.category) params.set("category", filters.category);
  if (filters.status) params.set("status", filters.status);
  try {
    renderFeatures(await api(`/features?${params}`));
  } catch {
    featuresList.replaceChildren(el("div", "empty-state", t("loadFailed")));
  }
}

function avatarNode(author) {
  const name = author?.username || t("anonymous");
  const url = author?.avatar;
  if (url && (/^\//.test(url) || /^https?:\/\//.test(url))) {
    const img = el("img", "avatar");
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
  vote.addEventListener("click", async () => {
    if (!requireLogin()) return;
    try {
      const updated = await api(`/features/${feature.id}/comments/${comment.id}/upvote`, { method: "POST" });
      replaceCard(updated, true);
    } catch (e) { showToast(e.message); }
  });
  header.append(vote);
  item.append(header, el("div", "comment-text", comment.text));
  return item;
}

function cardNode(feature, keepCommentsOpen = false) {
  const card = el("article", "feature-card");
  card.id = `card-${feature.id}`;

  const header = el("div", "feature-header");
  const headLeft = el("div");
  const meta = el("div", "feature-meta");
  meta.append(el("span", `badge category-${feature.category}`, t(feature.category) || feature.category));
  const status = el("span", `status-text status-${feature.status.split(" ")[0]}`);
  status.append(el("span", "status-pill"), document.createTextNode(t(feature.status) || feature.status));
  meta.append(status);
  headLeft.append(meta, el("h3", "feature-title", feature.title));
  header.append(headLeft);
  if (me?.role === "admin") {
    const del = el("button", "delete-feature-btn", "🗑");
    del.type = "button";
    del.title = t("deleteTitle");
    del.addEventListener("click", async () => {
      if (!confirm(t("deleteConfirm"))) return;
      try {
        await api(`/features/${feature.id}`, { method: "DELETE" });
        card.remove();
        showToast(t("deleted"));
      } catch (e) { showToast(e.message); }
    });
    header.append(del);
  }
  card.append(header, el("div", "feature-content", feature.textContent));

  const commentsSection = el("div", "comments-section");
  const comments = feature.comments || [];
  if (comments.length) {
    for (const c of comments.slice(0, COMMENT_PREVIEW)) commentsSection.append(commentNode(feature, c));
    if (comments.length > COMMENT_PREVIEW) {
      const more = el("button", "comment-more toggle-comments-btn",
        t("showAll", { count: comments.length }));
      more.type = "button";
      more.addEventListener("click", () => {
        commentsSection.replaceChildren(...comments.map((c) => commentNode(feature, c)));
      });
      commentsSection.append(more);
    }
  } else {
    commentsSection.append(el("div", "no-comments", t("noComments")));
  }
  if (keepCommentsOpen || comments.length > 0) commentsSection.classList.add("visible");

  const footer = el("div", "feature-footer");
  const left = el("span", "feature-meta author-meta");
  left.append(authorMeta(feature.createdBy, feature.createdDate),
    document.createTextNode("•"));
  const toggle = el("button", "toggle-comments-btn", t(comments.length === 1 ? "oneComment" : "manyComments", { count: comments.length }));
  toggle.type = "button";
  toggle.addEventListener("click", () => commentsSection.classList.toggle("visible"));
  left.append(toggle);

  const upvote = el("button", `upvote-btn${feature.upvotedByMe ? " voted" : ""}`);
  upvote.type = "button";
  upvote.title = t("upvoteRequest");
  upvote.append(el("span", "", "▲"), el("span", "", String(feature.amountOfUpvotes || 0)));
  upvote.addEventListener("click", async () => {
    if (!requireLogin()) return;
    try {
      const updated = await api(`/features/${feature.id}/upvote`, { method: "POST" });
      replaceCard(updated, commentsSection.classList.contains("visible"));
      showToast(updated.upvotedByMe ? t("upvoted") : t("voteRemoved"));
    } catch (e) { showToast(e.message); }
  });
  footer.append(left, upvote);
  card.append(footer);

  if (me?.role === "admin") {
    const row = el("div", "admin-row");
    row.append(document.createTextNode(t("statusLine", { status: "" }).trim()));
    const select = el("select");
    for (const s of STATUSES) {
      const opt = el("option", "", t(s));
      opt.value = s;
      opt.selected = s === feature.status;
      select.append(opt);
    }
    select.addEventListener("change", async () => {
      try {
        const updated = await api(`/features/${feature.id}/status`, {
          method: "PATCH", body: JSON.stringify({ status: select.value }),
        });
        replaceCard(updated, commentsSection.classList.contains("visible"));
        showToast(t("statusLine", { status: t(updated.status) || updated.status }));
      } catch (e) { showToast(e.message); select.value = feature.status; }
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
  const post = el("button", "primary-btn", t("post"));
  post.type = "submit";
  form.append(label, input, post);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!requireLogin()) return;
    post.disabled = true;
    try {
      const updated = await api(`/features/${feature.id}/comments`, {
        method: "POST", body: JSON.stringify({ text: input.value }),
      });
      replaceCard(updated, true);
      showToast(t("posted"));
    } catch (err) {
      showToast(err.message);
      post.disabled = false;
    }
  });
  card.append(form);
  return card;
}

function replaceCard(feature, keepCommentsOpen) {
  document.getElementById(`card-${feature.id}`)
    ?.replaceWith(cardNode(feature, keepCommentsOpen));
}

function renderFeatures(features) {
  if (!features.length) {
    featuresList.replaceChildren(el("div", "empty-state",
      t("empty")));
    return;
  }
  featuresList.replaceChildren(...features.map((f) => cardNode(f)));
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
    fetchFeatures();
  });
}
document.getElementById("featureForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!requireLogin()) return;
  const submit = document.getElementById("submitBtn");
  submit.disabled = true;
  try {
    await api("/features", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("titleInput").value,
        category: document.getElementById("categoryInput").value,
        textContent: document.getElementById("contentInput").value,
      }),
    });
    showToast(t("submitted"));
    e.target.reset();
    formContainer.style.display = "none";
    openBtn.style.display = "";
    fetchFeatures();
  } catch (err) {
    showToast(err.message);
  } finally {
    submit.disabled = false;
  }
});

await loadMe();
fetchFeatures();
