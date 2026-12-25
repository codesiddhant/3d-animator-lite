// beach.js: the ground. Ribbed sand, the pool the last tide has left behind (level y = 0), the slope down to the sea, and the sea.
import { THREE, V, GLSL } from 'lite/engine.js';
import { water, pack } from 'lite/water.js';
import { SUNSHINE } from './umbrella.js';

export const SEA = -0.55; // the sea lies lower than the pool, in metres

/** the shape of the beach, for every shader that needs it */
const LAND = (seconds) => `
  uniform sampler2D tWind; const float LOOP = ${seconds.toFixed(1)};
  // the wind at p: a gust runs over the beach from the left, 15 metres in a second
  float windAt(vec2 p) { return textureLod(tWind, vec2((uTime - dot(p, vec2(0.066, 0.014))) / LOOP, 0.5), 0.0).r; }
  float shore(float x) { return -12.6 + 0.20 * x + 1.9 * sin(x * 0.085 + 1.0); }
  // without its ripples
  float broad(vec2 p) { vec2 w = vec2(noise(vec3(p * 0.034, 0.21)).a, noise(vec3(p * 0.034, 0.67)).a) - 0.5, q = p + w * 5.0;
    float pool = 1.0 - smoothstep(0.50, 1.30, length((q - vec2(0.9, 5.0)) / vec2(5.4, 2.15)));
    float h = 0.095 - 0.215 * pool + 0.17 * (noise(vec3(p * 0.052, 0.4)).a - 0.5) + 0.050 * (noise(vec3(p * 0.17, 0.8)).a - 0.5);
    h = mix(h, 0.10, exp(-dot(p, p) / 1.3)); float off = p.y - shore(p.x);
    return h - 0.66 * pow(1.0 - clamp(off / 12.4, 0.0, 1.0), 1.2) - 0.09 * max(-off, 0.0); }
  // ripples: long ribs that the water has left, 0 = trough, 1 = crest
  float rib(vec2 p, vec2 d, float apart, float s) {
    float a = dot(p, d) * 6.2832 / apart + 10.0 * noise(vec3(p * 0.040, s)).a + 3.4 * noise(vec3(p * 0.16, s + 0.3)).a + 1.1 *
    noise(vec3(p * 0.55, s + 0.6)).a;
    return pow(0.5 + 0.5 * sin(a + 0.55 * sin(a)), 1.25); }
  float ribs(vec2 p) { float m = smoothstep(0.42, 0.58, noise(vec3(p * 0.11, 0.15)).a);
    return mix(rib(p, vec2(0.962, -0.273), 0.150, 0.11), rib(p, vec2(0.985, 0.120), 0.185, 0.52), m); }
  float land(vec2 p, out float crest) { float h = broad(p), off = p.y - shore(p.x); crest = ribs(p);
    float much = (0.30 + 0.90 * smoothstep(0.35, 0.65, noise(vec3(p * 0.075, 0.9)).a)) * smoothstep(1.0, 7.0, off) * (0.12 + 0.88 *
      smoothstep(0.03, 0.095, h)) * (1.0 - 0.8 * exp(-dot(p, p) / 0.10));
    h += 0.0155 * much * (crest - 0.4) + 0.0045 * (noise(vec3(p * 0.9, 0.3)).r - 0.55) + 0.0016 * (noise(vec3(p * 3.7, 0.6)).r -
      0.55);
    // sand thrown up round the foot of the pole, and a tail of it on the side away from the wind
    vec2 q = p - vec2(0.05, 0.0); h += 0.060 * exp(-dot(q, q) / 0.018) + 0.022 * exp(-pow(p.y / 0.10, 2.0) - pow((p.x -
      0.42) / 0.36, 2.0));
    return h; }
  // streams of sand that the wind drives over the ground
  float veil(vec2 p) { vec2 q = vec2(p.x + 0.12 * p.y, p.y - 0.12 * p.x); float t = uTime / LOOP;
    float a = 0.60 * noise(vec3(q.x * 0.045 - 4.0 * t, q.y * 0.26 + 0.2, t)).a + 0.40 * noise(vec3(q.x * 0.13 - 11.0 * t, q.y *
      0.95, 0.5 + t)).a, g = windAt(p);
    return smoothstep(0.62 - 0.22 * g, 0.86 - 0.16 * g, a) * smoothstep(0.05, 0.9, g); }`;

