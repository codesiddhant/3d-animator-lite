// live.js: the examples of 3D Animator Lite, computed live in the browser. Nothing here is a video.
// Drag = time stops and you fly round the moment. Let go = the film goes on. The bar = any second you like, because a picture is a pure function of time.
import { openStage, V, clamp } from 'lite/engine.js';

const SCENES = {
  'paper-boat': { name: 'The wave', seconds: 8, way: 'orbit', video: 'media/lite-boat.mp4', start: 1.9 },
  lanterns: { name: 'The lanterns', seconds: 8, way: 'look', video: 'media/lite-lanterns.mp4', start: 1.0 },
  lighthouse: { name: 'The storm', seconds: 8, way: 'look', video: 'media/lite-lighthouse.mp4', start: 2.2 },
};
const box = document.getElementById('live'),
  film = document.getElementById('fallback'),
  bar = document.getElementById('time'),
  clock = document.getElementById('clock'),
  note = document.getElementById('note'),
  photo = document.getElementById('photo'),
  still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let canvas,
  stage,
  shot,
  which = 'lanterns',
  t = 0,
  speed = still ? 0 : 1,
  goal = speed,
  yaw = 0,
  pitch = 0,
  zoom = 1,
  held = false,
  seen = true,
  token = 0,
  size = [960, 540];

/** the director's camera, turned by what the visitor's hand does */
function turned(base, way) {
  return (s) => {
    const v = { ...base(s) };
    if (way === 'orbit' && innerWidth > 900) {
      // the words stand at the left: the boat goes to the right, and a little higher
      const d = v.look.clone().sub(v.eye);
      d.applyAxisAngle(V().crossVectors(d, V(0, 1, 0)).normalize(), -0.1).applyAxisAngle(V(0, 1, 0), 0.24);
      v.look = v.eye.clone().add(d);
    }
    if (Math.abs(yaw) + Math.abs(pitch) + Math.abs(zoom - 1) < 1e-4) return { ...v, blur: 0 };
    const up = V(0, 1, 0);
    if (way === 'look') {
      const d = v.look.clone().sub(v.eye),
        side = V().crossVectors(d, up).normalize();
      d.applyAxisAngle(side, -pitch * 0.8).applyAxisAngle(up, yaw);
      return { ...v, look: v.eye.clone().add(d), fov: clamp((v.fov || 40) / zoom, 12, 75), blur: 0 };
    }
    const f = (v.focus || v.look).clone(),
      e = v.eye.clone().sub(f),
      l = v.look.clone().sub(f),
      side = V().crossVectors(e, up).normalize();
    for (const a of [e, l]) a.applyAxisAngle(side, pitch).applyAxisAngle(up, yaw);
    e.multiplyScalar(1 / zoom);
    const eye = f.clone().add(e),
      sea = shot.drop ? shot.drop(eye.x, eye.z, s).y + 0.22 : 0.3;
    if (eye.y < sea) eye.y = sea;
    return { ...v, eye, look: f.clone().add(l), focus: f, blur: 0 };
  };
}
const say = (text) => {
  note.textContent = text;
  note.classList.toggle('on', !!text);
};
const pixel = new Uint8Array(4);
const one = (s, seconds, n = 1) => {
  stage.draw(shot, seconds, n);
  const gl = stage.renderer.getContext();
  if (s) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // wait for the graphics card: only while measuring
  return !gl.isContextLost();
};
const close = () => {
  if (!stage) return;
  stage.renderer.dispose();
  stage.renderer.forceContextLoss();
  canvas.remove();
  stage = shot = null;
};
const showFilm = () => {
  close();
  film.src = SCENES[which].video;
  film.hidden = false;
  film.play().catch(() => {});
  box.classList.add('film');
  const [h, q] = [box.querySelector('.say h1'), box.querySelector('.say p')];
  h.textContent = 'This was made with code.';
  q.textContent = 'This is the finished film. On a computer with a graphics card this page draws it live: you drag, time stops, and you fly around the moment. One sentence to a coding agent made it.';
  say('');
};

