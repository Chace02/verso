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
// Title, author, cover (an Apple Books picture, or an Open Library number), genres, pages
const STARTERS = [['Fourth Wing', 'Rebecca Yarros', '126/v4/a7/eb/7a/a7eb7abe-cd2d-267b-fbdb-5cb1d62cd26d/9781649374080.jpg', 'fantasy/romance/ya/dragons', 522], ['It Ends With Us', 'Colleen Hoover', '211/v4/c8/6d/26/c86d26a8-16a6-118f-450b-c7000989a640/9781501110375.jpg', 'romance/contemp', 384], ['The Silent Patient', 'Alex Michaelides', '221/v4/8b/7a/1a/8b7a1ad8-bf54-7125-3875-3260b43ae1ec/9781250301710.jpg', 'thriller/psych', 352], ['A Court of Thorns and Roses', 'Sarah J. Maas', '211/v4/f1/0e/01/f10e0143-7d9a-9656-684d-b503e6bec53c/1029998265.jpg', 'fantasy/romance/ya', 451], ['The Housemaid', 'Freida McFadden', 15105883, 'thriller/psych/mystery', 336], ['Project Hail Mary', 'Andy Weir', '211/v4/13/fb/63/13fb6355-fce2-0e4b-08b7-48452037759a/9780593135211.d.jpg', 'thriller/scifi', 496], ['The Seven Husbands of Evelyn Hugo', 'Taylor Jenkins Reid', '126/v4/1e/f4/8b/1ef48b3d-5a62-27a5-2853-0ed8dffe46d4/9781501139246.jpg', 'romance/contemp', 400], ['The Hunger Games', 'Suzanne Collins', '128/v4/fc/4b/cc/fc4bcc5b-0883-2f17-cf92-f0f94aa6c909/9780545229937.jpg', 'scifi/ya/dystopia', 397], ['Where the Crawdads Sing', 'Delia Owens', '116/v4/c1/d8/6d/c1d86d87-3dc2-a15b-ddc6-7ff167adcba0/9780735219113.d.jpg', 'mystery/history/contemp', 416], ['Beach Read', 'Emily Henry', '123/v4/34/ef/05/34ef05ce-0728-6e00-0ddd-0436c6267a4b/9781984806741.d.jpg', 'romance/contemp', 376], ['Gone Girl', 'Gillian Flynn', '122/v4/a3/6f/1e/a36f1eef-0420-baf0-c9aa-7d1adc60439e/9780307588388.d.jpg', 'thriller/mystery/psych', 475], ['Circe', 'Madeline Miller', '113/v4/a4/fa/48/a4fa4887-5d06-88e8-77e0-5638afc376cd/9780316556330.jpg', 'fantasy/history', 404], ['The Love Hypothesis', 'Ali Hazelwood', '221/v4/ca/77/fc/ca77fcf3-1351-fefb-b329-78b782d2772a/9780593336830.d.jpg', 'romance/contemp', 398], ['The Hobbit', 'J.R.R. Tolkien', '122/v4/8a/d8/61/8ad861cd-9c83-512c-d13e-022e625ef4b6/9780547951973.jpg', 'fantasy/dragons', 310], ['The Midnight Library', 'Matt Haig', '221/v4/9d/26/72/9d267264-14ff-6964-573c-c22d3398fe05/9780525559481.d.jpg', 'fantasy/contemp', 304], ['Verity', 'Colleen Hoover', '221/v4/a4/14/39/a4143949-1d4b-2e26-1b50-bfdfe4838dc0/9781538724743.jpg', 'romance/thriller/psych', 341], ['Dune', 'Frank Herbert', '122/v4/85/70/2f/85702f34-2982-e2ee-d883-b5ffc3ae0897/9781101658055.d.jpg', 'fantasy/scifi', 604], ['The Cruel Prince', 'Holly Black', '128/v4/f9/3d/dd/f93ddddf-4782-e5de-e03c-0889cfb20490/9780316310284.jpg', 'fantasy/romance/ya', 378], ['The Shining', 'Stephen King', '221/v4/5e/c0/ce/5ec0ce00-5768-3c34-d72e-0377681b284f/9780385528863.d.jpg', 'psych/horror/paranormal', 506], ['All the Light We Cannot See', 'Anthony Doerr', '211/v4/f9/05/2d/f9052d98-791e-da97-b9a3-179198856d60/9781476746609.jpg', 'history', 544], ['Red, White & Royal Blue', 'Casey McQuiston', '126/v4/41/29/66/41296668-e2bb-eff3-0617-2784fc4a86e4/9781250316783.jpg', 'romance/contemp', 432], ['Throne of Glass', 'Sarah J. Maas', '211/v4/7c/af/0b/7caf0b02-62a5-ea76-a69e-a5de1cb11749/1030710725.jpg', 'fantasy/romance/ya', 432], ['Educated', 'Tara Westover', '116/v4/ac/b0/45/acb045ee-c0b2-4cae-ee27-4efadaa180ca/9780399590511.d.jpg', 'memoir', 384], ['The Night Circus', 'Erin Morgenstern', '211/v4/6c/1f/19/6c1f192c-52e1-ab88-7504-20a3c3d5c5ef/9780385534642.d.jpg', 'fantasy/romance/history', 512], ['Twilight', 'Stephenie Meyer', '221/v4/d2/f7/55/d2f75568-9096-78ab-e5f2-997326867096/9780316007443.jpg', 'romance/ya/vampires/paranormal', 498], ['Pride and Prejudice', 'Jane Austen', '221/v4/3a/d3/10/3ad310ad-5686-af8c-82b3-2fbbb492a5e6/854987b2-dc1f-4f5a-a086-2c08d088d81d_cover_image.png', 'romance/history', 352], ['Six of Crows', 'Leigh Bardugo', '221/v4/65/33/b7/6533b796-d2b8-66c6-7ac2-5b227f2e57f6/9781627795227.jpg', 'fantasy/ya', 512], ['And Then There Were None', 'Agatha Christie', '116/v4/ce/cc/46/cecc460e-3d9b-670a-ad30-3e23c2916f4e/Hum-Books-Black-Cover.jpg', 'thriller/mystery', 222], ['The Book Thief', 'Markus Zusak', '221/v4/f4/8d/77/f48d77fd-fa32-fd1f-0a32-76b72774edc1/9780307433848.d.jpg', 'history/ya', 556], ['The Haunting of Hill House', 'Shirley Jackson', '221/v4/6c/b8/10/6cb810f9-0903-1ef3-6e92-896a7fdcef26/9781101530641.d.jpg', 'psych/horror', 246]];
const starter = ([title, author, c, gen, pages]) => ({ title, author, cover: c > 0 ? `https://covers.openlibrary.org/b/id/${c}-L.jpg` : `https://is1-ssl.mzstatic.com/image/thumb/Publication${c}/400x600bb.jpg`, gen: gen.split('/'), pages });
function quickStart() {
  const on = new Set(), S = STARTERS.map(starter);
  sheet(`<div class="step"><h2>Which of these did you love?</h2><p class="soft">Tap three or more to get recommendations right away.</p><div class="grid" id="qs">${S.map((b, i) => `<button class="cover pk" data-i="${i}" aria-pressed="false" style="background:${tint(b.title)}" aria-label="${esc(b.title)}">${art(b)}</button>`).join('')}</div><div class="stick"><button class="go big" id="qn1">Skip</button></div></div>`);
  $('qs').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i, y = !on.has(i); y ? on.add(i) : on.delete(i); b.setAttribute('aria-pressed', y); $('qn1').textContent = on.size ? 'Next, ' + plural(on.size, 'book') : 'Skip'; };
  $('qn1').onclick = () => {
    batch(() => { for (const i of on) { const b = S[i]; if (!same(b)) { const id = add(b, 'finished'); D.books[id] = { ...D.books[id], rating: 5, snooze: NEVER, gen: b.gen, looked: Date.now(), v: 3 }; } } });
    tour(on.size);
  };
}
const TOUR = [['Now', 'home', 'The books you’re reading, with a bar for how far you are. Between Pages asks each day if you read.'], ['Library', 'library', 'Every book you’ve read, own or want. Sort them into shelves of your own.'], ['Add', 'add', 'Search, scan a barcode or pick from books chosen for you.'], ['Readers', 'readers', 'Follow people, post reviews, read with friends and join book clubs. This part needs a free account.'], ['Year', 'year', 'Your stats, plus images to share.']];
function tour(n) {
  sheet(`<div class="step"><h2>Finding your way around</h2>${n ? `<p class="soft">Added ${plural(n, 'book')} as finished with 5 stars. You can change that on each book.</p>` : ''}<div class="tour">${TOUR.map(([t, v, p]) => `<div>${$('nav').querySelector(`[data-v=${v}] svg`).outerHTML}<p><b>${t}</b><br><span class="soft">${p}</span></p></div>`).join('')}</div>${n == null ? '<button class="go big" data-do="close">Done</button>' : '<button class="go big" id="qt1">Next</button>'}</div>`);
  if ($('qt1')) $('qt1').onclick = () => {
    sheet(`<form id="qf1" class="step" style="min-height:0"><h2>What are you reading now?</h2><label class="lab">Title or author<input id="qr" type="search" autocomplete="off"></label><button class="go big">Find it</button><button type="button" class="link" id="qz">${n >= 3 ? 'Nothing right now, show my recommendations' : 'Nothing right now'}</button></form>`);
    $('qz').onclick = () => { $('sheet').close(); n >= 3 ? SOCIAL_seerecs() : go('home'); };
    $('qf1').onsubmit = e => { e.preventDefault(); const q = $('qr').value.trim(); $('sheet').close(); if (!q) return go('home'); go('add'); $('q').value = q; $('ff').requestSubmit(); };
  };
}
const SOCIAL_seerecs = () => { recAll = true; hits = []; $('msg').textContent = ''; go('add'); $('q').blur(); $('recs').scrollIntoView(); };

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
  if (!D.aim) return D.noaim ? '' : '<div class="aim" style="display:block"><p class="soft">Want a small goal for each day?</p><div class="row" style="margin-top:10px"><button data-do="aim">Set a daily goal</button><button class="link" data-do="noaim">No thanks</button></div></div>';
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
