// A single red umbrella on an empty beach. A storm is coming.
// At second 3.3 lightning, then the gust it sends: the umbrella turns inside out, holds on, and jumps back when the wind lets go.
import { THREE, V, curve, lerp, smooth } from 'lite/engine.js';
import { storm } from './storm.js';
import { umbrella } from './umbrella.js';
import { beach } from './beach.js';

const SECONDS = 8,
  TURN = Math.PI * 2,
  SUN = V(-0.819, 0.262, -0.512).normalize(), // low, from the left and a little behind the umbrella
  SUNLIGHT = [11, 6.9, 3.5],
  BLOW = V(0.97, 0, 0.12).normalize(), // where the wind goes
  STRIKE = 3.28, // the lightning
  FLIP = 3.74, // the umbrella turns inside out
  BACK = 6.3; // and back
const wave = (t, turns, start = 0) => Math.sin((t / SECONDS) * TURN * turns + start), // whole turns only, so the film loops
  lap = (t) => ((t % SECONDS) + SECONDS) % SECONDS;

// ---------------------------------------------------------------- the wind of the whole film, 0 to 1: it grows, holds its breath, and then the gust
const wind = curve(
  [
    [0, 0.3],
    [0.8, 0.24],
    [1.7, 0.42],
    [2.5, 0.44],
    [3.1, 0.22],
    [3.5, 0.6],
    [3.8, 1.0],
    [4.4, 0.92],
    [5.0, 1.02],
    [5.7, 0.86],
    [6.2, 0.6],
    [6.7, 0.34],
    [7.4, 0.26],
  ],
  SECONDS,
);
/**
 * turns of something that goes faster the more wind there is: worked out once, and stretched a little so that it ends on an even
 * number of turns
 */
const clockwork = (speed) => {
  const N = 1600,
    sum = [0];
  for (let i = 0; i < N; i++) sum.push(sum[i] + (speed(wind(((i + 0.5) / N) * SECONDS)) * SECONDS) / N);
  const k = (2 * Math.round(sum[N] / 2)) / sum[N];
  return (t) => {
    const s = (lap(t) / SECONDS) * N,
      i = Math.min(N - 1, Math.floor(s));
    return lerp(sum[i], sum[i + 1], s - i) * k;
  };
};
const beat = clockwork((w) => 1.3 + 3.2 * w);
/** a blow at second t0 that rings out: 1 at once, then smaller and smaller swings */
const ring = (t, t0, turns, fade) => (t < t0 ? 0 : Math.exp(-(t - t0) / fade) * Math.sin(TURN * turns * (t - t0)));

/**
 * the lightning: three strokes, close together. Before it a flicker far inside the cloud, after it a second, smaller one further
 * away
 */
const flicker = (t0, list) => curve([[0, 0], [t0 - 0.034, 0], ...list.map(([d, v]) => [t0 + d, v]), [SECONDS, 0]], 0);
const STROKE = flicker(STRIKE, [
    [0, 1],
    [0.07, 0.28],
    [0.13, 0.95],
    [0.22, 0.2],
    [0.3, 0.55],
    [0.42, 0.1],
    [0.7, 0],
  ]),
  EARLY = flicker(1.35, [
    [0, 0.55],
    [0.08, 0.15],
    [0.17, 0.7],
    [0.32, 0.12],
    [0.6, 0],
  ]),
  FAR = flicker(5.26, [
    [0, 0.9],
    [0.07, 0.25],
    [0.16, 0.75],
    [0.3, 0.15],
    [0.5, 0],
  ]),
  at0 = (f, t) => Math.max(0, f(lap(t)));

