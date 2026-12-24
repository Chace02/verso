/* club.js: comparing with a reader, picks from readers like you, content notes, book clubs and feedback.
   Needs an account. firestore.rules checks everything again on the server. */

/* ---------- Picks from readers like you ---------- */
const loadPicks = () => once('picks', async () => {
  const M = (P.match || []).filter(m => m.pct >= 60).slice(0, 10), by = {}; if (!M.length) return [];
  const L = await rows(F.query(col('reviews'), F.where('uid', 'in', M.map(m => m.uid)), F.where('priv', '==', false), F.orderBy('at', 'desc'), F.limit(100)));
  for (const r of L) { const m = M.find(m => m.uid === r.uid), mine = same(r)?.[1]; if (typeof r.rating !== 'number' || r.rating < 4 || P.blocks.has(r.uid) || mine && !['want', 'owned'].includes(mine.status)) continue; (by[r.key] ||= { r, who: [] }).who.push({ m, n: r.rating }); }
  return Object.values(by).map(x => ({ ...x, s: x.who.reduce((a, w) => a + w.m.pct / 100 * w.n, 0) })).sort((a, b) => b.s - a.s).slice(0, 12);
});
function picksBlock() {
  if (!P.match) return ''; if (!P.picks) { loadPicks(); return ''; }
  const L = P.picks.filter(x => { const b = same(x.r)?.[1]; return !b || ['want', 'owned'].includes(b.status); }).slice(0, 6); if (!L.length) return '';
  return `<section class="block"><h2>Picked for you</h2><p class="soft small">Books that readers like you rated highly.</p>${L.map(({ r, who }) => { const w = [...who].sort((a, b) => b.m.pct - a.m.pct)[0]; return bookLine(r, `@${esc(w.m.user)} gave it ${w.n}. You’re a ${w.m.pct}% match.${who.length > 1 ? ` ${who.length - 1} more liked it too.` : ''}`); }).join('')}</section>`;
}
// One book with a reason and a button that fits whether it's already in the library
const bookLine = (b, why) => { const own = same(b); return `<div class="pickr li" data-line="${esc(JSON.stringify({ title: b.title, author: b.author, cover: goodCover(b.cover) }))}"><button class="cover" data-linebook style="background:${tint(b.title)}" aria-label="Reviews of ${esc(b.title)}">${art({ title: b.title, cover: goodCover(b.cover) })}</button><div><b class="ti">${esc(b.title)}</b><p class="soft small">${esc(b.author)}</p><p class="small">${why}</p></div>${own ? `<button data-open="${esc(own[0])}">Open</button>` : '<button data-linewant>Want it</button>'}</div>`; };

