// engine.js: a small film camera for 3D shots that are made of code only.
//
// A picture is not drawn once. It is drawn 16 times, each time a blink later and from another spot on the lens, and added up.
// That one idea gives motion blur, soft focus and smooth edges. Then come air, glow, a film curve and grain.
//
// The law here: a picture is a pure function of time. The same second always gives the same picture.
// So: no clocks, no Math.random(), nothing that remembers the last picture. For chance there is hash().
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export { THREE };

// ------------------------------------------------------------------ small helpers
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
}; // 0 before a, 1 after b
/** Chance that is always the same: hash(7) is one number from 0 to 1, for ever. The salt gives a second dice. */
export function hash(n, salt = 0) {
  let h = Math.imul(n | 0, 0x1d50750f) ^ Math.imul((salt | 0) + 1, 0x7e635bf9);
  h = Math.imul(h ^ (h >>> 15), 0x6486a929);
  h = Math.imul(h ^ (h >>> 13), 0xdb3bdf61);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Soft hills between -1 and 1 at any place (x, y, z): for coasts, rocks, mountains, anything that must not be smooth. */
export function hills(x, y, z) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    u = x - X,
    v = y - Y,
    w = z - Z,
    ease = (k) => k * k * k * (k * (k * 6 - 15) + 10),
    a = ease(u),
    b = ease(v),
    c = ease(w);
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const p = i & 1,
      q = (i >> 1) & 1,
      r = i >> 2,
      n = Math.imul(X + p, 0x1d50750f) ^ Math.imul(Y + q, 0x6486a929) ^ Math.imul(Z + r, 0xfc34e72d),
      turn = hash(n, 1) * 6.2832,
      up = hash(n, 2) * 2 - 1,
      flat = Math.sqrt(1 - up * up);
    sum +=
      (p ? a : 1 - a) *
      (q ? b : 1 - b) *
      (r ? c : 1 - c) *
      (Math.cos(turn) * flat * (u - p) + up * (v - q) + Math.sin(turn) * flat * (w - r));
  }
  return sum * 1.6;
}
/** Numbers that spread evenly from 0 to 1 (Halton): the places on the lens and inside a pixel. */
const spread = (i, base) => {
  let f = 1,
    r = 0;
  for (i++; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base);
  return r;
};
/**
 * A smooth curve through keys [[second, value], ...]; a value is a number, a place [x, y, z] or a longer list. `loop` = the film's
 * length closes it.
 */
export function curve(keys, loop = 0) {
  const n = keys.length,
    K = keys.map(([t, v]) => [t, [v].flat()]);
  const key = (i) => {
    if (!loop) return K[clamp(i, 0, n - 1)];
    const w = Math.floor(i / n);
    return [K[i - w * n][0] + w * loop, K[i - w * n][1]];
  };
  const slope = (i, d) => {
    const [t0, a] = key(i - 1),
      [t1, b] = key(i + 1);
    return (b[d] - a[d]) / (t1 - t0 || 1);
  };
  return (t) => {
    if (loop) t = K[0][0] + ((((t - K[0][0]) % loop) + loop) % loop);
    let i = 0;
    while (i < n - (loop ? 1 : 2) && t > key(i + 1)[0]) i++;
    const [t0, a] = key(i),
      [t1, b] = key(i + 1),
      h = t1 - t0,
      k = clamp((t - t0) / h),
      k2 = k * k,
      k3 = k2 * k;
    const at = a.map(
      (_, d) =>
        a[d] * (2 * k3 - 3 * k2 + 1) +
        b[d] * (3 * k2 - 2 * k3) +
        h * (slope(i, d) * (k3 - 2 * k2 + k) + slope(i + 1, d) * (k3 - k2)),
    );
    return at.length === 1 ? at[0] : at.length === 3 ? V(...at) : at;
  };
}

