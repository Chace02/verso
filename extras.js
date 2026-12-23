/* extras.js: reading timer and streak, share images, barcode scanner, mood picker, release countdowns */

/* ---------- Dates ---------- */
const dayStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const noon = s => new Date(s + 'T12:00');
const daysTo = s => Math.round((noon(s) - noon(today())) / DAY);
const shift = (s, n) => { const d = noon(s); d.setDate(d.getDate() + n); return dayStr(d); };
const pretty = (s, y) => noon(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y ? { year: 'numeric' } : {}) });
const hm = m => m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '');
const waiting = b => !!b.release && daysTo(b.release) > 0; // not published yet

/* ---------- Timer, streak and pace ---------- */
function markDay() { const t = today(); if (!D.days.includes(t)) D.days.push(t); }
function streaks() {
  const have = new Set(D.days); let now = 0, best = 0, d = have.has(today()) ? today() : shift(today(), -1);
  while (have.has(d)) { now++; d = shift(d, -1); }
  for (const s of have) if (!have.has(shift(s, -1))) { let n = 1, e = s; while (have.has(e = shift(e, 1))) n++; best = Math.max(best, n); }
  return { now, best };
}
// How long is left in a book, worked out from timed sessions
function forecast(id, b) {
  if (AUDIO.test(b.source) && b.len) return b.progress ? hm(Math.max(1, b.len - curPos(b))) + ' left.' : '';
  const L = D.log.filter(x => x.id === id && x.q > x.p); if (!L.length || b.progress >= 100) return '';
  const got = L.reduce((a, x) => a + x.q - x.p, 0), min = L.reduce((a, x) => a + x.m, 0), left = 100 - b.progress; if (got < 3 || !min) return '';
  const span = 1 - daysTo(L.map(x => x.d).sort()[0]), out = ['About ' + hm(Math.max(1, Math.round(left * min / got / 5) * 5 || 5)) + ' left'];
  if (span >= 2) out.push('done around ' + pretty(shift(today(), Math.ceil(left / (got / span)))));
  return out.join(', ') + '.';
}
const clockText = () => { const s = Math.max(0, Math.floor((Date.now() - D.session.start) / 1000)); return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const tick = () => { if (D.session) for (const c of document.querySelectorAll('.clock')) c.textContent = clockText(); };
setInterval(tick, 1000);

function startTimer(id) { if (D.session && D.session.id !== id) return toast('A timer is already running. Stop that one first.'); D.session = { id, start: Date.now() }; store(); draw(); }
function stopTimer() {
  const s = D.session, b = s && D.books[s.id]; if (!b) { D.session = null; store(); return draw(); }
  const mins = Math.max(1, Math.round((Date.now() - s.start) / 6e4));
  sheet(`<form id="tm" class="step"><h2>${hm(mins)} of reading</h2>${mins > 240 ? '<p>That’s a long one. If you forgot to stop the timer, fix the minutes below.</p>' : ''}
  <label>Minutes<input id="tm-m" inputmode="numeric" maxlength="4" value="${mins}"></label>${whereBox(b)}
  <div class="row"><button class="go">Save session</button><button type="button" id="tm-x">Throw it away</button></div><button type="button" class="link" data-do="close">Keep the timer running</button></form>`);
  const where = wireWhere(b); if (AUDIO.test(b.source)) $('w-readl').style.display = 'none'; // the timer already knows
  $('tm-x').onclick = () => { D.session = null; store(); $('sheet').close(); draw(); };
  $('tm').onsubmit = e => {
    e.preventDefault(); const m = Math.min(1440, Math.max(1, parseInt($('tm-m').value) || mins)), w = where();
    D.log.push({ id: s.id, t: s.start, d: today(), m, p: b.progress, q: w.patch.progress }); D.session = null; $('sheet').close(); saveWhere(s.id, AUDIO.test(b.source) ? { ...w, heard: m } : w);
  };
}

/* ---------- Pages and percent ---------- */
const AUDIO = /audible|spotify/i;
const pctOf = (page, pages) => !pages ? 0 : page >= pages ? 100 : Math.min(99, Math.round(page / pages * 100)); // 100 only on the last page
const curPos = b => b.pos || Math.round(b.progress * b.len / 100); // minutes into an audiobook
const curPage = b => b.page || Math.round(b.progress * b.pages / 100);
const readingNow = () => all().filter(([, b]) => b.status === 'reading').sort((a, b) => b[1].touched - a[1].touched);
function progLine(b) {
  const p = curPage(b), t = AUDIO.test(b.source) ? b.len ? `${hm(curPos(b))} of ${hm(b.len)}` : '' : b.pages ? `Page ${p} of ${b.pages}` : p ? 'Page ' + p + '. Add the page count to see your percent.' : '';
  const known = b.progress > 0 || !(p || b.pos) || (AUDIO.test(b.source) ? b.len : b.pages); // without a total, a percent would only say 0
  return `<div class="prog"><div class="bar" aria-hidden="true"><i style="width:${b.progress}%"></i></div><p><span>${t}</span>${known ? `<b>${b.progress}%</b>` : ""}</p></div>`;
}
// The "where are you now" fields, shared by the timer and Update progress
function whereBox(b) {
  const au = AUDIO.test(b.source), pct = b.pct ?? false, at = curPos(b);
  return `<div class="two seg" role="group" aria-label="Count by"><button type="button" data-u="page" aria-pressed="${!pct}">${au ? 'Time' : 'Pages'}</button><button type="button" data-u="pct" aria-pressed="${pct}">Percent</button></div>
  <div class="two" id="w-pages"><label>Page you’re on<input id="w-page" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="${curPage(b)}"></label><label>Pages in the book<input id="w-total" inputmode="numeric" maxlength="5" autocomplete="off" value="${b.pages || ''}" placeholder="Not set"></label></div>
  <div class="two" id="w-times"><fieldset><legend>Where you are</legend><input id="w-h" inputmode="numeric" maxlength="3" aria-label="Hours in" placeholder="${Math.floor(at / 60)}"><span>h</span><input id="w-m" inputmode="numeric" maxlength="2" aria-label="Minutes in" placeholder="${at % 60}"><span>m</span></fieldset><fieldset><legend>Full length</legend><input id="w-lh" inputmode="numeric" maxlength="3" aria-label="Length, hours" value="${b.len ? Math.floor(b.len / 60) : ''}"><span>h</span><input id="w-lm" inputmode="numeric" maxlength="2" aria-label="Length, minutes" value="${b.len ? b.len % 60 : ''}"><span>m</span></fieldset></div>
  <label id="w-pcts"><span>Percent done</span><input id="w-pct" type="range" min="0" max="100" value="${b.progress}"></label>
  <label id="w-readl">${au ? 'Minutes you just listened' : 'Pages you read'}<input id="w-read" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0"></label>
  <div id="w-out" aria-live="polite"></div>`;
}
function wireWhere(b) {
  const n = id => { const v = parseInt($(id).value); return v >= 0 ? v : null; }, was = curPage(b), au = AUDIO.test(b.source), at = curPos(b);
  let pct = b.pct ?? false, typed = false; // typed: "pages you read" was filled in by hand
  const now = () => {
    if (au) {
      const len = n('w-lh') == null && n('w-lm') == null ? 0 : Math.min(30000, (n('w-lh') || 0) * 60 + (n('w-lm') || 0)), said = n('w-h') != null || n('w-m') != null; let pos, progress;
      if (pct) { progress = +$('w-pct').value; pos = progress === b.progress ? at : Math.round(progress * len / 100); } else { pos = said ? (n('w-h') || 0) * 60 + (n('w-m') || 0) : at; if (len) pos = Math.min(pos, len); progress = !len || (pos === at && len === b.len) ? b.progress : pctOf(pos, len); }
      return { patch: { pos, len, progress, pct }, read: 0, heard: typed ? n('w-read') || 0 : pos - at };
    }
    const pages = Math.min(20000, n('w-total') ?? b.pages); let page, progress;
    if (pct) { progress = +$('w-pct').value; page = progress === b.progress ? was : Math.round(progress * pages / 100); }
    else { page = n('w-page') ?? (typed ? was + (n('w-read') || 0) : was); if (pages) page = Math.min(page, pages); progress = !pages || (page === was && pages === b.pages) ? b.progress : pctOf(page, pages); }
    return { patch: { page, pages, progress, pct }, read: typed ? n('w-read') || 0 : page - was };
  };
  const show = () => {
    const w = now(); $('w-pages').hidden = pct || au; $('w-times').hidden = pct || !au; $('w-pcts').hidden = !pct; $('w-readl').hidden = au ? pct && !w.patch.len : pct && !w.patch.pages; const got = au ? w.heard : w.read;
    if (!typed) $('w-read').value = got > 0 ? got : ''; $('w-out').innerHTML = progLine({ ...b, ...w.patch });
    $('sb').querySelectorAll('[data-u]').forEach(x => x.setAttribute('aria-pressed', (x.dataset.u === 'pct') === pct));
  };
  $('sb').querySelectorAll('[data-u]').forEach(x => x.onclick = () => { pct = x.dataset.u === 'pct'; show(); });
  $('w-h').oninput = $('w-m').oninput = $('w-lh').oninput = $('w-lm').oninput = $('w-page').oninput = $('w-total').oninput = $('w-pct').oninput = show; $('w-read').oninput = () => { typed = $('w-read').value.trim() !== ''; show(); };
  show(); return now;
}
function saveWhere(id, w) {
  D.daily[today()] = Math.max(0, (D.daily[today()] || 0) + w.read); if (!D.daily[today()]) delete D.daily[today()];
  if (w.heard) { D.heard[today()] = Math.max(0, (D.heard[today()] || 0) + w.heard); if (!D.heard[today()]) delete D.heard[today()]; }
  markDay(); if (w.patch.progress >= 100) return finish(id, w.patch);
  save(id, w.patch);
  if (cur === id) fill();
  const n = streaks().now, p = D.daily[today()], h = D.heard[today()]; toast('Saved.' + (w.heard && h ? ' ' + hm(h) + ' of listening today.' : p ? ' ' + plural(p, 'page') + ' today.' : '') + (n > 1 ? ' ' + n + ' days in a row.' : ''));
}
function logSheet(id) {
  const b = D.books[id];
  sheet(`<form id="lg" class="step"><h2>${esc(b.title)}</h2>${whereBox(b)}<div class="row"><button class="go">Save</button><button type="button" data-do="close">Cancel</button></div></form>`);
  const where = wireWhere(b);
  $('lg').onsubmit = e => { e.preventDefault(); const w = where(); $('sheet').close(); saveWhere(id, w); };
}
const pickRow = ([id, b], end) => `<div class="pickr"><span>${coverPic(b, 1)}</span><div><b class="ti">${esc(b.title)}</b><p class="soft small">${b.progress}% read</p></div>${end}</div>`;
// The daily question at the top of the Now page
const checkIn = now => !now.length || D.days.includes(today()) || D.notToday === today() ? '' : '<div class="nudge first"><h2>Did you read today?</h2><div class="row"><button class="go" data-do="readyes">Yes</button><button data-do="readno">Not today</button></div></div>';
function readYes() {
  const L = readingNow().filter(([, b]) => !b.hide); if (L.length === 1) return logSheet(L[0][0]);
  sheet(`<div class="step"><h2>Which book?</h2>${L.map(x => pickRow(x, `<button data-log="${esc(x[0])}">This one</button>`)).join('')}</div>`);
}
function nowBooks() {
  sheet(`<div class="step"><h2>Books on your Now page</h2><p class="soft">Every book marked Reading is listed here. Turning one off keeps it in your library.</p>${readingNow().map(x => pickRow(x, `<button role="switch" aria-checked="${!x[1].hide}" aria-label="Show ${esc(x[1].title)}" data-shownow="${esc(x[0])}"></button>`)).join('')}<div class="row"><button class="go" data-do="close">Done</button></div></div>`);
}
function nowMore(id) {
  sheet(`<div class="step" style="min-height:0"><h2>${esc(D.books[id].title)}</h2><button class="big" data-noteon="${esc(id)}">Add a private note</button><button class="big" data-offnow="${esc(id)}">Take off this page</button><p class="soft small">It stays in your library, still marked Reading.</p><button class="big" data-stopbook="${esc(id)}">Did not finish</button><button class="link" data-do="close">Cancel</button></div>`);
}
function stopBook(id) { save(id, { status: 'stopped' }); openBook(id); toast('Moved to Did not finish.'); }

function streakBlock() {
  const { now, best } = streaks(), t = today(), week = [...Array(7)].map((_, i) => shift(t, i - 6)), read = D.days.includes(t);
  return `<section class="block"><h2>${now ? now + (now === 1 ? ' day' : ' days in a row') : 'Reading streak'}</h2><div class="panel">${aimBlock()}<div class="week">${week.map(d => `<div><i class="${D.days.includes(d) ? 'r' : ''}"></i>${noon(d).toLocaleDateString('en-US', { weekday: 'narrow' })}</div>`).join('')}</div><p class="soft" style="margin-top:12px">${read ? (D.daily[t] ? plural(D.daily[t], 'page') + ' today.' : 'Today counts.') : now ? 'Read today to keep it going.' : 'Update your progress or time a session to start one.'}${best > now ? ' Your best is ' + best + ' days.' : ''}</p></div></section>`;
}

/* ---------- Release countdowns ---------- */
function comingSoon(B) {
  const L = B.filter(([, b]) => waiting(b)).sort((a, b) => a[1].release.localeCompare(b[1].release)); if (!L.length) return '';
  return `<section class="block"><h2>Coming soon</h2><div style="display:grid;gap:14px">${L.slice(0, 5).map(([id, b]) => { const n = daysTo(b.release); return `<div class="next">${coverBtn(id, b)}<div><b>${esc(b.title)}</b><br><span class="soft small">${pretty(b.release, 1)}</span><br><a class="small" href="${calLink(b)}" data-cal="${esc(id)}">Add to calendar</a></div><div class="days"><b>${n}</b>${n === 1 ? 'day' : 'days'}</div></div>`; }).join('')}</div></section>`;
}
const calLink = b => 'cal.ics?t=' + encodeURIComponent(b.title + ' is out today') + '&d=' + b.release.replace(/-/g, '');
// sw.js builds the calendar file. Without it, stop here instead of opening a missing page.
document.addEventListener('click', e => { if (e.target.closest('[data-cal],[href="reminder.ics"]') && !navigator.serviceWorker?.controller) { e.preventDefault(); toast('Close Between Pages, open it again, then try that once more.'); } });

/* ---------- Mood picker ---------- */
const MOODS = { short: 'Something short', long: 'A big one', spicy: 'Spicy', cozy: 'Cozy', dark: 'Dark', magic: 'Magical', swoony: 'Swoony' };
function moodsOf(b) {
  const m = new Set([...b.moods, ...moodsFrom([...b.tags, b.series].join(', '))]);
  if (b.pages && b.pages <= 250) m.add('short'); if (b.pages >= 500) m.add('long'); if (b.spice >= 3) m.add('spicy'); if (b.spice === 0) m.delete('spicy');
  if (m.has('dark')) m.delete('cozy');
  return m;
}
const shelfPool = () => { const f = s => all().filter(([, b]) => b.status === s && !waiting(b)), own = f('owned'); return own.length ? own : f('want'); };
let lastPick = '';
function pick() {
  const pool = shelfPool(); if (!pool.length) return toast('Add a few books you own or want first.');
  const n = Object.keys(MOODS).map(k => [k, pool.filter(([, b]) => moodsOf(b).has(k)).length]).filter(x => x[1]);
  sheet(`<div class="step"><h2>What are you in the mood for?</h2><p class="soft">Picking from ${plural(pool.length, 'book')} ${pool[0][1].status === 'owned' ? 'you own' : 'on your want list'}.</p><button class="go big" data-mood="">Surprise me</button><div class="moods">${n.map(([k, c]) => `<button data-mood="${k}">${MOODS[k]} <span class="soft">${c}</span></button>`).join('')}</div><button class="link" data-do="close">Not today</button></div>`);
}
function pickMood(k) {
  const pool = shelfPool().filter(([, b]) => !k || moodsOf(b).has(k)), rest = pool.filter(([id]) => id !== lastPick), from = rest.length ? rest : pool; if (!from.length) return pick();
  const [id, b] = from[Math.floor(Math.random() * from.length)]; lastPick = id;
  sheet(`<div class="mid" style="gap:16px;text-align:center"><div style="width:170px">${coverPic(b)}</div><div><h2>${esc(b.title)}</h2><p class="soft">${esc([by(b), b.pages ? b.pages + ' pages' : ''].filter(Boolean).join(', '))}</p></div><div class="row"><button class="go" id="ps">Start reading</button>${pool.length > 1 ? `<button data-mood="${k}">Pick another</button>` : ''}</div><button class="link" data-do="pick">Change the mood</button></div>`);
  $('ps').onclick = () => { $('sheet').close(); save(id, { status: 'reading' }, 'Enjoy it.'); go('home'); };
}

/* ---------- Barcode scanner ---------- */
let camera = null;
function stopCamera() { camera?.getTracks().forEach(t => t.stop()); camera = null; }
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
let reader; // the barcode reader is big, so it loads only on the first scan
const getReader = () => reader ||= (window.ZXingWASM ? Promise.resolve() : loadScript('zxing.js')).then(() => { ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => 'zxing.wasm' } }); return ZXingWASM; }).catch(e => { reader = null; throw e; });
async function readISBN(image) {
  const z = await getReader(), r = await z.readBarcodes(image, { formats: ['EAN13'], tryHarder: true, maxNumberOfSymbols: 4 });
  return r.map(x => x.text).find(t => /^97[89]\d{10}$/.test(t)) || (r.length ? 'other' : '');
}
async function scan() {
  sheet(`<div class="bh" style="grid-template-columns:minmax(0,1fr) auto"><h2>Scan a barcode</h2><button data-do="close">Close</button></div><div class="cam"><video id="cv" playsinline muted autoplay></video><i></i></div><p id="cs" class="soft" role="status">Hold the barcode on the back cover inside the box.</p><button data-do="snap">Use a photo instead</button>`);
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
    if (!$('cv')) return st.getTracks().forEach(t => t.stop());
    stopCamera(); camera = st; $('cv').srcObject = st; await $('cv').play().catch(() => {});
    await getReader();
  } catch (e) { if ($('cs')) $('cs').textContent = camera ? 'The scanner didn’t load. Check your connection and try again.' : 'Between Pages can’t use the camera. Allow it when you’re asked, or use a photo instead.'; return; }
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  while (camera && $('cv')) {
    const v = $('cv');
    if (v.videoWidth) {
      c.width = v.videoWidth; c.height = v.videoHeight; x.drawImage(v, 0, 0);
      const code = await readISBN(x.getImageData(0, 0, c.width, c.height)).catch(() => '');
      if (!camera) return;
      if (code === 'other') $('cs').textContent = 'That’s not a book barcode. Look for one starting with 978.';
      else if (code) { stopCamera(); navigator.vibrate?.(40); $('sheet').close(); return findISBN(code); }
    }
    await new Promise(r => setTimeout(r, 180));
  }
}
function snap() {
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
  f.onchange = async () => { if (!f.files[0]) return; const code = await readISBN(f.files[0]).catch(() => ''); if (/^97/.test(code)) { $('sheet').close(); findISBN(code); } else toast('No book barcode in that photo. Try a closer, sharper one.'); };
  f.click();
}
async function findISBN(isbn) {
  if (view !== 'add') go('add'); $('q').blur(); $('msg').textContent = 'Looking up ' + isbn + '…'; const me = ++round;
  try {
    const b = await byISBN(isbn); if (me !== round) return;
    if (b) { hits = [b, ...hits.filter(h => bookKey(h) !== bookKey(b))].slice(0, 20); $('msg').textContent = ''; }
    else $('msg').textContent = 'The catalogs don’t know that barcode, which is common for indie paperbacks. Search by title instead.';
  } catch (e) { $('msg').textContent = 'The book catalogs didn’t answer. Try again in a minute.'; }
  drawHits();
}

