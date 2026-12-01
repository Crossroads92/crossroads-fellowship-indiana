window.cfGroups=(()=>{
'use strict';
const api=window.cfAccount,root=()=>document.getElementById('groups');
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let mine=false,generation=0,queued=false;
async function render(){
 const el=root();if(!el)return;const ticket=++generation,accessEpoch=api.epoch,p=api.profile,approved=!!p?.approved;
 el.innerHTML='<h1>Pastors Connect Groups</h1><p>You do not have to do ministry alone. Find a group for prayer, encouragement and mentoring.</p><p role="status">Loading groups…</p>';
 const current=()=>root()===el&&ticket===generation&&accessEpoch===api.epoch;
 try{
  // Always use an anonymous request for public groups, including when a saved session is invalid.
  const groups=await api.req('/rest/v1/connect_groups?select=id,name,region,description,facilitator_name,meeting_schedule,meeting_location,status&order=name','GET',undefined,true);
  if(!current())return;
  let contacts=[],subs=[],warning='',privateLoaded=false;
  // Render public information before waiting for private requests.
  draw();
  if(approved){
   try{[contacts,subs]=await Promise.all([
    api.req('/rest/v1/facilitator_contacts?select=group_id,phone,email'),
    api.req('/rest/v1/group_subscriptions?select=group_id,notifications_enabled&user_id=eq.'+encodeURIComponent(p.id))
   ])}catch{contacts=[];subs=[];warning='Private group details could not be loaded. Public groups are still available.'}
   if(!current()||api.profile?.id!==p.id||!api.profile?.approved)return;
   privateLoaded=true;draw();
  }
  function draw(){
   if(!current())return;
   const privateReady=privateLoaded&&approved&&!warning&&api.profile?.id===p.id&&api.profile?.approved;
   el.innerHTML='<h1>Pastors Connect Groups</h1><p>You do not have to do ministry alone.</p>'+
    (privateReady?'<div class="choices" data-private><button id="all-groups">All groups</button><button id="my-groups">My Connect Groups</button></div>':'<p class="note">'+safe(warning||(api.checking?'Checking account access. Public groups are available.':approved&&!privateLoaded?'Loading private group details…':'Sign in with an approved account to see contact information and join groups.'))+'</p>')+
    '<p id="group-status" role="status" aria-live="polite"></p><div id="group-list"></div>';
   const list=el.querySelector('#group-list');
   for(const g of groups.filter(g=>!mine||!privateReady||subs.some(s=>s.group_id===g.id))){
    const sub=privateReady&&subs.find(s=>s.group_id===g.id),contact=privateReady&&contacts.find(c=>c.group_id===g.id),item=document.createElement('article');
    item.innerHTML=`<h2>${safe(g.name)}</h2><p>${safe(g.region)}</p><p>${safe(g.description)}</p><p><strong>${safe(g.facilitator_name||'Facilitator to be announced')}</strong></p><p>${safe(g.meeting_schedule||'Schedule to be confirmed')}<br>${safe(g.meeting_location||'Location to be confirmed')}</p>${g.status==='coming_soon'?'<p>Coming soon</p>':''}${contact?`<p data-private>${safe(contact.phone)} ${safe(contact.email)}</p>`:''}`;
    if(privateReady&&(sub||g.status==='active')){
     const button=document.createElement('button');button.dataset.private='';button.className='primary';button.textContent=sub?'Leave group':'Join group';
     button.onclick=async()=>{
      if(!current()||api.profile?.id!==p.id)return;
      button.disabled=true;button.textContent='Working…';
      try{
       const filter='?group_id=eq.'+encodeURIComponent(g.id)+'&user_id=eq.'+encodeURIComponent(p.id);
       if(sub)await api.req('/rest/v1/group_subscriptions'+filter,'DELETE');
       else await api.req('/rest/v1/group_subscriptions','POST',{group_id:g.id,user_id:p.id});
       await render();
      }catch(error){await render();const status=root()?.querySelector('#group-status');if(status)status.textContent=error.message}
     };item.append(button);
    }list.append(item);
   }
   if(!list.children.length)list.textContent='No groups to display.';
   if(privateReady){el.querySelector('#all-groups').onclick=()=>{mine=false;draw()};el.querySelector('#my-groups').onclick=()=>{mine=true;draw()}}
  }
 }catch(error){if(current()){
  el.innerHTML='<h1>Pastors Connect Groups</h1><p role="status">'+safe(error.name==='AbortError'?'Group request timed out. Please retry.':error.message)+'</p><button class="primary" id="retry-groups">Retry</button>';
  el.querySelector('button').onclick=()=>{void render()};
 }}
}
window.addEventListener('cf:access',()=>{
 generation++;mine=false;
 // Synchronous removal prevents late responses or a foreground frame from restoring private UI.
 root()?.querySelectorAll('[data-private]').forEach(el=>el.remove());
 if(root()&&!queued){queued=true;queueMicrotask(()=>{queued=false;void render()})}
});
return {render};
})();
