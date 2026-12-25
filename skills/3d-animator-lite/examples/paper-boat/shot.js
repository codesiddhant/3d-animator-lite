// A small paper boat before a giant golden wave. Eight seconds, one camera, and the last picture leads back into the first.
import { V, THREE, curve, lerp, smooth, clamp } from 'lite/engine.js';
import { water, pack } from 'lite/water.js';
import { giantWave } from './wave.js';
import { paperBoat } from './boat.js';
import { spray } from './spray.js';

const SECONDS = 8,
  HEIGHT = 14,
  TOP = 3.8; // the wave is 14 m high; at second 3.8 its crest passes under the boat
const SUN = V(-0.93, 0.2, -0.42).normalize(),
  SUNLIGHT = [11, 6.9, 2.8],
  CLEAR = [0.15, 0.185, 0.42]; // low sun behind the wave; how fast water swallows red, green, blue
const LEAP = [3.77, 4.75]; // from here to there the boat flies: the wave has thrown it over its crest
// the camera: [second, [degrees round the boat, metres from it, metres high, the boat's place in the picture: degrees right,
// degrees below the middle]]
const CAMERA = curve(
  [
    [0.3, [40, 1.02, 0.43, 6, 16]],
    [0.8, [38, 1.02, 0.43, 5, 15]],
    [1.4, [37, 1.02, 0.77, 5, 15]],
    [2, [36, 1.05, 2.4, 5, 14]],
    [2.8, [33, 1.1, 7.8, 4, 13]],
    [3.3, [30, 1.15, 10.5, 3, 12]],
    [3.6, [28, 1.2, 12.1, 3, 11]],
    [3.85, [27, 1.25, 14.75, 3, 6]],
    [4.15, [28, 1.3, 14.9, 4, 7]],
    [4.6, [35, 1.3, 12.85, 8, 15]],
    [5.1, [44, 1.3, 10.2, 11, 20]],
    [5.8, [50, 1.25, 6.8, 12, 22]],
    [6.3, [50, 1.2, 4.85, 12, 22]],
    [6.8, [48, 1.15, 2.95, 10, 20]],
    [7.4, [45, 1.1, 1.12, 8, 18]],
    [7.9, [42, 1.05, 0.56, 7, 17]],
  ],
  SECONDS,
);
const EXPOSURE = curve(
  [
    [0, 1.0],
    [0.8, 1.05],
    [2.4, 1],
    [3.2, 0.78],
    [3.55, 0.55],
    [3.9, 0.44],
    [4.6, 0.48],
    [5.8, 0.62],
    [7.1, 0.88],
  ],
  SECONDS,
); // the eye closes a little when the sun comes over the crest

