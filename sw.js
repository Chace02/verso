/* sw.js: keeps a copy of the app on the phone so it opens offline.
   It opens from the saved copy, so it's instant on any signal. A new version downloads as one
   complete set in the background, so files from two versions never mix. Change the number below to release one. */
const CACHE = 'verso-29', COVERS = 'verso-covers';
const FILES = ['./', 'index.html', 'style.css', 'search.js', 'extras.js', 'move.js', 'app.js', 'social.js', 'circle.js', 'club.js', 'recs.js', 'news.js', 'start.js', 'shelf.js', 'wheel.js', 'bell.js', 'firebase.js', 'privacy.html', 'gloock.woff2', 'instrument.woff2', 'icon-180.png', 'manifest.webmanifest', 'manifest-android.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE && n !== COVERS).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && e.request.destination === 'image' && /(^|\.)mzstatic\.com$/.test(u.hostname)) return e.respondWith(cover(e.request));
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  if (u.pathname.endsWith('/cal.ics')) return e.respondWith(calendar(u.searchParams)); // release-day reminders
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = await c.match(e.request, { ignoreSearch: true }); if (saved) return saved;
    const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; // the barcode reader and other extras, kept once used
  })());
});

// Apple's covers never change, so each one is downloaded once and kept. Open Library's server doesn't reliably allow this, so its covers load normally. The oldest go when there are over 800.
async function cover(req) {
  const c = await caches.open(COVERS), saved = await c.match(req.url); if (saved) return saved;
  try {
    const r = await fetch(req.url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.ok) { await c.put(req.url, r.clone()).catch(() => {}); const k = await c.keys(); if (k.length > 800) await Promise.all(k.slice(0, 100).map(x => c.delete(x))); return r; }
  } catch (e) { }
  return fetch(req);
}

function calendar(q) {
  const d = (q.get('d') || '').replace(/\D/g, '').slice(0, 8), t = (q.get('t') || 'Book release').slice(0, 220).replace(/[\r\n]+/g, ' ').replace(/([\\;,])/g, '\\$1');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Between Pages//Reading log//EN', 'BEGIN:VEVENT', 'UID:' + d + '-' + encodeURIComponent(t).slice(0, 40) + '@verso', 'DTSTAMP:20260101T000000Z', 'DTSTART:' + d + 'T090000', 'DURATION:PT15M', 'SUMMARY:' + t, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''];
  return new Response(lines.join('\r\n'), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
}
