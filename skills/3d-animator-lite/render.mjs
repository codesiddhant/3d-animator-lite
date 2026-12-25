// render.mjs: draws a shot picture by picture in a Chrome without a window and joins the pictures with ffmpeg.
// Nothing plays in real time, so a heavy picture is never dropped: it only takes longer.
//
//   node render.mjs --stills [shot]             six pictures and one sheet of them, to look at
//   node render.mjs --stills=0,1.5,3 [shot]     these seconds
//   node render.mjs --video [shot]              the film. Stopped half way? The same line goes on where it was
//   node render.mjs --video --n=4 [shot]        a quick look: out/test.mp4, the film itself stays as it is
//
//   [shot] = a folder with a shot.js in it (default: examples/paper-boat). Everything lands in its folder out/.
// --size=1920x1080 --n=16 (sub-pictures: 4 = quick look, 16 = final) --for=100 (stop after 100 seconds, go on with the next call)
// --q="cam=2&wind=5" (the shot gets it as its second argument) --keep (keep the single pictures) --out=folder
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)),
  need = createRequire(import.meta.url),
  started = Date.now();
const args = {},
  words = [];
for (const a of process.argv.slice(2)) {
  const m = a.match(/^--([a-z]+)(?:=(.*))?$/);
  if (m) args[m[1]] = m[2] ?? true;
  else words.push(a);
}
const stop = (text) => {
  console.error(`\n${text}\n`);
  process.exit(1);
};
if (!args.stills && !args.video)
  stop('What shall I draw?\n  node render.mjs --stills     six pictures to look at\n  node render.mjs --video      the film');

// ---------------------------------------------------------------- is everything here?
let puppeteer, three;
try {
  puppeteer = (await import('puppeteer-core')).default;
  three = path.resolve(path.dirname(need.resolve('three')), '..');
} catch {
  stop(`Two packages are missing. Run this once:\n  cd "${HERE}" && npm install`);
}
const PLACES = {
  darwin: ['Google Chrome', 'Google Chrome for Testing', 'Chromium', 'Microsoft Edge', 'Brave Browser'].flatMap((n) =>
    ['/Applications', path.join(os.homedir(), 'Applications')].map((d) => `${d}/${n}.app/Contents/MacOS/${n}`),
  ),
  win32: [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .flatMap((d) =>
      ['Google/Chrome', 'Chromium', 'Microsoft/Edge'].map((n) =>
        path.join(d, n, 'Application', n.endsWith('Edge') ? 'msedge.exe' : 'chrome.exe'),
      ),
    ),
  linux: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].flatMap((n) => [
    `/usr/bin/${n}`,
    `/usr/local/bin/${n}`,
    `/snap/bin/${n}`,
  ]),
};
const own = () => {
  const d = path.join(HERE, 'chrome');
  return fs.existsSync(d)
    ? fs
        .readdirSync(d, { recursive: true })
        .map((f) => path.join(d, f))
        .filter((f) => /(^|[\\/])(chrome|chrome\.exe|Google Chrome for Testing)$/.test(f) && fs.statSync(f).isFile())
    : [];
};
const chrome = [process.env.CHROME_PATH, ...own(), ...(PLACES[process.platform] || PLACES.linux)].find(
  (f) => f && fs.existsSync(f),
);
if (!chrome)
  stop(
    `I need a Chrome to draw with and found none. Either install Google Chrome, or run this once:\n  cd "${HERE}" && npx @puppeteer/browsers install chrome@stable --path .\nIf yours lives somewhere else, set CHROME_PATH to it.`,
  );
const ffmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
if (args.video && !ffmpeg)
  stop(
    `I need ffmpeg to make the film out of the pictures. Install it once:\n  ${{ darwin: 'brew install ffmpeg', win32: 'winget install ffmpeg' }[process.platform] || 'sudo apt install ffmpeg'}`,
  );

let shot = path.resolve(words[0] || path.join(HERE, 'examples/paper-boat'));
if (fs.existsSync(shot) && fs.statSync(shot).isDirectory()) shot = path.join(shot, 'shot.js');
if (!fs.existsSync(shot)) stop(`There is no shot at ${shot}`);
const folder = path.dirname(shot),
  out = path.resolve(args.out || path.join(folder, 'out')),
  [W, H] = String(args.size || '1920x1080')
    .split('x')
    .map(Number),
  N = Number(args.n || 16);

