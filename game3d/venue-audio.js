import { createVenueBeatDetector, VENUE_EQ_BAND_EDGES_HZ, VENUE_EQ_BAND_COUNT } from "./venue-beat.js";

export { VENUE_EQ_BAND_COUNT };
import { getPlatformConfig, isBundledCapacitorOrigin } from "../shared/platform-runtime.js";

// One song per bar/club (catalog + prompts: assets/music/songs.json).
// The same track plays inside the interior at full clarity and outside as
// spatial audio: muffled through the walls, louder and clearer at the door,
// panned toward the venue. One lazy <audio> element total: nothing is
// fetched until the player is near a venue door or inside, and the src is
// released again after leaving the area, so the 100MB+ music library never
// preloads. Venue files are AAC ~96kbps (~2MB) for fast start.
export const VENUE_TRACKS = {
  bar: { id: "venue-midnight-drop", title: "Midnight Drop", venue: "Midnight Bar",
    src: new URL("../assets/music/interior/midnight-bar/midnight-drop.m4a", import.meta.url).href },
  badInfluence: { id: "venue-bad-influence", title: "Bad Influence", venue: "Bad Influence Nightclub",
    src: new URL("../assets/music/interior/bad-influence/bad-influence.m4a", import.meta.url).href },
  velvetHour: { id: "venue-velvet-swing", title: "Velvet Swing", venue: "The Velvet Hour",
    src: new URL("../assets/music/interior/velvet-hour/velvet-swing.m4a", import.meta.url).href },
  fishBar: { id: "venue-snapper-jack-shuffle", title: "Snapper Jack Shuffle", venue: "Snapper Jack",
    src: new URL("../assets/music/interior/snapper-jack/snapper-jack-shuffle.m4a", import.meta.url).href },
  tikiBar: { id: "venue-neon-tropicana", title: "Neon Tropicana", venue: "Salty Parrot Tiki Bar",
    src: new URL("../assets/music/interior/saltyparrot/NeonTropicana.m4a", import.meta.url).href },
  neonBar: { id: "venue-rusty-anchor", title: "Rusty Anchor", venue: "Rusty Anchor",
    src: new URL("../assets/music/interior/rusty-anchor/Rusty Anchor.m4a", import.meta.url).href },
  clubMarea: { id: "venue-melodia-romantica", title: "Melodia Romantica", venue: "Club Marea Social",
    src: new URL("../assets/music/interior/marea-club-puerto-rico/puerto-rico-MelodiaRomantica.m4a", import.meta.url).href },
};

export const VENUE_HEAR_RADIUS = 45; // metres from the door where the bass starts leaking out
const VENUE_RELEASE_RADIUS = 60;

function resolveSrc(src) {
  if (!isBundledCapacitorOrigin()) return src;
  const { apiBaseUrl } = getPlatformConfig();
  if (!apiBaseUrl) return src;
  try {
    const parsed = new URL(src);
    const idx = parsed.pathname.indexOf("/assets/music/");
    if (idx >= 0) return apiBaseUrl + parsed.pathname.slice(idx);
  } catch { /* keep original */ }
  return src;
}

/** Pure spatial mix for a venue at `distance` metres, `angleDiff` radians off facing. */
export function venueMix(distance, angleDiff = 0, inside = false) {
  if (inside) return { gain: 1, lowpassHz: 18000, pan: 0 };
  const closeness = Math.max(0, Math.min(1, 1 - distance / VENUE_HEAR_RADIUS));
  return {
    gain: Math.pow(closeness, 1.5) * 0.9,
    lowpassHz: 450 + 2600 * closeness * closeness,
    pan: Math.sin(angleDiff) * 0.7,
  };
}

