const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../share.js'),'utf8');
const publicURL='https://crossroads-fellowship-indiana.vercel.app/';
function fixture(navigator){
 const nodes=Object.fromEntries(['share-app','share-app-dialog','share-app-link','share-app-status','copy-app-link','close-app-share','native-app-share'].map(id=>[id,{disabled:false,open:false,textContent:'',value:'',showModal(){this.open=true},close(){this.open=false},focus(){this.focused=true},select(){this.selected=true},setSelectionRange(start,end){this.range=[start,end]}}]));
 vm.runInNewContext(source,{navigator,document:{getElementById:id=>nodes[id]},location:{href:'https://example.test/#access_token=private-reset-token'}});
 return nodes;
}
(async()=>{
 let payload;let n=fixture({share:async data=>{payload=data}});
 n['share-app'].onclick();await n['native-app-share'].onclick();assert.equal(payload.url,publicURL);assert.ok(!JSON.stringify(payload).includes('private-reset-token'));assert.equal(n['share-app-dialog'].open,false);assert.equal(n['share-app'].disabled,false);
 n=fixture({share:async()=>{throw Object.assign(Error('Canceled'),{name:'AbortError'})}});n['share-app'].onclick();await n['native-app-share'].onclick();assert.equal(n['share-app-dialog'].open,true);assert.equal(n['native-app-share'].disabled,false);
 let copied;n=fixture({clipboard:{writeText:async text=>{copied=text}}});await n['share-app'].onclick();assert.equal(n['share-app-dialog'].open,true);await n['copy-app-link'].onclick();assert.equal(copied,publicURL);assert.match(n['share-app-status'].textContent,/Link copied/);n['close-app-share'].onclick();assert.equal(n['share-app-dialog'].open,false);
 n=fixture({share:async()=>{throw Object.assign(Error('Blocked'),{name:'NotAllowedError'})},clipboard:{writeText:async()=>{throw Error('Denied')}}});n['share-app'].onclick();await n['native-app-share'].onclick();assert.equal(n['share-app-dialog'].open,true);await n['copy-app-link'].onclick();assert.equal(n['share-app-link'].selected,true);assert.equal(n['copy-app-link'].disabled,false);assert.match(n['share-app-status'].textContent,/Select and copy/);
 console.log('PASS public-link-only sharing, native cancellation, unsupported/blocked sharing fallback, clipboard success and denied-clipboard manual selection.');
})().catch(error=>{console.error(error);process.exitCode=1});
