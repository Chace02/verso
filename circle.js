/* circle.js: likes, replies, activity, buddy reads, challenges, lists and invite links.
   Needs an account, except opening a shared list. firestore.rules checks everything again on the server. */
const HOME = location.origin + location.pathname.replace(/[^/]*$/, '');
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0112 7.200 4.300 4.300 0 0119.500 10c0 5.400-7.500 10-7.500 10z"/></svg>', TALK = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H10l-4.500 3.500V16H4z"/></svg>';
const okId = s => /^[A-Za-z0-9]{10,40}$/.test(s || '') ? s : '', okName = s => /^[a-z0-9_]{3,20}$/.test(s || '') ? s : '';
const need = () => { if (!verified()) throw { code: 'permission-denied' }; };
const sheetTop = t => `<div class="bh" style="grid-template-columns:minmax(0,1fr) auto"><h2>${t}</h2><button data-do="close">Close</button></div>`;
const newRef = c => F.doc(col(c)), clip = (s, n) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;

/* ---------- Words that can't be posted ----------
   The list lives in the database, so it isn't printed in this public code. The rules enforce it too. */
const ALIKE = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i', ѕ: 's', к: 'k', ı: 'i', ɡ: 'g', α: 'a', ε: 'e', ο: 'o', ι: 'i' };
const fold = t => t.normalize('NFKD').replace(/[\u0300-\u036f\u00ad\u200b-\u200f\u2060\ufeff]/g, '').toLowerCase().replace(/[^\x00-\x7f]/g, c => ALIKE[c] || c);
async function wordCheck(text, personal) {
  if (!text.trim()) return '';
  P.filter ||= (await F.getDoc(ref('config', 'filter'))).data();
  const hit = p => p && [text.toLowerCase(), fold(text)].some(t => new RegExp(p).test(t));
  if (['hate1', 'hate2', 'hate3', 'hate4', 'extra'].some(k => hit(P.filter?.[k]))) return 'That has a word or phrase Verso doesn’t allow. Slurs and hate aren’t posted here.';
  if (personal && hit(P.filter?.attack)) return 'Disagreeing is welcome, but that reads as aimed at the person. Try saying it about the book.';
  return '';
}

