// Tries to break firestore.rules. Needs: npm i firebase firebase-tools @firebase/rules-unit-testing
// Run: npx firebase emulators:exec --project demo-verso --only firestore "node tests/rules-check.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, orderBy, limit, writeBatch, serverTimestamp, Bytes } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-verso', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
const as = (u, ok = true) => env.authenticatedContext(u, { email: u + '@x.test', email_verified: ok }).firestore(), nobody = env.unauthenticatedContext().firestore();
let pass = 0, bad = 0;
const yes = async (n, p) => { try { await assertSucceeds(p); pass++; } catch (e) { bad++; console.log('SHOULD WORK:', n, String(e.message).slice(0, 160)); } };
const no = async (n, p) => { try { await assertFails(p); pass++; } catch (e) { bad++; console.log('SHOULD FAIL:', n); } };

const join = (u, name, priv, ok = true) => { const d = as(u, ok), b = writeBatch(d); b.set(doc(d, 'usernames', name), { uid: u }); b.set(doc(d, 'users', u), { username: name, bio: '', private: priv }); return b.commit(); };
const rev = (u, name, priv, key = 'dune-herbert', more = {}) => ({ uid: u, user: name, key, title: 'Dune', author: 'Frank Herbert', cover: '', rating: 4.25, spice: null, text: 'Good', spoiler: false, priv, at: serverTimestamp(), ...more });
const post = (u, name, priv, key = 'dune-herbert', more) => setDoc(doc(as(u), 'reviews', u + '_' + key), rev(u, name, priv, key, more));
const fol = (a, an, b, bn, priv, ok) => setDoc(doc(as(a), 'follows', a + '_' + b), { from: a, to: b, fromUser: an, toUser: bn, priv, ok });

// Accounts
await yes('sign up public', join('ann', 'ann_reads', false)); await yes('sign up private', join('bea', 'bea', true)); await yes('sign up', join('cal', 'cal', false)); await yes('unconfirmed can pick a name', join('dan', 'dan', false, false));
await no('take a used name', join('eve', 'ann_reads', false)); await no('bad name', join('eve', 'Eve!!', false)); await yes('eve joins', join('eve', 'eve', false));
await no('second username', setDoc(doc(as('ann'), 'usernames', 'ann2'), { uid: 'ann' })); await no('rename', updateDoc(doc(as('ann'), 'users', 'ann'), { username: 'boss' })); await no('edit someone else', updateDoc(doc(as('eve'), 'users', 'ann'), { bio: 'x' })); await no('extra fields', setDoc(doc(as('ann'), 'users', 'ann'), { username: 'ann_reads', bio: '', private: false, admin: true })); await no('free a name still in use', deleteDoc(doc(as('ann'), 'usernames', 'ann_reads')));
await no('signed out reads profiles', getDoc(doc(nobody, 'users', 'ann')));

// Posting
await yes('public post', post('ann', 'ann_reads', false)); await yes('private post', post('bea', 'bea', true)); await yes('cal posts', post('cal', 'cal', false));
await no('unconfirmed posts', setDoc(doc(as('dan', false), 'reviews', 'dan_dune-herbert'), rev('dan', 'dan', false))); await no('post as someone else', setDoc(doc(as('eve'), 'reviews', 'ann_dune-herbert'), rev('ann', 'ann_reads', false))); await no('fake username', post('eve', 'ann_reads', false)); await no('private account posts public', post('bea', 'bea', false, 'emma-austen'));
await no('rating too high', post('eve', 'eve', false, 'dune-herbert', { rating: 50 })); await no('tracking image as cover', post('eve', 'eve', false, 'dune-herbert', { cover: 'https://evil.test/p.gif' })); await no('sneaky cover', post('eve', 'eve', false, 'dune-herbert', { cover: 'https://evil.test/https://covers.openlibrary.org/a' })); await yes('real cover', post('eve', 'eve', false, 'dune-herbert', { cover: 'https://is1-ssl.mzstatic.com/image/x.jpg' })); await no('huge text', post('eve', 'eve', false, 'dune-herbert', { text: 'x'.repeat(4001) })); await no('fake date', post('eve', 'eve', false, 'dune-herbert', { at: new Date(2030, 1, 1) })); await no('edit another review', updateDoc(doc(as('eve'), 'reviews', 'ann_dune-herbert'), { text: 'hacked' })); await no('delete another review', deleteDoc(doc(as('eve'), 'reviews', 'ann_dune-herbert')));

// Reading, using the same questions the app asks
const R = d => collection(d, 'reviews'), pub = where('priv', '==', false), newest = orderBy('at', 'desc');
await yes('read public', getDoc(doc(as('eve'), 'reviews', 'ann_dune-herbert'))); await no('signed out read', getDoc(doc(nobody, 'reviews', 'ann_dune-herbert'))); await no('stranger reads private', getDoc(doc(as('eve'), 'reviews', 'bea_dune-herbert')));
await yes('latest', getDocs(query(R(as('eve')), pub, newest, limit(20)))); await yes('one book', getDocs(query(R(as('eve')), where('key', '==', 'dune-herbert'), pub, newest, limit(30)))); await yes('matches', getDocs(query(R(as('eve')), where('key', 'in', ['dune-herbert', 'a']), pub, limit(120)))); await yes('feed', getDocs(query(R(as('eve')), where('uid', 'in', ['ann', 'cal']), pub, newest, limit(30))));
await no('list everything', getDocs(query(R(as('eve')), limit(20)))); await no('list a private person', getDocs(query(R(as('eve')), where('uid', '==', 'bea'), newest, limit(8)))); await no('list private ones', getDocs(query(R(as('eve')), where('priv', '==', true), limit(8)))); await yes('own list', getDocs(query(R(as('bea')), where('uid', '==', 'bea'), newest, limit(8))));