/* ---------- You and one other reader ---------- */
async function openCompare(uid, name) {
  P.page = { cmp: true, uid, name, back: P.page }; draw(); scrollTo(0, 0); const p = P.page;
  try { const i = (await F.getDoc(ref('users', uid))).data(); p.list = await rows(of(uid, !i.private, 200)); } catch (e) { p.list = []; toast(say(e)); } finally { if (P.page === p) draw(); }
}
function comparePage() {
  const p = P.page, back = '<button class="link" data-do="readback">Back</button>', at = '@' + esc(p.name); if (!p.list) return back + '<p class="soft" style="margin-top:16px">Comparing…</p>';
  const L = p.list.filter(okReview), theirs = new Set(L.map(r => r.key)), both = L.map(r => ({ r, b: same(r)?.[1] })).filter(x => x.b && typeof x.r.rating === 'number' && rated(x.b)).map(x => ({ ...x, d: Math.abs(x.r.rating - x.b.rating) }));
  const far = [...both].sort((a, b) => b.d - a.d)[0], near = both.filter(x => x.d <= .25), avg = f => (both.reduce((a, x) => a + f(x), 0) / both.length).toFixed(2);
  const fresh = L.filter(r => r.rating >= 4).map(r => ({ r, b: same(r)?.[1] })).filter(x => !x.b || ['want', 'owned'].includes(x.b.status)).sort((a, b) => !!b.b - !!a.b || b.r.rating - a.r.rating).slice(0, 8);
  const mine = all().map(x => x[1]).filter(b => b.rating >= 4.5 && !theirs.has(slug(b))).sort((a, b) => b.rating - a.rating).slice(0, 8), shared = L.filter(r => same(r)).length;
  return `${back}<div class="vs">${face(me.username)}<span>and</span>${face(p.name)}</div><h2 class="mid-t">You and ${at}</h2>`
    + (both.length ? `<div class="panel figs" style="margin-top:16px"><div><b>${closeness(both.map(x => x.d))}%</b><span class="soft">match</span></div><div><b>${shared}</b><span class="soft">in common</span></div><div><b>${near.length}</b><span class="soft">rated alike</span></div></div><p class="soft small" style="margin-top:10px">On the books you’ve both rated, you average ${avg(x => x.b.rating)} stars and ${at} averages ${avg(x => x.r.rating)}.</p>` : `<div class="panel empty" style="margin-top:16px"><p>${shared ? 'You have books in common, but haven’t both rated one yet.' : `Nothing in common yet. This fills in as ${at} posts reviews of books you’ve read.`}</p></div>`)
    + (far && far.d >= .75 ? `<section class="block"><h2>Biggest disagreement</h2><div class="rb"><span>${coverPic({ title: far.r.title, cover: goodCover(far.r.cover) })}</span><div><b class="ti">${esc(far.r.title)}</b><p style="margin-top:8px">You ${stars(far.b)} ${far.b.rating}</p><p>${at} ${stars(far.r)} ${far.r.rating}</p><div style="margin-top:10px"><button data-farthread>Talk about it</button></div></div></div></section>` : '')
    + (fresh.length ? `<section class="block"><h2>For you</h2><p class="soft small">${at} loved these and you haven’t read them.</p>${fresh.map(x => bookLine(x.r, `${x.r.rating} stars from ${at}${x.b ? ', and it’s already on your list' : ''}`)).join('')}</section>` : '')
    + (mine.length ? `<section class="block"><h2>For ${at}</h2><p class="soft small">You loved these, and ${at} hasn’t posted about them.</p><div class="strip">${mine.map(b => coverPic(b)).join('')}</div></section>` : '')
    + `<section class="block"><button class="go" data-do="newbuddy">Read something together</button><p class="soft small" style="margin-top:12px">This uses your library and the reviews ${at} has posted. Neither of you can see the other’s library.</p></section>`;
}

/* ---------- Content notes ---------- */
const NOTES = ['Violence', 'Torture', 'Sexual assault', 'Abuse', 'Self-harm', 'Suicide', 'Eating disorder', 'Addiction', 'Cheating', 'Death of a parent', 'Death of a child', 'Pregnancy loss', 'Animal death', 'Kidnapping', 'War', 'Racism', 'Homophobia', 'Explicit sex', 'Medical detail', 'Sad ending'];
async function contentNotes(b) {
  const key = slug(b); sheet(`<div class="step" style="min-height:0">${sheetTop('Content notes')}<p class="soft">${esc(b.title)}</p><div id="cn"><p class="soft">Loading…</p></div></div>`); let L, edit = false;
  try { L = await rows(F.query(col('cnotes'), F.where('key', '==', key), F.limit(200))); } catch (e) { if ($('cn')) $('cn').innerHTML = `<p class="soft">${esc(say(e))}</p>`; return; }
  const show = () => {
    if (!$('cn')) return; const n = {}, mine = L.find(x => x.uid === user.uid)?.tags || []; L.forEach(x => (x.tags || []).forEach(t => { if (NOTES.includes(t)) n[t] = (n[t] || 0) + 1; }));
    $('cn').innerHTML = edit ? `<p style="margin-bottom:12px">Tap anything another reader might want to know about first.</p><div class="row chips">${NOTES.map(t => `<button data-t="${t}" aria-pressed="${mine.includes(t)}">${t}</button>`).join('')}</div><div class="row" style="margin-top:16px"><button class="go" data-save>Save</button><button data-cancel>Cancel</button></div>`
      : `${Object.keys(n).length ? `<ul class="cnl">${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([t, k]) => `<li>${t} <span class="soft">${plural(k, 'reader')}</span></li>`).join('')}</ul>` : '<p>No one has added any yet. That doesn’t mean there’s nothing to know.</p>'}<p class="soft small" style="margin:14px 0">These come from readers, so they may be incomplete.</p><button data-edit>${mine.length ? 'Change yours' : 'Add content notes'}</button>`;
  };
  $('cn').onclick = async e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if ('edit' in d) { if (!verified()) return toast('Confirm your email first. The link is in your inbox.'); edit = true; show(); } if ('cancel' in d) { edit = false; show(); }
    if (d.t) t.setAttribute('aria-pressed', t.getAttribute('aria-pressed') !== 'true');
    if ('save' in d) {
      const tags = [...$('cn').querySelectorAll('[data-t][aria-pressed=true]')].map(x => x.dataset.t), id = user.uid + '_' + key; t.disabled = true;
      try { if (tags.length) await F.setDoc(ref('cnotes', id), { key, uid: user.uid, tags, at: F.serverTimestamp() }); else if (L.some(x => x.uid === user.uid)) await F.deleteDoc(ref('cnotes', id)); L = L.filter(x => x.uid !== user.uid); if (tags.length) L.push({ uid: user.uid, tags }); edit = false; show(); } catch (x) { t.disabled = false; toast(say(x)); }
    }
  }; show();
}

