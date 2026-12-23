import { docksideText } from "../shared/dockside-playtest.js";
import { viceKeyText } from "./vice-key-mission-i18n.js";

export const DOCKSIDE_SESSION = "tv-dockside-playtest-v1";

export function docksideSessionKey(config = window.__GAME_CONFIG__) {
  return config?.missionStudioMount ? DOCKSIDE_SESSION + ":studio" : DOCKSIDE_SESSION;
}

export async function loadDocksideProfile({ fresh = false } = {}) {
  const config = window.__GAME_CONFIG__;
  const key = docksideSessionKey(config);
  const token = fresh ? null : sessionStorage.getItem(key);
  const res = await fetch((config?.missionStudioMount || "") + "/__dockside-playtest", {
    method: "POST",
    headers: token ? { Authorization: "Bearer " + token } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(viceKeyText(docksideText("dockside.loadingError")));
  const profile = await res.json();
  sessionStorage.setItem(key, profile.token);
  return profile;
}
