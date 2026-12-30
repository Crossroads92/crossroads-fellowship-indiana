/* Verify the released app shell and new local font assets survive network loss in Chromium. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.pdf':'application/pdf','.woff2':'font/woff2','.mjs':'text/javascript','.json':'application/json'};
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(data)})});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'});
 await ctx.route('https://cwpwvintxemnquiemnqw.supabase.co/**',r=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'[]'}));
 const page=await ctx.newPage();await page.goto(origin);
 // App registers automatically on HTTPS only; localhost is a secure context, so register the unchanged worker explicitly for this fixture.
 await page.evaluate(()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}));
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,{},{timeout:25000});
 const assets=await page.evaluate(async()=>{const names=await caches.keys(),cache=await caches.open(names.find(n=>n==='cf-40-beta1-build31-brand1'));return (await cache.keys()).map(x=>new URL(x.url).pathname+new URL(x.url).search)});
 for(const needed of ['/brand.css?v=4.0-beta1-b31','/brand-fonts/fonts.css?v=4.0-beta1-b31','/brand-fonts/anton-latin.woff2','/brand-fonts/inter-latin.woff2','/cf-001.pdf','/cf-015.pdf','/app.js?v=4.0-beta1-b31','/account.js?v=4.0-beta1-b31'])assert.ok(assets.includes(needed),needed);
 assert.ok(!assets.some(x=>/\/rest\/v1|\/auth\/v1|submitted-manuscripts/.test(x)));
 await ctx.unroute('https://cwpwvintxemnquiemnqw.supabase.co/**');await ctx.setOffline(true);await page.reload();await page.getByRole('heading',{name:'So no church labors alone.'}).waitFor();
 assert.equal(await page.locator('.hero').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(254, 232, 195)');
 await page.evaluate(()=>document.fonts.ready);assert.ok(await page.evaluate(()=>document.fonts.check('400 32px Anton')));
 await page.locator('#nav').getByRole('button',{name:'Resources',exact:true}).click();
 await page.getByText('Newly published articles could not load.',{exact:false}).waitFor({timeout:20000});
 await page.locator('#resource-category-5').click();await page.getByRole('heading',{name:'It Just Needs a Spark'}).waitFor();
 const offlinePDF=await page.evaluate(async()=>{let r=await fetch('cf-001.pdf');return r.ok&&(await r.arrayBuffer()).byteLength>1000});assert.ok(offlinePDF);
 console.log('PASS: Build 31 installed cache, local fonts and PDF assets, no private/auth API caching, offline reload and original library fallback.');
 await ctx.close();
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
