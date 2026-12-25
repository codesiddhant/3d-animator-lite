// A lighthouse in a night storm. Its beam cuts through the rain, and one lightning shows how big the storm is.
import { THREE, V, curve, hash, lerp, smooth } from 'lite/engine.js';
import { water, pack } from 'lite/water.js';
import { island } from './island.js';

const SECONDS = 8,
  HOME = V(36, 0, -132),
  STRIKE = 4.8,
  WARM = [1.0, 0.66, 0.34]; // the island stands 137 m away; at second 4.8 the lightning comes down
const BOLT = V(-150, 0, -520),
  FLICKER = curve([
    [0, 0],
    [STRIKE - 0.04, 0],
    [STRIKE, 1],
    [STRIKE + 0.07, 0.3],
    [STRIKE + 0.13, 0.95],
    [STRIKE + 0.22, 0.22],
    [STRIKE + 0.3, 0.55],
    [STRIKE + 0.42, 0.1],
    [STRIKE + 0.75, 0],
    [SECONDS, 0],
  ]);
// the lamp turns once in eight seconds and throws two shafts, one forward and one back
const angle = (t) => 5.57 + (t / SECONDS) * Math.PI * 2;

// ---------------------------------------------------------------- the light of the lamp in wet air: a halo, and two shafts that widen
const BEAM = `uniform vec3 uLamp, uBeam, uWarm; uniform float uStrike;
  float shaft(vec3 p, vec3 way) { vec3 q = p - uLamp; float r = dot(q, way); if (r < 0.0) return 0.0;
    float w = 0.75 + r * 0.030, s = length(q - way * r) / w; return exp(-2.6 * s * s) / (w * w) * exp(-r * 0.0028); }
  float shafts(vec3 p) { return shaft(p, uBeam) + shaft(p, -uBeam); }
  vec3 lampAt(vec3 p, vec3 n) { vec3 q = uLamp - p; float r2 = dot(q, q);
    return uWarm * (26.0 * max(dot(n, q / sqrt(r2)) * 0.6 + 0.4, 0.0) / (r2 + 20.0) + 1.6 * shafts(p)); }
  vec3 glow(vec3 o, vec3 d, float far, float dither) {
    vec3 q = o - uLamp; float b = dot(d, q), h = sqrt(max(dot(q, q) - b * b, 0.05)), light = 0.0035 * (atan((far + b) / h) -
      atan(b / h)) / h, wet = 0.0;
    // where this look enters the cone and leaves it
    for (int k = 0; k < 2; k++) { vec3 way = k == 0 ? uBeam : -uBeam, a = o - (uLamp - way * 25.0);
      float dw = dot(d, way), aw = dot(a, way), c2 = 0.9964, A = dw * dw - c2, B = dw * aw - c2 * dot(d, a), C = aw * aw - c2 *
      dot(a, a), D = B * B - A * C; if (D < 0.0) continue;
      float e = sqrt(D), t0 = (-B - e) / A, t1 = (-B + e) / A; if (t0 > t1) { float s = t0; t0 = t1; t1 = s; } if (A > 0.0) {
        if (aw + dw * t1 > 0.0) t0 = t1; t1 = 1e4; } t0 = max(t0, 0.0); t1 = min(t1, min(far, t0 + 420.0)); if (t1 <= t0) continue;
      float phase = 0.55 * lobe(-dw, 0.72) + 0.06; for (int i = 0; i < 18; i++) {
        vec3 p = o + d * mix(t0, t1, (float(i) + dither) / 18.0);
        wet += shaft(p, way) * phase * (t1 - t0) / 18.0 * (0.35 + 1.3 * noise(p * vec3(0.016, 0.010, 0.016) + vec3(uTime / 8.0,
        uTime / 4.0, 0.0)).r); } }
    return uWarm * (light + wet * 0.13) + vec3(0.55, 0.68, 1.0) * uStrike * 0.012 * (1.0 - exp(-far * 0.004)); }`;

