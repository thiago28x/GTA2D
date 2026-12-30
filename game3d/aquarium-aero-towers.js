// Tidal Wave's bubble columns. The white housings belong to the static prop
// batch. All three layers here share its axis, footprint and the room clock.
import * as THREE from "three";

const wallVertex = `
  varying vec3 world, radial;
  varying float aspect, phase;
  void main() {
    vec3 centre = modelMatrix[3].xyz;
    float radius = length(modelMatrix[0].xyz);
    world = (modelMatrix * vec4(position, 1.)).xyz;
    radial = (world - centre) / radius;
    aspect = length(modelMatrix[1].xyz) / radius;
    phase = dot(centre.xz, vec2(.76, -.39));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

// Work in units of one radius. Clipping the chord to the end caps keeps the
// shafts inside the water even when looking steeply down in the overview.
const wallFunctions = `
  uniform float t;
  varying vec3 world, radial;
  varying float aspect, phase;

  float travel(vec3 p, vec3 dir) {
    float a = max(.00001, dot(dir.xz, dir.xz));
    float b = dot(p.xz, dir.xz);
    float d = sqrt(max(0., b*b + a * (1. - dot(p.xz, p.xz))));
    float cap = dir.y > 0. ? aspect - p.y : p.y;
    return min((d - b) / a, cap / max(.00001, abs(dir.y)));
  }
  float contact(vec3 p) {
    return aspect - .15 - p.y + .019 * sin(p.x * 4. + t * 1.7 + phase)
      + .013 * sin(p.z * 6. - t * 2.2);
  }
  float beam(float d, float width) {
    float x = d / width;
    return exp(-x*x);
  }
`;

const interior = `
  void main() {
    vec3 eye = viewDir(world);
    float path = travel(radial, eye);
    vec3 middle = radial + eye * (.5 * path);
    float y = clamp(middle.y / aspect, 0., 1.);
    vec2 right = vec2(viewMatrix[0].x, viewMatrix[2].x);
    float x = dot(middle.xz, right);
    float sway = sin(t * .54 + phase + 2.1 * y);
    float sun = smoothstep(.08, .99, y + .09 * sway - .09 * x);
    vec3 water = mix(vec3(.003, .126, .40), vec3(.007, .81, .76), sun);
    water = mix(water, vec3(.002, .26, .55), .51 * smoothstep(.52, .99, abs(x)));

    // A fan of soft sunbeams and a thin bright core. The mid-chord position
    // gives each band parallax relative to both the glass and the bubbles.
    float fall = 1. - y;
    float u = x + .32 - .69 * fall + .074 * sway;
    float rays = .43 * beam(u, .16 + .33 * fall)
      + .26 * beam(u + .05, .032 + .096 * fall)
      + .31 * beam(u - .35 - .25 * fall, .068 + .18 * fall)
      + .23 * beam(u + .25 + .44 * fall, .06 + .11 * fall);
    rays *= (.24 + .76 * y) * smoothstep(.05, 1.2, path);
    water = mix(water, vec3(.36, .99, .89), rays);

    // Light reflected off the uplighter, fading to blue just above the foot.
    float foot = exp(-2.5 * radial.y);
    float ring = beam(length(radial.xz) - .77, .075);
    float ripple = caustics(radial.xz * 2.5 + phase, t);
    water = mix(water, vec3(.015, .79, .88), foot * .78);
    water = mix(water, vec3(.59, 1., .93), foot * (.47 * ring + .46 * ripple));
    float line = contact(radial);
    water = mix(water, vec3(.46, .99, .97), .61 * beam(line, .068));

    // Colored transmission plus in-scattering, bounded even on white tile.
    // SrcAlpha + SrcColor gives C * (scatter + background) per channel.
    gl_FragColor = vec4(water, .72);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= .58;
    if (line < 0.) discard;
  }