// ------------------------------------------------------------------ GLSL that every shader here may use
export const GLSL = `
  uniform highp sampler3D uNoise; uniform sampler2D uSky, uFlashSky; uniform vec3 uSun, uEye; uniform float uTime, uFlash;
  const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
  float dice(uvec3 p) { uint h = p.x * 0x1d50750fu ^ p.y * 0xf5d10f87u ^ p.z * 0x6486a929u;
    h = (h ^ (h >> 15)) * 0xdb3bdf61u; h = (h ^ (h >> 13)) * 0xfc34e72du; return float(h ^ (h >> 16)) / 4294967296.0; }
  // r billows, g cells, b small cells, a soft. It repeats after 1.0: a shift by whole numbers loops
  vec4 noise(vec3 p) { return textureLod(uNoise, p, 0.0); }
  float cloudy(vec3 p) { return 0.53 * noise(p).a + 0.27 * noise(p * 2.0 + 0.3).a + 0.13 * noise(p * 4.0 + 0.6).a + 0.07 *
    noise(p * 8.0 + 0.1).a; }
  vec2 skyUv(vec3 d) { return vec2(atan(d.x, d.z) / 6.2831853 + 0.5, acos(clamp(-d.y, -1.0, 1.0)) / 3.14159265); }
  // the painted sky in direction d
  vec3 skyAt(vec3 d, float blur) { vec3 c = textureLod(uSky, skyUv(d), blur).rgb;
    if (uFlash > 0.0) c += uFlash * textureLod(uFlashSky, skyUv(d), blur).rgb; return min(c, vec3(40.0)); }
  // how fog throws light forward (Henyey-Greenstein)
  float lobe(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.0796; }
`;
const FLAT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const quad = (uniforms, fragmentShader, more) =>
  new FullScreenQuad(
    new THREE.ShaderMaterial({ uniforms, fragmentShader, vertexShader: FLAT, depthTest: false, depthWrite: false, ...more }),
  );

/** One tiling block of noise, painted on the graphics card at the start: soft hills and cells in four mixtures. */
function paintNoise(renderer, N = 128) {
  const target = new THREE.WebGL3DRenderTarget(N, N, N, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearFilter,
  });
  target.texture.wrapS = target.texture.wrapT = target.texture.wrapR = THREE.RepeatWrapping;
  const brush = quad(
    { uZ: { value: 0 } },
    `${GLSL} uniform float uZ; varying vec2 vUv;
    vec3 dice3(vec3 c, float f, uint s) { uvec3 i = uvec3(ivec3(mod(c, f))) + s;
      return vec3(dice(i), dice(i + 71u), dice(i + 173u)); }
    float cells(vec3 p, float f) { p *= f; vec3 i = floor(p), u = p - i; float near = 9.0;
      for (int k = 0; k < 27; k++) { vec3 g = vec3(k % 3, (k / 3) % 3, k / 9) - 1.0, d = g + dice3(i + g, f, 7u) - u;
        near = min(near, dot(d, d)); } return 1.0 - min(sqrt(near), 1.0); }
    float soft(vec3 p, float f) { p *= f; vec3 i = floor(p), u = p - i, w = u * u * u * (u * (u * 6.0 - 15.0) + 10.0);
      float sum = 0.0;
      for (int k = 0; k < 8; k++) { vec3 c = vec3(k & 1, (k >> 1) & 1, k >> 2), g = normalize(dice3(i + c, f, 31u) - 0.5), a =
        mix(1.0 - w, w, c); sum += a.x * a.y * a.z * dot(g, u - c); } return sum; }
    void main() { vec3 p = vec3(vUv, uZ); float hills = 0.0, a = 1.0, f = 4.0; for (int o = 0; o < 5; o++) {
      hills += a * soft(p, f); a *= 0.55; f *= 2.0; } hills = clamp(0.5 + 0.62 * hills, 0.0, 1.0);
      float big = cells(p, 4.0) * 0.625 + cells(p, 8.0) * 0.25 + cells(p, 16.0) * 0.125, mid = cells(p, 8.0) * 0.625 + cells(p,
        16.0) * 0.25 + cells(p, 32.0) * 0.125;
      gl_FragColor = vec4(clamp((hills + 1.0 - big) / (2.0 - big), 0.0, 1.0), mid, cells(p, 16.0) * 0.625 + cells(p, 32.0) * 0.375,
        clamp(0.5 + 0.9 * soft(p, 8.0), 0.0, 1.0)); }`,
  );
  for (let i = 0; i < N; i++) {
    brush.material.uniforms.uZ.value = (i + 0.5) / N;
    renderer.setRenderTarget(target, i);
    brush.render(renderer);
  }
  renderer.setRenderTarget(null);
  return target.texture;
}

