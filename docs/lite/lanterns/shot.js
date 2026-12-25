// A thousand paper lanterns rise over a misty lake. At second four a wind comes and all of them lean, one after the other.
import { THREE, V, GLSL, hash, hills, lerp, smooth } from 'lite/engine.js';
import { water, pack } from 'lite/water.js';

const SECONDS = 8,
  TURN = Math.PI * 2;
const PATHS = 240,
  EACH = 5; // 240 ways into the sky with 5 lanterns on each: in one film every lantern takes the place of the next one
const wave = (t, turns, start = 0) => Math.sin((t / SECONDS) * TURN * turns + start); // whole turns only, so the film loops
const gust = (t, x) => {
  const late = t - 3.4 - (x + 60) * 0.012; // the wind comes from the left and needs a while to cross the lake
  return smooth(0, 0.9, late) * (1 - smooth(1.1, 3.0, late));
};

// ---------------------------------------------------------------- where lantern k of path j is
function lantern(j, k, t) {
  const h = (salt) => hash(j, salt);
  const hero = j === 0, // this one passes right in front of the camera
    near = j < 7; // and a few more pass close by
  const s = ((hero ? 0.072 : h(1)) + (k + t / SECONDS) / EACH) % 1; // 0 = just let go, 1 = lost in the sky
  const x0 = hero ? -0.95 : near ? lerp(-5.5, 5.5, (j + 0.5) / 7) + (h(2) - 0.5) : lerp(-62, 62, h(2)),
    z0 = hero ? -1.3 : near ? -4.5 - 9 * h(3) : -16 - 120 * Math.pow(h(3), 0.8),
    tall = near ? 26 : 46 + 34 * h(4),
    drift = near ? 3 : 9 + 10 * h(5);
  const wind = gust(t, x0),
    y = 0.35 + tall * Math.pow(s, 1.12);
  return {
    s,
    place: V(
      x0 + drift * s + (hero ? 0.12 : 0.5) * wave(t, 1, h(6) * TURN) + wind * (1.6 + 3.6 * s),
      y + 0.12 * wave(t, 2, h(7) * TURN),
      z0 - 6 * s + (hero ? 0.1 : 0.4) * wave(t, 1, h(8) * TURN),
    ),
    lean: -0.05 * wave(t, 2, h(9) * TURN) - 0.62 * wind,
    nod: 0.05 * wave(t, 1, h(10) * TURN),
    spin: h(11) * TURN + 0.25 * wave(t, 1, h(12) * TURN),
    size: (near ? 0.62 : 0.8 + 0.35 * h(13)) * smooth(0, 0.03, s) * (1 - smooth(0.86, 1, s)),
    light:
      (0.75 + 0.5 * h(14)) *
      (0.9 + 0.1 * wave(t, 5 + Math.floor(6 * h(15)), h(16) * TURN)) *
      smooth(0, 0.05, s) *
      (1 - smooth(0.82, 1, s)),
  };
}