/* ---------- Likes and replies ---------- */
const everyReview = (id, fn) => new Set([...(P.feed || []), ...(P.recent || []), ...(P.same || []), ...(P.page?.list || [])].filter(r => r.id === id)).forEach(fn);
function reviewFoot(r) {
  const n = Math.max(0, +r.likes || 0), m = Math.max(0, +r.replies || 0), on = P.likes?.has(r.id);
  return `<div class="foot">${r.uid === user.uid ? `<span class="act">${HEART}${n || ''}<span class="sr"> likes</span></span>` : `<button class="act${on ? ' on' : ''}" data-like aria-label="${on ? 'Unlike' : 'Like'}, ${plural(n, 'like')}">${HEART}${n || ''}</button>`}<button class="act" data-thread aria-label="${plural(m, 'reply').replace('replys', 'replies')}">${TALK}${m ? (m === 1 ? '1 reply' : m + ' replies') : 'Reply'}</button></div>`;
}
const loadLikes = () => { if (P.likes || loadLikes.on) return; loadLikes.on = true; rows(F.query(col('likes'), F.where('uid', '==', user.uid), F.limit(500))).then(L => { P.likes = new Set(L.map(l => l.rid)); draw(); }, () => {}).finally(() => loadLikes.on = false); };
const liking = new Set();
async function toggleLike(r) {
  if (!verified()) return toast('Confirm your email first. The link is in your inbox.');
  if (liking.has(r.id) || !P.likes) return; liking.add(r.id);
  const on = !P.likes.has(r.id), move = k => { k > 0 === on ? P.likes.add(r.id) : P.likes.delete(r.id); everyReview(r.id, x => x.likes = Math.max(0, (+x.likes || 0) + (on ? k : -k))); draw(); };
  move(1);
  try {
    const b = F.writeBatch(db), l = ref('likes', user.uid + '_' + r.id);
    on ? b.set(l, { uid: user.uid, user: me.username, rid: r.id, to: r.uid, title: r.title, at: F.serverTimestamp() }) : b.delete(l);
    b.update(ref('reviews', r.id), { likes: F.increment(on ? 1 : -1) }); await b.commit();
  } catch (e) { move(-1); toast(say(e)); } finally { liking.delete(r.id); }
}
async function openThread(r) {
  sheet(`<div class="step">${sheetTop('Replies')}<p class="soft">@${esc(r.user)} on <b>${esc(r.title)}</b></p><div id="th"><p class="soft">Loading…</p></div>
  <form id="rf" class="in2"><label class="lab">Your reply<textarea id="rx" rows="3" maxlength="500" placeholder="What’s your take on the book?"></textarea></label><label class="chk"><input id="rs1" type="checkbox"><span>Has a spoiler</span></label><p id="re" role="alert"></p><div><button class="go">Reply</button></div><p class="soft small">Disagree all you like about the book. Slurs, hate and attacks on the reader won’t post.</p></form></div>`);
  let L = [];
  const show = () => {
    const V = L.filter(x => !P.blocks?.has(x.uid)).sort((a, b) => -byTime(a, b)); if (!$('th')) return;
    $('th').innerHTML = V.length ? V.map(x => `<div class="rep" data-r="${esc(x.id)}"><div class="who"><b>${face(x.user)}@${esc(x.user)}</b><span class="soft small">${when(x.at)}</span>${x.uid === user.uid ? '' : '<button class="icon" data-m aria-label="Report or block">•••</button>'}</div>${x.spoiler && x.uid !== user.uid ? `<p class="rt" hidden>${esc(x.text)}</p><button data-s>Show spoiler</button>` : `<p class="rt">${esc(x.text)}</p>`}${x.uid === user.uid || r.uid === user.uid ? '<button class="link small" data-x>Delete</button>' : ''}</div>`).join('') : '<p class="soft">No replies yet.</p>';
  };
  $('th').onclick = async e => {
    const t = e.target.closest('button'), x = t && L.find(y => y.id === t.closest('[data-r]').dataset.r); if (!x) return;
    if ('s' in t.dataset) { t.previousElementSibling.hidden = false; t.remove(); }
    if ('m' in t.dataset) moreSheet(x.uid, x.user, '', x.text, 'replies/' + x.id);
    if ('x' in t.dataset) { t.disabled = true; try { await removeReply(x); L = L.filter(y => y !== x); show(); draw(); } catch (er) { t.disabled = false; toast(say(er)); } }
  };
  $('rf').onsubmit = async e => {
    e.preventDefault(); const t = $('rx').value.trim(), b = $('rf').querySelector('.go'), err = m => { if ($('re')) $('re').textContent = m; }; err(''); if (!t) return;
    if (!verified()) return err('Confirm your email first. The link is in your inbox.');
    b.disabled = true;
    try {
      const no = await wordCheck(t, true); if (no) return err(no);
      const n = newRef('replies'), x = { uid: user.uid, user: me.username, rid: r.id, to: r.uid, title: r.title, text: t, spoiler: $('rs1').checked, at: F.serverTimestamp() }, w = F.writeBatch(db);
      w.set(n, x); w.update(ref('reviews', r.id), { replies: F.increment(1), last: n.id }); await w.commit();
      L.push({ ...x, id: n.id, at: null }); everyReview(r.id, v => v.replies = (+v.replies || 0) + 1); if ($('rx')) { $('rx').value = ''; $('rs1').checked = false; } show(); draw();
    } catch (x) { err(x?.code === 'permission-denied' ? 'That couldn’t be posted. The review may be gone, or this reader isn’t taking your replies.' : say(x)); } finally { b.disabled = false; }
  };
  try { L = await rows(F.query(col('replies'), F.where('rid', '==', r.id), F.where('to', '==', r.uid), F.limit(100))); show(); } catch (e) { if ($('th')) $('th').innerHTML = `<p class="soft">${e?.code === 'permission-denied' ? 'This review isn’t available anymore.' : esc(say(e))}</p>`; }
}
// Deletes a like or reply and corrects the number. If the review is gone, just deletes.
async function dropCounted(kind, id, rid, patch) {
  const b = F.writeBatch(db); b.delete(ref(kind, id)); b.update(ref('reviews', rid), patch);
  try { await b.commit(); } catch (e) { await F.deleteDoc(ref(kind, id)); }
}
const removeReply = async x => { await dropCounted('replies', x.id, x.rid, { replies: F.increment(-1), last: x.id }); everyReview(x.rid, v => v.replies = Math.max(0, (+v.replies || 0) - 1)); };
// A removed review takes its likes and replies with it
async function purgeReview(rid) {
  for (const k of ['likes', 'replies']) { const L = await rows(F.query(col(k), F.where('rid', '==', rid), F.where('to', '==', user.uid), F.limit(400))); if (L.length) { const b = F.writeBatch(db); L.forEach(x => b.delete(ref(k, x.id))); await b.commit(); } }
}

/* ---------- Activity: who liked, replied or invited you ---------- */
async function loadActivity() {
  if (!user || !me || loadActivity.on) return; loadActivity.on = true;
  try {
    const mine = k => rows(F.query(col(k), F.where('to', '==', user.uid), F.orderBy('at', 'desc'), F.limit(k === 'likes' ? 15 : 25)));
    const [a, b] = await Promise.all([mine('replies'), mine('likes'), P.groups ? 0 : loadGroups()]); P.act = [...a, ...b.map(x => ({ ...x, like: true }))].filter(x => x.uid !== user.uid).sort(byTime);
  } catch (e) { P.act ||= []; } finally { loadActivity.on = false; } draw(); dots();
}
const invites = () => (P.groups || []).filter(x => !x.m.ok && !P.blocks?.has(x.g.uid));
function dots() {
  const fresh = (P.act || []).some(x => (x.at?.toMillis?.() || 0) > D.seen && !P.blocks?.has(x.uid)), inv = invites().length > 0, on = !!user && (fresh || inv || P.requests.length > 0 || P.newF);
  const n = $('nav').querySelector('[data-v=readers]'); n.classList.toggle('dot', on); n.setAttribute('aria-label', on ? 'Readers, something new' : 'Readers');
  for (const b of $('rtabs').children) b.classList.toggle('dot', { activity: fresh, together: inv, feed: P.requests.length > 0, feedback: P.newF }[b.dataset.rt] || false);
}
function activityTab() {
  if (!P.act) { loadActivity(); return '<p class="soft">Loading…</p>'; }
  const L = P.act.filter(x => !P.blocks.has(x.uid)), was = D.seen;
  if (L.some(x => (x.at?.toMillis?.() || 0) > D.seen)) { D.seen = Date.now(); quiet = true; store(); quiet = false; setTimeout(dots); }
  return L.length ? L.map(x => `<button class="note" data-act="${esc(x.id)}">${face(x.user)}<span><b>@${esc(x.user)}</b> ${x.like ? 'liked' : 'replied to'} your review of <b>${esc(x.title)}</b>${x.like ? '' : `<br><span class="soft">${x.spoiler ? 'Marked as a spoiler' : esc(clip(x.text, 120))}</span>`}<br><span class="soft small">${when(x.at)}${(x.at?.toMillis?.() || 0) > was ? ', new' : ''}</span></span></button>`).join('') : '<div class="panel empty"><h2>Nothing yet</h2><p class="soft">Likes and replies on your reviews show up here.</p></div>';
}