async function open(name, w = size[0]) {
  const mine = ++token,
    S = SCENES[name];
  which = name;
  document.querySelectorAll('[data-scene]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.scene === name));
  film.hidden = true;
  box.classList.remove('film');
  say(name === 'lighthouse' ? 'Building a lighthouse out of numbers ...' : 'Computing the sky ...');
  await new Promise((r) => setTimeout(r, 60));
  if (mine !== token) return;
  close();
  try {
    const r = box.getBoundingClientRect(),
      W = Math.round(w / 2) * 2,
      // a phone held upright gets the middle of a wider picture: the sea is only as wide as the film needs it
      wide = Math.max(1.45, r.width / r.height),
      H = Math.round(w / wide / 2) * 2,
      c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) throw new Error('no WebGL 2');
    // a computer that draws 3D with its processor would need seconds for one picture: it gets the film at once
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) throw new Error('no graphics card');
    canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute('aria-hidden', 'true');
    box.prepend(canvas);
    stage = openStage(canvas, W, H);
    const { default: build } = await import(`lite/${name}/shot.js`);
    shot = await build(stage, new URLSearchParams());
    if (mine !== token) return;
    shot.camera = turned(shot.camera.bind(shot), S.way);
    t = S.start;
    yaw = pitch = 0;
    zoom = 1;
    // measure this machine, then take the size it can hold
    const b0 = performance.now();
    for (let i = 0; i < 6; i++) {
      one(true, t + i * 0.1);
      if (performance.now() - b0 > 9000) return showFilm();
    }
    const a = performance.now();
    for (let i = 0; i < 6; i++) one(true, t + i * 0.2);
    const ms = (performance.now() - a) / 6;
    if (ms > 70 && W <= 560) return showFilm();
    const want = ms > 30 ? Math.max(480, Math.round((W * Math.sqrt(20 / ms)) / 40) * 40) : ms < 11 && W < 1300 ? Math.min(1680, Math.round((W * Math.sqrt(13.5 / ms)) / 40) * 40) : W;
    if (Math.abs(want - W) > 120 && w === size[0]) {
      size = [want];
      return open(name, want);
    }
    box.dataset.ready = '1';
    box.dataset.ms = ms.toFixed(1);
    box.dataset.width = W;
    say('');
  } catch (e) {
    console.warn('live 3D is not possible here:', e.message);
    showFilm();
  }
}

let last = performance.now(),
  there = '',
  calm = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot || !seen || document.hidden) return;
  speed += (goal - speed) * Math.min(1, dt * 9);
  if (Math.abs(speed) < 0.004 && goal === 0) speed = 0;
  t = (((t + dt * speed) % 8) + 8) % 8;
  if (!held && goal > 0) {
    const k = Math.exp(-dt * 0.9); // the director takes the camera back, slowly
    yaw *= k;
    pitch *= k;
    zoom = 1 + (zoom - 1) * k;
  }
  if (document.activeElement !== bar || !bar.matches(':active')) bar.value = t;
  bar.style.setProperty('--k', `${(t / 8) * 100}%`);
  clock.textContent = `${t.toFixed(2)} s`;
  // time stands still and the hand too: now there is time for sixteen drawings in one, as in the film
  const here = `${t} ${yaw} ${pitch} ${zoom}`;
  if (here === there) {
    if (calm === 9) one(false, t, 16);
    if (++calm > 9) return;
  } else calm = 0;
  there = here;
  if (calm < 9) one(false, t);
}

// ---- the hand
let x0 = 0,
  y0 = 0,
  far = 0;
