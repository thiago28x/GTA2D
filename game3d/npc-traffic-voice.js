import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";
import { FEMALE_PRESETS } from "../shared/driver-profiles.js";
import { NPC_TRAFFIC_VOICE_RADIUS } from "../shared/npc-traffic-voice.js";

const RATE = 22050;
const GAP = Math.round(RATE * 0.014);
const bankByContext = new WeakMap();
const higherDriverPresets = new Set(FEMALE_PRESETS);
const REGISTERS = [
  [{ pitch: 228, tract: .91, rate: .95 }, { pitch: 262, tract: .97, rate: 1 }, { pitch: 289, tract: 1.03, rate: 1.035 }],
  [{ pitch: 324, tract: 1.04, rate: .965 }, { pitch: 352, tract: 1.09, rate: 1 }, { pitch: 379, tract: 1.14, rate: 1.035 }],
];
const VOWELS = { uh: [410, 1110], eh: [550, 1840], ah: [760, 1410], ee: [310, 2200], oh: [475, 960], oo: [325, 875] };
// One or two nonsense syllables: seconds, start/crest/end relative pitch,
// start/end vowel, plus an optional last vowel for a diphthong.
const CUES = {
  near: { volume: .175, phrases: [
    [[.116, .89, 1.24, 1.53, "uh", "eh"]],
    [[.052, .80, 1.02, 1.12, "oo", "eh"], [.068, 1.1, 1.36, 1.34, "eh", "ee"]],
    [[.130, .94, 1.39, 1.16, "oh", "eh"]],
  ] },
  hit: { volume: .23, phrases: [
    [[.150, 1.20, 1.49, .74, "uh", "ah"]],
    [[.110, 1.38, 1.42, .92, "eh", "oh"]],
    [[.081, 1.16, 1.41, .92, "oo", "ah"], [.056, 1.03, 1.08, .72, "uh", "oh"]],
  ] },
  alarm: { volume: .18, phrases: [
    [[.100, 1.08, 1.48, 1.2, "eh", "ah"], [.070, 1.16, 1.38, 1.08, "eh", "oo"]],
    [[.133, 1.03, 1.47, 1.25, "oh", "eh"]],
    [[.074, 1.14, 1.48, 1.38, "uh", "ee"], [.083, 1.31, 1.34, .92, "ee", "ah"]],
  ] },
  // The wire calls this “stolen”; the short aspirated vowel is only for a carjack.
  stolen: { volume: .215, breath: .33, phrases: [
    [[.161, .87, 1.34, 1.13, "eh", "ee"]],
    [[.174, .96, 1.42, .99, "ah", "ee"]],
    [[.181, .91, 1.37, 1.16, "eh", "ee"]],
  ] },
  riderLaunch: { volume: .21, breath: .10, phrases: [
    [[.287, 1.07, 1.55, .68, "uh", "ah", "oh"]],
    [[.312, 1.02, 1.48, .73, "oh", "ah", "oo"]],
    [[.328, 1.12, 1.60, .63, "eh", "ah", "uh"]],
  ] },
  overboard: { volume: .22, breath: .29, phrases: [
    [[.170, 1.08, 1.60, .94, "eh", "ah"], [.125, .96, 1.13, .62, "uh", "oo"]],
    [[.151, 1.18, 1.65, .93, "uh", "ah"], [.147, .98, 1.06, .62, "oh", "oo"]],
    [[.199, 1.02, 1.52, 1.03, "eh", "ah", "oh"], [.113, .96, 1.02, .67, "uh", "oo"]],
  ] },
  cheer: { volume: .14, phrases: [
    [[.225, .97, 1.41, 1.08, "ee", "eh", "ee"]],
    [[.195, 1.07, 1.36, .99, "ee", "ah", "ee"]],
    [[.246, .97, 1.48, 1.18, "ee", "eh", "ee"]],
  ], higherPhrases: [
    [[.199, 1.13, 1.55, 1.31, "ee", "eh", "ee"]],
    [[.219, 1.09, 1.57, 1.24, "ee", "ah", "ee"]],
    [[.229, 1.13, 1.63, 1.26, "ee", "eh", "ee"]],
  ] },
  companion: { volume: .126, phrases: [
    [[.083,.95,1.17,1.06,"ah","eh"],[.073,1.02,1.15,.98,"eh","ee"],[.094,1.06,1.13,.89,"oh","uh"]],
    [[.106,.92,1.11,.98,"oo","eh"],[.112,.99,1.14,.84,"eh","oh"]],
    [[.088,.99,1.16,1.08,"eh","ah"],[.074,1.05,1.24,1.13,"oh","ee"],[.113,1.09,1.14,.91,"ee","eh"]],
  ] },
  companionWarm: { volume: .134, phrases: [
    [[.096,1.06,1.36,1.20,"ah","ee"],[.078,1.18,1.29,1.03,"eh","ee"],[.114,1.12,1.31,.97,"oh","eh"]],
    [[.123,1.02,1.29,1.20,"ee","eh"],[.093,1.24,1.37,.99,"eh","ah"]],
  ] },
  companionDry: { volume: .13, breath: .16, phrases: [
    [[.082,1.10,1.27,1.04,"eh","ah"],[.114,1.05,1.20,.77,"oh","uh"]],
    [[.098,1.15,1.35,.93,"ah","eh"],[.072,.91,1.02,.85,"uh","oh"]],
  ] },
  // Player effort grunts, played at distance 0 for the local player.
  jump: { volume: .13, breath: .18, phrases: [
    [[.105, .92, 1.28, 1.08, "uh", "eh"]],
    [[.092, .98, 1.34, 1.12, "oo", "eh"]],
    [[.118, .88, 1.22, 1.02, "uh", "oh"]],
  ] },
  land: { volume: .15, breath: .22, phrases: [
    [[.125, 1.05, 1.18, .72, "uh", "oh"]],
    [[.110, 1.12, 1.24, .78, "eh", "uh"]],
  ] },
  greet: { volume: .106, phrases: [
    [[.079, .94, 1.16, 1.01, "eh", "ee"], [.081, 1.05, 1.15, .92, "oh", "eh"]],
    [[.068, .94, 1.2, 1.08, "ah", "eh"], [.095, 1.06, 1.15, 1.04, "eh", "oo"]],
    [[.089, .91, 1.13, 1.07, "oo", "eh"], [.079, 1.05, 1.24, 1.12, "eh", "ah"]],
  ] },
};
let reactionSequence = 0;

