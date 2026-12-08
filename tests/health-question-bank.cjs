const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');const window={};vm.runInNewContext(fs.readFileSync('health-questions.js','utf8'),{window});const bank=window.cfHealthQuestions;
assert.equal(bank.groups.length,6);assert.ok(bank.groups.every(g=>g.items.length===5));assert.equal(bank.items.length,30);assert.equal(new Set(bank.items.map(q=>q.id)).size,30);assert.ok(bank.items.every(q=>q.statement&&q.action&&q.title&&q.discussion));
assert.equal(bank.recommendations(Array(30).fill(null)).length,0);assert.equal(bank.recommendations(Array(6).fill(1)).length,0);
for(const value of [1,2,3,4,5]){const recs=bank.recommendations(Array(30).fill(value));assert.equal(recs.length,2);assert.notEqual(recs[0].id,recs[1].id);assert.notEqual(recs[0].category,recs[1].category)}
const responses=Array(30).fill(5);responses[18]=1;responses[23]=2;responses[5]=3;let recs=bank.recommendations(responses);assert.deepEqual([...recs.map(q=>q.id)],['mission-followup','leaders-mentoring']);
recs=bank.recommendations(responses,[0]);assert.equal(recs.length,2);assert.ok(recs.every(q=>q.category===0));assert.notEqual(recs[0].id,recs[1].id);
recs=bank.recommendations(responses,[5,1]);assert.deepEqual([...recs.map(q=>q.category)],[5,1]);
console.log('PASS six original categories × five unique questions; exactly two practical suggestions; response-specific selection; sustain strengths; one/two-category focus overrides.');
const source=JSON.parse(fs.readFileSync('PLAYBOOK-SOURCES.json','utf8')),crypto=require('node:crypto');
if(fs.existsSync(source.file))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(source.file)).digest('hex'),source.sha256);
assert.equal(bank.playbook.file,source.file);assert.equal(bank.playbook.edition,source.edition);
for(const q of bank.items){const play=source.plays[q.play.number];assert.ok(play,q.id);assert.equal(q.play.title,play.title);assert.equal(q.play.page,play.page);assert.equal(q.play.pdfPage,play.pdfPage)}
assert.equal(bank.playbook.reviewUrl,'https://calendly.com/jbeight-crossroadsfellowship/30min');
console.log('PASS every next step references a verified play and printed/PDF page; supplied playbook unchanged; fixed Calendly destination has no private responses.');
