/* Sweet & Savvy: private regional schedules and reviewed membership requests. */
window.cfSweetSavvy=(()=>{
'use strict';
const api=window.cfAccount,root=()=>document.getElementById('sweet-savvy');
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eligible=p=>!!p?.approved&&(p.sweet_savvy_access===true||p.role==='admin');
const navigate=page=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:page}));
const dateLabel=value=>new Date(value+'T12:00:00Z').toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
let owner=null,groups=[],gatherings=[],memberships=[],notice='',busy=false,loading=false,sequence=0,queued=false,limited=false;
const notes=new Map(),meetingDrafts=new Map();
function capture(){for(const field of root()?.querySelectorAll('[data-request-note]')||[])notes.set(field.dataset.requestNote,field.value)}
function reset(){groups=[];gatherings=[];memberships=[];notes.clear();meetingDrafts.clear();notice='';limited=false}
function draw(){
 const el=root();if(!el)return;capture();const p=api.profile;
 el.innerHTML='<button class="back" data-sweet-back>‹ Groups</button><h1>Sweet &amp; Savvy Connections</h1>';
 el.querySelector('[data-sweet-back]').onclick=()=>navigate('Groups');
 if(!eligible(p)){
  el.insertAdjacentHTML('beforeend','<p role="status">'+(api.checking?'Checking account access…':'Sweet &amp; Savvy is for pastors’ wives. Register or update your profile with the Pastor’s Wife ministry role, then verify your email to become eligible.')+'</p><button class="primary" data-sweet-account>Open My Account</button>');
  el.querySelector('[data-sweet-account]').onclick=()=>navigate('Account');return;
 }
 const admin=p.role==='admin';
 el.insertAdjacentHTML('beforeend','<section data-private><p>Friendship, prayer, and encouragement for pastors’ wives.</p><h2>2027 regional connections</h2><p>Choose a regional group and request membership. Requests are reviewed before membership is approved.</p>'+(admin?'<p class="note">Administrator view: update meeting details and approve membership requests below. Eligibility follows the Pastor’s Wife ministry role automatically. Assign group leaders in My Account → Group membership approvals.</p>':'')+'<p role="status" aria-live="polite">'+safe(notice)+'</p><button class="back" data-sweet-refresh '+(busy||loading?'disabled':'')+'>'+(loading?'Loading Sweet & Savvy…':'Refresh groups')+'</button><div class="sweet-savvy-grid" data-sweet-list></div>'+(limited?'<p class="note">Showing the latest 200 membership records. Refresh after reviewing requests.</p>':'')+'</section>');
 el.querySelector('[data-sweet-refresh]').onclick=()=>{void load()};
 const list=el.querySelector('[data-sweet-list]');
 for(const group of groups){
  const dates=gatherings.filter(d=>d.group_id===group.id),own=memberships.find(m=>m.group_id===group.id&&m.user_id===p.id),card=document.createElement('article');card.className='sweet-savvy-card';
  const labels={pending:'Request pending approval',approved:'Membership approved',declined:'Request declined',cancelled:'Request cancelled'};
  card.innerHTML='<h2>'+safe(group.name)+'</h2>'+(group.region!==group.name?'<p class="status-badge">'+safe(group.region)+'</p>':'')+'<p>'+safe(group.description)+'</p><ul class="sweet-savvy-dates">'+dates.map(d=>'<li><time datetime="'+safe(d.meeting_date)+'">'+safe(dateLabel(d.meeting_date))+'</time><p>Time: '+safe(d.meeting_time||'To be announced')+'<br>Location: '+safe(d.location||'To be announced')+'</p></li>').join('')+'</ul><p class="muted">'+(dates.some(d=>d.meeting_time||d.location)?'Additional meeting details will be shared as they are confirmed.':'Times and locations to be announced.')+'</p>'+(own?'<p class="status-badge">'+safe(labels[own.status]||own.status)+'</p>'+(own.feedback?'<p class="submission-text">'+safe(own.feedback)+'</p>':''):'');
  if(p.sweet_savvy_access===true){
   const leaving=own&&['pending','approved'].includes(own.status),button=document.createElement('button');button.className='primary';button.disabled=busy||loading;
   button.textContent=leaving?(own.status==='approved'?'Leave group':'Cancel request'):(own?'Request again':'Request to join');
   button.onclick=()=>{void run(()=>api.req('/rest/v1/rpc/cf8_sweet_savvy_action','POST',{action:leaving?'leave_group':'request_membership',payload:{group_id:group.id}}),leaving?'Your request or membership has been cancelled.':'Membership request saved. You can see its status below.')};card.append(button);
  }
  if(admin){
   const editor=document.createElement('details');editor.className='sweet-savvy-editor';editor.open=dates.some(d=>meetingDrafts.has(d.id));editor.innerHTML='<summary>Manage meeting details</summary><p>Enter a time or time range, including the time zone where helpful. Leave a field blank to show “To be announced.”</p>';
   for(const meeting of dates){
    const draft=meetingDrafts.get(meeting.id)||{meeting_time:meeting.meeting_time,location:meeting.location,revision:meeting.details_revision},form=document.createElement('form');form.className='sweet-savvy-meeting-form';form.setAttribute('aria-label','Meeting details for '+dateLabel(meeting.meeting_date));
    form.innerHTML='<h3>'+safe(dateLabel(meeting.meeting_date))+'</h3><label>Meeting time<input name="meeting_time" type="text" maxlength="100" placeholder="e.g., 10:00–11:30 a.m. Eastern" value="'+safe(draft.meeting_time)+'"></label><label>Meeting location<textarea name="location" maxlength="300" rows="3" placeholder="Venue name and address">'+safe(draft.location)+'</textarea></label><button class="primary" '+(busy||loading?'disabled':'')+'>Save meeting details</button><button type="button" class="back" data-discard '+(busy||loading?'disabled':'')+'>Discard changes</button>';
    form.oninput=()=>{const values=new FormData(form);meetingDrafts.set(meeting.id,{meeting_time:values.get('meeting_time'),location:values.get('location'),revision:draft.revision})};
    form.querySelector('[data-discard]').onclick=()=>{meetingDrafts.delete(meeting.id);draw()};
    form.onsubmit=event=>{event.preventDefault();const values=new FormData(form);void run(async()=>{await api.req('/rest/v1/rpc/cf8_update_sweet_savvy_meeting','POST',{gathering_id:meeting.id,expected_revision:draft.revision,new_meeting_time:values.get('meeting_time'),new_location:values.get('location')});meetingDrafts.delete(meeting.id)},'Meeting details saved. Approved pastors’ wives can see the updated schedule.')};editor.append(form);
   }
   card.append(editor);
   const pending=memberships.filter(m=>m.group_id===group.id&&m.status==='pending'),section=document.createElement('section');section.innerHTML='<h3>Membership requests</h3>'+(pending.length?'':'<p>No pending requests.</p>');
   for(const member of pending){
    const key=member.group_id+'|'+member.user_id,form=document.createElement('form');form.className='sweet-savvy-review';form.innerHTML='<p><strong>'+safe(member.profiles?.full_name||'Registered member')+'</strong><br>'+safe(member.profiles?.church_name||'')+'</p><label>Decision<select name="status" required><option value="approved">Approve membership</option><option value="declined">Decline request</option></select></label><label>Note to the member (optional)<textarea name="feedback" maxlength="2000" rows="3" data-request-note="'+safe(key)+'">'+safe(notes.get(key)||'')+'</textarea></label><button class="primary" '+(busy||loading?'disabled':'')+'>Save membership decision</button>';
    form.oninput=capture;form.onsubmit=event=>{event.preventDefault();const values=new FormData(form);void run(()=>api.req('/rest/v1/rpc/cf8_sweet_savvy_action','POST',{action:'review_membership',payload:{group_id:group.id,user_id:member.user_id,expected_revision:member.revision,status:values.get('status'),feedback:values.get('feedback')}}),'Decision saved. The member can see the status and note.')};section.append(form);
   }
   card.append(section);
  }
  list.append(card);
 }
 if(!groups.length)list.innerHTML='<p>'+(loading?'Loading regional groups…':'No regional groups are available. Refresh to retry.')+'</p>';
}
async function load(){
 const el=root(),p=api.profile;if(!el)return;if(!eligible(p)){++sequence;loading=false;draw();return}
 if(owner!==p.id){reset();owner=p.id}const ticket=++sequence;loading=true;draw();
 try{
  const admin=p.role==='admin';
  const [groupRows,dateRows,memberRows]=await Promise.all([
   api.req('/rest/v1/sweet_savvy_groups?select=id,name,region,description,active&active=eq.true&order=sort_order,name&limit=100'),
   api.req('/rest/v1/sweet_savvy_gatherings?select=id,group_id,meeting_date,meeting_time,location,details_revision&order=meeting_date&limit=1000'),
   api.req('/rest/v1/sweet_savvy_memberships?select=group_id,user_id,status,feedback,revision,requested_at'+(admin?',profiles:profiles!sweet_savvy_memberships_user_id_fkey(full_name,church_name)':'')+(admin?'':'&user_id=eq.'+p.id)+'&order=requested_at.desc&limit=201')
  ]);
  if(ticket!==sequence||!eligible(api.profile)||api.profile.id!==p.id)return;
  groups=groupRows;gatherings=dateRows;limited=memberRows.length>200;memberships=memberRows.slice(0,200);
 }catch(error){if(ticket===sequence){groups=[];gatherings=[];memberships=[];notice=error.message||'Sweet & Savvy could not load. Refresh to retry.'}}
 finally{if(ticket===sequence){loading=false;draw()}}
}
async function run(action,success){
 if(busy||!eligible(api.profile))return;capture();busy=true;notice='Saving…';draw();const actor=api.profile.id;
 try{await action();if(api.profile?.id!==actor)throw Error('Your account changed. Refresh before continuing.');notice=success}
 catch(error){notice=error.message||'Unable to save. Refresh to check the current status.'}
 finally{busy=false;await load()}
}
function render(){draw();void load()}
window.addEventListener('cf:access',()=>{capture();++sequence;loading=false;root()?.querySelectorAll('[data-private]').forEach(el=>el.remove());if(root()){draw();if(!busy&&!queued){queued=true;queueMicrotask(()=>{queued=false;void load()})}}});
return {render};
})();