// ---------------------------------------------------------------- the page Chrome opens, and a small server on this machine only
const PAGE = `
  <!doctype html><meta charset="utf-8"><title>3d-animator-lite</title><style>body{margin:0;background:#000}</style><canvas id="picture"
    width="${W}" height="${H}"></canvas>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/","lite/":"/engine/"}}</script>
<script type="module">
  import { openStage } from 'lite/engine.js'; const { default: build } = await import('/shot/${path.basename(shot)}');
  const canvas = document.getElementById('picture'), stage = openStage(canvas, ${W}, ${H}), shot = await build(stage,
    new URLSearchParams(location.search)), gl = stage.renderer.getContext();
  window.draw = async (t, n, name) => { stage.draw(shot, t, n); const dot = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); if (gl.isContextLost() || !dot[3]) return false;
    await fetch('/save?' + name, { method: 'POST', body: await new Promise((done) => canvas.toBlob(done, 'image/png')) });
      return true; };
  window.seconds = shot.seconds || 8; window.ready = true;
</script>`;
const KIND = {
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.html': 'text/html',
  },
  ROOTS = { three, engine: path.join(HERE, 'engine'), shot: folder };
const server = http.createServer((ask, answer) => {
  const url = new URL(ask.url, 'http://x'),
    [, root, ...rest] = decodeURIComponent(url.pathname).split('/');
  if (ask.method === 'POST') {
    const parts = [];
    ask
      .on('data', (b) => parts.push(b))
      .on('end', () => {
        fs.writeFileSync(path.join(out, decodeURIComponent(url.search.slice(1))), Buffer.concat(parts));
        answer.end();
      });
    return;
  }
  if (!root) {
    answer.writeHead(200, { 'Content-Type': 'text/html' });
    return answer.end(PAGE);
  }
  const file = ROOTS[root] && path.join(ROOTS[root], ...rest);
  if (!file || !file.startsWith(ROOTS[root]) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    answer.writeHead(404);
    return answer.end();
  }
  answer.writeHead(200, { 'Content-Type': KIND[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(answer);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

const card = { darwin: ['--use-angle=metal'], win32: ['--use-angle=d3d11'] }[process.platform] || [
  '--no-sandbox',
  '--use-gl=angle',
  '--enable-unsafe-swiftshader',
  ...(process.env.CHROME_FLAGS || '').split(' ').filter(Boolean),
];
const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  protocolTimeout: 900000,
  args: [
    '--hide-scrollbars',
    '--force-color-profile=srgb',
    '--ignore-gpu-blocklist',
    '--disable-domain-blocking-for-3d-apis',
    ...card,
  ],
});
const page = await browser.newPage();
let broken = '';
const told = new Set();
page.on('console', (m) => {
  const text = m.text();
  if (!['error', 'warn', 'warning'].includes(m.type()) || /404|favicon/.test(text)) return;
  if (/Shader Error/.test(text)) {
    const lines = text.split('\n').map((l) => l.trim()),
      wrong = lines.filter((l) => /^ERROR/.test(l)).slice(0, 4),
      at = wrong[0]?.match(/0:(\d+)/)?.[1];
    broken ||= `A shader has a mistake:\n${wrong.join('\n')}\n${lines
      .filter((l) => new RegExp(`^>? ?${at}:`).test(l))
      .join('\n')
      .slice(0, 900)}`;
  } else if (!told.has(text) && told.size < 12) {
    told.add(text);
    console.log('[page]', text.slice(0, 600));
  }
});
page.on('pageerror', (e) => {
  broken ||= e.stack || e.message;
});
page.on('response', (r) => {
  if (r.status() >= 400 && !/favicon/.test(r.url())) console.log('[missing]', r.url());
});
const close = async (code = 0) => {
  server.closeAllConnections();
  server.close();
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 5000))]);
  browser.process()?.kill('SIGKILL');
  process.exit(code);
};
const open = async () => {
  await page.goto(`http://127.0.0.1:${server.address().port}/?${args.q || ''}`);
  while (!(await page.evaluate(() => window.ready === true))) {
    if (broken) {
      console.error(`\nThe shot does not run:\n${broken}\n`);
      await close(1);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
};
await open();
const graphics = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2'),
    x = gl?.getExtension('WEBGL_debug_renderer_info');
  return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '';
});
if (/swiftshader|llvmpipe|software/i.test(graphics))
  console.log('No graphics card here: it works, but slowly. Look at it with --n=4 --size=960x540 first.');
/**
 * One picture. A graphics card that was taken away gives nothing: then the page is opened again and the picture drawn once more.
 */