function speakerHash(id) {
  let hash = 0;
  for (const c of String(id)) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) | 0;
  return hash >>> 0;
}

function formant(freq, center, spread) {
  return Math.exp(-0.5 * ((freq - center) / spread) ** 2);
}

function buildClip(ctx, phrase, voice, breath = 0) {
  const len = phrase.reduce((sum, note) => sum + Math.round(note[0] * RATE), 0) + (phrase.length - 1) * GAP;
  const buffer = ctx.createBuffer(1, len, RATE);
  const samples = buffer.getChannelData(0);
  let offset = 0;
  let peak = 0;
  for (const [seconds, start, crest, end, a, b, c] of phrase) {
    const count = Math.round(seconds * RATE);
    const [a1, a2] = VOWELS[a], [b1, b2] = VOWELS[b], [c1, c2] = VOWELS[c ?? b];
    let phase = 0;
    let air = 0;
    let noise = 9187;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const rise = t < .29;
      const mix = rise ? t / .29 : (t - .29) / .71;
      const pitch = voice.pitch * (rise ? start + (crest - start) * mix : crest + (end - crest) * mix);
      phase += 2 * Math.PI * pitch / RATE;
      // Quick Y onset, held vowel, then the bright ending of a drawn-out “yay”.
      const vowel = c ? Math.min(1, t / .13) : t;
      const jaw = vowel * vowel * (3 - 2 * vowel);
      const tail = c ? Math.max(0, (t - .46) / .54) ** 2 : 0;
      const f1 = (a1 + (b1 - a1) * jaw + (c1 - b1) * tail) * voice.tract;
      const f2 = (a2 + (b2 - a2) * jaw + (c2 - b2) * tail) * voice.tract;
      const f3 = 2710 * voice.tract;
      const attack = Math.min(1, t / .095);
      const release = Math.min(1, (1 - t) / .60);
      let sample = 0;
      for (let h = 1; h <= 12; h++) {
        const hz = pitch * h;
        const weight = .14 / h + .8 * formant(hz, f1, 150)
          + .42 * formant(hz, f2, 235) + .16 * formant(hz, f3, 340);
        sample += Math.sin(phase * h) * weight;
      }
      if (breath && t < .23) {
        noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
        air += .36 * (noise / 2147483648 - 1 - air);
        const onset = 1 - t / .23;
        sample = sample * (1 - .85 * onset) + air * breath * 4.0 * onset;
      }
      const value = sample * attack * release ** 1.65;
      samples[offset + i] = value;
      peak = Math.max(peak, Math.abs(value));
    }
    offset += count + GAP;
  }
  for (let i = 0; i < len; i++) samples[i] *= .90 / peak;
  return buffer;
}

export function hasHighNpcVoice(presetId, body = NPC_PRESETS_BY_ID[presetId]?.body) {
  return body === "woman" || body === "glam" || higherDriverPresets.has(presetId);
}

export function playNpcVoice(ctx, output, { cue, npcId, presetId, body }, distance, {handle=false}={}) {
  if (!ctx || ctx.state !== "running" || !output || !Number.isFinite(distance) ||
      distance >= NPC_TRAFFIC_VOICE_RADIUS || !Object.hasOwn(CUES, cue)) return false;
  const register = hasHighNpcVoice(presetId, body) ? 1 : 0;
  const hash = speakerHash(npcId);
  const index = hash % REGISTERS[register].length;
  const voice = REGISTERS[register][index];
  const { phrases: standardPhrases, higherPhrases, volume, breath } = CUES[cue];
  const phrases = (register && higherPhrases) || standardPhrases;
  const phraseIndex = ((hash >>> 5) + reactionSequence++) % phrases.length;
  let bank = bankByContext.get(ctx);
  if (!bank) {
    bank = new Map();
    bankByContext.set(ctx, bank);
  }
  const key = `${cue}:${register}:${index}:${phraseIndex}`;
  if (!bank.has(key)) bank.set(key, buildClip(ctx, phrases[phraseIndex], voice, breath));
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  const falloff = Math.max(0, 1 - distance / NPC_TRAFFIC_VOICE_RADIUS);
  gain.gain.value = volume * falloff ** 1.45;
  source.buffer = bank.get(key);
  source.playbackRate.value = voice.rate;
  source.connect(gain);
  gain.connect(output);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start();
  return handle ? ()=>{
    if(ctx.state==="closed")return;
    const now=ctx.currentTime;
    gain.gain.setTargetAtTime(0,now,.012);
    try {source.stop(now+.04);} catch {}
  } : true;
}
