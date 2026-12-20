import { expect, test } from "bun:test";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { WAKE_INTRO_CUES, WAKE_INTRO_END, WAKE_INTRO_VOICE_EN } from "../../shared/wake-up-broke.js";

test("Wake intro cues leave room for every English voice line", () => {
  expect(WAKE_INTRO_CUES).toHaveLength(8);
  WAKE_INTRO_CUES.forEach(([at, , key], i) => {
    const voice = WAKE_INTRO_VOICE_EN[key];
    expect(voice, key).toBeTruthy();
    const path = join(import.meta.dir, "../../assets/voice/wake-intro/en", voice.file);
    expect(existsSync(path), path).toBe(true);
    expect(statSync(path).size, path).toBeGreaterThan(10_000);
    const nextAt = WAKE_INTRO_CUES[i + 1]?.[0] ?? WAKE_INTRO_END;
    expect(at + voice.seconds, key).toBeLessThan(nextAt);
  });
});
