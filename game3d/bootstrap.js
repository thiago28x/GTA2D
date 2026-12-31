import { gamePage, setupLoadingFullscreen } from "./mobile-orientation.js";
import { isBundledCapacitorOrigin, setNativeGameMode } from "../shared/platform-runtime.js";
import { currentLanguage, translateStaticUi } from "../shared/ui-locale.js";
import { bootText } from "./boot-copy.js";
import { setLoadProgress, finishLoading, waitForFirstFrame } from "./loading.js";
import { requireAuth } from "./auth.js";
import { requestBundledRegionMap, requestRegionMap } from "../shared/region-map-request.js";
import { DEFAULT_REGION_ID, getRegion } from "../shared/regions.js";
import { prepareDevResume } from "./dev-resume.js";
import { gameplayProfile } from "../shared/gameplay-profile.js";

function fetchMap(regionId) {
  performance.mark("tv:map-request-start");
  const config = window.__GAME_CONFIG__;
  const req = isBundledCapacitorOrigin()
    ? requestBundledRegionMap(regionId, { apiUrl: config?.apiUrl })
    : requestRegionMap(regionId, { baseUrl: config?.missionStudioMount ? config?.apiUrl : undefined });
  return req.then(result => {
    performance.mark("tv:map-request-end");
    return result;
  });
}

export async function startGame() {
  performance.mark("tv:boot-start");
  const language = currentLanguage();
  document.documentElement.lang = language === "pt" ? "pt-BR" : language;
  const page = gamePage();
  document.getElementById("changeIslandBtn").onclick = () => {
    setNativeGameMode(false);
    page.location.assign("lobby.html");
  };
  const loadingScreen = document.getElementById("loadingScreen");
  if (loadingScreen) translateStaticUi(loadingScreen, (copy) => bootText(copy));
  setupLoadingFullscreen(document.getElementById("loadingFullscreen"), bootText("Retry fullscreen"));
  setLoadProgress(8, "Authenticating...");

  const params = new URLSearchParams(location.search);
  const offline = params.get("offline") === "1";
  const config = window.__GAME_CONFIG__;
  const wantsLocalReplay = params.get("playtest") === "dockside" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const docksideSession = !offline && (config?.docksidePlaytest || wantsLocalReplay)
    ? await import("./dockside-session.js") : null;
  let replay = false;
  if (docksideSession && wantsLocalReplay) {
    try { replay = Boolean(sessionStorage.getItem(docksideSession.DOCKSIDE_SESSION)); } catch {}
  }
  const dockside = config?.docksidePlaytest || replay;
  let regionId = dockside ? DEFAULT_REGION_ID : getRegion(params.get("regionId"))?.id || DEFAULT_REGION_ID;
  const resume = dockside ? null : prepareDevResume(params, regionId);
  const arrivalRegion = config?.storyArrivalRegion;
  const crossing = dockside && !offline && arrivalRegion && params.get("regionId") === arrivalRegion;

  // A reconnect may open while Bun is still restarting. Wait for /me before
  // requesting the map so a restart response can't masquerade as an island.
  const mapLoading = resume || crossing ? null : fetchMap(regionId);
  performance.mark("tv:auth-start");
  if (dockside && !offline) {
    window.__AUTH__ = await docksideSession.loadDocksideProfile();
    window.__GAME_CONFIG__ ??= {};
    window.__GAME_CONFIG__.docksidePlaytest = true;
    window.__GAME_CONFIG__.wakeUpBroke = window.__AUTH__.wakeUpBroke === true;
    if (crossing) {
      if (window.__AUTH__.crossingRegionId !== arrivalRegion) {
        page.location.replace(new URL("./game.html", location.href).href);
        return;
      }
      regionId = arrivalRegion;
    }
  } else {
    window.__AUTH__ = offline ? null : await requireAuth({ retryUntil: resume?.until });
  }
  if (window.__AUTH__) window.__AUTH__.user = gameplayProfile(window.__AUTH__.user);
  if (resume && (!resume.until || window.__AUTH__?.user?.id !== resume.userId || Date.now() >= resume.until)) {
    page.location.replace("lobby.html");
    return;
  }
  performance.mark("tv:auth-end");
  window.__DEV_RESUME__ = resume;
  window.__GAME_ACTIVE_REGION_ID__ = regionId;
  const mapName = regionId === DEFAULT_REGION_ID ? "Vice Keys" : getRegion(regionId)?.name;
  if (mapName) page.document.title = document.title = bootText("Turbo Vice - Map: ${name}", { name: mapName });
  window.__GAME_MAP_LOADING__ = mapLoading || fetchMap(regionId);

  setLoadProgress(20, "Loading game modules...");
  performance.mark("tv:modules-start");
  const game = await import("./main.js");
  performance.mark("tv:modules-evaluated");
  setLoadProgress(96, "Entering the city...");
  await waitForFirstFrame(game.gameReady);
  finishLoading("Welcome to Turbo Vice");
  performance.mark("tv:boot-ready");
}