/* ---------- Links people can send ---------- */
async function sendLink(text, url) {
  if (navigator.share) { try { await navigator.share({ text, url }); } catch (e) { if (e.name !== 'AbortError') copyText(url); } } else copyText(url);
}
const copyText = t => navigator.clipboard.writeText(t).then(() => toast('Link copied.'), () => sheet(`<div class="step" style="min-height:0"><h2>Copy this link</h2><p style="overflow-wrap:anywhere;user-select:all">${esc(t)}</p><button data-do="close">Close</button></div>`));
function readLink(q) { return { u: okName((q.get('u') || '').toLowerCase()), g: okId(q.get('g')), l: okId(q.get('list')) }; }
function keepLink(k) { P.link = k && (k.u || k.g || k.l) ? k : null; try { P.link ? localStorage.setItem('verso-link', JSON.stringify(P.link)) : localStorage.removeItem('verso-link'); } catch (e) { } }
async function useLink() { // runs once someone is signed in
  const k = P.link; keepLink(null); if (!k) return;
  if (k.g) return openGroup(k.g);
  if (k.u && k.u !== me.username) act(async () => { const d = await F.getDoc(ref('usernames', k.u)); if (!d.exists()) return toast('No one has the username @' + k.u + ' anymore.'); openPerson(d.data().uid, k.u); });
}
const linkHello = () => P.link?.u ? `<h2>@${esc(P.link.u)} invited you to Verso</h2><p class="soft">Log your books, post reviews and follow each other. It’s free.</p><p class="soft small">Already have the app? Open it and search for @${esc(P.link.u)} in Readers.</p>` : P.link?.g ? '<h2>You’re invited to read together</h2><p class="soft">Make a free account, or sign in, to see it.</p><p class="soft small">Already have the app? Open it, go to Readers, then Together, and paste the link there.</p>' : '';

