const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),results=[];
function pass(name){results.push({name,status:'PASS'});console.log('PASS '+name)}
(async()=>{
for(const file of ['account.js','app.js','directory.js','groups.js','facilitator.js','sw.js','vendor/supabase-2.120.0.js','tests/behavior.cjs','tests/static.cjs','tests/database.cjs','tests/database-fixture.cjs','tests/facilitator-browser.cjs'])execFileSync(process.execPath,['--check',path.join(root,file)]);
pass('All app, vendor and test JavaScript passes syntax checks');
const lock=JSON.parse(fs.readFileSync(path.join(root,'vendor/supabase.lock.json')));
assert.equal(lock.version,'2.120.0');assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'vendor/supabase-2.120.0.js'))).digest('hex'),lock.bundleSHA256);pass('Pinned Supabase UMD bundle matches recorded SHA-256');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');for(const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)){assert.ok(fs.existsSync(path.join(root,match[1])),match[1])}assert.ok(html.indexOf('vendor/supabase-2.120.0.js')<html.indexOf('src="account.js"'));pass('Every HTML asset exists; pinned SDK loads before account code');
const originals=JSON.parse(fs.readFileSync(path.join(root,'tests/source-assets.json')));for(const [file,hash] of Object.entries(originals))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),hash,file);pass('Official images, original PDF and church directory are byte-for-byte unchanged from Build 1');
const events={},opened=[],deleted=[],cached=[],network=[],scope='https://preview.test/app/';
const caches={open:async key=>{opened.push(key);return {addAll:async assets=>{for(const asset of assets){const p=asset==='./'?'index.html':asset;assert.ok(fs.existsSync(path.join(root,p)),p)}cached.push(...assets)},put:async()=>{}}},keys:async()=>['cf-40-alpha2','cf-40-alpha2-build3','unrelated-cache'],delete:async key=>{deleted.push(key)},match:async()=>({offline:true})};
let claimed=false,skipped=false;
const context={URL,Response,caches,fetch:async req=>{network.push(req.url);return {ok:true,clone(){return this}}},self:{location:{origin:'https://preview.test'},registration:{scope},clients:{claim:async()=>{claimed=true}},skipWaiting:async()=>{skipped=true},addEventListener:(name,fn)=>events[name]=fn}};
vm.runInNewContext(fs.readFileSync(path.join(root,'sw.js'),'utf8'),context);
let pending;events.install({waitUntil:p=>pending=p});await pending;assert.ok(skipped);assert.ok(cached.includes('vendor/supabase-2.120.0.js'));assert.ok(cached.includes('pathway-booklet.pdf'));pass('Service worker precaches every required app asset including SDK and PDF');
events.activate({waitUntil:p=>pending=p});await pending;assert.deepEqual(deleted,['cf-40-alpha2']);assert.ok(claimed);pass('Build 3 cache removes old Crossroads cache and preserves unrelated caches');
for(const request of [{method:'GET',url:'https://cwpwvintxemnquiemnqw.supabase.co/auth/v1/user'},{method:'GET',url:'https://cwpwvintxemnquiemnqw.supabase.co/rest/v1/profiles'},{method:'POST',url:scope+'index.html'},{method:'GET',url:scope+'?code=verification'},{method:'GET',url:scope+'index.html?access_token=secret'}]){let intercepted=false;events.fetch({request,respondWith:()=>intercepted=true,waitUntil:()=>{}});assert.equal(intercepted,false)}pass('Service worker never intercepts account/API traffic or verification query URLs');
let response;events.fetch({request:{method:'GET',url:scope+'account.js'},respondWith:p=>response=p,waitUntil:p=>pending=p});await response;await pending;assert.ok(network.includes(scope+'account.js'));pass('App shell uses network-first fetching');
context.fetch=async()=>{throw Error('Offline')};events.fetch({request:{method:'GET',url:scope+'account.js'},respondWith:p=>response=p,waitUntil:()=>{}});assert.deepEqual(await response,{offline:true});pass('Static app shell falls back to cache offline');
fs.writeFileSync(path.join(root,'tests/static-results.json'),JSON.stringify({runAt:new Date().toISOString(),results},null,2)+'\n');
})().catch(error=>{console.error(error);process.exitCode=1});