// ------------------------------------------------------------------ the sky
// painted once; then it is backdrop, mirror picture and soft light
const SKY = `
  uniform vec3 uZenith, uHorizon, uGlow, uLit, uShade, uGround;
    uniform float uCover, uThick, uLow, uHigh, uSeed, uDisc, uScale, uStars; varying vec2 vUv;
  vec3 clear(vec3 d) { float up = max(d.y, 0.0), s = max(dot(d, uSun), 0.0); vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-up * 4.2));
    c = mix(c, uZenith * 0.72, smoothstep(0.35, 1.0, up));
    return c + uGlow * (0.10 * pow(s, 3.0) + 0.22 * pow(s, 14.0) + 0.5 * pow(s, 90.0) + 1.6 * pow(s, 900.0)); }
  float cloud(vec3 p, bool fine) { float h = (p.y - uLow) / (uHigh - uLow); if (h < 0.0 || h > 1.0) return 0.0;
    vec3 q = p * uScale / 9000.0 + uSeed; vec4 n = noise(q);
    float where = smoothstep(0.38, 0.72, noise(q * 0.23 + 0.4).a * 0.6 + noise(q * 0.41 + 0.1).r * 0.4) * uCover * 1.75;
      if (where < 0.02) return 0.0;
    float puff = clamp((n.r - 0.65 + 0.62 * n.g + 0.38 * n.b) / (0.35 + 0.62 * n.g + 0.38 * n.b), 0.0, 1.0) * smoothstep(0.0, 0.07,
      h) * mix(1.0, smoothstep(1.0, 0.25, h), 0.85);
    float d = clamp((puff - 1.0 + where) / where, 0.0, 1.0); if (fine && d > 0.0) { vec4 f = noise(q * 5.3 + 0.2);
      float e = 0.6 * f.g + 0.4 * f.b; e = mix(1.0 - e, e, clamp(h * 5.0, 0.0, 1.0)) * 0.42;
      d = clamp((d - e) / (1.0 - e), 0.0, 1.0); }
    return d * uThick * mix(0.6, 1.5, h); }
  void main() { float a = (vUv.x - 0.5) * 6.2831853, b = vUv.y * 3.14159265;
    vec3 d = vec3(sin(b) * sin(a), -cos(b), sin(b) * cos(a)), c = clear(d);
    c += uLit * uDisc * smoothstep(0.99985, 0.99996, dot(d, uSun)); uvec3 cell = uvec3(ivec3(floor(d * 420.0)) + 9000);
      c += uStars * step(0.9982, dice(cell)) * pow(dice(cell + 5u), 6.0) * smoothstep(0.02, 0.3, d.y);
    if (d.y > 0.012) { float s = uLow / d.y, end = min(uHigh / d.y, s + 9000.0), ds = (end - s) / 140.0, T = 1.0, m = dot(d, uSun),
      far = 0.0, seen = 0.0, phase = mix(lobe(m, 0.62), lobe(m, -0.18), 0.45) * 9.0 + 0.30; vec3 L = vec3(0.0);
      s += ds * dice(uvec3(gl_FragCoord.xy, 1.0));
      for (int i = 0; i < 140 && T > 0.01; i++, s += ds) { vec3 p = d * s; float k = cloud(p, true); if (k < 0.001) continue;
        float dark = 0.0, w = 70.0; vec3 q = p; for (int j = 0; j < 7; j++, w *= 1.55) { q += uSun * w; dark += cloud(q, false) * w;
        }
        float light = max(exp(-dark * 0.0060), 0.42 * exp(-dark * 0.0011)) * (1.0 - 0.7 * exp(-k * 9.0)), h = clamp((p.y -
          uLow) / (uHigh - uLow), 0.0, 1.0), o = 1.0 - exp(-k * ds * 0.012);
        L += T * o * (uLit * light * phase + uShade * mix(0.22, 0.85, h * h)); far += T * o * s; seen += T * o; T *= 1.0 - o; }
      float haze = 1.0 - exp(-far / max(seen, 1e-4) / 26000.0);
        c = c * mix(T, 1.0, haze * 0.65) + mix(L, clear(normalize(vec3(d.x, max(d.y, 0.02) * 0.5, d.z))) * (1.0 - T), haze); }
    if (d.y < 0.0) c = mix(uHorizon * 0.8, uGround, smoothstep(0.0, -0.12, d.y)); gl_FragColor = vec4(c, 1.0); }`;

/**
 * The air: far things sink into the colour of the sky behind them, and a shot may add its own medium (mist, a beam of light,
 * spray).
 */