export default async function (stage, q) {
  // ---- two skies: the night, and the same clouds with lightning in them. The second is only seen while it strikes
  const clouds = { cover: 0.6, thick: 3, low: 520, high: 4000, scale: 2, seed: 0.48, disc: 0 };
  stage.sky({
    ...clouds,
    sun: V(0.75, 0.42, -1),
    zenith: [0.01, 0.02, 0.032],
    horizon: [0.042, 0.078, 0.098],
    glow: [0.03, 0.05, 0.056],
    lit: [0.16, 0.25, 0.3],
    shade: [0.022, 0.036, 0.05],
    ground: [0.003, 0.008, 0.011],
  });
  stage.flash({
    ...clouds,
    sun: V(BOLT.x, 230, BOLT.z),
    zenith: [0.004, 0.006, 0.012],
    horizon: [0.045, 0.065, 0.1],
    glow: [0.16, 0.22, 0.36],
    lit: [1.1, 1.45, 2.1],
    shade: [0.03, 0.045, 0.075],
    ground: [0.01, 0.012, 0.02],
  });
  const land = island(stage),
    lamp = HOME.clone().add(land.lamp);
  land.group.position.copy(HOME);
  const light = {
    uLamp: { value: lamp },
    uBeam: { value: V(1, 0, 0) },
    uWarm: { value: V(...WARM).multiplyScalar(60) },
    uStrike: { value: 0 },
  };

  // ---- the sea: long swells of a storm, torn by the wind
  const sea = water(stage, {
    loop: SECONDS,
    rows: 1500,
    cols: 1500,
    net: () => [
      pack(1500, -7000, 7000, (d) => 0.05 + Math.abs(d) * 0.011),
      pack(1500, -7000, 60, (d) => 0.05 + Math.abs(d) * 0.01),
    ],
    longest: 16,
    steep: 0.034,
    wind: 0.75,
    fan: 1.2,
    sharp: 0.85,
    choose: +(q.get('choose') || 1),
    foam: 0.27,
    rain: 0.025,
    swells: [
      [96, 4.6, 0.75],
      [71, 3.2, 1.05],
      [55, 2.6, 0.4],
      [43, 2.0, 1.3],
      [34, 1.5, 0.1],
      [27, 1.2, 0.85],
      [22, 0.9, 1.6],
    ],
    deep: [0.004, 0.016, 0.021],
    glow: [0.1, 0.35, 0.32],
    sunLight: [0.1, 0.16, 0.18],
    mirror: { far: 110 },
    uniforms: light,
    hooks: {
      head: BEAM,
      seen: `
        vec3 seen(vec3 p, vec3 r, vec3 sky) { return sky * vec3(2.1, 2.3, 2.4) + 1.6 * glow(p, r, 3000.0,
          dice(uvec3(gl_FragCoord.xy, 8u))); }`,
      lamp: `
        vec3 lamp(vec3 p, vec3 n) { return lampAt(p, n) * 0.16 + vec3(0.050, 0.080, 0.090) * max(n.y, 0.0) + vec3(0.55, 0.7, 1.0) *
          uStrike * 0.7 * max(dot(n, normalize(vec3(-0.3, 0.45, -1.0))) * 0.6 + 0.4, 0.0); }`,
    },
  });

  // ---- the breakers at the foot of the cliff: [degrees round the island, second, metres high]
  const HITS = [
      [96, 6.3, 21],
      [176, 7.9, 14],
      [118, 2.3, 15],
      [152, 4.5, 24],
    ],
    hits = HITS.map(([a, s, h]) => new THREE.Vector4(HOME.x + Math.cos(a / 57.3) * 27, HOME.z + Math.sin(a / 57.3) * 27, s, h));
  const storm = `${BEAM} uniform vec4 uHits[${HITS.length}];
    float torn(vec3 p, bool fine) { float d = 0.0; for (int i = 0; i < ${HITS.length}; i++) { vec4 h = uHits[i];
      float old = mod(uTime - h.z, 8.0); if (old > 4.6) continue;
      float up = h.w * (1.0 - pow(old / 1.7 - 1.0, 2.0)), wide = 3.6 + 4.6 * sqrt(old); if (up < 0.3) up = 0.3;
      vec2 off = p.xz - h.xy; if (dot(off, off) > 1100.0 || p.y > h.w * 1.3 + 1.0) continue; vec2 out_ = normalize(h.xy - uLamp.xz);
      float along = dot(off, out_), side = dot(off, vec2(-out_.y, out_.x));
        float fan = side / (wide + 0.55 * p.y), front = (along - 0.10 * p.y) / (1.6 + 0.10 * p.y + old);
          vec4 jets = noise(vec3(fan * 0.36 + h.z, p.y * 0.010 - old * 0.10, front * 0.10)), a = noise(vec3(off.x, p.y - old * 2.0,
          off.y) * vec3(0.10, 0.045, 0.10)), b = fine ? noise(vec3(off.x, p.y - old * 4.0, off.y) * vec3(0.36, 0.14, 0.36) + 0.3) :
          vec4(0.55), c = fine ? noise(vec3(off.x, p.y - old * 5.0, off.y) * vec3(1.1, 0.5, 1.1) + 0.7) : vec4(0.5);
        float crown = up * (0.66 + 0.52 * smoothstep(0.25, 0.75, jets.a)) * (1.0 - 0.45 * fan * fan), body = 1.05 -
          max(p.y / max(crown, 0.3), 0.0) + (a.r - 0.55) * 0.9 + (b.r - 0.55) * 1.25 + (c.r - 0.5) * 1.05;
          body *= exp(-fan * fan * 1.2 - front * front * 1.6);
        d += 1.8 * smoothstep(0.26, 0.80, body) * smoothstep(0.0, 0.18, old) * smoothstep(4.6, 1.6, old); } return d; }
    vec4 medium(vec3 p, vec3 d, float far) { float k = torn(p, true);
      float low = 0.0010 * exp(-max(p.y, 0.0) / 9.0) * (0.3 + 1.6 * noise(vec3(p.x * 0.006 + uTime / 8.0, p.y * 0.02, p.z *
      0.006)).r); if (k + low < 0.0002) return vec4(0.0); vec3 l = normalize(uLamp - p); float dark = k > 0.01 ? torn(p + l * 1.2,
      false) * 1.6 + torn(p + l * 3.6, false) * 3.0 : 0.0;
      vec3 light = lampAt(p, l) * (0.10 + 0.90 * exp(-dark * 0.8)) * 0.016 + skyAt(vec3(-0.2, 0.8, -0.5), 7.0) * vec3(0.98, 1.10,
        1.08) * (2.0 + 7.0 * exp(-dark * 0.40)) + vec3(0.55, 0.7, 1.0) * uStrike * 0.55 * exp(-dark * 0.3); return vec4(light, k +
        low); }`;
  stage.setAir({
    haze: [0.001, 160, 0.94],
    medium: storm,
    glow: true,
    uniforms: { ...light, uHits: { value: hits } },
    steps: 72,
    reach: [4, 190],
  });

  // ---- rain: a box of drops round the camera; each one leaves below and comes back above, a whole number of times in one film
  stage.swarm(
    260000,
    `${BEAM}
    vec4 drop(float id, float t) { uvec3 i = uvec3(uint(id), 3u, 1u);
      vec3 box = vec3(72.0, 36.0, 96.0), p = mod(vec3(dice(i), dice(i + 5u), dice(i + 9u)) * box + vec3(9.0, -18.0, 0.0) * t,
      box) - vec3(36.0, 3.0, 97.0); return vec4(p.x, p.y, p.z, 0.0016 + 0.0016 * dice(i + 13u)); }
    vec4 shine(float id, float t, vec3 p) { vec3 d = normalize(p - uEye);
      return vec4(skyAt(vec3(d.x, 0.15, d.z), 6.0) * 7.0 + uWarm * (shafts(p) * 6.0 + 1.5 / (dot(p - uLamp, p - uLamp) + 30.0)) +
      vec3(0.6, 0.75, 1.0) * uStrike * 3.0, 0.35); }`,
    light,
  );

  // ---- the rain that falls through the light: drops round the lamp, seen only where a shaft or the halo meets them
  stage.swarm(
    420000,
    `${BEAM}
    vec4 drop(float id, float t) { uvec3 i = uvec3(uint(id), 11u, 4u);
      vec3 box = vec3(190.0, 64.0, 120.0), p = mod(vec3(dice(i), dice(i + 5u), dice(i + 9u)) * box + vec3(23.75, -40.0, 0.0) * t,
      box) - vec3(95.0, 34.0, 60.0); return vec4(p + uLamp, 0.010 + 0.012 * dice(i + 13u)); }
    vec4 shine(float id, float t, vec3 p) { float r2 = dot(p - uLamp, p - uLamp);
      return vec4(uWarm * (shafts(p) * 9.0 + 5.0 / (r2 + 40.0)) + vec3(0.6, 0.75, 1.0) * uStrike * 0.5, 0.0); }`,
    light,
  );

  // ---- the heavy drops of the breakers, thrown up and out, and falling back
  stage.swarm(
    320000,
    `${BEAM} uniform vec4 uHits[${HITS.length}];
    vec4 drop(float id, float t) { vec4 h = uHits[int(mod(id, ${HITS.length}.0))]; uvec3 i = uvec3(uint(id), 7u, 2u);
      float a = dice(i), b = dice(i + 3u), c = dice(i + 6u), e = dice(i + 8u), born = 0.9 * c * c, old = mod(t - h.z, 8.0) - born;
      if (old < 0.0 || old > 4.2) return vec4(0.0); vec2 out_ = normalize(h.xy - uLamp.xz), side = vec2(-out_.y, out_.x);
      float up = sqrt(19.6 * h.w) * (0.35 + 0.85 * pow(b, 0.7)); vec2 v = side * (a - 0.5) * 15.0 + out_ * (e - 0.25) * 7.0;
        float drag = 0.35, k = (1.0 - exp(-drag * old)) / drag;
        vec3 p = vec3(h.x, 0.5, h.y) + vec3(v.x, up, v.y) * k + vec3(side.x, 0.0, side.y) * (a - 0.5) * 5.0;
        p.y -= 9.8 * (old - k) / drag; return vec4(p, p.y < 0.0 ? 0.0 : 0.008 + 0.036 * pow(dice(i + 21u), 7.0)); }
    vec4 shine(float id, float t, vec3 p) { return vec4(lampAt(p, normalize(uLamp - p)) * 0.22 + skyAt(vec3(-0.2, 0.8, -0.5),
      7.0) * 6.0 + vec3(0.6, 0.75, 1.0) * uStrike * 1.2, 0.45); }`,
    { ...light, uHits: { value: hits } },
  );

  // ---- the lightning: a path that breaks into halves again and again, with branches
  const pieces = [],
    split = (a, b, wide, deep) => {
      if (deep === 0) {
        pieces.push([a, b, wide]);
        return;
      }
      const n = pieces.length + deep * 97,
        m = a.clone().lerp(b, 0.42 + 0.16 * hash(n, 3)),
        l = a.distanceTo(b) * 0.17;
      m.x += (hash(n, 1) - 0.5) * 2 * l;
      m.y += (hash(n, 2) - 0.5) * l * 0.5;
      split(a, m, wide, deep - 1);
      split(m, b, wide, deep - 1);
      if (hash(n, 5) > 0.6 && deep > 1)
        split(m, m.clone().add(V((hash(n, 6) - 0.5) * l * 9, -l * (2 + 3 * hash(n, 7)), 0)), wide * 0.45, deep - 1);
    };
  split(BOLT.clone().setY(330), BOLT.clone().add(V(40, 0, 0)), 0.85, 6);
  const spark = new THREE.MeshBasicMaterial({ color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    bolt = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), spark, pieces.length);
  bolt.frustumCulled = false;
  stage.scene.add(bolt);
  pieces.forEach(([a, b, w], i) => {
    const d = b.clone().sub(a),
      long = d.length();
    bolt.setMatrixAt(
      i,
      new THREE.Matrix4().compose(
        a.clone().lerp(b, 0.5),
        new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()),
        V(w, long * 1.02, w),
      ),
    );
  });

  // ---- lamps for the solid things: a breath of moon, the lantern itself, the lightning with its shadows
  const moon = new THREE.DirectionalLight('#9fc4d8', 0.55),
    near = new THREE.PointLight('#ffb06a', 60, 40, 1.6),
    strike = new THREE.DirectionalLight('#cfe0ff', 0);
  moon.position.set(-60, 60, 40).add(HOME);
  moon.target = strike.target = land.group;
  near.position.copy(lamp).add(V(0, 1.4, 0));
  strike.position.copy(HOME).add(V(-90, 95, 30));
  strike.castShadow = true;
  strike.shadow.mapSize.set(4096, 4096);
  Object.assign(strike.shadow.camera, { left: -60, right: 60, top: 60, bottom: -40, near: 1, far: 320 });
  strike.shadow.bias = -0.0006;
  strike.shadow.normalBias = 0.12;
  stage.scene.add(moon, near, strike);

  const lensColor = land.lens.material.color.clone(),
    wave = (t, p = 0) => Math.sin((t / SECONDS) * Math.PI * 2 + p),
    C = q.get('cam')?.split('_').map(Number);
  return {
    seconds: SECONDS,
    shutter: 0.5,
    look: (t) => ({ exposure: +(q.get('e') || 1.7), contrast: 1.28, colour: 1.1, bloom: [0.32, 0.8, 1.0] }),
    at(t) {
      const a = angle(t),
        f = Math.max(0, FLICKER(((t % SECONDS) + SECONDS) % SECONDS)),
        eye = this.camera(t).eye;
      light.uBeam.value.set(Math.cos(a), -0.012, Math.sin(a)).normalize();
      light.uStrike.value = f;
      stage.shared.uFlash.value = f;
      const face = Math.abs(light.uBeam.value.dot(eye.clone().sub(lamp).normalize()));
      land.lens.material.color.copy(lensColor).multiplyScalar(0.7 + 40 * Math.pow(face, 900) + 3 * Math.pow(face, 60));
      strike.intensity = 3.2 * f;
      spark.color.setRGB(0.75, 0.85, 1.0).multiplyScalar(40 * f);
      bolt.visible = f > 0.01;
    },
    camera: (t) => {
      const eye = V(1.5 * wave(t, 1), 5.2 + 1.3 * wave(t, 2.2), 1.5 * wave(t));
      return C
        ? { eye: V(C[0], C[1], C[2]), look: V(C[3], C[4], C[5]), fov: C[6] }
        : { eye, look: V(4 + 1.2 * wave(t, 0.5), 21 + 0.8 * wave(t, 2.6), -130), fov: 38, roll: 0.012 * wave(t, 0.8), blur: 0 };
    },
  };
}
