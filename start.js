/* start.js: quick start, tour, color themes, quote cards and the daily goal */

/* ---------- Color themes ---------- */
const THEMES = { '': ['Emerald', '#07382b', '#4fd6a0'], plum: ['Plum', '#3a1338', '#f09ad9'], midnight: ['Midnight', '#0e1f3d', '#7cb8ff'], light: ['Daylight', '#f3f6ee', '#12805c'] };
const themeNow = () => document.documentElement.dataset.theme || '';
const hue = n => getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim(); // share images use the same colors
function setTheme(k) {
  if (!(k in THEMES)) k = ''; document.documentElement.dataset.theme = k; document.querySelector('meta[name=theme-color]').content = THEMES[k][1]; try { localStorage.setItem('verso-theme', k); } catch (e) { }
  document.querySelectorAll('[data-theme-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeK === k));
}
setTheme(themeNow());
const themePicker = () => `<div class="thm" role="group" aria-label="Color theme">${Object.entries(THEMES).map(([k, [n, a, b]]) => `<button type="button" data-theme-k="${k}" aria-pressed="${themeNow() === k}"><i style="background:linear-gradient(135deg,${a} 55%,${b} 55%)"></i>${n}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-theme-k]'); if (b) setTheme(b.dataset.themeK); });

/* ---------- Quick start ---------- */
// Title, author, cover (an Open Library number or a full address), genres, pages
const STARTERS = [['Fourth Wing', 'Rebecca Yarros', 14407898, 'fantasy/romance/ya/dragons', 522], ['It Ends With Us', 'Colleen Hoover', 10473609, 'romance/contemp', 384], ['The Silent Patient', 'Alex Michaelides', 9407338, 'thriller/psych', 352], ['A Court of Thorns and Roses', 'Sarah J. Maas', 15254465, 'fantasy/romance/ya', 451], ['The Housemaid', 'Freida McFadden', 15105883, 'thriller/psych/mystery', 336], ['Project Hail Mary', 'Andy Weir', 11200092, 'thriller/scifi', 496], ['The Seven Husbands of Evelyn Hugo', 'Taylor Jenkins Reid', 8354226, 'romance/contemp', 400], ['The Hunger Games', 'Suzanne Collins', 12646537, 'scifi/ya/dystopia', 397], ['Where the Crawdads Sing', 'Delia Owens', 8362947, 'mystery/history/contemp', 416], ['Beach Read', 'Emily Henry', 9426296, 'romance/contemp', 376], ['Gone Girl', 'Gillian Flynn', 8368314, 'thriller/mystery/psych', 475], ['Circe', 'Madeline Miller', 8739376, 'fantasy/history', 404], ['The Love Hypothesis', 'Ali Hazelwood', 10601402, 'romance/contemp', 398], ['The Hobbit', 'J.R.R. Tolkien', 14627509, 'fantasy/dragons', 310], ['The Midnight Library', 'Matt Haig', 10313767, 'fantasy/contemp', 304], ['Verity', 'Colleen Hoover', 8747160, 'romance/thriller/psych', 341], ['Dune', 'Frank Herbert', 11481354, 'fantasy/scifi', 604], ['The Cruel Prince', 'Holly Black', 8361789, 'fantasy/romance/ya', 378], ['The Shining', 'Stephen King', 12376585, 'psych/horror/paranormal', 506], ['All the Light We Cannot See', 'Anthony Doerr', 14559680, 'history', 544], ['Red, White & Royal Blue', 'Casey McQuiston', 9171544, 'romance/contemp', 432], ['Throne of Glass', 'Sarah J. Maas', 13312488, 'fantasy/romance/ya', 432], ['Educated', 'Tara Westover', 8314077, 'memoir', 384], ['The Night Circus', 'Erin Morgenstern', 8773134, 'fantasy/romance/history', 512], ['Twilight', 'Stephenie Meyer', 12641977, 'romance/ya/vampires/paranormal', 498], ['Pride and Prejudice', 'Jane Austen', 'https://is1-ssl.mzstatic.com/image/thumb/Publication221/v4/3a/d3/10/3ad310ad-5686-af8c-82b3-2fbbb492a5e6/854987b2-dc1f-4f5a-a086-2c08d088d81d_cover_image.png/400x600bb.jpg', 'romance/history', 352], ['Six of Crows', 'Leigh Bardugo', 12667417, 'fantasy/ya', 512], ['And Then There Were None', 'Agatha Christie', 'https://is1-ssl.mzstatic.com/image/thumb/Publication116/v4/ce/cc/46/cecc460e-3d9b-670a-ad30-3e23c2916f4e/Hum-Books-Black-Cover.jpg/400x600bb.jpg', 'thriller/mystery', 222], ['The Book Thief', 'Markus Zusak', 15267110, 'history/ya', 556], ['The Haunting of Hill House', 'Shirley Jackson', 4289014, 'psych/horror', 246]];
const starter = ([title, author, c, gen, pages]) => ({ title, author, cover: c > 0 ? `https://covers.openlibrary.org/b/id/${c}-L.jpg` : c, gen: gen.split('/'), pages });
function quickStart() {
  const on = new Set(), S = STARTERS.map(starter);
  sheet(`<div class="step"><h2>Which of these did you love?</h2><p class="soft">Tap three or more to get recommendations right away.</p><div class="grid" id="qs">${S.map((b, i) => `<button class="cover pk" data-i="${i}" aria-pressed="false" style="background:${tint(b.title)}" aria-label="${esc(b.title)}">${art(b)}</button>`).join('')}</div><div class="stick"><button class="go big" id="qn1">Skip</button></div></div>`);
  $('qs').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i, y = !on.has(i); y ? on.add(i) : on.delete(i); b.setAttribute('aria-pressed', y); $('qn1').textContent = on.size ? 'Next, ' + plural(on.size, 'book') : 'Skip'; };
  $('qn1').onclick = () => {
    batch(() => { for (const i of on) { const b = S[i]; if (!same(b)) { const id = add(b, 'finished'); D.books[id] = { ...D.books[id], rating: 5, snooze: NEVER, gen: b.gen, looked: Date.now(), v: 3 }; } } });
    tour(on.size);
  };
}
const TOUR = [['Now', 'home', 'The books you’re reading, with a bar for how far you are. Verso asks each day if you read.'], ['Library', 'library', 'Every book you’ve read, own or want. Sort them into shelves of your own.'], ['Add', 'add', 'Search, scan a barcode or pick from books chosen for you.'], ['Readers', 'readers', 'Follow people, post reviews, read with friends and join book clubs. This part needs a free account.'], ['Year', 'year', 'Your stats, plus images to share.']];
function tour(n) {
  sheet(`<div class="step"><h2>Finding your way around</h2>${n ? `<p class="soft">Added ${plural(n, 'book')} as finished with 5 stars. You can change that on each book.</p>` : ''}<div class="tour">${TOUR.map(([t, v, p]) => `<div>${$('nav').querySelector(`[data-v=${v}] svg`).outerHTML}<p><b>${t}</b><br><span class="soft">${p}</span></p></div>`).join('')}</div>${n == null ? '<button class="go big" data-do="close">Done</button>' : '<button class="go big" id="qt1">Next</button>'}</div>`);
  if ($('qt1')) $('qt1').onclick = () => {
    sheet(`<form id="qf1" class="step" style="min-height:0"><h2>What are you reading now?</h2><label class="lab">Title or author<input id="qr" type="search" autocomplete="off"></label><button class="go big">Find it</button><button type="button" class="link" id="qz">${n >= 3 ? 'Nothing right now, show my recommendations' : 'Nothing right now'}</button></form>`);
    $('qz').onclick = () => { $('sheet').close(); n >= 3 ? SOCIAL_seerecs() : go('home'); };
    $('qf1').onsubmit = e => { e.preventDefault(); const q = $('qr').value.trim(); $('sheet').close(); if (!q) return go('home'); go('add'); $('q').value = q; $('ff').requestSubmit(); };
  };
}
const SOCIAL_seerecs = () => { hits = []; $('msg').textContent = ''; go('add'); $('q').blur(); $('recs').scrollIntoView(); };

