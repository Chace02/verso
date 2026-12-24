/* app.js: everything you see and tap. Books are saved only on this phone. */

/* ---------- Saved data ---------- */
// The app was first called Verso. That name stays here, where nobody sees it, so saved books and old backups keep working.
const SAVE = 'verso', DAY = 864e5, WEEK = 7 * DAY, NEVER = 8e15;
const ST = { reading: 'Reading', finished: 'Finished', stopped: 'Did not finish', owned: 'Owned, not started', want: 'Want to read' };
const SRC = ['Audible', 'Kindle', 'Fable', 'Libby', 'Apple Books', 'Kobo', 'Spotify', 'Everand', 'Paper copy', 'Library copy'];
const TAGS = ['Fantasy', 'Romantasy', 'Romance', 'Dark romance', 'Contemporary', 'Thriller', 'Horror', 'Holiday', 'Enemies to lovers', 'Slow burn', 'Found family', 'Fated mates', 'Forced proximity', 'Fake dating', 'Grumpy sunshine', 'Morally gray', 'Retelling', 'Novella'];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
const txt = (v, n) => String(v ?? '').slice(0, n);
const date = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : '';
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const newId = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Wording that differs between iPhone and Android
const ANDROID = /Android/i.test(navigator.userAgent), IPAD = /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), IPHONE = /iPhone|iPod/.test(navigator.userAgent), BROWSER = ANDROID ? 'Chrome' : 'Safari';
const DEV = IPAD ? 'iPad' : ANDROID || IPHONE ? 'phone' : 'computer'; // so the words match what someone is holding

// The import guide: one short step per screen. "show" is a drawing of what to look for.
const GOODREADS = 'https://www.goodreads.com/review/import';
const EXPORT_STEP = { h: 'Tap Export Library', p: 'Sign in the way you normally do, then tap this button near the top of the page:', show: '<span class="fake">Export Library</span>', more: ANDROID ? 'Don’t see it? Tap the three dots in Chrome, then Desktop site.' : 'Don’t see it? Tap the menu beside Safari’s address bar, then Request Desktop Website.' };
const WAIT = 'It can take a few minutes if you have a lot of books. If nothing appears, refresh the page.';
const GUIDE = {
  phone: [
    { h: 'Copy the Goodreads link', p: 'Then open ' + BROWSER + ', tap the address bar, paste, and go.', btn: ['copy', 'Copy the link'], more: 'Paste it, don’t search for it. Otherwise the Goodreads app may open, and it can’t export.' },
    EXPORT_STEP,
    { h: 'Tap the link that appears', p: 'Wait for a dated link like this one. Tap it, then tap Download.', show: '<span class="fake flink">Your export from today</span>', more: WAIT },
    { h: 'Pick the file', p: 'Look in Downloads for this file. That’s the last step.', show: '<span class="fake">goodreads_library_export.csv</span>', btn: ['import', 'Choose the file'] }
  ],
  here: [
    { h: 'Open Goodreads', p: 'Go to this address and sign in:', show: '<span class="fake">goodreads.com/review/import</span>' },
    { h: 'Click Export Library', p: 'Wait for a dated link to appear, then click it to download the file.', show: '<span class="fake">Export Library</span> <span class="fake flink">Your export from today</span>', more: WAIT },
    { h: 'Pick the file', p: 'Look in Downloads for this file. That’s the last step.', show: '<span class="fake">goodreads_library_export.csv</span>', btn: ['import', 'Choose the file'] }
  ],
  computer: [
    { h: 'Open Goodreads on the computer', p: 'Type this address into the browser and sign in:', show: '<span class="fake">goodreads.com/review/import</span>' },
    { h: 'Click Export Library', p: 'Wait for a dated link to appear, then click it to download the file.', show: '<span class="fake">Export Library</span> <span class="fake flink">Your export from today</span>', more: WAIT },
    { h: 'Send it to this phone', p: (ANDROID ? 'Email it to yourself or put it in Google Drive, then download it on this phone.' : 'On a Mac, right-click the file, choose Share, then AirDrop. Or email it to yourself. On the phone, save it to Files.'), show: '<span class="fake">goodreads_library_export.csv</span>' },
    { h: 'Pick the file', p: 'Choose it from wherever you saved it. That’s the last step.', btn: ['import', 'Choose the file'] }
  ]
};

// A cover is a web address, or a small photo taken on the phone
const okCover = c => typeof c === 'string' && c.length < 9e4 && /^(https:\/\/|data:image\/jpeg;base64,[A-Za-z0-9+/=]+$)/.test(c) ? c : '';

