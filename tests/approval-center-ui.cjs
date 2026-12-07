const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require(process.env.LINKEDOM_MODULE||'linkedom');const {window:dom,document}=parseHTML('<html><body><section id="approval-center"></section></body></html>');
Object.defineProperty(dom.HTMLSelectElement.prototype,'value',{get(){return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value},set(v){for(const o of this.querySelectorAll('option'))o.toggleAttribute('selected',o.value===v)}});
let profile={id:'admin',approved:true,role:'admin'},handlers={},calls=[],fail=false;
const item=(kind,n,blocked='')=>({kind,id:String(n),group_id:null,label:kind,person:'Person '+n,church:'Church',detail:'Title '+n,requested_at:'2026-12-07',token:'snapshot'+n,blocked,extra:{body:'<script>bad</script>',description:'Article description',revision:1}});
let rows=[item('account',1),item('article',2),item('prayer',3),item('connect',4,'Confirm eligibility')];
const api={get profile(){return profile},get signedIn(){return !!profile},checking:false,req:async(path,method,body)=>{calls.push({path,method,body});if(fail)throw Error('Offline');if(method==='POST'){const result={approved:body.items.length,results:body.items.map(r=>({...r,ok:true}))};rows=rows.filter(r=>!body.items.some(b=>b.id===r.id));return result}return {items:rows}}};
const window={cfAccount:api,addEventListener:(n,f)=>handlers[n]=f,dispatchEvent(){}};
vm.runInNewContext(fs.readFileSync('approvals.js','utf8'),{window,document,CustomEvent:dom.CustomEvent,confirm:()=>true,console});
const tick=()=>new Promise(r=>setImmediate(r)),button=t=>[...document.querySelectorAll('button')].find(b=>b.textContent===t);
(async()=>{
window.cfApprovals.render();await tick();assert.ok(button('Approve all (3)'));assert.equal(document.querySelector('script'),null);assert.match(document.body.textContent,/Confirm eligibility/);
const type=document.querySelector('[name=approval_type]');type.value='article';type.onchange();assert.ok(button('Approve all matching (1)'));const field=document.querySelector('[data-feedback]');field.value='Reviewed';field.oninput();button('Approve all matching (1)').onclick();assert.match(document.body.textContent,/Review bulk approval/);assert.equal(calls.filter(c=>c.method==='POST').length,0);button('Cancel').onclick();assert.equal(calls.filter(c=>c.method==='POST').length,0);
button('Approve article').onclick();await tick();assert.equal(calls.find(c=>c.method==='POST').body.items[0].feedback,'Reviewed');assert.match(document.body.textContent,/1 item approved/);
let select=document.querySelector('[name=approval_type]');select.value='all';select.onchange();button('Approve all (2)').onclick();rows.push(item('article',5));button('Confirm 2 approvals').onclick();await tick();assert.equal(calls.filter(c=>c.method==='POST').at(-1).body.items.length,2);assert.match(document.body.textContent,/Title 5/);
fail=true;button('Refresh approvals').onclick();await tick();assert.match(document.body.textContent,/Offline/);assert.equal(document.querySelector('.approval-card'),null);assert.ok(!document.body.textContent.includes('You’re caught up.'));
profile={id:'member',approved:true,role:'member'};handlers['cf:access']();assert.match(document.body.textContent,/approved administrator/);assert.equal(document.querySelector('[data-approval-all]'),null);
console.log('PASS approval center UI: type filters, safe text, blocked eligibility, individual feedback, bulk preview/cancel and exact snapshot, failure handling and access loss.');
})().catch(e=>{console.error(e);process.exitCode=1});