`;

const glass = `
  void main() {
    vec3 eye = viewDir(world);
    vec3 n = normalize(vec3(radial.x, 0., radial.z));
    float facing = clamp(dot(n, eye), 0., 1.);
    float edge = 1. - facing / max(.001, length(eye.xz));
    float x = dot(n.xz, vec2(viewMatrix[0].x, viewMatrix[2].x));
    float y = radial.y / aspect;
    float line = contact(radial);

    // Bend the lookup through the cylinder to the far wall or the luminous
    // foot. Moving highlights compress at the flanks as the camera orbits.
    vec3 ray = refract(-eye, n, .75);
    vec3 hit = radial + ray * travel(radial, ray);
    vec2 p = vec2(dot(hit.xz, vec2(viewMatrix[0].x, viewMatrix[2].x)),
                  hit.y + dot(hit.xz, eye.xz) * .48);
    float lace = caustics(p * vec2(3.3, 1.92) + phase, t);
    float wet = smoothstep(-.02, .02, line);
    float sparkle = lace * (.10 + .45 * exp(-1.7 * hit.y)
      + .27 * exp(-1.7 * abs(line)) + .17 * edge) * wet;

    // Curved softbox reflection, its fine companion stripe, and the darker
    // inner lip of the glass. Keep a clear viewing window over the plumes.
    float arc = x + .69 - .14 * (y - .48) - .045 * sin(4. * y + phase);
    float panel = smoothstep(.02, .65, y) * (1. - smoothstep(.89, 1., y));
    float shine = panel * (.24 * beam(arc, .125) + .40 * beam(arc + .066, .026)
      + .25 * beam(arc - .102, .014));
    shine += (.13 + .23 * sin(y * 3.)) * beam(x - .79 + .11 * y, .056);
    shine += .74 * smoothstep(.61, .92, edge);
    float lip = beam(edge - .52, .12);
    float aa = max(.008, .55 * fwidth(line));
    float crest = 1. - smoothstep(.011, .035 + aa, abs(line));
    float seam = beam(line - .052, .023) + beam(radial.y - .044, .026);
    float glint = clamp(shine + sparkle + crest * .84, 0., .94);
    float tint = .085 * wet + .39 * lip + .34 * seam;
    vec3 glassTint = mix(vec3(.009, .54, .72), vec3(.002, .06, .22),
                         clamp(lip + seam, 0., 1.));
    vec3 gleam = mix(vec3(.44, .99, .92), vec3(.96, 1., 1.), min(1., shine + crest));
    float alpha = glint + (1. - glint) * tint;
    gl_FragColor = vec4(mix(glassTint, gleam, glint / max(alpha, .0001)), alpha);
    #include <colorspace_fragment>
  }
`;

// A single instanced quad batch per tower. Each outlet emits a mix of fine
// fizz and large, buoyant air pockets. The clock drives every displacement.
function plumeGeometry(count) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex([0,1,2, 0,2,3]);
  geo.setAttribute("position", new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0
  ], 3));
  const particles = [];
  let seed = 2857;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < count; ++i) {
    const radius = i < count * .57 ? .018 + rand() * .036
      : i < count * .89 ? .055 + rand() * .066 : .126 + rand() * .094;
    particles.push(rand(), .088 + .42 * radius + .06 * rand(), radius, rand() * 6.283185);
  }
  geo.setAttribute("drop", new THREE.InstancedBufferAttribute(new Float32Array(particles), 4));
  geo.instanceCount = particles.length / 4;
  // Include all possible positions, not just the undisplaced quad.
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .5, 0), 1.2);
  return geo;
}

const bubbleVertex = `
  attribute vec4 drop;
  uniform float t;
  varying vec2 disk;
  varying float visibility, glimmer, nearSide;

  void main() {
    float seed = dot(modelMatrix[3].xz, vec2(.79, -.53));
    float radius = drop.z;
    float a = drop.w + seed;
    float h = fract(drop.x + t * drop.y + .16 * sin(seed + drop.w));
    float jet = mod(float(gl_InstanceID), 3.) * 2.094395 + seed;
    float bend = jet + .72 * h + .31 * sin(5.3 * h - .82 * t + seed);
    vec2 centre = (.28 + .14 * h) * vec2(cos(bend), sin(bend));
    centre += (.04 + .32 * sqrt(h)) * vec2(cos(a), sin(a));
    float swing = t * (2.2 + drop.y * 4.) + a * 2.;
    centre += (.028 + .33 * radius) * vec2(sin(swing), cos(swing * .72));
    centre *= min(1., (.94 - 1.25 * radius) / max(length(centre), .001));

    float scale = length(modelViewMatrix[0].xyz);
    float margin = radius * scale / length(modelViewMatrix[1].xyz);
    vec4 mv = modelViewMatrix * vec4(centre.x, mix(margin, .964 - margin, h), centre.y, 1.);
    vec3 offset = mat3(modelViewMatrix) * vec3(centre.x, 0., centre.y) / scale;
    nearSide = smoothstep(-.68, .68, offset.z);
    // A little cylindrical magnification, strongest across the far half.
    mv.x += offset.x * scale * (.13 - .11 * nearSide);
    disk = position.xy * 1.14;
    float wobble = radius * (.32 + .29 * sin(1.57 * swing));
    vec2 shape = disk * vec2(1. + wobble, 1. - wobble);
    shape.y += shape.x * .59 * radius * sin(swing);
    mv.xy += shape * radius * scale * (.89 + .16 * h);
    gl_Position = projectionMatrix * mv;
    glimmer = .79 + .21 * sin(t * 2.6 + a * 3.7);
    visibility = smoothstep(.0, .045, h) * (1. - smoothstep(.94, 1., h));
  }
