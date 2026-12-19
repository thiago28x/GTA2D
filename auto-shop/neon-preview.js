import * as THREE from "three";

// Car-local floor projection: longitudinal color patterns inside a soft glow envelope.
// The mesh dimensions come from the preview car; only two scalar uniforms change.
export function animatedNeonMaterial(effect) {
  return new THREE.ShaderMaterial({
    name: "Afterhours animated underglow",
    uniforms: { effect:{value:effect}, elapsed:{value:0}, strength:{value:.67} },
    transparent:true,
    depthWrite:false,
    blending:THREE.AdditiveBlending,
    toneMapped:false,
    vertexShader:`
      varying vec2 deckUv;
      void main() {
        deckUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader:`
      uniform int effect;
      uniform float elapsed;
      uniform float strength;
      varying vec2 deckUv;

      vec3 spectrum(float shift) {
        return .51 + .47 * cos(6.2831853 * (shift - vec3(0.0, .333, .667)));
      }

      void main() {
        vec2 p = deckUv * 2.0 - 1.0;
        float along = 1.0 - smoothstep(.54, .98, abs(p.x));
        // Keep the brightest bands next to each rocker; fade before the plane edges.
        float rail = abs(abs(p.y) - .41);
        float spill = (1.0 - smoothstep(.018, .55, rail));
        float glow = strength * along * spill;
        vec3 color;
        if (effect == 1) {
          color = spectrum(deckUv.x * .9 + elapsed * .12);
          glow *= .73 + .19 * sin(elapsed * 1.57);
        } else if (effect == 2) {
          // Feather the stripes into an oval in car-local space.
          float ovalRadius = length(p / vec2(.99, .90));
          glow = strength * spill * (1.0 - smoothstep(.43, 1.0, ovalRadius));
          float wave = sin(6.2831853 * (deckUv.x * 5.2 + .18 * sin(p.y * 6.0 - elapsed * 1.2) - elapsed * .58));
          color = mix(vec3(1.0, .018, .034), vec3(1.0, .87, .66), smoothstep(.18, .54, wave));
        } else if (effect == 3) {
          float tide = .5 + .5 * sin(p.x * 7.0 + sin(p.y * 5.2 + elapsed * .6) - elapsed * 1.1);
          color = mix(vec3(.018, .16, .98), vec3(.03, 1.0, .60), tide);
        } else if (effect == 4) {
          float seam = p.x * .74 + p.y * .66 + .24 * sin(elapsed * 1.18 + p.x * 1.7);
          color = mix(vec3(.012, .83, .98), vec3(1.0, .025, .49), smoothstep(-.24, .24, seam));
          glow *= .8 + .2 * cos(3.0 * seam - elapsed * .85);
        } else if (effect == 5) {
          float row = floor(deckUv.y * 7.0);
          vec2 cell = abs(fract(vec2(deckUv.x * 10.0 - elapsed * .52 + row * .5, deckUv.y * 7.0)) - .5);
          float pad = (1.0 - smoothstep(.27, .46, cell.x)) * (1.0 - smoothstep(.21, .43, cell.y));
          color = mix(vec3(.012, .09, 1.0), vec3(.13, 1.0, .61), pad);
          glow *= .49 + .50 * pad;
        } else {
          float widthA = .44 + .15 * sin(elapsed * 1.48);
          float widthB = .43 + .16 * sin(elapsed * 1.25 + 2.0);
          float left = length((p + vec2(.32, .0)) * vec2(1.02, .73));
          float right = length((p - vec2(.34, .0)) * vec2(1.02, .73));
          float amber = 1.0 - smoothstep(.028, .146, abs(left - widthA));
          float rose = 1.0 - smoothstep(.029, .154, abs(right - widthB));
          float balance = (.06 + rose) / (.12 + amber + rose);
          color = mix(vec3(1.0, .31, .025), vec3(1.0, .025, .39), balance);
          glow = strength * along * (.23 * spill + .78 * max(amber, rose)) * (1.0 - smoothstep(.76, 1.0, abs(p.y)));
        }
        gl_FragColor = vec4(color, glow);
        #include <colorspace_fragment>
      }
    `,
  });
}