const points = new Map();
box.addEventListener('pointerdown', (e) => {
  if (e.target.closest('a,button,input,.panel')) return;
  points.set(e.pointerId, [e.clientX, e.clientY]);
  if (points.size === 1) {
    [x0, y0] = [e.clientX, e.clientY];
    held = true;
    goal = 0;
    box.classList.add('held');
  }
  box.setPointerCapture(e.pointerId);
});
box.addEventListener('pointermove', (e) => {
  if (!points.has(e.pointerId)) return;
  points.set(e.pointerId, [e.clientX, e.clientY]);
  if (points.size === 2) {
    const [a, b] = [...points.values()],
      d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (far) zoom = clamp((zoom * d) / far, 0.35, 3);
    far = d;
    return;
  }
  const way = SCENES[which].way === 'orbit' ? 1 : -1;
  yaw -= ((e.clientX - x0) / box.clientWidth) * 3.4 * way;
  pitch = clamp(pitch + ((e.clientY - y0) / box.clientHeight) * 2.0, -0.9, 0.9);
  [x0, y0] = [e.clientX, e.clientY];
});
const letGo = (e) => {
  points.delete(e.pointerId);
  far = 0;
  if (!points.size && held) {
    held = false;
    goal = playing ? 1 : 0;
    box.classList.remove('held');
  }
};
box.addEventListener('pointerup', letGo);
box.addEventListener('pointercancel', letGo);
let playing = !still;
const play = document.getElementById('play');
const setPlay = (v) => {
  playing = v;
  goal = v ? 1 : 0;
  play.textContent = v ? 'Stop time' : 'Let it run';
  play.setAttribute('aria-pressed', !v);
};
play.addEventListener('click', () => setPlay(!playing));
bar.addEventListener('input', () => {
  t = +bar.value;
  speed = 0;
  setPlay(false);
});
document.querySelectorAll('[data-scene]').forEach((b) => b.addEventListener('click', () => open(b.dataset.scene)));

// ---- a photo of this very moment: sixteen sub-pictures, 1920 x 1080
photo.addEventListener('click', async () => {
  if (!shot) return;
  photo.disabled = true;
  const old = photo.textContent;
  photo.textContent = 'Drawing 16 pictures into one ...';
  await new Promise((r) => setTimeout(r, 50));
  const c = document.createElement('canvas');
  c.width = 1920;
  c.height = 1080;
  try {
    const s = openStage(c, 1920, 1080),
      { default: build } = await import(`lite/${which}/shot.js`),
      p = await build(s, new URLSearchParams()),
      keep = shot;
    shot = p;
    const own = p.camera.bind(p),
      cam = turned(own, SCENES[which].way);
    p.camera = (q) => ({ ...cam(q), blur: own(q).blur });
    s.draw(p, t, 16);
    shot = keep;
    const o = document.createElement('canvas');
    o.width = 1920;
    o.height = 1080;
    const g = o.getContext('2d');
    g.drawImage(c, 0, 0);
    g.font = '800 26px "Inter Tight", sans-serif';
    g.fillStyle = 'rgba(255,255,255,.78)';
    g.fillText('Made with 3D Animator Lite', 40, 1040);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await new Promise((r) => o.toBlob(r, 'image/png')));
    a.download = `3d-animator-lite_${which}_${t.toFixed(2)}s.png`;
    a.click();
    s.renderer.dispose();
    s.renderer.forceContextLoss();
  } finally {
    photo.disabled = false;
    photo.textContent = old;
  }
});

new IntersectionObserver(([e]) => (seen = e.isIntersecting), { threshold: 0.05 }).observe(box);
let again;
addEventListener('resize', () => {
  clearTimeout(again);
  again = setTimeout(() => {
    if (!stage) return;
    const r = box.getBoundingClientRect();
    if (Math.abs(Math.max(1.45, r.width / r.height) - stage.W / stage.H) > 0.08) open(which);
  }, 400);
});
size = [innerWidth < 760 ? 800 : 960];
setPlay(playing);
open(which);
requestAnimationFrame(loop);
