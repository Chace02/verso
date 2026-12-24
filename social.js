/* social.js: accounts, online backup, shared reviews, following. All optional.
   Firebase is loaded only when someone signs in or opens the Readers tab.
   These settings are public by design. firestore.rules is what protects the data. */
const FIREBASE = { apiKey: 'AIzaSyD1tGXCtAuqG_N9H7n_fgVY2JLQtKwzw0w', authDomain: 'verso-reading.firebaseapp.com', projectId: 'verso-reading', appId: '1:30245249010:web:ab30fdf10f6314caa4d56b' };
const LOCAL = location.hostname === '127.0.0.1';
let F = null, auth, db, user = null, me = null, booting = null, authReady = null;
const P = { tab: 'feed', page: null, follows: null, requests: [], followers: [], blocks: null, feed: null, recent: null, match: null, same: null, likes: null, act: null, groups: null, lists: null, picks: null, fb: null, fvotes: null, admin: null, newF: false, gnotes: null, myfb: null, reports: null, allfb: null, ups: null, link: null, fresh: 0, msg: '', mode: 'up' };

const ref = (...p) => F.doc(db, ...p), col = (...p) => F.collection(db, ...p);
const rows = async q => (await F.getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
const verified = () => !!user?.emailVerified;
function cloud() {
  return booting ||= (async () => {
    F = await import('./firebase.js');
    const app = F.initializeApp(FIREBASE);
    auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence] }); db = F.getFirestore(app);
    if (LOCAL) { F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
    await new Promise(ok => { F.onAuthStateChanged(auth, async u => { await signedIn(u).catch(() => {}); ok(); draw(); }); });
  })().catch(e => { booting = null; throw e; });
}
async function signedIn(u) {
  const keep = P.page; user = u; me = null; Object.assign(P, { page: null, follows: null, requests: [], followers: [], blocks: null, feed: null, recent: null, match: null, same: null, found: null, q: '', likes: null, act: null, groups: null, lists: null, picks: null, fb: null, admin: null, newF: false, gnotes: null, myfb: null, reports: null, allfb: null, ups: null }); if (keep?.lid) P.page = keep; dots();
  try { u ? localStorage.setItem('verso-in', '1') : localStorage.removeItem('verso-in'); } catch (e) { }
  if (!u) return;
  const d = await F.getDoc(ref('users', u.uid)); me = d.exists() ? d.data() : null;
  await claimPhone(); syncNow(); if (me) { noteJoin(); loadActivity(); peekFeedback(); }
}
// One private line per account saying when it was made. Only the app's owner can read them, for the sign-up count.
async function noteJoin() {
  const u = user; try { if (localStorage.getItem('verso-join') === u.uid) return; const r = ref('joins', u.uid);
    if (!(await F.getDoc(r)).exists()) await F.setDoc(r, { at: new Date(Math.min(Date.now() - 6e4, Date.parse(u.metadata.creationTime) || Infinity)) });
    localStorage.setItem('verso-join', u.uid); } catch (e) { }
}
const say = e => ({ 'auth/email-already-in-use': 'That email already has an account. Sign in instead.', 'auth/invalid-credential': 'That email and password don’t match.', 'auth/wrong-password': 'That password isn’t right.', 'auth/weak-password': 'Use a longer password, at least 8 characters.', 'auth/password-does-not-meet-requirements': 'Use a longer password, at least 8 characters.', 'auth/invalid-email': 'That email doesn’t look right.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.', 'auth/network-request-failed': 'You’re offline. Try again once you’re connected.', 'resource-exhausted': 'Between Pages has reached today’s free limit. Your own library still works. Try this again tomorrow.', 'permission-denied': 'That isn’t allowed. If your account is new, confirm your email first.', unavailable: 'You’re offline. Try again once you’re connected.' })[e?.code] || 'That didn’t go through. Try again in a minute.';

/* ---------- Online library backup ---------- */
let syncing = false, syncT = null, lastPush = 0, quiet = false;
function queueSync() { // called every time something is saved
  if (quiet) return; D.dirty = true; if (!user) return;
  clearTimeout(syncT); syncT = setTimeout(syncNow, Math.max(8000, lastPush + 120000 - Date.now())); // at most every two minutes
}
const squeeze = async (s, C) => new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new C('gzip'))).arrayBuffer());
// A phone that held someone else's library shouldn't mix two people's books
async function claimPhone() {
  if (D.owner && D.owner !== user.uid && Object.keys(D.books).length) {
    const ok = await ask('This ' + DEV + ' has another account’s books', 'Switch to this account’s library? The other account’s books are backed up under that account and will be removed from this ' + DEV + '.', 'Switch libraries');
    if (!ok) { await F.signOut(auth); return; }
    quiet = true; D = blank(); quiet = false;
  }
  D.owner = user.uid; quiet = true; store(); quiet = false;
}
function ask(h, p, yes) {
  return new Promise(ok => { let a = false; sheet(`<div class="step" style="min-height:0"><h2>${esc(h)}</h2><p>${esc(p)}</p><div class="row"><button class="go" id="ay">${esc(yes)}</button><button id="an">Cancel</button></div></div>`); $('ay').onclick = () => { a = true; $('sheet').close(); }; $('an').onclick = () => $('sheet').close(); $('sheet').addEventListener('close', () => ok(a), { once: true }); });
}
async function syncNow() {
  if (!user || syncing || broken || !navigator.onLine || D.owner !== user.uid) return; syncing = true; const uid = user.uid;
  try {
    const meta = await F.getDoc(ref('libs', uid)), m = meta.exists() ? meta.data() : null;
    if (m && m.at !== D.cloudAt) {
      const parts = await Promise.all([...Array(m.n)].map((_, i) => F.getDoc(ref('libs', uid, 'parts', String(i)))));
      const bytes = await new Blob(parts.map(p => p.data().b.toUint8Array())).arrayBuffer();
      const had = JSON.stringify(D.books); mergeIn(clean(JSON.parse(new TextDecoder().decode(await squeeze(bytes, DecompressionStream)))));
      D.cloudAt = m.at; if (JSON.stringify(D.books) !== had) D.dirty = true;
    }
    if (D.dirty || !m) {
      D.dirty = false; const { books, goals, goalsAt, log, days, name, gone, daily, picks, seen, nope, heard, aim, aimAt } = D, z = await squeeze(JSON.stringify({ books, goals, goalsAt, log, days, name, gone, daily, picks, seen, nope, heard, aim, aimAt }), CompressionStream), n = Math.ceil(z.length / 9e5);
      if (n > 8) throw Error('too big');
      const at = Date.now(), b = F.writeBatch(db); b.set(ref('libs', uid), { at, n });
      for (let i = 0; i < n; i++) b.set(ref('libs', uid, 'parts', String(i)), { b: F.Bytes.fromUint8Array(z.slice(i * 9e5, (i + 1) * 9e5)) });
      for (let i = n; i < (m?.n || 0); i++) b.delete(ref('libs', uid, 'parts', String(i)));
      try { await b.commit(); } catch (e) { D.dirty = true; throw e; }
      D.cloudAt = at; lastPush = Date.now(); D.backedUp = at;
    }
    await sendReviews(); await pushGroups(); P.syncError = '';
  } catch (e) { P.syncError = say(e); } finally { syncing = false; quiet = true; store(); quiet = false; draw(); }
}
document.addEventListener('visibilitychange', () => { if (user && (document.hidden ? D.dirty : true)) syncNow(); });
addEventListener('online', () => { syncNow(); if (LOST.size || P.down || P.actDown || authReady === false) retry(); });

