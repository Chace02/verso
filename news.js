/* news.js: new and popular books. It asks Apple Books, which is free and needs no key:
   - its bestseller chart, checked at most once a day
   - new and upcoming books by authors you've read, checked at most once a week
   Everything is worked out on the device and kept there. Nothing here is saved to an account. */
const APPLE = 'https://itunes.apple.com/', CHARTS = [['', 100], ['9003', 50], ['9032', 50], ['9020', 50]]; // everything, romance, mysteries and thrillers, sci-fi and fantasy
const NEWDAYS = 60;
let news = { at: 0, top: [], fresh: [], mine: [], mineAt: 0, who: '', best: [], bestAt: 0 }, newsBusy = '', newsFail = false;
try { news = { ...news, ...JSON.parse(localStorage.getItem('verso-news') || '{}') }; } catch (e) { }
const keepNews = () => { try { localStorage.setItem('verso-news', JSON.stringify(news)); } catch (e) { } };
const newsArt = u => /^https:\/\/[a-z0-9-]+\.mzstatic\.com\//.test(u) ? u.replace(/\/[^/]+$/, '/400x600bb.jpg') : '';
const appleLink = u => /^https:\/\/books\.apple\.com\//.test(u) ? u : '';
const SKIP = /erotic/i, FANBOOK = /\bquotes?\b|\bby and about\b|unofficial|trivia|reading order|checklist|biography of/i;

function fromChart(e) {
  const s = splitTitle(e['im:name']?.label), day = String(e['im:releaseDate']?.label || '').slice(0, 10);
  return { title: s.title, series: s.series, no: s.no, author: String(e['im:artist']?.label || '').split(/,| & /)[0], cover: newsArt(String((e['im:image'] || []).at(-1)?.label || '')), day: /^\d{4}-\d\d-\d\d$/.test(day) ? day : '', link: appleLink(String(e.id?.label || '')), cat: String(e.category?.attributes?.label || '') };
}
const okNews = b => b.title && b.author && b.cover && b.day && !SKIP.test(b.cat) && !NOTONE.test(b.title) && !FANBOOK.test(b.title);
const oneEach = L => { const s = new Set(); return L.filter(b => { const k = bookKey(b); return !s.has(k) && s.add(k); }); };
// The chart gives the bestsellers. The newest books on it are the new releases people are actually buying.
function sortCharts(lists, now = today()) {
  const L = lists.map(l => l.map(fromChart).filter(okNews)), since = shift(now, -NEWDAYS), turns = [];
  for (let i = 0; i < 100; i++) for (const l of L) if (l[i]) turns.push(l[i]); // best sellers from each list first
  return { top: oneEach(L[0]).slice(0, 20), fresh: oneEach(turns.filter(b => b.day >= since)).slice(0, 24) };
}
// Apple lists every translation, so this keeps the English ones
const english = t => { const w = squash(String(t || '').replace(/<[^>]*>/g, ' ')).split(' '); return w.length < 8 || w.filter(x => /^(the|and|of|to|is|her|his|a|in|with)$/.test(x)).length / w.length > .12; };
function byAuthor(found, author, now = today()) {
  const name = squash(author), L = found.filter(d => d.kind === 'ebook' || !d.kind).map(d => ({ ...splitTitle(d.trackName), author, who: String(d.artistName || '').split(/,| & /).map(squash), cover: newsArt(String(d.artworkUrl100 || '')), day: String(d.releaseDate || '').slice(0, 10), link: appleLink(String(d.trackViewUrl || '')), cat: [].concat(d.genres || []).join(', '), about: d.description })).filter(b => b.who.length < 4 && b.who.includes(name));
  const first = {}; for (const b of L) { const k = bookKey(b); if (!first[k] || b.day < first[k]) first[k] = b.day; } // an older copy means this one is only a new edition
  return oneEach(L.filter(b => okNews(b) && b.day >= shift(now, -120) && first[bookKey(b)] >= shift(now, -200) && english(b.about) && !/graphic novels?|comics/i.test(b.cat))).map(({ who, about, ...b }) => b);
}
const myAuthors = () => { const n = {}; for (const [, b] of all()) if (b.author && (['finished', 'reading'].includes(b.status) || b.rating >= 3.5) && !(rated(b) && b.rating < 3)) { const k = squash(b.author); (n[k] ||= { a: b.author.split(',')[0], s: 0 }).s += 1 + (b.rating >= 4 ? 1 : 0); } return Object.values(n).sort((x, y) => y.s - x.s).slice(0, 8).map(x => x.a); };

async function loadNews() {
  if (newsBusy || !navigator.onLine) return; const who = myAuthors(), key = who.join('|'), now = Date.now();
  const chart = now - news.at > DAY, mine = who.length && (now - news.mineAt > 7 * DAY || (key !== news.who && now - news.mineAt > DAY / 4)); if (!chart && !mine) return;
  if (now - (loadNews.tried || 0) < 6e5) return; loadNews.tried = now; newsBusy = chart ? 'chart' : 'mine'; newsFail = false; draw(true);
  try {
    if (chart) {
      const got = await Promise.allSettled(CHARTS.map(([g, n]) => getJSON(`${APPLE}us/rss/toppaidebooks/limit=${n}${g ? '/genre=' + g : ''}/json`).then(j => [].concat(j.feed?.entry || []))));
      if (got[0].status === 'rejected') throw Error('busy');
      Object.assign(news, sortCharts(got.map(x => x.value || [])), { at: Date.now() }); keepNews();
    }
    if (mine) {
      newsBusy = 'mine'; draw(true); const L = []; let miss = 0;
      for (const a of who) {
        for (let i = 0; filling && i < 10; i++) await slow(2000); // covers go first
        try { L.push(...byAuthor((await getJSON(`${APPLE}search?term=${encodeURIComponent(a)}&media=ebook&attribute=authorTerm&limit=200&country=US`)).results || [], a)); } catch (e) { miss++; }
        await slow(3200); // Apple stops answering if asked too fast
      }
      if (miss < who.length) { Object.assign(news, { mine: L.sort((x, y) => x.day.localeCompare(y.day)), mineAt: Date.now(), who: key }); keepNews(); }
    }
  } catch (e) { newsFail = !news.at; } finally { newsBusy = ''; draw(true); }
}