`;

const bubbleFragment = `
  varying vec2 disk;
  varying float visibility, glimmer, nearSide;
  void main() {
    float r = length(disk);
    float px = length(fwidth(disk)) * .707;
    float aa = clamp(px * .5, .008, .39);
    float mask = 1. - smoothstep(1. - aa, 1. + aa, r);
    // The compressed image of the blue floor sits above a mint lower
    // crescent. A pair of sharp skylight reflections sits on the front.
    float rim = smoothstep(.66, .94, r);
    float crescent = smoothstep(.37, .85, -disk.y + disk.x * .22)
      * (1. - smoothstep(.77, .97, r));
    vec2 d = disk - vec2(-.36, .49);
    float key = 1. - smoothstep(.105, .25 + aa, length(vec2(d.x, d.y + .5 * d.x)));
    float pin = 1. - smoothstep(.034, .106 + aa, length(disk - vec2(.013, .65)));
    float shine = clamp((key + pin + .7 * crescent) * glimmer + rim * .75, 0., 1.);
    vec3 base = mix(vec3(.01, .52, .80), vec3(.002, .07, .26), smoothstep(-.44, .41, disk.y));
    vec3 tint = mix(vec3(.47, .99, .97), vec3(.99, 1., 1.), clamp(key + pin + .45 * rim, 0., 1.));
    float alpha = .16 + .18 * smoothstep(.04, .8, disk.y) + .18 * r;
    vec3 color = mix(base, tint, shine);
    alpha = mix(alpha, .99, shine);
    // Below a few pixels across, resolve to a soft pearl instead of a
    // flashing subpixel outline.
    float fine = smoothstep(.28, .92, px);
    color = mix(color, vec3(.72, 1., .98), fine);
    alpha = mix(alpha, .85 * glimmer, fine);
    color = mix(vec3(.02, .56, .79), color, .68 + .32 * nearSide);
    gl_FragColor = vec4(color, alpha * mask * visibility * (.73 + .27 * nearSide));
    #include <colorspace_fragment>
  }
`;

export function addAeroTowers({group, columns, g, m, mesh, timeUniform, optics}) {
  const material = (vertexShader, fragmentShader, options = {}) => m(new THREE.ShaderMaterial({
    uniforms: {t: timeUniform}, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader, fragmentShader, ...options
  }));
  const water = material(wallVertex, optics + wallFunctions + interior, {
    side: THREE.BackSide, blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor
  });
  const acrylic = material(wallVertex, optics + wallFunctions + glass);
  const air = material(bubbleVertex, bubbleFragment);
  const back = g(new THREE.CylinderGeometry(1,1,1,64).translate(0,.5,0));
  const front = g(new THREE.CylinderGeometry(1,1,1,64,1,true).translate(0,.5,0));
  const plumes = g(plumeGeometry(84));
  for (const p of columns) {
    const radius = Math.min(p.w, p.d) * .43;
    const bottom = .30, height = p.h - .13 - bottom;
    const layer = (geo, mat, order) => {
      const o = mesh(group, geo, mat, p.x, (p.y ?? 0) + bottom, p.z);
      o.scale.set(radius, height, radius);
      o.renderOrder = order;
    };
    layer(back, water, 4.65);
    layer(plumes, air, 5);
    layer(front, acrylic, 5.8);
  }
  // Smaller diffusers at the back of the living exhibits share the bubble
  // shader. Draw them before the front glass, clear of the viewing lane.
  const fizz = g(plumeGeometry(29));
  return function addDiffuser(tank, x, bottom, z, radius, height) {
    const o = mesh(tank, fizz, air, x, bottom, z);
    o.scale.set(radius, height, radius);
    o.renderOrder = 2.6;
  };
}
