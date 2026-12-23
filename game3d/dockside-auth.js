import { docksideText } from "../shared/dockside-playtest.js";
import { viceKeyText } from "./vice-key-mission-i18n.js";
const t = (key, vars) => viceKeyText(docksideText(key, vars));
export const DOCKSIDE_SESSION = "tv-dockside-playtest-v1";

export async function loadDocksideProfile({ fresh = false } = {}) {
  const token = fresh ? null : sessionStorage.getItem(DOCKSIDE_SESSION);
  const res = await fetch("/__dockside-playtest", {
    method: "POST",
    headers: token ? { Authorization: "Bearer " + token } : {},
    cache: "no-store",
  });
  if (!res.ok) throw new Error(t("dockside.loadingError"));
  const profile = await res.json();
  sessionStorage.setItem(DOCKSIDE_SESSION, profile.token);
  return profile;
}