export function beach(stage, { seconds, umbrella, wind, kicks, hide = [] }) {
  const { shared, scene } = stage;
  // the wind of the whole film as a strip of 256 values, so that a shader can ask what it was a moment ago
  const strip = new THREE.DataTexture(
    Float32Array.from({ length: 1024 }, (_, i) => wind((((i >> 2) + 0.5) / 256) * seconds)),
    256,
    1,
    THREE.RGBAFormat,
    THREE.FloatType,
  );
  strip.wrapS = THREE.RepeatWrapping;
  strip.minFilter = strip.magFilter = THREE.LinearFilter;
  strip.needsUpdate = true;
  const uniforms = { ...shared, ...umbrella.light, tWind: { value: strip }, uPixel: { value: 0.001 } },
    land = LAND(seconds);

  // ---------------------------------------------------------------- the sea: rows of breakers, one every four seconds, running up
  // the beach

  const sea = water(stage, {
    loop: seconds,
    rows: 900,
    cols: 900,
    net: () => [
      pack(900, -5200, 5200, (d) => 0.12 + Math.abs(d) * 0.013),
      pack(900, -7000, -4, (d) => 0.05 + Math.abs(d + 12) * 0.0085),
    ],
    waves: 60,
    longest: 9,
    steep: 0.034,
    wind: 1.0,
    fan: 1.2,
    foam: 0.1,
    deep: [0.005, 0.014, 0.017],
    clear: [0.55, 0.16, 0.15],
    glow: [0.06, 0.22, 0.17],
    sunLight: [9, 5.6, 2.9],
    uniforms: { tWind: uniforms.tWind },
    mirror: { far: 9, hide },
    shape: `${land}
      // one row of breakers: x = height, y = foam. off = metres out from the water line
      vec2 breaker(vec2 q) { float off = shore(q.x) - q.y, wob = noise(vec3(q.x * 0.011, 0.3, 0.2)).a - 0.5, k = off / 11.5 +
        uTime / 4.0 + 1.4 * wob, n = mod(floor(k), 2.0), f = fract(k);
        float wild = noise(vec3(q.x * 0.024, n * 0.37, 0.5)).a, tall = smoothstep(80.0, 20.0, off) * smoothstep(-1.0, 9.0, off) *
          (0.42 + 0.75 * wild);
        float crest = f < 0.90 ? exp(-f * 4.6) : smoothstep(0.90, 1.0, f), broken = smoothstep(0.35, 0.65, wild * 0.6 + 0.8 *
          smoothstep(27.0, 8.0, off));
        return vec2(0.86 * tall * crest * (1.0 - 0.35 * broken), broken * (f < 0.90 ? 1.25 * exp(-f * 3.2) : 1.15 *
          smoothstep(0.90, 0.94, f)) + 0.55 * smoothstep(7.0, 0.5, off)); }
      float level(vec2 q) { float off = shore(q.x) - q.y;
        return ${SEA} + 0.10 * exp(-max(off, 0.0) / 6.0) * sin(uTime * 1.5708 + 5.0 * noise(vec3(q.x * 0.02, 0.4, 0.1)).a) +
        breaker(q).x; }
      void carry(vec2 q, out vec2 m, out vec3 P, out vec3 Ps, out vec3 Pz, out vec4 I) {
        float e = 0.08, y = level(q), off = shore(q.x) - q.y; m = q; P = vec3(q.x, y, q.y);
        Ps = vec3(1.0, (level(q + vec2(e, 0.0)) - y) / e, 0.0); Pz = vec3(0.0, (level(q + vec2(0.0, e)) - y) / e, 1.0);
        vec2 b = breaker(q); I = vec4(0.25, b.y, 1.0, smoothstep(0.5, 14.0, off)); }`,
  });

  // ---------------------------------------------------------------- the sand and the pool: one net, tight where the camera stands
  const NX = 1300,
    NZ = 1300,
    xs = pack(NX, -260, 260, (d) => 0.01 + Math.abs(d - 1.9) * 0.0062),
    zs = pack(NZ, -44, 13, (d) => 0.008 + Math.abs(d - 7.6) * 0.0052),
    g = new THREE.BufferGeometry(),
    at = new Float32Array(NX * NZ * 3),
    ix = new Uint32Array((NX - 1) * (NZ - 1) * 6);
  for (let j = 0, o = 0, w = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++, o++) {
      at.set([xs[i], 0, zs[j]], o * 3);
      if (i < NX - 1 && j < NZ - 1) {
        ix.set([o, o + NX, o + 1, o + 1, o + NX, o + NX + 1], w);
        w += 6;
      }
    }
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  const sand = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, tMirror: sea.uniforms.tMirror, uMirror: sea.uniforms.uMirror },
      vertexShader: `${GLSL}
        ${land} varying vec3 vP; void main() { float c, h = land(position.xz, c); if (position.z > 0.3) h = max(h, 0.0);
        vP = vec3(position.x, h, position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `${GLSL}
        ${SUNSHINE} ${land} uniform vec3 uStrike, uStrikeWay; uniform sampler2D tMirror; uniform mat4 uMirror; uniform float uPixel;
          varying vec3 vP;
      // what stands over the ground at p, seen in direction r: the umbrella upside down, before the painted sky
      vec3 mirror(vec3 p, vec3 r, float rough) { vec3 far = p + r * max(length(p.xz) - 0.2, 0.3);
        vec4 s = uMirror * vec4(far.x, -far.y, far.z, 1.0);
        vec2 at = s.xy / s.w * 0.5 + 0.5; vec4 o = textureLod(tMirror, at, 6.0 * rough);
          o *= smoothstep(0.0, 0.03, at.x) * smoothstep(1.0, 0.97, at.x) * smoothstep(0.0, 0.02, at.y);
        return skyAt(r, 0.5 + 7.0 * rough) * (1.0 - o.a) + o.rgb; }
      // the skin of the pool: small waves that run with the wind, each a whole number of times in the film. A gust makes them rough
      vec2 shiver(vec2 p, float foot, float g) { vec2 s = vec2(0.0); for (int i = 0; i < 16; i++) {
        float k = float(i), a = 0.12 + 1.7 * (fract(k * 0.618 + 0.3) - 0.5), size = 0.055 * pow(1.145, k);
          float w = 6.2832 / size, turns = floor(LOOP * sqrt(9.81 * w + 7.4e-5 * w * w * w) / 6.2832 + 0.5);
            vec2 d = vec2(cos(a), sin(a));
          float see = 1.0 - smoothstep(0.25, 0.6, foot / size);
            s += d * cos(dot(d, p) * w - 6.2832 * turns * uTime / LOOP + k * 2.4) * see; }
        float cat = noise(vec3(p.x * 0.10 - 3.0 * uTime / LOOP, p.y * 0.17, 0.2)).a;
          return s * (0.0011 + 0.034 * g * g * g * smoothstep(0.30, 0.70, cat + 0.25 * g)); }
      void main() { vec3 v = uEye - vP; float dist = length(v); v /= dist; float foot = dist * uPixel; vec2 p = vP.xz;
        float crest, c1, c2, e = max(0.0035, foot * 1.2);
        float h = land(p, crest), hx = land(p + vec2(e, 0.0), c1), hz = land(p + vec2(0.0, e), c2), off = p.y - shore(p.x), g =
          windAt(p);
        bool pond = p.y > 0.3; float deep = pond ? max(-h, 0.0) : 0.0; vec3 n = normalize(vec3(h - hx, e, h - hz));
        // grains: only the nearest sand shows them
        float near = smoothstep(0.0040, 0.0008, foot); uvec3 cell = uvec3(ivec3(ivec2(floor(p / 0.0028)) + 40000, 3));
          float grain = dice(cell);
        n = normalize(n + (vec3(dice(cell + 3u), 0.5, dice(cell + 5u)) - 0.5) * 0.36 * near);
        // damp near the pool and near the sea
        float damp = pond ? smoothstep(0.070, 0.004, h + 0.035 * (noise(vec3(p * 0.21, 0.5)).a - 0.5)) : 0.0;
          damp = max(damp, smoothstep(6.5, 1.5, off + 2.0 * (noise(vec3(p * 0.09, 0.1)).a - 0.5)));
        float film = pond ? smoothstep(0.022, 0.0, h) : 0.0; film = max(film, smoothstep(3.6, 0.6, off));
        vec3 paint = mix(vec3(0.42, 0.335, 0.245), vec3(0.50, 0.42, 0.32), noise(vec3(p * 0.13, 0.7)).r) * (0.84 + 0.20 * crest) *
          mix(1.0, 0.72 + 0.56 * grain, near);
        paint *= 1.0 - 0.30 * smoothstep(0.55, 0.75, noise(vec3(p * vec2(0.9, 0.35), 0.9)).a) * (1.0 - crest);
          // dark heavy grains lie in the troughs
        paint *= mix(vec3(1.0), vec3(0.34, 0.31, 0.29), damp);
        vec3 shade = sunOn(vP, 6.2832 * dice(uvec3(gl_FragCoord.xy, uint(uTime * 9600.0)))), sun = uSunLight * shade;
          float nl = max(dot(n, uSun), 0.0);
        float foot_ = 1.0 - 0.55 * exp(-length(p - vec2(0.02, 0.0)) / 0.09), under = 1.0 - 0.45 * exp(-dot(p, p) / 1.1);
        vec3 soft = skyAt(normalize(n + vec3(0.0, 0.6, 0.0)), 7.5) * (0.55 + 0.45 * crest) * foot_ * under;
        vec3 c = paint * (sun * nl * 0.3183 + soft + uStrike * max(dot(n, uStrikeWay) + 0.15, 0.0));
        // wet sand shines
        vec3 wn = normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.35 * (1.0 - film) + 0.10));
          float nv = max(dot(wn, v), 0.03), F = 0.02 + 0.98 * pow(1.0 - nv, 4.4); vec3 r = reflect(-v, wn); r.y = abs(r.y) + 0.004;
          r = normalize(r);
        c = mix(c, mirror(vP, r, mix(0.55, 0.22, film)), F * damp * mix(0.30, 0.85, film));
        // the pool
        if (deep > 0.0) { float edge = smoothstep(0.0, 0.006, deep);
          vec2 s = shiver(p, foot / max(v.y, 0.05) * 0.5, g) * smoothstep(0.0, 0.05, deep);
          vec3 m = normalize(vec3(-s.x, 1.0, -s.y)); float mv = max(dot(m, v), 0.02), M = 0.03 + 0.97 * pow(1.0 - mv, 3.4);
            vec3 k = reflect(-v, m); k.y = abs(k.y) + 0.004; k = normalize(k);
          vec3 floor_ = c * exp(-vec3(9.0, 5.0, 4.5) * deep * 2.0) + vec3(0.004, 0.010, 0.010) * smoothstep(0.0, 0.1, deep);
          vec3 half_ = normalize(v + uSun); float gl = pow(max(dot(m, half_), 0.0), 900.0) * 20.0;
          c = mix(c, mix(floor_, mirror(vP, k, 0.02 + 0.10 * g * g), M) + sun * min(gl, 3.0) * 0.05, edge); }
        // sand in the wind, close over the ground
        float w = veil(p) * (deep > 0.0 ? 0.22 : 1.0 - 0.5 * film);
          c = mix(c, vec3(0.50, 0.40, 0.29) * (sun * 0.115 + skyAt(vec3(0.0, 1.0, 0.0), 8.0) + uStrike * 0.3), w * 0.62);
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  sand.frustumCulled = false;
  scene.add(sand);
  hide.push(sand);

  // ---------------------------------------------------------------- grains that hop over the ground: in a light wind a few, in the
  // gust all of them

  const grains = stage.swarm(
    50000,
    `${land} uniform vec3 uSunLight, uStrike;
    vec4 drop(float id, float t) { uvec3 i = uvec3(uint(id), 3u, 1u); float turns = 4.0 + floor(4.0 * dice(i + 2u));
      vec2 p = vec2(mod(dice(i) * 26.0 + 26.0 * turns * t / LOOP, 26.0) - 10.0, mix(-10.0, 8.6, dice(i + 5u))); p.y += 0.12 * p.x;
        float g = windAt(p);
      if (dice(i + 9u) > 1.05 * smoothstep(0.50, 1.0, g) || p.y > uEye.z - 1.7) return vec4(0.0);
      float hop = fract(dice(i + 11u) + t * (8.0 + floor(9.0 * dice(i + 15u))) / LOOP), up = 0.015 + 0.55 * pow(dice(i + 13u), 5.0);
      return vec4(p.x, max(broad(p), 0.0) + 4.0 * up * hop * (1.0 - hop), p.y, 0.0010 + 0.0028 * pow(dice(i + 17u), 4.0)); }
    vec4 shine(float id, float t, vec3 p) { return vec4(uSunLight * 0.34 + skyAt(vec3(0.0, 1.0, 0.0), 8.0) * 0.6 + uStrike * 0.4,
      0.6) * smoothstep(0.50, 0.85, windAt(p.xz)); }`,
    { ...uniforms },
  );
  hide.push(grains);
  // ---------------------------------------------------------------- the sand that jumps up where the pole is torn at, and where it
  // falls back

  hide.push(
    stage.swarm(
      3600,
      `${land} uniform vec3 uSunLight, uStrike; uniform vec2 uKicks;
      vec4 drop(float id, float t) { uvec3 i = uvec3(uint(id), 21u, 6u);
        float c = dice(i), born = (mod(id, 2.0) < 0.5 ? uKicks.x : uKicks.y) + 0.12 * c * c, old = mod(t, LOOP) - born, life =
        0.30 + 0.55 * dice(i + 3u);
        if (old < 0.0 || old > life) return vec4(0.0); float a = 6.2832 * dice(i + 5u), v = 0.4 + 1.7 * pow(dice(i + 7u), 1.6);
        vec3 p = vec3(cos(a) * 0.035, 0.14, sin(a) * 0.035) + vec3(cos(a) * v * 0.45 + 0.5, v * 1.35, sin(a) * v * 0.45) * old +
          0.5 * vec3(9.0, -9.8, 1.1) * old * old;
        return vec4(p, p.y < 0.08 ? 0.0 : (0.0016 + 0.0050 * pow(dice(i + 9u), 5.0)) * smoothstep(life, life * 0.5, old)); }
      vec4 shine(float id, float t, vec3 p) { return vec4(vec3(0.50, 0.40, 0.29) * (uSunLight * 0.26 + skyAt(vec3(0.0, 1.0, 0.0),
        8.0) + uStrike * 0.4), 0.9); }`,
      { ...uniforms, uKicks: { value: new THREE.Vector2(...kicks) } },
    ),
  );
  // ---------------------------------------------------------------- and the finest of it: a golden smoke close over the ground
  const smoke = `${land} uniform vec3 uSunLight, uStrike;
    vec4 medium(vec3 p, vec3 d, float far) { if (p.y > 1.6 || p.z < -12.0) return vec4(0.0);
      float g = windAt(p.xz), y = p.y - max(broad(p.xz), 0.0); if (g < 0.2 || y < 0.0) return vec4(0.0);
      float t = uTime / LOOP, puff = noise(vec3(p.x * 0.09 - 7.0 * t, p.y * 0.35, p.z * 0.11 + t)).r;
      float k = 0.42 * veil(p.xz) * exp(-y / 0.085) + 0.13 * g * g * smoothstep(0.55, 0.95, puff + 0.06 * g) * exp(-y / 0.42);
      return vec4(vec3(0.80, 0.66, 0.50) * (uSunLight * (0.46 * lobe(dot(d, uSun), 0.5) + 0.012) + skyAt(vec3(0.0, 1.0, 0.0),
        8.0) * 0.8 + uStrike * 0.35), k); }`;
  stage.before.push(() => {
    uniforms.uPixel.value = (2 * Math.tan((stage.camera.fov * Math.PI) / 360)) / stage.H;
  });
  return { sand, sea, smoke, uniforms };
}
