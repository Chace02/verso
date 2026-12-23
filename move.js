/* move.js: Between Pages moved from chace02.github.io/verso to its own address.
   Phones keep books separately for each address, so this walks people across without losing any.
   MOVED is true only at the old address, and only once the new one is open. */
const NEWHOME = 'https://betweenpages.web.app/', NEWOPEN = true;
const MOVED = NEWOPEN && (location.hostname === 'chace02.github.io' || window.TESTMOVE === true);

// Someone new at the old address goes straight to the new one. Anyone with books here, or using the installed app, stays.
if (MOVED && !window.TESTMOVE) try {
  const app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches, d = JSON.parse(localStorage.getItem('verso') || 'null');
  if (!app && !localStorage.getItem('verso-in') && !Object.keys(d?.books || {}).length) location.replace(NEWHOME + (location.search || location.hash ? 'app/' + location.search + location.hash : ''));
} catch (e) { }

const laterMove = () => { try { return +localStorage.getItem('verso-later') > Date.now(); } catch (e) { return false; } };
function movedCard() {
  if (!MOVED || laterMove()) return newsNote();
  const n = all().length;
  return `<div class="panel anno"><h2>Verso is now Between Pages!</h2><p>Same app, new name. ${n ? 'To get the new icon and future updates, move to the new app. It takes about two minutes, and your books come with you.' : 'It has a new address too.'}</p><div class="row"><button class="go" data-do="move">${n ? 'Move my books' : 'Go there'}</button><button class="link" data-do="movelater">Not now</button></div></div>`;
}

/* A small announcement at the top of the Now page. To post a new one, change these four lines.
   It shows until someone taps Got it, or until the last day. */
const NOTE = { id: 'name', until: '2027-02-28',
  title: 'Verso is now Between Pages!',
  text: 'Same app, new name. You’re already on the newest version, so there’s nothing to update.',
  for: () => user && Date.parse(user.metadata?.creationTime) < Date.parse('2026-12-23T05:00:00Z') }; // only people who knew the old name
function newsNote() {
  let seen = ''; try { seen = localStorage.getItem('verso-note'); } catch (e) { }
  return seen === NOTE.id || today() > NOTE.until || !NOTE.for() ? '' : `<div class="panel anno"><h2>${NOTE.title}</h2><p>${NOTE.text}</p><div class="row"><button data-do="noteok">Got it</button></div></div>`;
}

let mvStep = 0, mvFile = false;
const mvTop = (n, h) => `<div class="bh" style="grid-template-columns:minmax(0,1fr) auto"><div class="dots" role="img" aria-label="Step ${n} of 3" style="align-self:center">${[1, 2, 3].map(i => `<i class="${i <= n ? 'r' : ''}"></i>`).join('')}</div><button data-do="close">Close</button></div><div class="step"><h2>${h}</h2>`;
const mvEnd = next => `</div><div class="row" style="justify-content:space-between"><button data-do="moveback">Back</button>${next ? `<button class="go" data-do="movenext">${next}</button>` : ''}</div>`;
const books = () => plural(all().length, 'book');
async function moveSheet() {
  if (!all().length && !D.owner) { location.href = NEWHOME; return; }
  if (mvStep === 0) {
    sheet(mvTop(1, 'Save your books') + '<p class="soft" id="mv">Checking…</p></div>');
    try { if (localStorage.getItem('verso-in')) await cloud(); } catch (e) { }
    if (!$('mv') || mvStep !== 0) return;
    if (!user) return sheet(mvTop(1, 'Save your books') + `<p>You have <b>${books()}</b> here. Pick how to carry them over.</p><button class="go big" data-do="moveaccount">Use a free account<br><span class="small">Easiest. Sign in at the new address and they’re there.</span></button><button class="big" data-do="movefile">Save a file instead<br><span class="soft small">No account needed</span></button></div>`);
    let ok = false; const want = Date.now();
    try { for (let i = 0; i < 100 && syncing; i++) await new Promise(r => setTimeout(r, 200)); D.dirty = true; await syncNow(); ok = !P.syncError && !D.dirty; } catch (e) { }
    if (!$('mv')) return;
    if (ok) { mvFile = false; return sheet(mvTop(1, 'Your books are saved') + `<p><b>${books()}</b> backed up to your account, <b>${esc(user.email)}</b>.</p><p class="soft">You’ll sign in with the same email and password at the new address.</p></div><div class="row"><button class="go" data-do="movenext">Next</button></div>`); }
    return sheet(mvTop(1, 'That didn’t save') + `<p>${esc(P.syncError || 'You may be offline.')} Try again, or save a file instead.</p><div class="row"><button class="go" data-do="move">Try again</button><button data-do="movefile">Save a file</button></div></div>`);
  }
  const link = NEWHOME + 'app/';
  if (mvStep === 1) return sheet(isPhone && !ANDROID
    ? mvTop(2, 'Add the new app') + `<ol class="mvl"><li>Copy the link below.</li><li>Open <b>Safari</b>, paste it in the address bar and go.</li><li>Tap <b>Share</b>, then <b>Add to Home Screen</b>.</li></ol><button class="go big" data-do="movecopy">Copy the link</button><p class="soft small">${link}</p>` + mvEnd('Done, next')
    : mvTop(2, 'Open the new address') + `<p>${ANDROID ? 'Open it in Chrome, then tap <b>Install</b> on the first screen.' : 'It opens in a new tab. You can install it from there too.'}</p><a class="btn go big" style="justify-content:center" href="${link}" target="_blank" rel="noopener">Open betweenpages.web.app</a>` + mvEnd('Done, next'));
  sheet(mvTop(3, 'Bring your books in') + `<ol class="mvl"><li>Open the <b>new</b> Between Pages${isPhone ? ' from its new icon' : ''}.</li><li>Tap <b>I already use Between Pages</b>.</li><li>${mvFile ? 'Choose the backup file you saved.' : 'Sign in with your email and password.'}</li><li>Check that you see <b>${books()}</b>.</li></ol><div class="panel"><p><b>Then remove the old ${isPhone ? 'icon' : 'app or bookmark'}.</b> Wait until your books show up in the new one.</p></div>` + mvEnd(''));
}

// First screen of a fresh install: people who already have books somewhere else
function haveIt() {
  sheet(`<div class="step" style="min-height:0"><h2>Bring your books back</h2><p>If you have an account, sign in and your books come with you.</p><button class="go big" data-do="havesign">Sign in</button><button class="big" data-do="havefile">I have a backup file</button><button class="link" data-do="close">Cancel</button></div>`);
}
