const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'publications.js'),'utf8'),context);
const papers=context.window.cfPublications.papers,manifest=JSON.parse(fs.readFileSync(path.join(root,'PUBLICATION-SOURCES.json')));
assert.equal(papers.length,15);assert.equal(new Set(papers.map(x=>x[2])).size,15);
for(const row of manifest){const data=fs.readFileSync(path.join(root,row.file));assert.equal(data.subarray(0,5).toString(),'%PDF-');assert.equal(crypto.createHash('sha256').update(data).digest('hex'),row.sha256)}
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8'),worker={self:{addEventListener(){}}};vm.runInNewContext(sw+';globalThis.releaseAssets=assets;globalThis.releaseCache=CACHE;',worker);assert.equal(worker.releaseCache,'cf-40-beta1-build30-a1-shared-library-preview-1');
for(const asset of worker.releaseAssets){if(asset==='./')continue;assert.ok(fs.existsSync(path.join(root,asset.split('?')[0])),asset)}
for(const p of papers)assert.ok(worker.releaseAssets.includes(p[2]));
assert.ok(worker.releaseAssets.includes('publications.js?v=4.0-beta1-b30-a1'));
assert.ok(!worker.releaseAssets.some(x=>/auth|rest\/v1|token/.test(x)));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');assert.ok(html.indexOf('publications.js?')<html.indexOf('app.js?'));assert.ok(!html.includes('4.0-a2-b4-u1'));
for(const p of ['app.js','prayer.js','approvals.js','health-questions.js','health.js','accounts.js','share.js','push.js','messages.js','sweet-savvy.js','publications.js','sw.js','account.js','groups.js','facilitator.js','events.js','submissions.js','library.js'])new vm.Script(fs.readFileSync(path.join(root,p),'utf8'),{filename:p});
console.log('PASS: 15 PDF signatures and hashes; complete static cache and release URLs; script order; all application syntax.');

const lock=JSON.parse(fs.readFileSync(path.join(root,'vendor/reader-libraries.lock.json')));
for(const item of Object.values(lock)){for(const [name,hash] of Object.entries(item.files||{[item.bundle]:item.sha256})){assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'vendor',name))).digest('hex'),hash,name)}}
for(const file of ['vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs','vendor/mammoth-1.13.0.min.js','vendor/dompurify-3.5.1.min.js']){assert.ok(worker.releaseAssets.includes(file));assert.ok(worker.releaseAssets.includes(file+'?v=4.0-beta1-b30-a1'))}
assert.ok(html.indexOf('vendor/mammoth-')<html.indexOf('library.js?'));
console.log('PASS: pinned reader library integrity and offline assets.');

for(const name of ['sweet-savvy.js','database/BUILD8-SETUP.sql','database/BUILD8-MEETING-DETAILS.sql','database/BUILD9-MESSAGES.sql','tests/sweet-savvy-fixture.cjs','tests/sweet-savvy-database.cjs'])assert.ok(!/2027-\d{2}-\d{2}/.test(fs.readFileSync(path.join(root,name),'utf8')),'Private schedule dates must not be bundled: '+name);
assert.ok(worker.releaseAssets.includes('sweet-savvy.js?v=4.0-beta1-b30-a1'));
console.log('PASS: private schedule dates excluded from public source; Sweet & Savvy shell cached.');

const messages=fs.readFileSync(path.join(root,'messages.js'),'utf8');assert.ok(!/Mark as read|data-message-badge|cf9_message_unread|cf9_message_mark_read/.test(messages));assert.ok(worker.releaseAssets.includes('push.js?v=4.0-beta1-b30-a1'));console.log('PASS: notification shell cached and read controls removed.');

assert.ok(worker.releaseAssets.includes('healthy-church-playbook.pdf'));const library=fs.readFileSync(path.join(root,'public-resource-catalog.js'),'utf8');assert.ok(library.includes("['Crossroads Healthy Church Playbook','Church Growth & Health','healthy-church-playbook.pdf'"));console.log('PASS: approved playbook cached and listed under Church Growth & Health.');