/* ---------- Book clubs ---------- */
const stale = (g, m) => !!g.since && (m.at?.toMillis?.() || Date.now()) < g.since.toMillis(); // progress from the last book
const dueText = d => { const n = daysTo(d); return `Finish by ${pretty(d)}` + (n > 0 ? `, ${plural(n, 'day')} to go` : n === 0 ? ', today' : ''); };
function newClub() {
  sheet(`<form id="kf" class="step" style="min-height:0">${sheetTop('New book club')}<label class="lab">Name<input id="k1" maxlength="80" required placeholder="Sunday readers"></label><p class="soft">Members suggest books and vote. You pick the winner and set a finish date.</p><p id="ke" role="alert"></p><div class="row"><button class="go">Create</button></div></form>`);
  $('kf').onsubmit = async e => { e.preventDefault(); const t = $('k1').value.trim(), b = $('kf').querySelector('.go'); if (!t) return; b.disabled = true; try { const no = await wordCheck(t); if (no) return $('ke').textContent = no; await makeGroup('club', t, {}, []); } catch (x) { if ($('ke')) $('ke').textContent = say(x); } finally { b.disabled = false; } };
}
async function loadClub(p) {
  const q = (c, ...w) => rows(F.query(col(c), F.where('gid', '==', p.gid), ...w, F.limit(c === 'notes' ? 300 : 100)));
  [p.sugs, p.votes, p.notes] = await Promise.all([q('suggest'), q('votes'), p.g.book.key ? q('notes', F.where('bk', '==', p.g.book.key)) : []]);
}
function clubPage() {
  const p = P.page, g = p.g, back = '<button class="link" data-do="readback">Back</button>', host = g.uid === user.uid, B = g.book?.key ? { ...g.book, cover: goodCover(g.book.cover) } : null, mine = B && myBook(g);
  const head = `${back}<div style="margin:16px 0"><h2 style="font-size:28px">${esc(g.title)}</h2><p class="soft">Book club run by @${esc(g.user)}</p></div>`;
  if (!p.m?.ok) return head + `<div class="panel empty"><p>Everyone in the club sees your username, how far you’ve read and what you vote for.</p><div class="row"><button class="go" data-do="joingroup">Join</button>${p.m ? `<button data-leave="${esc(g.id)}">No thanks</button>` : ''}</div></div>`;
  const n = myN({ g, m: p.m }), people = (p.people || []).map(x => ({ ...x, n: x.uid === user.uid ? n : stale(g, x) ? 0 : x.n })).sort((a, b) => b.ok - a.ok || b.n - a.n);
  const V = {}; (p.votes || []).filter(v => people.some(x => x.uid === v.uid)).forEach(v => V[v.sid] = (V[v.sid] || 0) + 1); const myVote = p.votes?.find(v => v.uid === user.uid)?.sid, S = (p.sugs || []).filter(s => !P.blocks.has(s.uid)).sort((a, b) => (V[b.id] || 0) - (V[a.id] || 0) || -byTime(a, b));
  const N = (p.notes || []).filter(x => !P.blocks.has(x.uid)).sort((a, b) => -byTime(a, b)), ch = [...new Set(N.map(x => x.ch || 0))].sort((a, b) => a - b), open = p.opened ||= new Set();
  return head
    + (B ? `<section class="panel"><div class="rb"><span>${coverPic(B)}</span><div><b class="ti" style="font-size:21px">${esc(B.title)}</b><p class="soft">${esc(B.author)}</p>${g.due ? `<p class="small" style="margin-top:8px">${dueText(g.due)}</p>${daysTo(g.due) > 0 ? `<a class="small" style="color:var(--mint)" href="cal.ics?t=${encodeURIComponent('Finish ' + B.title + ' for ' + g.title)}&d=${g.due.replace(/-/g, '')}">Add to calendar</a>` : ''}` : ''}</div></div><div style="margin-top:14px">${mine ? progLine(mine[1]) + (mine[1].status === 'finished' ? '' : `<div style="margin-top:10px"><button class="go" data-log="${esc(mine[0])}">Update progress</button></div>`) : '<button class="go" data-do="addbuddybook">Add it to my library</button>'}</div></section>` : `<div class="panel empty"><h2>No book yet</h2><p class="soft">Suggest a few below and vote. ${host ? 'You choose when to start.' : '@' + esc(g.user) + ' starts the next one.'}</p></div>`)
    + (B ? `<section class="block"><h2>Discussion</h2><p class="soft small">Chapters stay closed until you open them, so nothing gets spoiled.</p>${ch.map(c => { const L = N.filter(x => (x.ch || 0) === c); return `<details data-ch="${c}" ${open.has(String(c)) ? 'open' : ''}><summary>${c ? 'Chapter ' + c : 'Whole book, spoilers likely'} <span class="soft small">${plural(L.length, 'note')}</span></summary>${L.map(x => `<div class="rep" data-note="${esc(x.id)}" data-uid="${esc(x.uid)}" data-user="${esc(x.user)}"><div class="who"><b>${face(x.user)}@${esc(x.user)}</b><span class="soft small">${when(x.at)}</span>${x.uid === user.uid ? '' : '<button class="icon" data-notemore aria-label="Report or block">•••</button>'}</div><p class="rt">${esc(x.text)}</p>${x.uid === user.uid || host ? '<button class="link small" data-notedel>Delete</button>' : ''}</div>`).join('')}</details>`; }).join('')}
      <form id="knf" class="in2"><label class="lab">Chapter<input id="kn1" inputmode="numeric" maxlength="3" placeholder="Leave empty for the whole book"></label><label class="lab">Your thoughts<textarea id="kn2" rows="3" maxlength="500"></textarea></label><p id="kne" role="alert"></p><div><button class="go">Post</button></div></form></section>` : '')
    + `<section class="block"><h2>${B ? 'Next book' : 'Suggestions'}</h2>${S.map(s => `<div class="pickr li" data-sug="${esc(s.id)}"><span>${coverPic({ title: s.title, cover: goodCover(s.cover) })}</span><div><b class="ti">${esc(s.title)}</b><p class="soft small">${esc(s.author)}</p><p class="small">${plural(V[s.id] || 0, 'vote')}, from @${esc(s.user)}</p><p>${host ? '<button class="link small" data-next>Read this next</button>' : ''}${s.uid === user.uid || host ? '<button class="link small" data-sugdel>Remove</button>' : ''}</p></div><button data-vote class="${myVote === s.id ? 'go' : ''}">${myVote === s.id ? 'Voted' : 'Vote'}</button></div>`).join('') || '<p class="soft">Nothing suggested yet.</p>'}<div style="margin-top:14px"><button data-do="suggestbook">Suggest a book</button>${host && S.length > 1 ? ' <button data-do="clubwheel">Spin the wheel</button>' : ''}</div></section>`
    + `<section class="block"><h2>Members</h2>${people.map(x => `<div class="mem"><p><span>${face(x.user)}@${esc(x.user)}${x.uid === user.uid ? ' (you)' : ''}</span><span class="soft">${!x.ok ? 'Invited' : !B ? '' : x.n === 100 ? 'Finished' : x.n + '%'}</span></p>${x.ok && B ? `<div class="bar"><i style="width:${x.n}%"></i></div>` : ''}</div>`).join('')}<div style="margin-top:14px"><button data-do="invitegroup">Invite someone</button></div></section>`
    + (g.past?.length ? `<section class="block"><h2>Books you’ve read</h2><p class="soft">${g.past.map(esc).join(', ')}</p></section>` : '')
    + `<section class="block"><button class="link" data-leave="${esc(g.id)}">${host ? 'Delete this club for everyone' : 'Leave the club'}</button></section>`;
}
function suggestBook() {
  const p = P.page; if ((p.sugs || []).filter(s => s.uid === user.uid).length >= 3) return toast('You can have three suggestions at a time. Remove one first.'); const has = new Set([...(p.sugs || []).map(s => s.key), p.g.book?.key]);
  bookPicker('Suggest a book', byRecent().filter(([, b]) => !has.has(slug(b))), async (id, t) => { t.disabled = true; try { need(); const r = newRef('suggest'), s = { gid: p.gid, uid: user.uid, user: me.username, ...bookData(D.books[id]), at: F.serverTimestamp() }, no = await wordCheck(s.title + ' ' + s.author); if (no) { t.disabled = false; return toast(no); } await F.setDoc(r, s); p.sugs.push({ ...s, id: r.id, at: null }); $('sheet').close(); draw(); } catch (e) { t.disabled = false; toast(say(e)); } }, '<p class="soft">Not here? Search for it under Add first.</p>');
}
function nextBook(s) {
  const p = P.page, g = p.g; sheet(`<form id="nb" class="step" style="min-height:0">${sheetTop('Read this next')}<p><b>${esc(s.title)}</b></p>${g.book?.key ? `<p class="soft">This replaces ${esc(g.book.title)}, and everyone’s progress starts over.</p>` : ''}<label class="lab">Finish by, if you want a date<input id="nbd" type="date" min="${today()}"></label><div class="row"><button class="go">Start it</button></div></form>`);
  $('nb').onsubmit = e => { e.preventDefault(); const due = date($('nbd').value); $('sheet').close(); act(async () => {
    need(); await F.updateDoc(ref('groups', g.id), { book: { title: s.title, author: s.author, cover: goodCover(s.cover), pages: +s.pages || 0, key: s.key }, due, past: [...(g.past || []), ...(g.book?.title ? [g.book.title.slice(0, 120)] : [])].slice(-60), since: F.serverTimestamp() });
    await F.deleteDoc(ref('suggest', s.id)); P.groups = null; await openGroup(g.id);
  }, s.title + ' is up next.'); };
}

