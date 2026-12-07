const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createSweetSavvyDatabase,IDS:I}=require('./sweet-savvy-fixture.cjs');
(async()=>{const f=await createSweetSavvyDatabase();try{
 await f.db.exec(fs.readFileSync(path.join(__dirname,'../database/BUILD23-ACCOUNT-DIRECTORY.sql'),'utf8'));
 await f.db.exec(`INSERT INTO auth.users(id,email) SELECT ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'directory'||n||'@example.test' FROM generate_series(1,230)n;
 INSERT INTO profiles(id,full_name,church_name,ministry_role,approved) SELECT ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'Test Person '||lpad(n::text,3,'0'),'Directory Church',CASE WHEN n%2=0 THEN 'Pastor' ELSE 'Church Member' END,n%3<>0 FROM generate_series(1,230)n;`);
 const list=(actor,search='',role='',approval='all',sort='name_asc',page=1)=>f.as(actor,'select public.cf23_admin_accounts($1,$2,$3,$4,$5) result',[search,role,approval,sort,page]).then(r=>r.rows[0].result);
 for(const actor of [null,I.member,I.fac,I.pending])await assert.rejects(list(actor));
 let r=await list(I.admin);assert.equal(r.accounts.length,25);assert.ok(r.total>230);assert.equal(r.page,1);assert.equal(r.page_size,25);
 const all=[];for(let page=1;page<=Math.ceil(r.total/25);page++)all.push(...(await list(I.admin,'','','all','name_asc',page)).accounts.map(x=>x.id));assert.equal(new Set(all).size,r.total);assert.equal(all.length,r.total);
 r=await list(I.admin,'DIRECTORY230@EXAMPLE.TEST');assert.equal(r.total,1);assert.equal(r.accounts[0].full_name,'Test Person 230','search spans beyond the old 200-account limit');
 r=await list(I.admin,'Test Person','Pastor','pending');assert.equal(r.total,38);assert.ok(r.accounts.every(x=>!x.approved&&x.ministry_role==='Pastor'));assert.ok(r.church_roles.includes('Church Member'));
 r=await list(I.admin,'Test Person','','all','name_desc');assert.equal(r.accounts[0].full_name,'Test Person 230');
 r=await list(I.admin,'Directory Church','','all','church',999999);assert.equal(r.page,10);assert.equal(r.accounts.length,5);
 assert.equal((await list(I.admin,'No such person')).total,0);assert.equal((await list(I.admin,'%')).total,0,'search treats wildcard characters literally');
 await assert.rejects(list(I.admin,'','','all','bad-sort'));await assert.rejects(list(I.admin,'','','all','name_asc',0));await assert.rejects(list(I.admin,'x'.repeat(201)));
 console.log('PASS administrator isolation, complete pagination beyond 200 accounts, global name/church/email search, role and approval filters, sorting, empty results, bounded pages and invalid input rejection.');
 }finally{await f.db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
