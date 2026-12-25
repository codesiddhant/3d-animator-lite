// storm.js: the storm front over the sea. A shelf cloud, kilometres long: plates of smooth cloud, one on top of the other, bent
// round
// like an arch, rain behind it, and lightning inside it.
// It is far away, so nothing in it shifts when the camera moves a few metres. That is why it is not looked through again for each
// of the
// 16 sub-pictures: once per picture it is painted into a window (the part of the sky the camera can see), as sharp as the film, and
// from
// there into the painted sky of the engine, so that sand, pool and sea mirror the same storm at the same moment.
import { THREE, V, GLSL, hash, lerp } from 'lite/engine.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const RAD = Math.PI / 180;
const FLAT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const PIECES = 280;

/** round = how far right of straight ahead the middle of the arch lies (degrees), near = metres to the lip, radius = of the arch */
export function storm(stage, { seconds, round = 11, near = 1500, radius = 2600, lip = 330 }) {
  const { renderer, shared, scene, H } = stage;
  const base = shared.uSky.value, // the evening sky of the engine: what the storm has not covered yet
    far = near + radius,
    core = [far * Math.sin(round * RAD), -far * Math.cos(round * RAD)],
    f = (x) => x.toFixed(4);

  const STORM = `${GLSL}
  uniform sampler2D tBase; uniform vec4 uView; uniform float uWhole, uFirst, uDice; uniform vec2 uBolt; uniform vec4 uSpark[2];
    uniform vec4 uPath[${PIECES}];
  uniform float uWide[${PIECES}]; varying vec2 vUv;
  const vec2 CORE = vec2(${f(core[0])}, ${f(core[1])}); const float RADIUS = ${f(radius)}, LIP = ${f(lip)}, LOOP = ${f(seconds)};
  // the stuff of the cloud streams: two moments of it, one fades in while the other fades out. So it flows for ever and still loops
  float kA, kB, wA, wB;
  void clock() { kA = fract(uTime / LOOP) - 0.5; kB = fract(uTime / LOOP + 0.5) - 0.5; wA = 1.0 - 2.0 * abs(kA); wB = 1.0 - wA;
    float s = inversesqrt(wA * wA + wB * wB); wA *= s; wB *= s; }
  const vec4 MEAN = vec4(0.57, 0.50, 0.50, 0.50);
  vec4 stuff(vec3 p, vec3 flow) { return MEAN + (noise(p - flow * kA) - MEAN) * wA + (noise(p + 0.37 - flow * kB) - MEAN) * wB; }

  // place in the storm: x = metres along the front, y = metres above the lip, z = metres behind the lip
  vec3 inside(vec3 p) { vec2 q = p.xz - CORE; float w = atan(q.x, q.y) * RADIUS;
    float b = noise(vec3(w / 7400.0, 0.21, 0.43)).a - 0.5, l = noise(vec3(w / 5200.0, 0.71, 0.13)).a - 0.5;
    return vec3(w, p.y - LIP - 190.0 * l, RADIUS - length(q) + 620.0 * b); }

  float cloud(vec3 p, int fine) {
    vec3 s = inside(p); float w = s.x, h = s.y, u = s.z; if (u < -260.0 || h < -210.0) return 0.0;
    float boil = smoothstep(420.0, 1000.0, h), high = max(h, 0.0);
    // plates: long and smooth, each one further back than the one below, each with an edge that hangs over
    float lay = pow(high / 118.0, 0.92) + 1.5 * (noise(vec3(w / 6400.0, h / 6200.0, 0.55)).a - 0.5) + 0.5 * (noise(vec3(w / 1900.0,
      h / 2900.0, 0.15)).a - 0.5),
      e = fract(lay), plate = smoothstep(0.0, 0.16, e) * sqrt(1.0 - e);
    float back = 520.0 * pow(high / 700.0, 1.25) - 155.0 * plate * (1.0 - boil), under = 260.0 * smoothstep(20.0, 520.0, u);
    vec3 flow = vec3(150.0, 170.0, 60.0);
    float k = min((u - back) / 40.0, (h - under) / 42.0), rags = smoothstep(110.0, -40.0, h - under) * smoothstep(1500.0, 200.0, u);
    if (k < -9.0) return 0.0;
    k -= 6.0 * smoothstep(-4.6, -6.2, k); // no lonely puffs far out before the towers
    // streaks along the plates below, boiling towers above, rags under the lip
    vec4 a = stuff(vec3(w / 2300.0, h / 1250.0, u / 1700.0), flow / vec3(2300.0, 1250.0, 1700.0));
    k += (a.r - 0.57) * mix(1.6, 19.0, boil) + (a.a - 0.5) * mix(1.6, 12.0, boil);
    vec4 c = stuff(vec3(w / 3100.0, h / 260.0, u / 900.0) + 0.4, flow * vec3(1.6, 0.25, 0.3) / vec3(3100.0, 260.0, 900.0));
    k += (c.a - 0.5) * 2.6 * (1.0 - boil) - 6.0 * smoothstep(-20.0, -105.0, h - under); // and nothing hangs free below the lip
    if (k < -5.0) return 0.0;
    if (fine > 0) k += (stuff(vec3(w / 1300.0, h / 92.0, u / 210.0) + 0.8, flow * vec3(1.5, 0.12, 0.15) / vec3(1300.0, 92.0,
      210.0)).a - 0.5) * 1.0 * (1.0 - boil);
    vec4 b = stuff(vec3(w / 760.0, h / 520.0, u / 640.0) + uDice, flow * 1.15 / vec3(760.0, 520.0, 640.0));
    k += (b.r - 0.57) * mix(mix(0.5, 3.8, rags), 9.0, boil) + (b.g - 0.5) * mix(mix(0.3, 0.7, rags), 3.0, boil);
    if (fine > 0 && k > -2.0) { vec4 g = stuff(vec3(w / mix(420.0, 230.0, boil), h / 150.0, u / 210.0) + 0.6, flow *
      1.3 / vec3(330.0, 150.0, 210.0));
      k += (g.g - 0.5) * mix(mix(0.4, 1.3, rags), 3.2, boil) + (g.r - 0.57) * mix(0.5, 1.9, max(rags, boil)); }
    return clamp(k * 0.55, 0.0, 1.0) * smoothstep(2500.0, 1500.0, u); }

  float bolt(vec2 at) { float light = 0.0; for (int i = 0; i < ${PIECES}; i++) { if (uWide[i] <= 0.0) break;
    float on = float(i) < uFirst ? uBolt.x : uBolt.y; if (on <= 0.0) continue;
      vec2 a = uPath[i].xy, b = uPath[i].zw - a, g = at - a;
        float k = clamp(dot(g, b) / dot(b, b), 0.0, 1.0), d = length(g - b * k) / uWide[i];
      light = max(light, on * uWide[i] / 0.0008 * (1.0 / (1.0 + d * d * d * d) + 0.0065 / (0.03 + d * 0.10))); } return light; }

  void main() { clock(); vec3 d; if (uWhole > 0.5) { float a = (vUv.x - 0.5) * 6.2831853, b = vUv.y * 3.14159265;
      d = vec3(sin(b) * sin(a), -cos(b), sin(b) * cos(a)); }
    else { float a = mix(uView.x, uView.y, vUv.x), e = mix(uView.z, uView.w, vUv.y);
      d = vec3(sin(a) * cos(e), sin(e), -cos(a) * cos(e)); }
    vec3 look = normalize(vec3(d.x, max(d.y, 0.0015), d.z)); float below = d.y; d = look;
    vec3 c = textureLod(tBase, skyUv(d), 0.0).rgb;
    float A = dot(d.xz, d.xz), B = dot(d.xz, CORE), C = dot(CORE, CORE);
    // ---- rain and dusk behind the lip: the longer the way through the storm, the darker
    float in_ = B * B - A * (C - pow(RADIUS - 250.0, 2.0)), way = in_ > 0.0 && B > 0.0 ? 2.0 * sqrt(in_) / A : 0.0;
    if (way > 0.0) { c = textureLod(tBase, skyUv(d), 5.0 * smoothstep(300.0, 1500.0, way) * smoothstep(0.02, 0.07, d.y)).rgb;
      float s = (B - sqrt(in_)) / A; vec3 p = d * s; // rain blurs what is behind it
      float w = inside(p).x;
      float shaft = 0.65 * stuff(vec3((w + p.y * 0.30) / 2600.0, p.y / 16000.0, 0.31), vec3(0.05, 0.0, 0.0)).a + 0.35 *
        stuff(vec3((w + p.y * 0.34) / 700.0, p.y / 7000.0, 0.77), vec3(0.18, 0.0, 0.0)).a;
      float low = smoothstep(0.150, 0.004, d.y), thick = (1.0 - exp(-way * way / 3.2e6 * (0.4 + 1.2 * shaft))) * smoothstep(0.42,
        0.24, d.y) * mix(1.0, smoothstep(1700.0, 3000.0, way), smoothstep(0.12, 0.20, d.y)); // above the left end stays the evening
      vec3 dusk = mix(vec3(0.014, 0.021, 0.026), mix(vec3(0.30, 0.215, 0.12), vec3(0.105, 0.155, 0.155), smoothstep(-0.55, -0.05,
        d.x)), low * low) * (0.35 + 1.30 * shaft);
      c = mix(c, dusk, thick); if (uBolt.x + uBolt.y > 0.0) c += vec3(0.72, 0.84, 1.0) * thick * (bolt(vec2(atan(d.x, -d.z),
        asin(d.y))) * 26.0 + 0.10 * uBolt.x + 0.045 * uBolt.y); }
    // ---- the cloud itself
    float O = B * B - A * (C - pow(RADIUS + 300.0, 2.0));
    if (O > 0.0 && B > 0.0 && d.y > 0.004) { float s0 = max((B - sqrt(O)) / A, (LIP - 330.0) / d.y), s1 = min(min((B +
      sqrt(O)) / A, 3300.0 / d.y), max((B - sqrt(O)) / A, 0.0) + 2450.0);
      float T = 1.0, s = s0 + 5.0 * dice(uvec3(gl_FragCoord.xy, 1.0)), ds = 13.0, enter = max((B - sqrt(O)) / A, 0.0);
        vec3 L = vec3(0.0); vec3 out_ = vec3(-normalize(CORE).x, 0.45, -normalize(CORE).y); out_ = normalize(out_);
      for (int i = 0; i < 330 && T > 0.012 && s < s1; i++) { vec3 p = d * s;
        float k = cloud(p, 1) * (1.0 - smoothstep(1950.0, 2450.0, s - enter)) * (1.0 - smoothstep(-250.0, 150.0, s - B / A));
        // the far end of the ceiling sinks into the rain, and the back of the arch is never seen
        if (k <= 0.0) { s += ds; ds = min(ds * 1.05, 30.0); continue; }
        if (ds > 11.5) { s -= ds * 0.85; ds = 5.0; continue; }
        ds = 4.0 + 0.0016 * s + 6.0 * (1.0 - T); float dark = 0.0, step_ = 26.0; vec3 r = p;
        for (int j = 0; j < 6; j++) { r += uSun * step_; dark += cloud(r, j < 2 ? 1 : 0) * step_; step_ *= 1.75; }
        for (int j = 0; j < 5; j++) { vec3 g = inside(p + uSun * (1200.0 + 750.0 * float(j)));
          dark += 150.0 * smoothstep(-150.0, 450.0, g.z) * smoothstep(150.0, 420.0, g.y) * smoothstep(3200.0, 2600.0, g.y); }
        float shut = cloud(p + vec3(0.0, 55.0, 0.0), 1) * 55.0 + cloud(p + vec3(0.0, 170.0, 0.0), 0) * 115.0, front = cloud(p +
          out_ * 45.0, 1) * 45.0 + cloud(p + out_ * 140.0, 0) * 95.0,
          foot = cloud(p - vec3(0.0, 60.0, 0.0), 1) * 60.0;
        vec3 q = inside(p); float high = clamp(q.y / 1500.0, 0.0, 1.0);
        vec3 l = vec3(1.30, 0.645, 0.255) * (0.88 * exp(-dark * 0.022) + 0.12 * exp(-dark * 0.004)) * (1.0 - 0.5 * exp(-k * 5.0))
          + vec3(0.052, 0.072, 0.096) * mix(0.75, 1.15, high) * (0.08 + 0.92 * exp(-shut * 0.020))
          + vec3(0.050, 0.064, 0.078) * (0.06 + 0.94 * exp(-front * 0.026))
          + vec3(0.012, 0.021, 0.021) * exp(-foot * 0.03);
        for (int j = 0; j < 2; j++) if (uSpark[j].w > 0.0) { vec3 g = uSpark[j].xyz - q; vec2 away = normalize(p.xz - CORE);
          float m = length(g);
          vec3 to = (vec3(away.y, 0.0, -away.x) * g.x + vec3(0.0, g.y, 0.0) - vec3(away.x, 0.0, away.y) * g.z) / m;
          float shut_ = cloud(p + to * 30.0, 1) * 34.0 + cloud(p + to * 85.0, 1) * 70.0 + cloud(p + to * 210.0, 0) * 130.0;
          l += vec3(0.62, 0.78, 1.0) * uSpark[j].w * (0.16 + 0.84 * exp(-shut_ * 0.012)) / pow(1.0 + m * m / 105000.0, 1.7); }
        float o = 1.0 - exp(-k * ds * 0.030); L += T * o * l; T *= 1.0 - o; s += ds; }
      // the air between us and the cloud
      float a = 1.0 - exp(-max(s0, 0.0) / 26000.0); c = c * T + mix(L, vec3(0.10, 0.13, 0.15) * (1.0 - T), a); }
    if (below < 0.0) c *= mix(0.8, 0.35, smoothstep(0.0, -0.3, below));
    gl_FragColor = vec4(min(c, vec3(40.0)), 1.0); }`;

  // ---- the path of the lightning: a line that breaks into halves again and again, with branches. In degrees: right, up
  const path = [],
    torn = (a, b, times, from, to, seed) => {
      let line = [a, b];
      for (let d = 0; d < times; d++)
        line = line.flatMap((p, i) => {
          if (!i) return [p];
          const o = line[i - 1],
            n = seed * 131 + d * 977 + i * 7,
            size = Math.hypot(p[0] - o[0], p[1] - o[1]),
            k = 0.4 + 0.2 * hash(n, 3);
          return [
            [lerp(o[0], p[0], k) + (hash(n, 1) - 0.5) * 0.42 * size, lerp(o[1], p[1], k) + (hash(n, 2) - 0.5) * 0.12 * size],
            p,
          ];
        });
      line.slice(1).forEach((p, i) => path.push([line[i], p, lerp(from, to, i / (line.length - 1))]));
      return line;
    },
    /** arms: [how far down the trunk, degrees to the side, degrees down] */
    bolt = (from, to, wide, seed, arms) => {
      const trunk = torn(from, to, 6, wide, wide * 0.94, seed);
      arms.forEach(([k, x, y], j) => {
        const a = trunk[Math.round(k * 64)],
          arm = torn(a, [a[0] + x, Math.max(a[1] - y, 0.2)], 4, wide * 0.5, wide * 0.15, seed + 15 + j),
          t = arm[6 + j];
        torn(t, [t[0] + x * 0.25, Math.max(t[1] - y * 0.45, 0.2)], 2, wide * 0.22, wide * 0.1, seed + 35 + j);
      });
    };
  bolt([6.2, 9.4], [4.3, 0.03], 0.0008, 5, [
    [0.17, -2.9, 2.6],
    [0.3, 1.9, 1.5],
    [0.42, -1.5, 2.9],
    [0.55, 2.6, 2.2],
    [0.7, -0.9, 1.0],
  ]);
  const first = path.length;
  bolt([23.4, 8.8], [25.3, 0.03], 0.0005, 11, [
    [0.22, 1.7, 2.0],
    [0.48, -1.2, 1.6],
  ]);
  path.length = Math.min(path.length, PIECES);

  const wide = 84 * RAD,
    view = new THREE.Vector4(-wide / 2, wide / 2, -1.2 * RAD, 37 * RAD),
    sharp = (H / 1080) * 1500, // pixels per radian: as fine as the film
    size = [Math.round((view.y - view.x) * sharp), Math.round((view.w - view.z) * sharp)],
    target = (w, h) =>
      new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
      }),
    sky = target(...size),
    whole = target(4096, 2048);
  whole.texture.wrapS = THREE.RepeatWrapping;
  whole.texture.mapping = THREE.EquirectangularReflectionMapping;
  const u = {
    ...shared,
    tBase: { value: base },
    uView: { value: view },
    uWhole: { value: 1 },
    uBolt: { value: new THREE.Vector2() },
    uFirst: { value: first },
    uDice: { value: 1.022 }, // which piece of the noise the middling lumps come from: another number, another cloud
    uSpark: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uPath: {
      value: Array.from(
        { length: PIECES },
        (_, i) => new THREE.Vector4(...(path[i] ? [...path[i][0], ...path[i][1]].map((x) => x * RAD) : [0, 0, 0, 0])),
      ),
    },
    uWide: { value: Array.from({ length: PIECES }, (_, i) => path[i]?.[2] ?? 0) },
  };
  const quad = (uniforms, fragmentShader, more) =>
    new FullScreenQuad(
      new THREE.ShaderMaterial({ uniforms, fragmentShader, vertexShader: FLAT, depthTest: false, depthWrite: false, ...more }),
    );
  const brush = quad(u, STORM),
    copy = quad(
      { tWindow: { value: sky.texture }, uView: u.uView },
      `
        uniform sampler2D tWindow; uniform vec4 uView; varying vec2 vUv; void main() {
          float a = (vUv.x - 0.5) * 6.2831853, b = vUv.y * 3.14159265;
      vec3 d = vec3(sin(b) * sin(a), -cos(b), sin(b) * cos(a));
        vec2 p = (vec2(atan(d.x, -d.z), asin(d.y)) - uView.xz) / (uView.yw - uView.xz);
      if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard; vec2 e = smoothstep(0.0, 0.05, p) * smoothstep(1.0, 0.95, p);
        if (p.y < 0.5) e.y = 1.0;
      gl_FragColor = vec4(textureLod(tWindow, p, 1.0).rgb, e.x * e.y); }`,
      { transparent: true },
    );
  /** paint in small tiles, so that no single job is long for the graphics card */
  const paint = (to, tool, [x0, y0, w, h], tiles) => {
    const was = renderer.autoClear;
    renderer.autoClear = false;
    to.scissorTest = true;
    for (let j = 0; j < tiles; j++)
      for (let i = 0; i < tiles; i++) {
        const l = x0 + Math.floor((i * w) / tiles),
          r = x0 + Math.floor(((i + 1) * w) / tiles),
          b = y0 + Math.floor((j * h) / tiles),
          t = y0 + Math.floor(((j + 1) * h) / tiles);
        to.scissor.set(l, b, r - l, t - b);
        renderer.setRenderTarget(to);
        tool.render(renderer);
        renderer.getContext().finish();
      }
    to.scissorTest = false;
    renderer.autoClear = was;
    renderer.setRenderTarget(null);
  };
  paint(whole, brush, [0, 0, 4096, 2048], 6);
  shared.uSky.value = whole.texture;
  scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(whole.texture).texture;
  u.uWhole.value = 0;
  // the window straddles the seam of the painted sky (straight ahead is its left and right edge), so it is copied in two halves
  const px = Math.ceil(((view.y - view.x) / 2 / (2 * Math.PI)) * 4096),
    py = Math.floor(((view.z + Math.PI / 2) / Math.PI) * 2048),
    ph = Math.ceil(((view.w - view.z) / Math.PI) * 2048);

  // ---- the picture behind everything: the window, as sharp as it was painted
  const behind = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { ...shared, tWindow: { value: sky.texture }, uView: u.uView },
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec4 vFar; void main() { vFar = inverse(projectionMatrix * viewMatrix) * vec4(position.xy, 0.0, 1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `${GLSL}
        uniform sampler2D tWindow; uniform vec4 uView; varying vec4 vFar; void main() {
          vec3 d = normalize(vFar.xyz / vFar.w - uEye);
        vec2 p = (vec2(atan(d.x, -d.z), asin(d.y)) - uView.xz) / (uView.yw - uView.xz);
        gl_FragColor = vec4(p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 ? skyAt(d, 0.0) : textureLod(tWindow, p, 0.0).rgb,
          1.0); }`,
    }),
  );
  behind.frustumCulled = false;
  behind.renderOrder = -100;
  scene.add(behind);

  return {
    behind,
    uniforms: u,
    /**
     * once per picture. bolts = how bright the near and the far lightning are, 0 to 1; sparks = lights inside the cloud: [metres
     * along the front, above the lip, behind it, strength]
     */
    paint(t, { bolts = [0, 0], sparks = [] } = {}) {
      const was = shared.uTime.value;
      shared.uTime.value = t;
      u.uBolt.value.set(...bolts);
      u.uSpark.value.forEach((v, i) => v.set(...(sparks[i] || [0, 0, 0, 0])));
      paint(sky, brush, [0, 0, ...size], 4);
      paint(whole, copy, [0, py, px, ph], 1);
      paint(whole, copy, [4096 - px, py, px, ph], 1);
      shared.uTime.value = was;
    },
  };
}
