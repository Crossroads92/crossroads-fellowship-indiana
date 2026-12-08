// No network or real account changes; exercises the recovery UI and Auth boundaries.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {parseHTML}=require(process.env.LINKEDOM_MODULE||'linkedom');
const SOURCE=fs.readFileSync('account.js','utf8'),KEY='cf-password-recovery';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function fixture({marker=null,hash='',saved=null}={}){
 const {window:dom,document}=parseHTML('<html><body><section id="account"></section></body></html>');
 Object.defineProperty(dom.HTMLSelectElement.prototype,'value',{configurable:true,get(){return this.querySelector('option[selected]')?.value||this.querySelector('option')?.value},set(value){for(const o of this.querySelectorAll('option'))o.toggleAttribute('selected',o.value===value)}});
 const store=new Map(marker?[[KEY,JSON.stringify(marker)]]:[]),calls=[],events=[],intervals=[];
 let current=saved,listener,failReset=false,failUpdate=false,invalidUser=false,time=Date.now();
 const local=new Map();const storage=map=>({getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
 class FormData{constructor(form){this.values=[...form.querySelectorAll('input,select')].filter(el=>el.name&&(el.type!=='checkbox'||el.checked)).map(el=>[el.name,el.value])}get(name){return this.values.find(v=>v[0]===name)?.[1]||null}[Symbol.iterator](){return this.values[Symbol.iterator]()}}
 const profile={id:'member-a',role:'member',approved:true,full_name:'Member',church_name:'Church',phone:'3175550100',ministry_role:'Church Member'};
 const auth={signUp:async body=>{calls.push({kind:'signup',body});return {data:{session:null},error:null}},getSession:async()=>({data:{session:current},error:null}),getUser:async()=>({data:{user:invalidUser?null:current?.user},error:invalidUser?Error('expired'):null}),onAuthStateChange:cb=>{listener=cb},
  resetPasswordForEmail:async(email,options)=>{calls.push({kind:'request',email,options});return {error:failReset?Object.assign(Error('slow down'),{status:429}):null}},
  updateUser:async body=>{calls.push({kind:'update',body});return {data:{user:current?.user},error:failUpdate?Error('Use a different password.'):null}},
  signOut:async options=>{calls.push({kind:'signout',options});current=null;listener('SIGNED_OUT',null);return {error:null}},startAutoRefresh:async()=>{},stopAutoRefresh:async()=>{}};
 const client={auth,from(){return {select(){return this},eq(){return this},maybeSingle:async()=>({data:{...profile,id:current?.user.id},error:null})}}};
 const window={supabase:{createClient:()=>client},addEventListener(){},dispatchEvent:e=>events.push(e.detail),cfPush:{render(){},beforeSignOut:async()=>{}}};
 const location=new URL('http://127.0.0.1:8765/'+hash),history={replaceState(a,b,url){location.href=new URL(url,location).href}};
 const context={window,document,location,history,FormData,URL,URLSearchParams,CustomEvent:dom.CustomEvent,sessionStorage:storage(store),localStorage:storage(local),Map,AbortController,fetch:()=>{throw Error('Network not allowed')},Date:class extends Date{static now(){return time}},setTimeout:fn=>setImmediate(fn),clearTimeout:clearImmediate,setInterval:fn=>intervals.push(fn),console};
 vm.runInNewContext(SOURCE,context);await tick();await tick();window.cfAccount.render();
 return {api:window.cfAccount,document,calls,store,events,intervals,emit:async(event,next)=>{current=next;listener(event,next);await tick();await tick()},setFailReset:()=>failReset=true,setFailUpdate:()=>failUpdate=true,setInvalidUser:()=>invalidUser=true,expire:()=>time+=3600001};
}

(async()=>{
 const f=await fixture();let form=f.document.querySelector('#auth-form');form.reset=()=>{};f.document.querySelector('#switch-auth').onclick();
 assert.equal(f.document.querySelectorAll('.ministry-role-options input[type=checkbox]').length,15);assert.equal(f.document.querySelector('[value="Pastor"]'),null);assert.ok([...f.document.querySelectorAll('.ministry-role-options input')].every(e=>!e.checked));
 for(const [name,value] of Object.entries({email:'new@example.test',password:'fixture-only-password',full_name:'Beta Tester',phone:'3175550100',church_name:'Example Church'}))f.document.querySelector('[name='+name+']').value=value;
 for(const input of f.document.querySelectorAll('.ministry-role-options input'))if(['Elder',"Pastor's Wife"].includes(input.value))input.checked=true;
 await f.api.refresh();assert.equal(f.document.querySelector('[name=password]').value,'fixture-only-password');assert.equal(f.document.querySelector('[value="Elder"]').checked,true);assert.equal(f.document.querySelector('[value="Church Member"]').checked,false);
 form=f.document.querySelector('#auth-form');form.onsubmit({target:form,preventDefault(){}});await tick();await tick();const signup=f.calls.find(c=>c.kind==='signup');assert.equal(signup.body.options.emailRedirectTo,'https://crossroads-fellowship-indiana.vercel.app/');assert.deepEqual([...signup.body.options.data.cf_signup_profile.ministry_roles],['Elder',"Pastor's Wife"]);assert.equal(signup.body.options.data.cf_signup_profile.role,undefined);assert.match(f.document.body.textContent,/Email verification activates your account automatically/);assert.doesNotMatch(f.document.body.textContent,/Crossroads approval is required/);
 await assert.rejects(f.api.signUp('bad@example.test','fixture-only-password',{full_name:'Name',phone:'3175550100',church_name:'Example Church',ministry_roles:[]}));
 console.log('PASS multi-role registration: 15 specific classifications, unchecked choices, selections/password retained during refresh, safe signup metadata, no empty roles and automatic-activation instructions.');
})().catch(e=>{console.error(e);process.exit(1)});