/* ---------- Feedback ---------- */
const FST = { planned: 'Planned', done: 'Done', no: 'Not planned' }, BST = { planned: 'Working on it', done: 'Fixed', no: 'Closed' };
const loadAdmin = async () => { if (P.admin == null) P.admin = await F.getDoc(ref('admins', user.uid)).then(d => d.exists(), () => false); return P.admin; };
const loadFeedback = () => once('fb', async () => {
  const adm = await loadAdmin(), q = (...w) => rows(F.query(col('feedback'), ...w)), [a, b, v] = await Promise.all([q(F.where('kind', '==', 'idea'), F.limit(200)), adm ? q(F.orderBy('at', 'desc'), F.limit(200)) : q(F.where('uid', '==', user.uid), F.limit(100)), rows(F.query(col('fvotes'), F.where('uid', '==', user.uid), F.limit(300)))]);
  P.fvotes = new Set(v.map(x => x.fid)); if (adm) P.bans = await rows(F.query(col('banned'), F.limit(100))).catch(() => []); if (adm) { D.seenF = Date.now(); quiet = true; store(); quiet = false; P.newF = false; setTimeout(dots); } return [...new Map([...a, ...b].map(x => [x.id, x])).values()];
});
// Lets the app's owner know something came in
async function peekFeedback() { if (await loadAdmin()) { const L = await rows(F.query(col('feedback'), F.orderBy('at', 'desc'), F.limit(3))).catch(() => []); P.newF = L.some(x => x.uid !== user.uid && x.at.toMillis() > D.seenF); dots(); } }
function feedbackTab() {
  if (!P.fb) { loadFeedback(); return '<p class="soft">Loading…</p>'; }
  const done = x => ['done', 'no'].includes(x.status), all4 = P.fb.filter(x => !P.blocks.has(x.uid)), L = all4.filter(x => !done(x)), bugs = L.filter(x => x.kind === 'bug').sort(byTime), ideas = L.filter(x => x.kind === 'idea').sort((a, b) => b.votes - a.votes || byTime(a, b)), old = all4.filter(done).sort(byTime);
  const card = x => { const own = x.uid === user.uid, idea = x.kind === 'idea', on = P.fvotes?.has(x.id); return `<div class="fb" data-fb="${esc(x.id)}">${idea ? `<button class="up${on ? ' on' : ''}" data-fvote ${own || done(x) ? 'disabled' : ''} aria-label="${on ? 'Take back your vote' : 'Vote for this'}, ${plural(x.votes, 'vote')}"><svg viewBox="0 0 24 24"><path d="M6 14l6-6 6 6"/></svg>${x.votes}</button>` : ''}<div><p class="rt" style="margin:0">${esc(x.text)}</p><p class="soft small">${own ? 'You' : '@' + esc(x.user)}, ${when(x.at)}${x.status ? ` <b class="pill">${idea ? FST[x.status] : BST[x.status]}</b>` : ''}</p>${x.info && P.admin ? `<p class="soft small">${esc(plainInfo(x.info))}</p>` : ''}${x.answer ? `<p class="ans">${esc(x.answer)}</p>` : ''}<p>${P.admin ? '<button class="link small" data-fans>Answer</button>' : ''}${own || P.admin ? '<button class="link small" data-fdel>Delete</button>' : '<button class="link small" data-frep>Report</button>'}</p></div></div>`; };
  return (P.fbSent ? `<div class="panel empty" role="status"><h2>Your feedback has been noted!</h2><p class="soft">${P.fbSent === 'bug' ? 'Thanks for reporting it.' : 'It’s on the board below, where other readers can vote for it.'} You’ll get a notification if there’s an answer.</p><button data-fbmore>Send something else</button></div>` : `<form id="fbf" class="in2"><div class="two seg" role="group" aria-label="Type"><button type="button" data-fk="idea" aria-pressed="true">Idea</button><button type="button" data-fk="bug" aria-pressed="false">Report a bug</button></div><label class="lab"><span id="fbl">What should Between Pages do?</span><textarea id="fbt" rows="3" maxlength="1000"></textarea></label><p id="fbn" class="soft small">Ideas are public, so other readers can vote for them.</p><p id="fbe" role="alert"></p><div><button class="go">Send</button></div></form>`) + `
  ${bugs.length ? `<section class="block"><h2>${P.admin ? 'Bug reports' : 'Your bug reports'}</h2>${bugs.map(card).join('')}</section>` : ''}<section class="block"><h2>Ideas</h2>${ideas.map(card).join('') || `<p class="soft">${old.some(x => x.kind === 'idea') ? 'Nothing waiting right now. Got one?' : 'No ideas yet. Yours could be the first.'}</p>`}</section>${old.length ? `<details id="fbdone" class="block"${P.fbDone ? ' open' : ''}><summary><h2>Done</h2><span>${old.length}</span></summary>${old.map(card).join('')}</details>` : ''}${P.admin ? `<section class="block"><h2>Banned accounts</h2>${(P.bans || []).map(b => `<div class="person"><span>@${esc(b.user || b.id)}</span><button data-unban="${esc(b.id)}">Unban</button></div>`).join('') || '<p class="soft">None.</p>'}</section>` : ''}`;
}
// The saved details of a bug report, in plain words: "iPhone, iOS 26.2, Safari, app version 15"
function plainInfo(t) {
  const m = re => t.match(re)?.[1], v = m(/^Version (\d+)/), and = m(/Android (\d+)/), ios = /iPhone|iPad/.test(t), osv = ios && (m(/Version\/(\d+(?:\.\d+)?)/) || m(/OS (?!18_[67])(\d+_\d+)/)?.replace('_', '.')); // newer iPhones always claim 18.6 or 18.7 here, and only give the real one next to Safari's
  const dev = /iPhone/.test(t) ? 'iPhone' : /iPad/.test(t) ? 'iPad' : /Android/.test(t) ? 'Android' : /Macintosh/.test(t) ? 'Mac or iPad' : /Windows/.test(t) ? 'Windows computer' : /CrOS/.test(t) ? 'Chromebook' : /Linux/.test(t) ? 'Linux computer' : '';
  const br = /installed app/.test(t) ? 'Home Screen app' : /EdgA?\/|EdgiOS/.test(t) ? 'Edge' : /SamsungBrowser/.test(t) ? 'Samsung Internet' : /Firefox|FxiOS/.test(t) ? 'Firefox' : /Chrome|CriOS/.test(t) ? 'Chrome' : /Safari/.test(t) ? 'Safari' : '';
  return [dev, and ? 'Android ' + and : osv ? (dev === 'iPad' ? 'iPadOS ' : 'iOS ') + osv : '', br, v ? 'app version ' + v : ''].filter(x => x && !(x === 'Android' && and)).join(', ') || t;
}
const deviceInfo = () => clip(`Version 31, ${installed ? 'installed app' : 'browser'}, ${innerWidth}x${innerHeight}, ${navigator.userAgent}`, 290);
document.addEventListener('toggle', e => { if (e.target.id === 'fbdone') P.fbDone = e.target.open; }, true); // stays open while the page refreshes
function answerSheet(x) {
  sheet(`<form id="fa" class="step" style="min-height:0">${sheetTop('Answer')}<p class="rt">${esc(x.text)}</p><label class="lab">Status<select id="fa1">${opts({ '': 'None', ...(x.kind === 'idea' ? FST : BST) }, x.status)}</select></label><label class="lab">Reply, if you want<textarea id="fa2" rows="3" maxlength="500">${esc(x.answer)}</textarea></label><div class="row"><button class="go">Save</button></div></form>`);
  $('fa').onsubmit = e => { e.preventDefault(); const status = $('fa1').value, answer = $('fa2').value.trim(); $('sheet').close(); act(async () => { await F.updateDoc(ref('feedback', x.id), { status, answer, answered: F.serverTimestamp() }); Object.assign(x, { status, answer }); }, ['done', 'no'].includes(status) ? 'Saved under Done.' : 'Saved.'); };
}
async function voteIdea(x) {
  if (!verified()) return toast('Confirm your email first. The link is in your inbox.'); if (voteIdea.on) return; voteIdea.on = true;
  const on = !P.fvotes.has(x.id), b = F.writeBatch(db), v = ref('fvotes', user.uid + '_' + x.id); on ? b.set(v, { uid: user.uid, fid: x.id }) : b.delete(v); b.update(ref('feedback', x.id), { votes: F.increment(on ? 1 : -1) });
  await act(async () => { await b.commit(); on ? P.fvotes.add(x.id) : P.fvotes.delete(x.id); x.votes += on ? 1 : -1; }); voteIdea.on = false;
}
function sendFeedback() {
  $('sheet').close(); if (user && me) { P.tab = 'feedback'; P.page = null; P.fb = null; return go('readers'); }
  sheet(`<div class="step" style="min-height:0">${sheetTop('Send feedback')}<p>With a free account you can post ideas, vote on other people’s and report bugs right here.</p><button class="go big" data-do="readers">Set up an account</button></div>`);
}

