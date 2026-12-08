/* Device-level opt-in. No permission prompt runs until the user taps Enable. */
window.cfPush=(()=>{
'use strict';
const api=window.cfAccount,root=()=>document.getElementById('push-settings'),KEY='cf-push-device';
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const supported=()=>!!window.isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
let preferenceDraft=null,emailFormOpen=false,emailPasswordDraft='',emailDraftTimer=null,emailFeedback='';
// A short-lived draft survives routine access checks; never use browser storage for credentials.
function clearEmailDraft(){emailPasswordDraft='';clearTimeout(emailDraftTimer);emailDraftTimer=null}
function rememberEmailDraft(value){clearEmailDraft();emailPasswordDraft=value;if(value)emailDraftTimer=setTimeout(()=>{clearEmailDraft();const field=root()?.querySelector('[name=app_password]');if(field)field.value=''},120000)}
let seq=0,owner=null,config=null,enabled=false,busy=false,loading=false,notice='',loadError=false;
function token(create=false){try{let value=localStorage.getItem(KEY);if(!value&&create){value=crypto.randomUUID();localStorage.setItem(KEY,value)}return value}catch{if(create)throw Error('Device storage must be available to enable push notifications.');return null}}
function bytes(key){const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
function draw(){
 const el=root();if(!el||!api.profile)return;el.innerHTML='<article><h2>Message notifications</h2><div data-preferences></div><h3>Push notifications on this device</h3><p>Get a device alert when an administrator sends you a message. Message content stays inside the app.</p><p role="status" aria-live="polite">'+safe(notice||(!config?'Checking notification settings…':enabled?'Enabled on this device.':'Not enabled on this device.'))+'</p><div data-push-buttons></div><p class="muted">On iPhone or iPad, add this app to your Home Screen and open it there before enabling notifications.</p></article>';
 const p=api.profile,choice=preferenceDraft??(p.message_email_opt_in?(p.message_push_opt_in?'both':'email'):(p.message_push_opt_in?'push':'in_app'));
 el.querySelector('[data-preferences]').innerHTML='<form id="notification-preferences"><label>How would you like to receive administrator messages?<select name="notification_choice"><option value="in_app">In-app only — no email or push alerts</option><option value="email">Email</option><option value="push">Push notifications</option><option value="both">Email and push notifications</option></select></label><p>Messages are always available in your inbox. You can change or turn off alerts at any time.</p><button class="primary" '+(busy||loading?'disabled':'')+'>Save notification preferences</button></form>'+(config&&!config.email_ready?'<p class="note">Email preferences can be saved now. Email alerts will start after Crossroads connects its Gmail account.</p>':'');
 const prefForm=el.querySelector('#notification-preferences');prefForm.elements.notification_choice.value=choice;prefForm.oninput=()=>{preferenceDraft=prefForm.elements.notification_choice.value};
 prefForm.onsubmit=event=>{event.preventDefault();const selected=prefForm.elements.notification_choice.value;preferenceDraft=selected;void run(async()=>{await api.req('/rest/v1/rpc/cf10_notification_preferences','POST',{email_opt_in:['email','both'].includes(selected),push_opt_in:['push','both'].includes(selected)});preferenceDraft=null;await api.refresh();notice='Notification preferences saved.'})};
 const actions=el.querySelector('[data-push-buttons]');
 function button(label,action){const b=document.createElement('button');b.className='primary';b.textContent=label;b.disabled=busy||loading;b.onclick=action;actions.append(b)}
 if(config&&!config.ready){if(api.profile.approved&&api.profile.role==='admin')button('Set up push notifications',()=>{void run(async()=>{await api.pushRequest('initialize');notice='Push notifications are ready. Each person can enable them on their own device.'})});else actions.textContent='Crossroads is completing push notification setup.';return}
 if(api.profile.approved&&api.profile.role==='admin'&&config?.ready){
  const details=document.createElement('details');details.open=emailFormOpen;details.innerHTML='<summary>Connect Gmail email delivery</summary><p>Send Crossroads messages from indianapastors@gmail.com. Replies go to the administrator who sent each message.</p><p>Use a Google app password created for this app. Your normal Gmail password is not accepted.</p><p><a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">Create a Google app password</a> (requires Google 2-Step Verification).</p><form id="email-connection"><label>Gmail sender address<input name="gmail_address" type="email" required readonly value="indianapastors@gmail.com"></label><label>Google app password<input name="app_password" type="password" required autocomplete="off"></label><button class="primary" '+(busy||loading?'disabled':'')+'>'+(busy?'Connecting…':'Connect Gmail delivery')+'</button><p data-email-feedback role="status" aria-live="polite"></p></form>';
  details.ontoggle=()=>{emailFormOpen=details.open};
  const emailForm=details.querySelector('form'),passwordField=emailForm.elements.app_password,feedback=details.querySelector('[data-email-feedback]');
  passwordField.value=emailPasswordDraft;passwordField.disabled=busy;passwordField.oninput=()=>{rememberEmailDraft(passwordField.value);emailFeedback='';feedback.textContent=''};feedback.textContent=emailFeedback;
  emailForm.onsubmit=e=>{
   e.preventDefault();if(busy||loading)return;const password=passwordField.value.replace(/\s/g,'');
   if(!/^[A-Za-z0-9]{16}$/.test(password)){emailFeedback='Use the 16-character app password Google created, not your regular Gmail password. Spaces are allowed.';feedback.textContent=emailFeedback;passwordField.focus();return}
   rememberEmailDraft(password);emailFormOpen=true;emailFeedback='Connecting to Gmail…';notice='Connecting to Gmail…';
   void run(async()=>{try{
    await api.pushRequest('gmail_config',null,{gmail_address:'indianapastors@gmail.com',app_password:password});
    const saved=await api.req('/rest/v1/rpc/cf10_push_config');
    if(!saved.email_ready||saved.email_provider!=='gmail'||saved.email_sender!=='indianapastors@gmail.com')throw Error('Google responded, but the connection was not saved. Please retry.');
    config=saved;clearEmailDraft();emailFeedback='Gmail delivery connected. Sender: indianapastors@gmail.com.';notice=emailFeedback;
   }catch(error){emailFeedback=error.message||'Gmail could not connect. Check the app password and retry.';throw error}});
  };actions.before(details);
  button('Check Gmail connection',()=>{void run(async()=>{await api.pushRequest('gmail_connection_check');notice='The app can reach Gmail securely. Connect a Google app password to activate delivery.'})});
 }
 if(config?.email_ready&&(api.profile.message_email_opt_in||api.profile.role==='admin'))button('Send a test email to my address',()=>{void run(async()=>{await api.pushRequest('email_test');notice='Test email accepted for your verified account address. Check your inbox and spam folder.'})});
 if(!supported()){actions.insertAdjacentText('beforeend','This browser does not support push notifications. Open the installed app or a supported browser.');return}
 if(!config?.ready)return;
 if(!api.profile.message_push_opt_in){actions.insertAdjacentHTML('beforeend','<p>Choose Push or Both above and save your preferences to enable device alerts.</p>');return}
 if(enabled){button('Turn off notifications on this device',()=>{void run(disable)});button('Send a test notification',()=>{void run(async()=>{await api.pushRequest('test',token());notice='Test notification accepted for this device. Check your device’s notification settings if it does not appear.'})})}
 else if(Notification.permission==='denied')actions.textContent='Notifications are blocked in your browser settings. Allow them there, then refresh your account.';
 else button('Enable notifications on this device',()=>{
  // This call must remain inside the direct click handler for Safari/iOS.
  const permission=Notification.permission==='granted'?Promise.resolve('granted'):Notification.requestPermission();void run(async()=>{
   if(await permission!=='granted'){notice='Notifications were not enabled. You can try again whenever you are ready.';return}
   const registration=await navigator.serviceWorker.getRegistration('./')||await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
   await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('The app is still updating. Reload and try enabling notifications again.')),15000))]);
   let subscription=await registration.pushManager.getSubscription();if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(config.public_key)});
   const value=subscription.toJSON();try{await api.req('/rest/v1/rpc/cf10_push_register','POST',{endpoint_url:value.endpoint,key_p256dh:value.keys.p256dh,key_auth:value.keys.auth,device_token:token(true)})}catch(error){await subscription.unsubscribe();throw error}
   notice='Push notifications enabled on this device.';
  })
 });
}
async function load(){
 const p=api.profile;if(!root()||!p||busy)return;const ticket=++seq,accessEpoch=api.epoch;loading=true;draw();
 try{
  const cfg=await api.req('/rest/v1/rpc/cf10_push_config');let active=false;
  if(supported()&&token()){const registration=await navigator.serviceWorker.getRegistration('./'),subscription=await registration?.pushManager.getSubscription();if(subscription){const state=await api.req('/rest/v1/rpc/cf10_push_state?device_token='+encodeURIComponent(token()));active=state.enabled===true}}
  if(ticket!==seq||api.profile?.id!==p.id)return;config=cfg;enabled=active;if(loadError){notice='';loadError=false}
 }catch(e){if(ticket===seq&&api.profile?.id===p.id&&api.epoch===accessEpoch){notice=e.message||'Notification settings could not load.';loadError=true}}
 finally{if(ticket===seq){loading=false;draw()}}
}
async function disable(){try{if(token())await api.req('/rest/v1/rpc/cf10_push_disable','POST',{device_token:token()})}finally{if(supported()){const registration=await navigator.serviceWorker.getRegistration('./');await (await registration?.pushManager.getSubscription())?.unsubscribe()}}enabled=false;notice='Push notifications turned off on this device.'}
async function run(action){if(busy||!api.profile)return;const actor=api.profile.id;busy=true;draw();try{await action()}catch(e){if(api.profile?.id===actor)notice=e.message||'Notifications could not be updated.'}finally{busy=false;if(api.profile?.id===actor){draw();void load()}}}
function render(){const p=api.profile;if(!p)return;if(!p.approved||p.role!=='admin'){clearEmailDraft();emailFeedback=''}if(owner!==p.id){clearEmailDraft();emailFeedback='';owner=p.id;config=null;enabled=false;notice='';loadError=false;preferenceDraft=null;emailFormOpen=false}draw();if(!busy)void load()}
async function beforeSignOut(){clearEmailDraft();emailFeedback='';if(token()&&supported())await disable()}
async function dispatch(){try{if(api.profile?.role==='admin')await api.pushRequest('dispatch')}catch{/* Scheduled delivery retries queued notifications. */}}
return {render,beforeSignOut,dispatch};
})();
