/* recs.js: "Recommended for you", worked out on the phone from what someone read and rated highly.
   It asks Open Library for popular books in the same genres and by the same authors. Works without an account. */

// Genres it understands: how to spot one in catalog subjects or tags, and how to ask for it
const GEN = {
  fantasy: ['fantasy', /fantas|\bfae\b|magic|romantasy/, 'fantasy'], romance: ['romance', /romance|romantasy|love stor|fated mates|slow burn|enemies to lovers|fake dating/, 'romance'], thriller: ['thrillers', /thriller|suspense/, 'thriller'],
  psych: ['psychological', /psycholog/, 'psychological'], mystery: ['mystery', /myster|detective/, 'mystery'], horror: ['horror', /horror/, 'horror'], history: ['"historical fiction"', /historical/, 'historical'], scifi: ['"science fiction"', /science fiction|sci fi/, 'science fiction'],
  contemp: ['contemporary', /contemporary/, 'contemporary'], ya: ['"young adult fiction"', /young adult/, 'young adult'], dragons: ['dragons', /dragon/, 'dragons'], vampires: ['vampires', /vampire/, 'vampires'], paranormal: ['paranormal', /paranormal|supernatural/, 'paranormal'],
  dystopia: ['dystopias', /dystopi/, 'dystopian'], memoir: ['autobiography', /memoir|autobiograph/, 'memoir'], holiday: ['christmas', /christmas|holiday/, 'holiday'], dark: ['"dark romance"', /dark romance/, 'dark romance']
};
const genresIn = t => Object.keys(GEN).filter(k => GEN[k][1].test(squash(t)));
const RFIELDS = 'title,author_name,cover_i,first_publish_year,number_of_pages_median,series_name,series_position,subject,ratings_average,ratings_count,readinglog_count';
const slow = ms => new Promise(r => setTimeout(r, ms));
async function askShelf(q, limit, sort) { // Open Library stops answering if asked too fast, so every question waits its turn
  await slow(Math.max(0, (askShelf.next || 0) - Date.now())); askShelf.next = Date.now() + 2500;
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=${limit}&fields=${RFIELDS}${sort ? '&sort=' + sort : ''}`;
  const j = await getJSON(url).catch(async () => { await slow(9000); return getJSON(url); });
  return (j.docs || []).map(d => { const s = splitTitle(d.title); return { title: s.title, author: [].concat(d.author_name || [])[0] || '', series: [].concat(d.series_name || [])[0] || s.series, no: String([].concat(d.series_position || [])[0] ?? s.no), year: d.first_publish_year || '', pages: d.number_of_pages_median || 0, cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '', subj: (d.subject || []).join(', '), avg: +d.ratings_average || 0, n: +d.ratings_count || 0, log: +d.readinglog_count || 0 }; });
}
const loved = () => all().filter(([, b]) => b.rating >= 4).sort((a, b) => b[1].rating - a[1].rating || (b[1].finished || '').localeCompare(a[1].finished || '') || b[1].touched - a[1].touched);
const lastName = a => squash(String(a).split(/,|&| and /)[0]).split(' ').pop() || '';
const NOTONE = /box(ed)? set|collection|graphic novel|study guide|summary|workbook|coloring|companion|novels? \(|sampler|omnibus|\d+ ?books|books? \d+ ?-|journal|calendar/i;

// Picks the best from everything found. Kept apart from the asking, so it can be tested.
function rankRecs(found, L, B, nope = []) {
  const W = {}, bad = new Set(), good = {}; // W: how much each genre is liked
  for (const [, b] of B) { if (!rated(b)) continue; for (const k of b.gen || []) W[k] = (W[k] || 0) + (b.rating - 3); const a = lastName(b.author); if (b.rating <= 2.5) bad.add(a); if (b.rating >= 4 && a) good[a] = Math.max(good[a] || 0, b.rating); }
  for (const a in good) bad.delete(a);
  const top = Math.max(1, ...Object.values(W)), adult = B.some(([, b]) => b.spice >= 3 || b.tags.includes('Dark romance')), seen = new Set(nope), out = [];
  for (const r of found) {
    const key = bookKey(r), a = lastName(r.author), gen = genresIn(r.subj);
    if (!r.title || !r.author || !r.cover || seen.has(key) || NOTONE.test(r.title) || !/^[\x20-\x7e\u00c0-\u017f\u2018\u2019]+$/.test(r.title) || bad.has(a)) continue; seen.add(key);
    if (B.some(([, b]) => sameBook(b, r))) continue;
    if (+r.no > 1 || (r.series && B.some(([, b]) => b.series && squash(b.series) === squash(r.series)))) continue; // start of a series only, and "Next in your series" covers the rest
    if (r.n < (good[a] ? 4 : 15) || r.avg < 3.6) continue;
    if (!adult && /erotic|dark romance|stalk|bdsm/i.test(r.subj)) continue;
    if (!(W.ya > 0) && /juvenile|children/i.test(r.subj) && !/young adult|new adult/i.test(r.subj)) continue;
    const fit = gen.reduce((s, k) => s + (W[k] || 0) / top, 0) / Math.sqrt(gen.length + 1), avg = (r.avg * r.n + 3.8 * 20) / (r.n + 20);
    const why = L.map(([, b]) => ({ b, k: (b.gen || []).filter(k => gen.includes(k)) })).sort((x, y) => (lastName(y.b.author) === a) - (lastName(x.b.author) === a) || y.k.length / Math.sqrt((y.b.gen || []).length || 1) - x.k.length / Math.sqrt((x.b.gen || []).length || 1) || y.b.rating - x.b.rating)[0];
    if (!why || (!good[a] && !why.k.length)) continue;
    out.push({ r, a, fav: why.b.title, s: why.k.length / Math.max(1, (why.b.gen || []).length) * 1.5 + fit * 2 + (avg - 3.8) * 1.6 + Math.log10(r.log + 10) * .25 + (good[a] ? .7 : 0), why: good[a] ? `You gave ${why.b.title} by the same author ${why.b.rating} stars.` : `Because you gave ${why.b.title} ${why.b.rating} stars. Also ${why.k.slice(0, 3).map(k => GEN[k][2]).join(', ').replace(/, ([^,]*)$/, ' and $1')}.` });
  }
  // Take turns between favorites, best rated first, so one genre can't fill the list. No author more than twice.
  const lanes = new Map(L.map(([, b]) => [b.title, []])), per = {}, pick = []; for (const x of out.sort((p, q) => q.s - p.s)) lanes.get(x.fav)?.push(x);
  while (pick.length < 14 && [...lanes.values()].some(q => q.length)) for (const q of lanes.values()) {
    let x; while ((x = q.shift()) && (per[x.a] || 0) >= (good[x.a] ? 2 : 1)); if (!x || pick.length === 14) continue;
    per[x.a] = (per[x.a] || 0) + 1; pick.push({ title: x.r.title, author: x.r.author, cover: x.r.cover, year: String(x.r.year), pages: x.r.pages, series: x.r.series, no: x.r.no, why: x.why });
  }
  return pick;
}

let recBusy = false, recFail = false, recAll = false;
const recStale = () => { const n = all().filter(([, b]) => rated(b)).length; return !D.recs || Date.now() - D.recs.at > 7 * DAY || Math.abs(n - D.recs.n) >= 3; };
async function makeRecs(force) {
  const L = loved(); if (recBusy || L.length < 3 || !navigator.onLine || (!force && (!recStale() || Date.now() - (D.recTry || 0) < 6 * 36e5))) return;
  recBusy = true; recFail = false; D.recTry = Date.now(); store(); draw(true);
  try {
    for (let i = 0; filling && i < 5; i++) await slow(2000); // let missing covers go first, but not forever
    // 1. What are the favorites about?
    for (const [id, b] of [...L.slice(0, 8), ...all().filter(([, b]) => rated(b) && b.rating <= 2.5).slice(0, 3)]) if (!b.gen.length) {
      const r = (await askShelf(squash(b.title.split(/[:(]/)[0] + ' ' + b.author), 4).catch(() => [])).find(x => sameBook(b, x)), gen = genresIn((r?.subj || '') + ', ' + b.tags.join(', ')); if (gen.length && D.books[id]) D.books[id].gen = gen.slice(0, 8);
    }
    store();
    // 2. Popular books that share two of the same genres, then more by the best-liked authors
    const F1 = loved(), asks = [], done = new Set(), y = new Date().getFullYear();
    for (const [, b] of F1.slice(0, 8)) { const g = [...b.gen].sort((p, q) => 'dark dragons vampires dystopia holiday history scifi horror psych memoir paranormal'.includes(q) - 'dark dragons vampires dystopia holiday history scifi horror psych memoir paranormal'.includes(p)).slice(0, 2); const k = [...g].sort().join(); if (g.length && !done.has(k)) { done.add(k); asks.push([g.map(x => 'subject:' + GEN[x][0]).join(' ') + ` language:eng first_publish_year:[${y - 20} TO ${y}]`, 40, 'readinglog']); } if (asks.length === 4) break; }
    for (const a of [...new Set(F1.map(([, b]) => b.author).filter(Boolean))].slice(0, 2)) asks.push([`author:"${a.replace(/["\\]/g, '')}" language:eng`, 20, 'readinglog']);
    const found = []; let miss = 0; for (const a of asks) try { found.push(...await askShelf(...a)); } catch (e) { miss++; }
    if (miss === asks.length) throw Error('busy');
    D.recs = { at: Date.now(), n: all().filter(([, b]) => rated(b)).length, list: rankRecs(found, F1, all(), D.nope) }; store();
  } catch (e) { recFail = true; } finally { recBusy = false; draw(true); }
}
const recList = () => (D.recs?.list || []).filter(r => !same(r) && !D.nope.includes(bookKey(r)));
// The full list, on the Add page
function recsBlock() {
  const n = loved().length, L = recList(); if (!all().length) return '';
  if (n < 3) return `<section class="block"><h2>Recommended for you</h2><p class="soft">Rate ${n ? plural(3 - n, 'more book') : 'three books'} 4 stars or higher and picks based on them show up here.</p></section>`;
  if (recStale()) setTimeout(makeRecs);
  return `<section class="block"><h2>Recommended for you</h2><p class="soft small">${recBusy ? 'Looking through the catalog. This takes up to a minute.' : recFail && !L.length ? 'The catalog didn’t answer. Try again in a few minutes.' : 'Based on the books you rated highly.'}</p>${(recAll ? L : L.slice(0, 4)).map((r, i) => `<div class="pickr li"><span>${coverPic(r, 1)}</span><div><b class="ti">${esc(r.title)}</b><p class="soft small">${esc(r.author)}</p><p class="small">${esc(r.why)}</p><p><button class="link small" data-recno="${i}">Not for me</button></p></div><button data-recadd="${i}">Want it</button></div>`).join('') || (recBusy || recFail ? '' : '<p class="soft">Nothing new right now. Rating more books helps.</p>')}${recBusy ? '' : `<div class="row" style="margin-top:14px">${!recAll && L.length > 4 ? `<button data-recall>Show all ${L.length}</button>` : ''}<button data-do="recsagain">Look again</button></div>`}</section>`;
}
// A row of covers on the Now page
const recsStrip = () => { const L = recList().slice(0, 10); if (loved().length >= 3 && recStale()) setTimeout(makeRecs, 4000); return L.length ? `<section class="block"><h2>Recommended for you</h2><div class="strip" style="padding-bottom:12px">${L.map(r => `<button class="cover" data-do="seerecs" style="background:${tint(r.title)}" aria-label="${esc(r.title)}">${art(r)}</button>`).join('')}</div><button data-do="seerecs">See all</button></section>` : ''; };
$('recs').onclick = e => {
  if (e.target.closest('[data-recall]')) { recAll = true; draw(); return $('recs').querySelectorAll('.pickr button[data-recadd]')[4]?.focus({ preventScroll: true }); }
  const d = e.target.closest('button')?.dataset || {}, r = recList()[d.recadd ?? d.recno]; if (!r) return;
  if (d.recadd) { add(r, 'want'); toast('Added ' + r.title + '.'); }
  if (d.recno) { const k = bookKey(r); D.nope = [...D.nope, k].slice(-400); store(); draw(); toast('Won’t suggest it again.', 'Undo', () => { D.nope = D.nope.filter(x => x !== k); store(); draw(); }); }
};