/* ---------- Share images ---------- */
let shareFile = null;
async function coverImage(b) { // fetched fresh so the picture is allowed on the image
  if (!b.cover) return null;
  try { const r = await fetch(b.cover.replace('400x600', '800x1200'), { cache: 'reload' }); if (!r.ok) return null; const u = URL.createObjectURL(await r.blob()), i = new Image(); i.src = u; await i.decode(); return i; } catch (e) { return null; }
}
function paintCover(x, i, b, cx, y, w, h) {
  let W = w, H = h; if (i) { const k = Math.min(w / i.naturalWidth, h / i.naturalHeight); W = i.naturalWidth * k; H = i.naturalHeight * k; }
  const l = cx - W / 2, t = y + (h - H) / 2; x.save(); x.shadowColor = '#02150ecc'; x.shadowBlur = 50; x.shadowOffsetY = 24; x.fillStyle = tint(b.title); x.beginPath(); x.roundRect(l, t, W, H, 14); x.fill(); x.restore();
  x.save(); x.beginPath(); x.roundRect(l, t, W, H, 14); x.clip();
  if (i) x.drawImage(i, l, t, W, H); else { x.fillStyle = '#0000002e'; x.fillRect(l, t, W * .05, H); x.fillStyle = '#fff'; x.textAlign = 'left'; text(x, b.title, l + W * .12, t + W * .2, W * .8, W * .11, 5, 'Gloock'); }
  x.restore();
}
function text(x, s, l, y, w, size, max, font, weight = 400) { // wraps, and ends with … if it runs out of room
  x.font = `${weight} ${size}px ${font}, serif`; const lines = []; let line = '';
  for (const word of String(s).split(/\s+/)) { if (line && x.measureText(line + ' ' + word).width > w) { lines.push(line); line = word; } else line += (line ? ' ' : '') + word; }
  lines.push(line); if (lines.length > max) { lines.length = max; let z = lines[max - 1]; while (z && x.measureText(z + '…').width > w) z = z.slice(0, -1); lines[max - 1] = z.trim() + '…'; }
  lines.forEach((z, n) => x.fillText(z, l, y + n * size * 1.22)); return y + lines.length * size * 1.22;
}
function paintStars(x, v, cx, y, r) {
  for (let n = 0; n < 5; n++) {
    const p = new Path2D(), sx = cx + (n - 2) * r * 2.3; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * .42 : r; p[k ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * q, y + Math.sin(a) * q); } p.closePath();
    x.fillStyle = hue('off'); x.fill(p); x.save(); x.clip(p); x.fillStyle = hue('star'); x.fillRect(sx - r, y - r, 2 * r * Math.min(1, Math.max(0, v - n)), 2 * r); x.restore();
  }
}
function paintPeppers(x, v, cx, y) {
  const body = new Path2D('M8 8c-3 4-3 9 2 12 5-1 9-6 8-13-3-2-7-2-10 1z'), stem = new Path2D('M14 6c0-2 1-3 3-3');
  for (let n = 0; n < v; n++) { x.save(); x.translate(cx + (n - (v - 1) / 2) * 62 - 30, y - 30); x.scale(2.5, 2.5); x.fillStyle = hue('hot'); x.fill(body); x.strokeStyle = hue('mint'); x.lineWidth = 2; x.lineCap = 'round'; x.stroke(stem); x.restore(); }
}
async function newCard() {
  await Promise.all([document.fonts.load('40px Gloock'), document.fonts.load('600 40px Instrument')]);
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d');
  x.fillStyle = hue('bg'); x.fillRect(0, 0, 1080, 1920); x.fillStyle = hue('deep'); x.beginPath(); x.ellipse(540, 2240, 1250, 900, 0, 0, 7); x.fill(); x.textAlign = 'center'; return [c, x];
}
const foot = x => { x.textAlign = 'center'; x.fillStyle = hue('soft'); x.font = '34px Gloock, serif'; x.fillText('Between Pages', 540, 1850); };
async function bookCard(b, o) {
  const [c, x] = await newCard(), i = await coverImage(b), rv = o.review && b.review, H = rv ? 700 : 880;
  paintCover(x, i, b, 540, 170, rv ? 520 : 640, H); let y = 170 + H + 120; x.textAlign = 'center';
  x.fillStyle = hue('ink'); y = text(x, b.title, 540, y, 920, 74, 2, 'Gloock'); x.fillStyle = hue('soft'); y = text(x, b.author, 540, y + 4, 900, 40, 1, 'Instrument', 500);
  if (rated(b)) { paintStars(x, b.rating, 540, y + 50, 40); x.fillStyle = hue('ink'); x.font = '64px Gloock, serif'; x.fillText(b.rating, 540, y + 165); y += 200; }
  if (o.spice && b.spice) { paintPeppers(x, b.spice, 540, y + 24); y += 80; }
  if (rv) { x.fillStyle = hue('ink'); text(x, b.review.replace(/\s+/g, ' '), 540, y + 46, 860, 40, Math.max(2, Math.min(7, Math.floor((1770 - y) / 49))), 'Instrument'); }
  foot(x); return c;
}
// Months are written like 2026-12, so the year card can draw them too
const monthName = m => noon(m + '-01').toLocaleDateString('en-US', { month: 'long' });
const lastMonth = () => shift(today().slice(0, 7) + '-01', -1).slice(0, 7);
const monthHas = m => finishes(m).length > 0 || D.days.some(d => d.startsWith(m));
function monthSheet() {
  const L = [...new Set([...all().flatMap(([, b]) => [...b.reads, b.finished].filter(Boolean)), ...D.days].map(d => d.slice(0, 7)))].filter(monthHas).sort().reverse().slice(0, 24);
  sheet(`<div class="step" style="min-height:0"><h2>Which month?</h2><div class="moods">${L.map(m => `<button data-mo="${m}">${monthName(m)} <span class="soft">${m.slice(0, 4)}</span></button>`).join('')}</div><button class="link" data-do="close">Cancel</button></div>`);
  $('sb').querySelectorAll('[data-mo]').forEach(b => b.onclick = () => shareSheet('month', b.dataset.mo));
}
async function yearCard(y) {
  const mo = String(y).length > 4;
  const [c, x] = await newCard(), F = finishes(y), U = [...new Map(F.map(f => [f.id, f.b])).values()], R = U.filter(rated).sort((a, b) => b.rating - a.rating), pages = F.reduce((a, f) => a + f.b.pages, 0);
  x.fillStyle = hue('soft'); x.font = '52px Gloock, serif'; x.fillText('My ' + (mo ? monthName(y) : y) + ' in books', 540, 190);
  x.fillStyle = hue('ink'); x.font = '300px Gloock, serif'; x.fillText(F.length, 540, 470); x.font = '600 46px Instrument, sans-serif'; x.fillText(F.length === 1 ? 'book finished' : 'books finished', 540, 550);
  const top = (R.length ? R : U).slice(0, 3), pics = await Promise.all(top.map(coverImage)), w = 270, gap = 40, L = 540 - (top.length - 1) * (w + gap) / 2;
  top.forEach((b, n) => { paintCover(x, pics[n], b, L + n * (w + gap), 660, w, 405); if (rated(b)) paintStars(x, b.rating, L + n * (w + gap), 1118, 19); });
  const au = {}; U.forEach(b => b.author && (au[b.author] = (au[b.author] || 0) + 1)); const fav = Object.entries(au).sort((a, b) => b[1] - a[1])[0], mins = D.log.filter(l => l.d.startsWith(String(y))).reduce((a, l) => a + l.m, 0);
  const logged = mo ? Object.entries(D.daily).reduce((a, [d, n]) => a + (d.startsWith(y) ? n : 0), 0) : 0, pg = logged || pages, days = mo ? D.days.filter(d => d.startsWith(y)).length : 0;
  const facts = [pg && [pg.toLocaleString(), 'pages'], days && [days, days === 1 ? 'day reading' : 'days reading'], R.length && [(R.reduce((a, b) => a + b.rating, 0) / R.length).toFixed(2), 'average stars'], !mo && mins >= 60 && [Math.round(mins / 60), 'hours timed']].filter(Boolean);
  facts.forEach(([n, t], k) => { const fx = 540 + (k - (facts.length - 1) / 2) * 320; x.fillStyle = hue('ink'); x.font = '84px Gloock, serif'; x.fillText(n, fx, 1330); x.fillStyle = hue('soft'); x.font = '500 34px Instrument, sans-serif'; x.fillText(t, fx, 1384); });
  if (fav && fav[1] > 1) { x.fillStyle = hue('soft'); x.font = '500 38px Instrument, sans-serif'; x.fillText('Most read author', 540, 1530); x.fillStyle = hue('ink'); text(x, fav[0], 540, 1610, 900, 68, 1, 'Gloock'); }
  foot(x); return c;
}
// A short caption that fits in a post on X
function caption(b, y) {
  if (!b) { const n = finishes(y).length; return `I finished ${plural(n, 'book')} in ${String(y).length > 4 ? monthName(y) : y}.`; }
  const head = `${b.title}${b.author ? ' by ' + b.author : ''}${rated(b) ? `\n${b.rating} out of 5 stars` : ''}`, room = 270 - head.length, t = shareOpts.review ? b.review.replace(/\s+/g, ' ').trim() : '';
  return head + (t && room > 40 ? '\n\n' + (t.length > room ? t.slice(0, room - 1).replace(/\s+\S*$/, '') + '…' : t) : '');
}
let shareOpts = { review: false, spice: true };
async function shareSheet(kind, id) {
  const qb = kind === 'quote' && D.books[id.id], qq = qb && qb.quotes[id.i], b = kind === 'book' && D.books[id], can = b && [b.review && ['review', 'My review'], b.spice && ['spice', 'Spice']].filter(Boolean);
  const html = img => `<div class="bh" style="grid-template-columns:minmax(0,1fr) auto"><h2>Share</h2><button data-do="close">Close</button></div><div class="card">${img}</div>${can?.length ? `<div class="row chips" style="justify-content:center">${can.map(([k, t]) => `<button data-opt="${k}" aria-pressed="${shareOpts[k]}">${t}</button>`).join('')}</div>` : ''}<button class="go big" id="sh" disabled>Share the image</button><p class="soft small">Opens your share menu. Pick Instagram, Snapchat, Facebook, Messages or any app you have.</p><div class="row"><button id="shx">Post on X</button><button id="shc">Copy a caption</button></div>`;
  shareFile = null; sheet(html('<p class="soft">Making your image…</p>'));
  const wire = () => $('sb').querySelectorAll('[data-opt]').forEach(o => o.onclick = () => { shareOpts[o.dataset.opt] = !shareOpts[o.dataset.opt]; shareSheet(kind, id); }); wire();
  const c = qb ? await quoteCard(qb, qq) : b ? await bookCard(b, { ...shareOpts }) : await yearCard(id), blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!$('sheet').open || !$('sh')) return;
  const words = qb ? `“${qq.length > 200 ? qq.slice(0, 199) + '…' : qq}”\n\n${qb.title}${qb.author ? ' by ' + qb.author : ''}` : caption(b, id); $('shc').onclick = () => navigator.clipboard.writeText(words).then(() => toast('Caption copied. Paste it into your post.'), () => toast('Copying didn’t work. Try again.'));
  $('shx').onclick = () => { const a = document.createElement('a'); a.href = 'https://x.com/intent/post?text=' + encodeURIComponent(words); a.target = '_blank'; a.rel = 'noopener'; a.click(); };
  shareFile = new File([blob], qb ? 'quote.png' : b ? 'book.png' : kind === 'month' ? 'my-month-in-books.png' : 'my-year-in-books.png', { type: 'image/png' }); const u = URL.createObjectURL(blob);
  $('sb').querySelector('.card').innerHTML = `<img src="${u}" alt="Preview of your share image">`; const btn = $('sh'); btn.disabled = false;
  btn.onclick = async () => {
    if (navigator.canShare?.({ files: [shareFile] })) { try { await navigator.share({ files: [shareFile] }); } catch (e) { if (e.name !== 'AbortError') toast('Sharing didn’t work. Press and hold the image to save it.'); } }
    else { const a = document.createElement('a'); a.href = u; a.download = shareFile.name; a.click(); }
  };
}

