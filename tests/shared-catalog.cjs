const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),ctx={window:{}};
for(const file of ['publications.js','public-resource-catalog.js'])vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
const c=ctx.window.cfPublicCatalog,plain=x=>JSON.parse(JSON.stringify(x));
const orig=c.originals();
assert.equal(orig.length,19);assert.equal(orig.filter(r=>r.code).length,15);
assert.deepEqual(plain(c.categoriesFor(orig).map(r=>r[0])),['Church Administration','Church Growth & Health','Theological Issues','Discipleship','Leadership','Church Multiplication & Cooperation','Evangelism','Heartland Pastors Podcast']);
assert.equal(c.search(orig,'','CF-003')[0].title,'Six Marks of a Healthy Church');
assert.equal(c.search(orig,'Leadership','').length,4);
assert.equal(c.latest([]).code,'CF-015');
const valid={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Fixture public',document_path:'11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/manuscript.pdf',document_mime:'application/pdf',resource_categories:{name:'New Category'}};
(async()=>{
 const normalized=await c.loadPublished(async query=>{
  assert.match(query,/status=eq.published/);assert.match(query,/source_submission_id=not.is.null/);
  return [valid,{...valid,title:'Crossroads Constitution Changes 2027'},{...valid,id:'d29a6478-db53-4bea-8167-ce1b403723b0'},{...valid,document_path:'anything.pdf'},{...valid,document_mime:'text/html'}];
 });
 assert.equal(normalized.length,1);assert.equal(c.latest(normalized).title,'Fixture public');
 assert.equal(c.categoriesFor([...normalized,...orig]).length,9);
 assert.equal(c.search([...normalized,...orig],'New Category','').length,1);
 // The same method returns an empty list after a simulated unpublication.
 assert.equal((await c.loadPublished(async()=>[])).length,0);
 await assert.rejects(()=>c.loadPublished(async()=>{throw Error('offline')}));
 const read=name=>fs.readFileSync(path.join(root,name),'utf8');
 assert.match(read('index.html'),/public-resource-catalog\.js[^>]*><\/script><script src="library\.js/);
 assert.match(read('resource-library.html'),/public-resource-catalog\.js/);
 assert.match(read('library.js'),/catalog\.loadPublished\(path=>api\.req\(path,'GET',undefined,true\)\)/);
 assert.match(read('resource-library-page.js'),/catalog\.loadPublished\(publicGet\)/);
 assert.ok(!/Authorization|access_token|service_role|localStorage|cfAccount/.test(read('resource-library-page.js')));
 assert.ok(read('resource-library-page.js').includes("credentials:'omit'"));
 assert.ok(read('sw.js').includes("'public-resource-catalog.js?v=shared-library-preview-1'"));
 for(const file of ['resource-library-page.js','public-resource-catalog.js','library.js','sw.js'])new vm.Script(read(file),{filename:file});
 console.log('PASS: shared 19 original resources, 8 categories, search and latest, anonymous query, defense-in-depth filters, publish/unpublish and dynamic category fixtures, common script and cache wiring, no account session in standalone, syntax.');
})().catch(e=>{console.error(e);process.exitCode=1});