export function createVenueAudio({
  doors = [],
  getContext = () => null,
  isEnabled = () => true,
  getVolume = () => 0.35,
  createAudio = () => new Audio(),
} = {}) {
  const venueDoors = doors.filter(door => VENUE_TRACKS[door.type]);
  let element = null, graph = null, currentType = null, active = false, lastPlayAttempt = 0;

  let beatTap = null, beat = null, beatBins = null, beatTime = -Infinity, beatLevels = null;
  let beatBands = null, eqBins = null, eqEnergy = null, beatConnected = false;

  function clearBeat() {
    if (beatConnected) { graph.gain.disconnect(beatTap); beatConnected = false; }
    if (beatTime === -Infinity) return;
    beat.reset();
    beatTime = -Infinity;
    beatLevels = null;
  }

  function sampleBeat() {
    const ctx = graph?.ctx;
    if (currentType !== "badInfluence" || !active || !isEnabled() ||
        ctx?.state !== "running" || element.paused || element.seeking ||
        element.readyState < 2 || element.muted || element.volume <= 0 ||
        !ctx.createAnalyser) { clearBeat(); return null; }
    if (!beatTap) {
      beatTap = ctx.createAnalyser();
      beatTap.fftSize = 2048;
      beatTap.smoothingTimeConstant = .18;
      beat = createVenueBeatDetector();
      beatBins = new Float32Array(beatTap.frequencyBinCount);
      const binHz = ctx.sampleRate / beatTap.fftSize;
      const indexAt = hz => Math.min(beatBins.length, Math.ceil(hz / binHz));
      beatBands = [40, 165, 850, 3600].map(indexAt);
      eqBins = VENUE_EQ_BAND_EDGES_HZ.map(indexAt);
      eqEnergy = new Float32Array(VENUE_EQ_BAND_COUNT);
    }
    if (!beatConnected) {
      graph.gain.connect(beatTap); // read-only branch; never feed back into the mix
      beatConnected = true;
    }
    const now = ctx.currentTime;
    if (now - beatTime >= .023) {
      beatTime = now;
      beatTap.getFloatFrequencyData(beatBins);
      const power = (start,end) => {
        let sum = 0;
        for (let i = start; i < end; i++) sum += 10 ** (beatBins[i] / 10);
        return end > start ? Math.sqrt(sum / (end-start)) : 0;
      };
      const [low,lowEnd,high,highEnd] = beatBands;
      for (let i=0;i<VENUE_EQ_BAND_COUNT;i++) eqEnergy[i] = power(eqBins[i],eqBins[i+1]);
      beatLevels = beat.update(power(low,lowEnd),power(high,highEnd),now,eqEnergy);
    }
    return beatLevels;
  }

  function ensureElement() {
    if (!element) {
      element = createAudio();
      element.loop = true;
      element.preload = "none";
    }
    return element;
  }

  function ensureGraph() {
    if (graph || !element) return graph;
    const ctx = getContext();
    if (!ctx?.createMediaElementSource) return null;
    try {
      const source = ctx.createMediaElementSource(element);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const gain = ctx.createGain();
      source.connect(filter);
      if (panner) { filter.connect(panner); panner.connect(gain); }
      else filter.connect(gain);
      gain.connect(ctx.destination);
      graph = { ctx, filter, panner, gain };
    } catch { graph = null; }
    return graph;
  }

  function stop(release) {
    active = false;
    clearBeat();
    if (!element) return;
    element.pause();
    if (release && currentType) {
      element.removeAttribute?.("src");
      element.load?.();
      currentType = null;
    }
  }

  return {
    get active() { return active; },
    get currentType() { return currentType; },
    sampleBeat,
    /** Returns true while venue music is audible (caller ducks/pauses outdoor music). */
    update({ player, interiorType = null, inactive = false } = {}) {
      if (inactive || !isEnabled() || !player) { stop(false); return false; }
      if (interiorType !== "badInfluence") clearBeat();
      let type = null, distance = 0, angleDiff = 0;
      const inside = Boolean(interiorType && VENUE_TRACKS[interiorType]);
      if (inside) {
        type = interiorType;
      } else if (!interiorType) {
        let best = null;
        for (const door of venueDoors) {
          const d = Math.hypot(player.x - door.x, player.z - door.z);
          if (!best || d < best.d) best = { door, d };
        }
        if (best && best.d <= VENUE_HEAR_RADIUS) {
          type = best.door.type;
          distance = best.d;
          const doorAngle = Math.atan2(best.door.x - player.x, best.door.z - player.z);
          angleDiff = Math.atan2(Math.sin(doorAngle - (player.heading || 0)), Math.cos(doorAngle - (player.heading || 0)));
        } else if (best && best.d > VENUE_RELEASE_RADIUS) {
          stop(true);
          return false;
        }
      }
      if (!type) { stop(false); return false; }

      const audio = ensureElement();
      if (currentType !== type) {
        clearBeat();
        currentType = type;
        audio.src = resolveSrc(VENUE_TRACKS[type].src);
      }
      const mix = venueMix(distance, angleDiff, inside);
      audio.volume = Math.max(0, Math.min(1, getVolume()));
      const nodes = ensureGraph();
      if (nodes) {
        nodes.gain.gain.value = mix.gain;
        nodes.filter.frequency.value = mix.lowpassHz;
        if (nodes.panner) nodes.panner.pan.value = mix.pan;
      } else {
        // No WebAudio graph yet: distance volume only, no muffle/pan.
        audio.volume = Math.max(0, Math.min(1, getVolume() * mix.gain));
      }
      const ctx = getContext();
      if (ctx?.state === "suspended") ctx.resume?.()?.catch?.(() => {});
      if (audio.paused && Date.now() - lastPlayAttempt > 1000) {
        lastPlayAttempt = Date.now();
        audio.play?.()?.catch?.(() => {});
      }
      active = mix.gain > 0.05; // only duck outdoor music once clearly audible
      return active;
    },
    stop: () => stop(true),
  };
}
