// wave.js: the shape of one breaking wave, drawn as a side view that changes while the wave runs: swell, steep wall, thrown lip,
// closed tunnel.
// The curves are worked out once and kept as a table (how far along the curve, how far broken). The sea reads the table, and so
// does the boat.
import { THREE, V, clamp, lerp, smooth } from 'lite/engine.js';
import { pack } from 'lite/water.js';

// side views in wave heights: x = toward us, y = up, the crest stands at (0, 1)
const BACK = [
  [-4.2, 0],
  [-3.75, 0.008],
  [-3.1, 0.07],
  [-2.45, 0.19],
  [-1.8, 0.385],
  [-1.2, 0.62],
  [-0.65, 0.84],
  [-0.25, 0.965],
  [0, 1],
];
const SWELL = [
  [0, 1],
  [0.24, 0.94],
  [0.5, 0.78],
  [0.82, 0.55],
  [1.2, 0.31],
  [1.66, 0.12],
  [2.25, 0.015],
  [2.8, 0],
];
const TUNNEL = [
  [0, 1],
  [-0.13, 0.72],
  [-0.19, 0.47],
  [-0.1, 0.24],
  [0.16, 0.07],
  [0.62, -0.03],
  [1.5, -0.04],
  [2.8, 0],
];
const REACH = 1.45,
  CREST = 0.3,
  LIP = 0.12,
  EDGE = CREST + LIP,
  ROOT = EDGE + LIP,
  S = 1024,
  P = 64; // CREST, EDGE, ROOT: where these lie along the curve (0 = trough behind, 1 = trough in front)

/** a smooth line through points, cut into n equal steps: [[x, y, metres so far], ...] */
function draw(points, n) {
  const at = (i) => points[clamp(i, 0, points.length - 1)],
    fine = [];
  for (let i = 0; i < points.length - 1; i++)
    for (let j = 0; j < 24; j++) {
      const k = j / 24;
      fine.push(
        [0, 1].map((d) => {
          const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)].map((q) => q[d]);
          return 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - e) * k * k + (3 * b - a - 3 * c + e) * k * k * k);
        }),
      );
    }
  fine.push(at(99));
  let long = 0;
  fine.forEach((q, i) => {
    if (i) long += Math.hypot(q[0] - fine[i - 1][0], q[1] - fine[i - 1][1]);
    q[2] = long;
  });
  let i = 0;
  return Array.from({ length: n }, (_, j) => {
    const s = (long * j) / (n - 1);
    while (i < fine.length - 2 && fine[i + 1][2] < s) i++;
    const [a, b] = [fine[i], fine[i + 1]],
      k = clamp((s - a[2]) / (b[2] - a[2] || 1));
    return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), s];
  });
}
/**
 * the whole curve when the wave is broken by p (0 = swell, 0.3 = wall, 1 = the lip has landed): back, top of the lip, its
 * underside, wall and foot
 */
function section(p) {
  const steep = smooth(0, 0.55, p),
    out = Math.pow(clamp((p - 0.3) / 0.7), 0.92),
    thick = 0.15 * smooth(0.28, 0.5, p),
    top = [],
    under = [];
  for (let i = 0; i <= 12; i++) {
    const k = i / 12,
      u = out * k,
      dx = REACH,
      dy = 0.16 - 2.32 * u,
      l = Math.hypot(dx, dy),
      h = out ? thick * (1 - Math.pow(k, 1.35)) + 0.012 * smooth(0.3, 0.36, p) : 0;
    top.push([REACH * u, 1 + 0.16 * u - 1.16 * u * u]);
    under.push([top[i][0] + (dy / l) * h, top[i][1] - (dx / l) * h]);
  }
  const wall = SWELL.map((a, i) => [lerp(a[0], TUNNEL[i][0], steep), lerp(a[1], TUNNEL[i][1], steep)]);
  wall[0] = under[0];
  const n = [CREST, LIP, LIP, 1 - ROOT].map((k) => Math.round(k * S)),
    parts = [draw(BACK, n[0]), draw(top, n[1]), draw(under.reverse(), n[2]), draw(wall, n[3])],
    len = parts.map((q) => q[q.length - 1][2]);
  // rest = where this drop of water lay before the wave came. The wall and the back are drawn out of the flat sea, the lip out of
  // the crest
  return parts.flatMap((q, j) =>
    q.map(([x, y, s]) => ({ x, y, rest: [-4.2 * (1 - s / len[0]), s, s - len[2], (2.8 * s) / len[3]][j] })),
  );
}

