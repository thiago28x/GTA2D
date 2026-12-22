import { NPC_TRAFFIC_VOICE_RADIUS } from "../shared/npc-traffic-voice.js";

const RATE = 22050;
const bankByContext = new WeakMap();
const VOICES = [
  { pitch: 238, tract: 0.92, rate: 0.95 },
  { pitch: 292, tract: 1.0, rate: 1.0 },
  { pitch: 354, tract: 1.08, rate: 1.05 },
];

function voiceIndex(id) {
  let hash = 0;
  for (const c of String(id)) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) | 0;
  return (hash >>> 0) % VOICES.length;
}

function formant(freq, center, spread) {
  return Math.exp(-0.5 * ((freq - center) / spread) ** 2);
}

function buildClip(ctx, cue, voice) {
  // A tiny voiced source with moving vowel formants, not a sampled voice.
  // "Eh?" lifts and relaxes; "wah!" opens quickly and drops away.
  const hit = cue === "hit";
  const len = Math.round(RATE * (hit ? 0.15 : 0.115));
  const buffer = ctx.createBuffer(1, len, RATE);
  const samples = buffer.getChannelData(0);
  let phase = 0;
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const t = i / (len - 1);
    const sweep = hit ? 1.21 + 0.37 * Math.sin(Math.PI * Math.min(t / 0.39, 1)) - 0.43 * t : 0.87 + 0.72 * t;
    const pitch = voice.pitch * sweep;
    phase += 2 * Math.PI * pitch / RATE;
    const jaw = Math.min(t * (hit ? 4.8 : 2.7), 1);
    const f1 = (hit ? 390 + 400 * jaw : 430 + 135 * jaw) * voice.tract;
    const f2 = (hit ? 1120 + 260 * jaw : 1720 + 470 * jaw) * voice.tract;
    const f3 = 2750 * voice.tract;
    const attack = Math.min(1, t / (hit ? .075 : .13));
    const release = Math.min(1, (1 - t) / (hit ? .65 : .53));
    let sample = 0;
    for (let h = 1; h <= 12; h++) {
      const hz = pitch * h;
      const weight = 0.14 / h + 0.8 * formant(hz, f1, 150)
        + 0.42 * formant(hz, f2, 235) + 0.16 * formant(hz, f3, 340);
      sample += Math.sin(phase * h) * weight;
    }
    const value = sample * attack * release ** 1.65;
    samples[i] = value;
    peak = Math.max(peak, Math.abs(value));
  }
  for (let i = 0; i < len; i++) samples[i] /= peak;
  return buffer;
}

export function playNpcTrafficVoice(ctx, output, { cue, npcId }, distance) {
  if (!ctx || ctx.state !== "running" || !output ||
      !Number.isFinite(distance) || distance >= NPC_TRAFFIC_VOICE_RADIUS ||
      (cue !== "hit" && cue !== "near")) return;
  let bank = bankByContext.get(ctx);
  if (!bank) {
    bank = new Map();
    bankByContext.set(ctx, bank);
  }
  const index = voiceIndex(npcId);
  const voice = VOICES[index];
  const key = cue + index;
  if (!bank.has(key)) bank.set(key, buildClip(ctx, cue, voice));
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  const falloff = Math.max(0, 1 - distance / NPC_TRAFFIC_VOICE_RADIUS);
  gain.gain.value = (cue === "hit" ? 0.23 : 0.175) * falloff ** 1.45;
  source.buffer = bank.get(key);
  source.playbackRate.value = voice.rate;
  source.connect(gain);
  gain.connect(output);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start();
}