/* ---------- Choosing a cover by hand ---------- */
async function coverSheet() {
  const id = cur, b = D.books[id]; $('dlg').close();
  const head = '<div class="bh" style="grid-template-columns:minmax(0,1fr) auto"><h2>Choose a cover</h2><button data-do="close">Close</button></div>', own = '<button id="cv-own" class="big">Use my own photo</button>';
  const set = c => { $('sheet').close(); save(id, { cover: c, v: 3 }, 'Cover changed.'); openBook(id); };
  const wire = () => { $('cv-own').onclick = () => ownCover(set); $('sb').querySelectorAll('[data-c]').forEach(x => x.onclick = () => set(x.dataset.c)); };
  sheet(head + '<p class="soft">Looking for covers…</p>' + own); wire();
  const L = await coverChoices(b).catch(() => []); if (!$('sheet').open || !$('cv-own')) return;
  sheet(head + (L.length ? `<div class="grid">${L.map(c => `<button class="cover" data-c="${esc(c)}" aria-label="Use this cover" style="background:${tint(b.title)}"><img src="${esc(c)}" alt=""></button>`).join('')}</div>` : '<p>The catalogs don’t have a cover for this one. Take a photo of yours instead.</p>') + own); wire();
}
function ownCover(done) {
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
  f.onchange = async () => {
    try {
      const i = new Image(); i.src = URL.createObjectURL(f.files[0]); await i.decode();
      const c = document.createElement('canvas'), k = Math.min(1, 320 / i.naturalWidth, 480 / i.naturalHeight); c.width = i.naturalWidth * k; c.height = i.naturalHeight * k; // kept small to save space
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', .72));
    } catch (e) { toast('That photo couldn’t be read. Try another one.'); }
  };
  f.click();
}