/** everything the umbrella does at second t */
function pose(t0) {
  const t = lap(t0),
    w = wind(t),
    b = beat(t) * TURN;
  const inside = smooth(FLIP, FLIP + 0.13, t) * (1 - smooth(BACK, BACK + 0.15, t));
  const flip = (i) => {
    const late = 0.05 * (1 - Math.cos(i * (TURN / 8) + 0.21 - Math.PI)), // the side the wind comes from goes first
      on = smooth(FLIP + late, FLIP + late + 0.13, t) * (1 - smooth(BACK + late, BACK + late + 0.15, t)),
      shake = 0.24 * ring(t, FLIP + late + 0.12, 6, 0.16) - 0.22 * ring(t, BACK + late + 0.13, 4.5, 0.2);
    return on + shake + on * (0.045 * Math.sin(b * 2 + i * 1.9) + 0.06 * Math.sin(b + i * 0.8)) - on * 0.16 * smooth(5.4, BACK, t);
  };
  const gust = smooth(3.3, 3.85, t) * (1 - smooth(6.0, 6.75, t));
  return {
    lean: [
      -0.045 +
        (0.1 + 0.022 * Math.sin(b * 0.5 + 0.7)) * gust +
        0.012 * wave(t, 2, 0.4) +
        0.03 * ring(t, FLIP, 3, 0.35) -
        0.035 * ring(t, BACK + 0.1, 1.6, 0.5),
      0.02 + 0.015 * wave(t, 1, 1),
    ],
    bend: [
      0.015 + 0.17 * gust + 0.022 * w * Math.sin(b * 0.5) + 0.05 * ring(t, FLIP, 3.2, 0.3) - 0.05 * ring(t, BACK + 0.1, 2.2, 0.4),
      0.03 * w * Math.sin(b * 0.5 + 1),
    ],
    tilt: [-0.12 + (0.05 + 0.05 * Math.sin(b)) * gust, 0.05 + 0.04 * gust * Math.sin(b * 0.5 + 2)],
    rise:
      (0.1 + 0.012 * Math.sin(b * 0.5)) * smooth(FLIP + 0.02, FLIP + 0.13, t) * (1 - smooth(BACK + 0.12, BACK + 0.24, t)) +
      0.025 * ring(t, FLIP + 0.1, 4, 0.15),
    wind: w,
    flip,
    puff: (g, u, s) => lerp(-0.02, 0.085, smooth(0.2, 0.75, w)) * (1 - 0.4 * inside) + 0.018 * w * Math.sin(b + g * 2.1 + s * 5),
    beat: beat(t),
    blow: BLOW,
  };
}

export default async function (stage) {
  stage.sky({
    sun: SUN,
    zenith: [0.05, 0.095, 0.17],
    horizon: [0.62, 0.36, 0.17],
    glow: [0.6, 0.3, 0.1],
    lit: [1.7, 0.95, 0.42],
    shade: [0.13, 0.14, 0.2],
    disc: 0,
    cover: 0.4,
    thick: 1.2,
    seed: 0.31,
  });
  const front = storm(stage, { seconds: SECONDS }),
    hero = umbrella(stage, { sun: SUN, sunLight: SUNLIGHT }),
    ground = beach(stage, { seconds: SECONDS, umbrella: hero, wind, kicks: [FLIP + 0.03, BACK + 0.22], hide: [front.behind] });
  stage.setAir({ haze: [0.0009, 60, 0.9], medium: ground.smoke, uniforms: ground.uniforms, steps: 44, reach: [0.4, 30] });

  // the sun once more, for the plain three.js things (pole, ribs)
  const lamp = new THREE.DirectionalLight(new THREE.Color(1, SUNLIGHT[1] / SUNLIGHT[0], SUNLIGHT[2] / SUNLIGHT[0]), SUNLIGHT[0]);
  lamp.position
    .copy(SUN)
    .multiplyScalar(6)
    .add(V(0, 1.3, 0));
  lamp.target.position.set(0, 1.3, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  Object.assign(lamp.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 });
  lamp.shadow.bias = -0.002;
  lamp.shadow.normalBias = 0.01;
  const cold = new THREE.DirectionalLight('#c4d8ff', 0);
  cold.position.set(1.5, 2.5, -12);
  stage.scene.add(lamp, lamp.target, cold);

  return {
    seconds: SECONDS,
    look: { exposure: 1, contrast: 1.28, colour: 1.1 },
    at(t, k) {
      const near = at0(STROKE, t),
        far = at0(FAR, t),
        cold_ = near + 0.35 * far;
      if (k === 0)
        front.paint(t, {
          bolts: [near, far],
          sparks: [
            [-620, 330, 430, 1.5 * near],
            [far > 0 ? -130 : -60, 360, 360, 4.5 * at0(EARLY, t) + 0.3 * near + 0.9 * far],
          ],
        });
      hero.light.uStrike.value.set(0.62, 0.78, 1.0).multiplyScalar(0.55 * cold_);
      cold.intensity = 2.2 * cold_;
      hero.put(pose(t));
    },
    camera: (t) => ({
      eye: V(2.05 + 0.25 * wave(t, 1, 0.3), 0.76 + 0.04 * wave(t, 1, 1.2), 8.2 + 1.0 * Math.cos((t / SECONDS) * TURN)),
      look: V(
        2.05 + 0.1 * wave(t, 1, 0.6) + 0.018 * ring(lap(t), FLIP + 0.05, 7, 0.14),
        1.3 + 0.026 * ring(lap(t), FLIP + 0.04, 9, 0.12),
        0,
      ),
      fov: 42,
      focus: V(0, 1.2, 0),
      blur: 0.002,
    }),
  };
}