export function giantWave({ height = 14, loop = 8, cross = 3, sun }) {
  const long = 7 * height,
    speed = long / loop,
    A = new Float32Array(S * P * 4),
    B = new Float32Array(S * P * 4),
    W = new Float32Array(64 * P * 4),
    l = Math.hypot(sun.x, sun.y),
    ux = sun.x / l,
    uy = sun.y / l;
  for (let j = 0; j < P; j++) {
    const c = section(j / (P - 1)).slice(0, S);
    while (c.length < S) c.push(c[c.length - 1]);
    for (let i = 0; i < S; i++) {
      let a = i,
        b = i,
        d = 0;
      while (d < 0.006 && b - a < 60) {
        a = Math.max(0, a - 1);
        b = Math.min(S - 1, b + 1);
        d = Math.hypot(c[b].x - c[a].x, c[b].y - c[a].y);
      }
      const tx = (c[b].x - c[a].x) / (d || 1),
        ty = (c[b].y - c[a].y) / (d || 1);
      // the way of a sunbeam to this place: only the pieces inside the water count
      const cuts = [];
      for (const back of [0, 7])
        for (let e = 0; e < S - 4; e += 4) {
          if (!back && Math.abs(e - i) < 8) continue;
          const dx = c[e + 4].x - c[e].x,
            dy = c[e + 4].y - c[e].y,
            den = ux * dy - uy * dx;
          if (Math.abs(den) < 1e-9) continue;
          const wx = c[e].x - back - c[i].x,
            wy = c[e].y - c[i].y,
            t = (wx * dy - wy * dx) / den,
            v = (wx * uy - wy * ux) / den;
          if (t > 0.002 && v >= 0 && v < 1) cuts.push(t);
        }
      let way = 0;
      cuts.sort((m, n) => m - n);
      // counted from the far end, for a beam always comes out of the open air
      for (let k = cuts.length - 1; k >= 0; k -= 2) way += cuts[k] - (k ? cuts[k - 1] : 0);
      A.set([c[i].x * height, c[i].y, c[i].rest * height, Math.min(60, (way * height) / l)], (j * S + i) * 4);
      B.set([tx, ty, clamp(d / Math.abs(c[b].rest - c[a].rest || 1e9), 0.5, 2.5), 0], (j * S + i) * 4);
    }
    for (let i = 0; i < CREST * S - 30; i++) {
      let sum = 0;
      for (let k = -30; k <= 30; k++) sum += A[(j * S + Math.max(i + k, 0)) * 4 + 3];
      B[(j * S + i) * 4 + 3] = sum / 61;
    } // the shadow of the next wave on this one's back has a soft edge
    for (let i = 0; i < CREST * S - 30; i++) A[(j * S + i) * 4 + 3] = B[(j * S + i) * 4 + 3];
    // the front wall alone: how far forward it stands at each height, and how much light comes through it there
    for (let k = 0; k < 64; k++) {
      let i = S - 1;
      while (i > ROOT * S + 2 && c[i].y < k / 63) i--;
      W.set([c[i].x * height, A[(j * S + i) * 4 + 3], 0, 0], (j * 64 + k) * 4);
    }
  }
  const tex = (data, w) => {
    const t = new THREE.DataTexture(data, w, P, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const uniforms = {
    uCurve: { value: tex(A, S) },
    uCurveT: { value: tex(B, S) },
    uWall: { value: tex(W, 64) },
    uWaveH: { value: height },
    uSpeed: { value: speed },
    uCross: { value: cross },
    uLoop: { value: loop },
  };

  // how far the wave is broken at place z along it, a seconds after its crest went by; how high it is there; how its line is bent
  // around us
  const broken = (z, a) => clamp(0.26 + 0.3 * a - 0.04 * z + 0.035 * Math.sin(z * 0.23 + 1) + 0.02 * Math.sin(z * 0.61), 0, 2.4);
  const tall = (z, p) => height * (1 + 0.05 * Math.sin(z * 0.11 + 0.6)) * (1 - 0.45 * smooth(1.05, 2.2, p)),
    bend = (z) => 9 * (1 - Math.exp((-z * z) / 1800));
  const shape = `uniform sampler2D uCurve, uCurveT, uWall; uniform float uWaveH, uSpeed, uCross, uLoop; varying vec3 vWave;
    float age(float n) { return uTurn - uCross + n * uLoop; }
    float broken(float z, float a) { return clamp(0.26 + 0.30 * a - 0.040 * z + 0.035 * sin(z * 0.23 + 1.0) + 0.02 * sin(z * 0.61),
      0.0, 2.4); }
    float tall(float z, float p) { return uWaveH * (1.0 + 0.05 * sin(z * 0.11 + 0.6)) * (1.0 - 0.45 * smoothstep(1.05, 2.2, p)); }
    float bend(float z) { return 9.0 * (1.0 - exp(-z * z / 1800.0)); }
    vec4 curve(sampler2D t, float s, float p) { return textureLod(t, vec2((s * ${S - 1}.0 + 0.5) / ${S}.0, (min(p, 1.0) *
      ${P - 1}.0 + 0.5) / ${P}.0), 0.0); }`;
  const carry = `${shape}
    float torn(float s, float z) { float u = (s - ${EDGE}) / ${LIP}; if (abs(u) >= 1.0) return s;
      float r = 0.55 * noise(vec3(z * 0.021, 0.3, 0.1)).a + 0.30 * noise(vec3(z * 0.083, 0.6, 0.4)).a + 0.22 * noise(vec3(z * 0.31,
      0.2, 0.8)).a; return ${EDGE} + ${LIP} * sign(u) * mix(abs(u), 1.0, clamp(r - 0.25, 0.0, 0.6)); }
    vec3 place(float s, float z, float a, out vec4 c) { float p = broken(z, a); c = curve(uCurve, torn(s, z), p);
      return vec3(c.x + uSpeed * a + bend(z), c.y * tall(z, p), z); }
    void carry(vec2 q, out vec2 m, out vec3 P, out vec3 Ps, out vec3 Pz, out vec4 I) {
      float n = floor(q.x), s = q.x - n, a = age(n), z = q.y, p = broken(z, a); vec4 c, c1; P = place(s, z, a, c);
      vec4 t = curve(uCurveT, torn(s, z), p);
      Ps = vec3(t.x * uWaveH, t.y * tall(z, p), 0.0); Pz = (place(s, z + 0.3, a, c1) - place(s, z - 0.3, a, c1)) / 0.6;
        m = vec2(c.z + uSpeed * a + bend(z), z); vWave = vec3(q.x, p, a);
      float edge = 1.0 - abs(s - ${EDGE}) / ${LIP};
        I = vec4(c.w, 0.0, t.z, mix(1.0, 0.25, smoothstep(-0.6, 0.6, edge) * smoothstep(0.3, 0.5, p)) * mix(0.06, 1.0,
        smoothstep(0.0, 4.0, abs(c.z)))); }`; // no small waves right on the crest, or they tear it open
  // what the water sees when it looks at the wave: its wall, lit from behind
  const seen = `
    vec4 wall(vec3 p, vec3 r) { float n = floor(vWave.x) - step(fract(vWave.x), ${CREST}), a = age(n), s = 0.6;
      for (int i = 0; i < 14; i++) { vec3 w = p + r * s; float b = broken(w.z, a), H = tall(w.z, b), y = w.y / H;
      if (y > 1.0) return vec4(0.0);
      vec4 c = textureLod(uWall, vec2((clamp(y, 0.0, 1.0) * 63.0 + 0.5) / 64.0, (min(b, 1.0) * ${P - 1}.0 + 0.5) / ${P}.0), 0.0);
        if (w.x - uSpeed * a - bend(w.z) < c.x) return vec4(through(c.y) * 0.13 + uDeep, smoothstep(1.0, 0.92, y)); s *= 1.36; }
        return vec4(0.0); }
    vec3 seen(vec3 p, vec3 r, vec3 sky) { vec4 h = wall(p, r); return mix(sky, h.rgb, h.a); }`;
  // white water is where this drop of water was broken: behind the crest that was some time ago
  const foam = `
    float foamHere(vec2 m, vec4 I) { float s = fract(vWave.x), p = vWave.y, a = vWave.z, lip = 1.0 - abs(s - ${EDGE}) / ${LIP};
      if (s < ${CREST}) { float ago = (uSpeed * a + bend(m.y) - m.x) / uSpeed, was = broken(m.y, a - ago);
      return smoothstep(0.30, 0.75, was) * mix(0.95, 0.45, smoothstep(0.0, 3.0, ago)) + 0.10; }
      float landed = smoothstep(0.95, 1.15, p), white = smoothstep(0.27, 0.42, p);
        if (s < ${EDGE}) return white * mix(0.70, 1.1, smoothstep(0.3, 0.9, lip)) + 0.7 * landed;
        if (s < ${ROOT}) return mix(0.40 + 0.35 * white, 1.1 * white, smoothstep(0.55, 0.95, lip)) + 0.7 * landed;
        float low = smoothstep(${ROOT}, 0.9, s); return mix(0.40 + 0.35 * white, 0.42, low) + 0.7 * landed; }`;

  /** Where the drop of water that lies at (x, z) in the flat sea is at time t: place, up, forward. This is how the boat rides. */
  const ride = (x, z, t) => {
    const flat = x - bend(z),
      n = Math.ceil((flat - speed * (t - cross) - 2.8 * height) / long),
      a = t - cross + n * loop,
      rest = flat - speed * a,
      p = Math.min(broken(z, a), 1) * (P - 1),
      j = Math.min(P - 2, Math.floor(p)),
      f = p - j,
      from = rest < 0 ? 0 : Math.round(ROOT * S) + 1,
      to = rest < 0 ? Math.round(CREST * S) - 1 : S - 1;
    const get = (T, i, d) => {
      const o = Math.min(S - 2, Math.floor(i)),
        k = i - o;
      return lerp(
        lerp(T[(j * S + o) * 4 + d], T[(j * S + o + 1) * 4 + d], k),
        lerp(T[((j + 1) * S + o) * 4 + d], T[((j + 1) * S + o + 1) * 4 + d], k),
        f,
      );
    };
    let lo = from,
      hi = to;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (get(A, mid, 2) < rest) lo = mid;
      else hi = mid;
    }
    const T = V(get(B, lo, 0) * height, get(B, lo, 1) * tall(z, broken(z, a)), 0).normalize();
    return {
      p: V(get(A, lo, 0) + speed * a + bend(z), get(A, lo, 1) * tall(z, broken(z, a)), z),
      forward: T,
      up: V(-T.y, T.x, 0),
      way: get(A, lo, 3),
      s: lo / (S - 1),
      n,
      a,
    };
  };
  /** the rows of the net: tight at the boat and on the steep fronts, and a pair of rows right on each border between two waves */
  const rows = (count, here) => {
    const own = Math.floor(here),
      r = pack(count, own - 5, own + 2, (d) => {
        const s = d - Math.floor(d);
        return Math.min(
          (s > CREST - 0.01 ? 0.001 : 0.004) * (1 + 0.8 * Math.abs(Math.floor(d) - own)),
          0.0002 + Math.abs(d - here) * 0.03,
        );
      });
    for (let b = own - 4; b < own + 2; b++) {
      let i = 0;
      while (r[i] < b) i++;
      r[i - 1] = b - 1e-5;
      r[i] = b + 1e-5;
    }
    return r;
  };
  return { uniforms, carry, rows, hooks: { head: shape, seen, foam }, ride, height, long, speed, CREST, EDGE, ROOT, shape };
}
