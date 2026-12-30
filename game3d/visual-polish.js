import * as THREE from "three";

export const VISUAL_POLISH_SETTINGS_KEY = "viceKeyVisualPolishV1";

// Linear-space shadow tint multipliers (preserving readability while injecting sky hue).
const DAY_SHADOW_TINT = new THREE.Vector3(0.46, 0.58, 0.90);
const SUNSET_SHADOW_TINT = new THREE.Vector3(0.62, 0.36, 0.86);
const NIGHT_SHADOW_TINT = new THREE.Vector3(0.58, 0.68, 0.94);

// Linear-space shadow floor bounce so dark albedos still catch atmospheric color.
const DAY_SHADOW_BOUNCE = new THREE.Vector3(0.018, 0.026, 0.056);
const SUNSET_SHADOW_BOUNCE = new THREE.Vector3(0.042, 0.016, 0.058);
const NIGHT_SHADOW_BOUNCE = new THREE.Vector3(0.014, 0.020, 0.044);

// Linear-space rim light colors for upright silhouettes (characters, cars, walls, palms).
const DAY_RIM_COLOR = new THREE.Vector3(1.0, 0.92, 0.70);
const SUNSET_RIM_COLOR = new THREE.Vector3(1.0, 0.42, 0.54);
const NIGHT_RIM_COLOR = new THREE.Vector3(0.40, 0.66, 1.0);

const sharedUniforms = {
  uVpEnabled: { value: 0 },
  uVpSunBoost: { value: 1 },
  uVpShadowStrength: { value: 0 },
  uVpShadowTint: { value: new THREE.Vector3(1, 1, 1) },
  uVpShadowBounce: { value: new THREE.Vector3(0, 0, 0) },
  uVpRimColor: { value: new THREE.Vector3(1, 1, 1) },
  uVpRimStrength: { value: 0 },
  uVpUpView: { value: new THREE.Vector3(0, 1, 0) },
};

const _shadowTint = new THREE.Vector3();
const _shadowBounce = new THREE.Vector3();
const _rimColor = new THREE.Vector3();

let installed = false;

export function normalizeVisualPolishMode(value) {
  return value === "classic" ? "classic" : "enhanced";
}

export function bindVisualPolishUniforms(shader) {
  if (!shader?.uniforms) return;
  shader.uniforms.uVpEnabled = sharedUniforms.uVpEnabled;
  shader.uniforms.uVpSunBoost = sharedUniforms.uVpSunBoost;
  shader.uniforms.uVpShadowStrength = sharedUniforms.uVpShadowStrength;
  shader.uniforms.uVpShadowTint = sharedUniforms.uVpShadowTint;
  shader.uniforms.uVpShadowBounce = sharedUniforms.uVpShadowBounce;
  shader.uniforms.uVpRimColor = sharedUniforms.uVpRimColor;
  shader.uniforms.uVpRimStrength = sharedUniforms.uVpRimStrength;
  shader.uniforms.uVpUpView = sharedUniforms.uVpUpView;
}

const DIR_LIGHT_TARGET = `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif`;

const DIR_LIGHT_ENHANCED_REPLACEMENT = `float _vpSunLit = 0.0;
float _vpSunDot = -1.0;
float _vpHasSun = 0.0;
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		{
			float _vpShadow = 1.0;
			#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
			directionalLightShadow = directionalLightShadows[ i ];
			_vpShadow = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
			directLight.color *= _vpShadow;
			#endif
			vec3 _vpPrevDiff = reflectedLight.directDiffuse;
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
			if ( uVpEnabled > 0.5 ) {
				float _rawNdotL = saturate( dot( geometryNormal, directLight.direction ) );
				float _sunTerm = _rawNdotL * _vpShadow;
				// Gently separate sunlit vs shaded planes for crisper architectural readability.
				float _lit = smoothstep( 0.06, 0.34, _sunTerm );
				vec3 _dDiff = reflectedLight.directDiffuse - _vpPrevDiff;
				reflectedLight.directDiffuse = _vpPrevDiff + _dDiff * uVpSunBoost;
				_vpSunLit = max( _vpSunLit, _lit );
				_vpSunDot = max( _vpSunDot, dot( geometryNormal, directLight.direction ) );
				_vpHasSun = 1.0;
			}
		}
	}
	#pragma unroll_loop_end
#endif`;

const VP_PARS_GLSL = /* glsl */ `
uniform float uVpEnabled;
uniform float uVpSunBoost;
uniform float uVpShadowStrength;
uniform vec3 uVpShadowTint;
uniform vec3 uVpShadowBounce;
uniform vec3 uVpRimColor;
uniform float uVpRimStrength;
uniform vec3 uVpUpView;
`;