const draw = async (t, name) => {
  for (let i = 0; i < 3; i++) {
    const ok = await page.evaluate((a, b, c) => window.draw(a, b, c), t, N, name);
    if (broken) {
      console.error(`\nThe shot broke at ${t.toFixed(2)} s:\n${broken}\n`);
      await close(1);
    }
    if (ok) return;
    await open();
  }
  console.error(`The graphics card gave up at ${t.toFixed(2)} s. Try --n=8 or a smaller --size.`);
  await close(1);
};

// ---------------------------------------------------------------- draw
const seconds = await page.evaluate(() => window.seconds);
fs.mkdirSync(out, { recursive: true });
if (args.stills) {
  const times = args.stills === true ? Array.from({ length: 6 }, (_, i) => (i * seconds) / 6) : args.stills.split(',').map(Number),
    names = times.map((t) => `still_${t.toFixed(2).padStart(5, '0')}.png`);
  for (const [i, t] of times.entries()) {
    const t0 = Date.now();
    await draw(t, names[i]);
    console.log(`${path.join(out, names[i])}   ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  const cols = Math.ceil(Math.sqrt(times.length * 0.7)),
    sheet = path.join(out, 'sheet.jpg');
  if (
    ffmpeg &&
    times.length > 1 &&
    spawnSync('ffmpeg', [
      '-y',
      '-v',
      'error',
      ...names.flatMap((n) => ['-i', path.join(out, n)]),
      '-filter_complex',
      `${names.map((_, i) => `[${i}]scale=640:-2[s${i}]`).join(';')};${names.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${names.length}:fill=black:layout=${names.map((_, i) => `${(i % cols) * 640}_${Math.floor(i / cols) * Math.round((640 * H) / W / 2) * 2}`).join('|')}`,
      '-frames:v',
      '1',
      '-q:v',
      '2',
      sheet,
    ]).status === 0
  )
    console.log(sheet);
} else {
  // Finished pictures stay in out/frames until the film is joined. They belong to exactly this code and size: a change starts
  // again.
  const code = ['engine', '.'].flatMap((d) =>
      fs
        .readdirSync(d === '.' ? folder : path.join(HERE, d))
        .filter((f) => f.endsWith('.js'))
        .map((f) => fs.readFileSync(path.join(d === '.' ? folder : path.join(HERE, d), f))),
    ),
    mark = createHash('sha1').update(Buffer.concat(code)).update(`${W}x${H} ${N}`).digest('hex');
  const frames = path.join(out, 'frames'),
    total = Math.round(seconds * 30),
    note = path.join(frames, 'mark.txt');
  if (!fs.existsSync(note) || fs.readFileSync(note, 'utf8') !== mark) {
    fs.rmSync(frames, { recursive: true, force: true });
    fs.mkdirSync(frames, { recursive: true });
    fs.writeFileSync(note, mark);
  }
  const name = (i) => `frames/${String(i).padStart(5, '0')}.png`,
    todo = Array.from({ length: total }, (_, i) => i).filter((i) => !fs.existsSync(path.join(out, name(i))));
  if (todo.length < total) console.log(`${total - todo.length} of ${total} pictures are there already`);
  const t0 = Date.now();
  for (const [j, i] of todo.entries()) {
    await draw(i / 30, name(i));
    const each = (Date.now() - t0) / (j + 1);
    if (j === 0 || j % 20 === 19)
      console.log(`picture ${i + 1} of ${total}, about ${Math.ceil((each * (todo.length - j - 1)) / 60000)} min left`);
    if (args.for && j < todo.length - 1 && (Date.now() - started + each) / 1000 > Number(args.for)) {
      console.log(`${todo.length - j - 1} pictures left. Run the same line again to go on.`);
      await close(0);
    }
  }
  const film = path.join(out, N < 16 ? 'test.mp4' : 'film.mp4'),
    join = spawnSync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-framerate',
      '30',
      '-i',
      path.join(frames, '%05d.png'),
      '-vf',
      'scale=out_color_matrix=bt709:out_range=tv',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-colorspace',
      'bt709',
      '-movflags',
      '+faststart',
      film,
    ]);
  if (join.status !== 0) {
    console.error(`ffmpeg could not join the pictures:\n${join.stderr}`);
    await close(1);
  }
  if (!args.keep) fs.rmSync(frames, { recursive: true, force: true });
  console.log(`${film}   ${seconds} s, ${W} x ${H}, ${(fs.statSync(film).size / 1e6).toFixed(1)} MB`);
}
await close(0);
