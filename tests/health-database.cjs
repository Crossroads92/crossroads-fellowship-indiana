const assert=require('node:assert/strict'),fs=require('node:fs');
const {createSweetSavvyDatabase,IDS:I,id}=require('./sweet-savvy-fixture.cjs');
(async()=>{const f=await createSweetSavvyDatabase(),{db,as}=f;await db.exec(fs.readFileSync('database/BUILD26-HEALTH-DIAGNOSTIC.sql','utf8'));
const load=u=>as(u,'SELECT public.cf26_health_load() result').then(r=>r.rows[0].result.assessment);
const save=(u,payload,revision=0)=>as(u,'SELECT public.cf26_health_save($1,$2) result',[payload,revision]).then(r=>r.rows[0].result.assessment);
const data={answers:[1,2,3,4,5,4],priorities:[0,1],church_name:'Example Church',observation:'Observation',action:'Pray and review ministry',action_owner:'Elders',partner:'Pastor',review_date:'2027-01-15',completed:false};
await assert.rejects(load(null));await assert.rejects(load(I.pending));await assert.rejects(load(f.OTHER_WIFE));await assert.rejects(load(f.LAY));await assert.rejects(as(I.member,'SELECT * FROM cf26_private.assessments'));
const roles=['Pastor','Lead / Senior Pastor','Associate / Assistant Pastor','Youth / Next Generation Pastor','Other Pastor','Elder','Senior Pastor','Executive Pastor'];
for(const role of roles){await db.query('UPDATE profiles SET ministry_role=$2,connect_group_access=false WHERE id=$1',[I.member,role]);assert.equal(await load(I.member),null)}
const first=await save(I.member,data);assert.equal(first.revision,1);assert.deepEqual(first.answers,data.answers);assert.equal(first.user_id,undefined);
assert.equal(await load(I.fac),null);assert.equal(await load(I.admin),null);assert.equal((await load(I.member)).action,data.action);
await assert.rejects(save(I.member,data,0));const second=await save(I.member,{...data,completed:true},1);assert.equal(second.revision,2);assert.equal(second.completed,true);
for(const patch of [{answers:[1,2]},{answers:[0,2,3,4,5,1]},{answers:['1',2,3,4,5,1]},{priorities:[1,1]},{priorities:[0,1,2]},{priorities:[6]},{completed:'true'},{action:'x'.repeat(2001)},{observation:{bad:true}},{answers:[null,null,null,null,null,null]}])await assert.rejects(save(I.member,{...data,...patch},2));
const partial=await save(I.fac,{answers:[1,null,null,null,null,null],priorities:[]});assert.equal(partial.answers[1],null);
await db.query("UPDATE profiles SET ministry_role='Church Member' WHERE id=$1",[I.member]);await assert.rejects(load(I.member));await assert.rejects(save(I.member,data,2));
await db.query("UPDATE profiles SET ministry_role='Elder' WHERE id=$1",[I.member]);assert.equal((await load(I.member)).revision,2);
await db.close();console.log('PASS health diagnostic: all pastor levels and elders without group eligibility, private per-user saving, partial drafts, validation, role loss and concurrent-save protection.');
})().catch(e=>{console.error(e.stack);process.exit(1)});