// In January, the year that just ended (if any books were finished in it)
const yearOver = () => { const t = today(), y = +t.slice(0, 4) - 1; return t.slice(5, 7) === '01' && finishes(y).length ? y : 0; };

/* ---------- Books being read with no news for a week ---------- */
const overdue = () => readingNow().filter(([, b]) => !b.hide && Date.now() - b.touched >= WEEK);
function stillAll() { const L = overdue(), t = Date.now(); batch(() => L.forEach(([id, b], i) => D.books[id] = { ...b, touched: t - i })); toast('Noted.'); } // keeps their order
function quietAll() {
  const L = overdue().map(([id]) => id); let i = 0;
  const next = () => { i++; while (i < L.length && D.books[L[i]]?.status !== 'reading') i++; i < L.length ? show() : ($('sheet').close(), toast('All caught up.')); };
  const show = () => {
    const id = L[i], b = D.books[id];
    sheet(`<div class="bh"><div>${coverPic(b, 1)}</div><div><p class="soft small">${i + 1} of ${L.length}</p><h2>${esc(b.title)}</h2><p class="soft">${esc(b.author)}</p><p class="soft small">${b.progress}% read. Updated ${pretty(dayStr(new Date(b.touched)))}.</p></div><button data-do="close">Close</button></div>
    <button class="go big" id="qa1">Still reading</button><button class="big" id="qa2">Finished</button><button class="big" id="qa3">Did not finish</button>`);
    for (const [k, p] of [['qa1', {}], ['qa2', { status: 'finished' }], ['qa3', { status: 'stopped' }]]) $(k).onclick = () => { save(id, p); next(); };
  };
  if (L.length) show();
}