/* ---------- Sharing a review on Between Pages ---------- */
const slug = b => { const k = bookKey(b).replace('|', ' ').trim().replace(/[^a-z0-9]+/g, '-').slice(0, 110); return /[a-z0-9]/.test(squash(b.title)) ? k : 'x' + [...String(b.title + b.author)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36); };
const goodCover = c => /^https:\/\/(covers\.openlibrary\.org|[a-z0-9-]+\.mzstatic\.com)\//.test(c) ? c : '';
// Notes what needs sending, so it still goes out later if the phone is offline
function queueReview(id, b, old) {
  const was = old?.shared && slug(old), now = b?.shared && slug(b);
  if (was && was !== now) D.outbox[was] = '';
  if (now) D.outbox[now] = id;
  if (was || now) { clearTimeout(queueReview.t); queueReview.t = setTimeout(syncNow, 4000); }
}
async function sendReviews() {
  if (!me || !verified()) return;
  let snag = null;
  for (const [k, id] of Object.entries(D.outbox)) try {
    const b = D.books[id], r = ref('reviews', user.uid + '_' + k);
    const q = b?.shared && b.quotes.includes(b.pubq) ? b.pubq : '', qno = q && await wordCheck(q); if (qno) { D.books[id].pubq = ''; toast('Your quote from ' + b.title + ' wasn’t posted. ' + qno); }
    const no = b?.shared && await wordCheck(b.review); if (no) { delete D.outbox[k]; toast('Your review of ' + b.title + ' wasn’t updated on Between Pages. ' + no); continue; }
    if (b?.shared) await F.setDoc(r, { uid: user.uid, user: me.username, key: k, title: b.title, author: b.author, cover: goodCover(b.cover), rating: b.rating, spice: b.spice, text: b.review.slice(0, 4000), quote: qno ? '' : q, spoiler: b.spoiler, priv: me.private, at: F.serverTimestamp() }, { merge: true });
    else { await purgeReview(r.id); await F.deleteDoc(r); }
    if (D.outbox[k] === id) delete D.outbox[k];
    P.feed = P.recent = null;
  } catch (e) { if (!/permission-denied|invalid-argument/.test(e.code)) throw e; snag ||= e; } // one refused review shouldn't hold up the rest
  if (snag) throw snag;
}
// One short quote can go along with a review
function quotePick(b) {
  const L = b.quotes.filter(q => q.length <= 300);
  return L.length ? `<label class="lab">Favorite quote to post with it<select id="pq"><option value="">None</option>${L.map((q, i) => `<option value="${i}"${q === b.pubq ? ' selected' : ''}>${esc(clip(q, 70))}</option>`).join('')}</select></label>` : `<p class="soft small">${b.quotes.length ? 'Your saved quotes are too long to post. Save one under 300 characters to add it to your review.' : 'Save a favorite quote below and you can post it with your review.'}</p>`;
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'pq') return; const id = cur, b = D.books[id], q = e.target.value === '' ? '' : b.quotes.filter(q => q.length <= 300)[+e.target.value] || '';
  const no = q && await wordCheck(q).catch(() => ''); if (no) { fill(); return toast(no); }
  save(id, { pubq: q }); if (cur === id) fill(); if (b.shared) toast(q ? 'Quote added to your review.' : 'Quote taken off your review.');
});
// The "Share on Between Pages" part of a book's page
function shareBox(b) {
  const can = (rated(b) || b.review) && ['finished', 'stopped'].includes(b.status);
  if (!user || !me) return can ? '<button class="link small" data-do="readers">Post this on Between Pages with a free account</button>' : ''; // one quiet line, and only once there is something to post
  return `<div class="panel in2" style="padding:16px">${!can && !b.shared ? '' : `<div class="sw"><span><b>Post on Between Pages</b><br><span class="soft small">${!can ? 'Finish the book and add a rating or review first.' : me.private ? 'Only your approved followers will see it.' : 'Anyone signed in to Between Pages can see it.'}</span></span><button role="switch" aria-checked="${!!b.shared}" aria-label="Post on Between Pages" data-do="toggleshare"></button></div>`}
  ${b.shared ? `<div class="sw"><span>Hide it as a spoiler</span><button role="switch" aria-checked="${!!b.spoiler}" aria-label="Hide it as a spoiler" data-do="togglespoiler"></button></div>` : ''}${can || b.shared ? quotePick(b) : ''}<div class="row"><button data-do="bookreaders">What other readers think</button><button data-do="notescur">Content notes</button>${['finished', 'stopped'].includes(b.status) ? '' : '<button data-do="buddycur">Buddy read</button>'}</div></div>`;
}