/* ---------- Sign-ups, shown only to the app's owner. The rules refuse this to everyone else. ---------- */
const loadSignups = () => once('ups', async () => {
  const n = q => F.getCount(q).then(x => x.data().count), day = noon(today()).setHours(0, 0, 0, 0), since = d => n(F.query(col('joins'), F.where('at', '>=', new Date(day - d * DAY))));
  const [total, d1, d7, d30] = await Promise.all([n(col('users')), since(0), since(6), since(29)]); return { total, d1, d7, d30 };
});
function signupsBlock() {
  if (!P.admin) return '';
  if (!P.ups) { loadSignups(); return '<section class="block"><h2>Sign-ups</h2><div class="panel"><p class="soft">Counting…</p></div></section>'; }
  if (P.ups.total == null) return '<section class="block"><h2>Sign-ups</h2><div class="panel"><p class="soft">The count didn’t load. Open this page again in a minute.</p></div></section>';
  const u = P.ups; return `<section class="block"><h2>Sign-ups</h2><div class="panel"><div class="figs ups"><div><b>${u.total}</b>${u.total === 1 ? 'reader' : 'readers'}</div><div><b>${u.d1}</b>today</div><div><b>${u.d7}</b>last 7 days</div><div><b>${u.d30}</b>last 30 days</div></div><p class="soft small" style="margin-top:14px">Only you can see this.</p></div></section>`;
}

