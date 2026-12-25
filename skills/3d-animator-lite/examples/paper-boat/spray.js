// spray.js: everything the wave throws into the air: the veil the wind tears off its crest, the burst where the lip lands, and the
// drops.
// The mist is a cloud the air pass looks through step by step; the drops are streaks. Both ask the wave where it is and how much
// sun is left there.
import { V } from 'lite/engine.js';

export function spray(stage, wave, sea, { height, sunLight }) {
  const uniforms = { ...wave.uniforms, uTurn: sea.uniforms.uTurn, uClear: sea.uniforms.uClear, uSunLight: sea.uniforms.uSunLight };
  const head = `uniform float uTurn; uniform vec3 uClear, uSunLight; ${wave.shape.replace('varying vec3 vWave;', '')}
    // the sun that reaches a place in the air: free above the wave, golden through its thin top, nothing behind its foot
    vec3 sunAt(float X, float y, float b, float H) { float h = (y + max(X, 0.0) * uSun.y / abs(uSun.x)) / H;
      vec4 c = textureLod(uWall, vec2((clamp(h, 0.0, 1.0) * 63.0 + 0.5) / 64.0, min(b, 1.0)), 0.0);
      return uSunLight * exp(-uClear * c.y * 0.8 * smoothstep(1.06, 0.96, h) * step(-0.3 * H, X)); }`;
  const air = `${head}
    float mist(vec3 w, bool fine, out float X, out float b, out float H) {
      float flat_ = w.x - bend(w.z), a = uTurn - uCross, n = ceil((flat_ - uSpeed * a - ${(2.8 * height).toFixed(1)}) / (uSpeed *
        uLoop)); a += n * uLoop; X = flat_ - uSpeed * a; b = broken(w.z, a); H = tall(w.z, b); if (b < 0.08 || w.y > H *
        1.7) return 0.0;
      float go = uTurn / uLoop, d = 0.0, back = 0.3 - X, behind = max(back, 0.0); vec4 tip = curve(uCurve, ${wave.EDGE}, b);
        vec3 q = vec3(X, w.y, w.z);
      vec4 n1 = noise(q * vec3(0.045, 0.075, 0.060) + vec3(4.0 * go, -go, 0.0)), n2 = fine ? noise(q * vec3(0.17, 0.26, 0.23) +
        vec3(13.0 * go, -3.0 * go, 0.4)) : vec4(0.55), n3 = fine ? noise(q * vec3(0.55, 0.8, 0.75) + vec3(36.0 * go, -9.0 * go,
        0.2)) : vec4(0.5);
      float puffs = n1.r * 0.62 + n2.r * 0.42 + n3.r * 0.16, off = (w.y - H * 1.005 - 0.13 * behind - (n1.a - 0.5) * 1.6) / (0.16 +
        0.17 * behind);
      d += 1.0 * smoothstep(0.26, 0.55, b) * smoothstep(-0.5, 0.4, back) * exp(-behind * 0.24) * exp(-off * off) * smoothstep(0.52,
        0.92, puffs);
      float land = b - 0.92; if (land > 0.0 && X > -0.4 * H) {
        float jump = smoothstep(0.0, 0.22, land) * (1.0 - 0.8 * smoothstep(0.30, 1.0, land)), roll = smoothstep(0.12, 0.7, land),
        tall_ = H * (0.72 * jump + 0.40 * roll) + 0.4, wide = 1.6 + 4.6 * roll;
        vec2 e = vec2((X - tip.x - 0.4 - 2.2 * land) / wide, w.y / tall_); float r = length(e);
        float body = clamp((1.0 - r) * 1.5 + (n1.r - 0.58) * 2.6 + (n2.r - 0.55) * 1.7 + (n3.r - 0.5) * 0.8, 0.0, 1.0);
          d += 5.0 * body * body * smoothstep(1.5, 0.8, r) * smoothstep(0.0, 0.05, land); }
      return d; }
    vec4 medium(vec3 p, vec3 d, float far) { float X, b, H, x, y, z; float k = mist(p, true, X, b, H) * smoothstep(3.0, 14.0, far);
      if (k < 0.002) return vec4(0.0); float dark = 0.0, s = 0.35; for (int i = 0; i < 4; i++) {
      dark += mist(p + uSun * s, false, x, y, z) * s * 1.2; s *= 2.3; }
      float roof = mist(p + vec3(0.5, 1.4, 0.2), true, x, y, z) + 0.6 * mist(p + vec3(0.6, 3.6, -0.3), false, x, y, z);
      float m = dot(d, uSun), throw_ = 0.55 * lobe(m, 0.72) + 0.9 * lobe(m, 0.15) + 0.02;
        vec3 sun = sunAt(X, p.y, b, H) * (0.85 * exp(-dark * 0.9) + 0.15 * exp(-dark * 0.12));
        return vec4(sun * min(throw_, 0.42) * 1.25 + skyAt(vec3(0.3, 0.8, 0.2), 8.0) * mix(0.28, 1.15, exp(-roof * 0.55)), k * 0.8);
        }`;

  // ---- drops. Each wave carries the same drops, so the film can end where it begins
  const drops = `${head}
    vec4 chance(float id) { uvec3 i = uvec3(uint(id), 1u, 9u); return vec4(dice(i), dice(i + 11u), dice(i + 23u), dice(i + 37u)); }
    vec4 drop(float id, float t) { float n = mod(id, 3.0) - 1.0, me = floor(id / 3.0), a = t - uCross + n * uLoop;
      vec4 r = chance(me), s = chance(me + 900000.0); float z = mix(-52.0, 20.0, r.x), size = 0.0025 + 0.013 * pow(r.y, 8.0);
      vec3 at, v; float old;
      // torn off the lip
      if (r.z < 0.55) { float life = 0.9 + 0.9 * s.x, k = floor(a / life + s.y); old = a - (k - s.y) * life;
        float a0 = a - old, b = broken(z, a0); if (b < 0.22 || b > 1.25) return vec4(0.0);
        uvec3 c = uvec3(uint(me), uint(int(k) + 100), 5u); float o = dice(c), g = dice(c + 7u), h = dice(c + 19u);
        vec4 e = curve(uCurve, ${wave.EDGE} - ${(wave.EDGE - wave.CREST).toFixed(2)} * o * o, b);
          at = vec3(e.x + uSpeed * a0 + bend(z), e.y * tall(z, b), z);
          v = vec3(uSpeed * (0.62 + 0.42 * g), 1.0 + 4.2 * h * h - 6.5 * smoothstep(0.4, 1.0, b), (dice(c + 31u) - 0.5) * 2.4);
          size *= smoothstep(life, life * 0.7, old); }
      // thrown up where the lip lands
      else { float a1 = (0.72 + 0.040 * z) / 0.30 + 1.6 * s.x * s.x; old = a - a1; if (old < 0.0 || old > 2.6) return vec4(0.0);
        float b = broken(z, a1); vec4 e = curve(uCurve, ${wave.EDGE}, b);
        at = vec3(e.x + uSpeed * a1 + bend(z) + (s.y - 0.4) * 3.0, 0.3 + 1.5 * s.z, z + (s.w - 0.5) * 2.0);
        v = vec3(uSpeed * (0.75 + 0.45 * r.w), 4.0 + 10.5 * pow(s.z, 1.5), (s.w - 0.5) * 7.0); size *= 1.5; }
      float air = 0.55; vec3 p = at + v * (1.0 - exp(-air * old)) / air + vec3(0.0, -9.8, 0.0) * (old - (1.0 - exp(-air *
        old)) / air) / air; return vec4(p, p.y < 0.0 || distance(p, uEye) < 3.0 ? 0.0 : size); }
    vec4 shine(float id, float t, vec3 p) { float flat_ = p.x - bend(p.z), a = t - uCross, n = ceil((flat_ - uSpeed * a -
      ${(2.8 * height).toFixed(1)}) / (uSpeed * uLoop)); a += n * uLoop; float b = broken(p.z, a), H = tall(p.z, b); vec3 d =
      normalize(p - uEye); float m = max(dot(d, uSun), 0.0);
      return vec4(sunAt(flat_ - uSpeed * a, p.y, b, H) * (0.10 + 0.55 * pow(m, 6.0)) + skyAt(vec3(0.0, 0.9, 0.3), 8.0) * 0.6, 0.55);
        }`;
  stage.swarm(300000, drops, uniforms);
  // the drops that fly off the hull when the boat leaves the crest: they start where the boat is, with a part of its speed
  const hull = `
    uniform vec3 uGo, uGoSpeed; uniform float uGoTime; float roll(float id, uint s) { return dice(uvec3(uint(id), s, 77u)); }
    vec4 drop(float id, float t) { float born = -0.06 + 0.34 * roll(id, 1u) * roll(id, 2u), old = t - uGoTime - born, life = 0.5 +
      0.7 * roll(id, 3u); if (old < 0.0 || old > life) return vec4(0.0);
      vec3 g = vec3(0.0, -4.9, 0.0), at = uGo + uGoSpeed * born + g * born * born;
      vec3 way = normalize(vec3(roll(id, 4u), roll(id, 5u), roll(id, 6u)) - 0.5);
        return vec4(at + way * 0.10 + (uGoSpeed * (0.45 + 0.5 * roll(id, 7u)) + way * 1.5 * roll(id, 8u)) * old + g * old * old,
        (0.0010 + 0.0034 * pow(roll(id, 9u), 5.0)) * smoothstep(life, life * 0.6, old)); }
    vec4 shine(float id, float t, vec3 p) { float m = max(dot(normalize(p - uEye), uSun), 0.0);
      return vec4(vec3(11.0, 7.4, 3.6) * (0.10 + 0.5 * pow(m, 5.0)), 0.5); }`,
    go = { uGo: { value: V() }, uGoSpeed: { value: V() }, uGoTime: { value: 0 } };
  stage.swarm(900, hull, go);
  return { air, uniforms, go };
}
