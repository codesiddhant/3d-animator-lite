// get.js: the way to the free skill: name, email and WhatsApp number, then GitHub. And the price of Pro in the visitor's own money.
// The page also stands on www.siddhantgour.com; there the server writes the facts into the page (window.LITE), here we ask for them. Without scripts every button is a plain link to GitHub.
const HOME = 'https://www.siddhantgour.com', OURS = location.origin !== 'https://codesiddhant.github.io', API = OURS ? '' : HOME, REPO = 'https://github.com/codesiddhant/3d-animator-lite';
const DIAL = {"IN":"91","US":"1","GB":"44","AE":"971","SG":"65","AU":"61","CA":"1","DE":"49","FR":"33","NL":"31","SA":"966","QA":"974","KW":"965","OM":"968","BH":"973","AF":"93","AL":"355","DZ":"213","AD":"376","AO":"244","AG":"1268","AR":"54","AM":"374","AT":"43","AZ":"994","BS":"1242","BD":"880","BB":"1246","BY":"375","BE":"32","BZ":"501","BJ":"229","BT":"975","BO":"591","BA":"387","BW":"267","BR":"55","BN":"673","BG":"359","BF":"226","BI":"257","CV":"238","KH":"855","CM":"237","CF":"236","TD":"235","CL":"56","CN":"86","CO":"57","KM":"269","CG":"242","CD":"243","CR":"506","CI":"225","HR":"385","CU":"53","CY":"357","CZ":"420","DK":"45","DJ":"253","DM":"1767","DO":"1809","EC":"593","EG":"20","SV":"503","GQ":"240","ER":"291","EE":"372","SZ":"268","ET":"251","FJ":"679","FI":"358","GA":"241","GM":"220","GE":"995","GH":"233","GR":"30","GD":"1473","GT":"502","GN":"224","GW":"245","GY":"592","HT":"509","HN":"504","HU":"36","IS":"354","ID":"62","IR":"98","IQ":"964","IE":"353","IL":"972","IT":"39","JM":"1876","JP":"81","JO":"962","KZ":"7","KE":"254","KI":"686","KP":"850","KR":"82","KG":"996","LA":"856","LV":"371","LB":"961","LS":"266","LR":"231","LY":"218","LI":"423","LT":"370","LU":"352","MG":"261","MW":"265","MY":"60","MV":"960","ML":"223","MT":"356","MH":"692","MR":"222","MU":"230","MX":"52","FM":"691","MD":"373","MC":"377","MN":"976","ME":"382","MA":"212","MZ":"258","MM":"95","NA":"264","NR":"674","NP":"977","NZ":"64","NI":"505","NE":"227","NG":"234","MK":"389","NO":"47","PK":"92","PW":"680","PS":"970","PA":"507","PG":"675","PY":"595","PE":"51","PH":"63","PL":"48","PT":"351","RO":"40","RU":"7","RW":"250","KN":"1869","LC":"1758","VC":"1784","WS":"685","SM":"378","ST":"239","SN":"221","RS":"381","SC":"248","SL":"232","SK":"421","SI":"386","SB":"677","SO":"252","ZA":"27","SS":"211","ES":"34","LK":"94","SD":"249","SR":"597","SE":"46","CH":"41","SY":"963","TW":"886","TJ":"992","TZ":"255","TH":"66","TL":"670","TG":"228","TO":"676","TT":"1868","TN":"216","TR":"90","TM":"993","TV":"688","UG":"256","UA":"380","UY":"598","UZ":"998","VU":"678","VA":"379","VE":"58","VN":"84","YE":"967","ZM":"260","ZW":"263"};
const WORDS = "With the free skill you agree that I write to you by email or WhatsApp about 3D Animator: new versions and offers. Say stop, and it stops.", ASK = "Write to me by email or WhatsApp about 3D Animator: new versions and offers.";
let facts = { price: '', cc: '', ask: true };
const show = (f) => { facts = { ...facts, ...f }; if (facts.price) document.querySelectorAll('[data-price]').forEach((e) => (e.textContent = facts.price)); document.querySelectorAll('[data-pro]').forEach((e) => (e.textContent = facts.price ? `${e.dataset.pro}, ${facts.price}` : e.dataset.pro)); };
if (window.LITE) show(window.LITE); else fetch(`${API}/api/lite`).then((r) => r.json()).then(show).catch(() => {});

// how many people come, and from where: only on our own site, with the same words as its privacy page
if (OURS && window.LITE && !navigator.webdriver) {
  const nav = performance.getEntriesByType('navigation')[0], q = new URLSearchParams(location.search), tags = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) if (q.get(k)) tags[k] = q.get(k).slice(0, 200);
  if (!nav || (nav.type !== 'reload' && nav.type !== 'back_forward')) fetch('/api/from', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true, body: JSON.stringify({ k: 'in', p: location.pathname, r: document.referrer.slice(0, 600), q: tags, i: [...q.keys()].filter((k) => ['igsh', 'igshid', 'fbclid', 'gclid', 'gbraid', 'wbraid', 'twclid', 'li_fat_id'].includes(k)) }) }).catch(() => {});
}

