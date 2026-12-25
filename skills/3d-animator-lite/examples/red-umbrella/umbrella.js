// umbrella.js: one red beach umbrella: eight strips of cloth between eight steel ribs, a skirt of round flaps, a wooden pole.
// The cloth is built anew for every sub-picture, straight in world metres: so it can lean, billow, flutter and turn inside out.
// Two small pictures from the sun's side say what the cloth does to the light: how much passes (red), and which layer it meets
// first.
import { THREE, V, GLSL, hash, lerp, smooth } from 'lite/engine.js';

const GORES = 8,
  LONG = 1.25, // metres of a rib
  TALL = 2.12, // the hub above the sand
  SPIN = 0.21, // how the strips are turned round the pole
  NU = 14,
  NS = 26,
  VU = 42,
  VV = 9,
  TURN = Math.PI * 2;

export const SUNSHINE = `uniform sampler2D tThrough, tNearest; uniform mat4 uSunEye; uniform vec3 uSunLight, uSunSpot;
  const vec3 RED = vec3(0.62, 0.030, 0.022);
  // the sunlight that reaches the ground at p: white, red where it came through the cloth, nothing behind the pole
  vec3 sunOn(vec3 p, float turn) { vec4 s = uSunEye * vec4(p, 1.0); vec2 at = s.xy * 0.5 + 0.5;
    if (at.x < -0.1 || at.x > 1.1 || at.y < -0.1 || at.y > 1.1) return vec3(1.0);
    float way = max(dot(uSunSpot - p, uSun), 0.2), wide = 0.0030 * way + 0.0012; vec3 sum = vec3(0.0);
    for (int i = 0; i < 10; i++) { float r = sqrt((float(i) + 0.5) / 10.0) * wide, a = 2.39996 * float(i) + turn;
      sum += textureLod(tThrough, at + r * vec2(cos(a), sin(a)), 1.5).rgb; }
    return sum / 10.0; }
  // 1 = nothing between p and the sun, 0 = another layer of cloth hangs before it
  float open(vec3 p) { vec4 s = uSunEye * vec4(p, 1.0); vec2 at = s.xy * 0.5 + 0.5; float sum = 0.0;
    for (int i = 0; i < 4; i++) { vec2 o = (vec2(i & 1, i >> 1) - 0.5) * 0.004;
      sum += step(s.z - 0.0045, textureLod(tNearest, at + o, 0.0).r); }
    return sum * 0.25; }
`;

