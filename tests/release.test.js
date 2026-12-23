// Checks to run before publishing: the version numbers match, and the saved copy holds every file the app needs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const at = f => path.join(__dirname, '..', f), read = f => fs.readFileSync(at(f), 'utf8');
const files = [...read('sw.js').match(/const FILES = \[(.*)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const scripts = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);

test('the version is the same in sw.js and club.js', () => assert.equal(read('sw.js').match(/verso-(\d+)/)[1], read('club.js').match(/Version (\d+)/)[1]));
test('every script and style is in the saved copy', () => { for (const f of [...scripts, 'style.css', 'firebase.js']) assert.ok(files.includes(f), f); });
test('every file in the saved copy exists', () => { for (const f of files) assert.ok(f === './' || fs.existsSync(at(f)), f); });
test('no two scripts use the same name', () => { new vm.Script(scripts.map(read).join('\n')); });
test('no personal email in anything people can see', () => { for (const f of [...files.filter(f => /\.(js|html|css|webmanifest)$/.test(f) && f !== 'firebase.js'), 'site/index.html', 'site/404.html', 'README.md']) assert.doesNotMatch(read(f), /@(gmail|icloud|yahoo|outlook|hotmail)\.com/i, f); });
