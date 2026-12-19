import * as THREE from "three";
import { createWorldBox } from "./geometry.js";
import { createPixelMaterial } from "./textures.js";

// A stippled cast-concrete finish, without the seams of the ground-slab atlas.
function castStone() {
  const n = 16;
  const pixels = new Uint8Array(n * n * 4);
  let seed = 33711;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const grain = seed >>> 24;
    const v = grain < 8 ? 132 : grain < 42 ? 162 : grain > 229 ? 206 : 184;
    pixels.set([v, v + 5, v + 2, 255], i);
  }
  const texture = new THREE.DataTexture(pixels, n, n);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Static driveway ornament. Front (mail slot and face) points +Z. */
export function createManateeMailbox() {
  const group = new THREE.Group();
  group.name = "Manatee Mailbox";
  const stone = createPixelMaterial(castStone(), { flatShading: true });
  const light = createPixelMaterial("#c6c9bb", { flatShading: true });
  const dark = createPixelMaterial("#9ba29a", { flatShading: true });
  const teal = createPixelMaterial("#27636a");
  const trim = createPixelMaterial("#19434c");
  const brass = createPixelMaterial("#e0ba72");
  const red = createPixelMaterial("#ed4939");
  const deepRed = createPixelMaterial("#a93129");
  const eye = createPixelMaterial("#273237");
  function ellipsoid(name, material, pos, radii, tilt = 0, segments = 10, rings = 7) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, segments, rings), material);
    m.name = name;
    m.position.set(...pos);
    m.scale.set(...radii);
    m.rotation.z = tilt;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  }
  function box(name, material, dim, pos) {
    const m = createWorldBox(...dim, material);
    m.name = name;
    m.position.set(...pos);
    group.add(m);
    return m;
  }
  function plinth(top, bottom, height, y, mat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 10), mat);
    m.scale.z = .87;
    m.position.y = y;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  plinth(.5, .54, .1, .05, dark);
  plinth(.46, .5, .07, .135, stone);
  // Rounded belly, paddle tail, then the small round head and paired snout lobes.
  ellipsoid("Flat paddle tail", dark, [0,.19,-.40],[.35,.12,.37], 0, 10, 5);
  ellipsoid("Pitted concrete belly", stone, [0,.60,-.03],[.41,.47,.35], .05);
  ellipsoid("Concrete manatee head", stone, [-.045,1.055,.035],[.305,.275,.266], -.09);
  for (const side of [-1, 1]) {
    ellipsoid("Rounded muzzle", light, [.07*side-.045,.989,.264],[.134,.093,.118]);
    ellipsoid("Tiny nostril", dark, [.058*side-.045,1.026,.370],[.021,.013,.011], 0, 7, 4);
    ellipsoid("Bead eye", eye, [.173*side-.045,1.126,.234],[.028,.035,.020], 0, 7, 5);
    ellipsoid("Eye highlight", light, [.173*side-.049,1.139,.250],[.009,.009,.008], 0, 6, 4);
    for (let n=0; n<2; n++) {
      ellipsoid("Muzzle pore", dark, [side*(.111+n*.022)-.045,.981-n*.011,.366-n*.015],
        [.012,.010,.008],0,5,3);
    }
  }
  // Manatee rolls one flipper around the door and raises the other to salute the mail carrier.
  const left = ellipsoid("Lower flipper", stone, [-.33,.61,.16],[.14,.252,.122], -.55);
  left.rotation.x = -.29;
  const right = ellipsoid("Raised flipper", stone, [.38,.83,.095],[.121,.275,.131], -.73);
  right.rotation.x = .21;

  box("Mailbox face recess", trim, [.44,.29,.075], [0,.588,.321]);
  box("Enamel mailbox door", teal, [.407,.254,.036], [0,.588,.371]);
  box("Actual mail intake", eye, [.29,.052,.014], [0,.65,.395]);
  box("Brass mail-slot lip", brass, [.31,.018,.028], [0,.680,.393]);
  box("Mailbox pull", brass, [.074,.025,.031], [0,.542,.399]);
  for (const side of [-1,1]) box("Bottom door hinge", trim, [.052,.032,.027], [side*.122,.469,.381]);
  box("Outgoing flag stem", deepRed, [.042,.42,.046], [.548,1.11,.15]);
  box("Raised vermilion mail flag", red, [.174,.121,.055], [.61,1.287,.15]);
  box("Flag pivot", brass, [.074,.071,.051], [.548,.906,.166]);
  return group;
}
