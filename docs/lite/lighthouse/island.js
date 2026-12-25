// island.js: everything that stands still: the cliff, the tower with its lamp room, the keeper's house. Metres, y is up, the sea is
// y = 0.
import { THREE, V, hash, lerp, smooth, hills } from 'lite/engine.js';

/** Broken rock: sharp ridges (big, then smaller and smaller) instead of soft hills. */
const cracks = (x, y, z, steps) => {
  let sum = 0,
    tall = 1,
    all = 0;
  for (let i = 0; i < steps; i++) {
    sum += tall * (1 - Math.abs(hills(x, y, z) * 2.4));
    all += tall;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 5.3;
    z = z * 2.03 + 9.7;
    tall *= 0.52;
  }
  return sum / all;
};

/**
 * A rock that rises out of the sea. side(k) = its outline from the middle of the top (k = 0) down to the sea bed (k = 1): [metres
 * from the middle, metres high]. size 1 = a cliff of 40 m; smaller rocks are the same stone made smaller.
 */
export function rock({ side, seed = 0, size = 1, wild = 1, around = 900, down = 520 }) {
  const at = new Float32Array(around * down * 3),
    ix = [],
    p = V(),
    s = seed * 31.7,
    rim = side(0.28)[0] / size;
  for (let j = 0; j < down; j++)
    for (let i = 0; i < around; i++) {
      const a = (i / (around - 1)) * Math.PI * 2,
        [r0, y0] = side(j / (down - 1)),
        y = y0 / size,
        r =
          (r0 / size) *
          (1 +
            0.55 * hills(Math.cos(a) * 0.9 + s, Math.sin(a) * 0.9, 0.3) +
            0.3 * hills(Math.cos(a) * 2.3, Math.sin(a) * 2.3 + s, 0.7)),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      const steep = smooth(0, 5, r - rim * 0.8),
        layer = y * 0.42 + 1.6 * hills(x * 0.05, y * 0.04, z * 0.05 + s) + 0.03 * x,
        step = layer - Math.floor(layer),
        ledge = smooth(0.0, 0.16, step) - smooth(0.55, 1.0, step); // rock lies in layers, and the soft ones are washed out
      const big = cracks(x * 0.052 + s, y * 0.01, z * 0.052, 3) - 0.5,
        mid = cracks(x * 0.19, y * 0.045 + s, z * 0.19, 5) - 0.5,
        out =
          wild * steep * (11.0 * big + 4.6 * mid + 0.3 * ledge) + wild * (0.5 * mid + 0.25 * hills(x * 0.9, y * 0.9, z * 0.9 + s)),
        flat = Math.hypot(x, z) || 1;
      p.set(
        x + (x / flat) * out,
        y +
          (1 - steep) * (1.2 * hills(x * 0.1, 3.1, z * 0.1 + s) + 0.5 * mid) +
          steep * 0.35 * out * hills(x * 0.3, y * 0.3, z * 0.3),
        z + (z / flat) * out,
      ).multiplyScalar(size);
      p.toArray(at, (j * around + i) * 3);
      if (j < down - 1 && i < around - 1) {
        const o = j * around + i;
        ix.push(o, o + 1, o + around, o + 1, o + around + 1, o + around);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
/** a smooth outline through points: k = 0 is the first, 1 the last */
const outline =
  (e, bow = 1) =>
  (k) => {
    const q = Math.pow(k, bow) * (e.length - 1),
      i = Math.min(e.length - 2, Math.floor(q)),
      f = lerp(q - i, smooth(0, 1, q - i), 0.35);
    return [lerp(e[i][0], e[i + 1][0], f), lerp(e[i][1], e[i + 1][1], f)];
  };

export function island(stage) {
  const all = new THREE.Group(),
    add = (g, m, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = true;
      all.add(o);
      return o;
    },
    paint = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...more });
  // ---- rock: black and wet below, dry and pale above, moss on the flat places
  const stone = stage.weather(paint('#4a4742', { roughness: 0.85 }), {
    size: 2.6,
    bump: 0.9,
    mix: 0.75,
    glsl: `void more(vec3 p, vec3 n, inout vec3 c, inout float rough) { float wet = smoothstep(17.0, 2.0, p.y + 7.0 * (noise(p * 0.03).a - 0.5)); c *= mix(1.0, 0.32, wet); rough = mix(rough, 0.24, wet); float moss = smoothstep(0.55, 0.85, n.y + 0.5 * (noise(p * 0.11).a - 0.5)) * (1.0 - wet); c = mix(c, vec3(0.045, 0.060, 0.022) * (0.6 + noise(p * 0.7).r), moss); rough = mix(rough, 0.95, moss); }`,
  });
  add(
    rock({
      side: outline(
        [
          [0, 25],
          [9, 25.3],
          [15, 24.2],
          [18.5, 20],
          [20.5, 11],
          [23, 4],
          [28, 0.4],
          [36, -4],
          [44, -9],
        ],
        0.92,
      ),
      seed: 3,
    }),
    stone,
  );
  const crag = [
    [0, 26],
    [5, 24],
    [10, 17],
    [15, 10],
    [22, 3],
    [30, -4],
    [38, -10],
  ];
  for (const [x, z, size, seed] of [
    [-36, 13, 0.42, 1],
    [-47, 4, 0.22, 5],
    [-28, 27, 0.17, 8],
    [35, 15, 0.34, 11],
    [45, 4, 0.52, 14],
    [-56, 18, 0.13, 21],
    [27, 27, 0.16, 27],
  ])
    add(rock({ side: (k) => outline(crag)(k).map((v) => v * size), seed, size, around: 420, down: 240 }), stone, x, 0, z);

  // ---- tower: 24 m of whitewashed stone in courses, streaked by rain
  const base = 25.2,
    chalk = stage.weather(paint('#d8d2c4', { roughness: 0.72 }), {
      size: 0.8,
      bump: 0.18,
      mix: 0.35,
      glsl: `
        void more(vec3 p, vec3 n, inout vec3 c, inout float rough) {
          float a = atan(p.z, p.x), row = p.y / 0.62, course = floor(row), stagger = fract(a * 3.5 + 0.5 * mod(course, 2.0)), gap =
          max(smoothstep(0.06, 0.0, abs(fract(row) - 0.5) - 0.44), smoothstep(0.03, 0.0, abs(stagger - 0.5) - 0.475));
          c *= 1.0 - 0.35 * gap;
    float run = noise(vec3(a * 1.1, p.y * 0.012, 0.3)).a * 0.6 + noise(vec3(a * 3.7, p.y * 0.03, 0.7)).a * 0.4;
      c *= mix(1.0, 0.45, smoothstep(0.50, 0.72, run) * 0.8);
      c = mix(c, c * vec3(0.62, 0.50, 0.40), smoothstep(6.0, 0.0, p.y) * 0.7); rough = mix(rough, 0.35, 0.6); }`,
    });
  const ring = (points, sides = 64) =>
    new THREE.LatheGeometry(
      points.map(([r, y]) => new THREE.Vector2(r, y)),
      sides,
    );
  add(
    ring([
      [0, 0],
      [4.3, 0],
      [4.3, 0.7],
      [3.9, 0.9],
      [3.75, 1.3],
      [3.3, 6],
      [2.95, 12],
      [2.7, 18],
      [2.62, 20.6],
      [2.75, 20.9],
      [3.15, 21.4],
      [3.5, 21.7],
    ]),
    chalk,
    0,
    base,
    0,
  );
  const iron = stage.weather(paint('#23282b', { roughness: 0.45, metalness: 0.75 }), { size: 0.5, bump: 0.08, mix: 0.5 }),
    red = stage.weather(paint('#7c1d14', { roughness: 0.4, metalness: 0.3 }), { size: 0.7, bump: 0.1, mix: 0.45 });
  add(
    ring([
      [0, 0],
      [3.7, 0],
      [3.7, 0.22],
      [0, 0.22],
    ]),
    iron,
    0,
    base + 21.7,
    0,
  );
  const rail = (r, y, t = 0.035) => {
    const o = add(new THREE.TorusGeometry(r, t, 8, 96), iron, 0, base + 21.9 + y, 0);
    o.rotation.x = Math.PI / 2;
  };
  rail(3.55, 1.1, 0.05);
  rail(3.55, 0.7);
  rail(3.55, 0.35);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    add(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), iron, Math.cos(a) * 3.55, base + 22.45, Math.sin(a) * 3.55);
  }
  add(
    ring([
      [2.05, 0],
      [2.05, 0.8],
      [1.95, 0.9],
      [0, 0.9],
    ]),
    chalk,
    0,
    base + 21.9,
    0,
  );
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    add(new THREE.BoxGeometry(0.09, 2.3, 0.09), iron, Math.cos(a) * 1.9, base + 23.9, Math.sin(a) * 1.9).rotation.y = -a;
  }
  add(
    ring([
      [1.98, 0],
      [1.98, 0.1],
      [0, 0.1],
    ]),
    iron,
    0,
    base + 23.85,
    0,
  );
  add(
    ring([
      [0, 1.75],
      [0.12, 1.5],
      [0.5, 1.35],
      [1.4, 0.8],
      [2.0, 0.2],
      [2.25, 0],
      [2.25, -0.16],
      [0, -0.16],
    ]),
    red,
    0,
    base + 25.1,
    0,
  );
  add(new THREE.SphereGeometry(0.22, 24, 16), iron, 0, base + 26.95, 0);
  add(new THREE.CylinderGeometry(0.02, 0.035, 2.2, 6), iron, 0, base + 28.1, 0);

  // ---- light that people made: the lens, the windows
  const warm = (power) => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.58, 0.22).multiplyScalar(power) }),
    lens = add(
      ring(
        [
          [0.32, -0.85],
          [0.62, -0.6],
          [0.74, 0],
          [0.62, 0.6],
          [0.32, 0.85],
        ],
        40,
      ),
      warm(18),
      0,
      base + 23.95,
      0,
    );
  lens.castShadow = false;
  const window_ = (x, y, z, w, h, turn, power = 3.2) => {
    const f = add(new THREE.BoxGeometry(w + 0.22, h + 0.22, 0.1), iron, x, y, z),
      g = add(new THREE.PlaneGeometry(w, h), warm(power), x + Math.sin(turn) * 0.056, y, z + Math.cos(turn) * 0.056);
    f.rotation.y = g.rotation.y = turn;
    g.castShadow = false;
    for (const [bw, bh] of [
      [0.05, h],
      [w, 0.05],
    ])
      add(new THREE.BoxGeometry(bw, bh, 0.05), iron, x + Math.sin(turn) * 0.07, y, z + Math.cos(turn) * 0.07).rotation.y = turn;
  };
  for (const [y, a] of [
    [4.2, 0.35],
    [10.2, -0.25],
    [16.2, 0.25],
  ]) {
    const r = lerp(3.62, 2.66, y / 20);
    window_(Math.sin(a) * r, base + y, Math.cos(a) * r, 0.55, 0.95, a);
  }
  // ---- the keeper's house: thick walls, a slate roof, a chimney, light behind two windows
  const house = new THREE.Group(),
    slate = stage.weather(paint('#2b3036', { roughness: 0.35 }), { size: 0.45, bump: 0.35, mix: 0.6 }),
    was = all;
  house.position.set(-9.4, base - 1.6, 3.2);
  house.rotation.y = 0.35;
  const into = (g, m, x, y, z) => {
    const o = add(g, m, x, y, z);
    house.add(o);
    return o;
  };
  into(new THREE.BoxGeometry(8.2, 4.4, 5.2), chalk, 0, 1.9, 0);
  const roof = new THREE.Shape(
      [
        [-3.0, 0],
        [3.0, 0],
        [0, 2.7],
      ].map((q) => new THREE.Vector2(...q)),
    ),
    slab = new THREE.ExtrudeGeometry(roof, { depth: 8.8, bevelEnabled: false });
  slab.translate(0, 0, -4.4);
  slab.rotateY(Math.PI / 2);
  into(slab, slate, 0, 4.05, 0);
  into(new THREE.BoxGeometry(0.9, 2.4, 0.9), chalk, 2.7, 6.4, 0);
  into(new THREE.BoxGeometry(1.1, 0.2, 1.1), iron, 2.7, 7.65, 0);
  for (const x of [-2.2, 1.6]) {
    into(new THREE.BoxGeometry(1.25, 1.45, 0.12), iron, x, 2.3, 2.6);
    into(new THREE.PlaneGeometry(1.0, 1.2), warm(4.0), x, 2.3, 2.668);
    into(new THREE.BoxGeometry(0.06, 1.2, 0.05), iron, x, 2.3, 2.69);
    into(new THREE.BoxGeometry(1.0, 0.06, 0.05), iron, x, 2.3, 2.69);
  }
  into(new THREE.BoxGeometry(1.0, 2.1, 0.14), red, -0.3, 1.2, 2.6);
  was.add(house);
  // a wall of posts and rope along the edge
  for (let i = 0; i < 15; i++) {
    const a = lerp(0.35, 2.75, i / 14),
      r = 14.6 + Math.sin(i * 2.1) * 0.4;
    add(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 7), iron, Math.cos(a) * r, base - 0.6, Math.sin(a) * r).rotation.z =
      0.12 * (hash(i, 9) - 0.5);
  }
  stage.scene.add(all);
  return { group: all, lens, lamp: V(0, base + 23.95, 0) };
}
