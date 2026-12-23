/* wheel.js: the reading wheel, for when you can't decide */
// items: [{ title, b, ... }]. Up to 12 fit, so a longer list is sampled.
function spinWheel(items, o) {
  const pool = [...items]; let on = [], turn = 0, busy = false;
  const deal = () => { on = [...pool].sort(() => Math.random() - .5).slice(0, 12); };
  const wheel = () => {
    const n = on.length, seg = 360 / n, pt = a => [100 + 98 * Math.sin(a * Math.PI / 180), 100 - 98 * Math.cos(a * Math.PI / 180)].map(v => v.toFixed(2)).join(' ');
    return `<svg viewBox="0 0 200 200" aria-hidden="true">${on.map((x, i) => { const c = GREENS[(i === n - 1 && n % GREENS.length === 1 ? i + 1 : i) % GREENS.length]; return `${n === 1 ? `<circle cx="100" cy="100" r="98" fill="${c}"/>` : `<path d="M100 100L${pt(i * seg)}A98 98 0 ${seg > 180 ? 1 : 0} 1 ${pt((i + 1) * seg)}z" fill="${c}"/>`}<text transform="rotate(${(i + .5) * seg - 90} 100 100)" x="190" y="100" text-anchor="end" dominant-baseline="middle">${esc(clip(x.title, n > 8 ? 16 : 18))}</text>`; }).join('')}<circle cx="100" cy="100" r="13" class="hub"/></svg>`;
  };
  const show = () => {
    sheet(`<div class="step">${sheetTop(o.title || 'Reading wheel')}${o.filters ? `<div class="scroll" id="wf">${o.filters.map(([k, t]) => `<button data-wf="${esc(k)}" aria-pressed="${o.on === k}">${esc(t)}</button>`).join('')}</div>` : ''}${on.length ? `<div class="wheel"><i></i><div id="wh">${wheel()}</div></div><div id="wr" role="status">${pool.length > on.length ? `<p class="soft small">12 of ${pool.length} books are on the wheel. <button class="link small" id="wm">Swap them</button></p>` : ''}</div><button class="go big" id="ws">Spin</button>` : '<p class="soft">No books fit that. Try another choice.</p>'}</div>`);
    if (o.filters) $('wf').onclick = e => { const k = e.target.closest('[data-wf]')?.dataset.wf; if (k != null && !busy) o.pickFilter(k); };
    if ($('wm')) $('wm').onclick = () => { if (!busy) { deal(); turn = 0; show(); } }; if ($('ws')) $('ws').onclick = spin;
  };
  const spin = () => {
    if (busy) return; busy = true; const w = Math.floor(Math.random() * on.length), seg = 360 / on.length, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, el = $('wh');
    turn = Math.ceil(turn / 360) * 360 + (calm ? 0 : 360 * 5) + 360 - (w + .2 + Math.random() * .6) * seg; $('wr').innerHTML = ''; $('ws').disabled = true;
    el.style.transition = calm ? 'none' : 'transform 4.2s cubic-bezier(.12,.72,.1,1)'; el.style.transform = `rotate(${turn}deg)`;
    setTimeout(() => {
      busy = false; if (!el.isConnected) return; const x = on[w]; $('ws').disabled = false; $('ws').textContent = 'Spin again'; $('ws').classList.remove('go');
      $('wr').innerHTML = `<div class="pickr win"><span>${coverPic(x.b, 1)}</span><div><b class="ti">${esc(x.title)}</b><p class="soft small">${esc(x.b.author || '')}</p></div></div><div class="row" style="margin-top:12px"><button class="go" id="wg">${o.act}</button>${pool.length > 1 ? '<button id="wx">Take it off</button>' : ''}</div>`;
      $('wg').onclick = () => { $('sheet').close(); o.go(x); }; if ($('wx')) $('wx').onclick = () => { pool.splice(pool.indexOf(x), 1); deal(); turn = 0; show(); };
    }, calm ? 60 : 4300);
  };
  deal(); show();
}
// The wheel for your own books, opened beside "Pick my next read"
function myWheel(k = 'all', act, done) {
  const A = all().filter(([, b]) => ['owned', 'want'].includes(b.status) && !waiting(b)); if (A.length < 2) return toast('Add a couple of books you own or want first.');
  const has = { all: () => true, owned: b => b.status === 'owned', want: b => b.status === 'want', ...Object.fromEntries(Object.keys(MOODS).map(m => [m, b => moodsOf(b).has(m)])), ...Object.fromEntries(shelves().map(s => ['@' + s, b => b.shelves.includes(s)])) };
  const names = { all: 'Everything', owned: 'I own', want: 'I want', ...MOODS, ...Object.fromEntries(shelves().map(s => ['@' + s, s])) }, filters = Object.keys(has).filter(f => f === 'all' || A.some(([, b]) => has[f](b))).map(f => [f, names[f]]); filters.push(['+', 'Choose books']);
  spinWheel(A.filter(([, b]) => has[k](b)).map(([id, b]) => ({ id, title: b.title, b })), { on: k, filters, act: act || 'Start reading', go: x => done ? done(x.id) : (save(x.id, { status: 'reading' }, 'Enjoy it.'), go('home')), pickFilter: f => f === '+' ? chooseForWheel(A, act, done) : myWheel(f, act, done) });
}
function chooseForWheel(A, act, done) {
  const on = new Set();
  sheet(`<div class="step">${sheetTop('Choose books')}<div class="in2" id="cw">${A.sort((a, b) => a[1].title.localeCompare(b[1].title)).map(([id, b]) => `<label class="pickr"><span>${coverPic(b, 1)}</span><span><b class="ti">${esc(b.title)}</b><br><span class="soft small">${esc(b.author)}</span></span><input type="checkbox" value="${esc(id)}"></label>`).join('')}</div><div class="stick"><button class="go big" id="cwg" disabled>Pick at least two</button></div></div>`);
  $('cw').onchange = e => { e.target.checked ? on.add(e.target.value) : on.delete(e.target.value); $('cwg').disabled = on.size < 2; $('cwg').textContent = on.size < 2 ? 'Pick at least two' : 'Put ' + on.size + ' on the wheel'; };
  $('cwg').onclick = () => spinWheel([...on].map(id => ({ id, title: D.books[id].title, b: D.books[id] })), { act: act || 'Start reading', go: x => done ? done(x.id) : (save(x.id, { status: 'reading' }, 'Enjoy it.'), go('home')) });
}
Object.assign(SOCIAL, { wheel: () => myWheel(), quickstart: quickStart, tour: () => tour(), aim: aimSheet, editshelf: shelfSheet, buddywheel: () => myWheel('all', 'Buddy read this', id => startBuddy(id)),
  clubwheel: () => { const p = P.page; spinWheel(p.sugs.filter(s => !P.blocks.has(s.uid)).map(s => ({ ...s, b: { title: s.title, author: s.author, cover: goodCover(s.cover) } })), { title: 'Club wheel', act: 'Read this next', go: s => nextBook(s) }); } });
