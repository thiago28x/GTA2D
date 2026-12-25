import { expect, test } from "bun:test";
import { mobileHudOwner, placeTouchSpeech } from "./mobile-hud.js";

test("only the top touch UI owns the screen, returning to gameplay after it closes", () => {
  const all = { cinematic: true, overlay: true, phone: true, choice: true, dialogue: true };
  for (const owner of ["cinematic", "overlay", "phone", "choice", "dialogue"]) {
    expect(mobileHudOwner(all)).toBe(owner);
    all[owner] = false;
  }
  expect(mobileHudOwner(all)).toBe("game");
});

test("quiet touch chatter clears mission dock and other speaker labels", () => {
  const hud = [{ left: 150, top: 6, right: 480, bottom: 63 }];
  const first = placeTouchSpeech(300, 120, 640, 320, hud);
  expect(first.bounds.top).toBeGreaterThan(hud[0].bottom);
  const second = placeTouchSpeech(330, 163, 640, 320, [...hud, first.bounds]);
  expect(second.bounds.top).toBeGreaterThan(first.bounds.bottom);
  expect(placeTouchSpeech(320, 80, 640, 320, hud)).toBeNull();
  const nearRight = placeTouchSpeech(639, 207, 640, 320, []);
  expect(nearRight.bounds.right).toBeLessThan(640);
});
