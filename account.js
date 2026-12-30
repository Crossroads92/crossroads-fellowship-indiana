/* Build 4 retains Build 2 account reliability. Authorization uses server-validated profiles, never user metadata. */
window.cfAccount = (() => {
'use strict';
const base='https://cwpwvintxemnquiemnqw.supabase.co', key='sb_publishable_SFUz6g6RzJJOcHGt8tSloQ_GuXWvo9n';
const columns='id,full_name,church_name,ministry_role,ministry_roles,account_suspended,phone,role,approved,connect_group_access,sweet_savvy_access,message_email_opt_in,message_push_opt_in', PERIOD=30000, TIMEOUT=12000;
let session=null, profile=null, checking=true, busy=false, mode='login', epoch=0, checkedAt=0, pending=null, pendingEpoch=-1, message='', storageWarning='', locallySignedOut=false, storageFailed=false, accessError='';
const RECOVERY_KEY='cf-password-recovery',RECOVERY_URL='https://crossroads-fellowship-indiana.vercel.app/';
let recoveryUser=null,recoveryUntil=0;
try{const saved=JSON.parse(sessionStorage.getItem(RECOVERY_KEY)||'null');if(saved?.user&&saved.until>Date.now()){recoveryUser=saved.user;recoveryUntil=saved.until}}catch{}
const callbackParams=new URLSearchParams(location.hash.slice(1));
const resetLinkError=callbackParams.has('error')||callbackParams.has('error_code');
function clearRecovery(){recoveryUser=null;recoveryUntil=0;try{sessionStorage.removeItem(RECOVERY_KEY)}catch{}}
function recoveryActive(){return !!recoveryUser&&session?.user?.id===recoveryUser}
function openAccount(){if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',openAccount,{once:true});return}window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Account'}))}
const drafts=new Map(), memory=new Map(), root=()=>document.getElementById('account');
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ministryRoles=["Lead/Senior Pastor", "Associate/Assistant Pastor", "Youth/Student Pastor", "Worship Pastor", "Executive Pastor", "Interim/Transitional Pastor", "Retired Pastor", "Other Pastor", "Pastoral Resident or Intern", "Elder", "Pastor's Wife", "Deacon", "Missionary", "Church Staff", "Other Ministry Leader", "Church Member"];
const selectedRoles=value=>Array.isArray(value)?value:typeof value==='string'&&value?[value]:[];
const formRoles=value=>Object.keys(value||{}).some(k=>k.startsWith('ministry_choice_'))?Object.entries(value).filter(([k])=>k.startsWith('ministry_choice_')).map(([,v])=>v):selectedRoles(value?.ministry_roles??value?.ministry_role);
const fields=value=>({...Object.fromEntries(['full_name','church_name','phone'].map(k=>[k,String(value?.[k]??'').trim().slice(0,k==='phone'?40:200)])),ministry_roles:formRoles(value)});
const roleEditorState=new Set();let roleEditorId=0;
const pastoralRoles=new Set([...ministryRoles.slice(0,ministryRoles.indexOf('Elder')+1),'Pastor']);
function roleChangeWarning(person,roles,subject='your'){
 if(!person?.approved||person.role==='admin')return '';
 const lost=[];if(person.connect_group_access&&!roles.some(r=>pastoralRoles.has(r)))lost.push('Connect Groups');
 if(person.sweet_savvy_access&&!roles.includes("Pastor's Wife"))lost.push('Sweet & Savvy');
 return lost.length?`Changing these roles will remove ${subject} access to ${lost.join(' and ')}, including groups already joined there.`:'';
}
const roleSelect=(value,collapsed=true,open=false)=>{const chosen=selectedRoles(value),id='ministry-roles-'+(++roleEditorId);return `<div class="ministry-picker">${collapsed?`<p class="muted" data-role-summary>Ministry roles: ${safe(chosen.join(', ')||'Not selected')}</p><button type="button" class="back" data-ministry-toggle aria-expanded="${open}" aria-controls="${id}">${open?'Close ministry roles':'Edit ministry roles'}</button>`:''}<fieldset id="${id}" class="ministry-role-options" ${collapsed&&!open?'hidden':''}><legend>Ministry roles</legend><p>Select all that apply.</p>${[...ministryRoles,...(chosen.includes('Pastor')?['Pastor']:[])].map((role,i)=>`<label><input type="checkbox" name="ministry_choice_${i}" value="${safe(role)}" ${chosen.includes(role)?'checked':''}> ${safe(role)}${role==='Pastor'?' (existing classification — please choose a specific role)':''}</label>`).join('')}</fieldset><p class="note" data-role-warning role="status" hidden></p></div>`};
function closeRoleEditor(key=session?.user?.id){
 roleEditorState.delete(key);
 const form=root()?.querySelector('#profile-form');if(!form||form.dataset.user!==key)return;
 const fieldset=form.querySelector('.ministry-role-options'),button=form.querySelector('[data-ministry-toggle]');
 if(fieldset)fieldset.hidden=true;if(button){button.setAttribute('aria-expanded','false');button.textContent='Edit ministry roles'}
}
function bindRoleEditors(form,key,person){
 const button=form.querySelector('[data-ministry-toggle]'),fieldset=form.querySelector('.ministry-role-options');
 if(button)button.onclick=()=>{fieldset.hidden=!fieldset.hidden;button.setAttribute('aria-expanded',String(!fieldset.hidden));button.textContent=fieldset.hidden?'Edit ministry roles':'Close ministry roles';if(fieldset.hidden)roleEditorState.delete(key);else roleEditorState.add(key)};
 const update=()=>{const roles=formRoles(Object.fromEntries(new FormData(form))),warning=form.querySelector('[data-role-warning]'),summary=form.querySelector('[data-role-summary]');if(summary)summary.textContent='Ministry roles: '+(roles.join(', ')||'Not selected');if(warning){warning.textContent=roleChangeWarning(person,roles,person?.id===session?.user?.id?'your':'this participant’s');warning.hidden=!warning.textContent}};
 form.querySelectorAll('.ministry-role-options input').forEach(input=>input.addEventListener('change',update));update();
}
const profileFields=(values,collapsed=false,open=false)=>`<label>Full name<input name="full_name" autocomplete="name" required maxlength="200" value="${safe(values.full_name)}"></label><label>Phone number<input name="phone" type="tel" autocomplete="tel" required minlength="7" maxlength="40" value="${safe(values.phone)}"></label><label>Church<input name="church_name" autocomplete="organization" required maxlength="200" value="${safe(values.church_name)}"></label>${roleSelect(values.ministry_roles??values.ministry_role,collapsed,open)}`;
const connectEligible=p=>!!p?.approved&&(p.connect_group_access===true||p.role==='admin');
const storage={
 getItem(k){if(storageFailed)return memory.get(k)??null;try{return localStorage.getItem(k)}catch{storageFailed=true;storageWarning='Browser storage is unavailable. Sign-in lasts only for this visit.';return memory.get(k)??null}},
 setItem(k,v){memory.set(k,v);try{localStorage.setItem(k,v)}catch{storageFailed=true;storageWarning='Browser storage is unavailable. Sign-in lasts only for this visit.'}},
 removeItem(k){memory.delete(k);try{localStorage.removeItem(k)}catch{}}
};
async function timedFetch(url,options={}){
 const controller=new AbortController(), abort=()=>controller.abort();
 if(options.signal?.aborted)controller.abort();options.signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,String(url).includes('/storage/v1/')?60000:TIMEOUT);
 try{return await fetch(url,{...options,cache:'no-store',signal:controller.signal})}
 finally{clearTimeout(timer);options.signal?.removeEventListener('abort',abort)}
}
let client=null;
try{client=window.supabase.createClient(base,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage,storageKey:'cf-auth-cwpwvintxemnquiemnqw',flowType:'implicit'},global:{fetch:timedFetch}})}
catch{checking=false;message='Account services could not start. Reload to retry. Public tools remain available.'}
function emit(){window.dispatchEvent(new CustomEvent('cf:access',{detail:{epoch,checking}}));render()}
function invalidate(){epoch++;profile=null;checkedAt=0;emit()}
function valid(ticket,id){return ticket===epoch&&session?.user?.id===id}
function fresh(){return !recoveryActive()&&!!profile&&!checking&&Date.now()-checkedAt<PERIOD}
async function refresh(){
 if(!client||locallySignedOut||recoveryActive())return null;
 if(pending&&pendingEpoch===epoch)return pending;
 checking=true;invalidate();const ticket=epoch;pendingEpoch=ticket;
 const job=(async()=>{try{
  const saved=await client.auth.getSession();if(ticket!==epoch)return null;if(saved.error)throw saved.error;
  session=saved.data.session;if(!session){accessError='';return null}const id=session.user.id;
  const verified=await client.auth.getUser();if(!valid(ticket,id))return null;if(verified.error)throw verified.error;
  const user=verified.data.user;if(!user||user.id!==id||!user.email_confirmed_at)throw Error('Please confirm your email before using account features.');
  const result=await client.from('profiles').select(columns).eq('id',id).maybeSingle();
  if(!valid(ticket,id))return null;if(result.error)throw result.error;let row=result.data;
  if(!row||row.id!==id)throw Error('Your profile is not available yet. Retry, or contact Crossroads.');
  // Existing trigger creates only id. Fill blank descriptive fields after email confirmation.
  // Approval and authorization role are never copied from signup metadata.
  const registration=user.user_metadata?.cf_signup_profile;
  if(registration&&typeof registration==='object'){
   const values=fields(registration),patch=Object.fromEntries(Object.entries(values).filter(([k,v])=>v&&(!Array.isArray(v)||v.length)&&(!row[k]||(Array.isArray(row[k])&&!row[k].length))));
   if(Object.keys(patch).length){const savedProfile=await client.from('profiles').update(patch).eq('id',id).select(columns).single();if(!valid(ticket,id))return null;if(savedProfile.error)throw savedProfile.error;row=savedProfile.data}
   const finished=await client.auth.updateUser({data:{cf_signup_profile:null}});if(!valid(ticket,id))return null;
   if(finished.error)message='Profile details saved. Registration cleanup will retry on the next check.';
  }
  const choice=user.user_metadata?.cf_notification_preferences;
  if(['in_app','email','push','both'].includes(choice)){
   const preferences=await client.rpc('cf10_notification_preferences',{email_opt_in:['email','both'].includes(choice),push_opt_in:['push','both'].includes(choice)});if(!valid(ticket,id))return null;if(preferences.error)throw preferences.error;
   row={...row,message_email_opt_in:preferences.data.email_opt_in,message_push_opt_in:preferences.data.push_opt_in};
   const cleaned=await client.auth.updateUser({data:{cf_notification_preferences:null}});if(!valid(ticket,id))return null;if(cleaned.error)message='Your preferences are saved. Signup cleanup will retry on your next visit.';
  }
  if(!valid(ticket,id))return null;accessError='';profile=Object.freeze({...row,approved:row.approved===true});checkedAt=Date.now();return profile;
 }catch(error){if(ticket===epoch){profile=null;accessError=error.name==='AbortError'?'Account check timed out. Retry when connected.':(error.message||'Unable to verify account access. Please retry.')}return null}
 finally{if(ticket===epoch){checking=false;emit()}}})();
 pending=job;try{return await job}finally{if(pending===job)pending=null}
}
async function requireAccess(level='approved'){
 const p=await refresh();if(!p||(level!=='signedIn'&&!p.approved)||(level==='admin'&&p.role!=='admin'))throw Error('Your account does not currently have access.');return p;
}
async function req(path,method='GET',body,publicRequest=false){
 const inboxRequest=['/rest/v1/rpc/cf9_message_inbox','/rest/v1/rpc/cf10_notification_preferences','/rest/v1/rpc/cf10_push_config','/rest/v1/rpc/cf10_push_register','/rest/v1/rpc/cf10_push_disable','/rest/v1/rpc/cf10_push_state'].includes(path.split('?')[0]);
 const isPublic=publicRequest===true&&method==='GET'&&(path.startsWith('/rest/v1/connect_groups?')||path.startsWith('/rest/v1/cf4_events?')||path.startsWith('/rest/v1/resources?'));if(publicRequest&&!isPublic)throw Error('Invalid public request.');
 if(!isPublic&&method!=='GET'){const expected=session?.user?.id;const current=await requireAccess((path.includes('/rpc/admin_set_access')||path.includes('/rpc/cf7_')||path.includes('/rpc/cf27_set_roles')||path.includes('/rpc/cf27_assign_leader')||path.includes('/rpc/cf23_')||path.includes('/rpc/cf25_')||path.includes('/rpc/cf8_set_account_access')||path.includes('/rpc/cf8_update_sweet_savvy_meeting')||(!inboxRequest&&path.startsWith('/rest/v1/rpc/cf9_message_'))||path.startsWith('/rest/v1/cf4_events'))?'admin':inboxRequest?'signedIn':'approved');if(current.id!==expected)throw Error('Your account changed. Please retry.');}
 if(!isPublic&&(!fresh()||(!profile.approved&&!inboxRequest)))throw Error('Access must be verified before continuing.');
 const ticket=epoch,id=profile?.id,headers={apikey:key,'Content-Type':'application/json'};
 if((path.startsWith('/rest/v1/cf4_events')||path.startsWith('/rest/v1/resource_submissions'))&&method!=='GET')headers.Prefer='return=representation';
 if(!isPublic){const result=await client.auth.getSession();if(result.error||!result.data.session||!valid(ticket,id)||!fresh())throw Error('Your session changed. Please retry.');headers.Authorization='Bearer '+result.data.session.access_token}
 const response=await timedFetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 const data=await response.json().catch(()=>null);if(!isPublic&&!valid(ticket,id))throw Error('Your account changed. Please retry.');
 if(!response.ok){if(!isPublic&&[401,403].includes(response.status)){invalidate();void refresh()}const error=Error(data?.message||data?.msg||'Request failed ('+response.status+').');error.code=data?.code;error.status=response.status;throw error}
 return data;
}
async function pushRequest(action,deviceToken,settings){
 const p=await requireAccess('signedIn'),ticket=epoch;const result=await client.auth.getSession();
 if(!result.data.session||!valid(ticket,p.id))throw Error('Sign in again to manage notifications.');
 const response=await timedFetch(base+'/functions/v1/administrator-push',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+result.data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,device_token:deviceToken,...(settings||{})})});
 const data=await response.json().catch(()=>null);if(!valid(ticket,p.id))throw Error('Your account changed. Please retry.');if(!response.ok)throw Error(data?.error||'Push notification request failed.');return data;
}
async function manuscript(action,path,file,expectedUser,mime){
 const p=await requireAccess('approved');if(p.id!==expectedUser)throw Error('Your account changed. Please retry.');
 if(!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\/manuscript\.(pdf|docx)$/.test(path))throw Error('Invalid manuscript path.');
 if(action!=='download'&&(!file||file.size<1||file.size>5242880||!['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(mime)))throw Error('Use a PDF or Word file up to 5 MB.');
 const storageClient=client.storage.from('submitted-manuscripts');
 const result=action==='download'?await storageClient.download(path):await storageClient.upload(path,new File([file],file.name,{type:mime,lastModified:file.lastModified}),{upsert:false,cacheControl:'0',contentType:mime});
 const checked=await requireAccess('approved');if(checked.id!==expectedUser)throw Error('Your account changed. Please retry.');
 if(result.error)throw result.error;return result.data;
}
async function publicDocument(path){
 if(!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\/manuscript\.(pdf|docx)$/.test(path))throw Error('Invalid publication path.');
 const response=await timedFetch(base+'/storage/v1/object/authenticated/submitted-manuscripts/'+path,{headers:{apikey:key}});
 if(!response.ok)throw Error('This article is no longer publicly available. Refresh the library.');return response.blob();
}
function status(text){message=text;const el=document.getElementById('account-status');if(el)el.textContent=[message,accessError].filter(Boolean).join(' ')}
async function run(action){if(busy)return;busy=true;setButtons();status('Working…');try{await action();if(message==='Working…')status('')}catch(error){status(error.name==='AbortError'?'Request timed out. Please retry.':error.message)}finally{busy=false;render()}}
function setButtons(){root()?.querySelectorAll('button').forEach(b=>b.disabled=busy)}
async function signIn(email,password){
 if(!client)throw Error('Account services unavailable.');
 locallySignedOut=false;status('');const result=await client.auth.signInWithPassword({email,password});if(result.error)throw result.error;
 session=result.data.session;await client.auth.startAutoRefresh();invalidate();await refresh();
}
async function signUp(email,password,values){
 if(!client)throw Error('Account services unavailable.');
 const details=fields(values);if(!details.full_name||!details.church_name||details.phone.length<7||!details.ministry_roles.length||details.ministry_roles.some(r=>!ministryRoles.includes(r)))throw Error('Provide your name, phone number, church, and church role.');
 locallySignedOut=false;const result=await client.auth.signUp({email,password,options:{emailRedirectTo:RECOVERY_URL,data:{cf_signup_profile:fields(values),cf_notification_preferences:['in_app','email','push','both'].includes(values.notification_choice)?values.notification_choice:'in_app'}}});
 if(result.error)throw result.error;mode='login';status('Registration submitted. Check your email to confirm, then sign in. Email verification activates your account automatically during beta testing. Individual groups still require membership approval.');
 // Email confirmation commonly returns no session. Never attempt an anonymous profile write.
 if(result.data.session){session=result.data.session;invalidate();await refresh()}
}
async function requestPasswordReset(email){
 if(!client)throw Error('Account services unavailable.');
 const result=await client.auth.resetPasswordForEmail(email,{redirectTo:RECOVERY_URL});
 if(result.error){if(result.error.status===429)throw Error('Please wait a minute before requesting another reset email.');throw result.error}
 status('If an account exists for that address, a password reset email has been requested. Check your inbox and junk folder, then open the newest link.');
}
async function updateRecoveredPassword(password,confirmation){
 if(!recoveryActive()||recoveryUntil<=Date.now())throw Error('This reset session has expired. Request a new password reset email.');
 if(password.length<12)throw Error('Use a password with at least 12 characters.');
 if(password!==confirmation)throw Error('The two passwords do not match.');
 const expected=recoveryUser,verified=await client.auth.getUser();
 if(verified.error||verified.data.user?.id!==expected)throw Error('This reset link is no longer valid. Request a new password reset email.');
 const result=await client.auth.updateUser({password});if(result.error)throw result.error;
 clearRecovery();await signOut('global');mode='login';
 status(message.startsWith('Unable to finish sign-out')?'Password updated. Sign-out could not finish on every device; sign in with your new password.':'Password updated. Sign in with your new password.');
}
async function signOut(scope='local'){
 try{await window.cfPush?.beforeSignOut()}catch{}
 clearRecovery();locallySignedOut=true;accessError='';session=null;checking=false;drafts.clear();invalidate();
 await client.auth.stopAutoRefresh();
 let result;try{result=await client.auth.signOut({scope})}finally{storage.removeItem('cf-auth-cwpwvintxemnquiemnqw');storage.removeItem('cf-auth-cwpwvintxemnquiemnqw-user')}

 if(result.error){status('Unable to finish sign-out. Retry when connected. Private content is hidden.');return}
 status('Signed out on this device.');
}
function render(){
 const el=root();if(!el)return;
 const focused=el.contains(document.activeElement)?document.activeElement:null,name=focused?.name,start=focused?.selectionStart,end=focused?.selectionEnd;
 const form=el.querySelector('#profile-form');if(form&&form.dataset.user===session?.user?.id)drafts.set(form.dataset.user,fields(Object.fromEntries(new FormData(form))));
 const authForm=el.querySelector('#auth-form'),authValues=authForm?Object.fromEntries(new FormData(authForm)):null;
 const recoveryForm=el.querySelector('#password-update-form'),recoveryValues=recoveryForm?.dataset.user===recoveryUser?Object.fromEntries(new FormData(recoveryForm)):null;
 el.innerHTML='<h1>My Account</h1><p class="note">Sign-in stays on this browser between visits. Ministry worksheets remain on this device. Sign out on shared devices.</p>';
 if(storageWarning)el.insertAdjacentHTML('beforeend','<p class="note">'+safe(storageWarning)+'</p>');
 if(checking)el.insertAdjacentHTML('beforeend','<p role="status" aria-live="polite">Checking account access…</p>');
 if(!client){el.insertAdjacentHTML('beforeend','<p role="alert">'+safe(message)+'</p>');return}
 if(recoveryActive()){
  const expired=recoveryUntil<=Date.now();
  el.insertAdjacentHTML('beforeend',`<article><h2>Choose a new password</h2><p>${expired?'This reset session has expired. Request a new reset email.':'Set a new Crossroads account password with at least 12 characters. After saving, sign in again on your devices.'}</p>${expired?'':`<form id="password-update-form" data-user="${safe(recoveryUser)}"><label>New password<input name="new_password" type="password" autocomplete="new-password" minlength="12" required></label><label>Confirm new password<input name="confirm_password" type="password" autocomplete="new-password" minlength="12" required></label><button class="primary" ${busy?'disabled':''}>${busy?'Saving…':'Save new password'}</button></form>`}<button class="back" id="cancel-password-reset" ${busy?'disabled':''}>${expired?'Request a new reset email':'Cancel password reset'}</button></article>`);
  if(recoveryValues)for(const input of el.querySelectorAll('#password-update-form input'))input.value=recoveryValues[input.name]||'';
  if(!expired)el.querySelector('#password-update-form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);void run(()=>updateRecoveredPassword(f.get('new_password'),f.get('confirm_password')))};
  el.querySelector('#cancel-password-reset').onclick=()=>{void run(async()=>{await signOut();mode=expired?'reset':'login';status('')})};
 }else if(!session&&mode==='reset'){
  el.insertAdjacentHTML('beforeend',`<article><h2>Reset your password</h2><p>Enter the email address you use for Crossroads. We will send a link so you can choose a new password.</p><form id="auth-form"><label>Email<input name="email" type="email" autocomplete="email" required maxlength="254"></label><button class="primary" ${busy||checking?'disabled':''}>${busy?'Sending…':'Send reset email'}</button></form><button class="back" id="return-to-sign-in" ${busy?'disabled':''}>Return to sign in</button></article>`);
  if(authValues)el.querySelector('[name="email"]').value=authValues.email||'';
  el.querySelector('#auth-form').onsubmit=e=>{e.preventDefault();const email=new FormData(e.target).get('email').trim();void run(()=>requestPasswordReset(email))};
  el.querySelector('#return-to-sign-in').onclick=()=>{mode='login';status('');render()};
 }else if(!session){
  el.insertAdjacentHTML('beforeend',`<article><h2>${mode==='login'?'Sign in':'Request an account'}</h2><form id="auth-form"><label>Email<input name="email" type="email" autocomplete="email" required maxlength="254"></label><label>Password<input name="password" type="password" autocomplete="${mode==='login'?'current-password':'new-password'}" minlength="8" required></label>${mode==='register'?'<p>Church members, deacons, elders, ministry leaders, church staff, pastors, and pastors’ wives are welcome to register.</p>'+profileFields({})+'<label>Message notifications (optional)<select name="notification_choice"><option value="in_app">In-app only — no email or push alerts</option><option value="email">Email</option><option value="push">Push notifications</option><option value="both">Email and push notifications</option></select></label><p>Messages are always available inside the app. You can change this choice in My Account. Push requires permission on each device after sign-in. Email alerts require Crossroads email delivery to be active.</p>':''}<button class="primary" ${busy||checking?'disabled':''}>${busy?'Working…':mode==='login'?'Sign in':'Register'}</button></form>${mode==='login'?'<button class="back" id="forgot-password">Forgot password?</button>':''}<button class="back" id="switch-auth" ${busy?'disabled':''}>${mode==='login'?'Create an account':'Return to sign in'}</button></article>`);
  if(authValues)for(const input of el.querySelectorAll('#auth-form input,#auth-form select')){if(input.type==='checkbox')input.checked=Object.hasOwn(authValues,input.name);else input.value=authValues[input.name]||'';}
  if(mode==='login')el.querySelector('#forgot-password').onclick=()=>{mode='reset';status('');render()};
  el.querySelector('#switch-auth').onclick=()=>{mode=mode==='login'?'register':'login';el.querySelector('#auth-form').reset();status('');render()};
  el.querySelector('#auth-form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),currentMode=mode;void run(()=>currentMode==='register'?signUp(f.get('email').trim(),f.get('password'),Object.fromEntries(f)):signIn(f.get('email').trim(),f.get('password')))};
 }else{
  if(profile){
   const values=drafts.get(profile.id)||profile;
   el.insertAdjacentHTML('beforeend',`<article><h2>${safe(profile.full_name||session.user.email||'Your profile')}</h2><p>${profile.approved?'Active account':profile.account_suspended?'Account suspended — contact Crossroads':'Confirm your email to activate your account'}</p><form id="profile-form" data-user="${safe(profile.id)}"><p>Email: ${safe(session.user.email)}</p>${profile.ministry_roles?.includes('Pastor')?'<p class="note">Please update your profile with your specific pastoral role. Your existing Pastor classification is preserved until you update it.</p>':''}${profileFields(values,true,roleEditorState.has(profile.id))}<button class="primary" ${busy||checking?'disabled':''}>${busy?'Saving…':'Save profile'}</button></form></article>`);
   bindRoleEditors(el.querySelector('#profile-form'),profile.id,profile);
   el.querySelector('#profile-form').onsubmit=e=>{e.preventDefault();const values=fields(Object.fromEntries(new FormData(e.target)));void run(async()=>{
    const p=await requireAccess('signedIn'),warning=roleChangeWarning(p,values.ministry_roles);if(warning&&!confirm(warning+' Save these roles?')){status('Role change cancelled. Your saved roles are unchanged.');return}
    const result=await client.from('profiles').update(values).eq('id',p.id).select(columns).single();
    if(session?.user?.id!==p.id)throw Error('Your account changed. Please retry.');if(result.error)throw result.error;
    drafts.delete(p.id);closeRoleEditor(p.id);await refresh();
    if(session?.user?.id!==p.id)throw Error('Your account changed. Please retry.');closeRoleEditor(p.id);status('Profile saved.');
   })};
  }else if(!checking)el.insertAdjacentHTML('beforeend','<p class="note">Private features are hidden until access can be verified.</p>');
  el.insertAdjacentHTML('beforeend',`<button class="back" id="retry-account" ${busy||checking?'disabled':''}>Refresh account access</button> <button class="back" id="logout" ${busy?'disabled':''}>Sign out</button>`);
  el.querySelector('#retry-account').onclick=()=>{status('');void refresh()};el.querySelector('#logout').onclick=()=>{void run(signOut)};
  if(fresh()&&profile.approved){el.insertAdjacentHTML('beforeend','<article data-private><h2>Contribute a ministry article</h2><button class="primary" id="article-submissions-link">My article submissions</button></article>');el.querySelector('#article-submissions-link').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Submissions'}))}
  if(fresh()&&window.cfHealth?.eligible(profile)){el.insertAdjacentHTML('beforeend','<article data-private><h2>Healthy Church Pathway</h2><p>Work through thirty questions across the six marks, consider two suggested next steps, and save your plan.</p><button class="primary" id="health-pathway-link">My church health diagnostic</button></article>');el.querySelector('#health-pathway-link').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Assessment'}))}
  if(fresh()&&connectEligible(profile))el.insertAdjacentHTML('beforeend','<article data-private><h2>Pastors Connect Groups</h2><p>Your ministry role makes you eligible for Connect Groups. Open Groups to request membership; the group leader or a Crossroads administrator will review it.</p></article>');
  if(fresh()){el.insertAdjacentHTML('beforeend','<section id="push-settings" data-private></section>');window.cfPush?.render();el.insertAdjacentHTML('beforeend','<article data-private><h2>Messages and prayer</h2><p>Read messages from Crossroads administrators or open prayer requests.</p><button class="primary" id="messages-link">Open messages</button> <button class="primary" id="prayer-account-link">Prayer requests</button></article>');el.querySelector('#messages-link').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Messages'}))}
  if(fresh())el.querySelector('#prayer-account-link').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Prayer'}));

  if(fresh()&&profile.approved&&(profile.sweet_savvy_access||profile.role==='admin')){el.insertAdjacentHTML('beforeend','<article data-private><h2>Sweet &amp; Savvy Connections</h2><p>Regional connections for pastors’ wives.</p><button class="primary" id="sweet-savvy-account-link">Open Sweet &amp; Savvy</button></article>');el.querySelector('#sweet-savvy-account-link').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'SweetSavvy'}))}
  if(fresh()&&profile.approved){el.insertAdjacentHTML('beforeend','<article data-private><h2>Group leadership</h2><button class="primary" id="membership-review-link">Group membership approvals</button></article>');el.querySelector('#membership-review-link').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'MembershipApprovals'}))}
  if(fresh()&&profile.approved&&['admin','facilitator'].includes(profile.role)){el.insertAdjacentHTML('beforeend','<article data-private><h2>Connect Group leadership</h2><button class="primary" id="facilitator-dashboard">Open facilitator dashboard</button></article>');el.querySelector('#facilitator-dashboard').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Facilitator'}))}
  if(fresh()&&profile.approved&&profile.role==='admin'){
   el.insertAdjacentHTML('beforeend',`<article data-private><h2>Administrator dashboard</h2><p><button class="primary" id="approval-center-link">Approval center — all pending approvals</button></p><button type="button" class="primary" id="article-review-link">Review article submissions</button> <button type="button" class="primary" id="events-dashboard">Manage events</button> <button class="primary" id="prayer-review-link">Review prayer requests</button> <button class="primary" id="users" ${busy?'disabled':''}>Manage accounts</button></article>`);
   el.querySelector('#approval-center-link').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Approvals'}));
   el.querySelector('#article-review-link').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'ReviewSubmissions'}));
   el.querySelector('#events-dashboard').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'EventsAdmin'}));
   el.querySelector('#prayer-review-link').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'PrayerReview'}));
   el.querySelector('#users').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'AccountsAdmin'}));
  }
 }
 el.insertAdjacentHTML('beforeend','<p id="account-status" role="status" aria-live="polite">'+safe([message,accessError].filter(Boolean).join(' '))+'</p>');
 if(name){const input=el.querySelector(`[name="${name}"]`);if(input){input.focus();if(typeof start==='number'&&['text','search','url','tel','password'].includes(input.type))input.setSelectionRange(start,end)}}
}
if(client)client.auth.onAuthStateChange((event,next)=>{
 // Synchronous callback: defer Auth calls to avoid its session lock.
 if(event==='PASSWORD_RECOVERY'&&next){
  locallySignedOut=false;session=next;recoveryUser=next.user.id;recoveryUntil=Date.now()+3600000;
  try{sessionStorage.setItem(RECOVERY_KEY,JSON.stringify({user:recoveryUser,until:recoveryUntil}))}catch{}
  checking=false;drafts.clear();message='Choose a new password below.';invalidate();setTimeout(openAccount,0);return;
 }
 if(locallySignedOut&&next)return;
 if(recoveryUser&&(!next||next.user.id!==recoveryUser))clearRecovery();
 if(!next){drafts.clear();roleEditorState.clear()}session=next;
 if(recoveryActive()){checking=false;invalidate();if(event==='INITIAL_SESSION')setTimeout(openAccount,0);return}
 checking=!!next;invalidate();
 if(next)setTimeout(()=>{void refresh()},0);else{checking=false;emit()}
});
if(resetLinkError)setTimeout(()=>{mode='reset';status('This reset link is invalid or has expired. Request a new reset email.');history.replaceState(null,'',location.pathname+location.search);openAccount()},0);
window.addEventListener('focus',()=>{void refresh()});window.addEventListener('online',()=>{void refresh()});
window.addEventListener('offline',()=>{checking=false;invalidate();status('Offline. Private features are hidden until access can be verified.')});
document.addEventListener('visibilitychange',()=>{if(document.hidden){checking=false;invalidate()}else void refresh()});
window.addEventListener('pagehide',()=>{checking=false;invalidate()});window.addEventListener('pageshow',()=>{void refresh()});
setInterval(()=>{if(!document.hidden)void refresh()},PERIOD);setTimeout(()=>{void refresh()},0);
return {render,req,churchRoleField:roleSelect,formRoles,bindRoleEditors,roleChangeWarning,roleEditorIsOpen:id=>roleEditorState.has(id),closeRoleEditor,pushRequest,manuscript,publicDocument,refresh,requireAccess,signIn,signUp,signOut,get profile(){return fresh()?profile:null},get signedIn(){return !!session},get epoch(){return epoch},get checking(){return checking}};
})();
