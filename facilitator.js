/* Build 3. This view never grants authority; every write is checked by the server. */
window.cfFacilitator=(()=>{
'use strict';
const api=window.cfAccount,root=()=>document.getElementById('facilitator');
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=x=>{const d=new Date(x);return Number.isNaN(d.getTime())?'Time unavailable':d.toLocaleString()};
const localTime=x=>{const d=new Date(x);return Number.isNaN(d.getTime())?'':new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
let generation=0,queued=false,busy=false,selected='',owner='',snapshot=null,message='';
const drafts=new Map();
const draftKey=()=>owner+':'+selected;
function capture(){const el=root();if(!el||el.dataset.owner!==owner)return;const values={};for(const form of el.querySelectorAll('[data-draft]'))values[form.getAttribute('id')]=Object.fromEntries(new FormData(form));if(Object.keys(values).length)drafts.set(draftKey(),values)}
function note(text){const el=root();if(el)el.innerHTML='<h1>Connect Group facilitator dashboard</h1><p class="note" role="status">'+safe(text)+'</p>'}
function setStatus(text){message=text;const el=document.getElementById('facilitator-status');if(el)el.textContent=text}
function button(label,action,options={}){const b=document.createElement('button');b.type='button';b.className=options.danger?'danger':'primary';b.textContent=label;b.disabled=busy||!!options.disabled;b.onclick=action;return b}
function actions(item){const el=document.createElement('div');el.className='dashboard-actions';item.append(el);return el}
async function perform(action,payload,success,{reset}={}){
 if(busy||!api.profile||api.profile.id!==owner)return;
 capture();const actingUser=owner,key=draftKey();busy=true;setStatus('Saving…');root()?.querySelectorAll('button,input,select,textarea').forEach(x=>x.disabled=true);
 try{
  await api.req('/rest/v1/rpc/cf3_action','POST',{action,payload});
  if(api.profile?.id!==actingUser)return;
  if(reset){const saved=drafts.get(key);if(saved)delete saved[reset]}
  message=success;
 }catch(error){message=error.name==='AbortError'?'Request timed out. Refresh to check whether it was saved before retrying.':error.message}
 finally{busy=false;if(root())await render()}
}
function confirmAction(text,action,payload,success){if(confirm(text))void perform(action,payload,success)}
async function render(){
 const el=root();if(!el)return;if(busy){note('Saving your change…');return}
 capture();const p=api.profile,ticket=++generation,epoch=api.epoch;
 if(!p||!p.approved||!['admin','facilitator'].includes(p.role)){
  snapshot=null;note(api.checking?'Checking facilitator access…':'Sign in with an approved facilitator or administrator account to open this dashboard.');return;
 }
 if(owner!==p.id){owner=p.id;selected='';drafts.clear();message=''}
 el.dataset.owner=owner;note('Loading your assigned groups…');
 try{
  const data=await api.req('/rest/v1/rpc/cf3_dashboard');
  if(root()!==el||ticket!==generation||epoch!==api.epoch||api.profile?.id!==p.id)return;
  if(data?.version!==3||data.actor_id!==p.id||!Array.isArray(data.groups))throw Error('Dashboard access could not be verified.');
  snapshot=data;
  if(!data.groups.some(g=>g.id===selected))selected=data.groups[0]?.id||'';
  draw(el,data);
 }catch(error){
  if(root()!==el||ticket!==generation||epoch!==api.epoch)return;
  snapshot=null;
  note(['PGRST202','42883'].includes(error.code)||error.status===404?'The facilitator dashboard is not available yet. Ask an administrator to finish Build 3 setup.':error.name==='AbortError'?'Dashboard request timed out. Please retry.':error.message);
  const b=button('Retry',()=>{void render()});el.append(b);
 }
}
function draw(el,data){
 el.dataset.owner=owner;
 el.innerHTML='<h1>Connect Group facilitator dashboard</h1><p>Care for your group, review requests, and prepare your next gathering.</p><p id="facilitator-status" class="dashboard-status" role="status" aria-live="polite">'+safe(message)+'</p>';
 const top=document.createElement('div');top.className='dashboard-actions';top.append(button('Refresh dashboard',()=>{void api.refresh()}));el.append(top);
 if(!data.groups.length){el.insertAdjacentHTML('beforeend','<p class="note">No Connect Groups have been assigned to you yet. Ask an administrator to assign your account to a group.</p>');return}
 const membership=data.memberships.filter(m=>m.group_id===selected);
 el.insertAdjacentHTML('beforeend',`<label>Connect Group<select id="facilitator-group" aria-label="Connect Group">${data.groups.map(g=>`<option value="${safe(g.id)}" ${g.id===selected?'selected':''}>${safe(g.name)}</option>`).join('')}</select></label><div class="dashboard-grid"><article><h2>${membership.filter(m=>m.membership_status==='approved').length}</h2><p>Approved members</p></article><article><h2>${membership.filter(m=>m.membership_status==='pending').length}</h2><p>Membership requests</p></article><article><h2>${data.meetings.filter(m=>m.group_id===selected&&['scheduled','confirmed'].includes(m.status)).length}</h2><p>Scheduled or confirmed meetings</p></article></div>`);
 el.querySelector('#facilitator-group').onchange=e=>{capture();selected=e.target.value;message='';draw(el,data)};
 const section=(title,id)=>{const s=document.createElement('section');s.className='dashboard-section';s.id=id;s.innerHTML='<h2>'+safe(title)+'</h2>';el.append(s);return s};
 const accountSection=section('Crossroads account requests','account-requests');
 accountSection.insertAdjacentHTML('beforeend','<p>Approve general Crossroads membership here. Each Connect Group membership is reviewed separately. Facilitators cannot grant staff roles.</p>');
 const accountList=document.createElement('div');accountList.className='dashboard-list';accountSection.append(accountList);
 for(const p of data.pending_accounts){const item=document.createElement('article');item.innerHTML=`<h3>${safe(p.full_name||'Unnamed account')}</h3><p>${safe(p.church_name)} · ${safe(p.ministry_role)}</p>`;actions(item).append(button('Approve account',()=>confirmAction('Approve the Crossroads account for '+(p.full_name||'this person')+'?','approve_account',{user_id:p.id},'Crossroads account approved.')));accountList.append(item)}
 if(!data.pending_accounts.length)accountList.textContent='No general account requests are waiting for review.';
 const membersSection=section('Group memberships','group-memberships'),memberList=document.createElement('div');memberList.className='dashboard-list';membersSection.append(memberList);
 for(const m of membership){const item=document.createElement('article');item.innerHTML=`<h3>${safe(m.full_name||'Unnamed member')}</h3><p>${safe(m.church_name)} · ${safe(m.ministry_role)}</p><p class="status-badge">${safe(m.membership_status)}</p>${!m.account_approved?'<p>Crossroads account approval is required.</p>':''}`;const row=actions(item);
  const decision=status=>()=>confirmAction((status==='approved'?'Approve':'Decline or remove')+' membership for '+(m.full_name||'this person')+'?','review_membership',{group_id:selected,user_id:m.user_id,expected_status:m.membership_status,membership_status:status},'Membership updated.');
  if(m.membership_status!=='approved')row.append(button('Approve membership',decision('approved'),{disabled:m.user_id===owner||!m.account_approved}));
  if(m.membership_status!=='declined')row.append(button(m.membership_status==='approved'?'Remove membership':'Decline request',decision('declined'),{disabled:m.user_id===owner,danger:true}));
  if(m.user_id===owner)item.insertAdjacentHTML('beforeend','<p class="muted">Another facilitator or an administrator must review your membership.</p>');memberList.append(item);
 }
 if(!membership.length)memberList.textContent='No memberships or requests for this group yet.';
 const meetingSection=section('Group meetings','group-meetings');
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'your device timezone';
 meetingSection.insertAdjacentHTML('beforeend',`<p>Times use ${safe(zone)}. Scheduled meetings are drafts; confirmed meetings are visible to approved members and may also appear in the public meeting directory.</p><form id="meeting-form" data-draft><input type="hidden" name="id"><input type="hidden" name="expected_revision"><label>Meeting title<input name="title" required maxlength="140"></label><label>Meeting time<input name="starts_at" type="datetime-local" required></label><label>Meeting location<input name="location" maxlength="300"></label><label>Meeting details<textarea name="description" maxlength="5000"></textarea></label><label>Meeting status<select name="status" aria-label="Meeting status"><option value="scheduled">Scheduled draft</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option><option value="completed">Completed</option></select></label><button class="primary">Save meeting</button> <button type="button" id="clear-meeting">Clear meeting form</button></form><div id="meeting-list" class="dashboard-list"></div>`);
 const meetingForm=meetingSection.querySelector('form');
 meetingForm.onsubmit=e=>{e.preventDefault();const f=Object.fromEntries(new FormData(meetingForm)),date=new Date(f.starts_at);if(Number.isNaN(date.getTime())){setStatus('Choose a valid meeting time.');return}void perform('save_meeting',{...f,id:f.id||null,expected_revision:f.expected_revision||null,group_id:selected,starts_at:date.toISOString()},'Meeting saved.',{reset:'meeting-form'})};
 meetingSection.querySelector('#clear-meeting').onclick=()=>{meetingForm.reset();meetingForm.elements.id.value='';meetingForm.elements.expected_revision.value='';capture()};
 const meetingList=meetingSection.querySelector('#meeting-list');
 for(const m of data.meetings.filter(m=>m.group_id===selected)){const item=document.createElement('article');item.innerHTML=`<h3>${safe(m.title)}</h3><p>${safe(time(m.starts_at))} · ${safe(m.status)}</p><p>${safe(m.location)}</p><p>${safe(m.description)}</p>`;const row=actions(item);
  row.append(button('Edit meeting',()=>{for(const [k,v] of Object.entries({...m,starts_at:localTime(m.starts_at),expected_revision:m.revision})){const field=meetingForm.elements.namedItem(k);if(field)field.value=v??''}capture();meetingForm.scrollIntoView({behavior:'smooth',block:'center'})}),button('Delete meeting',()=>confirmAction('Delete this meeting? Cancellation is available through Edit meeting if you need to retain it.','remove_meeting',{group_id:selected,id:m.id,expected_revision:m.revision},'Meeting deleted.'),{danger:true}));meetingList.append(item)
 }
 if(!meetingList.children.length)meetingList.textContent='No meetings for this group yet.';
 const announcementSection=section('Group announcements','group-announcements');
 announcementSection.insertAdjacentHTML('beforeend','<p>Announcements appear inside the app for approved group members. Publishing here does not send email or push notifications.</p><form id="announcement-form" data-draft><input type="hidden" name="id"><input type="hidden" name="expected_revision"><label>Announcement title<input name="title" required maxlength="140"></label><label>Announcement message<textarea name="body" required maxlength="5000"></textarea></label><button class="primary">Publish announcement</button> <button type="button" id="clear-announcement">Clear announcement form</button></form><div id="announcement-list" class="dashboard-list"></div>');
 const announcementForm=announcementSection.querySelector('form');
 announcementForm.onsubmit=e=>{e.preventDefault();const f=Object.fromEntries(new FormData(announcementForm));void perform('save_announcement',{...f,id:f.id||null,expected_revision:f.expected_revision||null,group_id:selected},'Announcement published.',{reset:'announcement-form'})};
 announcementSection.querySelector('#clear-announcement').onclick=()=>{announcementForm.reset();announcementForm.elements.id.value='';announcementForm.elements.expected_revision.value='';capture()};
 const announcementList=announcementSection.querySelector('#announcement-list');
 for(const a of data.announcements.filter(a=>a.group_id===selected)){const item=document.createElement('article');item.innerHTML=`<h3>${safe(a.title)}</h3><p>${safe(time(a.created_at))}</p><p>${safe(a.body).replace(/\n/g,'<br>')}</p>`;const row=actions(item);
  row.append(button('Edit announcement',()=>{for(const [k,v] of Object.entries({...a,expected_revision:a.revision})){const field=announcementForm.elements.namedItem(k);if(field)field.value=v??''}capture();announcementForm.scrollIntoView({behavior:'smooth',block:'center'})}),button('Delete announcement',()=>confirmAction('Delete this announcement?','remove_announcement',{group_id:selected,id:a.id,expected_revision:a.revision},'Announcement deleted.'),{danger:true}));announcementList.append(item)
 }
 if(!announcementList.children.length)announcementList.textContent='No announcements for this group yet.';
 if(data.is_admin){
  const assignmentSection=section('Administrator: facilitator assignments','facilitator-assignments');
  const eligible=data.people.filter(p=>p.approved&&['admin','facilitator'].includes(p.role)&&!data.assignments.some(a=>a.group_id===selected&&a.user_id===p.id));
  assignmentSection.insertAdjacentHTML('beforeend','<p>Assign approved facilitators to this group. To change an account’s staff role, use the Administrator dashboard in My Account.</p>');
  if(eligible.length){assignmentSection.insertAdjacentHTML('beforeend',`<form id="assignment-form"><label>Facilitator account<select name="user_id" aria-label="Facilitator account">${eligible.map(p=>`<option value="${safe(p.id)}">${safe(p.full_name||'Unnamed account')} — ${safe(p.role)}</option>`).join('')}</select></label><button class="primary">Assign facilitator</button></form>`);assignmentSection.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);void perform('assign_facilitator',{group_id:selected,user_id:f.get('user_id')},'Facilitator assigned.')}}
  else assignmentSection.insertAdjacentHTML('beforeend','<p>No additional approved staff accounts are available to assign.</p>');
  for(const a of data.assignments.filter(a=>a.group_id===selected)){const item=document.createElement('article');item.innerHTML='<strong>'+safe(a.full_name||data.people.find(p=>p.id===a.user_id)?.full_name||'Assigned facilitator')+'</strong>';actions(item).append(button('Remove assignment',()=>confirmAction('Remove this facilitator assignment?','remove_facilitator',{group_id:selected,user_id:a.user_id},'Facilitator assignment removed.'),{danger:true}));assignmentSection.append(item)}
 }
 const historySection=section(data.is_admin?'Administrator: approval and activity history':'Approval and activity history','approval-history');
 historySection.insertAdjacentHTML('beforeend','<p class="muted">Latest 200 accessible changes. History begins when Build 3 setup is installed; earlier decisions are not reconstructed.</p>');
 const historyList=document.createElement('div');historyList.className='dashboard-list';historySection.append(historyList);
 const labels={profiles:'Account access',group_facilitators:'Facilitator assignment',group_subscriptions:'Group membership',group_meetings:'Meeting',group_announcements:'Announcement'},verbs={insert:'created',update:'updated',delete:'removed'};
 for(const h of data.history){const [table,operation]=h.kind.split(':'),item=document.createElement('article'),a=h.after_value,b=h.before_value;let detail='';
  if(table==='profiles')detail=(a?.name||b?.name||'Account')+': '+(b?.approved?'approved':'pending or suspended')+' → '+(a?.approved?'approved':'pending or suspended')+'; role '+(a?.role||'');
  else if(table==='group_subscriptions')detail=(b?.membership_status||'none')+' → '+(a?.membership_status||'left group');
  else if(a?.title||b?.title)detail=a?.title||b?.title;
  const group=data.groups.find(g=>g.id===h.group_id);
  item.innerHTML=`<strong>${safe(labels[table]||'Group activity')} ${safe(verbs[operation]||'changed')}</strong><p>${safe(h.actor_name)} · ${safe(time(h.occurred_at))}${group?' · '+safe(group.name):''}</p><p>${safe(detail)}</p>`;historyList.append(item);
 }
 if(!data.history.length)historyList.textContent='No recorded changes yet.';
 // Drafts are kept only in memory, scoped to the signed-in user and group.
 const saved=drafts.get(draftKey());if(saved)for(const [id,values] of Object.entries(saved)){const f=el.querySelector('#'+id);if(f)for(const [k,v] of Object.entries(values)){const field=f.elements.namedItem(k);if(field)field.value=v}}
}
window.addEventListener('cf:access',()=>{
 capture();snapshot=null;generation++;
 if(!api.signedIn){drafts.clear();owner='';selected='';message=''}
 if(root())note(busy?'Saving your change…':api.checking?'Checking facilitator access…':'Refreshing facilitator access…');
 if(root()&&!busy&&!queued){queued=true;queueMicrotask(()=>{queued=false;void render()})}
});
return {render};
})();
