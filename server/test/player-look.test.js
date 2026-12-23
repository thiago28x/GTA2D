import { describe, expect, test } from "bun:test";
import {
  decodePlayerLook, encodePlayerLook, lookPresetId, resolveLookConfig,
} from "../../shared/player-look.js";
import { isValidMesh, normalizePlayerMesh } from "../../data/player-meshes.js";
import { NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";

describe("custom player look", () => {
  test("plain preset round-trips, no overrides stays plain", () => {
    expect(encodePlayerLook("beach_surfer", {})).toBe("beach_surfer");
    expect(decodePlayerLook("beach_surfer").presetId).toBe("beach_surfer");
    expect(lookPresetId("beach_surfer")).toBe("beach_surfer");
  });

  test("overrides encode/decode round-trip", () => {
    const enc = encodePlayerLook("beach_surfer", {
      skin: "#5e3824", hairColor: "#d95b8f", hair: "afro", topStyle: "hawaiian",
    });
    expect(enc).toBe("look1:beach_surfer:5:6:-:-:3:2");
    const dec = decodePlayerLook(enc);
    expect(dec).toMatchObject({ presetId: "beach_surfer", skin: "#5e3824", hair: "afro" });
    expect(encodePlayerLook(dec.presetId, dec)).toBe(enc);
  });

  test("malformed looks are rejected", () => {
    expect(decodePlayerLook("look1:beach_surfer:99:-:-:-:-:-")).toBeNull();
    expect(decodePlayerLook("look1:beach_surfer:0")).toBeNull();
    expect(decodePlayerLook("not a mesh!")).toBeNull();
    expect(decodePlayerLook(null)).toBeNull();
  });

  test("validation: generic custom look ok, cast custom look not", () => {
    expect(isValidMesh("look1:beach_surfer:5:-:-:-:-:-")).toBe(true);
    expect(isValidMesh("look1:luana_caminos:0:-:-:-:-:-")).toBe(false);
    expect(isValidMesh("look1:police_officer:0:-:-:-:-:-")).toBe(false);
  });

  test("legacy cast look remaps preset, keeps overrides", () => {
    expect(normalizePlayerMesh("look1:luana_caminos:0:-:-:-:-:-"))
      .toBe("look1:garota_cidade:0:-:-:-:-:-");
    expect(normalizePlayerMesh("luana_caminos")).toBe("garota_cidade");
  });

  test("resolve applies overrides; shirtless torso follows skin", () => {
    const cfg = resolveLookConfig("look1:beach_surfer:5:-:-:-:-:-", NPC_PRESETS_BY_ID);
    expect(cfg.skin).toBe("#5e3824");
    expect(cfg.topStyle).toBe("shirtless");
    expect(cfg.topColor).toBe("#5e3824");
    const cfg2 = resolveLookConfig(
      encodePlayerLook("jason_coastal", { topColor: "#8e63c9", topStyle: "hawaiian" }),
      NPC_PRESETS_BY_ID,
    );
    expect(cfg2.topColor).toBe("#8e63c9");
    expect(cfg2.patternColor).toBe("#8e63c9");
    expect(resolveLookConfig("no_such_preset", NPC_PRESETS_BY_ID)).toBeNull();
  });
});

test("malformed index representations cannot silently become different cosmetic choices",()=>{
  for(const raw of [""," ","00","01","+1","-0","1e0","0.0","0x1","Infinity","NaN"]){
    const look=`look1:beach_surfer:${raw}:-:-:-:-:-`;
    expect(decodePlayerLook(look)).toBeNull();expect(isValidMesh(look)).toBe(false);
  }
});
test("legacy mesh remaps and preset configs never accept inherited object properties",()=>{
  for(const id of ["constructor","__proto__","prototype"]){
    expect(normalizePlayerMesh(id)).toBeNull();
    expect(resolveLookConfig(id,{})).toBeNull();
  }
  const prototype={beach_surfer:{skin:"#f5cba7"}};
  expect(resolveLookConfig("beach_surfer",Object.create(prototype))).toBeNull();
  expect(resolveLookConfig("beach_surfer",{...prototype})).toEqual(prototype.beach_surfer);
});