// Makes sure any book, even from a backup file, has safe and complete fields
function tidy(b) {
  return {
    title: txt(b.title, 200), author: txt(b.author, 200), series: txt(b.series, 120), no: txt(b.no, 6), year: txt(b.year, 6), pages: num(+b.pages, 0, 20000) || 0,
    cover: okCover(b.cover), isbn: /^97[89]\d{10}$/.test(b.isbn) ? b.isbn : '', status: ST[b.status] ? b.status : 'want', source: txt(b.source, 40),
    rating: num(b.rating, 0, 5), spice: num(b.spice, 0, 5), tags: (Array.isArray(b.tags) ? b.tags : []).map(t => txt(t, 30)).slice(0, 40),
    review: txt(b.review, 8000), quotes: (Array.isArray(b.quotes) ? b.quotes : []).map(q => txt(q, 1500)).slice(0, 200), dnf: txt(b.dnf, 300),
    progress: num(+b.progress, 0, 100) || 0, started: date(b.started), finished: date(b.finished), reads: (Array.isArray(b.reads) ? b.reads : []).filter(date),
    added: +b.added || Date.now(), touched: +b.touched || Date.now(), snooze: +b.snooze || 0, looked: +b.looked || 0,
    release: date(b.release), moods: (Array.isArray(b.moods) ? b.moods : []).filter(m => typeof m === 'string' && m in MOODS), v: +b.v || 0,
    shared: b.shared === true, spoiler: b.spoiler === true, pubq: txt(b.pubq, 300), was: b.was && typeof b.was === 'object' ? { progress: num(+b.was.progress, 0, 100) || 0, page: num(+b.was.page, 0, 20000) || 0, pos: num(+b.was.pos, 0, 30000) || 0, finished: date(b.was.finished) } : null, // where you were before marking it finished
    page: num(+b.page, 0, 20000) || 0, pct: typeof b.pct === 'boolean' ? b.pct : null, hide: b.hide === true, len: num(+b.len, 0, 30000) || 0, pos: num(+b.pos, 0, 30000) || 0, shelves: (Array.isArray(b.shelves) ? b.shelves : []).map(x => txt(x, 30)).filter(Boolean).slice(0, 30),
    notes: (Array.isArray(b.notes) ? b.notes : []).filter(x => x && x.x).map(x => ({ x: txt(x.x, 1500), w: txt(x.w, 40), at: +x.at || 0 })).slice(-300), gen: (Array.isArray(b.gen) ? b.gen : []).filter(g => typeof g === 'string').map(g => txt(g, 20)).slice(0, 8) // page you're on, counts in percent, kept off the Now page
  };
}
const blank = () => ({ name: '', goals: {}, goalsAt: 0, books: {}, series: {}, snooze: 0, backedUp: 0, changes: 0, guide: null, log: [], days: [], session: null, owner: '', cloudAt: 0, dirty: false, gone: {}, outbox: {}, daily: {}, notToday: '', picks: {}, seen: 0, seenF: 0, recap: '', recs: null, recTry: 0, nope: [], heard: {}, aim: null, aimAt: 0, noaim: false, nogoal: 0 });
function clean(d) {
  const o = blank();
  o.name = txt(d.name, 30); o.goalsAt = +d.goalsAt || 0; o.noaim = d.noaim === true; o.nogoal = +d.nogoal || 0; o.snooze = +d.snooze || 0; o.backedUp = +d.backedUp || 0; o.changes = +d.changes || 0;
  if (GUIDE[d.guide?.path]) o.guide = { path: d.guide.path, step: num(+d.guide.step, 0, GUIDE[d.guide.path].length - 1) || 0 };
  for (const [y, g] of Object.entries(d.goals || {})) if (/^\d{4}$/.test(y) && +g > 0) o.goals[y] = Math.round(+g);
  for (const [id, b] of Object.entries(d.books || {})) if (b?.title && /^b[a-z0-9]+$/.test(id)) o.books[id] = tidy(b);
  o.owner = txt(d.owner, 60); o.cloudAt = +d.cloudAt || 0; o.dirty = d.dirty === true;
  for (const [id, t] of Object.entries(d.gone || {})) if (/^b[a-z0-9]+$/.test(id) && +t > 0) o.gone[id] = +t;
  for (const [k, id] of Object.entries(d.outbox || {})) if (/^[a-z0-9-]{1,120}$/.test(k)) o.outbox[k] = txt(id, 40);
  if (Array.isArray(d.log)) o.log = d.log.filter(x => x && date(x.d) && +x.m > 0).map(x => ({ id: txt(x.id, 40), t: +x.t || 0, d: x.d, m: +x.m, p: num(+x.p, 0, 100) || 0, q: num(+x.q, 0, 100) || 0 }));
  if (Array.isArray(d.days)) o.days = [...new Set(d.days.filter(date))];
  for (const [k, n] of Object.entries(d.daily || {})) if (date(k) && +n > 0) o.daily[k] = Math.round(+n);
  for (const [k, n] of Object.entries(d.heard || {})) if (date(k) && +n > 0) o.heard[k] = Math.round(+n);
  if (['pages', 'mins'].includes(d.aim?.k) && +d.aim.n > 0) o.aim = { k: d.aim.k, n: Math.min(2000, Math.round(+d.aim.n)) }; o.aimAt = +d.aimAt || 0;
  o.notToday = date(d.notToday); o.seen = +d.seen || 0; o.seenF = +d.seenF || 0; o.recap = txt(d.recap, 7); o.recTry = +d.recTry || 0; o.nope = (Array.isArray(d.nope) ? d.nope : []).map(x => txt(x, 260)).slice(-400);
  if (Array.isArray(d.recs?.list)) o.recs = { at: +d.recs.at || 0, n: +d.recs.n || 0, list: d.recs.list.slice(0, 20).map(r => ({ title: txt(r?.title, 200), author: txt(r?.author, 200), cover: /^https:\/\//.test(r?.cover) ? r.cover : '', year: txt(r?.year, 6), pages: num(+r?.pages, 0, 20000) || 0, series: txt(r?.series, 120), no: txt(r?.no, 6), why: txt(r?.why, 400) })) };
  for (const [g, p] of Object.entries(d.picks || {})) if (/^[A-Za-z0-9]{10,40}$/.test(g) && p?.m) o.picks[g] = { t: +p.t || 0, m: Object.fromEntries(Object.entries(p.m).filter(([i, id]) => /^\d{1,2}$/.test(i) && /^b[a-z0-9]+$/.test(id))) }; // books chosen for challenge prompts
  if (o.books[d.session?.id] && +d.session.start > 0) o.session = { id: d.session.id, start: +d.session.start };
  for (const [k, s] of Object.entries(d.series || {})) if (Array.isArray(s?.books)) o.series[k] = { at: +s.at || 0, books: s.books.map(b => ({ title: txt(b.title, 200), author: txt(b.author, 200), series: txt(b.series, 120), no: txt(b.no, 6), year: txt(b.year, 6), pages: num(+b.pages, 0, 20000) || 0, cover: /^https:\/\//.test(b.cover) ? b.cover : '' })) };
  return o;
}
let D = blank(), broken = false;
try { const raw = localStorage.getItem(SAVE); if (raw) D = clean(JSON.parse(raw)); } catch (e) { broken = true; }
let batching = false;
// Runs many changes, then saves and redraws once
function batch(fn) { batching = true; try { fn(); } finally { batching = false; } D.changes++; store(); draw(); }
function store() {
  if (broken || batching) return;
  if (typeof queueSync === 'function') queueSync();
  try { localStorage.setItem(SAVE, JSON.stringify(D)); } catch (e) { toast('This ' + DEV + ' would not save that change. Make a backup from Settings.'); }
}
navigator.storage?.persist?.().catch(() => {});
addEventListener('storage', e => { if (e.key === SAVE && e.newValue) { D = clean(JSON.parse(e.newValue)); draw(true); } });

/* ---------- Changing books ---------- */
const all = () => Object.entries(D.books);
const same = h => all().find(([, b]) => bookKey(b) === bookKey(h));
const rated = b => typeof b.rating === 'number';

function save(id, { again, ...patch }, note) {
  const old = D.books[id]; if (!old) return;
  const b = { ...old, ...patch, touched: Date.now() };
  if (patch.pages && b.page && b.status !== 'finished') b.progress = pctOf(b.page, b.pages);
  if (patch.pages && b.page > b.pages) b.page = b.pages;
  if (patch.status && patch.status !== old.status) {
    b.snooze = 0; b.hide = false;
    // Finished today and changed back? That was a mistake, so return to the same page. Otherwise it's a reread.
    const slip = b.status === 'reading' && old.status === 'finished' && old.was && old.finished === today() && !again;
    if (slip) Object.assign(b, old.was);
    else if (b.status === 'reading') { b.started = b.started && old.status !== 'finished' ? b.started : today(); if (old.status === 'finished') { if (old.finished) b.reads = [...old.reads, old.finished]; b.finished = ''; b.progress = b.page = b.pos = 0; } }
    b.was = b.status === 'finished' && old.status === 'reading' ? { progress: old.progress, page: old.page, pos: old.pos, finished: old.finished } : null;
    if (b.status === 'finished') { b.finished = b.finished || today(); b.progress = 100; b.page = b.pages; b.pos = b.len; }
  }
  if ((patch.progress != null && patch.progress !== old.progress) || (patch.page != null && patch.page !== curPage(old)) || (patch.status === 'finished' && old.status === 'reading')) markDay();
  if (b.status !== 'reading' && D.session?.id === id) D.session = null;
  const post = ['rating', 'review', 'spice', 'shared', 'spoiler', 'title', 'author', 'cover', 'pubq'].some(k => k in patch) || ('quotes' in patch && !!old.pubq);
  if (b.shared || old.shared) if (post) queueReview(id, b, old);
  D.books[id] = b; D.changes++; store(); draw();
  if (P.groups?.length && (b.progress !== old.progress || b.status !== old.status)) { clearTimeout(save.t); save.t = setTimeout(() => pushGroups().catch(() => {}), 2500); } // tell reading buddies
  if (note) toast(note, 'Undo', () => { D.books[id] = { ...old, touched: Date.now() }; if (post && (b.shared || old.shared)) queueReview(id, old, b); store(); draw(); if (cur === id) fill(); });
}
function add(h, status) {
  const had = same(h); if (had) return had[0];
  const id = newId();
  D.books[id] = tidy({ ...h, status, started: status === 'reading' ? today() : '', progress: status === 'finished' ? 100 : 0 });
  D.changes++; store(); draw(); backfill(); return id;
}

let tt;
function toast(t, btn, fn) {
  const e = $('toast'), open = [...document.querySelectorAll('dialog[open]')].pop(); (open || document.body).append(e);
  e.firstElementChild.textContent = t; const x = e.lastElementChild; x.hidden = !btn; x.textContent = btn || '';
  x.onclick = () => { e.hidden = true; fn?.(); };
  e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 6000);
}

/* ---------- Small pieces used on every screen ---------- */
const GREENS = ['#1c7a5c', '#9c4a3c', '#2f6f7e', '#7a5a1c', '#5a4a7e', '#b0596b', '#3f6b2f'];
const tint = t => GREENS[[...String(t)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % GREENS.length];
// Small spots get a small picture, which loads much faster
const lite = c => c.replace(/^(https:\/\/covers\.openlibrary\.org\/b\/.*)-L\.jpg$/, '$1-M.jpg').replace(/^(https:\/\/\S+\.mzstatic\.com\/\S+)\/400x600bb/, '$1/200x300bb');
const art = (b, small) => `<span>${esc(b.title)}</span>${b.cover ? `<img src="${esc(small ? lite(b.cover) : b.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}`;
const coverBtn = (id, b, small) => `<button class="cover" data-open="${esc(id)}" style="background:${tint(b.title)}" aria-label="${esc(b.title)}">${art(b, small)}</button>`;
const coverPic = (b, small) => `<span class="cover" style="background:${tint(b.title)}" aria-hidden="true">${art(b, small)}</span>`;
const working = new Set(), hostOf = u => { try { return new URL(u).hostname; } catch (e) { return ''; } }; // picture servers that have answered since Between Pages opened
addEventListener('error', e => { if (e.target.tagName === 'IMG') badCover(e.target); }, true); // missing cover: show the drawn one
document.addEventListener('load', e => { if (e.target.tagName === 'IMG' && e.target.closest('.cover')) { if (e.target.naturalWidth < 20) badCover(e.target, true); else working.add(hostOf(e.target.src)); } }, true);
const stars = b => `<span class="st" style="--p:${(b.rating || 0) * 20}%" role="img" aria-label="${rated(b) ? b.rating + ' stars' : 'Not rated'}">★★★★★</span>`;
const opts = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${esc(k)}"${k === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('');
const srcOpts = v => opts({ '': 'Choose', ...Object.fromEntries([...new Set([...SRC, ...all().map(([, b]) => b.source).filter(Boolean)])].map(s => [s, s])), '+other': 'Somewhere else' }, v || '');
const inSeries = b => b.series && b.series + (b.no ? ' #' + b.no : '');
const by = b => [b.author, inSeries(b)].filter(Boolean).join(', ');
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const statusBtns = '<button data-a="reading">Reading</button><button data-a="finished">Finished</button><button data-a="owned">Own it</button><button data-a="want">Want it</button><button data-a="stopped">Did not finish</button>';

// Every time a book was finished, including rereads
const finishes = y => all().flatMap(([id, b]) => [...b.reads, b.status === 'finished' ? b.finished : ''].filter(d => d.startsWith(String(y))).map(d => ({ id, b, d })));

/* ---------- Series ---------- */
function seriesList() {
  const g = new Map();
  for (const [id, b] of all()) if (b.series) { const k = squash(b.series); if (!g.has(k)) g.set(k, { k, name: b.series, mine: [] }); g.get(k).mine.push([id, b]); }
  return [...g.values()].map(s => {
    const list = D.series[s.k]?.books || [];
    const own = h => s.mine.find(([, b]) => (h.no && b.no === h.no) || bookKey(b) === bookKey(h));
    const steps = list.map(h => ({ h, own: own(h) })), done = list.length ? steps.filter(x => x.own?.[1].status === 'finished').length : s.mine.filter(([, b]) => b.status === 'finished').length;
    return { ...s, steps, done, next: steps.find(x => !x.own || !['finished', 'reading', 'stopped'].includes(x.own[1].status)) };
  }).sort((a, b) => Math.max(...b.mine.map(m => m[1].touched)) - Math.max(...a.mine.map(m => m[1].touched)));
}
const nextRow = (s, label = 'Next in ' + s.name) => { const n = s.next, b = n.own?.[1] || n.h; return `<div class="next" data-k="${esc(s.k)}">${n.own ? coverBtn(n.own[0], b, 1) : coverPic(b, 1)}<div><b>${esc(b.title)}</b><br><span class="soft small">${esc(label)}</span></div>${n.own ? `<button data-start="${esc(n.own[0])}">Start</button>` : '<button data-wantnext>Want it</button>'}</div>`; };

/* Quietly fills in missing covers and series lists, one at a time so the free catalogs are not flooded */
let filling = false; const tries = {}, deadCovers = new Set();
const needsCover = ([id, b]) => !b.cover && b.v < 3 && (tries[id] || 0) < 3;
async function backfill() {
  if (filling || !navigator.onLine) return; filling = true;
  try {
    for (let n = 1; ; n++) {
      let wait = 4000;
      const list1 = seriesList().find(s => Date.now() - (D.series[s.k]?.at || 0) > 30 * DAY);
      const job = list1 && n % 3 === 0 ? null : all().find(needsCover) || all().find(([id, b]) => (tries[id] || 0) < 3 && (b.v < 2 || ((!b.cover || !b.pages || waiting(b)) && Date.now() - b.looked > 14 * DAY)));
      const ser = !job && list1; // every third turn goes to a series list, so they don't wait behind a big import
      if (job) {
        const [id, b] = job, { book: h, busy } = await lookUp(b), now = D.books[id];
        tries[id] = (tries[id] || 0) + 1;
        if (now) {
          // Only call it settled if every catalog really answered
          const settled = !busy || !!(now.cover || h?.cover);
          D.books[id] = { ...now, looked: settled ? Date.now() : now.looked, v: settled ? 3 : now.v, moods: h?.moods?.length ? h.moods : now.moods, release: h?.release || now.release, cover: now.cover || h?.cover || '', pages: now.pages || h?.pages || 0, ...(!now.pages && h?.pages && now.page && now.status !== 'finished' ? { progress: pctOf(now.page, h.pages) } : {}), series: now.series || h?.series || '', no: now.no || (now.series ? '' : h?.no) || '', year: now.year || String(h?.year || '') };
        }
        if (busy) wait = 45000; // told to slow down, so give the catalogs a rest
      } else if (ser) {
        const list = await seriesBooks(ser.name).catch(() => null);
        D.series[ser.k] = { at: list ? Date.now() : Date.now() - 29 * DAY, books: list || D.series[ser.k]?.books || [] };
      } else break;
      store(); draw(true); await new Promise(r => setTimeout(r, wait));
    }
  } finally { filling = false; draw(true); }
}
// A cover address that doesn't load, or loads as a blank dot, is looked up again
// If its server isn't answering at all, that's an outage: keep the address and try again next time
function badCover(img, blank) {
  const src = img.getAttribute('src'); img.remove();
  if (!navigator.onLine || deadCovers.has(src) || !src.startsWith('https:') || (!blank && !working.has(hostOf(src)))) return; deadCovers.add(src);
  let n = 0; for (const [id, b] of all()) if (b.cover === src || lite(b.cover) === src) { D.books[id] = { ...b, cover: '', v: 2 }; n++; }
  if (n) { store(); backfill(); }
}

/* ---------- Screens ---------- */
let view = 'home', tab = 'all', hits = [], cur = null, year = new Date().getFullYear();
function go(v) {
  view = v; if (v !== 'library' && sel) selecting(false); for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== 'v-' + v;
  for (const b of $('nav').children) b.toggleAttribute('aria-current', b.dataset.v === v);
  scrollTo(0, 0); draw(); if (v === 'add' && !hits.length) $('q').focus();
}
$('nav').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { if (b.dataset.v === 'readers' && view === 'readers') P.page = null; go(b.dataset.v); } };
// Leaves the screen alone when nothing changed, so covers don't blink
function put(el, html) { if (el.shown !== html) el.innerHTML = el.shown = html; }
// quiet: a background update, which must never close a menu someone has open
function draw(quiet) {
  if (batching) return;
  const rows = () => [...document.querySelectorAll('.view:not([hidden]) .strip')].map(e => [e.closest('section,article')?.querySelector('h2')?.textContent, e]), at = new Map(rows().map(([k, e]) => [k, e.scrollLeft]));
  ({ home: drawHome, library: drawLibrary, add: () => { drawHits(quiet === true); put($('recs'), hits.length ? '' : recsBlock() + newsBlock()); }, year: drawYear, readers: () => drawReaders(), bell: () => drawBell() })[view]();
  for (const [k, e] of rows()) if (at.get(k)) e.scrollLeft = at.get(k); // sideways rows stay where you left them
}

function drawHome() {
  const h = new Date().getHours(), part = h < 5 ? 'Up late' : h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening';
  $('hello').textContent = D.name ? part + ', ' + D.name : 'Between Pages';
  const B = all(), open = readingNow(), now = open.filter(([, b]) => !b.hide), Y = new Date().getFullYear(), done = finishes(Y).length, goal = D.goals[Y];
  const install = !isPhone || installed || skipInstall ? '' : `<div class="panel empty"><h2>Put Between Pages on your Home Screen</h2>${ANDROID
    ? (installEvent ? '<p>It opens like any other app and works offline.</p><button class="go" data-do="install">Install Between Pages</button>' : '<p>Tap the three dots in Chrome, then <b>Add to Home screen</b>. It opens like any other app and works offline.</p>')
    : '<p>Tap the Share button in Safari, then <b>Add to Home Screen</b>. Open it from the new icon and add your books there.</p><p class="soft small">Books added here in Safari stay in Safari. They won’t show up in the app.</p>'}<button class="link" data-do="skip">${ANDROID ? 'Not now' : 'Just look around'}</button></div>`;
  const reading = now.length ? now.map(([id, b]) => `<article class="now" data-id="${esc(id)}">${coverBtn(id, b)}<div><h2><button class="tt" data-open="${esc(id)}">${esc(b.title)}</button></h2><p class="soft">${esc(b.author)}</p>${b.series ? `<p class="soft small">${esc(inSeries(b))}</p>` : ''}${progLine(b)}${forecast(id, b) ? `<p class="soft small">${forecast(id, b)}</p>` : ''}<div class="row"><button class="go" data-log="${esc(id)}">Update progress</button><button class="icon" data-nowmore="${esc(id)}" aria-label="More for ${esc(b.title)}">•••</button>${D.session?.id === id ? '<button data-do="stop">Stop <span class="clock"></span></button>' : `<button data-timer="${esc(id)}">Start timer</button>`}<button data-done>Finished</button></div></div></article>`).join('') + '<button class="link" data-do="nowbooks" style="margin-top:14px">Choose books for this page</button>'
    : open.length ? `<div class="panel empty"><h2>No books on this page</h2><p class="soft">You’re reading ${plural(open.length, 'book')}. Pick what shows up here.</p><button class="go" data-do="nowbooks">Choose books</button></div>`
    : `<div class="panel empty"><h2>${B.length ? 'Nothing open right now' : 'Start with the book you’re reading'}</h2>${B.length ? '' : '<p class="soft">Quick start takes a minute: tap books you’ve loved and get recommendations. Or search for a book, or bring your history over from Goodreads.</p>'}<div class="row">${B.length ? '' : '<button class="go" data-do="quickstart">Quick start</button>'}<button ${B.length ? 'class="go" ' : ''}data-do="add">${B.length ? 'Add a book' : 'Find a book'}</button>${B.length ? '' : '<button data-do="guide">Bring in my Goodreads</button>'}</div>${B.length ? '' : '<button class="link" data-do="haveit">I already use Between Pages</button>'}</div>`;
  const toStart = B.filter(([, b]) => (b.status === 'owned' || b.status === 'want') && !waiting(b)), nexts = seriesList().filter(s => s.next && s.done).slice(0, 3);
  put($('home'), '<div class="lead">' + movedCard() + install + (broken ? '<div class="nudge"><p>Your saved books couldn’t be read, so Between Pages is not saving over them. Close the app and open it again.</p></div>' : '') + (install && !B.length ? '' : checkIn(now) + reading) + (D.guide ? `<div class="nudge"><p>You’re on step ${D.guide.step + 1} of ${GUIDE[D.guide.path].length} of bringing in your Goodreads.</p><div class="row"><button class="go" data-do="guide">Pick up where I left off</button><button class="link" data-do="unguide">Never mind</button></div></div>` : '') + nudges(B)
    + '</div><div class="side">' + (B.length ? streakBlock() + comingSoon(B) : '')
    + (B.length ? goalBlock(Y, done, goal) : '')
    + (nexts.length ? `<section class="block"><h2>Next in your series</h2><div style="display:grid;gap:14px">${nexts.map(s => nextRow(s)).join('')}</div></section>` : '')
    + '</div><div class="rest">'
    + (toStart.length ? `<section class="block"><h2>Waiting on your shelf</h2><div class="strip">${toStart.slice(0, 15).map(([id, b]) => coverBtn(id, b)).join('')}</div><div class="row"><button class="go" data-do="pick">Pick my next read</button><button data-do="wheel">Spin the wheel</button></div></section>` : '') + recsStrip() + (B.length ? '<p style="margin-top:28px"><button class="link small" data-do="feedback">Send feedback</button></p>' : '') + '</div>');
  $('home').classList.toggle('bare', !B.length);
  tick();
}
// From mid-December, someone without a goal is asked about next year instead
const lateYear = () => today().slice(5) >= '12-15';
function goalBlock(Y, done, goal) {
  const box = (y, html) => `<section class="block"><h2>${y} goal</h2><div class="panel goal">${html}</div></section>`, next = lateYear() ? D.goals[Y + 1] : 0;
  if (goal) return box(Y, `<div class="sw"><p><b>${done}</b> of ${plural(goal, 'book')}</p><button data-do="goal">Change</button></div><div class="bar"><i style="width:${Math.min(100, done / goal * 100)}%"></i></div><p class="soft">${pace(done, goal)}</p>`);
  if (next) return box(Y + 1, `<div class="sw"><p><b>${next}</b> ${next === 1 ? 'book' : 'books'}</p><button data-do="goal">Change</button></div><p class="soft">Starts January 1.</p>`);
  const y = lateYear() ? Y + 1 : Y, n = finishes(y - 1).length, was = D.goals[y - 1]; if (D.nogoal >= y) return '';
  const ask = !n ? `How many books do you want to read in ${y}?` : `${y > Y ? 'You’ve' : 'You'} finished ${was ? n + ' of ' + plural(was, 'book') : plural(n, 'book')} ${y > Y ? 'this year' : 'in ' + (y - 1)}. How many in ${y}?`;
  return box(y, `<p>${y === Y && done ? 'You’ve finished ' + plural(done, 'book') + ' this year.' : ask}</p><div class="row"><button data-do="goal">Set a goal</button><button class="link" data-do="nogoal">No thanks</button></div>`);
}
function pace(done, goal) {
  if (done >= goal) return done > goal ? plural(done - goal, 'book') + ' past your goal.' : 'Goal reached.';
  const d = new Date(), start = new Date(d.getFullYear(), 0, 1), end = new Date(d.getFullYear() + 1, 0, 1), gap = done - Math.floor(goal * (d - start) / (end - start));
  return gap > 0 ? plural(gap, 'book') + ' ahead of pace.' : gap < 0 ? plural(goal - done, 'book') + ' to go.' : 'Right on pace.';
}

/* Check-ins: a week without news, a finished book with no rating, an old backup */
function nudges(B) {
  const now = Date.now(), L = [], ago = t => Math.floor((now - t) / DAY), U = unrated(), Q = overdue();
  for (const [id, b] of B) {
    if (Q.length === 1 && Q[0][0] === id) L.push(`<div class="nudge" data-id="${esc(id)}"><p>It’s been ${ago(b.touched)} days. Still reading <b>${esc(b.title)}</b>?</p><div class="row"><button class="go" data-n="still">Still reading</button><button data-n="finished">Finished</button><button data-n="stopped">Did not finish</button></div></div>`);
    if (U.length === 1 && U[0][0] === id) L.push(`<div class="nudge" data-id="${esc(id)}"><p>You finished <b>${esc(b.title)}</b> but haven’t rated it.</p><div class="row"><button class="go" data-n="rate">Rate it</button><button class="link" data-n="later">Ask me next week</button></div></div>`);
  }
  if (Q.length > 1) L.push(`<div class="nudge"><p>You haven’t updated <b>${Q.length} books</b> in a week or more. Still reading them?</p><div class="row"><button class="go" data-do="stillall">Yes, all of them</button><button data-do="quietall">Go through them</button></div></div>`);
  if (U.length > 1) L.push(`<div class="nudge"><p><b>${U.length} finished books</b> need a rating.</p><div class="row"><button class="go" data-do="rateall">Rate them</button><button class="link" data-do="ratelater">Later</button><button class="link" data-do="ratenever">Don’t ask</button></div></div>`);
  for (const [id, b] of B) if (b.release && !waiting(b) && ['want', 'owned'].includes(b.status)) L.unshift(`<div class="nudge" data-id="${esc(id)}"><p><b>${esc(b.title)}</b> is out${daysTo(b.release) ? '' : ' today'}.</p><div class="row"><button class="go" data-n="reading">Start it</button><button data-n="own">I have it</button><button class="link" data-n="seen">Not yet</button></div></div>`);
  const last = Math.max(0, ...B.map(([, b]) => b.touched));
  if (B.length && !B.some(([, b]) => b.status === 'reading') && now - last >= WEEK && now > D.snooze) L.push(`<div class="nudge"><p>No updates in ${ago(last)} days. Reading anything new?</p><div class="row"><button class="go" data-do="add">Add a book</button><button class="link" data-n="quiet">Ask me next week</button></div></div>`);
  if (SAFARITAB && !D.owner && B.length >= 3 && now > D.snooze) L.unshift(`<div class="nudge"><p>Safari can erase books kept in a tab if you don’t visit for a week. ${isPhone ? 'Add Between Pages to your Home Screen, or make' : 'Make'} a free account to keep them safe.</p><div class="row"><button class="go" data-do="toaccount">Make an account</button><button class="link" data-n="quiet">Ask me next week</button></div></div>`);
  else if (!D.owner && B.length >= 5 && D.changes >= 10 && now - D.backedUp > 30 * DAY && now > D.snooze) L.push(`<div class="nudge"><p>Your books live only on this ${DEV}. Save a backup copy?</p><div class="row"><button class="go" data-do="backup">Back up now</button><button class="link" data-n="quiet">Ask me next week</button></div></div>`);
  if (+today().slice(8) <= (yearOver() ? 31 : 7) && D.recap !== today().slice(0, 7) && (yearOver() || monthHas(lastMonth()))) L.unshift(`<div class="nudge"><p>Your ${yearOver() || monthName(lastMonth())} in books is ready.</p><div class="row"><button class="go" data-do="recap">See it</button><button class="link" data-do="norecap">Not now</button></div></div>`);
  return L.slice(0, 3).join('') + (L.length > 3 ? `<p class="soft small" style="margin-top:10px">${L.length - 3} more after these.</p>` : '');
}

function drawLibrary() {
  const B = all(), n = s => B.filter(([, b]) => b.status === s).length, S = seriesList(), f = document.activeElement?.id;
  $('tabs').innerHTML = [['all', 'All ' + B.length], ['series', 'Series ' + S.length], ...Object.entries(ST).filter(([k]) => n(k) || tab === k).map(([k, t]) => [k, t + ' ' + n(k)]), ...shelves().map(s => ['@' + s, s + ' ' + B.filter(([, b]) => b.shelves.includes(s)).length])].map(([k, t]) => `<button id="t-${esc(k)}" data-tab="${esc(k)}" aria-pressed="${tab === k}">${esc(t)}</button>`).join('');
  if (f?.startsWith('t-')) $(f)?.focus({ preventScroll: true });
  if (tab[0] === '@' && !shelves().includes(tab.slice(1))) { tab = 'all'; return drawLibrary(); }
  $('tools').hidden = tab === 'series' || !B.length; $('selb').hidden = tab === 'series' || !B.length;
  if (tab === 'series') {
    put($('list'), S.map(s => `<article class="ser"><h2>${esc(s.name)}</h2>${s.steps.length ? `<p class="soft">${s.done} of ${s.steps.length} read</p><div class="dots">${s.steps.map(x => `<i class="${x.own?.[1].status === 'finished' ? 'r' : x.own?.[1].status === 'reading' ? 'n' : ''}"></i>`).join('')}</div>` : `<p class="soft">${s.done} read, ${s.mine.length} in your library</p>`}${s.next ? nextRow(s, 'Next up') + `<div><button data-allread="${esc(s.k)}">I’ve read them all</button></div>` : ''}<div class="strip" style="padding-bottom:6px">${s.mine.sort((a, b) => a[1].no - b[1].no).map(([id, b]) => coverBtn(id, b)).join('')}</div></article>`).join('') || '<p class="soft">Add a book that’s part of a series and it shows up here with what’s next.</p>');
    return;
  }
  const sv = $('src').value; put($('src'), opts({ '': 'Any source', ...Object.fromEntries([...new Set(B.map(([, b]) => b.source).filter(Boolean))].sort().map(s => [s, s])) }, sv));
  const q = squash($('flt').value), so = $('sort').value;
  const rows = B.filter(([, b]) => (tab === 'all' || b.status === tab || (tab[0] === '@' && b.shelves.includes(tab.slice(1)))) && (!$('src').value || b.source === $('src').value) && (!q || squash([b.title, b.author, b.series, b.tags.join(' '), b.shelves.join(' '), b.review].join(' ')).includes(q)))
    .sort(([, a], [, b]) => so === 'rating' ? (b.rating ?? -1) - (a.rating ?? -1) : so === 'title' ? a.title.localeCompare(b.title) : so === 'author' ? a.author.localeCompare(b.author) : b.touched - a.touched);
  const left = filling ? all().filter(needsCover).length : 0;
  put($('list'), (tab[0] === '@' ? '<p style="margin:-6px 0 12px"><button class="link small" data-do="editshelf">Rename or delete this shelf</button></p>' : '') + (rows.length ? (left ? `<p class="soft small" style="margin-bottom:14px">Finding covers, ${left} to go. Keep Between Pages open and they’ll fill in.</p>` : '') + `<div class="grid">${rows.map(([id, b]) => `<div class="cell">${sel ? coverBtn(id, b).replace('<button ', `<button aria-pressed="${sel.has(id)}" `) : coverBtn(id, b)}<p>${esc(b.title)}</p>${rated(b) ? stars(b) + ' <small>' + b.rating + '</small>' : `<small>${b.status === 'reading' && b.progress ? b.progress + '% read' : ST[b.status]}</small>`}${b.status === 'reading' ? `<div class="bar mini"><i style="width:${b.progress}%"></i></div>` : ''}</div>`).join('')}</div>`
    : `<div class="panel empty"><p>${B.length ? 'No books match.' : 'Your library is empty.'}</p>${B.length ? '' : '<button class="go" data-do="add">Find a book</button>'}</div>`));
}
$('tabs').onclick = e => { const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; draw(); } };
$('flt').oninput = $('src').onchange = $('sort').onchange = () => draw();

function drawYear() {
  const Y = new Date().getFullYear(), years = [...new Set([Y, ...all().flatMap(([, b]) => [...b.reads, b.finished].filter(Boolean).map(d => +d.slice(0, 4)))])].sort((a, b) => b - a);
  if (!years.includes(year)) year = Y;
  put($('yr'), opts(Object.fromEntries(years.map(y => ['y' + y, y])), 'y' + year));
  const F = finishes(year), uniq = [...new Map(F.map(f => [f.id, f])).values()], pages = F.reduce((a, f) => a + f.b.pages, 0), R = uniq.filter(f => rated(f.b));
  if (!F.length) { $('year').innerHTML = `<div class="panel empty"><h2>No finished books in ${year} yet</h2><p class="soft">Mark a book finished and your stats start here. Books need a finish date to count.</p>${finishes(year - 1).length ? `<button class="go" data-do="lastyear">See my ${year - 1}</button>` : ''}</div>${D.days.length ? '<button class="big" data-do="sharemonth" style="margin-top:14px">Share a month</button>' : ''}`; return; }
  const m = Array(12).fill(0); F.forEach(f => m[+f.d.slice(5, 7) - 1]++); const top = Math.max(...m);
  const count = pick => { const c = {}; for (const f of uniq) for (const k of [].concat(pick(f.b)).filter(Boolean)) c[k] = (c[k] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 5); };
  const bars = (t, L) => L.length ? `<section class="block"><h2>${t}</h2>${L.map(([k, v]) => `<div class="hb"><span>${esc(k)}</span><span>${v}</span><div class="bar"><i style="width:${v / L[0][1] * 100}%"></i></div></div>`).join('')}</section>` : '';
  const best = [...R].sort((a, b) => b.b.rating - a.b.rating).slice(0, 6), sp = uniq.filter(f => f.b.spice != null), dnf = all().filter(([, b]) => b.status === 'stopped').length;
  const mins = D.log.filter(l => l.d.startsWith(String(year))).reduce((a, l) => a + l.m, 0);
  $('year').innerHTML = `<div class="panel figs"><div><b>${F.length}</b><span class="soft">${F.length === 1 ? 'book' : 'books'}</span></div><div><b>${pages.toLocaleString()}</b><span class="soft">pages</span></div><div><b>${R.length ? (R.reduce((a, f) => a + f.b.rating, 0) / R.length).toFixed(2) : '–'}</b><span class="soft">avg stars</span></div></div>
  <button class="go big" data-do="shareyear" style="margin-top:14px">Share my year</button><button class="big" data-do="sharemonth" style="margin-top:10px">Share a month</button>
  <section class="block"><h2>By month</h2><div class="months">${m.map((v, i) => `<div>${v || ''}<i style="height:${v / top * 80}px"></i><span class="soft">${'JFMAMJJASOND'[i]}</span></div>`).join('')}</div></section>
  ${best.length ? `<section class="block"><h2>Top rated</h2><div class="strip">${best.map(f => `<div class="cell">${coverBtn(f.id, f.b)}${stars(f.b)} <small>${f.b.rating}</small></div>`).join('')}</div></section>` : ''}
  ${bars('Favorite authors', count(b => b.author))}${bars('Most used tags', count(b => b.tags))}${bars('Where you read', count(b => b.source))}
  <section class="block soft">${[sp.length ? 'Average spice ' + (sp.reduce((a, f) => a + f.b.spice, 0) / sp.length).toFixed(1) + ' of 5.' : '', F.length > uniq.length ? plural(F.length - uniq.length, 'reread') + '.' : '', dnf ? plural(dnf, 'book') + ' in Did not finish, all time.' : '', mins ? hm(mins) + ' timed.' : '', (h => h ? hm(h) + ' of audiobooks.' : '')(F.reduce((a, f) => a + (AUDIO.test(f.b.source) ? f.b.len : 0), 0))].filter(Boolean).join(' ')}</section>`;
}
$('yr').onchange = e => { year = +e.target.value.slice(1); draw(); };

/* ---------- Taps shared by all screens ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset, id = t.closest('[data-id]')?.dataset.id;
  if (d.open) return openBook(d.open);
  if (d.start) return save(d.start, { status: 'reading' }, 'Enjoy it.');
  if ('done' in d && id) return finish(id);
  if ('wantnext' in d) { const s = seriesList().find(s => s.k === t.closest('[data-k]').dataset.k); if (s?.next) { add({ ...s.next.h, cover: '' }, 'want'); toast('Added ' + s.next.h.title + '.'); } return; }
  if (d.n === 'still') save(id, {}, 'Noted.');
  if (d.n === 'finished') return finish(id);
  if (d.n === 'stopped') { save(id, { status: 'stopped' }); openBook(id); }
  if (d.n === 'reading') save(id, { status: 'reading', release: '' }, 'Enjoy it.');
  if (d.n === 'own') save(id, { status: 'owned', release: '' }, 'Moved to Owned.');
  if (d.n === 'seen') save(id, { release: '' });
  if (d.n === 'rate') openBook(id);
  if (d.n === 'later') { D.books[id].snooze = Date.now() + WEEK; store(); draw(); }
  if (d.n === 'quiet') { D.snooze = Date.now() + WEEK; store(); draw(); }
  if (d.path) { D.guide = { path: d.path, step: 0 }; store(); draw(); return guide(); }
  if (d.allread) return readAll(d.allread);
  if (d.timer) return startTimer(d.timer);
  if (d.log) return logSheet(d.log);
  if (d.nowmore) return nowMore(d.nowmore);
  if (d.shownow) { const on = D.books[d.shownow].hide; save(d.shownow, { hide: !on }); t.setAttribute('aria-checked', on); return; }
  if (d.noteon) return noteOn(d.noteon);
  if (d.offnow) { $('sheet').close(); return save(d.offnow, { hide: true }, 'Taken off this page. It’s still in your library.'); }
  if (d.stopbook) { $('sheet').close(); return stopBook(d.stopbook); }
  if ('eye' in d) return showPass(t);
  if ('mood' in d) return pickMood(d.mood);
  if (SOCIAL[d.do]) return SOCIAL[d.do]();
  if (d.do) ({ add: () => { $('sheet').close(); go('add'); }, settings, goal: goalSheet, pick, backup, install: async () => { const e = installEvent; installEvent = null; e?.prompt(); if ((await e?.userChoice)?.outcome === 'accepted') skipInstall = true; draw(); }, scan, snap, stop: stopTimer, nowbooks: nowBooks, readyes: readYes, readno: () => { D.notToday = today(); store(); draw(); }, logcur: () => logSheet(cur), dnfcur: () => { flush(); stopBook(cur); }, shareyear: () => shareSheet('year', year), lastyear: () => { year--; draw(); scrollTo(0, 0); }, nogoal: () => { D.nogoal = new Date().getFullYear() + (lateYear() ? 1 : 0); store(); draw(); toast('Okay. You can set one in Settings.'); }, noaim: () => { D.noaim = true; store(); draw(); toast('Okay. You can set one in Settings.'); }, stillall: stillAll, quietall: quietAll, sharemonth: monthSheet, recap: () => { D.recap = today().slice(0, 7); store(); yearOver() ? shareSheet('year', yearOver()) : shareSheet('month', lastMonth()); draw(); }, norecap: () => { D.recap = today().slice(0, 7); store(); draw(); }, sharebook: () => { const id = cur; $('dlg').close(); shareSheet('book', id); }, cover: coverSheet, skip: () => { skipInstall = true; draw(); }, close: () => $('sheet').close(), restore: () => choose(restore), import: () => choose(importCSV), guide, unpath: () => { D.guide = null; store(); draw(); guide(); }, unguide: () => { D.guide = null; store(); draw(); }, back: () => step(-1), next: () => step(1), copy: copyLink, seerecs: () => SOCIAL_seerecs(), recsagain: () => makeRecs(true), seeall: () => { $('sheet').close(); tab = 'all'; go('library'); } })[d.do]();
});

// Opens the book to rate it, with a way back if it was a slip
function finish(id, patch) { openBook(id); save(id, { ...patch, status: 'finished' }, 'Marked finished.'); fill(); }

/* ---------- One book ---------- */
const PEPPER = '<svg viewBox="0 0 24 24"><path d="M8 8c-3 4-3 9 2 12 5-1 9-6 8-13-3-2-7-2-10 1z"/><path d="M14 6c0-2 1-3 3-3"/></svg>';
const hint = (id, t) => { $(id).textContent = t; }; // the short summary beside each closed section
let opened = null; // how the book looked when its page was opened
function keepQuote() { const q = $('qn').value.trim(); $('qn').value = ''; if (q && D.books[cur]) save(cur, { quotes: [...D.books[cur].quotes, q] }); }
function openBook(id) { if (!D.books[id]) return; if (cur && cur !== id) { flush(); keepQuote(); keepNote(); } if (cur !== id) { opened = D.books[id]; document.querySelectorAll('.secs details').forEach(d => d.open = false); } cur = id; fill(); if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; $('dx').focus({ preventScroll: true }); }
function rateUI(v) { $('rs').style.setProperty('--p', (v || 0) * 20 + '%'); $('rr').value = v || 0; $('rr').setAttribute('aria-valuetext', v == null ? 'Not rated' : v + ' stars'); $('rn').textContent = v == null ? 'Rate it' : v; $('rc').hidden = v == null; }
// A plain search link. Amazon limits showing its prices, so none appear here.
const amazon = b => 'https://www.amazon.com/s?k=' + encodeURIComponent((b.title + ' ' + b.author).trim()) + '&i=stripbooks';
// Libby's own search site. It lists what libraries carry, not whether yours has a copy in.
const library = b => 'https://www.overdrive.com/search?q=' + encodeURIComponent((b.title + ' ' + b.author).trim());
function fill() {
  const b = D.books[cur]; if (!b) return;
  $('dc').innerHTML = coverPic(b); $('dt').textContent = b.title; $('da').innerHTML = [b.author, inSeries(b), b.pages ? b.pages + ' pages' : ''].filter(Boolean).map(esc).join('<br>');
  const unread = ['want', 'owned'].includes(b.status) && !rated(b) && !b.review; $('rate').hidden = $('rvl').hidden = unread;
  rateUI(b.rating); if (document.activeElement !== $('rv')) $('rv').value = b.review;
  $('ds').innerHTML = opts(ST, b.status); $('dw').innerHTML = srcOpts(b.source); $('ol').hidden = true;
  $('pl').innerHTML = b.status === 'reading' ? progLine(b) + '<div class="row"><button class="go" data-do="logcur">Update progress</button><button data-do="dnfcur">Did not finish</button></div>' : b.status === 'stopped' && b.progress ? '<h3>Where you stopped</h3>' + progLine(b) : ''; $('pl').hidden = !$('pl').innerHTML;
  $('buy').innerHTML = b.status === 'want' ? `<a class="btn" href="${esc(amazon(b))}" target="_blank" rel="noopener noreferrer">Find it on Amazon</a><a class="btn" href="${esc(library(b))}" target="_blank" rel="noopener noreferrer">Borrow it free</a>` : ''; fillShelves(b); fillNotes(b); $('buy').hidden = b.status !== 'want';
  $('dnl').hidden = b.status !== 'stopped'; $('dn').value = b.dnf;
  $('sp').innerHTML = [1, 2, 3, 4, 5].map(i => `<button data-sp="${i}" class="${b.spice >= i && b.spice ? 'on' : ''}" aria-label="Spice ${i}" aria-pressed="false">${PEPPER}</button>`).join('') + `<span class="soft">${b.spice == null ? '' : b.spice + ' of 5'}</span>`;
  $('sp').querySelectorAll('button').forEach(x => x.removeAttribute('aria-pressed'));
  const used = {}; all().forEach(([, x]) => x.tags.forEach(t => used[t] = (used[t] || 0) + 1));
  $('tg').innerHTML = [...new Set([...b.tags, ...Object.keys(used).sort((x, y) => used[y] - used[x]), ...TAGS])].map(t => `<button data-t="${esc(t)}" aria-pressed="${b.tags.includes(t)}">${esc(t)}</button>`).join('');
  $('qt').innerHTML = b.quotes.map((q, i) => `<blockquote>${esc(q)}<span class="row"><button class="link" data-qs="${i}">Share as an image</button><button class="link" data-q="${i}">Remove</button></span></blockquote>`).join('');
  hint('h-tg', b.tags.join(', ')); hint('h-shv', b.shelves.join(', ')); hint('h-qt', b.quotes.length || ''); hint('h-d', b.finished ? 'Finished ' + pretty(b.finished) : b.started ? 'Started ' + pretty(b.started) : '');
  $('soc').innerHTML = shareBox(b); $('soc').hidden = !$('soc').innerHTML; $('e-rel').value = b.release; $('d1').value = b.started; $('d2').value = b.finished; $('d2').parentElement.hidden = b.status !== 'finished'; $('d1').max = $('d2').max = today();
  $('rr2').innerHTML = (b.reads.length ? `<p class="soft">Also finished ${b.reads.map(d => new Date(d + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })).join(', ')}</p>` : '') + (b.status === 'finished' ? '<button data-again>Read it again</button>' : '');
  $('e-title').value = b.title; $('e-author').value = b.author; $('e-series').value = b.series; $('e-no').value = b.no; $('e-pages').value = b.pages || '';
}
const setR = v => { v = v == null ? null : Math.min(5, Math.max(0, Math.round(v * 4) / 4)); rateUI(v); save(cur, { rating: v }); }, nowR = () => D.books[cur].rating ?? 0;
$('rr').oninput = e => rateUI(+e.target.value); $('rr').onchange = e => setR(+e.target.value);
$('rm').onclick = () => setR(nowR() - .25); $('rp').onclick = () => setR(nowR() + .25); $('rc').onclick = () => setR(null);
let rt; const flush = () => { clearTimeout(rt); const b = D.books[cur]; if (b && b.review !== $('rv').value) save(cur, { review: $('rv').value }); };
$('rv').oninput = () => { clearTimeout(rt); rt = setTimeout(flush, 600); }; $('rv').onblur = flush;
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { flush(); if (!document.hidden) { draw(); backfill(); } });
$('ds').onchange = e => { flush(); save(cur, { status: e.target.value }); fill(); };
$('dw').onchange = e => { if (e.target.value === '+other') { $('ol').hidden = false; $('ow').value = ''; $('ow').focus(); } else { $('ol').hidden = true; save(cur, { source: e.target.value }); } };
$('ow').onchange = e => { const v = e.target.value.trim(); if (v) { save(cur, { source: v }); fill(); } };
$('dn').onchange = e => save(cur, { dnf: e.target.value.trim() });
$('sp').onclick = e => { const i = +e.target.closest('[data-sp]')?.dataset.sp; if (i) { const s = D.books[cur].spice; save(cur, { spice: s === i ? (i === 1 ? 0 : null) : i }); fill(); } }; // tap 1 twice for "none"
$('tg').onclick = e => { const t = e.target.closest('[data-t]')?.dataset.t; if (t) { const g = D.books[cur].tags; save(cur, { tags: g.includes(t) ? g.filter(x => x !== t) : [...g, t] }); fill(); } };
$('tf').onsubmit = e => { e.preventDefault(); const t = $('tn').value.trim(), g = D.books[cur].tags; if (t && !g.includes(t)) save(cur, { tags: [...g, t] }); $('tn').value = ''; fill(); };
$('qf').onsubmit = e => { e.preventDefault(); const q = $('qn').value.trim(); if (q) save(cur, { quotes: [...D.books[cur].quotes, q] }); $('qn').value = ''; fill(); };
$('qt').onclick = e => { const s = e.target.closest('[data-qs]')?.dataset.qs; if (s != null) { const id = cur; $('dlg').close(); return shareSheet('quote', { id, i: +s }); } const i = e.target.closest('[data-q]')?.dataset.q; if (i != null) { save(cur, { quotes: D.books[cur].quotes.filter((_, n) => n !== +i) }, 'Quote removed.'); fill(); } };
// Dates have to make sense: nothing in the future, and never finished before it was started
$('d1').onchange = e => { const v = date(e.target.value), b = D.books[cur], no = v > today() ? 'That date hasn’t happened yet.' : v && b.status === 'finished' && b.finished && v > b.finished ? 'That’s after the day you finished it.' : ''; if (no) toast(no); else save(cur, { started: v }); fill(); };
$('d2').onchange = e => { const v = date(e.target.value), b = D.books[cur]; if (v > today()) toast('That date hasn’t happened yet.'); else { const early = v && b.started > v; save(cur, { finished: v, ...(early ? { started: '' } : {}) }); if (early) toast('Start date cleared, since it was later than that.'); } fill(); };
$('rr2').onclick = e => { if (e.target.closest('[data-again]')) { flush(); save(cur, { status: 'reading', again: true }, 'Started a reread.'); fill(); } };
for (const [id, f] of [['e-title', 'title'], ['e-author', 'author'], ['e-series', 'series'], ['e-no', 'no'], ['e-pages', 'pages']]) $(id).onchange = e => {
  const v = e.target.value.trim(); if (f === 'title' && !v) return fill();
  save(cur, { [f]: f === 'pages' ? Math.min(20000, Math.max(0, parseInt(v) || 0)) : v, looked: 0 }); fill(); backfill();
};
$('e-rel').onchange = e => save(cur, { release: date(e.target.value) });
$('dx').onclick = () => $('dlg').close();
$('dlg').onclose = () => { if ($('dlg').open) return; flush(); const id = cur, b = D.books[id], fresh = b && opened && b.review && b.review !== opened.review; keepQuote(); keepNote(); cur = null; opened = null; document.body.append($('toast')); if (fresh && !$('sheet').open) toast('Review saved.', 'Share it', () => { shareOpts.review = true; shareSheet('book', id); }); };
$('sheet').onclose = () => { if ($('sheet').open) return; stopCamera(); // reopened already? leave it alone
  $('sb').innerHTML = ''; document.body.append($('toast')); };
$('del').onclick = () => { flush(); const id = cur, b = D.books[id]; $('dlg').close(); delete D.books[id]; D.gone[id] = Date.now(); if (b.shared) queueReview(id, null, b); if (D.session?.id === id) D.session = null; store(); draw(); toast('Removed ' + b.title + '.', 'Undo', () => { D.books[id] = { ...b, touched: Date.now() }; delete D.gone[id]; if (b.shared) queueReview(id, b, null); store(); draw(); }); };
for (const d of [$('dlg'), $('sheet')]) d.addEventListener('click', e => { if (e.target === d) d.close(); });

/* ---------- Adding books ---------- */
let round = 0;
$('ff').onsubmit = async e => {
  e.preventDefault(); const q = $('q').value.trim(); if (!q) return; $('q').blur();
  const isbn = q.replace(/[\s-]/g, ''); if (/^(97[89]\d{10}|\d{9}[\dxX])$/.test(isbn)) return findISBN(isbn);
  const me = ++round; hits = []; drawHits(); $('msg').textContent = 'Searching…';
  try {
    const r = await searchBooks(q); if (me !== round) return; hits = r;
    $('msg').textContent = r.length ? '' : 'No match for “' + q + '”. Check the spelling, or type it in yourself.';
  } catch (x) { if (me === round) $('msg').textContent = navigator.onLine ? 'The book catalogs didn’t answer. Try again in a minute.' : 'You’re offline. Search works again once you’re connected.'; }
  drawHits();
};
function drawHits(quiet) {
  if (quiet && document.activeElement?.matches('#hits select')) return;
  put($('hits'), hits.map((h, i) => { const s = same(h); return `<div class="hit" data-i="${i}">${s ? coverBtn(s[0], s[1], 1) : coverPic(h, 1)}<div><b>${esc(h.title)}</b><br><span class="soft">${esc([by(h), h.release ? '' : h.year].filter(Boolean).join(', '))}</span>${h.release ? `<br><span class="small">Out ${pretty(h.release, 1)}, ${plural(daysTo(h.release), 'day')} to go</span>` : ''}<div class="row">${s ? `<span>${ST[s[1].status]}</span><select data-src aria-label="Where you have it">${srcOpts(s[1].source)}</select><button data-open="${esc(s[0])}">Open</button>` : statusBtns}</div></div></div>`; }).join(''));
}
$('hits').onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; const h = hits[e.target.closest('.hit').dataset.i], id = add(h, a); toast('Added ' + h.title + '.', ['finished', 'stopped'].includes(a) ? 'Rate it' : 'Open', () => openBook(id)); };
$('hits').onchange = e => { const id = same(hits[e.target.closest('.hit').dataset.i])[0]; if (e.target.value === '+other') { e.target.value = D.books[id].source; openBook(id); $('dw').value = '+other'; $('ol').hidden = false; $('ow').focus(); } else save(id, { source: e.target.value }); };
$('hand').onclick = () => {
  sheet(`<h2>Type in a book</h2><form id="mf" class="in2"><label>Title<input id="m1" required maxlength="200" autocomplete="off"></label><label>Author<input id="m2" maxlength="200" autocomplete="off"></label><label>Status<select id="m3">${opts(ST, 'reading')}</select></label><div class="row"><button class="go">Add book</button><button type="button" data-do="close">Cancel</button></div></form>`);
  $('m1').value = hits.length ? '' : $('q').value;
  $('mf').onsubmit = e => { e.preventDefault(); const h = { title: $('m1').value.trim(), author: $('m2').value.trim() }; if (!h.title) return; const had = same(h), id = add(h, $('m3').value); $('sheet').close(); toast(had ? 'That one is already in your library.' : 'Added ' + h.title + '.', 'Open', () => openBook(id)); };
};

/* ---------- Sheets ---------- */
function sheet(html) { $('sb').innerHTML = html; if (!$('sheet').open) $('sheet').showModal(); $('sheet').scrollTop = 0; }
function goalSheet() {
  const Y = new Date().getFullYear(), ys = lateYear() && !D.goals[Y] ? [Y + 1] : [Y, Y + 1];
  sheet(`<h2>Reading goal</h2><form id="gf" class="in2">${ys.map(y => `<label>Books in ${y}<input id="g${y}" inputmode="numeric" maxlength="4" value="${D.goals[y] || ''}"></label>`).join('')}<div class="row"><button class="go">Save</button><button type="button" data-do="close">Cancel</button></div></form>`);
  $('gf').onsubmit = e => { e.preventDefault(); for (const y of ys) { const v = parseInt($('g' + y).value); if (v > 0) D.goals[y] = v; else delete D.goals[y]; } D.goalsAt = Date.now(); store(); $('sheet').close(); draw(); };
}
function settings() {
  sheet(`<div class="bh" style="grid-template-columns:minmax(0,1fr) auto"><h2>Settings</h2><button class="go" data-do="close">Done</button></div>
  <label>Your name<input id="nm" maxlength="30" autocomplete="off" value="${esc(D.name)}"></label>
  <div><h3>Color</h3>${themePicker()}</div>
  <div class="set"><h3>Account</h3><p class="soft">${D.owner ? 'Your library is backed up online. Sign in on any phone or computer to get it there.' : 'Free and optional. Backs up your library, and lets you post reviews and follow readers.'}</p><button data-do="readers">${D.owner ? 'Open my account' : 'Set up an account'}</button></div>
  <div class="set"><h3>Goals</h3><div class="row"><button data-do="goal">Books a year</button><button data-do="aim">Daily goal</button></div></div>
  <div class="set"><h3>Bring in your books</h3><p class="soft">Copies your Goodreads history, ratings and reviews included. StoryGraph files work too, and so do Goodreads-style files from Fable or Audible export tools.</p><div class="row"><button data-do="guide">Show me how</button><button data-do="import">I have the file</button></div></div>
  <div class="set"><h3>Backup file</h3><p class="soft">${D.owner ? 'An extra copy you keep yourself.' : 'Your books are only on this ' + DEV + '. ' + (isPhone ? 'Keep a copy in ' + (ANDROID ? 'Google Drive' : 'Files or iCloud Drive') + ' before you switch phones or delete the app.' : 'Keep a copy somewhere safe.')} ${D.backedUp ? 'Last saved ' + new Date(D.backedUp).toLocaleDateString() + '.' : 'None saved yet.'}</p><div class="row"><button data-do="backup">Back up</button><button data-do="restore">Restore from a file</button></div></div>
  <div class="set"><h3>Weekly reminder</h3><p class="soft">Puts a Sunday 7 PM nudge in your calendar.</p><a class="btn" href="reminder.ics">Add the reminder</a></div>
  ${!isPhone && installEvent ? '<div class="set"><h3>Install on this computer</h3><p class="soft">Opens in its own window, like any other app.</p><button data-do="install">Install Between Pages</button></div>' : ''}
  <div class="set"><h3>Help and feedback</h3><div class="row"><button data-do="tour">See the tour</button><button data-do="quickstart">Quick start</button><button data-do="feedback">Send feedback</button></div></div>
  <p class="soft small">Book details come from Open Library and Apple Books, which see what you search for. Without an account, your ratings, reviews and quotes never leave this ${DEV}.<br><a href="privacy.html" target="_blank" rel="noopener" style="color:inherit;display:inline-block;padding:10px 0">Privacy and community rules</a></p>`);
  $('nm').onchange = e => { D.name = e.target.value.trim(); store(); draw(); };
}
$('gear').onclick = settings;

/* ---------- Import guide ---------- */
function guide() {
  if (!D.guide) return sheet(`<div class="bh" style="grid-template-columns:minmax(0,1fr) auto"><h2>Bring in your Goodreads</h2><button data-do="close">Close</button></div><p class="soft">Four quick steps, about five minutes. You can leave and come back anytime.</p><div class="in2" style="padding:0">${isPhone ? `<button class="go big" data-path="phone">Do it on this ${DEV}</button><button class="big" data-path="computer">I’m near a computer<br><span class="soft small">Easiest if one is handy</span></button>` : `<button class="go big" data-path="here">Start</button>`}<button class="link" data-do="import">I already have the file</button></div>`);
  const L = GUIDE[D.guide.path], i = D.guide.step, g = L[i], last = i === L.length - 1;
  sheet(`<div class="bh" style="grid-template-columns:minmax(0,1fr) auto"><div class="dots" role="img" aria-label="Step ${i + 1} of ${L.length}" style="align-self:center">${L.map((_, n) => `<i class="${n <= i ? 'r' : ''}"></i>`).join('')}</div><button data-do="close">Later</button></div>
  <div class="step"><h2>${g.h}</h2><p>${g.p}</p>${g.show ? `<div class="panel show">${g.show}</div>` : ''}${g.btn ? `<button class="go big" data-do="${g.btn[0]}">${g.btn[1]}</button>` : ''}${g.more ? `<p class="soft small">${g.more}</p>` : ''}</div>
  <div class="row" style="justify-content:space-between"><button data-do="${i ? 'back' : 'unpath'}">Back</button>${last ? '' : `<button class="${g.btn ? '' : 'go'}" data-do="next">${g.btn ? 'Next' : 'Done, next'}</button>`}</div>`);
}
function step(n) { D.guide.step = Math.min(GUIDE[D.guide.path].length - 1, Math.max(0, D.guide.step + n)); store(); draw(); guide(); }
async function copyLink() {
  try { await navigator.clipboard.writeText(GOODREADS); const b = document.querySelector('[data-do=copy]'), n = document.querySelector('[data-do=next]'); b.textContent = 'Copied. Now paste it in ' + BROWSER; b.classList.remove('go'); n.textContent = 'Done, next'; n.classList.add('go'); }
  catch (e) { toast('Type this into ' + BROWSER + ': goodreads.com/review/import'); }
}

/* ---------- Backup, restore, import ---------- */
async function backup() {
  const body = JSON.stringify({ app: 'verso', saved: today(), ...D }), name = 'between-pages-backup-' + today();
  const done = () => { D.backedUp = Date.now(); D.changes = 0; store(); draw(); if ($('sheet').open) settings(); toast('Backup saved.'); };
  for (const [ext, type] of [['json', 'application/json'], ['txt', 'text/plain']]) {
    const file = new File([body], name + '.' + ext, { type });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); done(); } catch (e) { if (e.name !== 'AbortError') toast('The backup didn’t save. Try again.'); } return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' })); a.download = name + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); done();
}
let onFile; function choose(fn) { onFile = fn; $('file').value = ''; $('file').click(); }
$('file').onchange = async e => { const f = e.target.files[0]; if (f) { try { onFile(await f.text()); } catch (x) { toast('That file couldn’t be read.'); } } };
// Combines another copy of the library with this one. The newest version of each book wins, and removed books stay removed.
function mergeIn(n) {
  let k = 0; const mine = new Set(Object.keys(D.books));
  for (const [id, t] of Object.entries(n.gone)) { D.gone[id] = Math.max(D.gone[id] || 0, t); if (D.books[id] && D.books[id].touched < t) delete D.books[id]; }
  for (const [id, b] of Object.entries(n.books)) {
    const o = D.books[id]; if (!o && D.gone[id] >= b.touched) continue;
    if (!o || o.touched < b.touched || (o.touched === b.touched && !o.cover && b.cover)) { D.books[id] = b; delete D.gone[id]; k++; }
  }
  const seen = new Set(D.log.map(x => x.t)); D.log.push(...n.log.filter(x => !seen.has(x.t))); D.days = [...new Set([...D.days, ...n.days])];
  for (const [k, v] of Object.entries(n.daily)) D.daily[k] = Math.max(D.daily[k] || 0, v);
  for (const [k, v] of Object.entries(n.heard)) D.heard[k] = Math.max(D.heard[k] || 0, v);
  if (n.aimAt > D.aimAt) { D.aim = n.aim; D.aimAt = n.aimAt; }
  for (const [g, p] of Object.entries(n.picks)) if (!D.picks[g] || D.picks[g].t < p.t) D.picks[g] = p;
  D.seen = Math.max(D.seen, n.seen); D.nope = [...new Set([...D.nope, ...n.nope])].slice(-400); D.name = D.name || n.name; if (n.goalsAt > D.goalsAt) { D.goals = n.goals; D.goalsAt = n.goalsAt; } else if (n.goalsAt === D.goalsAt) D.goals = { ...n.goals, ...D.goals }; D.series = { ...n.series, ...D.series };
  joinTwins(mine); return k;
}
// The same book added on two phones becomes one, keeping what was written on both
function joinTwins(mine = new Set()) {
  const seen = new Map(), key = b => bookKey(b) + '|' + String(b.title).toLowerCase().trim() + '|' + b.no;
  for (const [id, b] of all().sort((x, y) => mine.has(y[0]) - mine.has(x[0]) || x[1].added - y[1].added)) {
    const id0 = seen.get(key(b)); if (!id0) { seen.set(key(b), id); continue; }
    const a = D.books[id0], [n, o] = a.touched >= b.touched ? [a, b] : [b, a], j = { ...n, touched: Date.now(), shared: a.shared || b.shared };
    for (const f of ['author', 'series', 'no', 'year', 'pages', 'cover', 'isbn', 'source', 'review', 'dnf', 'started', 'finished', 'release', 'len', 'pubq']) j[f] ||= o[f];
    for (const f of ['rating', 'spice', 'pct']) j[f] ??= o[f];
    for (const f of ['tags', 'shelves', 'quotes', 'reads', 'moods', 'gen']) j[f] = [...new Set([...n[f], ...o[f]])];
    j.notes = [...n.notes, ...o.notes.filter(x => !n.notes.some(y => y.at === x.at && y.x === x.x))].sort((x, y) => x.at - y.at);
    // A copy you've started or finished says more than one you only want
    const waits = x => ['want', 'owned'].includes(x.status); if (waits(n) && !waits(o)) Object.assign(j, { status: o.status, progress: o.progress, page: o.page, pos: o.pos, hide: o.hide });
    else if (n.status === o.status && o.progress > n.progress) Object.assign(j, { progress: o.progress, page: o.page, pos: o.pos });
    D.books[id0] = tidy(j); delete D.books[id]; D.gone[id] = Date.now(); for (const l of D.log) if (l.id === id) l.id = id0; if (D.session?.id === id) D.session.id = id0;
  }
}
function restore(text) {
  let d; try { d = JSON.parse(text); } catch (e) { } if (d?.app !== 'verso') return toast('That isn’t a Between Pages backup file.');
  const k = mergeIn(clean(d)); broken = false;
  store(); draw(); $('sheet').close(); toast(k ? 'Restored ' + plural(k, 'book') + '.' : 'Everything in that backup is already here.');
}
function parseCSV(t) { // handles commas, quotes and line breaks inside reviews
  const rows = [[]]; let v = '', q = false; t = t.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true;
    else if (c === ',') { rows.at(-1).push(v); v = ''; }
    else if (c === '\n') { rows.at(-1).push(v); v = ''; rows.push([]); }
    else if (c !== '\r') v += c;
  }
  rows.at(-1).push(v); const head = rows.shift().map(h => h.trim());
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
}
// Step 1: read the file, then ask which app the books came from
function importCSV(text) {
  const rows = parseCSV(text), has = h => rows[0] && h in rows[0], sg = has('Read Status');
  if (!has('Title') || !(sg || has('Exclusive Shelf') || has('Bookshelves') || has('Shelves'))) return toast('Between Pages can’t read that file. It needs a Goodreads or StoryGraph style CSV.');
  if (has('Book Id') && has('Exclusive Shelf')) return runImport(rows, false, ''); // straight from Goodreads: no questions needed
  sheet(`<h2>${plural(rows.length, 'book')} in this file</h2><form id="im" class="in2"><label>Where do you have these?<select id="ims">${opts({ '': 'A mix, or not sure', ...Object.fromEntries(SRC.map(s => [s, s])) }, '')}</select></label><p class="soft">Books already in Between Pages keep their ratings and reviews. Only blanks get filled in.</p><div class="row"><button class="go">Bring them in</button><button type="button" data-do="close">Cancel</button></div></form>`);
  $('im').onsubmit = e => { e.preventDefault(); runImport(rows, sg, $('ims').value); };
}
// Step 2: add new books, and fill blanks on ones already here
function runImport(rows, sg, source) {
  const MAP = { read: 'finished', 'currently reading': 'reading', 'to read': 'want', 'did not finish': 'stopped', dnf: 'stopped' }, plain = x => String(x || '').trim().toLowerCase().replace(/-/g, ' ');
  const day = v => date(String(v || '').trim().split(/ *- *(?=\d{4})/).pop().slice(0, 10).replace(/\//g, '-'));
  const have = new Map(all().map(([id, b]) => [bookKey(b), id])), t = Date.now(); let k = 0, filled = 0;
  for (const r of rows) {
    const s = splitTitle(r.Title); if (!s.title) continue;
    const shelves = String(r.Bookshelves || r.Shelves || r.Tags || '').split(',').map(x => x.trim()).filter(Boolean);
    const shelf = plain(sg ? r['Read Status'] : r['Exclusive Shelf'] || shelves.find(x => MAP[plain(x)]));
    let status = MAP[shelf] || 'want'; if (status === 'want' && (source || +r['Owned Copies'] > 0 || /^yes$/i.test(r['Owned?']))) status = 'owned';
    const isbn = String(r.ISBN13 || r['ISBN/UID'] || '').replace(/\D/g, '');
    const h = { ...s, isbn, author: String(r.Author || r.Authors || '').split(',')[0].replace(/\s+/g, ' ').trim() }, stars = +(sg ? r['Star Rating'] : r['My Rating']) || 0, fin = status === 'finished' ? day(r['Date Read'] || r['Last Date Read']) : '';
    const review = String(r['My Review'] || r.Review || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
    const id = have.get(bookKey(h));
    if (id) {
      const b = D.books[id], n = { ...b, isbn: b.isbn || isbn, source: b.source || source, rating: b.rating ?? (stars || null), review: b.review || review, finished: b.finished || (b.status === 'finished' ? fin : ''), status: b.status === 'want' && source ? 'owned' : b.status };
      if (JSON.stringify(n) !== JSON.stringify(b)) { D.books[id] = tidy(n); filled++; }
      continue;
    }
    const nid = newId() + (k++).toString(36); have.set(bookKey(h), nid);
    const tags = shelves.map(x => x.replace(/-/g, ' ')).filter(x => !MAP[plain(x)]);
    // Old finished books don't trigger "rate this" check-ins
    D.books[nid] = tidy({ ...h, status, source, rating: stars || null, review, pages: +r['Number of Pages'] || 0, year: r['Original Publication Year'] || r['Year Published'] || '', finished: fin, progress: status === 'finished' ? 100 : 0, tags, touched: t - k, added: t, snooze: status === 'finished' ? NEVER : 0 });
  }
  D.guide = null; D.changes += k + filled; store(); draw(); backfill();
  const n = st => all().filter(([, b]) => b.status === st).length;
  sheet(`<div class="step"><h2>${k ? plural(k, 'book') + ' added' : filled ? 'Filled in ' + plural(filled, 'book') : 'Already up to date'}</h2><p>${k || filled ? `Your library now has ${n('finished')} finished, ${n('reading')} in progress and ${n('want') + n('owned')} waiting.` : 'Everything in that file is already here.'}</p>${k ? '<p class="soft">Covers fill in while Between Pages is open, a few at a time.</p>' : ''}<button class="go big" data-do="seeall">See my library</button></div>`);
}

// Marks every released book in a series as read, without touching this year's goal
function readAll(k) {
  const s = seriesList().find(x => x.k === k); if (!s) return;
  const before = { ...D.books }, Y = new Date().getFullYear(); let n = 0;
  for (const { h, own } of s.steps) {
    if (own ? own[1].status === 'finished' || waiting(own[1]) : +h.year > Y || h.release) continue;
    if (own) D.books[own[0]] = { ...own[1], status: 'finished', progress: 100, touched: Date.now(), snooze: NEVER };
    else D.books[newId() + n.toString(36)] = tidy({ ...h, status: 'finished', progress: 100, snooze: NEVER });
    n++;
  }
  D.changes += n; store(); draw(); backfill();
  toast('Marked ' + plural(n, 'book') + ' read.', 'Undo', () => { D.books = before; store(); draw(); });
}

/* ---------- Start ---------- */
const isPhone = DEV !== 'computer', installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const SAFARITAB = !installed && /Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/.test(navigator.userAgent); // Safari clears tabs' storage after 7 days of use without a visit
let skipInstall = false, installEvent = null;
// Android offers a real install button. iPhone has no such thing, so it gets written steps.
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; draw(); });
// A link ending in #sam greets Sam. Names come from the link, never from this code.
try { const n = decodeURIComponent(location.hash.slice(1)).replace(/[^\p{L} '-]/gu, '').trim(); if (n && !D.name) { D.name = n[0].toUpperCase() + n.slice(1, 30); store(); } } catch (e) { }
// Updates: a new version downloads by itself, then takes over right after opening or on coming back, never while someone is busy
if ('serviceWorker' in navigator && isSecureContext) {
  const sw = navigator.serviceWorker, opened = Date.now(); let had = !!sw.controller, ready = false, away = 0, checked = Date.now(), touched = false;
  const busy = () => !!document.querySelector('dialog[open]') || [...document.querySelectorAll('.view:not([hidden]) :is(input:not([type=checkbox],[type=radio],[type=range]),textarea)')].some(i => i === document.activeElement || (i.value && i.value !== i.defaultValue));
  const swap = () => { if (ready && !busy()) location.reload(); };
  addEventListener('pointerdown', () => touched = true, true); addEventListener('keydown', () => touched = true, true);
  sw.addEventListener('controllerchange', () => { if (!had) { had = true; return; } ready = true; if (!touched && Date.now() - opened < 15000) swap(); });
  sw.register('sw.js', { updateViaCache: 'none' }).then(reg => document.addEventListener('visibilitychange', () => {
    if (document.hidden) { away = Date.now(); return; }
    if (away && Date.now() - away > 20000) swap();
    if (Date.now() - checked > 36e5) { checked = Date.now(); reg.update().catch(() => {}); }
  })).catch(() => {});
}
addEventListener('DOMContentLoaded', () => { joinTwins(); go('home'); backfill(); }); // once every script is in