/* ---------- Readers tab ---------- */
const when = t => { const ms = t?.toMillis?.() || Date.now(), d = Math.floor((Date.now() - ms) / DAY); return d < 1 ? 'today' : d < 7 ? plural(d, 'day') + ' ago' : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
const face = u => `<span class="face" style="background:${tint(u)}" aria-hidden="true">${esc(u[0].toUpperCase())}</span>`;
// Follow, Request, Following or Requested, whichever fits
const followBtn = (uid, priv, word) => { const f = P.follows.get(uid); return uid === user.uid || P.blocks.has(uid) ? '' : f ? `<button data-unfollow>${f.ok ? 'Following' : 'Requested'}</button>` : `<button class="go" data-follow>${word || (priv ? 'Request' : 'Follow')}</button>`; };
const EYE = '<svg viewBox="0 0 24 24"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/><path class="off" d="M4 20L20 4"/></svg>';
const passField = (id, label, auto, min = 1) => `<div class="lab"><label for="${id}">${label}</label><span class="pw"><input id="${id}" type="password" autocomplete="${auto}" minlength="${min}" autocapitalize="none" spellcheck="false" required><button type="button" data-eye aria-label="Show password">${EYE}</button></span></div>`;
function showPass(t) { const i = t.previousElementSibling, on = i.type === 'password'; i.type = on ? 'text' : 'password'; t.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); }
const okReview = r => r && typeof r.title === 'string' && !P.blocks?.has(r.uid);
function reviewCard(r, showBook = true) {
  const mine = r.uid === user.uid, b = { title: r.title, author: r.author, cover: goodCover(r.cover), rating: r.rating };
  const q = String(r.quote || '').trim().replace(/^["“”]+|["“”]+$/g, ''), words = (r.text ? `<p class="rt">${esc(r.text)}</p>` : '') + (q ? `<blockquote class="rq">“${esc(q)}”</blockquote>` : '');
  return `<article class="rev" data-uid="${esc(r.uid)}" data-user="${esc(r.user)}" data-rid="${esc(r.id)}"><div class="who"><button class="link" data-person>${face(r.user)}@${esc(r.user)}</button><span class="soft small">${when(r.at)}</span>${mine || P.follows.has(r.uid) || P.page?.uid ? '' : '<button class="fol" data-follow>Follow</button>'}${mine ? '' : '<button class="icon" data-more aria-label="Report or block">•••</button>'}</div>
  <div class="${showBook ? 'rb' : ''}">${showBook ? `<button class="cover" data-bookpage style="background:${tint(b.title)}" aria-label="Reviews of ${esc(b.title)}">${art(b)}</button>` : ''}<div>${showBook ? `<b class="ti">${esc(r.title)}</b><br><span class="soft small">${esc(r.author)}</span><br>` : ''}${rated(b) ? stars(b) + ` <small>${b.rating}</small>` : ''}${showBook && !mine && rated(same(b)?.[1] || {}) ? ` <small class="soft">You gave it ${same(b)[1].rating}</small>` : ''}${r.spice ? ` <small class="soft">Spice ${+r.spice} of 5</small>` : ''}
  ${words ? r.spoiler && !mine ? `<div hidden>${words}</div><button data-reveal>Show spoiler</button>` : words : ''}${showBook && !mine && !same(b) ? '<div><button data-wantit>Want it</button></div>' : ''}</div></div>${reviewFoot(r)}</article>`;
}
const cards = (L, none, book) => L ? L.filter(okReview).length ? L.filter(okReview).map(r => reviewCard(r, book)).join('') : `<p class="soft">${none}</p>` : '<p class="soft">Loading…</p>';
// In a mixed list, someone who posts a lot at once shows three reviews and a way to see the rest
function mixed(L, none) {
  if (!L) return cards(L, none); const ok = L.filter(okReview), n = {}; for (const r of ok) n[r.uid] = (n[r.uid] || 0) + 1; const at = {};
  return ok.map(r => { const i = at[r.uid] = (at[r.uid] || 0) + 1; return i > 3 ? '' : reviewCard(r) + (i === 3 && n[r.uid] > 3 ? `<div data-uid="${esc(r.uid)}" data-user="${esc(r.user)}" style="margin:16px 0"><button class="big" data-person>More from @${esc(r.user)}</button></div>` : ''); }).join('') || cards([], none);
}
const personRow = (uid, name, extra = '') => `<div class="person" data-uid="${esc(uid)}" data-user="${esc(name)}"><button class="link" data-person>${face(name)}@${esc(name)}</button><span class="row">${extra}</span></div>`;

