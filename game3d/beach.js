import * as THREE from "three";

// Paint a mask on the existing plateau. The land triangles clip it to the coast.
export function createBeachSurface(grass, sand, uvMeters=4, wetShore=false) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const mask = new THREE.CanvasTexture(canvas);
  mask.flipY = false;
  mask.generateMipmaps = false;
  // Keep painted edges crisp in the mask. The shader applies a small color
  // transition using the mask's neighboring samples.
  mask.minFilter = mask.magFilter = THREE.NearestFilter;
  const tide = wetShore ? document.createElement("canvas") : null;
  const tideTexture = tide ? new THREE.CanvasTexture(tide) : mask;
  tideTexture.flipY = false;
  tideTexture.generateMipmaps = false;
  tideTexture.minFilter = tideTexture.magFilter = THREE.LinearFilter;
  if (!wetShore) mask.minFilter = mask.magFilter = THREE.NearestFilter;
  const bounds = new THREE.Vector4();
  const material = grass.clone();
  material.customProgramCacheKey = () => "beach-surface:"+uvMeters+":"+wetShore;
  material.onBeforeCompile = shader => {
    shader.uniforms.beachMask = { value: mask };
    shader.uniforms.beachTide = { value: tideTexture };
    shader.uniforms.beachBounds = { value: bounds };
    shader.uniforms.beachSand = { value: sand };
    shader.fragmentShader = `
      uniform sampler2D beachMask, beachSand, beachTide;
      uniform vec4 beachBounds;
    ` + shader.fragmentShader.replace("#include <map_fragment>", `
      vec2 ground = vMapUv * ${uvMeters.toFixed(3)};
      vec2 maskUv = (ground - beachBounds.xy) / beachBounds.zw;
      float sandAmount = texture2D(beachMask, maskUv).a;
      vec2 maskStep = 1.0 / vec2(textureSize(beachMask, 0));
      float nearbySand = 0.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
        nearbySand = max(nearbySand, texture2D(beachMask, maskUv + vec2(float(x), float(y)) * maskStep).a);
      }
      float sandBlend = max(sandAmount, nearbySand * 0.18);
      vec4 wetSand = texture2D(beachSand, ground / 3.0);
      ${wetShore ? `float tide = texture2D(beachTide, maskUv).a;
      wetSand.rgb *= mix(vec3(1.0), vec3(0.71, 0.65, 0.56), tide);` : ""}
      diffuseColor = mix(diffuseColor * texture2D(map, vMapUv), ${uvMeters===4?"diffuseColor * wetSand":"wetSand"}, sandBlend);
    `);
    if(uvMeters!==4) shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>", `
      #if defined( USE_COLOR_ALPHA )
        diffuseColor *= mix(vColor, vec4(1.0), sandAmount);
      #elif defined( USE_COLOR )
        diffuseColor.rgb *= mix(vColor, vec3(1.0), sandAmount);
      #endif
    `);
  };

  // Round caps cover clicks and join consecutive samples even across fast drags.
  function drawSegment({ radius, erase, points }, i) {
    ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
    ctx.beginPath();
    if (i === 0) {
      ctx.arc(points[0], points[1], radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.lineWidth = radius * 2;
      ctx.lineCap = "round";
      ctx.moveTo(points[i - 2], points[i - 1]);
      ctx.lineTo(points[i], points[i + 1]);
      ctx.stroke();
    }
    mask.needsUpdate = true;
  }

  function rebuild(poly, widths, strokes = [], islets = []) {
    const vertices = poly.concat(...islets.map(part => part[0]));
    const xs = vertices.map(p => p[0]), zs = vertices.map(p => p[1]);
    const x = Math.min(...xs), z = Math.min(...zs);
    const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...zs) - z);
    bounds.set(x, z, w, h);
    const scale = Math.min(6, 2048 / Math.max(w, h));
    const width = Math.ceil(w * scale), height = Math.ceil(h * scale);
    if (canvas.width !== width || canvas.height !== height) {
      mask.dispose();
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / w, 0, 0, height / h, -x * width / w, -z * height / h);
    ctx.clearRect(x - 1, z - 1, w + 2, h + 2);
    ctx.globalCompositeOperation = "source-over";
    if (tide) {
      if (tide.width !== width || tide.height !== height) {
        tideTexture.dispose();
        tide.width = width;
        tide.height = height;
      }
      const wet = tide.getContext("2d");
      wet.setTransform(width / w, 0, 0, height / h, -x * width / w, -z * height / h);
      wet.clearRect(x - 1, z - 1, w + 2, h + 2);
      wet.lineJoin = "round";
      for (const ring of [poly, ...islets.map(part => part[0])]) {
        wet.beginPath();
        wet.moveTo(...ring[0]);
        for (const point of ring.slice(1)) wet.lineTo(...point);
        wet.closePath();
        for (let i = 12; i > 0; i--) {
          wet.lineWidth = i * 0.65;
          wet.strokeStyle = "rgba(0,0,0,0.15)";
          wet.stroke();
        }
      }
      tideTexture.needsUpdate = true;
    }
    if (widths) paintCoast(poly, widths);
    for (const stroke of strokes) {
      for (let i = 0; i < stroke.points.length; i += 2) drawSegment(stroke, i);
    }
    mask.needsUpdate = true;
    return material;
  }

  function paintCoast(poly, widths) {
    const sign = THREE.ShapeUtils.area(poly.map(p => new THREE.Vector2(...p))) >= 0 ? 1 : -1;
    const normals = poly.map(([ax, az], i) => {
      const [bx, bz] = poly[(i + 1) % poly.length];
      return new THREE.Vector2(az - bz, bx - ax).normalize().multiplyScalar(sign);
    });
    // Wind all strips and corner joins consistently so overlapping bends stay filled.
    ctx.beginPath();
    poly.forEach(([ax, az], i) => {
      const j = (i + 1) % poly.length;
      const [bx, bz] = poly[j], a = widths[i], b = widths[j];
      if (!a && !b) return;
      const n = normals[i], next = normals[j];
      ctx.moveTo(ax, az);
      ctx.lineTo(bx, bz);
      ctx.lineTo(bx + n.x * b, bz + n.y * b);
      ctx.lineTo(ax + n.x * a, az + n.y * a);
      ctx.closePath();
      if (b && sign * n.cross(next) < 0) {
        ctx.moveTo(bx, bz);
        ctx.arc(bx, bz, b, next.angle(), n.angle(), sign < 0);
        ctx.closePath();
      }
    });
    ctx.fill();
  }
  return { rebuild, drawSegment };
}
