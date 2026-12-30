/* Local, isolated browser fixtures. Neither test mutates or contacts production. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'), project='cwpwvintxemnquiemnqw';
const row=(n,title,category,ext='pdf')=>({id:'aaaaaaaa-aaaa-4aaa-8aaa-'+String(n).padStart(12,'0'),title,author_name:'Fixture Author',author_church:'Fixture Church',summary:'Test published resource.',document_path:'11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/manuscript.'+ext,document_name:'fixture.'+ext,document_mime:ext==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',published_at:'2026-12-30T00:00:00.000Z',resource_categories:{name:category}});
let data=[row(1,'Fixture New Deacons','Leadership'),row(2,'Fixture Word Article','Evangelism','docx'),{...row(3,'Crossroads Constitution Changes 2027','Church Administration'),id:'d29a6478-db53-4bea-8167-ce1b403723b0'}, {...row(4,'Invalid Document','Leadership'),document_path:'untrusted/path'}];
let fail=false,filesAvailable=true,requests=[],errors=[];
const server=http.createServer((req,res)=>{let file=new URL(req.url,'http://localhost').pathname;if(file==='/')file='/index.html';const local=path.resolve(root,'.'+file);if(!local.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(local,(error,bytes)=>{if(error){res.writeHead(404).end();return}res.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.pdf':'application/pdf','.mjs':'text/javascript'}[path.extname(local)]||'application/octet-stream');res.end(bytes)})});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true});
 await ctx.route('https://'+project+'.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url());requests.push({path:url.pathname,method:req.method(),authorization:req.headers().authorization});
  assert.equal(req.method(),'GET');assert.ok(!req.headers().authorization,'public request must not carry session');
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
  if(url.pathname==='/rest/v1/resources'){assert.equal(url.searchParams.get('status'),'eq.published');assert.equal(url.searchParams.get('source_submission_id'),'not.is.null');return route.fulfill({status:fail?503:200,contentType:'application/json',headers:cors,body:JSON.stringify(fail?{}:data)})}
  if(url.pathname.startsWith('/storage/v1/object/authenticated/submitted-manuscripts/'))return route.fulfill({status:filesAvailable?200:403,headers:cors,contentType:'application/octet-stream',body:filesAvailable?'fixture file':'unavailable'});
  return route.fulfill({status:200,headers:cors,contentType:'application/json',body:'[]'});
 });
 const website=await ctx.newPage();website.on('pageerror',e=>errors.push(e.message));
 await website.goto(origin+'/resource-library.html');
 await website.getByText('Library up to date',{exact:false}).waitFor();
 assert.equal(await website.locator('.category').count(),8);assert.equal(await website.locator('#results .card').count(),21);
 assert.equal(await website.getByText('Crossroads Constitution Changes 2027',{exact:true}).count(),0);
 assert.equal(await website.getByText('Invalid Document',{exact:true}).count(),0);
 assert.equal(await website.locator('#featured-card h3').textContent(),'Fixture New Deacons');
 // Search, category, clear, and desktop/mobile sizing.
 await website.getByRole('searchbox').fill('CF-003');assert.equal(await website.locator('#results .card').count(),1);assert.equal(await website.locator('#results h3').textContent(),'Six Marks of a Healthy Church');
 await website.getByRole('button',{name:'Clear filters'}).click();
 await website.getByRole('button',{name:/^Leadership,/}).click();assert.equal(await website.locator('#results .card').count(),5);
 assert.ok(await website.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no mobile horizontal overflow');
 await website.setViewportSize({width:1280,height:800});
 assert.ok(await website.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no desktop horizontal overflow');
 await website.getByRole('button',{name:'Clear filters'}).click();
 // Downloads use existing anonymous storage path, not account session or permanent URLs.
 await website.getByRole('searchbox').fill('Fixture Word Article');
 let downloadWait=website.waitForEvent('download');await website.getByRole('button',{name:'Download Word'}).click();assert.equal((await downloadWait).suggestedFilename(),'fixture.docx');
 await website.getByRole('searchbox').fill('Fixture New Deacons');
 downloadWait=website.waitForEvent('download');await website.getByRole('button',{name:'Download PDF'}).click();assert.equal((await downloadWait).suggestedFilename(),'fixture.pdf');
 filesAvailable=false;await website.getByRole('button',{name:'Download PDF'}).click();await website.getByText('This article is unavailable.',{exact:false}).waitFor();
 // Publishing/unpublishing fixture changes appear upon refresh without two edits.
 data=data.filter(r=>r.title!=='Fixture New Deacons');await website.getByRole('button',{name:/Refresh library/}).click();
 await website.getByText('Library up to date',{exact:false}).waitFor();assert.equal(await website.locator('#results .card').count(),0);
 await website.getByRole('button',{name:'Clear filters'}).click();assert.equal(await website.locator('#results .card').count(),20);
 data.unshift(row(5,'Fixture Newly Published','New Test Category'));
 await website.getByRole('button',{name:/Refresh library/}).click();
 await website.getByText('Library up to date',{exact:false}).waitFor();assert.equal(await website.locator('#results .card').count(),21);assert.equal(await website.locator('.category').count(),9);
 // App and website consume the same catalog and anonymous query.
 const app=await ctx.newPage();app.on('pageerror',e=>errors.push(e.message));
 await app.goto(origin+'/#resources');await app.getByRole('heading',{name:'Fixture Newly Published'}).waitFor();
 assert.deepEqual(await app.locator('[data-category]').evaluateAll(xs=>xs.map(x=>x.dataset.category)),await website.locator('[data-category]').evaluateAll(xs=>xs.map(x=>x.dataset.category)));
 await app.locator('#search').fill('CF-003');assert.equal(await app.locator('#list h3').textContent(),'Six Marks of a Healthy Church');
 assert.equal(await app.getByText('Crossroads Constitution Changes 2027',{exact:true}).count(),0);
 // Connection failure shows originals and accurate status, not stale public submissions.
 fail=true;await website.getByRole('button',{name:/Refresh library/}).click();await website.getByText('New articles are temporarily unavailable.',{exact:false}).waitFor();
 assert.equal(await website.locator('#results .card').count(),19);
 assert.deepEqual(errors,[]);
 console.log('PASS: 8 initial categories, live-query parity, search, category filters, desktop/mobile overflow, anonymous PDF/Word downloads, protected-record exclusion, simulated publish/unpublish, new category, connection failure, and no session on public reads.');
 console.log('All data and publication changes were fixtures; no production changes.');
 await ctx.close();
 }finally{await browser.close();server.close()}
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
