// boat.js: a boat folded from a page of a school notebook. It is only 22 triangles, so every point of it can ask the light itself:
// how many sheets of paper stand between me and the sun? That is why it glows where one sheet is lit from behind, and the water can
// mirror it.
import { THREE, GLSL, V, hash } from 'lite/engine.js';

// the folds, for a boat of length 1: x = bow to stern, y = up. A mirrored half is made for the other side
const HALF = [
  [
    [-0.5, 0.215, 0],
    [-0.27, 0, 0],
    [0, 0, 0.095],
    [0, 0.135, 0.15],
  ],
  [
    [0, 0.135, 0.15],
    [0, 0, 0.095],
    [0.27, 0, 0],
    [0.5, 0.215, 0],
  ], // the side of the hull, two leaves
  [
    [-0.215, 0.085, 0],
    [0, 0.075, 0.098],
    [0, 0.44, 0.004],
  ],
  [
    [0, 0.075, 0.098],
    [0.215, 0.085, 0],
    [0, 0.44, 0.004],
  ], // the peak in the middle
  [
    [-0.27, 0.003, 0],
    [0.27, 0.003, 0],
    [0, 0.003, 0.095],
  ], // the floor
  [
    [-0.46, 0.195, 0.002],
    [0, 0.03, 0.088],
    [0, 0.128, 0.138],
  ],
  [
    [0, 0.128, 0.138],
    [0, 0.03, 0.088],
    [0.46, 0.195, 0.002],
  ],
]; // the sheet inside the hull
const FOLDS = [...HALF, ...HALF.map((f) => f.map(([x, y, z]) => [x, y, -z]).reverse())];