// Best rated by people here in the last 30 days. Stays hidden until enough readers have rated the same books.
async function loadBest() {
  if (!user || !me || loadBest.on || Date.now() - news.bestAt < DAY / 2) return; loadBest.on = true;
  try {
    const L = await rows(F.query(col('reviews'), F.where('priv', '==', false), F.where('at', '>=', new Date(Date.now() - 30 * DAY)), F.orderBy('at', 'desc'), F.limit(200)));
    Object.assign(news, { best: rankBest(L), bestAt: Date.now() }); keepNews(); draw(true);
  } catch (e) { news.bestAt = Date.now() - DAY / 2 + 6e5; } finally { loadBest.on = false; }
}
function rankBest(L) {
  const by = {}; for (const r of L) if (typeof r.rating === 'number' && typeof r.title === 'string') { const g = by[r.key] ||= { title: r.title, author: String(r.author || ''), cover: '', day: '', link: '', u: new Map() }; g.cover ||= goodCover(r.cover); if (!g.u.has(r.uid)) g.u.set(r.uid, r.rating); }
  const out = Object.values(by).filter(g => g.u.size >= 3).map(({ u, ...g }) => ({ ...g, n: u.size, avg: [...u.values()].reduce((a, b) => a + b, 0) / u.size })).filter(g => g.avg >= 3.5).sort((a, b) => b.avg - a.avg || b.n - a.n);
  return out.length >= 3 ? out.slice(0, 15) : [];
}

const NEWSROWS = { mine: ['New from authors you read', b => (b.day > today() ? 'Out ' : '') + pretty(b.day, b.day.slice(0, 4) !== today().slice(0, 4))], fresh: ['New releases', b => pretty(b.day, b.day.slice(0, 4) !== today().slice(0, 4))], top: ['Selling now', b => b.author], best: ['Top rated here this month', b => b.avg.toFixed(2) + ' from ' + b.n] };
const newsList = k => { const L = Array.isArray(news[k]) ? news[k] : []; return k === 'top' || k === 'best' ? L : L.filter(b => !same(b)); }; // no need to announce a book you already added
function newsBlock() {
  setTimeout(loadNews); setTimeout(loadBest);
  const row = k => { const L = newsList(k); return L.length ? `<section class="block nw"><h2>${NEWSROWS[k][0]}</h2><div class="strip">${L.map((b, i) => `<button class="nb" data-news="${k}:${i}">${coverPic(b, 1)}<b>${esc(b.title)}</b><span class="soft">${esc(NEWSROWS[k][1](b))}</span></button>`).join('')}</div></section>` : k === 'mine' && newsBusy === 'mine' ? '<section class="block"><h2>New from authors you read</h2><p class="soft">Checking your authors…</p></section>' : ''; };
  const any = news.fresh.length || news.top.length;
  return (any ? '' : newsBusy ? '<section class="block"><h2>New releases</h2><p class="soft">Loading…</p></section>' : newsFail ? '<section class="block"><h2>New releases</h2><p class="soft">The list didn’t load. Try again in a few minutes.</p></section>' : '') + row('best') + row('mine') + row('fresh') + row('top') + (any ? '<p class="soft small">New releases and sales come from Apple Books in the U.S.</p>' : '');
}
function newsSheet(b) {
  const had = same(b), later = b.day > today();
  sheet(`<div class="bh"><div>${coverPic(b, 1)}</div><div><h2>${esc(b.title)}</h2><p class="soft">${esc(b.author)}</p>${b.series ? `<p class="soft small">${esc(inSeries(b))}</p>` : ''}${b.day ? `<p class="soft small">${b.day === today() ? 'Out today' : (later ? 'Comes out ' : 'Came out ') + pretty(b.day, 1)}</p>` : ''}</div><button class="go" data-do="close">Done</button></div>
  <div class="row" id="nwb">${had ? '<button class="go" data-k="open">Open it in my library</button>' : `<button class="go" data-k="want">Want it</button>${later ? '' : '<button data-k="owned">Own it</button><button data-k="reading">Reading</button><button data-k="finished">Finished</button>'}`}</div>
  ${later && !had ? '<p class="soft small">Adding it starts a countdown on your Now page.</p>' : ''}<div class="row">${user && me ? '<button data-k="readers">What readers here think</button>' : ''}${b.link ? `<a class="btn" href="${esc(b.link)}" target="_blank" rel="noopener">Read about it on Apple Books</a>` : ''}</div>`);
  $('sb').querySelectorAll('[data-k]').forEach(x => x.onclick = () => {
    const k = x.dataset.k; $('sheet').close(); if (k === 'open') return openBook(had[0]); if (k === 'readers') return openBookPage(b);
    const id = add({ title: b.title, author: b.author, series: b.series, no: b.no, cover: b.cover, year: b.day.slice(0, 4), release: later ? b.day : '' }, k); if (k === 'finished') return openBook(id); toast('Added ' + b.title + '.');
  });
}
document.addEventListener('click', e => { const d = e.target.closest('[data-news]')?.dataset.news; if (!d) return; const [k, i] = d.split(':'), b = newsList(k)[+i]; if (b) newsSheet(b); });
