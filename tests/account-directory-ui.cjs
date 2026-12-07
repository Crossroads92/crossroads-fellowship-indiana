const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require(process.env.LINKEDOM_MODULE||'linkedom');
const {window:dom,document}=parseHTML('<html><body><section id="accounts-admin"></section></body></html>');
Object.defineProperty(dom.HTMLSelectElement.prototype,'value',{get(){return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value},set(value){for(const o of this.querySelectorAll('option'))o.toggleAttribute('selected',o.value===value)}});
class FormData{constructor(form){this.values=new Map([...form.querySelectorAll('[name]')].filter(e=>e.type!=='checkbox'||e.checked).map(e=>[e.name,e.value]))}get(k){return this.values.get(k)}has(k){return this.values.has(k)}}
let profile={id:'admin',approved:true,role:'admin'},requests=[],handlers={},timers=[],fail=false;
const person={id:'member',full_name:'Alice Example',church_name:'Example Church',ministry_role:'Deacon',email:'alice@example.test',role:'member',approved:true};
const api={get profile(){return profile},get signedIn(){return !!profile},checking:false,churchRoleField:value=>`<label>Church role<select name="ministry_role"><option selected value="${value}">${value}</option><option value="Elder">Elder</option></select></label>`,req:async(path,method='GET',body)=>{requests.push({path,method,body});if(fail)throw Error('Directory unavailable');if(method==='POST')return {ok:true};const p=new URL('https://example.test'+path).searchParams,page=Number(p.get('page_number'));return {accounts:[page===2?{...person,id:'other',full_name:'Zoe Example'}:person],total:26,page,page_size:25,church_roles:['Deacon','Elder']}}};
const window={cfAccount:api,addEventListener:(name,fn)=>handlers[name]=fn,dispatchEvent(){}};
vm.runInNewContext(fs.readFileSync('accounts.js','utf8'),{window,document,URLSearchParams,FormData,CustomEvent:dom.CustomEvent,confirm:()=>true,setTimeout:fn=>{timers.push(fn);return timers.length},clearTimeout:id=>{timers[id-1]=null},console});
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 window.cfAccounts.render();await tick();assert.match(document.body.textContent,/Manage accounts/);assert.match(document.body.textContent,/Alice Example/);assert.equal(document.querySelector('#profile-form'),null);assert.equal(document.querySelector('#push-settings'),null);
 const q=document.querySelector('[name=account_search]');q.value='Alice';q.oninput({target:q});for(const fn of timers.splice(0))if(fn)fn();await tick();assert.match(requests.at(-1).path,/search_text=Alice/);
 let role=document.querySelector('[name=account_church_role]');role.value='Elder';role.onchange({target:role});await tick();assert.match(requests.at(-1).path,/church_role=Elder/);assert.equal(document.querySelector('[name=account_search]').value,'Alice');
 const sort=document.querySelector('[name=account_sort]');sort.value='name_desc';sort.onchange({target:sort});await tick();assert.match(requests.at(-1).path,/sort_order=name_desc/);
 document.querySelector('[data-account-next]').onclick();await tick();assert.match(requests.at(-1).path,/page_number=2/);assert.match(document.body.textContent,/Zoe Example/);
 const form=document.querySelector('[data-account-edit] form');form.querySelector('select').value='Elder';form.onchange();form.onsubmit({preventDefault(){}});await tick();await tick();const mutation=requests.find(r=>r.method==='POST');assert.equal(mutation.body.target_user,'other');assert.equal(mutation.body.new_ministry_role,'Elder');assert.equal(mutation.body.expected_ministry_role,'Deacon');assert.match(document.body.textContent,/Church role saved/);
 document.querySelector('[data-account-clear]').onclick();await tick();assert.equal(document.querySelector('[name=account_search]').value,'');assert.match(requests.at(-1).path,/page_number=1/);
 fail=true;document.querySelector('[data-account-refresh]').onclick();await tick();assert.match(document.body.textContent,/Directory unavailable/);assert.equal(document.querySelector('.account-directory-card'),null);
 profile={id:'member',approved:true,role:'member'};const before=requests.length;handlers['cf:access']();assert.match(document.body.textContent,/approved administrator/);assert.equal(document.querySelector('[name=account_search]'),null);assert.equal(requests.length,before);
 console.log('PASS dedicated admin page, search/filter/sort/paging requests, church-role saves, filter persistence, clear filters, error states and removal of private controls on access loss.');
})().catch(e=>{console.error(e);process.exitCode=1});