export function umbrella(stage, { sun, sunLight }) {
  const { renderer, scene, shared } = stage;

  // ---------------------------------------------------------------- the cloth: a net for every strip, and one for its part of the
  // skirt

  const canopy = GORES * (NU + 1) * (NS + 1),
    count = canopy + GORES * (VU + 1) * (VV + 1),
    pos = new Float32Array(count * 3),
    at = new Float32Array(count * 4),
    ix = [];
  const net = (first, nu, ns) => {
    for (let j = 0; j < ns; j++)
      for (let i = 0; i < nu; i++) {
        const o = first + j * (nu + 1) + i;
        ix.push(o, o + 1, o + nu + 1, o + 1, o + nu + 2, o + nu + 1);
      }
  };
  for (let g = 0; g < GORES; g++) {
    const a = g * (NU + 1) * (NS + 1),
      b = canopy + g * (VU + 1) * (VV + 1);
    net(a, NU, NS);
    net(b, VU, VV);
    for (let j = 0; j <= NS; j++) for (let i = 0; i <= NU; i++) at.set([i / NU, j / NS, g, 0], (a + j * (NU + 1) + i) * 4);
    for (let j = 0; j <= VV; j++) for (let i = 0; i <= VU; i++) at.set([i / VU, j / VV, g, 1], (b + j * (VU + 1) + i) * 4);
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  cloth.setAttribute('at', new THREE.BufferAttribute(at, 4));
  cloth.setIndex(ix);

  // ---------------------------------------------------------------- what the sun sees of it
  const middle = V(0.12, 1.42, 0),
    sunEye = new THREE.OrthographicCamera(-1.95, 1.95, 1.95, -1.95, 0.1, 9),
    picture = (more) => new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, ...more });
  sunEye.position.copy(middle).addScaledVector(sun, 4.5);
  sunEye.lookAt(middle);
  sunEye.updateMatrixWorld();
  sunEye.updateProjectionMatrix();
  const through = picture({ depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }),
    nearest = picture({ type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const light = {
    tThrough: { value: through.texture },
    tNearest: { value: nearest.texture },
    uSunEye: { value: new THREE.Matrix4().multiplyMatrices(sunEye.projectionMatrix, sunEye.matrixWorldInverse) },
    uSunLight: { value: V(...sunLight) },
    uSunSpot: { value: V(0, 1.9, 0) },
    uStrike: { value: V() }, // light of the lightning, and where it comes from
    uStrikeWay: { value: V(0.1, 0.12, -1).normalize() },
  };
  const times = {
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
    },
    PLAIN = `void main() { vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    gl_Position = projectionMatrix * viewMatrix * p; }`,
    lets = new THREE.ShaderMaterial({
      ...times,
      vertexShader: PLAIN,
      fragmentShader: 'void main() { gl_FragColor = vec4(0.105, 0.022, 0.016, 1.0); }',
    }),
    stops = new THREE.ShaderMaterial({
      ...times,
      vertexShader: PLAIN,
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }',
    }),
    depth = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: PLAIN,
      fragmentShader: 'void main() { gl_FragColor = vec4(gl_FragCoord.z * 2.0 - 1.0, 0.0, 0.0, 1.0); }',
    });

  // ---------------------------------------------------------------- the cloth in the light: it is lit from the front, and it glows
  // when the sun is behind it

  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared, ...light },
    side: THREE.DoubleSide,
    vertexShader: `attribute vec4 at; varying vec3 vP, vN; varying vec4 vAt; varying float vUp;
      void main() { vP = position; vN = normal; vAt = at; vUp = modelMatrix[1][1];
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
    fragmentShader: `${GLSL} ${SUNSHINE} uniform vec3 uStrike, uStrikeWay; varying vec3 vP, vN; varying vec4 vAt; varying float vUp;
      // how high the cloth lies at p: long creases, small dents, the weave
      float folds(vec2 p, float z) { return noise(vec3(p.x * 0.62, p.y * 0.07, z)).a * 0.030 + noise(vec3(p.x * 1.7, p.y * 0.16,
        z + 0.3)).a * 0.008 + noise(vec3(p * 2.3, z)).a * 0.0022; }
      // light creeps through the threads: no black where the sun only grazes the cloth
      float creep(float x) { return max((x + 0.20) / 1.20, 0.0); }
      // soft light from the sky, warm light from the sand below
      vec3 soft(vec3 m) { return skyAt(normalize(m + vec3(0.0, 0.25, 0.0)), 7.5) * 0.9 + vec3(0.150, 0.098, 0.055) * max(-m.y *
        0.6 + 0.4, 0.0); }
      void main() { vec3 eye = vec3(uEye.x, uEye.y * sign(vUp), uEye.z), v = normalize(eye - vP), n = normalize(vN);
        if (dot(n, v) < 0.0) n = -n;
        float u = vAt.x, s = vAt.y, g = vAt.z, skirt = vAt.w, wide = mix(0.12, 0.86, s);
          vec2 q = vec2((u - 0.5) * (skirt > 0.5 ? 0.86 : wide), skirt > 0.5 ? 1.25 + s * 0.17 : s * 1.25);
        // the cloth is never quite tight: creases that run from the ribs, small dents, the weave
        vec3 k = vec3(q * 0.55, g * 0.37 + 0.1); float e = 0.012;
        float h0 = folds(q, k.z); vec3 tx = normalize(dFdx(vP) + 1e-7), side = normalize(cross(n, vec3(0.0, 1.0, 0.0)) + 1e-5),
          along = cross(side, n);
        n = normalize(n - (side * (folds(q + vec2(e, 0.0), k.z) - h0) + along * (folds(q + vec2(0.0, e), k.z) - h0)) / e * 0.9);
        float seam = smoothstep(0.022, 0.012, min(u, 1.0 - u) * mix(wide, 0.86, skirt)), hem = skirt > 0.5 ? smoothstep(0.90, 0.94,
          s) : smoothstep(0.978, 0.985, s) * 0.7, two = max(seam, hem);
        // sun and salt have taken a little of the red, most of all on top
        float worn = noise(vec3(q * 0.35, g * 0.21)).r, weave = 0.94 + 0.12 * noise(vec3(q * 9.0, 0.2)).g;
        vec3 paint = mix(vec3(0.64, 0.040, 0.026), vec3(0.68, 0.085, 0.052), worn * 0.7) * weave * mix(1.0, 0.72, two);
        vec3 pass_ = vec3(0.66, 0.066, 0.030) * mix(1.0, 0.40, two) * (0.85 + 0.3 * worn);
        float nl = dot(n, uSun), free = open(vP); vec3 sun = uSunLight * mix(vec3(0.62, 0.060, 0.030), vec3(1.0), free) * 0.52;
        vec3 c = (paint + 0.030) * sun * creep(nl) * 0.3183 * 1.25 + pass_ * sun * creep(-nl) * 0.3183 * 0.78 * (1.0 + 1.1 *
          pow(max(dot(-v, uSun), 0.0), 5.0)) * (0.80 + 0.40 * noise(vec3(q.x * 2.4, q.y * 0.30, g * 0.23)).a);
        // soft light from the sky on this side and on the other, warm light from the sand below
        c += (paint + 0.020) * soft(n) + pass_ * soft(-n) * 0.55;
        vec3 h = normalize(v + uSun); c += sun * 0.050 * pow(max(dot(n, h), 0.0), 14.0) * step(0.0, nl);
        float nb = dot(n, uStrikeWay); c += uStrike * (paint * max(nb, 0.0) * 0.6 + pass_ * max(-nb, 0.0) * 1.1);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const red = new THREE.Mesh(cloth, material);
  red.frustumCulled = false;
  red.castShadow = true;
  scene.add(red);

  // ---------------------------------------------------------------- pole, ribs, struts: rods between two points
  const rods = (many, sides, paint) => {
    const o = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, sides, 1, true), paint, many);
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = true;
    scene.add(o);
    return o;
  };
  const POLE = 26,
    RIB = 9,
    wood = stage.weather(new THREE.MeshStandardMaterial({ color: '#cdbfa6', roughness: 0.5 }), { size: 0.3, bump: 0.05, mix: 0.3 }),
    steel = stage.weather(new THREE.MeshStandardMaterial({ color: '#8d9296', roughness: 0.35, metalness: 0.75 }), {
      size: 0.3,
      bump: 0.05,
      mix: 0.35,
    }),
    pole = rods(POLE, 20, wood),
    iron = rods(GORES * RIB + GORES + 2, 7, steel),
    knob = new THREE.Mesh(new THREE.SphereGeometry(0.034, 24, 16), wood);
  knob.castShadow = true;
  scene.add(knob);
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    UP = V(0, 1, 0);
  const rod = (o, i, a, b, r) => {
    const d = b.clone().sub(a),
      l = d.length();
    m.compose(a.clone().lerp(b, 0.5), q.setFromUnitVectors(UP, d.divideScalar(l || 1)), V(r, l * 1.04, r));
    o.setMatrixAt(i, m);
  };
  // the same things once more, for the sun's two pictures
  const sunScene = new THREE.Scene(),
    twins = [red, pole, iron].map((o) => {
      const t = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, stops, o.count) : new THREE.Mesh(o.geometry, lets);
      if (o.isInstancedMesh) t.instanceMatrix = o.instanceMatrix;
      t.frustumCulled = false;
      sunScene.add(t);
      return t;
    });

  // ---------------------------------------------------------------- the pose
  const R = Array.from({ length: GORES + 1 }, () => new Float32Array(NS + 1)),
    Y = Array.from({ length: GORES + 1 }, () => new Float32Array(NS + 1)),
    A = Array.from({ length: GORES + 1 }, () => new Float32Array(NS + 1));
  const read = (list, s) => {
    const k = Math.min(Math.max(s, 0), 1) * NS,
      i = Math.min(NS - 1, Math.floor(k));
    return lerp(list[i], list[i + 1], k - i);
  };
  /**
   * lean, bend, tilt = [right, toward us] in radians: the whole pole, its top, the joint under the roof. rise = metres it is pulled
   * out of the sand. wind = 0 to 1, from the left.
   * flip(i) = 0 the rib hangs as it should, 1 = turned inside out. puff = metres the cloth is blown out between the ribs.
   * beat = turns of the flutter so far.
   */
  const put = ({ lean, bend, tilt, rise, wind, flip, puff, beat, blow }) => {
    const p = V(0, rise - 0.35, 0), // it stands in the sand: the first 35 cm are below
      pts = [p.clone()],
      dir = (s) =>
        V(
          lean[0] + bend[0] * Math.pow(Math.max(s, 0) / TALL, 1.7),
          1,
          lean[1] + bend[1] * Math.pow(Math.max(s, 0) / TALL, 1.7),
        ).normalize();
    for (let i = 0, step = (TALL + 0.35) / POLE; i < POLE; i++) {
      p.addScaledVector(dir((i + 0.5) * step - 0.35), step);
      pts.push(p.clone());
      rod(pole, i, pts[i], pts[i + 1], lerp(0.0215, 0.0185, i / POLE));
    }
    const top = p.clone(),
      up = V(lean[0] + bend[0] + tilt[0], 1, lean[1] + bend[1] + tilt[1]).normalize(),
      frame = new THREE.Quaternion().setFromUnitVectors(UP, up),
      X = V(1, 0, 0).applyQuaternion(frame),
      Z = V(0, 0, 1).applyQuaternion(frame);
    knob.position.copy(top).addScaledVector(up, 0.055);
    // ribs: from the hub outward the angle changes; inside out it goes up instead of down
    for (let i = 0; i <= GORES; i++) {
      const f = flip(i % GORES),
        [r, y, a] = [R[i], Y[i], A[i]];
      let x = 0.03,
        h = 0;
      for (let j = 0; j <= NS; j++) {
        const s = j / NS,
          down = -(0.15 + 0.62 * Math.pow(s, 1.15)),
          over = -0.12 + 1.34 * smooth(0.16, 0.92, s);
        a[j] = lerp(down, over, f);
        r[j] = x;
        y[j] = h;
        x += (Math.cos(a[j]) * LONG) / NS;
        h += (Math.sin(a[j]) * LONG) / NS;
      }
    }
    const world = (r, y, a, o = V()) =>
      o
        .copy(top)
        .addScaledVector(X, Math.cos(a) * r)
        .addScaledVector(Z, Math.sin(a) * r)
        .addScaledVector(up, y);
    const angle = (i) => SPIN + (i / GORES) * TURN,
      PA = V(),
      PB = V(),
      P = V(),
      N = V(),
      out = V();
    // a point of strip g: u across, s from hub to rim
    const point = (g, u, s, o) => {
      const s1 = s * (1 - 0.05 * Math.sin(Math.PI * u));
      world(read(R[g], s1), read(Y[g], s1), angle(g), PA);
      world(read(R[g + 1], s1), read(Y[g + 1], s1), angle(g + 1), PB);
      const a = lerp(read(A[g], s1), read(A[g + 1], s1), u),
        mid = lerp(angle(g), angle(g + 1), u);
      out.copy(X).multiplyScalar(Math.cos(mid)).addScaledVector(Z, Math.sin(mid));
      N.copy(up).multiplyScalar(Math.cos(a)).addScaledVector(out, -Math.sin(a));
      const b = puff(g, u, s) * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, 0.12 + 0.7 * s));
      return o.copy(PA).lerp(PB, u).addScaledVector(N, b);
    };
    let k = 0;
    const store = (v) => {
      pos[k++] = v.x;
      pos[k++] = v.y;
      pos[k++] = v.z;
    };
    for (let g = 0; g < GORES; g++) for (let j = 0; j <= NS; j++) for (let i = 0; i <= NU; i++) store(point(g, i / NU, j / NS, P));
    // the skirt: it hangs from the rim, the wind takes it along, and it flutters more the further it hangs down
    const go = V(),
      hang = V(),
      column = [];
    for (let g = 0; g < GORES; g++) {
      column.length = 0;
      for (let i = 0; i <= VU; i++) {
        const u = i / VU,
          rim = point(g, u, 1, V()),
          before = point(g, u, 0.965, V()),
          mid = lerp(angle(g), angle(g + 1), u),
          tab = Math.abs(Math.sin(Math.PI * 3 * u)),
          long = 0.085 + 0.085 * Math.pow(tab, 0.55),
          outward = V().copy(X).multiplyScalar(Math.cos(mid)).addScaledVector(Z, Math.sin(mid)),
          lee = outward.dot(blow), // +1 on the side the wind blows to
          own = ((g + u) / GORES) * TURN; // once round the rim
        go.copy(rim).sub(before).normalize();
        const line = [rim.clone()],
          at_ = rim.clone(),
          d = V();
        for (let j = 1; j <= VV; j++) {
          const v = j / VV,
            swing =
              (0.1 + 1.05 * wind) *
              (0.75 * Math.sin(TURN * (beat - 0.42 * v) + own * 3) +
                0.45 * Math.sin(TURN * (beat * 2 - 0.55 * v) + own * 8 + 1.3)) *
              (0.35 + 0.65 * v);
          hang
            .set(0, -1, 0)
            .addScaledVector(blow, wind * (0.55 + 0.75 * Math.max(lee, 0)))
            .addScaledVector(outward, 0.1 + 0.62 * swing);
          d.copy(go)
            .lerp(hang.normalize(), smooth(-0.1, 0.42, v))
            .normalize();
          at_.addScaledVector(d, long / VV);
          line.push(at_.clone());
        }
        column.push(line);
      }
      for (let j = 0; j <= VV; j++) for (let i = 0; i <= VU; i++) store(column[i][j]);
    }
    cloth.attributes.position.needsUpdate = true;
    cloth.computeVertexNormals();
    // ribs under the cloth, struts from the slider on the pole to the middle of each rib
    const slide = pts[POLE - 5];
    let n = 0;
    for (let g = 0; g < GORES; g++) {
      const a = angle(g);
      let was = world(read(R[g], 0), read(Y[g], 0) - 0.012, a);
      for (let j = 1; j <= RIB; j++) {
        const s = j / RIB,
          now = world(read(R[g], s), read(Y[g], s) - 0.012, a);
        rod(iron, n++, was, now, 0.0042);
        was = now;
      }
      rod(iron, n++, slide, world(read(R[g], 0.52), read(Y[g], 0.52) - 0.016, a), 0.0042);
    }
    rod(iron, n++, pts[POLE - 5].clone().lerp(pts[POLE - 6], 0.35), pts[POLE - 5].clone().lerp(pts[POLE - 4], 0.35), 0.031);
    rod(iron, n++, top.clone().addScaledVector(up, -0.05), top.clone().addScaledVector(up, 0.035), 0.036);
    pole.instanceMatrix.needsUpdate = iron.instanceMatrix.needsUpdate = true;
    light.uSunSpot.value.copy(top).addScaledVector(up, -0.25);
  };

  // ---------------------------------------------------------------- the sun's two pictures, before every sub-picture
  stage.before.push(() => {
    const was = [renderer.autoClear, new THREE.Color(), renderer.getClearAlpha()];
    renderer.getClearColor(was[1]);
    renderer.autoClear = true;
    renderer.shadowMap.autoUpdate = false;
    twins[0].material = lets;
    twins[1].material = twins[2].material = stops;
    renderer.setRenderTarget(through);
    renderer.setClearColor(0xffffff, 1);
    renderer.render(sunScene, sunEye);
    twins.forEach((t) => (t.material = depth));
    renderer.setRenderTarget(nearest);
    renderer.render(sunScene, sunEye);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = true;
    renderer.setClearColor(was[1], was[2]);
    renderer.autoClear = was[0];
  });
  return { put, light, red, pole, iron, knob, tall: TALL };
}