/* ---------- Taps ---------- */
Object.assign(SOCIAL, { newclub: newClub, suggestbook: suggestBook, feedback: sendFeedback, notescur: () => contentNotes(D.books[cur]), notespage: () => contentNotes(P.page.b) });
$('v-readers').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset, p = P.page;
  if ('compare' in d) openCompare(p.uid, p.name);
  if ('farthread' in d) { const f = p.list.map(r => ({ r, b: same(r)?.[1] })).filter(x => x.b && typeof x.r.rating === 'number' && rated(x.b)).sort((a, b) => Math.abs(b.r.rating - b.b.rating) - Math.abs(a.r.rating - a.b.rating))[0]; openThread(f.r); }
  const l = t.closest('[data-line]'), b = l && JSON.parse(l.dataset.line); if ('linebook' in d) openBookPage(b); if ('linewant' in d) { add(b, 'want'); toast('Added ' + b.title + '.'); }
  const s = p?.sugs?.find(x => x.id === t.closest('[data-sug]')?.dataset.sug);
  if (s && 'vote' in d) act(async () => { need(); const v = p.votes.find(x => x.uid === user.uid), id = p.gid + '_' + user.uid; if (v?.sid === s.id) { await F.deleteDoc(ref('votes', id)); p.votes = p.votes.filter(x => x !== v); } else { const n = { gid: p.gid, uid: user.uid, sid: s.id, at: F.serverTimestamp() }; await F.setDoc(ref('votes', id), n); p.votes = [...p.votes.filter(x => x !== v), n]; } });
  if (s && 'next' in d) nextBook(s); if (s && 'sugdel' in d) act(async () => { await F.deleteDoc(ref('suggest', s.id)); p.sugs = p.sugs.filter(x => x !== s); });
  if (d.fk) { for (const x of t.parentElement.children) x.setAttribute('aria-pressed', x === t); const bug = d.fk === 'bug'; $('fbl').textContent = bug ? 'What happened, and what did you expect?' : 'What should Between Pages do?'; $('fbn').textContent = bug ? 'Only the app’s owner sees this. Your device type and screen size are included to help track it down.' : 'Ideas are public, so other readers can vote for them.'; }
  if (d.unban) act(async () => { await F.deleteDoc(ref('banned', d.unban)); P.bans = P.bans.filter(b => b.id !== d.unban); }, 'Unbanned.');
  if ('fbmore' in d) { P.fbSent = ''; draw(); }
  const x = P.fb?.find(y => y.id === t.closest('[data-fb]')?.dataset.fb); if (!x) return;
  if ('fvote' in d) voteIdea(x); if ('fans' in d) answerSheet(x); if ('frep' in d) moreSheet(x.uid, x.user, '', x.text, 'feedback/' + x.id); if ('fdel' in d) act(async () => { await F.deleteDoc(ref('feedback', x.id)); P.fb = P.fb.filter(y => y !== x); }, 'Deleted.');
});
$('v-readers').addEventListener('toggle', e => { const c = e.target.dataset?.ch; if (c != null && P.page?.opened) e.target.open ? P.page.opened.add(c) : P.page.opened.delete(c); }, true);
$('v-readers').addEventListener('submit', async e => {
  const send = async (box, errId, fn) => { e.preventDefault(); const t = $(box).value.trim(), b = e.target.querySelector('.go'), err = m => { if ($(errId)) $(errId).textContent = m; }; if (!t) return; b.disabled = true; err(''); try { need(); const no = await wordCheck(t, box === 'kn2'); if (no) return err(no); await fn(t); if ($(box)) { $(box).value = ''; $(box).blur(); } draw(); } catch (x) { err(say(x)); } finally { b.disabled = false; } };
  if (e.target.id === 'knf') { const p = P.page, ch = Math.min(300, Math.max(0, parseInt($('kn1').value) || 0)); send('kn2', 'kne', async t => { const r = newRef('notes'), x = { gid: p.gid, uid: user.uid, user: me.username, text: t, n: myN({ g: p.g, m: p.m }), ch, bk: p.g.book.key, at: F.serverTimestamp() }; await F.setDoc(r, x); p.notes.push({ ...x, id: r.id, at: null }); (p.opened ||= new Set()).add(String(ch)); }); }
  if (e.target.id === 'fbf') { const kind = e.target.querySelector('[data-fk][aria-pressed=true]').dataset.fk; send('fbt', 'fbe', async t => { const r = newRef('feedback'), x = { uid: user.uid, user: me.username, kind, text: t, info: kind === 'bug' ? deviceInfo() : '', status: '', answer: '', votes: 0, at: F.serverTimestamp() }; await F.setDoc(r, x); P.fb.push({ ...x, id: r.id, at: null }); P.fbSent = kind; }); }
});