// ---------------------------------------------------------------- one lantern: thin paper round a flame
function paper() {
  const side = [
    [0.27, 0],
    [0.31, 0.2],
    [0.36, 0.5],
    [0.375, 0.72],
    [0.34, 0.92],
    [0.22, 1.03],
    [0.02, 1.07],
  ];
  const curve = new THREE.CatmullRomCurve3(side.map(([r, y]) => V(r, y, 0)));
  const g = new THREE.LatheGeometry(
    curve.getPoints(28).map((p) => new THREE.Vector2(p.x, p.y)),
    48,
  );
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      a = Math.atan2(z, x),
      k = 1 + 0.045 * Math.cos(4 * a) + 0.012 * hills(x * 9, p.getY(i) * 9, z * 9); // four soft corners, and creases
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}
const PAPER = {
  vertexShader: `attribute float glow; attribute float who; varying vec3 vAt, vEyeAt, vN; varying float vGlow, vWho;
  void main() {
    mat4 m = modelMatrix * instanceMatrix; vec4 p = m * vec4(position, 1.0);
    vAt = position; vEyeAt = (inverse(m) * vec4(cameraPosition, 1.0)).xyz; vN = normal; vGlow = glow; vWho = who;
    gl_Position = projectionMatrix * viewMatrix * p;
  }`,
  fragmentShader: `${GLSL} varying vec3 vAt, vEyeAt, vN; varying float vGlow, vWho;
  void main() {
    vec3 way = normalize(vAt - vEyeAt), flame = vec3(0.0, 0.10, 0.0);
    // how near this look passes the flame: that is the bright spot in the paper
    float d = length(cross(flame - vEyeAt, way)), spot = 0.030 / (d * d + 0.022);
    float r = length(vAt - flame), lit = 0.16 / (r * r + 0.10);
    float fibre = 0.75 + 0.5 * noise(vec3(atan(vAt.z, vAt.x) * 0.9, vAt.y * 2.6, vWho * 0.37)).r;
    float crease = 0.82 + 0.36 * noise(vec3(vAt.xy * vec2(3.1, 0.9), vAt.z * 3.1 + vWho * 0.21)).a;
    float rib = 1.0 - 0.45 * smoothstep(0.06, 0.0, abs(sin(atan(vAt.z, vAt.x) * 2.0)));
    float ring = 1.0 - 0.7 * smoothstep(0.035, 0.015, vAt.y);
    vec3 hot = vec3(1.0, 0.62, 0.24), warm = vec3(1.0, 0.33, 0.07);
    vec3 c = mix(warm, hot, clamp(lit * 0.55 + spot * 0.35, 0.0, 1.0)) * (lit * 1.5 + spot * 1.1) * fibre * crease * rib * ring;
    gl_FragColor = vec4(c * vGlow + skyAt(vN, 7.0) * 0.10, 1.0);
  }`,
};

