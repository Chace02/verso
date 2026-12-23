/* search.js: finds books in two free catalogs at once.
   - Open Library: page counts and series order, very good for well-known books
   - Apple Books: ebooks and audiobooks, better for indie authors
   Neither needs an account or a key. */

const squash = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); // keeps letters from every alphabet

// "Fourth Wing (The Empyrean, #1)" becomes title, series and number
function splitTitle(raw) {
  let t = String(raw || '').replace(/\((un)?abridged\)/ig, '').replace(/\s+/g, ' ').trim();
  const m = t.match(/^(.+?)\s*[:(]\s*([^:(]+?),?\s*(?:book|vol\.?|volume|#)\s*#?(\d+(?:\.\d+)?)\)?$/i);
  if (m) return { title: m[1].trim(), series: m[2].trim(), no: m[3] };
  // Drops the selling words stores add, like ": A Novel" or ": Reese's Book Club"
  return { title: t.replace(/\s*[:(]\s*[^:(]*\b(book club|read with jenna)\b[^:(]*$/i, '').replace(/\s*[:,(]\s*an? ([^:,(]+ )?novel\)?$/i, '').trim() || t, series: '', no: '' };
}

// Turns a book's genres into the moods used by the picker
function moodsFrom(text) {
  const t = squash(text), m = [];
  if (/erotic|spicy|steamy|smut|dark romance|romantasy|new adult|reverse harem|why choose/.test(t)) m.push('spicy');
  if (/\bdark\b|horror|thriller|gothic|psychological|murder|suspense|crime/.test(t)) m.push('dark');
  else if (/cozy|cosy|christmas|holiday|small town|humou?r|comedy|bookshop|friendship/.test(t)) m.push('cozy');
  if (/fantas|magic|\bfae\b|fair(y|ies)|dragon|witch|vampire|paranormal|supernatural/.test(t)) m.push('magic');
  if (/romance|romantasy|love stor/.test(t)) m.push('swoony');
  return m;
}

// Same book from two catalogs gets the same key
const bookKey = b => squash(String(b.title).split(/[:(]/)[0]) + '|' + (squash(String(b.author || '').split(/,|&| and /)[0]).split(' ').pop() || '');

async function getJSON(url) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw Error(r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

// Backup way to reach Apple's catalog if Safari refuses the normal way
function scriptJSON(url) {
  return new Promise((ok, no) => {
    const name = 'verso' + Math.random().toString(36).slice(2), s = document.createElement('script');
    const end = f => v => { clearTimeout(t); s.remove(); window[name] = () => {}; f(v); };
    const t = setTimeout(() => end(no)(Error('timeout')), 12000);
    window[name] = end(ok); s.onerror = end(no); s.src = url + '&callback=' + name;
    document.head.append(s);
  });
}

async function openLibrary(q, limit = 20, genres = false) {
  const f = 'title,author_name,cover_i,first_publish_year,number_of_pages_median,series_name,series_position' + (genres ? ',subject' : '');
  const j = await getJSON(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=${limit}&fields=${f}`);
  return (j.docs || []).map(d => {
    const s = splitTitle(d.title);
    return { title: s.title, author: [].concat(d.author_name || [])[0] || '', series: [].concat(d.series_name || [])[0] || s.series, no: String([].concat(d.series_position || [])[0] ?? s.no), year: d.first_publish_year || '', pages: d.number_of_pages_median || 0, cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '', moods: moodsFrom((d.subject || []).join(', ')) };
  });
}

// A publication date, only if it's still in the future
const soon = d => { const s = String(d || '').slice(0, 10), n = new Date(), t = [n.getFullYear(), n.getMonth() + 1, n.getDate()].map(x => String(x).padStart(2, '0')).join('-'); return s > t ? s : ''; };

async function apple(q, media, limit = 15) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=${media}&limit=${limit}&country=US`;
  const j = await getJSON(url).catch(() => scriptJSON(url));
  return (j.results || []).map(d => {
    const s = splitTitle(d.trackName || d.collectionName);
    return { ...s, author: String(d.artistName || '').split(/,| & /)[0], year: String(d.releaseDate || '').slice(0, 4), pages: 0, cover: d.artworkUrl100 ? d.artworkUrl100.replace(/100x100/, media === 'ebook' ? '400x600' : '400x400') : '', neat: media === 'ebook', moods: moodsFrom([].concat(d.genres || [], d.primaryGenreName || []).join(', ')), release: soon(d.releaseDate) };
  });
}

// True when two words match or are one or two typos apart
function near(a, b) {
  if (a === b) return true;
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const nxt = [i];
    for (let j = 1; j <= b.length; j++) nxt[j] = Math.min(row[j] + 1, nxt[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = nxt;
  }
  return row[b.length] <= (a.length > 6 ? 2 : 1);
}

// How well does this book match what was typed? 0 to 1, plus a bonus for an exact title
function score(b, words, typed) {
  const have = squash([b.title, b.author, b.series].join(' ')).split(' ');
  let s = words.filter(w => have.some(h => near(w, h))).length / words.length;
  const t = squash(b.title);
  if (t && (typed === t || typed.startsWith(t + ' '))) s += .5;
  if (/graphic novel|dramatized|study guide|summary|workbook|boxed? set|collection|coloring|untitled/i.test(b.title) && !/graphic|dramati|guide|set|color/i.test(typed)) s -= .4;
  return s;
}

function mergeBooks(lists) {
  const out = new Map();
  for (const b of lists.flat()) {
    if (!b.title) continue;
    const k = bookKey(b), o = out.get(k);
    if (!o) { out.set(k, { ...b }); continue; }
    for (const f of ['series', 'no', 'year', 'pages', 'cover']) if (!o[f] && b[f]) o[f] = b[f];
    o.moods = [...new Set([...(o.moods || []), ...(b.moods || [])])];
    if (b.neat && b.release && (!o.year || +o.year >= new Date().getFullYear())) o.release = b.release; // skip future reissues of old books
    if (b.neat && b.cover && !o.neat) { o.cover = b.cover; o.neat = true; } // publisher art beats a library scan
  }
  return [...out.values()];
}

async function searchBooks(q) {
  const typed = squash(q), words = typed.split(' ').filter(w => !['by', 'the', 'a', 'an', 'of', 'and', 'book', 'series'].includes(w));
  if (!words.length) words.push(...typed.split(' '));
  const clean = q.replace(/\bby\b/i, ' ').replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const tries = await Promise.allSettled([openLibrary(clean), apple(clean, 'ebook'), apple(clean, 'audiobook')]);
  if (tries.every(t => t.status === 'rejected')) throw Error('offline');
  const all = mergeBooks(tries.map(t => t.value || []));
  // Drop incomplete copies (no author or no cover) when a complete copy of the same title was found
  const good = new Set(all.filter(b => b.author && b.cover).map(b => squash(b.title)));
  const found = all.filter(b => (b.author && b.cover) || !good.has(squash(b.title)));
  return found.map((b, i) => ({ b, i, s: score(b, words, typed) })).filter(x => x.s >= .6).sort((x, y) => y.s - x.s || x.i - y.i).slice(0, 20).map(x => x.b);
}

// Every main book in a series, in order
async function seriesBooks(name) {
  const list = await openLibrary(`series_name:"${name.replace(/"/g, '')}"`, 60), by = new Map();
  for (const b of list) if (squash(b.series) === squash(name) && /^\d+$/.test(b.no) && b.no !== '0' && !by.has(b.no)) by.set(b.no, b);
  return [...by.values()].sort((a, b) => a.no - b.no);
}

// Looser than bookKey: allows subtitles, small typos and initials, but not box sets or summaries
function sameBook(a, b) {
  if (bookKey(a) === bookKey(b)) return true;
  if (/graphic novel|study guide|summary|workbook|box(ed)? set|collection|coloring|books? \d+ ?- ?\d+/i.test(b.title) && !/graphic|guide|set|collection|color/i.test(a.title)) return false;
  const last = x => squash(String(x.author || '').split(/,|&| and /)[0]).split(' ').pop() || '';
  if (last(a) && last(b) && !near(last(a), last(b))) return false;
  const t = x => squash(String(x.title).split(/[:(]/)[0]).replace(/^(the|a|an) /, '').split(' '), [p, q] = [t(a), t(b)];
  return p.length === q.length && p.every((w, i) => near(w, q[i]));
}

// Look up one known book, to fill in a missing cover, page count or series.
// Gives back { book, busy }. busy means a catalog refused or timed out, so "nothing found" can't be trusted yet.
async function lookUp(book) {
  let busy = false; const ask = p => p.catch(() => { busy = true; return []; }), pick = l => l.find(b => sameBook(book, b) && b.cover) || l.find(b => sameBook(book, b));
  const q = squash(String(book.title).split(/[:(]/)[0] + ' ' + String(book.author).split(',')[0]);
  let hit = pick(await ask(openLibrary(q, 8, true)));
  if (!hit?.cover && book.isbn) { const x = (await ask(openLibrary('isbn:' + book.isbn, 1, true)))[0]; if (x) hit = { ...x, ...(hit || {}), cover: hit?.cover || x.cover }; }
  let art = pick(await ask(apple(q, 'ebook', 8)));
  if (!hit?.cover && !art?.cover) { await new Promise(r => setTimeout(r, 3000)); art = pick(await ask(apple(q, 'audiobook', 8))) || art; }
  if (!hit) return { book: art || null, busy };
  const fresh = !hit.year || +hit.year >= new Date().getFullYear();
  return { busy, book: { ...hit, cover: art?.cover || hit.cover, moods: [...new Set([...(hit.moods || []), ...(art?.moods || [])])], release: fresh ? art?.release || '' : '' } };
}

// Every cover the catalogs have for a book, for choosing one by hand
async function coverChoices(book) {
  const q = squash(String(book.title).split(/[:(]/)[0] + ' ' + String(book.author).split(',')[0]);
  const l = await Promise.allSettled([apple(q, 'ebook', 12), openLibrary(q, 20), apple(q, 'audiobook', 8)]);
  const words = squash(book.title).split(' ');
  return [...new Set(l.flatMap(x => x.value || []).filter(b => b.cover && (sameBook(book, b) || words.every(w => squash(b.title).split(' ').some(h => near(w, h))))).map(b => b.cover))].slice(0, 18);
}

// Finds the book for a scanned barcode
async function byISBN(isbn) {
  const [o, a] = await Promise.allSettled([openLibrary('isbn:' + isbn, 1, true), getJSON(`https://itunes.apple.com/lookup?isbn=${isbn}&country=US`).catch(() => scriptJSON(`https://itunes.apple.com/lookup?isbn=${isbn}&country=US`))]);
  if (o.status === 'rejected' && a.status === 'rejected') throw Error('offline');
  const b = o.value?.[0], x = a.value?.results?.[0]; if (b) return b;
  return x ? { ...splitTitle(x.trackName || x.collectionName), author: String(x.artistName || '').split(/,| & /)[0], year: String(x.releaseDate || '').slice(0, 4), pages: 0, cover: x.artworkUrl100 ? x.artworkUrl100.replace('100x100', '400x600') : '', release: soon(x.releaseDate) } : null;
}
