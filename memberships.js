/* Reviews are scoped by assigned group in the database. No membership or directory data is cached. */
window.cfMemberships=(()=>{
'use strict';
const api=window.cfAccount,root=()=>document.getElementById('membership-approvals'),safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data=null,owner=null,seq=0,busy=false,notice='';
const admin=()=>api.profile?.approved&&api.profile.role==='admin';
function draw(){
 const el=root();if(!el)return;el.innerHTML='<button class="back" data-membership-back>‹ My Account</button><h1>Group membership approvals</h1><p>Review requests for the groups you lead. Membership is approved individually by an assigned leader or Crossroads administrator.</p><p role="status" aria-live="polite">'+safe(notice)+'</p>';
 el.querySelector('[data-membership-back]').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Account'}));
 if(!api.profile?.approved){el.insertAdjacentHTML('beforeend','<p>Sign in with an active account to review your assigned groups.</p>');return}
 el.insertAdjacentHTML('beforeend','<button data-membership-refresh>Refresh requests</button>');el.querySelector('[data-membership-refresh]').onclick=()=>void load();
 if(!data)return;
 if(!data.groups.length)el.insertAdjacentHTML('beforeend','<p>No groups are assigned to you.</p>');
 for(const g of data.groups){
  const card=document.createElement('article');card.innerHTML='<h2>'+safe(g.name)+'</h2><p>'+safe(g.kind==='sweet'?'Sweet & Savvy':'Connect Group')+'</p>';
  const requests=data.requests.filter(r=>r.kind===g.kind&&r.group_id===g.id);
  if(!requests.length)card.insertAdjacentHTML('beforeend','<p>No pending membership requests.</p>');
  for(const r of requests){
   const form=document.createElement('form');form.innerHTML='<h3>'+safe(r.full_name||'Registered participant')+'</h3><p>'+safe(r.church_name)+'<br>'+safe(r.ministry_roles.join(', '))+'</p>'+(g.kind==='sweet'?'<label>Feedback (optional)<textarea name="feedback" maxlength="2000" rows="3"></textarea></label>':'')+'<button class="primary" name="decision" value="approved">Approve membership</button> <button class="back" name="decision" value="declined">Decline request</button>';
   form.onsubmit=e=>{e.preventDefault();const feedback=new FormData(form).get('feedback')||'';void act(()=>api.req('/rest/v1/rpc/cf27_review_request','POST',{kind:g.kind,gid:g.id,uid:r.user_id,request_version:r.request_version,decision:e.submitter.value,feedback}),'Membership review saved.')};card.append(form);
  }
  if(admin()){
   const leaders=data.leaders.filter(l=>l.kind===g.kind&&l.group_id===g.id),section=document.createElement('details');section.innerHTML='<summary>Assigned leaders</summary><p>Assigned leaders receive an in-app membership request alert and a push alert when enabled on their device.</p>';
   if(!leaders.length)section.insertAdjacentHTML('beforeend','<p>No leader is assigned. Requests remain available to Crossroads administrators.</p>');
   for(const l of leaders){const row=document.createElement('p');row.textContent=l.full_name||'Unnamed leader';const remove=document.createElement('button');remove.type='button';remove.textContent='Remove leader';remove.onclick=()=>void act(()=>api.req('/rest/v1/rpc/cf27_assign_leader','POST',{kind:g.kind,gid:g.id,uid:l.user_id,remove:true}),'Leader removed.');row.append(' ',remove);section.append(row)}
   const form=document.createElement('form');form.innerHTML='<label>Add group leader<select name="leader" required><option value="">Choose an eligible participant</option>'+data.people.filter(p=>p[g.kind]&&!leaders.some(l=>l.user_id===p.id)).map(p=>'<option value="'+safe(p.id)+'">'+safe(p.name||'Unnamed participant')+'</option>').join('')+'</select></label><button class="primary">Assign leader</button>';
   form.onsubmit=e=>{e.preventDefault();void act(()=>api.req('/rest/v1/rpc/cf27_assign_leader','POST',{kind:g.kind,gid:g.id,uid:new FormData(form).get('leader'),remove:false}),'Leader assigned.')};section.append(form);card.append(section);
  }
  el.append(card);
 }
 if(busy)el.querySelectorAll('button,input,select,textarea').forEach(e=>e.disabled=true);
}
async function load(keep=false){const id=api.profile?.id,t=++seq;if(owner!==id){data=null;owner=id}if(!keep)notice='Loading group requests…';draw();if(!api.profile?.approved)return;try{const result=await api.req('/rest/v1/rpc/cf27_group_data');if(t!==seq||api.profile?.id!==id)return;data=result;if(!keep)notice=''}catch(e){if(t===seq){data=null;notice=e.message}}finally{if(t===seq)draw()}}
async function act(fn,success){if(busy)return;busy=true;draw();const id=owner;try{await fn();if(api.profile?.id===id)notice=success}catch(e){if(api.profile?.id===id)notice=e.message}finally{busy=false;if(api.profile?.id===id)await load(true)}}
window.addEventListener('cf:access',()=>{seq++;if(owner!==api.profile?.id){owner=null;data=null;notice=''}if(root()&&!busy){if(api.profile?.approved)void load();else draw()}});
return{render:()=>void load()};
})();
