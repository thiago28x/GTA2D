import { gamePage, setupLoadingFullscreen } from "./mobile-orientation.js";
import { GAME_LANGUAGE, gameText, translateGameMarkup } from "./game-ui-locale.js";
import { setLoadProgress, finishLoading, showLoadError } from "./loading.js";
import { requireAuth } from "./auth.js";
import { fetchRegionMap } from "../shared/island-map-schema.js";
import { DEFAULT_REGION_ID, getRegion } from "../shared/regions.js";
import { prepareDevResume } from "./dev-resume.js";
import { DOCKSIDE_SESSION, loadDocksideProfile } from "./dockside-auth.js";

document.documentElement.lang = GAME_LANGUAGE === "pt" ? "pt-BR" : GAME_LANGUAGE;
gamePage().document.documentElement.lang = document.documentElement.lang;
try {
  await startGame();
} catch (error) {
  console.error("Game failed to load.", error);
  showLoadError("Could not load the game. Please refresh and try again.");
}

async function startGame() {
  const page = gamePage();
  document.getElementById("changeIslandBtn").onclick = () => page.location.assign("lobby.html");
  translateGameMarkup(document.body);
  setupLoadingFullscreen(document.getElementById("loadingFullscreen"), gameText("Retry fullscreen"));
  setLoadProgress(8, "Authenticating...");
  const params = new URLSearchParams(location.search);
  // Replay uses a canonical URL and a tab-local test token. Validate it
  // via the same protected loopback endpoint even if this document
  // navigation omitted its injected playtest UI flag.
  const replay = params.get("playtest") === "dockside" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
    Boolean(sessionStorage.getItem(DOCKSIDE_SESSION));
  const dockside = window.__GAME_CONFIG__?.docksidePlaytest || replay;
  let regionId = dockside ? DEFAULT_REGION_ID : getRegion(params.get("regionId"))?.id || DEFAULT_REGION_ID;
  const resume = dockside ? null : prepareDevResume(params, regionId);
  const offline = params.get("offline") === "1";
  const arrivalRegion = window.__GAME_CONFIG__?.storyArrivalRegion;
  const crossing = dockside && !offline && arrivalRegion && params.get("regionId") === arrivalRegion;
  // A reconnect may open while Bun is still restarting. In that case,
  // wait for /me before reading the map so we don't render its fallback.
  const mapLoading = resume || crossing ? null : fetchRegionMap(regionId);
  if (dockside && !offline) {
    window.__AUTH__ = await loadDocksideProfile();
    window.__GAME_CONFIG__ ??= {};
    window.__GAME_CONFIG__.docksidePlaytest = true;
    window.__GAME_CONFIG__.wakeUpBroke = window.__AUTH__.wakeUpBroke === true;
    if (crossing) {
      if (window.__AUTH__.crossingRegionId !== arrivalRegion) {
        page.location.replace(new URL("./game.html", location.href).href);
        await new Promise(() => { });
      }
      regionId = arrivalRegion;
    }
  } else {
    window.__AUTH__ = offline ? null : await requireAuth({ retryUntil: resume?.until });
  }
  if (resume && (!resume.until || window.__AUTH__?.user?.id !== resume.userId || Date.now() >= resume.until)) {
    page.location.replace("lobby.html");
    await new Promise(() => { });
  }
  window.__DEV_RESUME__ = resume;
  window.__GAME_ACTIVE_REGION_ID__ = regionId;
  const mapName = regionId === DEFAULT_REGION_ID ? "Vice Keys" : getRegion(regionId)?.name;
  if (mapName) page.document.title = document.title = gameText("Turbo Vice - Map: " + mapName);
  window.__GAME_MAP_LOADING__ = mapLoading || fetchRegionMap(regionId);

  setLoadProgress(20, "Loading game modules...");
  const game = await import("./main.js");

  setLoadProgress(96, "Entering the city...");
  await game.gameReady;
  finishLoading("Welcome to Turbo Vice");
}