// Following
await yes('follow public', fol('eve', 'eve', 'ann', 'ann_reads', false, true)); await no('let yourself into a private account', fol('eve', 'eve', 'bea', 'bea', true, true)); await no('lie about privacy', fol('eve', 'eve', 'bea', 'bea', false, true)); await yes('ask to follow private', fol('eve', 'eve', 'bea', 'bea', true, false)); await no('follow in someone else’s name', setDoc(doc(as('eve'), 'follows', 'cal_bea'), { from: 'cal', to: 'bea', fromUser: 'cal', toUser: 'bea', priv: true, ok: false }));
await no('still waiting', getDocs(query(R(as('eve')), where('uid', '==', 'bea'), newest, limit(8)))); await no('approve yourself', updateDoc(doc(as('eve'), 'follows', 'eve_bea'), { ok: true })); await no('outsider approves', updateDoc(doc(as('cal'), 'follows', 'eve_bea'), { ok: true })); await yes('bea approves', updateDoc(doc(as('bea'), 'follows', 'eve_bea'), { ok: true }));
await yes('follower lists private', getDocs(query(R(as('eve')), where('uid', '==', 'bea'), newest, limit(8)))); await yes('follower opens private', getDoc(doc(as('eve'), 'reviews', 'bea_dune-herbert'))); await no('others still out', getDoc(doc(as('cal'), 'reviews', 'bea_dune-herbert'))); await no('snoop on follows', getDocs(query(collection(as('cal'), 'follows'), where('to', '==', 'bea')))); await yes('own followers', getDocs(query(collection(as('bea'), 'follows'), where('to', '==', 'bea'), limit(300))));
await yes('bea removes eve', deleteDoc(doc(as('bea'), 'follows', 'eve_bea'))); await no('locked out again', getDoc(doc(as('eve'), 'reviews', 'bea_dune-herbert')));

// Blocking and bans
await yes('block', setDoc(doc(as('bea'), 'users', 'bea', 'blocks', 'eve'), { user: 'eve' })); await no('blocked person asks again', fol('eve', 'eve', 'bea', 'bea', true, false)); await no('see who blocked you', getDocs(collection(as('eve'), 'users', 'bea', 'blocks')));
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'banned', 'cal'), {})); await no('banned posts', post('cal', 'cal', false, 'emma-austen')); await no('unban yourself', deleteDoc(doc(as('cal'), 'banned', 'cal'))); await yes('banned can still delete', deleteDoc(doc(as('cal'), 'reviews', 'cal_dune-herbert')));

// Going private hides everything, 200 at a time like the app
await env.withSecurityRulesDisabled(async c => { const b = writeBatch(c.firestore()); for (let i = 0; i < 200; i++) b.set(doc(c.firestore(), 'reviews', 'ann_b' + i), { ...rev('ann', 'ann_reads', false, 'b' + i) }); await b.commit(); });
{ const d = as('ann'), b = writeBatch(d); b.set(doc(d, 'users', 'ann'), { username: 'ann_reads', bio: '', private: true }); for (let i = 0; i < 199; i++) b.update(doc(d, 'reviews', 'ann_b' + i), { priv: true }); b.update(doc(d, 'reviews', 'ann_dune-herbert'), { priv: true }); await yes('go private in one step', b.commit()); }
await no('stranger after going private', getDoc(doc(as('cal'), 'reviews', 'ann_dune-herbert'))); await yes('existing follower keeps access', getDoc(doc(as('eve'), 'reviews', 'ann_dune-herbert'))); await no('flag one public while private', updateDoc(doc(as('ann'), 'reviews', 'ann_b1'), { priv: false }));

// Library backup and reports
await yes('save backup', setDoc(doc(as('ann'), 'libs', 'ann'), { at: 1, n: 1 })); await yes('save part', setDoc(doc(as('ann'), 'libs', 'ann', 'parts', '0'), { b: Bytes.fromUint8Array(new Uint8Array(9e5)) })); await no('part too big', setDoc(doc(as('ann'), 'libs', 'ann', 'parts', '1'), { b: Bytes.fromUint8Array(new Uint8Array(9e5 + 1)) })); await no('too many parts', setDoc(doc(as('ann'), 'libs', 'ann', 'parts', '9'), { b: Bytes.fromUint8Array(new Uint8Array(3)) }));
await no('read another library', getDoc(doc(as('eve'), 'libs', 'ann', 'parts', '0'))); await no('overwrite another library', setDoc(doc(as('eve'), 'libs', 'ann'), { at: 2, n: 0 })); await yes('unconfirmed can still back up', setDoc(doc(as('dan', false), 'libs', 'dan'), { at: 1, n: 0 }));
await yes('report', addDoc(collection(as('eve'), 'reports'), { by: 'eve', what: 'reviews/x', user: 'ann_reads', reason: 'Spam', text: '', at: serverTimestamp() })); await no('read reports', getDocs(collection(as('eve'), 'reports'))); await no('anything else', setDoc(doc(as('eve'), 'other', 'x'), { a: 1 }));

// Leaving
{ const d = as('eve'), b = writeBatch(d); b.delete(doc(d, 'usernames', 'eve')); b.delete(doc(d, 'users', 'eve')); await yes('delete account', b.commit()); } await yes('name is free again', join('fay', 'eve', false));
console.log(pass + ' passed, ' + bad + ' failed'); await env.cleanup(); process.exit(bad ? 1 : 0);
