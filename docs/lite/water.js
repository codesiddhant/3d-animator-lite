// water.js: sea and lake. The surface is a sum of real water waves: each one's speed follows from its length, and each turns a
// whole number
// of times in one film, so the last picture leads back into the first. The same sum is worked out twice: on the graphics card for
// the picture,
// and here in JavaScript (heave) for whatever floats on it.
import { THREE, GLSL, V, hash, lerp, clamp } from './engine.js';

/** n places from a to b, packed as tightly as gap(place) says: many where the eye looks, few far away. */
export function pack(n, a, b, gap) {
  const s = [a];
  while (s[s.length - 1] < b) s.push(s[s.length - 1] + gap(s[s.length - 1]));
  return Float32Array.from({ length: n }, (_, i) => {
    const k = (i / (n - 1)) * (s.length - 1.001),
      j = Math.floor(k);
    return lerp(s[j], s[j + 1], k - j);
  });
}

/**
 * The flat sea, for shots without a shape of their own: q = place on the net, m = the drop of water that is there, I = what the
 * paint needs to know.
 */
const FLAT = `void carry(vec2 q, out vec2 m, out vec3 P, out vec3 Ps, out vec3 Pz, out vec4 I) {
  m = q; P = vec3(q.x, 0.0, q.y); Ps = vec3(1.0, 0.0, 0.0); Pz = vec3(0.0, 0.0, 1.0); I = vec4(0.0, 0.0, 1.0, 1.0); }
`;
// a shot may change these three: what the water sees in direction r, how much foam lies here, and which other lamps shine on the
// foam
const HOOKS = {
  seen: 'vec3 seen(vec3 p, vec3 r, vec3 sky) { return sky; }',
  foam: 'float foamHere(vec2 m, vec4 I) { return I.y; }',
  lamp: 'vec3 lamp(vec3 p, vec3 n) { return vec3(0.0); }',
};

/** What the lake sees of the things above it: the scene was drawn once more, mirrored in the plane y = 0. */
const UPSIDE_DOWN = `vec3 far = vP + r * uMirrorFar;
  vec4 spot = uMirror * vec4(far.x, -far.y, far.z, 1.0), thing = textureLod(tMirror, spot.xy / spot.w * 0.5 + 0.5, 6.0 *
    sqrt(rough));
  mir = mir * (1.0 - thing.a) + thing.rgb;`;

const WAVES = (many) => `
  // a wave: its direction times 2 PI / length, turns, start; and how tall it is
  uniform vec4 uWave[${many}]; uniform float uTall[${many}], uSharp, uTurn;
  vec3 heave(vec2 m, float shortest) { vec3 h = vec3(0.0); for (int i = 0; i < ${many}; i++) { vec4 w = uWave[i];
    float k = length(w.xy); if (6.2832 / k < shortest) break; float a = dot(w.xy, m) - w.z * uTurn + w.w;
    h += uTall[i] * vec3(w.x / k * cos(a) * uSharp, sin(a), w.y / k * cos(a) * uSharp); } return h; }`;

