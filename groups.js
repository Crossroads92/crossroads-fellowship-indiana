window.cfGroups=(()=>{
'use strict';
const api=window.cfAccount,root=()=>document.getElementById('groups');
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const programLinks=()=>{const p=api.profile;return p?.approved&&(p.sweet_savvy_access||p.role==='admin')?'<h1>Groups</h1><article class="sweet-savvy-entry" data-private><h2>Sweet &amp; Savvy Connections</h2><p>Friendship, prayer, and encouragement for pastors’ wives.</p><button class="primary" data-sweet-savvy>Open Sweet &amp; Savvy</button></article>':'<h1>Groups</h1>'};
let mine=false,generation=0,queued=false,working=false;
async function render(){
 const el=root();if(!el)return;el.onclick=event=>{if(event.target.closest('[data-sweet-savvy]'))window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'SweetSavvy'}))};const ticket=++generation,accessEpoch=api.epoch,p=api.profile,approved=!!p?.approved&&(p.connect_group_access===true||['admin','facilitator'].includes(p.role));
 el.innerHTML=programLinks()+'<h2>Pastors Connect Groups</h2><p>You do not have to do ministry alone. Find a group for prayer, encouragement and mentoring.</p><p role="status">Loading groups…</p>';
 const current=()=>root()===el&&ticket===generation&&accessEpoch===api.epoch;
 try{
  const groups=await api.req('/rest/v1/connect_groups?select=id,name,region,description,facilitator_name,meeting_schedule,meeting_location,status&order=name','GET',undefined,true);
  if(!current())return;
  let contacts=[],subs=[],meetings=[],announcements=[],warning='',privateLoaded=false,setup=false;
  draw();
  if(approved){
   try{
    const [contactResult,memberResult]=await Promise.all([
     api.req('/rest/v1/facilitator_contacts?select=group_id,phone,email'),
     api.req('/rest/v1/rpc/cf3_member_snapshot').catch(error=>{
      if(['PGRST202','42883'].includes(error.code)||error.status===404)return null;throw error;
     })
    ]);
    contacts=contactResult;setup=memberResult?.version===3;
    if(setup){subs=memberResult.memberships;meetings=memberResult.meetings;announcements=memberResult.announcements}
    else warning='Membership requests will be available after Build 3 setup is completed.';
   }catch{contacts=[];subs=[];warning='Private group details could not be loaded. Public groups are still available.'}
   if(!current()||api.profile?.id!==p.id||!api.profile?.approved)return;
   privateLoaded=true;draw();
  }
  function draw(){
   if(!current())return;
   const privateReady=privateLoaded&&approved&&api.profile?.id===p.id&&api.profile?.approved;
   el.innerHTML=programLinks()+'<h2>Pastors Connect Groups</h2><p>You do not have to do ministry alone.</p>'+
    (privateReady?'<div class="choices" data-private><button id="all-groups">All groups</button><button id="my-groups">My Connect Groups</button></div>':'<p class="note">'+safe(api.checking?'Checking account access. Public groups are available.':approved&&!privateLoaded?'Loading private group details…':p?.approved?'Pastors Connect Groups are reserved for pastors whose eligibility has been confirmed by Crossroads. Your account can use ministry resources, submit articles, and register for other events.':'Sign in with an approved pastor account to request Connect Group membership.')+'</p>')+
    (warning?'<p class="note" role="status">'+safe(warning)+'</p>':'')+'<p id="group-status" role="status" aria-live="polite"></p><div id="group-list"></div>';
   if(privateReady&&['admin','facilitator'].includes(p.role)){
    const b=document.createElement('button');b.className='primary';b.dataset.private='';b.textContent='Open facilitator dashboard';b.onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Facilitator'}));el.querySelector('#group-list').before(b);
   }
   const list=el.querySelector('#group-list');
   for(const g of groups.filter(g=>!mine||!privateReady||subs.some(s=>s.group_id===g.id))){
    const sub=privateReady&&subs.find(s=>s.group_id===g.id),contact=privateReady&&contacts.find(c=>c.group_id===g.id),item=document.createElement('article');
    item.innerHTML=`<h2>${safe(g.name)}</h2><p>${safe(g.region)}</p><p>${safe(g.description)}</p><p><strong>${safe(g.facilitator_name||'Facilitator to be announced')}</strong></p><p>${safe(g.meeting_schedule||'Schedule to be confirmed')}<br>${safe(g.meeting_location||'Location to be confirmed')}</p>${g.status==='coming_soon'?'<p>Coming soon</p>':''}${contact?`<p data-private>${safe(contact.phone)} ${safe(contact.email)}</p>`:''}`;
    if(sub)item.insertAdjacentHTML('beforeend','<p class="status-badge" data-private>'+safe({pending:'Membership pending',approved:'Membership approved',declined:'Membership request declined'}[sub.membership_status]||'Membership pending')+'</p>');
    if(privateReady&&setup&&!working&&(sub||g.status==='active')){
     const button=document.createElement('button');button.dataset.private='';button.className='primary';
     const leaving=sub&&sub.membership_status!=='declined';
     button.textContent=leaving?(sub.membership_status==='pending'?'Cancel request':'Leave group'):(sub?'Request membership again':'Request membership');
     button.onclick=async()=>{
      if(working||!current()||api.profile?.id!==p.id)return;
      working=true;button.disabled=true;button.textContent='Working…';
      let status='';
      try{await api.req('/rest/v1/rpc/cf3_action','POST',{action:leaving?'leave_group':'request_membership',payload:{group_id:g.id}});status=leaving?'You have left the group or cancelled your request.':'Membership requested. A facilitator will review it.'}
      catch(error){status=error.name==='AbortError'?'Request timed out. Refresh to check its status before retrying.':error.message}
      finally{working=false;await render();const out=root()?.querySelector('#group-status');if(out)out.textContent=status}
     };item.append(button);
    }
    if(privateReady&&sub?.membership_status==='approved'){
     const content=document.createElement('section');content.dataset.private='';
     const groupMeetings=meetings.filter(m=>m.group_id===g.id),groupAnnouncements=announcements.filter(a=>a.group_id===g.id);
     content.innerHTML='<h3>Group meetings</h3>'+(groupMeetings.length?groupMeetings.map(m=>`<article><h3>${safe(m.title)}</h3><p>${safe(new Date(m.starts_at).toLocaleString())} · ${safe(m.status)}</p><p>${safe(m.location)}</p><p>${safe(m.description)}</p></article>`).join(''):'<p>No confirmed meetings have been posted.</p>')+'<h3>Group announcements</h3>'+(groupAnnouncements.length?groupAnnouncements.map(a=>`<article><h3>${safe(a.title)}</h3><p>${safe(a.body).replace(/\n/g,'<br>')}</p></article>`).join(''):'<p>No announcements have been posted.</p>');
     item.append(content);
    }
    list.append(item);
   }
   if(!list.children.length)list.textContent='No groups to display.';
   if(privateReady){el.querySelector('#all-groups').onclick=()=>{mine=false;draw()};el.querySelector('#my-groups').onclick=()=>{mine=true;draw()}}
  }
 }catch(error){if(current()){
  el.innerHTML=programLinks()+'<h2>Pastors Connect Groups</h2><p role="status">'+safe(error.name==='AbortError'?'Group request timed out. Please retry.':error.message)+'</p><button class="primary" id="retry-groups">Retry</button>';
  el.querySelector('button').onclick=()=>{void render()};
 }}
}
window.addEventListener('cf:access',()=>{
 generation++;mine=false;root()?.querySelectorAll('[data-private]').forEach(el=>el.remove());
 if(root()&&!working&&!queued){queued=true;queueMicrotask(()=>{queued=false;void render()})}
});
return {render};
})();