const VP_END_GLSL = /* glsl */ `
if ( uVpEnabled > 0.5 && _vpHasSun > 0.5 ) {
	float _vpShadowMask = 1.0 - _vpSunLit;
	float _vpMask = _vpShadowMask * uVpShadowStrength;
	float _vpAlbedoLum = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
	float _vpBounceGain = mix( 0.30, 1.0, smoothstep( 0.02, 0.18, _vpAlbedoLum ) );
	reflectedLight.indirectDiffuse =
		reflectedLight.indirectDiffuse * mix( vec3( 1.0 ), uVpShadowTint, _vpMask ) +
		uVpShadowBounce * ( _vpMask * _vpBounceGain );

	if ( uVpRimStrength > 0.001 ) {
		float _ndv = saturate( dot( geometryNormal, geometryViewDir ) );
		float _upAlign = abs( dot( geometryNormal, uVpUpView ) );
		float _nonFlat = 1.0 - smoothstep( 0.60, 0.88, _upAlign );
		float _rim = smoothstep( 0.50, 0.82, 1.0 - _ndv );
		float _rimSide = smoothstep( -0.35, 0.35, _vpSunDot );
		vec3 _rimBase = mix( vec3( 0.22 ), diffuseColor.rgb, 0.65 );
		reflectedLight.directDiffuse += _rimBase * uVpRimColor * ( _rim * _rimSide * _nonFlat * uVpRimStrength );
	}
}
`;

export function installVisualPolishShader() {
  if (installed) return true;
  if (!THREE.ShaderChunk.lights_fragment_begin.includes(DIR_LIGHT_TARGET)) {
    return false;
  }

  // Patch the prototype directly so default materials keep
  // `mat.onBeforeCompile === THREE.Material.prototype.onBeforeCompile`
  // and continue batching in static-batches.js and foliage-instances.js.
  const prevOnBeforeCompile = THREE.Material.prototype.onBeforeCompile;
  THREE.Material.prototype.onBeforeCompile = function (shader, renderer) {
    bindVisualPolishUniforms(shader);
    if (typeof prevOnBeforeCompile === "function") {
      prevOnBeforeCompile.call(this, shader, renderer);
    }
  };

  THREE.ShaderChunk.lights_pars_begin =
    VP_PARS_GLSL + THREE.ShaderChunk.lights_pars_begin;

  THREE.ShaderChunk.lights_fragment_begin =
    THREE.ShaderChunk.lights_fragment_begin.replace(
      DIR_LIGHT_TARGET,
      DIR_LIGHT_ENHANCED_REPLACEMENT,
    );

  THREE.ShaderChunk.lights_fragment_end =
    THREE.ShaderChunk.lights_fragment_end + VP_END_GLSL;

  installed = true;
  return true;
}

export function beginVisualPolishPass({
  mode = "enhanced",
  twilight = 0,
  nightAmount = 0,
  interior = false,
  overview = false,
  camera = null,
} = {}) {
  const enabled = normalizeVisualPolishMode(mode) === "enhanced";
  if (!enabled || !installed) {
    endVisualPolishPass();
    return;
  }

  const tw = THREE.MathUtils.clamp(twilight, 0, 1);
  const night = THREE.MathUtils.clamp(nightAmount, 0, 1);

  sharedUniforms.uVpEnabled.value = 1;
  if (interior) {
    sharedUniforms.uVpSunBoost.value = 1.0;
    sharedUniforms.uVpShadowStrength.value = 0.0;
    sharedUniforms.uVpRimStrength.value = 0.0;
    return;
  }

  sharedUniforms.uVpSunBoost.value = 1.12 + tw * 0.14 - night * 0.10;
  sharedUniforms.uVpShadowStrength.value = (0.78 + tw * 0.16) * (1 - night * 0.55);

  _shadowTint.copy(DAY_SHADOW_TINT);
  _shadowTint.lerp(SUNSET_SHADOW_TINT, tw);
  _shadowTint.lerp(NIGHT_SHADOW_TINT, night);
  sharedUniforms.uVpShadowTint.value.copy(_shadowTint);

  _shadowBounce.copy(DAY_SHADOW_BOUNCE);
  _shadowBounce.lerp(SUNSET_SHADOW_BOUNCE, tw);
  _shadowBounce.lerp(NIGHT_SHADOW_BOUNCE, night);
  sharedUniforms.uVpShadowBounce.value.copy(_shadowBounce);

  _rimColor.copy(DAY_RIM_COLOR);
  _rimColor.lerp(SUNSET_RIM_COLOR, tw);
  _rimColor.lerp(NIGHT_RIM_COLOR, night);
  sharedUniforms.uVpRimColor.value.copy(_rimColor);

  const rimBase = 0.14 + tw * 0.24 + night * 0.16;
  sharedUniforms.uVpRimStrength.value = overview ? 0 : rimBase;

  if (camera?.matrixWorldInverse) {
    const e = camera.matrixWorldInverse.elements;
    sharedUniforms.uVpUpView.value.set(e[4], e[5], e[6]).normalize();
  } else {
    sharedUniforms.uVpUpView.value.set(0, 1, 0);
  }
}

