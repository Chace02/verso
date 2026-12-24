/* shelf.js: your own shelves, changing many books at once, and private reading notes */

/* ---------- Changing many books at once ---------- */
let sel = null; // a Set of book ids while selecting
const shelves = () => [...new Set(all().flatMap(([, b]) => b.shelves))].sort((a, b) => a.localeCompare(b));
function selecting(on) { sel = on ? new Set() : null; $('selb').textContent = on ? 'Done' : 'Select'; $('v-library').classList.toggle('sel', !!on); selBar(); draw(); }
function selBar() {
  $('selbar').hidden = !sel || view !== 'library'; if (!sel) return; const n = sel.size;
  $('selbar').innerHTML = `<p><b>${n ? plural(n, 'book') + ' selected' : 'Tap the books you want'}</b><button class="link" data-s="all">${allPicked() ? 'Clear' : 'Select all'}</button></p><div class="scroll">${[['status', 'Status'], ['post', 'Post reviews'], ['shelf', 'Shelf'], ['tag', 'Tag'], ['source', 'Where'], ['remove', 'Remove']].map(([k, t]) => `<button data-s="${k}" ${n ? '' : 'disabled'}>${t}</button>`).join('')}</div>`;
}
$('selb').onclick = () => selecting(!sel);
$('list').addEventListener('click', e => { // while selecting, a tap picks a book instead of opening it
  if (!sel) return; e.preventDefault(); e.stopPropagation(); const b = e.target.closest('[data-open]') || e.target.closest('.cell')?.querySelector('[data-open]'); if (!b) return; const id = b.dataset.open;
  sel.has(id) ? sel.delete(id) : sel.add(id); b.setAttribute('aria-pressed', sel.has(id)); selBar();
}, true);
function bulk(change, msg) {
  const before = {}, n = sel.size, now = Date.now(); for (const id of sel) { const b = D.books[id]; if (!b) continue; before[id] = b; D.books[id] = { ...b, ...change(b), touched: now }; }
  if (D.session && sel.has(D.session.id) && D.books[D.session.id]?.status !== 'reading') D.session = null;
  D.changes += n; $('sheet').close(); selecting(false); store(); draw(); toast(msg(n), 'Undo', () => { for (const id in before) D.books[id] = { ...before[id], touched: Date.now() }; store(); draw(); });
}
// The same steps as changing one book, except finish dates are left empty rather than guessed
const shownIds = () => [...document.querySelectorAll('#list [data-open]')].map(b => b.dataset.open), allPicked = () => { const L = shownIds(); return L.length > 0 && L.every(id => sel.has(id)); };
const toStatus = s => b => s === b.status ? {} : { status: s, hide: false, snooze: s === 'finished' ? NEVER : 0, ...(s === 'finished' ? { progress: 100, page: b.pages, pos: b.len } : {}), ...(b.status === 'finished' ? { finished: '', ...(s === 'reading' && b.finished ? { reads: [...b.reads, b.finished] } : {}), ...(s === 'reading' ? { progress: 0, page: 0, pos: 0 } : {}) } : {}), ...(s === 'reading' && (!b.started || b.status === 'finished') ? { started: today() } : {}) };
$('selbar').onclick = e => {
  const k = e.target.closest('[data-s]')?.dataset.s; if (!k) return;
  if (k === 'all') { const clear = allPicked(); shownIds().forEach(id => clear ? sel.delete(id) : sel.add(id)); draw(); return selBar(); }
  const choices = (t, L, extra = '') => sheet(`<div class="step" style="min-height:0"><h2>${t}</h2><div class="in2">${L.map(([v, n]) => `<button class="big" data-v2="${esc(v)}">${esc(n)}</button>`).join('')}</div>${extra}<button class="link" data-do="close">Cancel</button></div>`);
  const typed = (label, ph) => `<form id="sxf" class="row"><input id="sxn" maxlength="30" placeholder="${ph}" aria-label="${label}" autocomplete="off"><button class="go">Add</button></form>`;
  const wire = fn => { $('sb').querySelectorAll('[data-v2]').forEach(b => b.onclick = () => fn(b.dataset.v2)); if ($('sxf')) $('sxf').onsubmit = ev => { ev.preventDefault(); const v = $('sxn').value.trim(); if (v) fn(v); }; };
  if (k === 'status') { choices('Set status', Object.entries(ST)); wire(v => bulk(toStatus(v), n => plural(n, 'book') + ' moved to ' + ST[v] + '.')); }
  if (k === 'source') { choices('Where do you have them?', [...new Set([...SRC, ...all().map(([, b]) => b.source).filter(Boolean)])].map(s => [s, s])); wire(v => bulk(() => ({ source: v }), n => plural(n, 'book') + ' set to ' + v + '.')); }
  if (k === 'tag') { const used = [...new Set([...all().flatMap(([, b]) => b.tags), ...TAGS])].slice(0, 24); choices('Add a tag', used.map(s => [s, s]), typed('New tag', 'New tag')); wire(v => bulk(b => ({ tags: b.tags.includes(v) ? b.tags : [...b.tags, v] }), n => 'Tagged ' + plural(n, 'book') + '.')); }
  if (k === 'shelf') { const here = tab[0] === '@' ? [['-', 'Take off ' + tab.slice(1)]] : []; choices('Put on a shelf', [...here, ...shelves().map(s => ['+' + s, s])], typed('New shelf', 'New shelf, like Beach reads')); wire(v => { if (v === '-') { const s = tab.slice(1); return bulk(b => ({ shelves: b.shelves.filter(x => x !== s) }), n => plural(n, 'book') + ' taken off ' + s + '.'); } const s = v[0] === '+' ? v.slice(1) : v; bulk(b => ({ shelves: b.shelves.includes(s) ? b.shelves : [...b.shelves, s] }), n => plural(n, 'book') + ' put on ' + s + '.'); }); }
  if (k === 'post') return postSheet();
  if (k === 'remove') ask('Remove ' + plural(sel.size, 'book') + '?', 'They leave your library, along with their ratings, reviews and notes. You can undo right after.', 'Remove').then(ok => {
    if (!ok) return; const before = {}, n = sel.size; for (const id of sel) { const b = D.books[id]; if (!b) continue; before[id] = b; delete D.books[id]; D.gone[id] = Date.now(); if (b.shared) queueReview(id, null, b); if (D.session?.id === id) D.session = null; }
    selecting(false); store(); draw(); toast('Removed ' + plural(n, 'book') + '.', 'Undo', () => { for (const id in before) { D.books[id] = { ...before[id], touched: Date.now() + 1 }; delete D.gone[id]; if (before[id].shared) queueReview(id, before[id], null); } store(); draw(); });
  });
};
// Posts the reviews of every selected book, or takes them down
const canPost = b => (rated(b) || !!b.review.trim()) && ['finished', 'stopped'].includes(b.status);
function postSheet() {
  const L = [...sel].map(id => [id, D.books[id]]).filter(x => x[1]), up = L.filter(([, b]) => !b.shared && canPost(b)), worded = up.filter(([, b]) => b.review.trim()), down = L.filter(([, b]) => b.shared), not = L.length - up.length - down.length;
  if (!user || !me) return sheet(`<div class="step" style="min-height:0"><h2>Post your reviews</h2><p>You need a free account so other readers can see them.</p><button class="go big" data-do="readers">Set up an account</button><button class="link" data-do="close">Cancel</button></div>`);
  const some = worded.length && worded.length < up.length;
  sheet(`<div class="step" style="min-height:0"><h2>Post your reviews</h2>${up.length ? `<p>${me.private ? 'Your account is private, so only followers you’ve approved will see them.' : 'Anyone signed in to Between Pages will see them.'} Your private notes are never posted.</p>` : ''}
  ${up.length ? `<button class="go big" id="po1">Post ${some ? 'all ' + up.length + ', ratings too' : plural(up.length, worded.length ? 'review' : 'rating')}</button>` : `<p>${down.length ? 'Everything here that can be posted already is.' : 'None of these can be posted yet.'}</p>`}
  ${some ? `<button class="big" id="po2">Only the ${worded.length} with a written review</button>` : ''}${down.length ? `<button class="big" id="po3">Take down ${down.length} already posted</button>` : ''}
  ${not ? `<p class="soft small">${plural(not, 'book')} can’t be posted yet. Books need to be finished and have a rating or review.</p>` : ''}<button class="link" data-do="close">Cancel</button></div>`);
  if ($('po1')) $('po1').onclick = () => postMany(up, true); if ($('po2')) $('po2').onclick = () => postMany(worded, true); if ($('po3')) $('po3').onclick = () => postMany(down, false);
}
async function postMany(L, on) {
  if (on && !verified()) { $('sheet').close(); return toast('Confirm your email first. The link is in your inbox.'); }
  // Sent in this order, so written reviews of recent books end up at the top of the feed
  $('sb').querySelectorAll('.big').forEach(b => b.disabled = true); const held = [];
  if (on) try { for (const x of L) if (await wordCheck(x[1].review)) held.push(x); } catch (e) { $('sheet').close(); return toast(say(e)); } // the same word check as posting one
  const go = L.filter(x => !held.includes(x)).sort(([, a], [, b]) => !!a.review.trim() - !!b.review.trim() || a.finished.localeCompare(b.finished)).map(([id]) => id).filter(id => D.books[id]), flip = v => batch(() => { for (const id of go) { const b = D.books[id]; if (!b || b.shared === v) continue; D.books[id] = { ...b, shared: v, touched: Date.now() }; queueReview(id, D.books[id], b); } });
  $('sheet').close(); selecting(false); flip(on);
  toast((on ? go.length ? 'Posting ' + plural(go.length, 'book') + '.' : '' : 'Taking down ' + plural(go.length, 'review') + '.') + (held.length ? ` ${held.length === 1 ? held[0][1].title + ' wasn’t posted. It has' : held.length + ' weren’t posted. They have'} a word Between Pages doesn’t allow.` : ''), go.length ? 'Undo' : '', () => flip(!on));
}
function shelfSheet() {
  const s = tab.slice(1); sheet(`<form id="shf" class="step" style="min-height:0"><h2>Edit shelf</h2><label>Name<input id="shn" maxlength="30" value="${esc(s)}"></label><div class="row"><button class="go">Rename</button><button type="button" id="shd">Delete shelf</button><button type="button" class="link" data-do="close">Cancel</button></div><p class="soft small">Deleting a shelf keeps its books in your library.</p></form>`);
  const swap = v => { batch(() => { for (const [id, b] of all()) if (b.shelves.includes(s)) D.books[id] = { ...b, shelves: [...new Set(b.shelves.flatMap(x => x === s ? v ? [v] : [] : [x]))], touched: Date.now() }; }); tab = v ? '@' + v : 'all'; $('sheet').close(); draw(); };
  $('shf').onsubmit = e => { e.preventDefault(); const v = $('shn').value.trim(); if (v) swap(v); }; $('shd').onclick = () => swap('');
}
// Shelves on one book's page
function fillShelves(b) { $('shv').innerHTML = shelves().map(s => `<button data-sh="${esc(s)}" aria-pressed="${b.shelves.includes(s)}">${esc(s)}</button>`).join('') || '<p class="soft small">None yet. Make one, like Beach reads or Signed copies.</p>'; }
$('shv').onclick = e => { const s = e.target.closest('[data-sh]')?.dataset.sh; if (s) { const L = D.books[cur].shelves; save(cur, { shelves: L.includes(s) ? L.filter(x => x !== s) : [...L, s] }); fill(); } };
$('shaf').onsubmit = e => { e.preventDefault(); const s = $('shan').value.trim(), L = D.books[cur].shelves; if (s && !L.includes(s)) save(cur, { shelves: [...L, s] }); $('shan').value = ''; fill(); };

