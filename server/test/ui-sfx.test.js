import { describe, expect, test } from "bun:test";
import { playUiClick, uiClickKind } from "../../game3d/ui-sfx.js";
import { playNpcVoice } from "../../game3d/npc-traffic-voice.js";

describe("UI click classification", () => {
  test("plain buttons, links and tappable cards click", () => {
    expect(uiClickKind({ tag: "BUTTON", text: "Play" })).toBe("click");
    expect(uiClickKind({ tag: "A", text: "Island" })).toBe("click");
    expect(uiClickKind({ tag: "ARTICLE", className: "person-card is-tappable" })).toBe("click");
  });

  test("weapon HUD and wheel slots get the mechanical weapon click", () => {
    expect(uiClickKind({ tag: "BUTTON", className: "weapon-hud-slot" })).toBe("weapon");
    expect(uiClickKind({ tag: "BUTTON", className: "weapon-wheel-slot selected" })).toBe("weapon");
    // Locked slots thock as denied instead.
    expect(uiClickKind({ tag: "BUTTON", className: "weapon-hud-slot", disabled: true })).toBe("denied");
  });

  test("tabs, toggles, close/back, submit and disabled each sound distinct", () => {
    expect(uiClickKind({ tag: "BUTTON", role: "tab" })).toBe("tab");
    expect(uiClickKind({ tag: "BUTTON", ariaPressed: "false" })).toBe("toggleOn");
    expect(uiClickKind({ tag: "BUTTON", ariaPressed: "true" })).toBe("toggleOff");
    expect(uiClickKind({ tag: "INPUT", type: "checkbox", nextChecked: true })).toBe("toggleOn");
    expect(uiClickKind({ tag: "INPUT", type: "checkbox", nextChecked: false })).toBe("toggleOff");
    expect(uiClickKind({ tag: "BUTTON", className: "shop-menu-close", text: "×" })).toBe("back");
    expect(uiClickKind({ tag: "BUTTON", id: "closeSettings" })).toBe("back");
    expect(uiClickKind({ tag: "BUTTON", ariaLabel: "Cancel queue" })).toBe("back");
    expect(uiClickKind({ tag: "INPUT", type: "submit" })).toBe("confirm");
    expect(uiClickKind({ tag: "BUTTON", disabled: true })).toBe("denied");
    expect(uiClickKind({ tag: "BUTTON", ariaDisabled: true })).toBe("denied");
  });

  test("data-ui-sfx overrides, and none silences", () => {
    expect(uiClickKind({ tag: "BUTTON", dataUiSfx: "menuOpen" })).toBe("menuOpen");
    expect(uiClickKind({ tag: "BUTTON", dataUiSfx: "none" })).toBeNull();
    expect(uiClickKind({ tag: "BUTTON", dataUiSfx: "bogus" })).toBe("click");
  });
});

function fakeAudioContext() {
  const started = { oscillators: 0, sources: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
  });
  const node = () => ({ connect() {}, disconnect() {} });
  return {
    started,
    state: "running",
    currentTime: 0,
    sampleRate: 44100,
    destination: node(),
    createOscillator: () => ({
      ...node(), type: "sine", frequency: param(),
      start() { started.oscillators++; }, stop() {},
    }),
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), type: "bandpass", frequency: param(), Q: param() }),
    createBuffer: (channels, length) => ({
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => ({
      ...node(), buffer: null, playbackRate: param(), onended: null,
      start() { started.sources++; }, stop() {},
    }),
  };
}

describe("UI click playback", () => {
  test("every kind schedules sound, weapon is a double click-clack", () => {
    for (const kind of ["click", "tab", "toggleOn", "toggleOff", "back", "confirm",
      "denied", "tick", "weaponSame", "menuOpen", "menuClose"]) {
      const ctx = fakeAudioContext();
      expect(playUiClick(ctx, ctx.destination, kind)).toBe(true);
      expect(ctx.started.oscillators + ctx.started.sources).toBeGreaterThan(0);
    }
    const ctx = fakeAudioContext();
    playUiClick(ctx, ctx.destination, "weapon");
    expect(ctx.started.sources).toBe(2); // click + clack
    expect(playUiClick(null, null, "click")).toBe(false);
  });

  test("fake-speech engine has jump and land effort grunts", () => {
    for (const cue of ["jump", "land"]) {
      const ctx = fakeAudioContext();
      expect(playNpcVoice(ctx, ctx.destination, { cue, npcId: "player" }, 0)).toBe(true);
      expect(ctx.started.sources).toBe(1);
    }
  });
});
