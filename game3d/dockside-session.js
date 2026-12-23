import { docksideText } from "../shared/dockside-playtest.js";
import { viceKeyText } from "./vice-key-mission-i18n.js";

export const DOCKSIDE_SESSION = "tv-dockside-playtest-v1";

export async function loadDocksideProfile({ fresh = false } = {}) {
  const token = fresh ? null : sessionStorage.getItem(DOCKSIDE_SESSION);
  const res = await fetch("/__dockside-playtest", {
    method: "POST",
    headers: token ? { Authorization: "Bearer " + token } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(viceKeyText(docksideText("dockside.loadingError")));
  const profile = await res.json();
  sessionStorage.setItem(DOCKSIDE_SESSION, profile.token);
  return profile;
}