/* ---------- Buddy reads and challenges ---------- */
const GENRES = ['Fantasy', 'Romance', 'Thriller or mystery', 'Horror', 'Historical fiction', 'Science fiction', 'Literary fiction', 'Memoir', 'Nonfiction', 'Short stories or poetry', 'Young adult', 'Graphic novel'];
const SHELF = ['One you’ve owned the longest', 'One a friend gave you', 'The shortest on your shelf', 'The longest on your shelf', 'One you started and stopped', 'One you bought for the cover'];
const myBook = g => all().find(([, b]) => slug(b) === g.book.key) || same(g.book);
const picksOf = id => D.picks[id]?.m || {};
const pickDone = (id, i) => D.books[picksOf(id)[i]]?.status === 'finished';
const myN = ({ g, m }) => g.kind === 'challenge' ? g.prompts.filter((_, i) => pickDone(g.id, i)).length : !g.book?.key ? 0 : (b => b ? b.status === 'finished' ? 100 : b.progress : m && !stale(g, m) ? m.n : 0)(myBook(g)?.[1]);
async function loadGroups() {
  const M = await rows(F.query(col('members'), F.where('uid', '==', user.uid), F.limit(50)));
  P.groups = (await Promise.all(M.map(async m => { const d = await F.getDoc(ref('groups', m.gid)).catch(() => null); return d?.exists() ? { m, g: { ...d.data(), id: m.gid } } : null; }))).filter(Boolean).sort((a, b) => byTime(a.g, b.g)); pushGroups().catch(() => {});
}
// Tells the group how far along you are
async function pushGroups() { for (const x of P.groups || []) { const n = myN(x); if (x.m.ok && (n !== x.m.n || x.g.book?.key && stale(x.g, x.m))) { await F.updateDoc(ref('members', x.m.id), { n, at: F.serverTimestamp() }); x.m.n = n; x.m.at = null; } } }
const groupRow = x => { const n = myN(x), T = x.g.kind === 'challenge' ? x.g.prompts.length : 100, club = x.g.kind === 'club'; return `<button class="grp" data-group="${esc(x.g.id)}">${x.g.book?.key ? `<span>${coverPic({ ...x.g.book, cover: goodCover(x.g.book.cover) })}</span>` : ''}<span><b class="ti">${esc(x.g.title)}</b><span class="bar"><i style="width:${T ? n / T * 100 : 0}%"></i></span><span class="soft small">${club ? x.g.book?.key ? esc(x.g.book.title) + ', ' + n + '%' + (x.g.due ? '. ' + dueText(x.g.due) : '') : 'No book yet' : x.g.kind === 'buddy' ? n + '% read' : `${n} of ${T} done`}</span></span></button>`; };
function togetherTab() {
  if (!P.groups) { loadGroups().catch(e => { P.groups = []; toast(say(e)); }).then(() => { draw(); dots(); }); return '<p class="soft">Loading…</p>'; }
  const I = invites(), J = P.groups.filter(x => x.m.ok), B = J.filter(x => x.g.kind === 'buddy'), H = J.filter(x => x.g.kind === 'challenge'), K = J.filter(x => x.g.kind === 'club');
  return (I.length ? `<section class="block"><h2>Invites</h2>${I.map(x => `<div class="person" style="align-items:center"><span>@${esc(x.g.user)} invited you to ${{ buddy: 'read', club: 'the book club', challenge: 'the challenge' }[x.g.kind]} <b>${esc(x.g.title)}</b></span><span class="row"><button class="go" data-group="${esc(x.g.id)}">See it</button><button data-leave="${esc(x.g.id)}">No thanks</button></span></div>`).join('')}</section>` : '')
    + `<section class="block"><h2>Buddy reads</h2>${B.map(groupRow).join('') || '<p class="soft">Read the same book with someone. Notes stay hidden until you reach that spot.</p>'}<div style="margin-top:14px"><button class="go" data-do="newbuddy">Start a buddy read</button></div></section>
    <section class="block"><h2>Book clubs</h2>${K.map(groupRow).join('') || '<p class="soft">Suggest books, vote on the next one and talk about it chapter by chapter.</p>'}<div style="margin-top:14px"><button class="go" data-do="newclub">Start a book club</button></div></section>
    <section class="block"><h2>Challenges</h2>${H.map(groupRow).join('') || '<p class="soft">Set a list of prompts, like 12 books in 12 genres, and see how everyone’s doing.</p>'}<div style="margin-top:14px"><button class="go" data-do="newchallenge">Start a challenge</button></div></section>
    <section class="block"><h2>Got an invite link?</h2><form id="plf" class="row"><input id="pl1" placeholder="Paste it here" aria-label="Invite link" autocomplete="off" autocapitalize="none"><button>Open</button></form></section>`;
}
const bookData = b => ({ title: b.title, author: b.author, cover: goodCover(b.cover), pages: b.pages, key: slug(b) });
async function makeGroup(kind, title, book, prompts) {
  need(); const g = newRef('groups'), at = F.serverTimestamp(), w = F.writeBatch(db), d = { uid: user.uid, user: me.username, kind, title, book, prompts, at };
  w.set(g, d); w.set(ref('members', g.id + '_' + user.uid), { gid: g.id, uid: user.uid, user: me.username, by: user.uid, ok: true, n: 0, at }); await w.commit(); P.groups = null; $('sheet').close(); openGroup(g.id);
}
function bookPicker(title, L, done, extra = '') { // one searchable list used in several places
  sheet(`<div class="step">${sheetTop(title)}${extra}<input id="bkq" type="search" placeholder="Title or author" aria-label="Find a book" autocomplete="off"><div id="bkl" class="in2"></div></div>`);
  const show = () => { const q = squash($('bkq').value), V = L.filter(([, b]) => !q || squash(b.title + ' ' + b.author).includes(q)).slice(0, 60); $('bkl').innerHTML = V.map(([id, b]) => `<div class="pickr"><span>${coverPic(b)}</span><div><b class="ti">${esc(b.title)}</b><p class="soft small">${ST[b.status]}</p></div><button data-bk="${esc(id)}">Choose</button></div>`).join('') || '<p class="soft">Nothing matches. Add the book to your library first.</p>'; };
  $('bkq').oninput = show; $('bkl').onclick = e => { const id = e.target.closest('[data-bk]')?.dataset.bk; if (id) done(id, e.target.closest('button')); }; show();
}
const byRecent = () => all().sort((a, b) => b[1].touched - a[1].touched);
const startBuddy = (id, t) => { if (t) t.disabled = true; const b = D.books[id]; return makeGroup('buddy', b.title, bookData(b), []).catch(e => { if (t) t.disabled = false; toast(say(e)); }); };
const newBuddy = () => bookPicker('Which book?', byRecent().filter(([, b]) => !['finished', 'stopped'].includes(b.status)), startBuddy);
function newChallenge() {
  sheet(`<form id="cf" class="step">${sheetTop('New challenge')}<label class="lab">Name<input id="c1" maxlength="80" required value="12 books, 12 genres"></label><div class="row chips"><button type="button" data-pre="g">12 genres</button><button type="button" data-pre="s">Off my own shelf</button><button type="button" data-pre="">Blank</button></div><label class="lab">Prompts, one per line<textarea id="c2" rows="9">${GENRES.join('\n')}</textarea></label><p id="ce" role="alert"></p><div class="row"><button class="go">Create</button></div></form>`);
  $('cf').querySelectorAll('[data-pre]').forEach(b => b.onclick = () => { const k = b.dataset.pre; $('c2').value = k === 'g' ? GENRES.join('\n') : k === 's' ? SHELF.join('\n') : ''; $('c1').value = k === 'g' ? '12 books, 12 genres' : k === 's' ? 'Off my own shelf' : ''; });
  $('cf').onsubmit = async e => {
    e.preventDefault(); const t = $('c1').value.trim(), L = $('c2').value.split('\n').map(x => clip(x.trim(), 80)).filter(Boolean).slice(0, 30), b = $('cf').querySelector('.go');
    if (!t || !L.length) return $('ce').textContent = 'Add a name and at least one prompt.'; b.disabled = true;
    try { const no = await wordCheck(t + ' ' + L.join(' ')); if (no) return $('ce').textContent = no; await makeGroup('challenge', t, {}, L); } catch (x) { if ($('ce')) $('ce').textContent = say(x); } finally { b.disabled = false; }
  };
}
async function openGroup(gid) {
  P.page = { gid, back: P.page?.gid === gid ? P.page.back : P.page }; if (view !== 'readers') go('readers'); else draw(); scrollTo(0, 0); const p = P.page;
  try {
    if (!P.groups) await loadGroups(); const x = P.groups.find(x => x.g.id === gid);
    if (x) { p.g = x.g; p.m = x.m; } else { const d = await F.getDoc(ref('groups', gid)); if (!d.exists()) { p.gone = true; return; } p.g = { ...d.data(), id: gid }; }
    if (p.m) { [p.people, p.notes] = await Promise.all([rows(F.query(col('members'), F.where('gid', '==', gid), F.limit(50))), p.m.ok && p.g.kind !== 'club' ? rows(F.query(col('notes'), F.where('gid', '==', gid), F.limit(300))) : []]); if (p.m.ok && p.g.kind === 'club') await loadClub(p); pushGroups().catch(() => {}); }
  } catch (e) { p.gone = !p.g; toast(say(e)); } finally { if (P.page === p) draw(); }
}
function groupPage() {
  const p = P.page, g = p.g, back = '<button class="link" data-do="readback">Back</button>';
  if (p.gone) return back + '<p class="soft" style="margin-top:16px">This isn’t available anymore.</p>'; if (!g) return back + '<p class="soft" style="margin-top:16px">Loading…</p>';
  if (g.kind === 'club') return clubPage();
  const buddy = g.kind === 'buddy', T = buddy ? 100 : g.prompts.length, mine = buddy ? myBook(g) : null, n = p.m?.ok ? myN({ g, m: p.m }) : 0;
  const head = `${back}<div class="${buddy ? 'rb' : ''}" style="margin:16px 0">${buddy ? `<span>${coverPic({ ...g.book, cover: goodCover(g.book.cover) })}</span>` : ''}<div><h2>${esc(g.title)}</h2><p class="soft">${buddy ? esc(g.book.author || '') + '<br>Buddy read' : plural(T, 'prompt')} started by @${esc(g.user)}</p></div></div>`;
  if (!p.m?.ok) return head + `<div class="panel empty"><p>${buddy ? 'Everyone here sees how far you’ve read. Notes stay hidden until you reach them.' : 'Everyone here sees your username and how many prompts you’ve finished.'}</p><div class="row"><button class="go" data-do="joingroup">Join</button>${p.m ? `<button data-leave="${esc(g.id)}">No thanks</button>` : ''}</div></div>`;
  const people = (p.people || []).map(x => ({ ...x, n: x.uid === user.uid ? n : x.n })).sort((a, b) => b.ok - a.ok || b.n - a.n);
  const who = `<section class="block"><h2>Who’s in</h2>${people.map(x => `<div class="mem" data-uid="${esc(x.uid)}" data-user="${esc(x.user)}"><p><span>${face(x.user)}@${esc(x.user)}${x.uid === user.uid ? ' (you)' : ''}</span><span class="soft">${!x.ok ? 'Invited' : buddy ? x.n === 100 ? 'Finished' : x.n + '%' : x.n + ' of ' + T}</span></p>${x.ok ? `<div class="bar"><i style="width:${x.n / T * 100}%"></i></div>` : ''}</div>`).join('')}<div style="margin-top:14px"><button data-do="invitegroup">Invite someone</button></div></section>`;
  const leave = `<section class="block"><button class="link" data-leave="${esc(g.id)}">${g.uid === user.uid ? 'Delete this for everyone' : 'Leave'}</button></section>`;
  if (!buddy) return head + `<section class="block" style="margin-top:0">${g.prompts.map((t, i) => { const b = D.books[picksOf(g.id)[i]]; return `<div class="pr"><i class="${pickDone(g.id, i) ? 'r' : ''}" aria-hidden="true"></i><div><b>${esc(t)}</b><p class="soft small">${b ? esc(b.title) + (b.status === 'finished' ? ', finished' : ', ' + ST[b.status].toLowerCase()) : 'No book yet'}</p></div><button data-prompt="${i}">${b ? 'Change' : 'Pick'}</button></div>`; }).join('')}</section>` + who + leave;
  const N = (p.notes || []).filter(x => !P.blocks.has(x.uid)).sort((a, b) => a.n - b.n || -byTime(a, b)), open = N.filter(x => x.n <= n || x.uid === user.uid), ahead = N.filter(x => !open.includes(x)), at = k => k + '%' + (mine?.[1].pages ? ', about page ' + Math.round(k * mine[1].pages / 100) : '');
  return head + (mine ? progLine(mine[1]) + (mine[1].status === 'finished' ? '' : `<div style="margin-top:10px"><button class="go" data-log="${esc(mine[0])}">Update progress</button></div>`) : `<button class="go" data-do="addbuddybook">Add it to my library</button>`) + who
    + `<section class="block"><h2>Notes</h2>${open.map(x => `<div class="rep" data-note="${esc(x.id)}" data-uid="${esc(x.uid)}" data-user="${esc(x.user)}"><div class="who"><b>${face(x.user)}@${esc(x.user)}</b><span class="soft small">at ${x.n}%</span>${x.uid === user.uid ? '' : '<button class="icon" data-notemore aria-label="Report or block">•••</button>'}</div><p class="rt">${esc(x.text)}</p>${x.uid === user.uid || g.uid === user.uid ? '<button class="link small" data-notedel>Delete</button>' : ''}</div>`).join('') || (ahead.length ? '' : '<p class="soft">No notes yet.</p>')}
    ${ahead.length ? `<p class="soft" style="margin-top:12px">${plural(ahead.length, 'note')} ahead of you. The next one opens at ${at(ahead[0].n)}.</p>` : ''}
    <form id="nf" class="in2"><label class="lab">Add a note at ${n}%<textarea id="nx" rows="3" maxlength="500" placeholder="Anyone who hasn’t reached ${n}% won’t see it yet"></textarea></label><p id="ne" role="alert"></p><div><button class="go">Add note</button></div></form></section>` + leave;
}
const joinGroup = () => act(async () => {
  need(); const p = P.page, g = p.g, at = F.serverTimestamp(), id = g.id + '_' + user.uid;
  if (p.m) await F.updateDoc(ref('members', id), { ok: true, n: 0, at }); else await F.setDoc(ref('members', id), { gid: g.id, uid: user.uid, user: me.username, by: user.uid, ok: true, n: 0, at });
  if (g.kind === 'buddy') addBuddyBook(g); P.groups = null; P.page = p.back; await openGroup(g.id); dots();
});
function addBuddyBook(g = P.page.g) { const m = myBook(g); if (!m) { add({ ...g.book, cover: goodCover(g.book.cover) }, 'reading'); toast('Added ' + g.book.title + ' to your library.'); } else if (['want', 'owned'].includes(m[1].status)) save(m[0], { status: 'reading' }); }
async function leaveGroup(gid) {
  const x = P.groups?.find(x => x.g.id === gid); if (!x) return; const own = x.g.uid === user.uid;
  if (x.m.ok && !await ask(own ? 'Delete this for everyone?' : 'Leave ' + x.g.title + '?', own ? 'The group and its notes go away for good. Books in your library stay.' : 'Your books stay in your library. You’d need a new invite to come back.', own ? 'Delete' : 'Leave')) return;
  act(async () => { if (own) await wipeGroup(gid); else { if (x.g.kind === 'club') await F.deleteDoc(ref('votes', x.m.id)).catch(() => {}); await F.deleteDoc(ref('members', x.m.id)); } P.groups = P.groups.filter(y => y !== x); if (P.page?.gid === gid) P.page = P.page.back; dots(); }, x.m.ok ? own ? 'Deleted.' : 'You left.' : '');
}
async function wipeGroup(gid) {
  const more = await Promise.all(['suggest', 'votes'].map(async c => (await rows(F.query(col(c), F.where('gid', '==', gid), F.limit(400))).catch(() => [])).map(x => [c, x.id])));
  const L = [...more.flat(), ...(await rows(F.query(col('notes'), F.where('gid', '==', gid), F.limit(400)))).map(x => ['notes', x.id]), ...(await rows(F.query(col('members'), F.where('gid', '==', gid), F.limit(200)))).map(x => ['members', x.id])];
  for (let i = 0; i < L.length; i += 200) { const b = F.writeBatch(db); L.slice(i, i + 200).forEach(p => b.delete(ref(...p))); await b.commit(); } await F.deleteDoc(ref('groups', gid));
}
function inviteSheet() {
  const p = P.page, g = p.g, inn = new Set((p.people || []).map(x => x.uid)), L = g.uid === user.uid ? P.followers.filter(f => !inn.has(f.from)) : [];
  sheet(`<div class="step" style="min-height:0">${sheetTop('Invite someone')}${L.length ? '<h3>Your followers</h3>' + L.map(f => `<div class="person"><span>${face(f.fromUser)}@${esc(f.fromUser)}</span><button data-inv="${esc(f.from)}" data-nm="${esc(f.fromUser)}">Invite</button></div>`).join('') : ''}<button class="big" id="gl">Send a link</button><p class="soft small">Anyone with the link and an account can join.</p></div>`);
  $('gl').onclick = () => sendLink(g.kind === 'buddy' ? 'Read ' + g.title + ' with me on Verso' : g.kind === 'club' ? 'Join my book club on Verso: ' + g.title : 'Join my reading challenge on Verso: ' + g.title, HOME + '?g=' + g.id);
  $('sb').querySelectorAll('[data-inv]').forEach(b => b.onclick = async () => {
    b.disabled = true; try { need(); const m = { gid: g.id, uid: b.dataset.inv, user: b.dataset.nm, by: user.uid, ok: false, n: 0, at: F.serverTimestamp() }; await F.setDoc(ref('members', g.id + '_' + m.uid), m); (p.people ||= []).push({ ...m, id: g.id + '_' + m.uid }); b.textContent = 'Invited'; draw(); } catch (e) { b.disabled = false; toast(say(e)); }
  });
}
function pickPrompt(i) {
  const g = P.page.g, set = id => { const m = { ...picksOf(g.id) }; id ? m[i] = id : delete m[i]; D.picks[g.id] = { t: Date.now(), m }; store(); $('sheet').close(); draw(); pushGroups().catch(() => {}); };
  const used = new Set(Object.entries(picksOf(g.id)).filter(([k]) => +k !== i).map(x => x[1]));
  bookPicker(esc(g.prompts[i]), byRecent().filter(([id, b]) => b.status !== 'stopped' && !used.has(id)), set, '<p class="soft">It counts once the book is marked Finished.</p>' + (picksOf(g.id)[i] ? '<button id="pkx" class="link">Clear this one</button>' : '')); if ($('pkx')) $('pkx').onclick = () => set(null);
}