export default async function (stage, q) {
  stage.sky({
    sun: SUN,
    zenith: [0.05, 0.115, 0.225],
    horizon: [0.6, 0.3, 0.13],
    glow: [0.55, 0.26, 0.08],
    lit: [1.5, 0.85, 0.36],
    shade: [0.16, 0.15, 0.24],
    disc: 40,
    cover: 0.5,
    thick: 1.5,
    high: 2700,
    seed: 0.31,
  });
  const wave = giantWave({ height: HEIGHT, loop: SECONDS, cross: TOP, sun: SUN }),
    boat = paperBoat(stage, { length: 0.3 });
  const hooks = {
    ...wave.hooks,
    head: `${wave.hooks.head} ${boat.rays}`,
    foam:
      wave.hooks.foam.replace('float foamHere', 'float foamWave') +
      `
    float foamHere(vec2 m, vec4 I) { float hull = length((uShore * vec4(vP, 1.0)).xz / vec2(0.34, 0.13));
      return foamWave(m, I) + 0.75 * smoothstep(1.6, 1.0, hull); }`,
    seen: `${wave.hooks.seen.replace('vec3 seen', 'vec3 seenWave')}
    vec3 seen(vec3 p, vec3 r, vec3 sky) { if (distance(p, uBoat[3].xyz) < 0.9) { float near; vec3 f;
      if (sheets((uShore * vec4(p, 1.0)).xyz, normalize(mat3(uShore) * r), near, f) > 0.0) return vec3(0.80, 0.78, 0.72) * (0.35 *
      uGold + uBoatLight * 0.05 + 0.5 * skyAt(vec3(0.3, 0.9, 0.2), 8.0)); } return seenWave(p, r, sky); }`,
  };
  const net = (t) => {
    const b = wave.ride(0, 0, t);
    return [wave.rows(1700, b.n + b.s), pack(1200, -420, 420, (d) => 0.012 + Math.abs(d) * 0.012)];
  };
  const sea = water(stage, {
    loop: SECONDS,
    rows: 1700,
    cols: 1200,
    net,
    shape: wave.carry,
    hooks,
    uniforms: { ...wave.uniforms, ...boat.uniforms },
    longest: 14,
    steep: 0.03,
    wind: 0.3,
    late: TOP - 3,
    foam: 0.12,
    sunLight: SUNLIGHT,
    clear: CLEAR,
  });
  const mist = spray(stage, wave, sea, { height: HEIGHT, sunLight: SUNLIGHT });
  stage.setAir({ haze: [0.0012, 60, 0.9], medium: mist.air, uniforms: mist.uniforms, steps: 56, reach: [0.4, 130] });

  // where the water at (x, z) of the flat sea is now: carried by the big wave, shaken by the small ones
  const drop = (x, z, t) => {
    const w = wave.ride(x, z, t),
      h = sea.heave(x, z, t);
    return w.p
      .addScaledVector(w.forward, h.x)
      .addScaledVector(w.up, h.y)
      .add(V(0, 0, h.z));
  };
  const afloat = (t) => {
    const turn = 2.85 + 0.22 * Math.sin((t / SECONDS) * 6.2832 + 0.37),
      c = Math.cos(turn),
      s = Math.sin(turn),
      d = 0.13;
    const bow = drop(c * d, s * d, t)
        .sub(drop(-c * d, -s * d, t))
        .normalize(),
      side = drop(-s * d, c * d, t)
        .sub(drop(s * d, -c * d, t))
        .normalize();
    return { p: drop(0, 0, t), bow, up: V().crossVectors(side, bow).normalize() };
  };
  const turned = ({ bow, up }) => {
    const x = V().copy(bow),
      z = V().crossVectors(x, up);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z));
  };
  const [T0, T1] = LEAP,
    A = afloat(T0),
    B = afloat(T1),
    speedAt = (t) =>
      afloat(t + 0.04)
        .p.sub(afloat(t - 0.04).p)
        .multiplyScalar(12.5),
    VA = V(0.2, 9, 0),
    VB = speedAt(T1),
    QA = turned(A),
    QB = turned(B);
  mist.go.uGo.value.copy(A.p);
  mist.go.uGoSpeed.value.copy(VA);
  mist.go.uGoTime.value = T0;
  const boatAt = (t0) => {
    const t = ((t0 % SECONDS) + SECONDS) % SECONDS;
    if (t < T0 || t > T1) {
      const f = afloat(t);
      return { ...f, q: turned(f) };
    }
    const k = (t - T0) / (T1 - T0),
      k2 = k * k,
      k3 = k2 * k,
      h = T1 - T0;
    const p = V()
      .addScaledVector(A.p, 2 * k3 - 3 * k2 + 1)
      .addScaledVector(VA, h * (k3 - 2 * k2 + k))
      .addScaledVector(B.p, 3 * k2 - 2 * k3)
      .addScaledVector(VB, h * (k3 - k2));
    return { p, q: QA.clone().slerp(QB, smooth(0, 0.75, k)) };
  };
  const calm = (t) => {
    const o = V();
    for (const e of [-0.12, -0.06, 0, 0.06, 0.12]) o.add(boatAt(t + e).p);
    return o.multiplyScalar(0.2);
  }; // the camera follows the ride, not every bump
  const C = q.get('cam')?.split('_').map(Number),
    rad = Math.PI / 180;
  return {
    seconds: SECONDS,
    shutter: 0.42,
    look: (t) => ({ exposure: EXPOSURE(t) * +(q.get('e') || 1) }),
    boatAt,
    CAMERA,
    drop,
    at(t) {
      const f = boatAt(t),
        w = wave.ride(0, 0, t),
        fly = smooth(T0, T0 + 0.2, t) * (1 - smooth(T1 - 0.1, T1, t)),
        way = lerp(w.way, 0, fly),
        crest = wave.speed * (t - TOP) - (t > TOP + 0.3 ? wave.long : 0);
      const light = V(9.6, 7.0, 4.4).multiply(V(...CLEAR.map((c) => Math.exp(-c * way)))),
        rise = clamp((HEIGHT - f.p.y) / Math.max(f.p.x - crest, 1.5), 0.02, 2),
        up = V(0, 1, 0).applyQuaternion(f.q),
        bow = V(1, 0, 0).applyQuaternion(f.q);
      boat.put({ place: f.p.clone().addScaledVector(up, -0.012), up, bow, light, gold: V(2.0, 1.05, 0.3), goldUp: rise });
    },
    camera: (t) => {
      const b = calm(t),
        [round, away, high, right, below] = C || CAMERA(((t % SECONDS) + SECONDS) % SECONDS),
        y = round * rad,
        eye = V(Math.cos(y) * away + b.x * 0.5, high, Math.sin(y) * away + b.z * 0.5),
        d = b.clone().sub(eye);
      const ay = Math.atan2(d.z, d.x) - right * rad,
        ae = Math.atan2(d.y, Math.hypot(d.x, d.z)) + below * rad;
      return {
        eye,
        look: eye.clone().add(V(Math.cos(ay) * Math.cos(ae), Math.sin(ae), Math.sin(ay) * Math.cos(ae))),
        fov: 56,
        focus: b,
        blur: 0.0013,
      };
    },
  };
}