export default async function (stage, q) {
  stage.sky({
    sun: V(-0.45, 0.035, -1),
    zenith: [0.004, 0.013, 0.042],
    horizon: [0.04, 0.07, 0.13],
    glow: [0.3, 0.11, 0.05],
    disc: 0,
    lit: [0.17, 0.12, 0.17],
    shade: [0.01, 0.02, 0.05],
    ground: [0.004, 0.006, 0.014],
    cover: 0.36,
    thick: 1.1,
    stars: 5,
    seed: 0.62,
  });

  // ---- hills behind hills, and a dark wood along the far shore
  const dark = new THREE.MeshStandardMaterial({ color: '#0b1016', roughness: 1 });
  [
    [-175, 26, 0.013, 1],
    [-300, 62, 0.0075, 2],
    [-520, 128, 0.0044, 3],
  ].forEach(([z, tall, wide, seed]) => {
    const g = new THREE.PlaneGeometry(1600, 1, 900, 1),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        ridge =
          0.42 +
          0.5 * hills(x * wide, seed * 7.3, 0.5) +
          0.2 * hills(x * wide * 3.1, seed * 3.1, 0.2) +
          0.05 * hills(x * wide * 11, seed, 0.9);
      p.setXYZ(i, x, p.getY(i) > 0 ? Math.max(1, tall * ridge) : -2, z);
    }
    g.computeVertexNormals();
    stage.scene.add(new THREE.Mesh(g, dark));
  });
  const tree = new THREE.ConeGeometry(1, 1, 7, 1),
    trees = new THREE.InstancedMesh(tree, dark, 1500),
    m = new THREE.Matrix4();
  for (let i = 0; i < 1500; i++) {
    const h = 5 + 9 * hash(i, 1) * hash(i, 2) + 4 * Math.max(0, hills(i * 0.013, 0.4, 0.1));
    m.compose(
      V(lerp(-260, 260, hash(i, 3)), h / 2 - 0.4, -150 - 14 * hash(i, 4)),
      new THREE.Quaternion(),
      V(h * (0.16 + 0.08 * hash(i, 5)), h, h * 0.2),
    );
    trees.setMatrixAt(i, m);
  }
  trees.frustumCulled = false;
  stage.scene.add(trees);

  // ---- the lanterns
  const many = PATHS * EACH,
    g = paper(),
    glow = new THREE.InstancedBufferAttribute(new Float32Array(many), 1),
    who = new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: many }, (_, i) => i % 97),
      1,
    );
  g.setAttribute('glow', glow);
  g.setAttribute('who', who);
  const crowd = new THREE.InstancedMesh(
    g,
    new THREE.ShaderMaterial({ ...PAPER, uniforms: stage.shared, side: THREE.DoubleSide }),
    many,
  );
  crowd.frustumCulled = false;
  stage.scene.add(crowd);

  // ---- the lake: nearly still, it shows everything upside down
  water(stage, {
    loop: SECONDS,
    waves: 54,
    longest: 2.6,
    steep: 0.0075,
    wind: 0.4,
    fan: 1.6,
    foam: 0,
    rows: 440,
    cols: 440,
    net: () => [pack(900, -900, 900, (d) => 0.04 + Math.abs(d) * 0.014), pack(900, -900, 40, (d) => 0.04 + Math.abs(d) * 0.012)],
    deep: [0.002, 0.005, 0.01],
    glow: [0.01, 0.03, 0.04],
    sunLight: [0.05, 0.03, 0.02],
    mirror: { far: 45 },
  });

  // ---- mist on the water, warm where the lanterns are
  stage.setAir({
    haze: [0.0016, 45, 0.92],
    steps: 18,
    reach: [2, 170],
    medium: `vec4 medium(vec3 p, vec3 d, float far) {
      if (p.y > 14.0) return vec4(0.0);
      float n = noise(vec3(p.x * 0.011 + uTime / 8.0, p.y * 0.05, p.z * 0.011)).r * 0.65 + noise(vec3(p.x * 0.037 + uTime / 4.0,
        p.y * 0.11 - uTime / 8.0, p.z * 0.037)).a * 0.35;
      float k = 0.030 * exp(-max(p.y, 0.0) / 2.6) * smoothstep(0.30, 0.75, n) * smoothstep(8.0, 40.0, -p.z);
      vec3 warm = vec3(1.0, 0.42, 0.14) * 0.040 * exp(-pow(p.x / 60.0, 2.0)) * smoothstep(-150.0, -40.0, p.z);
      return vec4(warm + skyAt(vec3(d.x, 0.12, d.z), 6.0) * 0.8, k); }`,
  });

  const turn = new THREE.Quaternion(),
    tilt = new THREE.Euler(),
    C = q.get('cam')?.split('_').map(Number);
  return {
    seconds: SECONDS,
    look: () => ({ exposure: +(q.get('e') || 1.25), contrast: 1.22, colour: 1.12, bloom: [0.42, 0.75, 0.9], corner: 0.55 }),
    at(t) {
      for (let j = 0, i = 0; j < PATHS; j++)
        for (let k = 0; k < EACH; k++, i++) {
          const L = lantern(j, k, t);
          tilt.set(L.nod, L.spin, L.lean, 'ZXY');
          m.compose(L.place, turn.setFromEuler(tilt), V(L.size, L.size, L.size));
          crowd.setMatrixAt(i, m);
          glow.array[i] = L.light;
        }
      crowd.instanceMatrix.needsUpdate = glow.needsUpdate = true;
    },
    camera: (t) =>
      C
        ? { eye: V(C[0], C[1], C[2]), look: V(C[3], C[4], C[5]), fov: C[6] }
        : {
            eye: V(0.7 * wave(t, 1), 1.25 + 0.18 * wave(t, 1, 1.6), 2.2 + 0.5 * wave(t, 1, 0.8)),
            look: V(0.4 * wave(t, 1, 0.5), 5.4 + 0.3 * wave(t, 1, 2.2), -30),
            fov: 46,
            focus: V(-0.9, 1.8, -1.4),
            blur: 0.006,
          },
  };
}