/* ---------- Lists anyone can open ---------- */
const loadLists = () => once('lists', async () => (await rows(F.query(col('lists'), F.where('uid', '==', user.uid), F.limit(50)))).sort(byTime));
const listsBlock = () => { if (!P.lists) loadLists(); return `<section class="block"><h2>Your lists</h2>${!P.lists ? '<p class="soft">Loading…</p>' : P.lists.map(l => `<div class="person"><button class="link" data-list="${esc(l.id)}">${esc(l.title)}</button><span class="soft small">${plural(l.books.length, 'book')}</span></div>`).join('') || '<p class="soft">Make a list like “Best slow burns” and send it to anyone. They don’t need an account.</p>'}<div style="margin-top:14px"><button data-do="newlist">New list</button></div></section>`; };
function listSheet(l) {
  let S = l ? [...l.books] : []; const k = b => bookKey(b);
  sheet(`<form id="lf" class="step">${sheetTop(l ? 'Edit list' : 'New list')}<label class="lab">Name<input id="l1" maxlength="80" required placeholder="Best slow burns" value="${esc(l?.title || '')}"></label><label class="lab">A line about it, if you want<input id="l2" maxlength="300" value="${esc(l?.note || '')}"></label><p class="soft small">Anyone with the link can open a list, even if your account is private.</p><p id="le" role="alert"></p><button class="go big" id="lb"></button><input id="lq" type="search" placeholder="Find books to add" aria-label="Find books to add" autocomplete="off"><div id="ll" class="in2"></div></form>`);
  const show = () => {
    const q = squash($('lq').value), on = new Set(S.map(k)), A = [...S.filter(b => !all().some(([, x]) => k(x) === k(b))).map(b => [null, b]), ...all().sort((a, b) => (b[1].rating ?? -1) - (a[1].rating ?? -1))].filter(([, b]) => !q || squash(b.title + ' ' + b.author).includes(q)).slice(0, 80);
    $('ll').innerHTML = A.map(([, b], i) => `<label class="pickr"><span>${coverPic(b)}</span><span><b class="ti">${esc(b.title)}</b><br><span class="soft small">${esc(b.author)}${rated(b) ? ', ' + b.rating + ' stars' : ''}</span></span><input type="checkbox" data-i="${i}" ${on.has(k(b)) ? 'checked' : ''}></label>`).join('') || '<p class="soft">Nothing matches.</p>';
    $('ll').onchange = e => { const b = A[e.target.dataset.i][1]; if (e.target.checked) { if (S.length >= 50) { e.target.checked = false; return toast('A list holds up to 50 books.'); } S.push({ title: b.title, author: b.author, cover: goodCover(b.cover) }); } else S = S.filter(x => k(x) !== k(b)); count(); };
  }, count = () => $('lb').textContent = 'Save' + (S.length ? ' ' + plural(S.length, 'book') : '');
  $('lq').oninput = show; $('lq').onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); }; show(); count();
  $('lf').onsubmit = async e => {
    e.preventDefault(); const title = $('l1').value.trim(), note = $('l2').value.trim(), err = t => { if ($('le')) { $('le').textContent = t; $('sheet').scrollTop = 0; } }; if (!title || !S.length) return err('Add a name and at least one book.'); $('lb').disabled = true; err('');
    try { need(); const no = await wordCheck(title + ' ' + note); if (no) return err(no); const id = l?.id || newRef('lists').id; await F.setDoc(ref('lists', id), { uid: user.uid, user: me.username, title, note, books: S, at: F.serverTimestamp() }); P.lists = null; if (P.page?.lid) P.page = P.page.back; $('sheet').close(); openList(id); } catch (x) { err(say(x)); } finally { if ($('lb')) $('lb').disabled = false; }
  };
}
async function openList(lid) {
  P.page = { lid, back: P.page }; go('readers'); const p = P.page;
  try { if (authReady !== true) { await cloud(); authReady = true; } const d = await F.getDoc(ref('lists', lid)); d.exists() ? p.l = { ...d.data(), id: lid } : p.gone = true; } catch (e) { p.gone = true; toast(say(e)); } finally { if (P.page === p) draw(); }
}
function listPage() {
  const p = P.page, l = p.l, own = l && user?.uid === l.uid, back = user && me ? '<button class="link" data-do="readback">Back</button>' : '';
  if (p.gone) return back + '<div class="panel empty"><h2>This list isn’t available</h2><p class="soft">It may have been deleted, or you might be offline.</p></div>'; if (!l) return back + '<p class="soft">Loading…</p>';
  const B = (Array.isArray(l.books) ? l.books : []).slice(0, 50).map(b => ({ title: txt(b?.title, 200), author: txt(b?.author, 200), cover: goodCover(b?.cover) }));
  return back + `<div style="margin:16px 0"><h2 style="font-size:30px">${esc(l.title)}</h2><p class="soft">${plural(B.length, 'book')} picked by @${esc(l.user)}</p>${l.note ? `<p style="margin-top:8px">${esc(l.note)}</p>` : ''}</div>${own ? `<div class="row"><button class="go" data-do="sharelist">Send this list</button><button data-do="editlist">Edit</button><button data-do="dellist">Delete</button></div>` : ''}
  ${B.map((b, i) => `<div class="pickr li"><span>${coverPic(b)}</span><div><b class="ti">${esc(b.title)}</b><p class="soft small">${esc(b.author)}</p></div>${own ? '' : same(b) ? '<span class="soft small">In your library</span>' : `<button data-listadd="${i}">Want it</button>`}</div>`).join('')}
  ${own ? '' : user && me ? `<div class="block" data-uid="${esc(l.uid)}" data-user="${esc(l.user)}"><button class="link" data-person>See @${esc(l.user)}’s reviews</button> <button class="link" data-listmore>Report</button></div>` : `<div class="panel empty" style="margin-top:28px"><h2>Keep your own reading log</h2><p class="soft">Verso tracks what you’re reading, what you thought and what’s next. It’s free.</p><button class="go" data-do="gohome">Try Verso</button></div><p class="small soft" style="margin-top:16px">Something wrong with this list? <a href="mailto:${CONTACT}?subject=Verso%20list%20${esc(l.id)}" style="color:inherit">Report it</a></p>`}`;
}