const AIR = (glsl, steps, glow) => `${GLSL}
  uniform sampler2D tPicture; uniform highp sampler2D tDepth; uniform mat4 uBack; uniform float uPass; uniform vec3 uHaze;
    uniform vec2 uReach; varying vec2 vUv; ${glsl}
  void main() { vec4 c = texture2D(tPicture, vUv); c.rgb = min(c.rgb, vec3(60.0)); float z = texture2D(tDepth, vUv).r;
    vec4 a = uBack * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0), b = uBack * vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
    vec3 d = normalize(b.xyz / b.w - uEye); float far = z > 0.999999 ? 1e6 : distance(a.xyz / a.w, uEye), dither =
      fract(dice(uvec3(gl_FragCoord.xy, 3.0)) + uPass * 0.61803399);
    if (far > 9e5) c.rgb += skyAt(d, 0.0) * (1.0 - min(c.a, 1.0));
    else { float up = d.y / uHaze.y, thick = uHaze.x * exp(-uEye.y / uHaze.y) * (abs(up * far) < 1e-3 ? far : (1.0 - exp(-far *
      up)) / up); c.rgb = mix(c.rgb, skyAt(normalize(vec3(d.x, 0.035, d.z)), 5.0), min(1.0 - exp(-thick), uHaze.z)); }
    ${
      steps
        ? `float T = 1.0, end = min(far, uReach.y); vec3 L = vec3(0.0); for (int i = 0; i < ${steps}; i++) {
          float k = (float(i) + dither) / ${steps}.0, s = uReach.x + (uReach.y - uReach.x) * k * k; if (s > end || T < 0.01) break;
      vec4 m = medium(uEye + d * s, d, s); float o = 1.0 - exp(-m.a * (uReach.y - uReach.x) * 2.0 * k / ${steps}.0);
        L += T * o * m.rgb; T *= 1.0 - o; }
    c.rgb = c.rgb * T + L;`
        : ''
    } ${glow ? 'c.rgb += glow(uEye, d, min(far, 1e5), dither);' : ''}
    gl_FragColor = vec4(c.rgb, 1.0); }`;

/** Light falls on film: a soft S curve, so bright parts roll off and never burn flat. Then the lens's dark corners and grain. */
const FILM = `${GLSL}
  uniform sampler2D tSum; uniform float uExposure, uContrast, uColour, uCorner, uGrain, uSeed; uniform vec3 uCool, uWarm;
    varying vec2 vUv;
  void main() { vec2 r = vUv - 0.5; float fringe = dot(r, r) * 0.004;
    vec3 c = vec3(texture2D(tSum, vUv + r * fringe).r, texture2D(tSum, vUv).g, texture2D(tSum, vUv - r * fringe).b) * uExposure;
    c *= mix(1.0, uCorner, smoothstep(0.3, 1.0, length(r * vec2(1.0, 0.82)) * 1.5));
      float l = dot(c, LUMA), top = max(max(c.r, max(c.g, c.b)), 1e-5);
    // mostly per colour (bright goes to white), a part as one (gold stays gold)
    c = max(mix(vec3(l), c, uColour), 1e-5); vec3 own = 1.0 / (1.0 + pow(vec3(0.20) / c, vec3(uContrast)));
      c = mix(own, c / top / (1.0 + pow(0.20 / max(top, 1e-5), uContrast)), 0.22);
    l = dot(c, LUMA); c += uCool * l * (1.0 - l) * (1.0 - l) * 4.0 + uWarm * l * l * (1.0 - l) * 4.0;
    c += (dice(uvec3(gl_FragCoord.xy, uSeed)) - 0.5) * uGrain * (1.0 - 0.6 * l); gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`;

