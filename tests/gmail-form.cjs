// Isolated DOM test: no Gmail credentials and no network requests.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {parseHTML}=require(process.env.LINKEDOM_MODULE||'linkedom');
const {window:dom,document}=parseHTML('<html><body><section id="push-settings"></section></body></html>');
Object.defineProperty(dom.HTMLElement.prototype,'elements',{get(){return Object.fromEntries([...this.querySelectorAll('[name]')].map(el=>[el.name,el]))}});
Object.defineProperty(dom.HTMLSelectElement.prototype,'value',{get(){return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value},set(value){for(const el of this.querySelectorAll('option')){if(el.value===value)el.setAttribute('selected','');else el.removeAttribute('selected')}}});
let profile={id:'admin-a',approved:true,role:'admin'},calls=[],fail=false,save=true;
let epoch=0,loadRequest=null;let cfg={ready:true,email_ready:false};const timers=new Map();let timerId=0;
const api={get profile(){return profile},get epoch(){return epoch},req:async()=>loadRequest?loadRequest():cfg,pushRequest:async(action,token,settings)=>{calls.push({action,settings});if(fail)throw Error('Gmail did not authorize the connection.');if(save)cfg={ready:true,email_ready:true,email_provider:'gmail',email_sender:'indianapastors@gmail.com'}}};
const window={cfAccount:api,isSecureContext:false};
vm.runInNewContext(fs.readFileSync('push.js','utf8'),{window,document,navigator:{},localStorage:{getItem(){return null},setItem(){throw Error('Credentials must never enter storage')}},setTimeout(fn){const id=++timerId;timers.set(id,fn);return id},clearTimeout(id){timers.delete(id)},console});
const ui=window.cfPush,field=()=>document.querySelector('[name=app_password]'),feedback=()=>document.querySelector('[data-email-feedback]')?.textContent;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function render(){ui.render();await tick()}
function enter(value){field().value=value;field().oninput()}
function submit(){document.querySelector('#email-connection').onsubmit({preventDefault(){}})}
(async()=>{
 await render();enter('fixture draft');await render();assert.equal(field().value,'fixture draft','ordinary settings refresh preserves entry');
 document.getElementById('push-settings').remove();document.body.innerHTML='<section id="push-settings"></section>';await render();assert.equal(field().value,'fixture draft','account access rebuild preserves own short-lived entry');
 submit();assert.equal(calls.length,0);assert.match(feedback(),/16-character/);assert.equal(field().value,'fixture draft','invalid value stays editable');
 enter('abcd efgh ijkl mnop');fail=true;submit();await tick();assert.equal(calls.length,1);assert.equal(calls[0].settings.app_password,'abcdefghijklmnop');assert.match(feedback(),/did not authorize/);assert.equal(field().value,'abcdefghijklmnop','rejected password stays available for correction');
 fail=false;save=false;submit();await tick();assert.match(feedback(),/not saved/,'no false connected confirmation');
 save=true;submit();await tick();assert.match(feedback(),/Gmail delivery connected/);assert.equal(field().value,'','successful save clears draft');
 enter('abcdefghijklmnop');await ui.beforeSignOut();await render();assert.equal(field().value,'','sign out clears draft');
 enter('abcdefghijklmnop');profile={...profile,id:'admin-b'};await render();assert.equal(field().value,'','account switch cannot inherit credential');
 enter('abcdefghijklmnop');for(const fn of [...timers.values()])fn();assert.equal(field().value,'','draft expires after two minutes');
 enter('abcdefghijklmnop');profile={...profile,role:'member'};await render();assert.equal(field(),null,'loss of administrator access removes credential form');profile={...profile,role:'admin'};await render();assert.equal(field().value,'');
 let rejectLoad;loadRequest=()=>new Promise((resolve,reject)=>{rejectLoad=reject});ui.render();epoch++;rejectLoad(Error('Your account changed. Please retry.'));await tick();assert.ok(!document.body.textContent.includes('Your account changed. Please retry.'));
 loadRequest=async()=>{throw Error('Notification settings unavailable')};await render();assert.match(document.body.textContent,/Notification settings unavailable/);loadRequest=null;await render();assert.ok(!document.body.textContent.includes('Notification settings unavailable'));assert.equal(document.querySelector('#notification-preferences button').hasAttribute('disabled'),false);
 console.log('PASS Gmail form: refresh survival, inline validation, connection errors, saved-state verification, success/sign-out/account-switch/access-loss/expiry clearing; no network or real credentials.');
})().catch(e=>{console.error(e);process.exitCode=1});