/* ---------- Taps ---------- */
Object.assign(SOCIAL, {
  newbuddy: newBuddy, newchallenge: newChallenge, joingroup: joinGroup, invitegroup: inviteSheet, addbuddybook: () => { addBuddyBook(); draw(); }, newlist: () => listSheet(), editlist: () => listSheet(P.page.l),
  buddycur: () => { const id = cur; $('dlg').close(); startBuddy(id); },
  invite: () => sendLink('Follow what I’m reading on Verso', HOME + '?u=' + me.username), gohome: () => { P.page = null; keepLink(null); go('home'); },
  sharelist: () => sendLink(P.page.l.title, HOME + '?list=' + P.page.l.id),
  dellist: async () => { const l = P.page.l; if (await ask('Delete this list?', 'The link stops working for everyone.', 'Delete')) act(async () => { await F.deleteDoc(ref('lists', l.id)); P.lists = null; P.page = P.page.back; }, 'List deleted.'); }
});
$('v-readers').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset, r = () => { let x; everyReview(t.closest('[data-rid]').dataset.rid, y => x ||= y); return x; };
  if ('like' in d) toggleLike(r()); if ('thread' in d) openThread(r()); if (d.group) openGroup(d.group); if (d.leave) leaveGroup(d.leave); if (d.prompt) pickPrompt(+d.prompt); if (d.list) openList(d.list);
  if (d.act) { const x = P.act.find(y => y.id === d.act); if (x) x.like ? openBookPage(D.books[all().find(([, b]) => user.uid + '_' + slug(b) === x.rid)?.[0]] || { title: x.title, author: '' }) : openThread({ id: x.rid, uid: user.uid, user: me.username, title: x.title }); }
  if (d.listadd) { const b = P.page.l.books[d.listadd]; add({ title: txt(b.title, 200), author: txt(b.author, 200), cover: goodCover(b.cover) }, 'want'); toast('Added ' + b.title + '.'); }
  if ('listmore' in d) moreSheet(P.page.l.uid, P.page.l.user, '', P.page.l.title + ' ' + P.page.l.note, 'lists/' + P.page.l.id);
  const n = t.closest('[data-note]'), x = n && P.page.notes.find(y => y.id === n.dataset.note);
  if ('notemore' in d) moreSheet(x.uid, x.user, '', x.text, 'notes/' + x.id); if ('notedel' in d) act(async () => { await F.deleteDoc(ref('notes', x.id)); P.page.notes = P.page.notes.filter(y => y !== x); });
});
$('v-readers').addEventListener('submit', async e => {
  if (e.target.id === 'plf') { e.preventDefault(); let k; try { k = readLink(new URL($('pl1').value.trim()).searchParams); } catch (x) { } $('pl1').blur(); if (!k || !(k.g || k.u || k.l)) return toast('That isn’t a Verso link.'); if (k.l) return openList(k.l); P.link = k; useLink(); }
  if (e.target.id === 'nf') {
    e.preventDefault(); const p = P.page, t = $('nx').value.trim(), b = e.target.querySelector('.go'), err = m => { if ($('ne')) $('ne').textContent = m; }; if (!t) return; b.disabled = true; err('');
    try { need(); const no = await wordCheck(t, true); if (no) return err(no); const r = newRef('notes'), x = { gid: p.gid, uid: user.uid, user: me.username, text: t, n: myN({ g: p.g, m: p.m }), at: F.serverTimestamp() }; await F.setDoc(r, x); p.notes.push({ ...x, id: r.id, at: null }); if ($('nx')) { $('nx').value = ''; $('nx').blur(); } draw(); } catch (x) { err(say(x)); } finally { b.disabled = false; }
  }
});
// Opened from someone's link? Remember it, then tidy the address so it isn't saved to the Home Screen.
try {
  const q = new URLSearchParams(location.search), k = readLink(q); let old = null; try { old = JSON.parse(localStorage.getItem('verso-link')); } catch (e) { }
  if (k.u || k.g || k.l) { history.replaceState(null, '', location.pathname + location.hash); if (k.l) openList(k.l); else { keepLink(k); go('readers'); } } else if (old) P.link = { u: okName(old.u), g: okId(old.g) };
} catch (e) { }