export function endVisualPolishPass() {
  sharedUniforms.uVpEnabled.value = 0;
  sharedUniforms.uVpSunBoost.value = 1;
  sharedUniforms.uVpShadowStrength.value = 0;
  sharedUniforms.uVpRimStrength.value = 0;
}

export function getVisualPolishUniformSnapshot() {
  return {
    installed,
    enabled: sharedUniforms.uVpEnabled.value,
    sunBoost: sharedUniforms.uVpSunBoost.value,
    shadowStrength: sharedUniforms.uVpShadowStrength.value,
    rimStrength: sharedUniforms.uVpRimStrength.value,
    shadowTint: sharedUniforms.uVpShadowTint.value.toArray(),
    shadowBounce: sharedUniforms.uVpShadowBounce.value.toArray(),
    rimColor: sharedUniforms.uVpRimColor.value.toArray(),
    upView: sharedUniforms.uVpUpView.value.toArray(),
  };
}

// Quarter-resolution selective bloom extract shader (favors emissive/neon/warm lights at night & interiors).
export const BLOOM_EXTRACT_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform float uIsPerspective;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform float uTwilight;
  uniform float uNightAmount;
  uniform float uInteriorMode;
  uniform float uDaylitInterior;

  varying vec2 vUv;

  vec3 linearToSRGB(vec3 c) {
    return mix(
      c * 12.92,
      1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
      step(vec3(0.0031308), c)
    );
  }

  float readDepth(vec2 uv) {
    float d = texture2D(tDepth, uv).r;
    if (uIsPerspective < 0.5) return d;
    float z = d * 2.0 - 1.0;
    float viewZ = (2.0 * uCameraNear * uCameraFar) / (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
    return clamp(viewZ / uCameraFar, 0.0, 1.0);
  }

  void main() {
    vec3 col = linearToSRGB(texture2D(tColor, vUv).rgb);
    float dC = readDepth(vUv);
    float skyMask = smoothstep(0.992, 0.9999, dC);

    float maxC = max(col.r, max(col.g, col.b));
    float minC = min(col.r, min(col.g, col.b));
    float chroma = maxC - minC;
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

    // Saturated emissives (neon signs, brake lights, string lights, warm torches)
    // trigger bloom earlier at sunset/night/interiors, while midday stays crisp on bright sand.
    float lowLight = max(uNightAmount, uInteriorMode);
    float baseThresh = mix(0.95, 0.68, uTwilight);
    baseThresh = mix(baseThresh, 0.52, lowLight);
    float chromaBonus = mix(0.02, 0.22, max(lowLight, uTwilight * 0.6));
    // A sunlit interior uses a daylight threshold so diffuse white tile and
    // turquoise glass are not mistaken for emissive surfaces.
    baseThresh = mix(baseThresh, 0.96, uDaylitInterior);
    chromaBonus = mix(chromaBonus, 0.025, uDaylitInterior);
    float effectiveThresh = max(0.32, baseThresh - chroma * chromaBonus);

    float energy = max(luma, maxC * 0.92);
    float knee = mix(0.24, 0.075, uDaylitInterior);
    float soft = clamp((energy - effectiveThresh + knee) / (2.0 * knee), 0.0, 1.0);
    soft = soft * soft * knee;
    float contrib = min(max(energy - effectiveThresh, 0.0) + soft, 0.85);
    float weight = contrib / max(energy, 0.0001);

    // Keep bright midday sky & clouds from blooming over the horizon,
    // while allowing sunset sun glow and night moon/stars to stay soft.
    float skyWeight = mix(0.12, 0.58, uTwilight);
    skyWeight = mix(skyWeight, 0.45, uNightAmount);
    float mask = mix(1.0, skyWeight, skyMask * (1.0 - uInteriorMode));
    mask *= mix(1.0, 0.08, skyMask * uDaylitInterior);

    // Preserve rich hue in the bloom halo instead of washing toward white.
    vec3 saturated = mix(vec3(luma), col, 1.18);
    gl_FragColor = vec4(max(saturated, vec3(0.0)) * weight * mask, 1.0);
  }
`;

// Separable 9-tap Gaussian blur (runs H then V on half-res targets).
export const BLOOM_BLUR_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D tInput;
  uniform vec2 uStep;

  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
    sum += texture2D(tInput, vUv + uStep * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv - uStep * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv + uStep * 3.230769).rgb * 0.070270;
    sum += texture2D(tInput, vUv - uStep * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;