const known = () => { try { return localStorage.getItem('lite') === '1'; } catch { return false; } };
let box;
function open() {
  if (!box) build();
  const cc = facts.cc || (() => { try { return new Intl.Locale(navigator.language).maximize().region; } catch { return ''; } })();
  if (DIAL[cc] && !box.dataset.set) { box.querySelector('select').value = cc; box.dataset.set = '1'; }
  box.querySelector('.ask').hidden = !facts.ask; box.querySelector('.words').hidden = facts.ask;
  box.showModal(); if (matchMedia('(hover: hover)').matches) box.querySelector('[name=name]').focus();
}
function build() {
  let name = (c) => c; try { const d = new Intl.DisplayNames(['en'], { type: 'region' }); name = (c) => d.of(c) || c; } catch { /* the code is enough */ }
  const list = Object.keys(DIAL), first = list.slice(0, 15), rest = list.slice(15).sort((a, b) => name(a).localeCompare(name(b)));
  box = document.createElement('dialog'); box.id = 'get'; box.setAttribute('aria-labelledby', 'get-h');
  box.innerHTML = `<form novalidate><button type="button" class="x" aria-label="Close">&times;</button><h2 id="get-h">3D Animator Lite, free</h2><p>Three fields, then you are on GitHub.</p>
    <label>Name<input name="name" type="text" autocomplete="name" maxlength="80"><small role="alert"></small></label>
    <label>Email<input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" maxlength="120"><small role="alert"></small></label>
    <label>WhatsApp number<span class="tel"><select name="country" aria-label="Country code"></select><input name="number" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="24"></span><small role="alert"></small></label>
    <label class="ask"><input type="checkbox" name="offers"><span></span></label>
    <button class="btn hot" type="submit">Get it on GitHub</button><p class="fail" role="alert"></p>
    <p class="words"></p><p class="more"><a href="${HOME}/privacy" target="_blank" rel="noopener">Privacy policy</a></p></form>`;
  const sel = box.querySelector('select'); for (const c of [...first, ...rest]) sel.add(new Option(`+${DIAL[c]} ${name(c)}`, c)); sel.value = 'IN';
  box.querySelector('.words').textContent = WORDS; box.querySelector('.ask span').textContent = ASK;
  box.querySelector('.x').addEventListener('click', () => box.close()); box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  box.querySelector('form').addEventListener('submit', send); document.body.append(box);
  box.addEventListener('input', (e) => { const l = e.target.closest('label'); if (l?.querySelector('small')) { l.querySelector('small').textContent = ''; e.target.removeAttribute('aria-invalid'); } });
}
/** the same checks as on the server: only the form of what was typed */
function check(f) {
  const dial = DIAL[f.country.value]; let n = f.number.value.replace(/[^\d+]/g, '');
  if (n.startsWith('+')) n = n.slice(1).startsWith(dial) ? n.slice(1 + dial.length) : n.slice(1); else if (dial === '91' && n.length === 12 && n.startsWith('91')) n = n.slice(2); n = n.replace(/^0+/, '');
  return { name: f.name.value.trim().length < 2 ? 'Write your name.' : '', email: /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(f.email.value.trim()) ? '' : 'Write an email like name@example.com.',
    number: (dial === '91' ? /^[6-9]\d{9}$/ : /^\d{7,15}$/).test(n) ? '' : dial === '91' ? 'An Indian number has 10 digits and starts with 6, 7, 8 or 9.' : 'Write your number, 7 to 15 digits.' };
}
async function send(e) {
  e.preventDefault(); const form = e.currentTarget, f = { name: form.elements.namedItem('name'), email: form.elements.namedItem('email'), number: form.elements.namedItem('number'), country: form.elements.namedItem('country') }, go = form.querySelector('.btn'), fail = form.querySelector('.fail');
  const mark = (bad) => { let first; for (const k of ['name', 'email', 'number']) { const t = bad[k] || ''; f[k].closest('label').querySelector('small').textContent = t; f[k].toggleAttribute('aria-invalid', !!t); if (t && !first) first = f[k]; } first?.focus(); return first; };
  fail.textContent = ''; if (mark(check(f)) || go.disabled) return;
  go.disabled = true; go.textContent = 'Opening GitHub';
  try {
    const r = await fetch(`${API}/api/leads`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ page: '3d-animator-lite', name: f.name.value, email: f.email.value, dial: DIAL[f.country.value], number: f.number.value, offers: form.elements.namedItem('offers').checked }) }), d = await r.json().catch(() => ({}));
    if (r.ok) { try { localStorage.setItem('lite', '1'); } catch { /* private window */ } location.href = REPO; setTimeout(() => { go.disabled = false; go.textContent = 'Get it on GitHub'; }, 4000); return; }
    if (d.errors) mark(d.errors); else fail.textContent = d.error || 'That did not go through. Please try again.';
  } catch { fail.innerHTML = `That did not go through. <a href="${REPO}">Open GitHub anyway</a>`; }
  go.disabled = false; go.textContent = 'Get it on GitHub';
}
document.querySelectorAll('[data-get]').forEach((a) => a.addEventListener('click', (e) => { if (known() || e.metaKey || e.ctrlKey || typeof HTMLDialogElement === 'undefined') return; e.preventDefault(); open(); }));
if (location.hash === '#get') open();
