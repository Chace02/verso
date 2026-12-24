/* bell.js: the notification center. Everything here comes from checks the app makes when it's opened or brought back. */
const ms = t => t?.toMillis?.() || 0;
let bellFrom = 'home', bellWas = 0;
// Extra checks beyond likes and replies
async function loadBell() {
  const quietly = p => p.catch(() => []), mine = (P.groups || []).filter(x => x.m.ok && x.g.kind !== 'challenge').slice(0, 8), adm = await loadAdmin();
  const [n, f, r, a] = await Promise.all([
    Promise.all(mine.map(x => quietly(rows(F.query(col('notes'), F.where('gid', '==', x.g.id), F.orderBy('at', 'desc'), F.limit(4)))).then(L => L.map(y => ({ ...y, g: x.g })))).flat()),
    adm ? [] : quietly(rows(F.query(col('feedback'), F.where('uid', '==', user.uid), F.limit(30)))),
    adm ? quietly(rows(F.query(col('reports'), F.orderBy('at', 'desc'), F.limit(15)))) : [],
    adm ? quietly(rows(F.query(col('feedback'), F.orderBy('at', 'desc'), F.limit(15)))) : []]);
  P.gnotes = n.flat(); P.myfb = f; P.reports = r; P.allfb = a;
}
function bellList() {
  if (!user || !me) return []; const L = [], put = (id, at, who, html, go, extra = '') => L.push({ id, at: ms(at), who, html, go, extra }), u = n => `<b>@${esc(n)}</b>`, t = x => `<b>${esc(x)}</b>`, bk = P.blocks || new Set();
  for (const x of P.act || []) if (!bk.has(x.uid)) x.like ? put('l' + x.id, x.at, x.user, `${u(x.user)} liked your review of ${t(x.title)}`, () => openBookPage(D.books[all().find(([, b]) => user.uid + '_' + slug(b) === x.rid)?.[0]] || { title: x.title, author: '' }))
    : put('r' + x.id, x.at, x.user, `${u(x.user)} replied to your review of ${t(x.title)}<br><span class="soft">${x.spoiler ? 'Marked as a spoiler' : esc(clip(x.text, 120))}</span>`, () => openThread({ id: x.rid, uid: user.uid, user: me.username, title: x.title }));
  for (const f of P.requests) if (!bk.has(f.from)) put('q' + f.id, f.at, f.fromUser, `${u(f.fromUser)} asked to follow you`, () => openPerson(f.from, f.fromUser), `<span class="row"><button class="go" data-ok="${esc(f.id)}">Approve</button><button data-no="${esc(f.id)}">Decline</button></span>`);
  for (const f of P.followers) if (f.at && !f.priv) put('f' + f.id, f.at, f.fromUser, `${u(f.fromUser)} started following you`, () => openPerson(f.from, f.fromUser));
  for (const f of P.follows?.values() || []) if (f.ok && f.okAt) put('a' + f.id, f.okAt, f.toUser, `${u(f.toUser)} approved your follow request`, () => openPerson(f.to, f.toUser));
  for (const x of invites()) put('i' + x.g.id, x.m.at, x.g.user, `${u(x.g.user)} invited you to ${{ buddy: 'read', club: 'the book club', challenge: 'the challenge' }[x.g.kind]} ${t(x.g.title)}`, () => openGroup(x.g.id));
  for (const x of P.groups || []) if (x.m.ok && x.g.kind === 'club' && x.g.since && x.g.uid !== user.uid) put('c' + x.g.id + ms(x.g.since), x.g.since, x.g.user, `${t(x.g.title)} is reading ${t(x.g.book.title)}${x.g.due ? '<br><span class="soft">' + dueText(x.g.due) + '</span>' : ''}`, () => openGroup(x.g.id));
  for (const x of P.gnotes || []) if (x.uid !== user.uid && !bk.has(x.uid)) put('n' + x.id, x.at, x.user, `${u(x.user)} left a note in ${t(x.g.title)}<br><span class="soft">${x.g.kind === 'club' ? x.ch ? 'Chapter ' + x.ch : 'About the whole book' : 'At ' + x.n + '%'}</span>`, () => openGroup(x.g.id));
  const seeFb = () => { P.fb = null; P.fbDone = !P.admin; /* a reader coming to see an answer finds it open */ P.tab = 'feedback'; P.page = null; go('readers'); };
  for (const x of P.myfb || []) if (x.answered) put('b' + x.id + ms(x.answered), x.answered, 'verso', `Between Pages answered your ${x.kind === 'idea' ? 'idea' : 'bug report'}${x.status ? ': ' + (x.kind === 'idea' ? FST[x.status] : BST[x.status]) : ''}<br><span class="soft">${esc(clip(x.answer || x.text, 120))}</span>`, seeFb);
  for (const x of P.allfb || []) if (x.uid !== user.uid) put('d' + x.id, x.at, x.user, `${u(x.user)} sent ${x.kind === 'idea' ? 'an idea' : 'a bug report'}<br><span class="soft">${esc(clip(x.text, 120))}</span>`, seeFb);
  for (const x of P.reports || []) put('p' + x.id, x.at, x.user, `Report about ${u(x.user)}: ${esc(x.reason)}<br><span class="soft">${esc(clip(x.text, 120))}</span>`, () => reportSheet(x));
  return L.sort((a, b) => b.at - a.at).slice(0, 60);
}
function dots() { // the number on the bell, and dots for things waiting on an answer
  const n = bellList().filter(x => x.at > D.seen).length, inv = user ? invites().length : 0, ask = user ? P.requests.length : 0;
  document.querySelectorAll('.bell').forEach(b => { b.hidden = !(user && me); b.dataset.n = n > 9 ? '9+' : n || ''; b.setAttribute('aria-label', n ? plural(n, 'new notification') : 'Notifications'); });
  $('nav').querySelector('[data-v=readers]').classList.toggle('dot', !!(n || inv || ask));
  for (const b of $('rtabs').children) b.classList.toggle('dot', { together: inv > 0, feed: ask > 0, feedback: P.newF }[b.dataset.rt] || false);
}
function drawBell() {
  const el = $('bell'); if (!user || !me) return el.innerHTML = '<p class="soft">Sign in under Readers to see notifications.</p>'; if (!P.act) { el.innerHTML = P.actDown ? noSignal('Notifications') : '<p class="soft">Loading…</p>'; return; }
  const L = bellList(), row = x => `<div class="nt${x.at > bellWas ? ' new' : ''}"><button class="note" data-nt="${esc(x.id)}">${face(x.who)}<span>${x.html}${x.at ? `<br><span class="soft small">${when({ toMillis: () => x.at })}</span>` : ''}</span></button>${x.extra}</div>`, fresh = L.filter(x => x.at > bellWas), old = L.filter(x => x.at <= bellWas);
  el.innerHTML = !L.length ? '<div class="panel empty"><h2>Nothing yet</h2><p class="soft">Likes, replies, follows, invites and club news show up here.</p></div>' : (fresh.length ? `<h2>New</h2>${fresh.map(row).join('')}` : '') + (old.length ? `<h2 style="margin-top:${fresh.length ? 28 : 0}px">Earlier</h2>${old.map(row).join('')}` : '');
  const top = Math.max(D.seen, ...L.map(x => x.at)); if (top > D.seen) { D.seen = top; quiet = true; store(); quiet = false; setTimeout(dots); }
}
function openBell() { bellFrom = view === 'bell' ? bellFrom : view; bellWas = D.seen; P.actDown = false; go('bell'); loadActivity(true); }
function reportSheet(x) {
  sheet(`<div class="step" style="min-height:0">${sheetTop('Report')}<p>About @${esc(x.user)}: <b>${esc(x.reason)}</b></p><p class="ans">${esc(x.text || 'No text')}</p><p class="soft small">${{ reviews: 'A review', replies: 'A reply', lists: 'A list', notes: 'A note in a buddy read or club', feedback: 'Feedback', users: 'The account itself' }[x.what.split('/')[0]] || esc(x.what)}</p><button class="go big" id="rpd">Nothing wrong, close it</button>${/^users\//.test(x.what) ? '' : '<button class="big" id="rpr">Remove it for everyone</button>'}<button class="big" id="rpb">Ban the account</button><button class="link" id="rpp">See their profile</button></div>`);
  const shut = () => F.deleteDoc(ref('reports', x.id)).then(() => { P.reports = P.reports.filter(y => y.id !== x.id); draw(); }), whose = async () => { const d = await F.getDoc(ref('usernames', x.user)); return d.exists() ? d.data().uid : null; };
  if ($('rpr')) $('rpr').onclick = () => ownRemove(x.what, shut); $('rpb').onclick = async () => { const u = await whose().catch(() => null); u ? ownBan(u, x.user, shut) : toast('That account is gone.'); };
  $('rpd').onclick = () => { $('sheet').close(); act(async () => { await F.deleteDoc(ref('reports', x.id)); P.reports = P.reports.filter(y => y.id !== x.id); }, 'Handled.'); };
  $('rpp').onclick = () => { $('sheet').close(); act(async () => { const d = await F.getDoc(ref('usernames', x.user)); d.exists() ? openPerson(d.data().uid, x.user) : toast('That account is gone.'); }); };
}
/* ---------- Owner tools. The rules allow these only for accounts listed under admins. ---------- */
function forget(path) { const [k, id] = path.split('/'); if (k === 'reviews') for (const a of ['feed', 'recent', 'same']) if (P[a]) P[a] = P[a].filter(r => r.id !== id); if (P.page?.list && k === 'reviews') P.page.list = P.page.list.filter(r => r.id !== id); if (P.page?.notes) P.page.notes = P.page.notes.filter(n => n.id !== id); if (k === 'feedback' && P.fb) P.fb = P.fb.filter(f => f.id !== id); }
async function ownRemove(path, after) {
  if (!await ask('Remove this for everyone?', 'It’s deleted for good. The person isn’t told.', 'Remove')) return;
  act(async () => {
    const [k, id] = path.split('/');
    if (k === 'replies') { const r = await F.getDoc(ref(k, id)).catch(() => null), x = r?.exists() ? r.data() : null; if (x) await dropCounted(k, id, x.rid, { replies: F.increment(-1), last: id }); else await F.deleteDoc(ref(k, id)); }
    else { if (k === 'reviews') await purgeReview(id, id.split('_')[0]).catch(() => {}); await F.deleteDoc(ref(k, id)); }
    forget(path); await after?.();
  }, 'Removed.');
}
async function ownBan(uid, name, after) {
  if (uid === user.uid) return toast('That’s your own account.');
  if (!await ask('Ban @' + name + '?', 'They can’t post, reply, like or follow anymore, and their public reviews are removed. You can undo the ban under Feedback, but not the removed reviews.', 'Ban')) return;
  act(async () => {
    await F.setDoc(ref('banned', uid), { user: name, at: F.serverTimestamp() });
    const L = await rows(of(uid, true, 200)); for (const r of L) { await purgeReview(r.id, uid).catch(() => {}); await F.deleteDoc(ref('reviews', r.id)); forget('reviews/' + r.id); }
    P.bans = null; P.fb = null; await after?.();
  }, 'Banned @' + name + '.');
}
const approve = id => act(async () => { await F.updateDoc(ref('follows', id), { ok: true, okAt: F.serverTimestamp() }); const r = P.requests.find(x => x.id === id); P.requests = P.requests.filter(x => x !== r); P.followers.push({ ...r, ok: true }); dots(); });
const decline = id => act(async () => { await F.deleteDoc(ref('follows', id)); P.requests = P.requests.filter(x => x.id !== id); P.followers = P.followers.filter(x => x.id !== id); dots(); });
$('bell').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.ok) approve(d.ok); if (d.no) decline(d.no); if (d.nt) bellList().find(x => x.id === d.nt)?.go(); };
Object.assign(SOCIAL, { bell: openBell, bellback: () => go(bellFrom) });
document.addEventListener('visibilitychange', () => { if (!document.hidden && user && me && Date.now() - (loadActivity.at || 0) > 3e5) loadActivity(true); });