export function paperBoat(stage, { length = 0.3 } = {}) {
  const corners = FOLDS.flatMap((f) => (f.length === 4 ? [f[0], f[1], f[2], f[0], f[2], f[3]] : f)).map((c) => V(...c)),
    count = corners.length / 3,
    pos = [],
    nor = [],
    sheet = [],
    M = 14;
  FOLDS.forEach((f, n) => {
    const c = f.map((q) => V(...q)),
      up = V().crossVectors(V().subVectors(c[1], c[0]), V().subVectors(c[2], c[0])).normalize(),
      along = V().subVectors(c[1], c[0]).normalize(),
      across = V().crossVectors(up, along),
      turn = 0.785 + (hash(n, 4) > 0.5 ? 1.5708 : 0) + 0.05 * (hash(n) - 0.5);
    const at = (u, v) => {
      const a = c[0].clone().lerp(c[1], u),
        b = (c[3] || c[0]).clone().lerp(c[2], u);
      return a.lerp(b, v).addScaledVector(up, 0.01 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * (hash(n, 2) - 0.3));
    };
    const put = (u, v) => {
      const p = at(u, v),
        q = V().subVectors(p, c[0]),
        x = q.dot(along),
        y = q.dot(across);
      pos.push(...p);
      nor.push(...up);
      sheet.push(x * Math.cos(turn) + y * Math.sin(turn) + n * 0.37, y * Math.cos(turn) - x * Math.sin(turn));
    };
    for (let i = 0; i < M; i++)
      for (let j = 0; j < M; j++) {
        const a = i / M,
          b = (i + 1) / M,
          d = j / M,
          e = (j + 1) / M;
        for (const [u, v] of [
          [a, d],
          [b, d],
          [b, e],
          [a, d],
          [b, e],
          [a, e],
        ])
          put(u, v);
      }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('sheet', new THREE.Float32BufferAttribute(sheet, 2));
  const uniforms = {
    uFold: { value: corners },
    uBoat: { value: new THREE.Matrix4() },
    uShore: { value: new THREE.Matrix4() },
    uBoatLight: { value: V() },
    uGold: { value: V() },
    uGoldUp: { value: 0.5 },
    uFill: { value: 1.6 },
  };
  // sheets(): the way of a ray through the boat, in the boat's own space: how many sheets it crosses, how far the first one is,
  // which way that one faces
  const rays = `uniform vec3 uFold[${corners.length}], uBoatLight, uGold; uniform float uGoldUp; uniform mat4 uBoat, uShore;
    float sheets(vec3 o, vec3 d, out float near, out vec3 side) { float n = 0.0; near = 1e3; side = vec3(0.0, 1.0, 0.0);
      for (int i = 0; i < ${count}; i++) { vec3 a = uFold[i * 3], e = uFold[i * 3 + 1] - a, f = uFold[i * 3 + 2] - a, p = cross(d,
      f); float k = dot(e, p); if (abs(k) < 1e-7) continue;
      vec3 t = o - a, q = cross(t, e); float u = dot(t, p) / k, v = dot(d, q) / k, s = dot(f, q) / k;
        if (u < 0.0 || v < 0.0 || u + v > 1.0 || s < 0.012) continue; n += 1.0; if (s < near) { near = s;
        side = normalize(cross(e, f)); } } return n; }
    // what the boat sees all round it: sky, sea, the glowing wave
    vec3 around(vec3 d) { vec3 sky = skyAt(d, 4.5), sea = uGold * 0.10 + vec3(0.010, 0.018, 0.026);
      vec2 flat_ = normalize(d.xz + 1e-5); float toWave = smoothstep(0.1, 0.8, dot(flat_, normalize(vec2(-1.0, -0.25)))), low =
      d.y / max(length(d.xz), 1e-3);
      vec3 c = mix(sea, sky, smoothstep(-0.04, 0.04, d.y));
        return mix(c, uGold * mix(0.12, 1.0, smoothstep(0.0, uGoldUp, low)), toWave * step(0.0, d.y) * smoothstep(uGoldUp * 1.05,
        uGoldUp * 0.95, low)); }`;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...stage.shared, ...uniforms },
    side: THREE.DoubleSide,
    vertexShader:
      `
        attribute vec2 sheet; varying vec3 vHere, vWorld, vSide; varying vec2 vSheet; void main() { vHere = position;
          vSide = normal; vSheet = sheet; vec4 p = modelMatrix * vec4(position, 1.0); vWorld = p.xyz;
          gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `${GLSL} ${rays} uniform float uFill; varying vec3 vHere, vWorld, vSide; varying vec2 vSheet;
      void main() { vec3 v = normalize(uEye - vWorld), eye = normalize(mat3(uShore) * v), flat_ = normalize(vSide), n = flat_;
        if (dot(n, eye) < 0.0) n = -n;
        // the page: fibres, small dents, blue lines, one red margin line, a darker fold along the rim, wet at the waterline
        vec3 q = vec3(vSheet, 0.3); vec3 dent = vec3(noise(q * 0.9).a, noise(q * 0.9 + 0.5).a, noise(q * 0.9 + 0.25).a) - 0.5 +
          0.35 * (vec3(noise(q * 5.0).a, noise(q * 5.0 + 0.5).a, noise(q * 5.0 + 0.2).a) - 0.5); n = normalize(n + dent * 0.34);
        float line = smoothstep(0.42, 0.47, abs(fract(vSheet.y / 0.030) - 0.5)), margin = smoothstep(0.0040, 0.0018, abs(vSheet.x -
          0.17)), wet = smoothstep(0.050, 0.012, vHere.y + (noise(q * 1.7).a - 0.5) * 0.05);
        vec3 paper = vec3(0.86, 0.87, 0.86) * (0.93 + 0.14 * noise(q * 3.0).r);
          paper = mix(paper, vec3(0.30, 0.44, 0.72), line * 0.75); paper = mix(paper, vec3(0.80, 0.24, 0.22), margin * 0.75);
          paper *= mix(1.0, 0.60, wet);
        // honey = the light one sheet of paper lets through
        vec3 honey = vec3(0.50, 0.44, 0.36), sun = normalize(mat3(uShore) * uSun), side;
          float near, nl = dot(n, sun), way = sheets(vHere + n * 0.002 * sign(nl), sun, near, side);
        vec3 c = paper * uBoatLight * pow(honey, vec3(way)) * (max(nl, 0.0) * 0.30 + max(-nl, 0.0) * honey * 0.40);
        // soft light: 16 looks out over the half sphere on this side of the sheet and through it to the other
        vec3 t = normalize(cross(n, vec3(0.31, 0.72, 0.61))), b = cross(n, t), soft = vec3(0.0);
          float o = dice(uvec3(gl_FragCoord.xy, 5u)), o2 = dice(uvec3(gl_FragCoord.xy, 6u)), first = floor(uTime * 9600.0);
          for (int i = 0; i < 16; i++) { float j = mod(first + float(i) * 7.0, 4096.0), a = 6.2832 * fract(o + j * 0.7548777), r =
          fract(o2 + j * 0.5698403), s = sqrt(r);
          vec3 d = t * cos(a) * s + b * sin(a) * s + n * sqrt(1.0 - r), w = normalize(mat3(uBoat) * d);
            float k = sheets(vHere + n * 0.004, d, near, side), k2 = sheets(vHere - n * 0.004, -d, near, side);
            soft += around(w) * (k > 0.0 ? 0.28 : 1.0) + around(-w) * (k2 > 0.0 ? 0.07 : 0.26) * honey; }
        c += paper * soft / 16.0 * uFill; float rim = pow(1.0 - abs(dot(flat_, eye)), 4.0); vec3 h = normalize(v + uSun);
          c += (uGold * 0.35 + uBoatLight * 0.05) * rim * paper + uBoatLight * pow(honey, vec3(way)) * wet * 0.5 *
          pow(max(dot(normalize(mat3(uBoat) * n), h), 0.0), 40.0); gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.scale.setScalar(length);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  stage.scene.add(mesh);
  /**
   * put the boat somewhere: place, up, bow = the way it points; light = the sun that reaches it, gold = the glow of the wave,
   * goldUp = how high the wave stands before it (rise per metre)
   */
  const put = ({ place, up, bow, light, gold, goldUp, fill = 1.6 }) => {
    uniforms.uFill.value = fill;
    const x = V().copy(bow).addScaledVector(up, -bow.dot(up)).normalize(),
      z = V().crossVectors(x, up);
    mesh.matrix
      .makeBasis(x, up, z)
      .scale(V(length, length, length))
      .setPosition(place);
    mesh.updateMatrixWorld(true);
    uniforms.uBoat.value.copy(mesh.matrix);
    uniforms.uShore.value.copy(mesh.matrix).invert();
    uniforms.uBoatLight.value.copy(light);
    uniforms.uGold.value.copy(gold);
    uniforms.uGoldUp.value = goldUp;
  };
  return { mesh, put, uniforms, rays, length };
}
