const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
const css=read('brand.css'),html=read('index.html'),app=read('app.js');
for(const hex of ['#2D3C46','#18232A','#FCA915','#25B084','#0E4333','#9AEAD0','#FEE8C3','#FFF6E7'])assert.ok(css.includes(hex),hex);
assert.match(css,/--cf-body:Inter/);assert.match(css,/--cf-heading:Anton/);
assert.match(html,/brand-fonts\/fonts\.css\?v=4.0-beta1-b31/);assert.match(html,/brand\.css\?v=4.0-beta1-b31/);
assert.match(html,/Build 31/);assert.doesNotMatch(html,/Branding preview/);assert.match(html,/class="app-wordmark" src="horizontal.png"/);assert.match(html,/id="share-app"[^>]*aria-label="Share this app"/);
assert.match(app,/\['Home','Groups','Events','Resources','Account'\]/);assert.match(app,/pathwayTile\('Connect Pastors'/);assert.match(app,/pathwayTile\('Strengthen Churches'/);assert.match(app,/pathwayTile\('Multiply the Church’s Impact'/);
assert.match(app,/data-go="Assessment">Find your next faithful step/);assert.ok(app.includes('pathway.png'));
assert.equal(JSON.parse(read('manifest.json')).background_color,'#FFF6E7');
assert.equal(JSON.parse(read('manifest.json')).theme_color,'#FCA915');
const worker={self:{addEventListener(){}}};vm.runInNewContext(read('sw.js')+';globalThis.assetsList=assets;globalThis.cacheName=CACHE;',worker);
assert.match(worker.cacheName,/build31-brand1$/);assert.ok(worker.assetsList.includes('brand.css?v=4.0-beta1-b31'));assert.ok(worker.assetsList.includes('app.js?v=4.0-beta1-b31'));
for(const font of JSON.parse(read('brand-fonts/sources.json'))){const name='brand-fonts/'+font.file,bytes=fs.readFileSync(path.join(root,name));assert.equal(bytes.subarray(0,4).toString(),'wOF2');assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),font.sha256);assert.ok(worker.assetsList.includes(name),name)}
assert.match(read('brand-fonts/Anton-OFL.txt'),/SIL OPEN FONT LICENSE/i);assert.match(read('brand-fonts/Inter-OFL.txt'),/SIL OPEN FONT LICENSE/i);
for(const file of ['app.js','share.js','library.js','sw.js'])new vm.Script(read(file),{filename:file});
function luminance(hex){const result=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*result[0]+.7152*result[1]+.0722*result[2]}
function ratio(a,b){const [d,l]=[luminance(a),luminance(b)].sort((x,y)=>x-y);return (l+.05)/(d+.05)}
for(const [fg,bg] of [['#2D3C46','#FEE8C3'],['#2D3C46','#FFF6E7'],['#18232A','#FCA915'],['#18232A','#25B084'],['#FFFFFF','#2D3C46'],['#9AEAD0','#2D3C46']])assert.ok(ratio(fg,bg)>=4.5,fg+' on '+bg);
console.log('PASS: exact brand tokens, locally bundled font hashes and licenses, cache, readable color combinations, original wordmark/share, Home pathway and five navigation destinations, code syntax.');
