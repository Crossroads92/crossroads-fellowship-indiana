// No network or real account changes; exercises the recovery UI and Auth boundaries.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {parseHTML}=require(process.env.LINKEDOM_MODULE||'linkedom');
const SOURCE=fs.readFileSync('account.js','utf8'),KEY='cf-password-recovery';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function fixture({marker=null,hash='',saved=null}={}){
 const {window:dom,document}=parseHTML('<html><body><section id="account"></section></body></html>');
 const store=new Map(marker?[[KEY,JSON.stringify(marker)]]:[]),calls=[],events=[],intervals=[];
 let current=saved,listener,failReset=false,failUpdate=false,invalidUser=false,time=Date.now();
 const local=new Map();const storage=map=>({getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
 class FormData{constructor(form){this.values=[...form.querySelectorAll('input,select')].filter(el=>el.name).map(el=>[el.name,el.value])}get(name){return this.values.find(v=>v[0]===name)?.[1]||null}[Symbol.iterator](){return this.values[Symbol.iterator]()}}
 const profile={id:'member-a',role:'member',approved:true,full_name:'Member',church_name:'Church',phone:'3175550100',ministry_role:'Church Member'};
 const auth={getSession:async()=>({data:{session:current},error:null}),getUser:async()=>({data:{user:invalidUser?null:current?.user},error:invalidUser?Error('expired'):null}),onAuthStateChange:cb=>{listener=cb},
  resetPasswordForEmail:async(email,options)=>{calls.push({kind:'request',email,options});return {error:failReset?Object.assign(Error('slow down'),{status:429}):null}},
  updateUser:async body=>{calls.push({kind:'update',body});return {data:{user:current?.user},error:failUpdate?Error('Use a different password.'):null}},
  signOut:async options=>{calls.push({kind:'signout',options});current=null;listener('SIGNED_OUT',null);return {error:null}},startAutoRefresh:async()=>{},stopAutoRefresh:async()=>{}};
 const client={auth,from(){return {select(){return this},eq(){return this},maybeSingle:async()=>({data:{...profile,id:current?.user.id},error:null})}}};
 const window={supabase:{createClient:()=>client},addEventListener(){},dispatchEvent:e=>events.push(e.detail),cfPush:{render(){},beforeSignOut:async()=>{}}};
 const location=new URL('https://crossroads-fellowship-indiana.vercel.app/'+hash),history={replaceState(a,b,url){location.href=new URL(url,location).href}};
 const context={window,document,location,history,FormData,URL,URLSearchParams,CustomEvent:dom.CustomEvent,sessionStorage:storage(store),localStorage:storage(local),Map,AbortController,fetch:()=>{throw Error('Network not allowed')},Date:class extends Date{static now(){return time}},setTimeout:fn=>setImmediate(fn),clearTimeout:clearImmediate,setInterval:fn=>intervals.push(fn),console};
 vm.runInNewContext(SOURCE,context);await tick();await tick();window.cfAccount.render();
 return {api:window.cfAccount,document,calls,store,events,intervals,emit:async(event,next)=>{current=next;listener(event,next);await tick();await tick()},setFailReset:()=>failReset=true,setFailUpdate:()=>failUpdate=true,setInvalidUser:()=>invalidUser=true,expire:()=>time+=3600001};
}
const recoverySession={user:{id:'member-a',email:'member@example.test',email_confirmed_at:'2026-01-01'}};
function fill(f,name,value){f.document.querySelector('[name="'+name+'"]').value=value}
function submit(f,id){const form=f.document.querySelector('#'+id);form.onsubmit({target:form,preventDefault(){}})}
(async()=>{
 let f=await fixture();assert.ok(f.document.querySelector('#forgot-password'));
 fill(f,'email','member@example.test');f.document.querySelector('#forgot-password').onclick();assert.equal(f.document.querySelector('[name=email]').value,'member@example.test');assert.equal(f.document.querySelector('[name=password]'),null);
 submit(f,'auth-form');await tick();assert.equal(f.calls[0].kind,'request');assert.equal(f.calls[0].email,'member@example.test');assert.equal(f.calls[0].options.redirectTo,'https://crossroads-fellowship-indiana.vercel.app/');assert.match(f.document.body.textContent,/If an account exists/);
 f.setFailReset();submit(f,'auth-form');await tick();assert.match(f.document.body.textContent,/wait a minute/);
 f=await fixture({hash:'#type=recovery'});assert.equal(f.document.querySelector('#password-update-form'),null,'URL flag alone cannot enable reset');
 await f.emit('PASSWORD_RECOVERY',recoverySession);assert.ok(f.document.querySelector('#password-update-form'));assert.equal(f.api.profile,null);assert.equal(await f.api.refresh(),null,'recovery session hides private features');assert.ok(f.store.get(KEY));assert.ok(f.events.includes('Account'));
 fill(f,'new_password','new-secret-fixture');fill(f,'confirm_password','different-fixture');submit(f,'password-update-form');await tick();assert.equal(f.calls.filter(c=>c.kind==='update').length,0);assert.match(f.document.body.textContent,/do not match/);
 fill(f,'confirm_password','new-secret-fixture');f.api.render();assert.equal(f.document.querySelector('[name=new_password]').value,'new-secret-fixture','refresh retains own unfinished entry');submit(f,'password-update-form');await tick();await tick();assert.equal(f.calls.find(c=>c.kind==='update').body.password,'new-secret-fixture');assert.equal(f.calls.find(c=>c.kind==='signout').options.scope,'global');assert.equal(f.store.get(KEY),undefined);assert.match(f.document.body.textContent,/Password updated/);assert.equal(f.api.signedIn,false);assert.ok(f.document.querySelector('#forgot-password'));
 f=await fixture({marker:{user:'member-a',until:Date.now()+3600000},saved:recoverySession});await f.emit('INITIAL_SESSION',recoverySession);assert.ok(f.document.querySelector('#password-update-form'),'recovery form survives reload');
 f.expire();f.api.render();assert.equal(f.document.querySelector('#password-update-form'),null);assert.match(f.document.body.textContent,/has expired/);
 f=await fixture();await f.emit('PASSWORD_RECOVERY',recoverySession);fill(f,'new_password','new-secret-fixture');fill(f,'confirm_password','new-secret-fixture');f.setInvalidUser();submit(f,'password-update-form');await tick();assert.equal(f.calls.filter(c=>c.kind==='update').length,0);assert.match(f.document.body.textContent,/no longer valid/);
 f=await fixture();await f.emit('PASSWORD_RECOVERY',recoverySession);await f.emit('SIGNED_IN',{user:{...recoverySession.user,id:'other-user'}});assert.equal(f.store.get(KEY),undefined);assert.equal(f.document.querySelector('#password-update-form'),null,'another account never inherits reset form');
 f=await fixture({hash:'#error=access_denied&error_code=otp_expired'});assert.match(f.document.body.textContent,/invalid or has expired/);assert.match(f.document.body.textContent,/Reset your password/);
 console.log('PASS password recovery: email-only request, fixed return URL, generic response, rate limits, verified recovery callback, no private access, password confirmation, successful update/global sign-out, reload, expiry and account isolation.');
})().catch(e=>{console.error(e);process.exitCode=1});