/* ---------- Quote cards ---------- */
async function quoteCard(b, q) {
  const [c, x] = await newCard(), i = await coverImage(b), t = String(q).replace(/\s+/g, ' ').trim().replace(/^["“]+|["”]+$/g, ''), size = t.length < 90 ? 84 : t.length < 180 ? 66 : t.length < 300 ? 52 : 44;
  x.fillStyle = hue('mint'); x.font = '260px Gloock, serif'; x.textAlign = 'center'; x.fillText('“', 540, 400);
  x.fillStyle = hue('ink'); const max = Math.floor(860 / (size * 1.22)); text(x, t, 540, 480, 880, size, max, 'Gloock');
  paintCover(x, i, b, 540, 1370, 170, 255); x.textAlign = 'center'; x.fillStyle = hue('ink'); const y = text(x, b.title, 540, 1700, 900, 42, 1, 'Gloock'); x.fillStyle = hue('soft'); text(x, b.author, 540, y, 900, 34, 1, 'Instrument', 500); foot(x); return c;
}

/* ---------- Daily goal ---------- */
const aimNow = () => { const t = today(); return D.aim?.k === 'mins' ? D.log.filter(l => l.d === t && !AUDIO.test(D.books[l.id]?.source)).reduce((a, l) => a + l.m, 0) + (D.heard[t] || 0) : D.daily[t] || 0; };
function aimBlock() {
  if (!D.aim) return '<div class="aim"><p class="soft">Want a small goal for each day?</p><button data-do="aim">Set a daily goal</button></div>';
  const n = aimNow(), p = Math.min(1, n / D.aim.n), u = D.aim.k === 'mins' ? 'minutes' : 'pages';
  return `<div class="aim"><svg class="ring" viewBox="0 0 64 64" role="img" aria-label="${n} of ${D.aim.n} ${u} today"><circle cx="32" cy="32" r="27"/><circle class="on" cx="32" cy="32" r="27" pathLength="100" stroke-dasharray="${p * 100} 100" transform="rotate(-90 32 32)" ${p ? '' : 'style="display:none"'}/></svg><p><b>${n} of ${D.aim.n} ${u}</b><br><span class="soft">${p >= 1 ? 'Daily goal met.' : 'today'}</span></p><button data-do="aim">Change</button></div>`;
}
function aimSheet() {
  let k = D.aim?.k || 'pages'; const u = () => $('am2').textContent = k === 'mins' ? 'Minutes a day' : 'Pages a day';
  sheet(`<form id="amf" class="step" style="min-height:0"><h2>Daily goal</h2><div class="two seg" role="group" aria-label="Count by"><button type="button" data-k="pages" aria-pressed="${k === 'pages'}">Pages</button><button type="button" data-k="mins" aria-pressed="${k === 'mins'}">Minutes</button></div><label><span id="am2"></span><input id="am3" inputmode="numeric" maxlength="4" value="${D.aim?.n || 20}"></label><p class="soft small">Pages come from Update progress. Minutes come from the timer and from audiobook time.</p><div class="row"><button class="go">Save</button>${D.aim ? '<button type="button" id="am4">Turn off</button>' : ''}<button type="button" class="link" data-do="close">Cancel</button></div></form>`); u();
  $('amf').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { k = b.dataset.k; $('amf').querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', x === b)); u(); });
  const end = a => { D.aim = a; D.aimAt = Date.now(); store(); $('sheet').close(); draw(); }; if ($('am4')) $('am4').onclick = () => end(null);
  $('amf').onsubmit = e => { e.preventDefault(); const n = parseInt($('am3').value); if (n > 0) end({ k, n: Math.min(2000, n) }); };
}