/* ---------- Private reading notes ---------- */
const placeOf = b => b.status !== 'reading' ? '' : AUDIO.test(b.source) && b.len ? hm(curPos(b)) + ' in' : b.pages && curPage(b) ? 'Page ' + curPage(b) : b.progress + '%';
function fillNotes(b) {
  const done = ['finished', 'stopped'].includes(b.status), L = b.notes;
  $('rnt').innerHTML = `<summary>Reading notes<span>${L.length || ''}</span></summary><div class="sec in2"><p class="soft small">Only you can see these.</p>${L.map((x, i) => `<div class="rep"><p class="soft small">${[x.w, new Date(x.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })].filter(Boolean).map(esc).join(', ')}</p><p class="rt">${esc(x.x)}</p>${done ? `<button type="button" class="link small" data-nu="${i}">Use in my review</button>` : ''}<button type="button" class="link small" data-nx="${i}">Delete</button></div>`).join('')}<form id="rnf" class="in2"><label>New note${placeOf(b) ? ' at ' + (b.status === 'reading' ? placeOf(b).replace(/^Page/, 'page') : '') : ''}<textarea id="rnx" rows="2" maxlength="1500" placeholder="A thought, a theory, something to remember"></textarea></label><div><button>Save note</button></div></form></div>`;
}
$('rnt').addEventListener('submit', e => { e.preventDefault(); const t = $('rnx').value.trim(), b = D.books[cur]; if (!t) return; $('rnx').value = ''; save(cur, { notes: [...b.notes, { x: t, w: placeOf(b), at: Date.now() }].slice(-300) }); fill(); });
$('rnt').addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset; if (!d) return; const b = D.books[cur];
  if (d.nu) { flush(); const r = $('rv').value.trim(); $('rv').value = (r ? r + '\n\n' : '') + b.notes[d.nu].x; flush(); $('rv').scrollIntoView({ block: 'center' }); toast('Added to your review.'); }
  if (d.nx) { save(cur, { notes: b.notes.filter((_, i) => i !== +d.nx) }, 'Note deleted.'); fill(); }
});
// Don't lose a half-written note when the book is closed
function keepNote() { const t = $('rnx')?.value.trim(), b = D.books[cur]; if (t && b) { $('rnx').value = ''; save(cur, { notes: [...b.notes, { x: t, w: placeOf(b), at: Date.now() }].slice(-300) }); } }
function noteOn(id) { $('sheet').close(); openBook(id); $('rnt').open = true; $('rnx').focus(); }