// ------------------------------------------------------------------ the stage
export function openStage(canvas, W, H) {
  const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  const target = (more) => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, ...more });
  const raw = target({ depthBuffer: true, depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) }),
    clear = target(),
    sum = target();
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(45, W / H, 0.05, 30000);
  const shared = {
    uNoise: { value: paintNoise(renderer) },
    uSky: { value: null },
    uFlashSky: { value: null },
    uFlash: { value: 0 },
    uSun: { value: V(0, 1, 0) },
    uEye: { value: V() },
    uTime: { value: 0 },
    uStep: { value: 0 },
    uFrom: { value: new THREE.Matrix4() },
    uTo: { value: new THREE.Matrix4() },
    uLens: { value: new THREE.Vector2(0, 1) },
    uSize: { value: new THREE.Vector2(W, H) },
  };
  const add = quad(
    { tPicture: { value: null }, uPart: { value: 1 } },
    `
      uniform sampler2D tPicture; uniform float uPart; varying vec2 vUv; void main() {
        gl_FragColor = vec4(texture2D(tPicture, vUv).rgb * uPart, 1.0); }`,
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true },
  );
  const film = quad(
    {
      ...shared,
      tSum: { value: sum.texture },
      uSeed: { value: 0 },
      uExposure: { value: 1 },
      uContrast: { value: 1.25 },
      uColour: { value: 1.1 },
      uCorner: { value: 0.7 },
      uGrain: { value: 0.03 },
      uCool: { value: V(-0.02, 0, 0.03) },
      uWarm: { value: V(0.03, 0.005, -0.03) },
    },
    FILM,
  );
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.2, 0.7, 1);
  const stage = { renderer, scene, camera, shared, W, H, before: [], air: null };

  /** Paint the sky. Colours are light, not paint: they may be brighter than 1. sun = direction to the sun or the moon. */
  const paintSky = ({
    sun = V(0, 0.3, -1),
    zenith = [0.07, 0.2, 0.52],
    horizon = [0.62, 0.72, 0.82],
    glow = [1.6, 1.15, 0.7],
    disc = 8,
    lit = [7.5, 6.5, 5],
    shade = [0.55, 0.7, 0.95],
    ground = [0.02, 0.05, 0.08],
    cover = 0.42,
    thick = 1,
    low = 900,
    high = 2600,
    scale = 1,
    seed = 0,
    stars = 0,
    size = 4096,
  } = {}) => {
    const pano = new THREE.WebGLRenderTarget(size, size / 2, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      wrapS: THREE.RepeatWrapping,
    });
    const u = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: Array.isArray(v) ? V(...v) : v }]));
    const brush = quad(
      {
        ...shared,
        ...u({
          uSun: sun.clone().normalize(),
          uZenith: zenith,
          uHorizon: horizon,
          uGlow: glow,
          uLit: lit,
          uShade: shade,
          uGround: ground,
          uCover: cover,
          uThick: thick,
          uLow: low,
          uHigh: high,
          uScale: scale,
          uSeed: seed,
          uDisc: disc,
          uStars: stars,
        }),
      },
      GLSL + SKY,
    );
    renderer.autoClear = false;
    pano.scissorTest = true; // in small tiles, so that no single job is long for the graphics card
    for (let i = 0; i < 32; i++) {
      pano.scissor.set(((i % 8) * size) / 8, (Math.floor(i / 8) * size) / 8, size / 8, size / 8);
      renderer.setRenderTarget(pano);
      brush.render(renderer);
      renderer.getContext().finish();
    }
    renderer.autoClear = true;
    pano.scissorTest = false;
    pano.texture.mapping = THREE.EquirectangularReflectionMapping;
    return pano.texture;
  };
  stage.sky = ({ sun = V(0, 0.3, -1), ...rest } = {}) => {
    const o = { sun, ...rest };
    shared.uSun.value.copy(sun).normalize();
    shared.uSky.value = paintSky(o);
    scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(shared.uSky.value).texture;
  };
  /**
   * A second sky with other light in it (lightning, a fire). shared.uFlash.value says how much of it is there at this moment: 0 to
   * 1.
   */
  stage.flash = (o) => {
    shared.uFlashSky.value = paintSky(o);
  };

  /** Real things have faults: dents, worn colour, uneven gloss. Gives them to a plain three.js material; size = metres of the largest dent.
   * glsl may add its own: void more(vec3 p, vec3 n, inout vec3 c, inout float rough), p = place on the thing, n = the way it faces.
   * */
  stage.weather = (
    material,
    { size = 1, bump = 0.3, mix = 0.4, glsl = 'void more(vec3 p, vec3 n, inout vec3 c, inout float rough) {}' } = {},
  ) => {
    const uniforms = { uDent: { value: V(1 / size, bump * size, mix) } };
    material.customProgramCacheKey = () => glsl;
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSpot, vFace;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vFace = normal;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\n${GLSL} varying vec3 vSpot, vFace; uniform vec3 uDent; uniform mat3 normalMatrix; ${glsl}
        float dents(vec3 p) { p *= uDent.x; return 0.55 * noise(p * 0.125).a + 0.30 * noise(p * 0.31 + 0.2).a + 0.22 * noise(p *
          0.83 + 0.6).r + 0.12 * noise(p * 2.1 + 0.4).r; }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float worn = dents(vSpot + 31.0);
          diffuseColor.rgb *= mix(1.0, 0.35 + 1.15 * worn, uDent.z);
          roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.45 + 0.95 * worn, uDent.z), 0.05, 1.0);
          more(vSpot, normalize(vFace), diffuseColor.rgb, roughnessFactor);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
            { float e = 0.02 / uDent.x, h = dents(vSpot);
              vec3 g = (vec3(dents(vSpot + vec3(e, 0.0, 0.0)), dents(vSpot + vec3(0.0, e, 0.0)), dents(vSpot + vec3(0.0, 0.0,
              e))) - h) / e; g -= normalize(vFace) * dot(g, normalize(vFace)); normal = normalize(normal - normalize(normalMatrix *
              g + 1e-6) * min(length(g) * uDent.y, 1.6)); }`,
        );
    };
    return material;
  };

  /**
   * Drops, rain, sparks, snow: `count` streaks along their way. glsl: vec4 drop(float id, float t) = place + radius in metres, vec4
   * shine(float id, float t, vec3 place) = light + how solid (0 = only light).
   */
  stage.swarm = (count, glsl, uniforms = {}) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = count;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...shared, ...uniforms },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${GLSL}
        uniform float uStep; uniform vec2 uSize; uniform mat4 uFrom, uTo; uniform vec2 uLens; varying vec4 vShine;
          varying vec3 vRod; ${glsl}
        void main() { float id = float(gl_InstanceID); vec4 a = drop(id, uTime - uStep * 0.5), b = drop(id, uTime + uStep * 0.5),
          mid = drop(id, uTime);
          vec4 p = uFrom * vec4(a.xyz, 1.0), q = uTo * vec4(b.xyz, 1.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); if (a.w <= 0.0 || p.w < 0.06 || q.w < 0.06 || distance(a.xyz,
            b.xyz) > 1e-4 + 4.0 * min(distance(a.xyz, mid.xyz), distance(mid.xyz, b.xyz))) return; // it jumped back to its start
          vec2 s = p.xy / p.w * uSize * 0.5, e = q.xy / q.w * uSize * 0.5; float len = distance(s, e),
            big = projectionMatrix[1][1] * uSize.y * 0.5, r = a.w * big / p.w, R = max(length(vec2(r, uLens.x * big *
            abs(1.0 / p.w - 1.0 / uLens.y))), 0.75);
          vec2 way = len > 0.01 ? (e - s) / len : vec2(1.0, 0.0);
            vShine = shine(id, uTime, a.xyz) * (r * r / (R * R)) * (2.0 * R / (len + 2.0 * R));
            vRod = vec3(position.x * (0.5 * len + R), position.y * R, 0.5 * len) / R;
          vec4 c = mix(p, q, 0.5); gl_Position = vec4(((s + e) * 0.5 + way * vRod.x * R + vec2(-way.y, way.x) * vRod.y *
            R) / (uSize * 0.5), c.z / c.w, 1.0); }`,
      fragmentShader: `
          varying vec4 vShine; varying vec3 vRod; void main() {
            float d = length(vec2(max(abs(vRod.x) - max(vRod.z - 0.62, 0.0), 0.0),
            vRod.y));
            gl_FragColor = vShine * smoothstep(1.0, 0.25, d); }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    scene.add(mesh);
    return mesh;
  };

  /** What the air does. haze = [thickness per metre, height in metres, most it may hide]. medium: GLSL vec4 medium(vec3 p, vec3 dir, float far) = light + thickness, asked at `steps` places from reach[0] to reach[1] metres.
   * glow: true if the GLSL also has vec3 glow(vec3 eye, vec3 dir, float far, float dither) = light that is added (a beam, a halo).
   * */
  stage.setAir = ({
    haze = [0.0002, 400, 0.95],
    medium = '',
    steps = /vec4 medium/.test(medium) ? 40 : 0,
    glow = false,
    reach = [0.2, 120],
    uniforms = {},
  } = {}) => {
    stage.air = quad(
      {
        ...shared,
        ...uniforms,
        tPicture: { value: raw.texture },
        tDepth: { value: raw.depthTexture },
        uBack: { value: new THREE.Matrix4() },
        uPass: { value: 0 },
        uHaze: { value: V(...haze) },
        uReach: { value: new THREE.Vector2(...reach) },
      },
      AIR(medium, steps, glow),
    );
  };

  /** Point the camera, move it a little on its lens, shift the picture by a part of a pixel. */
  const point = (c, { eye, look, roll = 0 }, shift = V()) => {
      c.position.copy(eye);
      c.up.set(0, 1, 0);
      c.lookAt(look);
      c.rotateZ(roll);
      c.translateX(shift.x);
      c.translateY(shift.y);
      c.updateMatrixWorld();
      return c;
    },
    twin = new THREE.PerspectiveCamera();
  const aim = (shot, t, step, k, n) => {
    const view = shot.camera(t),
      r = n === 1 ? 0 : Math.sqrt(spread(k, 2)) * (view.blur || 0),
      a = spread(k, 3) * Math.PI * 2,
      shift = V(Math.cos(a) * r, Math.sin(a) * r),
      tent = (u) => (n === 1 ? 0 : u < 0.5 ? Math.sqrt(2 * u) - 1 : 1 - Math.sqrt(2 - 2 * u));
    const depth = Math.max(
      0.05,
      -V()
        .copy(view.focus || view.look)
        .applyMatrix4(point(camera, view).matrixWorldInverse).z,
    );
    camera.fov = view.fov || 40;
    camera.updateProjectionMatrix();
    point(camera, view, shift);
    shared.uEye.value.copy(camera.position);
    const P = camera.projectionMatrix.elements;
    P[8] += (-P[0] * shift.x) / depth + (2 * tent(spread(k, 5))) / W;
    P[9] += (-P[5] * shift.y) / depth + (2 * tent(spread(k, 7))) / H;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    P[8] += (P[0] * shift.x) / depth;
    P[9] += (P[5] * shift.y) / depth;
    // the streaks blur themselves, and need to know where the camera was and will be
    shared.uLens.value.set(n === 1 ? 0 : view.blur || 0, depth);
    shared.uFrom.value.multiplyMatrices(camera.projectionMatrix, point(twin, shot.camera(t - step / 2)).matrixWorldInverse);
    shared.uTo.value.multiplyMatrices(camera.projectionMatrix, point(twin, shot.camera(t + step / 2)).matrixWorldInverse);
    P[8] -= (P[0] * shift.x) / depth;
    P[9] -= (P[5] * shift.y) / depth;
  };

  /** Draw the picture of second t from n sub-pictures. shot = { at(t, k, n), camera(t), look, shutter }. */
  stage.draw = (shot, t, n = 16) => {
    const open = (shot.shutter ?? 0.5) / 30,
      look = { ...(typeof shot.look === 'function' ? shot.look(t) : shot.look) };
    if (!stage.air) stage.setAir();
    shared.uStep.value = open / n;
    renderer.setRenderTarget(sum);
    renderer.setClearColor(0, 1);
    renderer.clear();
    for (let k = 0; k < n; k++) {
      const now = n === 1 ? t : t + ((k + 0.5) / n - 0.5) * open,
        u = stage.air.material.uniforms;
      shared.uTime.value = now;
      shot.at?.(now, k, n);
      aim(shot, now, open / n, k, n);
      stage.before.forEach((f) => f(k));
      renderer.setRenderTarget(raw);
      renderer.setClearColor(0, 0);
      renderer.render(scene, camera);
      u.uPass.value = k;
      u.uBack.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
      renderer.setRenderTarget(clear);
      stage.air.render(renderer);
      add.material.uniforms.tPicture.value = clear.texture;
      add.material.uniforms.uPart.value = 1 / n;
      renderer.setRenderTarget(sum);
      renderer.autoClear = false;
      add.render(renderer);
      renderer.autoClear = true;
      if (k % 4 === 3) renderer.getContext().finish();
    } // short jobs, or the system takes the graphics card away
    [bloom.strength, bloom.radius, bloom.threshold] = look.bloom || [0.2, 0.7, 1];
    bloom.render(renderer, sum, sum, 0, false);
    const f = film.material.uniforms;
    for (const [k, v] of Object.entries(look))
      if (k !== 'bloom') f['u' + k[0].toUpperCase() + k.slice(1)].value = Array.isArray(v) ? V(...v) : v;
    f.uSeed.value = Math.round(t * 30) % 240;
    renderer.setRenderTarget(null);
    film.render(renderer);
  };
  return stage;
}
