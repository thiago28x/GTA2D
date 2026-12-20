import { describe, expect, test } from "bun:test";
import { isReservedUsername } from "../../shared/reserved-usernames.js";

describe("reserved usernames", () => {
  test("cast identities are blocked in every spelling", () => {
    for (const u of [
      "LuanaCarrera", "Luana_Carrera", "LuanaCaminos", "Luana_caminos",
      "Luan4Caminos", "LuuanaCarrera", "xXLuanaCarreraXx", "CarreraLuana",
      "LCarrera", "LuanaCarrera99", "JakeDriftwood", "JakeDuval99",
      "TravisHazmat", "TravisPhilips", "NicoJetlag", "KenLoophole",
      "StephanieMiranda", "StefanieMiranda", "RoxieGlitter", "BiaGloss",
      "Redban", "TheRedban", "Catarina", "BigVape", "BigVapeNimbus",
      "DJGroove", "MrsAlvarez",
    ]) expect(isReservedUsername(u), u).toBe(true);
  });

  test("the originals they parody are blocked too", () => {
    for (const u of [
      "LuciaCaminos", "JasonDuval", "TrevorPhilips", "FranklinClinton",
      "NikoBellic", "RomanBellic", "CJJohnson", "CarlJohnson",
      "TommyVercetti", "ClaudeSpeed", "LanceVance", "LamarDavis",
      "LesterCrest", "KenRosenberg", "Catalina", "BigSmoke", "Roxy",
    ]) expect(isReservedUsername(u), u).toBe(true);
  });

  test("common first names and generic names stay allowed", () => {
    for (const u of [
      "Luana", "Jake", "Stephanie", "Marta", "Luna_plays", "TurboDriver99",
      "CarreraFan", "Driftwood", "TinfoilHat", "Badminton", "MiamiRacer88",
    ]) expect(isReservedUsername(u), u).toBe(false);
  });
});
