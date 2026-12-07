const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require(process.env.LINKEDOM_MODULE||'linkedom');
const {window:dom,document}=parseHTML('<html><body><section id="prayer-requests"></section></body></html>');
dom.HTMLElement.prototype.scrollIntoView=function(){};
Object.defineProperty(dom.HTMLSelectElement.prototype,'value',{get(){return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value},set(v){for(const o of this.querySelectorAll('option'))o.toggleAttribute('selected',o.value===v)}});
class FormData{constructor(f){this.v=[...f.querySelectorAll('[name]')].map(e=>[e.name,e.value])}get(k){return this.v.find(x=>x[0]===k)?.[1]}[Symbol.iterator](){return this.v[Symbol.iterator]()}}
let profile={id:'member',approved:true,role:'member'},handlers={},calls=[],rows=[],error=false;
const api={get profile(){return profile},get signedIn(){return !!profile},checking:false,req:async(path,method,body)=>{calls.push({path,method,body});if(error)throw Error('Save unavailable');return method==='POST'?{review_status:'pending'}:{requests:rows,groups:[{id:'group',kind:'connect_group',name:'Test Group'}],total:rows.length,page:1}}};
const window={cfAccount:api,addEventListener:(n,f)=>handlers[n]=f,dispatchEvent(){}};
vm.runInNewContext(fs.readFileSync('prayer.js','utf8'),{window,document,FormData,URLSearchParams,CustomEvent:dom.CustomEvent,crypto:{randomUUID:()=> 'new-id'},confirm:()=>true,console});
const tick=()=>new Promise(r=>setImmediate(r)),button=t=>[...document.querySelectorAll('button')].find(b=>b.textContent===t);
(async()=>{
window.cfPrayer.render();await tick();assert.ok(!button('Review fellowship requests'));button('New prayer request').onclick();let form=document.querySelector('#prayer-form');assert.equal(form.querySelector('[name=audience]').value,'administrators');assert.match(form.textContent,/Only you and Crossroads administrators/);
form.querySelector('[name=title]').value='Test';form.querySelector('[name=body]').value='Prayer';form.querySelector('[name=audience]').value='group';form.querySelector('[name=audience]').onchange();form=document.querySelector('#prayer-form');form.querySelector('[name=group_key]').value='connect_group:group';form.querySelector('[name=group_key]').onchange();assert.match(form.textContent,/Test Group, including/);
form.querySelector('[name=audience]').value='fellowship';form.querySelector('[name=audience]').onchange();form=document.querySelector('#prayer-form');assert.match(form.textContent,/Edits require another review/);form.onsubmit({preventDefault(){}});await tick();assert.equal(calls.find(x=>x.method==='POST').body.payload.audience,'fellowship');assert.match(document.body.textContent,/Submitted for administrator review/);
rows=[{id:'r',author_id:'member',title:'<img src=x>',body:'<script>bad</script>',audience:'fellowship',review_status:'declined',state:'open',revision:2,feedback:'Please clarify',created_at:'2026-12-07',audience_label:'All approved registered users'}];button('Refresh requests').onclick();await tick();assert.equal(document.querySelector('img'),null);assert.match(document.body.textContent,/Please clarify/);button('Edit request').onclick();
profile=null;handlers['cf:access']();assert.equal(document.querySelector('#prayer-form'),null);assert.ok(!document.body.textContent.includes('Please clarify'));
profile={id:'admin',approved:true,role:'admin'};rows=[];handlers['cf:access']();await tick();assert.ok(button('Review fellowship requests'));button('Review fellowship requests').onclick();await tick();assert.match(calls.at(-1).path,/view_name=review/);
console.log('PASS prayer form private default, explicit group audience, fellowship review submission, safe rendering, feedback, signout clearing and admin review navigation.');
})().catch(e=>{console.error(e);process.exitCode=1});