export function water(
  stage,
  {
    loop = 8,
    waves = 72,
    swells = [],
    rain = 0,
    longest = 24,
    steep = 0.036,
    wind = 0,
    fan = 1.1,
    sharp = 0.75,
    choose = 1,
    late = 0,
    deep = [0.004, 0.03, 0.045],
    clear = [0.32, 0.075, 0.06],
    glow = [0.1, 0.55, 0.42],
    foam = 0.25,
    rows = 1000,
    cols = 1000,
    net = null,
    shape = FLAT,
    sunLight = shape === FLAT ? [0, 0, 0] : [9, 6, 3.4],
    hooks = {},
    uniforms = {},
    mirror = null,
    turn = (t) => t,
  } = {},
) {
  // ---- the waves, from long to short
  const list = Array.from({ length: waves }, (_, i) => {
    const first = Math.max(1, Math.round(loop * Math.sqrt(9.81 / (2 * Math.PI * longest)))),
      turns = Math.round(first * Math.pow(56 / first, (i + 0.7 * hash(i, choose)) / waves)),
      w = (2 * Math.PI * turns) / loop,
      k = (w * w) / 9.81;
    const a = wind + fan * (hash(i, choose + 1) + hash(i, choose + 2) - 1),
      tall = (steep / k) * (0.5 + hash(i, choose + 3));
    return { kx: Math.cos(a) * k, kz: Math.sin(a) * k, w, k, start: hash(i, choose + 4) * 6.2832 + w * late, tall };
  });
  // big swells placed by hand: [length in metres, height in metres, direction in radians]
  swells.forEach(([long, high, a], i) => {
    const k = (2 * Math.PI) / long;
    list.push({
      kx: Math.cos(a) * k,
      kz: Math.sin(a) * k,
      w: (2 * Math.PI * Math.max(1, Math.round((loop * Math.sqrt(9.81 * k)) / 6.2832))) / loop,
      k,
      start: hash(i, choose + 9) * 6.2832,
      tall: high / 2,
    });
  });
  list.sort((a, b) => a.k - b.k);
  const many = list.length;
  /** where the drop of water that rests at (x, z) is at time t: a small step sideways, up, and sideways */
  const heave = (x, z, t, shortest = 0.3) => {
    const h = V();
    for (const w of list) {
      if (6.2832 / w.k < shortest) break;
      const a = w.kx * x + w.kz * z - w.w * t + w.start,
        c = (Math.cos(a) * sharp * w.tall) / w.k;
      h.x += w.kx * c;
      h.z += w.kz * c;
      h.y += Math.sin(a) * w.tall;
    }
    return h;
  };

  // ---- the net: rows and columns that crowd where the eye looks. net(t) may move them in every picture
  const line = (n) => {
      const t = new THREE.DataTexture(new Float32Array(n * 4), n, 1, THREE.RGBAFormat, THREE.FloatType);
      return t;
    },
    R = line(rows),
    C = line(cols);
  const fill = (t, a) => {
      for (let i = 0; i < a.length; i++) t.image.data[i * 4] = a[i];
      t.needsUpdate = true;
    },
    around = (c, n) => pack(n, -9000, 9000, (d) => 0.05 + Math.abs(d) * 0.02).map((d) => d + c);
  const layNet = net || (() => [around(0, rows), around(0, cols)]);
  const g = new THREE.BufferGeometry(),
    at = new Float32Array(rows * cols * 3),
    ix = new Uint32Array((rows - 1) * (cols - 1) * 6);
  for (let j = 0, o = 0, w = 0; j < cols; j++)
    for (let i = 0; i < rows; i++, o++) {
      at[o * 3] = i;
      at[o * 3 + 1] = j;
      if (i < rows - 1 && j < cols - 1) {
        ix.set([o, o + rows, o + 1, o + 1, o + rows, o + rows + 1], w);
        w += 6;
      }
    }
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setIndex(new THREE.BufferAttribute(ix, 1));

  const u = {
    ...stage.shared,
    uRows: { value: R },
    uCols: { value: C },
    uWave: { value: list.map((w) => new THREE.Vector4(w.kx, w.kz, w.w, w.start)) },
    uTall: { value: list.map((w) => w.tall) },
    uSharp: { value: sharp },
    uTurn: { value: 0 },
    uDeep: { value: V(...deep) },
    uClear: { value: V(...clear) },
    uGlow: { value: V(...glow) },
    uSunLight: { value: V(...sunLight) },
    uFoam: { value: foam },
    uRain: { value: rain },
    uPixel: { value: 0 },
    tMirror: { value: null },
    uMirror: { value: new THREE.Matrix4() },
    uMirrorFar: { value: mirror?.far ?? 60 },
    ...uniforms,
  };
  const material = new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    vertexShader: `${GLSL}
      ${WAVES(many)} uniform sampler2D uRows, uCols; varying vec3 vP, vN, vT, vB; varying vec2 vM; varying vec4 vI; ${shape}
      void main() { vec2 q = vec2(texelFetch(uRows, ivec2(int(position.x), 0), 0).r, texelFetch(uCols, ivec2(int(position.y), 0),
        0).r), m; vec3 P, Ps, Pz; vec4 I; carry(q, m, P, Ps, Pz, I);
        vec3 T = normalize(Ps), N = normalize(cross(Pz, Ps)), B = cross(T, N), h = heave(m, 0.35) * I.w;
          vP = P + T * h.x + N * h.y + Pz * h.z; vN = N; vT = T; vB = Pz; vM = m; vI = I;
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `${GLSL}
      ${WAVES(many)} uniform vec3 uDeep, uClear, uGlow, uSunLight; uniform float uFoam, uRain, uPixel, uMirrorFar;
        uniform sampler2D tMirror; uniform mat4 uMirror; varying vec3 vP, vN, vT, vB; varying vec2 vM; varying vec4 vI;
      // sunlight after so many metres of water
      vec3 through(float way) { return uSunLight * exp(-uClear * way); }
      ${hooks.head || ''} ${hooks.seen || HOOKS.seen} ${hooks.foam || HOOKS.foam} ${hooks.lamp || HOOKS.lamp}
      float raft(vec2 p, float open) { vec2 i = floor(p), u = p - i; float a = 9.0; for (int k = 0; k < 9; k++) {
        vec2 g = vec2(k % 3, k / 3) - 1.0; uvec3 c = uvec3(ivec3(ivec2(i + g) + 40000, 5));
        vec2 d = g + 0.1 + 0.8 * vec2(dice(c), dice(c + 9u)) - u; a = min(a, dot(d, d) * (0.7 + 0.9 * dice(c + 21u))); }
        // a raft of bubbles with holes in it; the more it opens, the thinner the bridges between the holes
        return smoothstep(open - 0.10, open + 0.14, sqrt(a)); }
      void main() {
        vec3 v = uEye - vP; float dist = length(v); v /= dist; vec3 N = normalize(vN), T = normalize(vT), B = normalize(vB);
          float foot = dist * uPixel / max(abs(dot(v, N)), 0.12);
        // the shape of the surface here: every wave this pixel can still show; the others only make it rough
        vec2 slope = vec2(0.0); float fold = 0.0, rough = 0.0, gust = 0.45 + 1.5 * smoothstep(0.35, 0.75, noise(vec3(vM * 0.06,
          0.85)).a); for (int i = 0; i < ${many}; i++) {
          vec4 w = uWave[i]; float k = length(w.xy), g = mix(1.0, gust, smoothstep(4.0, 16.0, k)), s = k * uTall[i] * g, seen =
          1.0 - smoothstep(0.10, 0.45, foot * k / 6.2832), a = dot(w.xy, vM) - w.z * uTurn + w.w;
          slope += w.xy * uTall[i] * g * cos(a) * seen; fold += s * sin(a) * seen; rough += 0.5 * s * s * (1.0 - seen * seen); }
        fold *= uSharp; slope *= vI.w / max(1.0 - fold, 0.4); vec3 n = normalize(N - T * slope.x / vI.z - B * slope.y);
          if (uRain > 0.0) { uvec3 d = uvec3(gl_FragCoord.xy, uint(uTime * 9600.0));
          vec2 g = vec2(dice(d) + dice(d + 3u), dice(d + 7u) + dice(d + 11u)) - 1.0; n = normalize(n + vec3(g.x, 0.0, g.y) * uRain);
          rough += uRain * uRain * 0.3; } float nv = dot(n, v); if (nv < 0.03) { n = normalize(n + v * (0.03 - nv)); nv = 0.03; }
        // foam: rafts of bubbles with holes of three sizes, pulled out of shape by noise, so that no hole looks like the next
        vec4 n1 = noise(vec3(vM * 0.031, 0.35)), n2 = noise(vec3(vM * 0.13, 0.15)), n3 = noise(vec3(vM * 0.47, 0.6));
          vec2 p = vM + (vec2(n1.a, noise(vec3(vM * 0.05, 0.7)).a) - 0.5) * 3.5 + (vec2(n2.a, noise(vec3(vM * 0.17, 0.4)).a) -
          0.5) * 1.1 + (vec2(n3.a, noise(vec3(vM * 0.55, 0.9)).a) - 0.5) * 0.45;
        float torn = (noise(vec3(vM * 1.3, 0.25)).a - 0.5) * 0.5 + (noise(vec3(vM * 3.9, 0.75)).a - 0.5) * 0.4, close =
          smoothstep(0.010, 0.002, foot), fine = smoothstep(0.12, 0.03, foot), mid = smoothstep(0.030, 0.008, foot);
        float much = clamp(foamHere(vM, vI) + uFoam * smoothstep(0.38, 0.66, n1.r) + smoothstep(0.34, 0.75, fold) * 0.6, 0.0,
          1.1) + (n2.r - 0.5) * 0.55 + (n3.a - 0.5) * 0.30 + (n1.a - 0.5) * 0.35, open = 1.02 - much + torn * fine * 0.55;
        float lace = raft(p * 0.8, open * 0.90) * mix(raft(p * 2.7 + 7.0, open * 0.74), 1.0, 0.25 * much) * mix(0.72, raft(p *
          8.1 + 3.0, open * 0.70), fine) * mix(0.80, raft(p * 23.0 + 5.0, open * 0.55 + 0.08), mid), white = lace * smoothstep(0.0,
          0.25, much) * mix(0.85, 0.70 + 0.30 * raft(p * 61.0, 0.30), close);
        // light that comes through the water, light from its depth
        float folds = 0.62 * noise(vec3(vM.x * 0.010, vM.y * 0.055, 0.5)).a + 0.38 * noise(vec3(vM.x * 0.030, vM.y * 0.17, 0.1)).a,
          way = vI.x * (0.30 + 1.25 * folds + 0.30 * (n1.r - 0.5) + 0.22 * (n2.a - 0.5)) + 0.35 * fold, against = smoothstep(0.25,
          -0.35, dot(N, uSun)), ahead = max(dot(refract(-v, n, 0.55), uSun), 0.0);
        float murk = (0.35 + 0.9 * n1.r) * (0.55 + 0.75 * n2.r);
          vec3 soft = skyAt(normalize(n + vec3(0.0, 0.6, 0.0)), 8.0), lit = through(max(way, 0.0)), inside = uDeep * (0.6 + 0.8 *
          n1.a) * (0.4 + soft) + lit * murk * (0.030 + 0.075 * ahead * ahead + 0.13 * pow(ahead, 10.0)) * against + uGlow * lit *
          0.035 * smoothstep(0.05, 0.6, fold + slope.x * 0.4);
        // the mirror: the painted sky, whatever stands above the water, or the water's own wall
        vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.01; r = normalize(r);
          vec3 mir = skyAt(r, 1.0 + 9.0 * sqrt(rough) + 1.5 * smoothstep(20.0, 200.0, dist)); mir = seen(vP + N * 0.1, r, mir);
        ${mirror ? UPSIDE_DOWN : ''}
        float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0) / (1.0 + 9.0 * sqrt(rough)); vec3 h = normalize(v + uSun);
          float a2 = 0.0016 + 2.0 * rough, nh = max(dot(n, h), 0.0), D = a2 / (3.1416 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
        vec3 spark = lit * exp(-vI.x * 0.5) * min(D * 0.25, 60.0) * (0.02 + 0.98 * pow(1.0 - max(dot(v, h), 0.0), 5.0)) *
          smoothstep(-0.05, 0.1, dot(n, uSun)); vec3 c = mix(inside, mir, F) + min(spark, vec3(30.0));
        // foam is a cloud of bubbles: lit from the front, and it lets light through from behind
        vec3 fn = normalize(n + (vec3(n2.a, n2.g, n3.a) - 0.5) * 1.1); float day = clamp((dot(fn, uSun) + 0.5) / 1.5, 0.0, 1.0);
        c = mix(c, vec3(0.90, 0.93, 0.95) * (lit * (0.17 * day + 0.16 * against * ahead) + soft * 0.75 + lamp(vP, fn)) * (0.45 +
          0.6 * lace), white);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  stage.scene.add(mesh);

  // ---- what the lake shows upside down: the scene drawn once more, mirrored in the plane y = 0
  const picture =
      mirror &&
      new THREE.WebGLRenderTarget(stage.W >> 1, stage.H >> 1, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      }),
    turned = new THREE.Matrix4().makeScale(1, -1, 1);
  stage.before.push(() => {
    const t = stage.shared.uTime.value;
    u.uTurn.value = turn(t);
    u.uPixel.value = (2 * Math.tan((stage.camera.fov * Math.PI) / 360)) / stage.H;
    const [r, c] = layNet(t);
    fill(R, r);
    fill(C, c);
    if (!mirror) return;
    const hidden = [mesh, ...(mirror.hide || [])];
    hidden.forEach((o) => {
      o.visible = false;
    });
    stage.scene.matrixAutoUpdate = false;
    stage.scene.matrix.copy(turned);
    stage.scene.updateMatrixWorld(true);
    stage.renderer.setRenderTarget(picture);
    stage.renderer.setClearColor(0, 0);
    stage.renderer.clear();
    stage.renderer.render(stage.scene, stage.camera);
    stage.scene.matrix.identity();
    stage.scene.updateMatrixWorld(true);
    hidden.forEach((o) => {
      o.visible = true;
    });
    u.tMirror.value = picture.texture;
    u.uMirror.value.multiplyMatrices(stage.camera.projectionMatrix, stage.camera.matrixWorldInverse);
  });
  return { mesh, material, uniforms: u, heave, list };
}
export { clamp };