const noSignal = what => `<div class="panel empty"><p>${navigator.onLine ? what + ' didn’t load. Your own library works as usual.' : 'No connection right now. Your own library works as usual.'}</p><button class="go" data-do="retry">Try again</button></div>`;
// Lists that couldn't load for lack of signal, so an empty one is never mistaken for "you have none"
const LOST = new Set(), TABOF = { feed: 'feed', recent: 'discover', match: 'discover', groups: 'together', fb: 'feedback' };
const lose = (name, e) => (!navigator.onLine || e.code === 'unavailable') && !!LOST.add(name);
function refetch() { for (const n of LOST) P[n] = null; if (LOST.has('match')) P.same = P.picks = null; LOST.clear(); P.down = P.actDown = false; }
function retry() { refetch(); if (authReady === false) authReady = null; if (view === 'bell') loadActivity(true); if (view === 'readers' || view === 'bell') draw(); }
function drawReaders() {
  const el = $('readers'); $('rtabs').hidden = !(user && me && !P.page);
  if (authReady !== true) { el.innerHTML = authReady === false ? noSignal('Readers') : '<p class="soft">Loading…</p>'; if (authReady === null) { authReady = undefined; cloud().then(() => authReady = true, () => authReady = false).then(draw); } return; }
  if (P.page?.lid) return el.innerHTML = listPage();
  if (!user) return el.querySelector('#af') ? null : signForm(el);
  if (!me) return el.querySelector('#uf') ? null : nameForm(el);
  for (const b of $('rtabs').children) b.setAttribute('aria-pressed', b.dataset.rt === P.tab);
  if (drawReaders.was !== P.tab && !P.page) { drawReaders.was = P.tab; $('rtabs').querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  if (!el.querySelector('#af,#uf') && document.activeElement?.closest?.('#readers') && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; // someone is typing. The sign-in form doesn't count: pressing Enter leaves the cursor in it
  if (!P.follows) { if (P.down) return el.innerHTML = noSignal('Readers'); loadPeople(); el.innerHTML = '<p class="soft">Loading…</p>'; return; }
  if (P.link) setTimeout(useLink); loadLikes(); dots();
  const top = verified() ? '' : `<div class="nudge"><p>Confirm your email to post and follow. We sent a link to ${esc(user.email)}. Check spam if you don’t see it.</p><div class="row"><button class="go" data-do="checkmail">I’ve confirmed it</button><button data-do="sendmail">Send it again</button></div></div>`;
  if (P.page) return el.innerHTML = top + (P.page.cmp ? comparePage() : P.page.key ? bookPage() : P.page.gid ? groupPage() : personPage());
  if ([...LOST].some(n => TABOF[n] === P.tab)) return el.innerHTML = noSignal('This page');
  if (P.tab === 'feedback') el.innerHTML = top + feedbackTab();
  else if (P.tab === 'together') el.innerHTML = top + togetherTab();
  else if (P.tab === 'feed') {
    if (!P.feed) loadFeed();
    el.innerHTML = top + (P.requests.length ? `<section class="block"><h2>Follow requests</h2>${P.requests.map(r => personRow(r.from, r.fromUser, `<button class="go" data-ok="${esc(r.id)}">Approve</button><button data-no="${esc(r.id)}">Decline</button>`)).join('')}</section>` : '') + `<section class="block">${P.follows.size ? mixed(P.feed, 'Nothing from the people you follow yet.') : '<div class="panel empty"><h2>Follow a few readers</h2><p class="soft">Their reviews show up here.</p><div class="row"><button class="go" data-rt="discover">Find readers</button><button data-do="invite">Invite a friend</button></div></div>'}</section>`;
  } else if (P.tab === 'discover') {
    if (!P.recent) loadRecent(); if (!P.match) loadMatches();
    const twins = P.same?.filter(r => okReview(r) && !P.follows.has(r.uid)).slice(0, 12), shown = new Set(twins?.map(r => r.id)), latest = (P.recent || []).filter(r => okReview(r) && !shown.has(r.id));
    el.innerHTML = top + `<form id="psf" class="row"><input id="ps1" type="search" placeholder="Username" aria-label="Find a reader by username" autocapitalize="none" autocomplete="off" maxlength="21" value="${esc(P.q || '')}"><button class="go">Find</button></form>${P.found ? P.found.length ? P.found.map(u => personRow(u.id, u.username, followBtn(u.id, u.private))).join('') : '<p class="soft" style="margin-top:12px">No one with that username.</p>' : ''}
    ${newsBlock()}
    ${P.match?.length ? `<section class="block"><h2>Readers like you</h2>${P.match.map(m => personRow(m.uid, m.user, `<span class="soft small">${m.pct}% match on ${plural(m.n, 'book')}</span>${followBtn(m.uid)}`)).join('')}</section>` : ''}
    ${picksBlock()}
    ${twins?.length ? `<section class="block"><h2>On books you’ve reviewed</h2><p class="soft small">From readers you don’t follow yet.</p>${cards(twins)}</section>` : ''}
    ${P.recent && !latest.length ? '' : `<section class="block"><h2>Latest reviews</h2>${mixed(P.recent && latest)}</section>`}
    ${P.match && !P.match.length && !twins?.length ? '<div class="panel empty" style="margin-top:28px"><h2>Better with friends</h2><p class="soft">As more people join, you’ll see readers with your taste here, and what they thought of books you’ve read.</p><button class="go" data-do="invite">Invite a friend</button></div>' : ''}`; // sections with nothing in them stay out of the way
  } else {
    el.innerHTML = top + `<div class="prof">${face(me.username)}<div><h2>@${esc(me.username)}</h2><p class="soft">${me.private ? 'Private account' : 'Public account'}</p></div></div><form id="bf" class="in2"><label class="lab">About you<textarea id="bio" rows="2" maxlength="200" placeholder="What you like to read">${esc(me.bio)}</textarea></label><div><button>Save</button></div></form>
    <div style="margin-top:20px"><button class="go big" data-do="invite">Invite a friend</button><p class="soft small" style="margin-top:8px">Sends a link that opens your profile, ready to follow.</p></div>${signupsBlock()}${listsBlock()}
    <div class="panel in2" style="padding:16px;margin-top:20px"><div class="sw"><span><b>Private account</b><br><span class="soft small">People ask to follow you, and only the ones you approve see your reviews.</span></span><button role="switch" aria-checked="${me.private}" aria-label="Private account" data-do="toggleprivate"></button></div></div>
    <section class="block"><h2>Library backup</h2><p class="soft">${P.syncError ? esc(P.syncError) : D.cloudAt ? 'Last backed up ' + new Date(D.cloudAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '.' : 'Backing up…'} Sign in on any phone or computer and your books come with you. Other readers never see your library.</p><div style="margin-top:10px"><button data-do="syncnow">Back up now</button></div></section>
    <section class="block"><h2>Following</h2>${P.follows.size ? [...P.follows.values()].map(f => personRow(f.to, f.toUser, f.ok ? '' : '<span class="soft small">Requested</span>')).join('') : '<p class="soft">No one yet.</p>'}</section>
    <section class="block"><h2>Followers</h2>${P.followers.length ? P.followers.map(f => personRow(f.from, f.fromUser, (P.follows.has(f.from) ? '' : followBtn(f.from, false, 'Follow back')) + `<button data-no="${esc(f.id)}">Remove</button>`)).join('') : '<p class="soft">No one yet.</p>'}</section>
    ${P.blocks.size ? `<section class="block"><h2>Blocked</h2>${[...P.blocks].map(([u, n]) => `<div class="person"><span>@${esc(n)}</span><button data-unblock="${esc(u)}">Unblock</button></div>`).join('')}</section>` : ''}
    <section class="block"><h2>Account</h2><p class="soft">Signed in as ${esc(user.email)}</p><div class="row" style="margin-top:10px"><button data-do="signout">Sign out</button><button data-do="deleteaccount">Delete account</button></div><p class="small" style="margin-top:14px"><a href="privacy.html" target="_blank" rel="noopener" style="color:inherit;display:inline-block;padding:10px 0">Privacy and community rules</a></p></section>`;
  }
}
function signForm(el) {
  const up = P.mode === 'up';
  el.innerHTML = `<div class="panel empty" style="width:100%;justify-items:stretch">${up && linkHello() || `<h2>${up ? 'Read with other people' : 'Welcome back'}</h2><p class="soft">${up ? 'Post reviews, follow readers with your taste, and keep your library backed up. It’s free, and you can keep using Between Pages without it.' : 'Sign in to get your library and reviews.'}</p>`}
  <form id="af" class="in2"><label class="lab">Email<input id="ae" type="email" autocomplete="${up ? 'email' : 'username'}" required></label>${passField('ap', up ? 'Password, at least 8 characters' : 'Password', up ? 'new-password' : 'current-password', up ? 8 : 1)}${up ? passField('ap2', 'Confirm password', 'new-password') : ''}
  ${up ? '<label class="chk"><input id="ag" type="checkbox" required><span>I’m 18 or older, and I agree to the <a href="privacy.html" target="_blank" rel="noopener" style="color:inherit">privacy and community rules</a>.</span></label>' : ''}
  <p id="am" role="alert"></p><button class="go big">${up ? 'Create account' : 'Sign in'}</button></form><div class="row"><button class="link" data-do="${up ? 'signinmode' : 'signupmode'}">${up ? 'I already have an account' : 'Create an account'}</button><button class="link" data-do="forgot">Forgot password?</button></div></div>`;
  $('af').onsubmit = async e => {
    e.preventDefault(); const b = $('af').querySelector('.go'); note('');
    if (up && $('ap').value !== $('ap2').value) { note('Those passwords don’t match. Tap the eye to check them.'); return $('ap2').focus(); }
    b.disabled = true;
    try { if (up) { const c = await F.createUserWithEmailAndPassword(auth, $('ae').value.trim(), $('ap').value); await F.sendEmailVerification(c.user).catch(() => {}); } else await F.signInWithEmailAndPassword(auth, $('ae').value.trim(), $('ap').value); }
    catch (x) { note(say(x)); b.disabled = false; }
  };
}
const note = (t, ok) => { const m = $('am'); if (m) { m.className = ok ? 'ok' : ''; m.textContent = t; } };
function nameForm(el) {
  el.innerHTML = `<div class="panel empty" style="width:100%;justify-items:stretch"><h2>Pick a username</h2><p class="soft">This is what other readers see. It can’t be changed later, so leave out your full name if you’d like to stay anonymous.</p><form id="uf" class="in2"><label class="lab">Username<input id="un" maxlength="20" autocapitalize="none" autocomplete="off" spellcheck="false" required placeholder="letters, numbers and _"></label>
  <div class="sw"><span><b>Private account</b><br><span class="soft small">Approve who follows you. You can change this anytime.</span></span><button type="button" id="upv" role="switch" aria-checked="false" aria-label="Private account"></button></div><p id="um" role="alert"></p><button class="go big">Continue</button></form><button class="link" data-do="signout">Use a different email</button></div>`;
  $('upv').onclick = e => e.currentTarget.setAttribute('aria-checked', e.currentTarget.getAttribute('aria-checked') !== 'true');
  $('uf').onsubmit = async e => {
    e.preventDefault(); const n = $('un').value.trim().toLowerCase(); if (!/^[a-z0-9_]{3,20}$/.test(n) || /^(admin|verso|between_?pages|support|moderator)/.test(n)) return $('um').textContent = 'Use 3 to 20 letters, numbers or underscores.';
    try {
      if ((await F.getDoc(ref('usernames', n))).exists()) return $('um').textContent = 'That one is taken. Try another.';
      P.filter ||= (await F.getDoc(ref('config', 'filter'))).data(); if (await wordCheck(n) || new RegExp(P.filter.names).test(n)) return $('um').textContent = 'That username isn’t allowed. Try another.';
      const p = { username: n, bio: '', private: $('upv').getAttribute('aria-checked') === 'true' }, b = F.writeBatch(db); b.set(ref('usernames', n), { uid: user.uid }); b.set(ref('users', user.uid), p); await b.commit(); me = p; noteJoin(); P.tab = 'discover'; P.groups = []; loadGroups().catch(() => {}); $('readers').innerHTML = ''; draw();
    } catch (x) { $('um').textContent = say(x); }
  };
}
async function loadPeople() {
  if (loadPeople.on) return; loadPeople.on = true;
  try {
    const [a, b, c] = await Promise.all([rows(F.query(col('follows'), F.where('from', '==', user.uid), F.limit(300))), rows(F.query(col('follows'), F.where('to', '==', user.uid), F.limit(300))), rows(F.query(col('users', user.uid, 'blocks'), F.limit(300)))]);
    P.follows = new Map(a.map(f => [f.to, f])); P.requests = b.filter(f => !f.ok); P.followers = b.filter(f => f.ok); P.blocks = new Map(c.map(x => [x.id, x.user]));
    P.down = false;
  } catch (e) { P.down = !P.follows; } finally { loadPeople.on = false; }
  draw();
}
const byTime = (a, b) => (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0);
const of = (uid, pub, n) => F.query(col('reviews'), F.where('uid', '==', uid), ...(pub ? [F.where('priv', '==', false)] : []), F.orderBy('at', 'desc'), F.limit(n));
async function once(name, fn) { if (once[name]) return; once[name] = true; try { P[name] = await fn(); } catch (e) { P[name] = []; if (!lose(name, e)) toast(say(e)); } finally { once[name] = false; } draw(); }
const loadFeed = () => once('feed', async () => {
  const f = [...P.follows.values()].filter(x => x.ok), pub = f.filter(x => !x.priv).map(x => x.to), jobs = f.filter(x => x.priv).slice(0, 20).map(x => rows(of(x.to, false, 8)).catch(() => []));
  for (let i = 0; i < pub.length; i += 30) jobs.push(rows(F.query(col('reviews'), F.where('uid', 'in', pub.slice(i, i + 30)), F.where('priv', '==', false), F.orderBy('at', 'desc'), F.limit(30))));
  const L = (await Promise.all(jobs)).flat(), seen = new Set(L.map(r => r.uid));
  // Someone who went private after you followed them is missing from the public list, so ask for theirs directly
  L.push(...(await Promise.all(pub.filter(u => !seen.has(u)).slice(0, 10).map(u => rows(of(u, false, 8)).catch(() => [])))).flat());
  return L.sort(byTime).slice(0, 60);
});
const loadRecent = () => once('recent', () => rows(F.query(col('reviews'), F.where('priv', '==', false), F.orderBy('at', 'desc'), F.limit(40))));
// People who rated the same books, scored by how close the ratings are
const loadMatches = () => once('match', async () => {
  const mine = new Map(all().filter(([, b]) => rated(b) || b.review).sort((a, b) => b[1].touched - a[1].touched).map(([, b]) => [slug(b), b.rating])), keys = [...mine.keys()].slice(0, 60); P.same = []; if (!keys.length) return [];
  const ask30 = K => K.length ? rows(F.query(col('reviews'), F.where('key', 'in', K), F.where('priv', '==', false), F.orderBy('at', 'desc'), F.limit(80))) : [];
  const L = (await Promise.all([ask30(keys.slice(0, 30)), ask30(keys.slice(30))])).flat(), g = {}; P.same = L.filter(r => r.uid !== user.uid).sort(byTime);
  for (const r of L) if (r.uid !== user.uid && !P.blocks.has(r.uid) && typeof r.rating === 'number' && typeof mine.get(r.key) === 'number') (g[r.uid] ||= { uid: r.uid, user: r.user, d: [] }).d.push(Math.abs(r.rating - mine.get(r.key)));
  return Object.values(g).map(x => ({ ...x, n: x.d.length, pct: closeness(x.d) })).sort((a, b) => b.pct * Math.min(1, b.n / 4 + .4) - a.pct * Math.min(1, a.n / 4 + .4)).slice(0, 10);
});
const closeness = d => Math.round(100 * Math.max(0, 1 - d.reduce((a, x) => a + x, 0) / d.length / 2.5));

/* ---------- One person, one book ---------- */
async function openPerson(uid, name) {
  P.page = { uid, name, back: P.page }; if (view !== 'readers') go('readers'); else draw(); scrollTo(0, 0); const page = P.page;
  try {
    const d = await F.getDoc(ref('users', uid)); if (!d.exists()) { page.gone = true; return; } page.info = d.data();
    page.can = uid === user.uid || !page.info.private || !!P.follows.get(uid)?.ok; page.list = page.can ? await rows(of(uid, !page.info.private && uid !== user.uid, 30)) : [];
  } catch (e) { page.list = []; page.can = true; toast(say(e)); } finally { if (P.page === page) draw(); }
}
function personPage() {
  const p = P.page, i = p.info, f = P.follows.get(p.uid), self = p.uid === user.uid, d = (p.list || []).filter(r => typeof r.rating === 'number').map(r => [r.rating, same(r)?.[1].rating]).filter(x => typeof x[1] === 'number').map(x => Math.abs(x[0] - x[1]));
  const head = `<button class="link" data-do="readback">Back</button>`; if (p.gone) return head + '<p class="soft" style="margin-top:16px">This account was deleted.</p>';
  return head + `<div class="prof" data-uid="${esc(p.uid)}" data-user="${esc(p.name)}">${face(p.name)}<div><h2>@${esc(p.name)}</h2><p class="soft">${i ? (i.private ? 'Private account' : 'Public account') + (d.length && !self ? `, ${closeness(d)}% match with you` : '') : ''}</p></div>${self ? '' : '<button class="icon" data-more aria-label="Report or block">•••</button>'}</div>${i?.bio ? `<p>${esc(i.bio)}</p>` : ''}
  ${self || !i ? '' : `<div style="margin-top:14px">${P.blocks.has(p.uid) ? '<p class="soft">You blocked this reader.</p>' : f ? `<button data-unfollow>${f.ok ? 'Following' : 'Requested'}</button>` : `<button class="go" data-follow>${i.private ? 'Request' : 'Follow'}</button>`}</div>`}
  ${!self && p.can && p.list ? '<div style="margin-top:10px"><button data-compare>Compare with me</button></div>' : ''}
  <section class="block"><h2>Reviews</h2>${p.list && !p.can ? '<p class="soft">Only approved followers can see these.</p>' : cards(p.list, 'Nothing shared yet.')}</section>`;
}
async function openBookPage(b) {
  P.page = { key: slug(b), b: { title: b.title, author: b.author, cover: goodCover(b.cover) }, back: P.page }; if (view !== 'readers') go('readers'); else draw(); scrollTo(0, 0); const page = P.page;
  if (!user || !me) { P.page = null; return; }
  try { page.list = await rows(F.query(col('reviews'), F.where('key', '==', page.key), F.where('priv', '==', false), F.orderBy('at', 'desc'), F.limit(30))); } catch (e) { page.list = []; toast(say(e)); } finally { if (P.page === page) draw(); }
}
function bookPage() {
  const p = P.page, R = (p.list || []).filter(r => okReview(r) && typeof r.rating === 'number'), avg = R.length ? R.reduce((a, r) => a + r.rating, 0) / R.length : null;
  return `<button class="link" data-do="readback">Back</button><div class="rb" style="margin:16px 0"><span>${coverPic(p.b)}</span><div><h2>${esc(p.b.title)}</h2><p class="soft">${esc(p.b.author)}</p>${avg != null ? `<p style="margin-top:8px">${stars({ rating: avg })} ${avg.toFixed(2)} from ${plural(R.length, 'reader')}</p>` : ''}<div style="margin-top:10px"><button data-do="notespage">Content notes</button></div></div></div>${cards(p.list, 'No public reviews of this one yet.', false)}`;
}

/* ---------- Following, blocking, reporting ---------- */
async function act(fn, done) { try { await fn(); if (done) toast(done); } catch (e) { toast(say(e)); } draw(); }
const follow = (uid, name) => act(async () => { // the message depends on whether the account is private

  if (!verified()) throw { code: 'permission-denied' };
  const t = (await F.getDoc(ref('users', uid))).data(), f = { from: user.uid, to: uid, fromUser: me.username, toUser: name, priv: t.private, ok: !t.private, at: F.serverTimestamp() };
  await F.setDoc(ref('follows', user.uid + '_' + uid), f); P.follows.set(uid, f); P.feed = null; toast(f.ok ? 'Following @' + name + '.' : 'Request sent to @' + name + '.');
});
const unfollow = async uid => {
  const f = P.follows.get(uid); if (f?.ok && f.priv && !await ask('Unfollow @' + f.toUser + '?', 'Their account is private, so you’d have to ask again to see their reviews.', 'Unfollow')) return;
  return act(async () => { await F.deleteDoc(ref('follows', user.uid + '_' + uid)); P.follows.delete(uid); P.feed = null; if (P.page?.info?.private) { P.page.can = false; P.page.list = []; } }, f ? f.ok ? 'Unfollowed @' + f.toUser + '.' : 'Request canceled.' : '');
};
const block = (uid, name) => act(async () => {
  await F.setDoc(ref('users', user.uid, 'blocks', uid), { user: name }); P.blocks.set(uid, name); P.match = null;
  if (P.follows.has(uid)) { await F.deleteDoc(ref('follows', user.uid + '_' + uid)); P.follows.delete(uid); }
  for (const f of [...P.followers, ...P.requests].filter(f => f.from === uid)) await F.deleteDoc(ref('follows', f.id));
  P.followers = P.followers.filter(f => f.from !== uid); P.requests = P.requests.filter(f => f.from !== uid);
}, 'Blocked @' + name + '.');
function moreSheet(uid, name, rid, words, path) {
  const why = ['Spam', 'Harassment or hate', 'Unmarked spoiler', 'Sexual content involving minors', 'Something else'];
  sheet(`<div class="step" style="min-height:0"><h2>@${esc(name)}</h2><button class="big" id="mb">Block</button><p class="soft small">You won’t see each other’s follows, and their reviews are hidden from you. If your account is public, they can still see your public reviews. Go private to stop that.</p><h3>Report ${path ? 'this' : rid ? 'this review' : 'this account'}</h3>${why.map(w => `<button class="big" data-why="${w}">${w}</button>`).join('')}${P.admin ? `<h3>Owner tools</h3>${path || rid ? '<button class="big" id="mr">Remove this for everyone</button>' : ''}<button class="big" id="mx">Ban this account</button>` : ''}<button class="link" data-do="close">Cancel</button></div>`);
  if ($('mr')) $('mr').onclick = () => ownRemove(path || 'reviews/' + rid); if ($('mx')) $('mx').onclick = () => ownBan(uid, name);
  $('mb').onclick = () => { $('sheet').close(); block(uid, name); };
  $('sb').querySelectorAll('[data-why]').forEach(b => b.onclick = () => { $('sheet').close(); act(() => F.addDoc(col('reports'), { by: user.uid, what: path || (rid ? 'reviews/' + rid : 'users/' + uid), user: name, reason: b.dataset.why, text: words.slice(0, 4000), at: F.serverTimestamp() }), 'Reported. Thank you.'); });
}
async function setPrivate(v) {
  if (v === me.private) return; toast(v ? 'Making your account private…' : 'Making your account public…');
  await act(async () => {
    const L = await rows(F.query(col('reviews'), F.where('uid', '==', user.uid), F.limit(2000))), p = { ...me, private: v };
    for (let i = 0; i === 0 || i < L.length; i += 200) { const b = F.writeBatch(db); if (!i) b.set(ref('users', user.uid), p); for (const r of L.slice(i, i + 200)) b.update(ref('reviews', r.id), { priv: v }); await b.commit(); }
    me = p; P.recent = null;
  }, v ? 'Your account is private.' : 'Your account is public.');
}
function deleteAccount() {
  sheet(`<form id="dq" class="step" style="min-height:0"><h2>Delete your account?</h2><p>This removes your reviews, follows, username and online backup for good. The books on this ${DEV} stay here.</p>${passField('dp', 'Your password', 'current-password')}<p id="dm" role="alert"></p><div class="row"><button class="go">Delete account</button><button type="button" data-do="close">Cancel</button></div></form>`);
  $('dq').onsubmit = async e => {
    e.preventDefault(); const u = user, uid = u.uid, go1 = $('dq').querySelector('.go'); go1.disabled = true;
    try {
      await F.reauthenticateWithCredential(u, F.EmailAuthProvider.credential(u.email, $('dp').value));
      const L = [...(await rows(F.query(col('reviews'), F.where('uid', '==', uid)))).map(r => ['reviews', r.id]), ...(await rows(F.query(col('follows'), F.where('from', '==', uid)))).map(r => ['follows', r.id]), ...(await rows(F.query(col('follows'), F.where('to', '==', uid)))).map(r => ['follows', r.id]), ...(await rows(col('users', uid, 'blocks'))).map(r => ['users', uid, 'blocks', r.id]), ...[...Array(8)].map((_, i) => ['libs', uid, 'parts', String(i)]), ['libs', uid]];
      const mine = (k, f = 'uid') => rows(F.query(col(k), F.where(f, '==', uid), F.limit(1000)));
      for (const x of await mine('likes')) await dropCounted('likes', x.id, x.rid, { likes: F.increment(-1) });
      for (const x of await mine('replies')) await dropCounted('replies', x.id, x.rid, { replies: F.increment(-1), last: x.id });
      for (const g of await mine('groups')) await wipeGroup(g.id);
      L.unshift(...(await mine('likes', 'to')).map(r => ['likes', r.id]), ...(await mine('replies', 'to')).map(r => ['replies', r.id]), ...(await mine('lists')).map(r => ['lists', r.id]), ...(await mine('notes')).map(r => ['notes', r.id]), ...(await mine('suggest')).map(r => ['suggest', r.id]), ...(await mine('votes')).map(r => ['votes', r.id]), ...(await mine('cnotes')).map(r => ['cnotes', r.id]), ...(await mine('feedback')).map(r => ['feedback', r.id]), ...(await mine('fvotes')).map(r => ['fvotes', r.id]), ...(await mine('members')).map(r => ['members', r.id]));
      for (let i = 0; i < L.length; i += 200) { const b = F.writeBatch(db); L.slice(i, i + 200).forEach(p => b.delete(ref(...p))); await b.commit(); }
      const b = F.writeBatch(db); if (me) b.delete(ref('usernames', me.username)); b.delete(ref('users', uid)); b.delete(ref('joins', uid)); await b.commit(); await F.deleteUser(u);
      for (const [id, x] of all()) if (x.shared) D.books[id] = { ...x, shared: false }; Object.assign(D, { owner: '', cloudAt: 0, outbox: {} }); store(); $('sheet').close(); toast('Your account was deleted.');
    } catch (x) { if ($('dm')) $('dm').textContent = say(x); go1.disabled = false; }
  };
}
const SOCIAL = {
  toaccount: () => { P.mode = 'up'; $('readers').innerHTML = ''; go('readers'); },
  rateall: rateAll, ratelater: () => snoozeRatings(Date.now() + WEEK), ratenever: () => snoozeRatings(NEVER),
  noteok: () => { try { localStorage.setItem('verso-note', NOTE.id); } catch (e) { } draw(); },
  move: () => { mvStep = 0; moveSheet(); }, movenext: () => { mvStep++; moveSheet(); }, moveback: () => { mvStep--; moveSheet(); },
  movelater: () => { try { localStorage.setItem('verso-later', Date.now() + 3 * DAY); } catch (e) { } draw(); },
  moveaccount: () => { $('sheet').close(); go('readers'); toast('Make an account, then come back to Now and tap Move my books.'); },
  movefile: async () => { const was = D.backedUp; await backup(); if (D.backedUp !== was) { mvFile = true; mvStep = 1; moveSheet(); } },
  movecopy: async () => { try { await navigator.clipboard.writeText(NEWHOME + 'app/'); toast('Copied. Now paste it in Safari.'); } catch (e) { toast('Type this into Safari: betweenpages.web.app/app'); } },
  haveit: haveIt, havesign: () => { $('sheet').close(); P.mode = 'in'; $('readers').innerHTML = ''; go('readers'); }, havefile: () => { $('sheet').close(); choose(restore); },
  retry, readers: () => { $('dlg').close(); $('sheet').close(); if (authReady === false) authReady = null; go('readers'); },
  signinmode: () => { P.mode = 'in'; $('readers').innerHTML = ''; draw(); }, signupmode: () => { P.mode = 'up'; $('readers').innerHTML = ''; draw(); },
  forgot: () => {
    sheet(`<form id="fp" class="step" style="min-height:0"><h2>Reset your password</h2><p>We’ll email you a link to choose a new one.</p><label class="lab">Email<input id="fe" type="email" autocomplete="email" required value="${esc($('ae')?.value.trim() || '')}"></label><p id="fm" role="alert"></p><div class="row"><button class="go">Send the link</button><button type="button" data-do="close">Cancel</button></div></form>`);
    $('fp').onsubmit = async e => {
      e.preventDefault(); const m = $('fe').value.trim(), b = $('fp').querySelector('.go'); b.disabled = true;
      try { await F.sendPasswordResetEmail(auth, m); } catch (x) { if (x.code !== 'auth/user-not-found') { if ($('fm')) $('fm').textContent = say(x); b.disabled = false; return; } }
      sheet(`<div class="step" style="min-height:0"><h2>Check your email</h2><p>If ${esc(m)} has an account, a link is on its way. Look in spam too. Once you’ve picked a new password, come back here and sign in.</p><div class="row"><button class="go" id="fb">Back to sign in</button></div></div>`);
      $('fb').onclick = () => { $('sheet').close(); SOCIAL.signinmode(); $('ae').value = m; };
    };
  },
  signout: async () => { if (D.dirty) await syncNow(); await F.signOut(auth); $('readers').innerHTML = ''; toast('Signed out. Your books are still on this ' + DEV + '.'); },
  sendmail: () => act(() => F.sendEmailVerification(user), 'Sent. Check your spam folder too.'),
  checkmail: () => act(async () => { await user.reload(); if (!user.emailVerified) return toast('Not confirmed yet. Tap the link in the email first.'); await user.getIdToken(true); toast('Confirmed. You can post and follow now.'); syncNow(); }),
  syncnow: () => { D.dirty = true; syncNow().then(() => toast(P.syncError || 'Backed up.')); }, deleteaccount: deleteAccount, toggleprivate: () => setPrivate(!me.private),
  readback: () => { P.page = P.page?.back || null; draw(); }, bookreaders: () => { const b = D.books[cur]; $('dlg').close(); openBookPage(b); },
  toggleshare: async () => { flush(); const id = cur, b = D.books[cur]; if (!b.shared && !verified()) return toast('Confirm your email first. The link is in your inbox.'); if (!b.shared) { const no = await wordCheck(b.review).catch(() => ''); if (no) return toast(no); } save(id, { shared: !b.shared }); fill(); toast(b.shared ? 'Removed from Between Pages.' : 'Posted on Between Pages.'); },
  togglespoiler: () => { save(cur, { spoiler: !D.books[cur].spoiler }); fill(); }
};
$('v-readers').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset, c = t.closest('[data-uid]'), uid = c?.dataset.uid, name = c?.dataset.user, find = () => [...(P.feed || []), ...(P.recent || []), ...(P.same || []), ...(P.page?.list || [])].find(r => r.id === c.dataset.rid);
  if (d.rt) { refetch(); P.tab = d.rt; P.page = null; if (d.rt === 'feed' && t.closest('#rtabs')) { P.feed = null; P.follows = null; } if (d.rt === 'feedback' && t.closest('#rtabs')) { P.fb = null; P.fbSent = ''; P.fbDone = false; } if (d.rt === 'together' && t.closest('#rtabs')) P.groups = null; if (d.rt === 'discover' && Date.now() - P.fresh > 12e4) { P.recent = P.match = P.same = P.picks = null; P.fresh = Date.now(); } draw(); scrollTo(0, 0); }
  if ('person' in d) openPerson(uid, name); if ('follow' in d) follow(uid || P.page.uid, name || P.page.name); if ('unfollow' in d) unfollow(uid || P.page.uid);
  if ('more' in d) moreSheet(uid, name, c.dataset.rid, find()?.text || P.page?.info?.bio || '');
  if ('reveal' in d) { t.previousElementSibling.hidden = false; t.remove(); }
  if ('bookpage' in d) { const r = find(); if (r) openBookPage(r); }
  if ('wantit' in d) { const r = find(); add({ title: r.title, author: r.author, cover: goodCover(r.cover) }, 'want'); toast('Added ' + r.title + '.'); }
  if (d.ok) approve(d.ok); if (d.no) decline(d.no);
  if (d.unblock) act(async () => { await F.deleteDoc(ref('users', user.uid, 'blocks', d.unblock)); P.blocks.delete(d.unblock); });
});
$('v-readers').addEventListener('submit', e => {
  if (e.target.id === 'psf') { e.preventDefault(); const q = P.q = $('ps1').value.trim().toLowerCase().replace(/^@/, ''); $('ps1').blur(); if (!q) { P.found = null; return draw(); } act(async () => { P.found = (await rows(F.query(col('users'), F.where('username', '>=', q), F.where('username', '<', q + '\uf8ff'), F.limit(10)))).filter(u => u.id !== user.uid && !P.blocks.has(u.id)); }); }
  if (e.target.id === 'bf') { e.preventDefault(); const bio = $('bio').value.trim().slice(0, 200); $('bio').blur(); act(async () => { const no = await wordCheck(bio); if (no) return toast(no); await F.setDoc(ref('users', user.uid), { ...me, bio }); me = { ...me, bio }; toast('Saved.'); }); }
});
// Come back signed in
try { if (localStorage.getItem('verso-in')) { authReady = undefined; cloud().then(() => authReady = true, () => authReady = false).then(draw); } } catch (e) { }