/* ---------- Rating several finished books in one go ---------- */
const unrated = () => all().filter(([, b]) => b.status === 'finished' && !rated(b) && Date.now() > b.snooze).sort((x, y) => (y[1].finished || '').localeCompare(x[1].finished || ''));
function snoozeRatings(until) { // one tap answers for all of them, with a way back
  const was = unrated().map(([id, b]) => [id, b.snooze]); batch(() => was.forEach(([id]) => D.books[id].snooze = until));
  toast(until === NEVER ? 'Won’t ask about these again.' : 'Will ask again next week.', 'Undo', () => batch(() => was.forEach(([id, s]) => { if (D.books[id]) D.books[id].snooze = s; })));
}
function rateAll() {
  const L = unrated().map(([id]) => id); let i = 0, v = null, n = 0;
  const next = () => { i++; while (i < L.length && !D.books[L[i]]) i++; i < L.length ? show() : ($('sheet').close(), toast(n ? 'Rated ' + plural(n, 'book') + '.' : 'All done.')); };
  const show = () => {
    const id = L[i], b = D.books[id]; v = null;
    sheet(`<div class="bh"><div>${coverPic(b, 1)}</div><div><p class="soft small">${i + 1} of ${L.length}</p><h2>${esc(b.title)}</h2><p class="soft">${esc(b.author)}</p></div><button data-do="close">Close</button></div>
    <div class="panel mid"><div class="slide"><div class="st" id="qs1" aria-hidden="true"><span>★</span><span>★</span><span>★</span><span>★</span><span>★</span></div><input id="qs2" type="range" min="0" max="5" step="0.25" value="0" aria-label="Your rating, 0 to 5 stars" aria-valuetext="Not rated"></div>
    <div class="row mid2"><button id="qsm" aria-label="− ¼ star">− ¼</button><span id="qsn" class="rn">Rate it</span><button id="qsp" aria-label="+ ¼ star">+ ¼</button></div></div>
    <button class="go big" id="qsg" disabled>${i + 1 < L.length ? 'Save and next' : 'Save'}</button><div class="row mid2"><button class="link" id="qsk">Skip for now</button><button class="link" id="qsx">Don’t ask about this one</button></div>`);
    const set = x => { v = Math.min(5, Math.max(0, x)); $('qs1').style.setProperty('--p', v * 20 + '%'); $('qs2').value = v; $('qs2').setAttribute('aria-valuetext', v + ' stars'); $('qsn').textContent = v; $('qsg').disabled = false; };
    $('qs2').oninput = e => set(+e.target.value); $('qsm').onclick = () => set((v ?? 0) - .25); $('qsp').onclick = () => set((v ?? 0) + .25);
    $('qsg').onclick = () => { n++; save(id, { rating: v }); next(); };
    $('qsk').onclick = () => { D.books[id].snooze = Date.now() + WEEK; store(); draw(); next(); };
    $('qsx').onclick = () => { D.books[id].snooze = NEVER; store(); draw(); next(); };
  };
  if (L.length) show();
}
