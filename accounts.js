/* Private, paginated account management. No account directory data is stored on-device. */
window.cfAccounts=(()=>{
'use strict';
const api=window.cfAccount,root=()=>document.getElementById('accounts-admin');
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const admin=()=>api.profile?.approved&&api.profile.role==='admin';
let owner=null,seq=0,rows=[],roles=[],total=0,page=1,query='',role='',approval='all',sort='name_asc',loading=false,busy=false,loaded=false,notice='',timer=null;
const drafts=new Map(),expanded=new Set();
function reset(id){owner=id;rows=[];roles=[];total=0;page=1;query='';role='';approval='all';sort='name_asc';notice='';loaded=false;drafts.clear();expanded.clear();clearTimeout(timer)}
const option=(value,label,current)=>`<option value="${safe(value)}" ${value===current?'selected':''}>${safe(label)}</option>`;
function draw(){
 const el=root();if(!el)return;
 const focused=el.contains(document.activeElement)?document.activeElement:null,name=focused?.name,start=focused?.selectionStart;
 el.innerHTML='<button class="back" data-account-back>‹ My Account</button><h1>Manage accounts</h1>';
 el.querySelector('[data-account-back]').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Account'}));
 if(!admin()){
  el.insertAdjacentHTML('beforeend','<p role="status">'+(api.checking?'Checking administrator access…':'Sign in with an approved administrator account to manage participants.')+'</p>');return;
 }
 el.insertAdjacentHTML('beforeend',`<p>Find a participant, then open their editing controls to correct a church role or review account access.</p><div class="account-directory-controls"><label>Search name, church, or email<input name="account_search" type="search" maxlength="200" autocomplete="off" value="${safe(query)}"></label><label>Church role<select name="account_church_role">${option('','All church roles',role)}${roles.map(r=>option(r,r,role)).join('')}</select></label><label>Approval status<select name="account_approval">${option('all','All accounts',approval)}${option('pending','Pending approval',approval)}${option('approved','Approved',approval)}</select></label><label>Sort accounts<select name="account_sort">${[['name_asc','Name A–Z'],['name_desc','Name Z–A'],['church_role','Church role'],['church','Church name']].map(([v,t])=>option(v,t,sort)).join('')}</select></label></div><div class="account-directory-actions"><button data-account-refresh ${busy||loading?'disabled':''}>Refresh accounts</button><button data-account-clear ${busy?'disabled':''}>Clear filters</button></div><p role="status" aria-live="polite">${safe(notice|| (loading?'Loading accounts…':loaded?(total?`Showing ${(page-1)*25+1}–${Math.min(page*25,total)} of ${total} accounts.`:'No accounts match these filters.') :''))}</p><div data-account-results></div>`);
 el.querySelector('[name=account_search]').oninput=e=>{query=e.target.value;page=1;clearTimeout(timer);timer=setTimeout(()=>{void load()},300)};
 for(const [field,apply] of [['account_church_role',v=>role=v],['account_approval',v=>approval=v],['account_sort',v=>sort=v]])el.querySelector('[name='+field+']').onchange=e=>{apply(e.target.value);page=1;clearTimeout(timer);void load()};
 el.querySelector('[data-account-refresh]').onclick=()=>{clearTimeout(timer);void load()};
 el.querySelector('[data-account-clear]').onclick=()=>{query='';role='';approval='all';sort='name_asc';page=1;clearTimeout(timer);void load()};
 const list=el.querySelector('[data-account-results]');
 if(!loading)for(const p of rows){
  const item=document.createElement('article');item.className='account-directory-card';
  item.innerHTML=`<h2>${safe(p.full_name||'Unnamed account')}</h2><p>${safe(p.church_name)}<br>${safe(p.ministry_role||'Church role not provided')}</p><p>${safe(p.email)}${p.phone?'<br>'+safe(p.phone):''}</p><p class="status-badge">${p.approved?'Approved':'Pending approval'} / ${safe(p.role)}</p><details ${expanded.has(p.id)?'open':''}><summary>Edit participant</summary><div data-account-edit></div></details>`;
  const details=item.querySelector('details');details.ontoggle=()=>{if(details.open)expanded.add(p.id);else expanded.delete(p.id)};
  const edit=item.querySelector('[data-account-edit]'),draft=drafts.get(p.id)||{};
  const form=document.createElement('form');form.innerHTML=api.churchRoleField(draft.ministry_role??p.ministry_role)+'<p class="muted">Changing church role does not grant group access. Incompatible Connect Group or Sweet &amp; Savvy eligibility is removed.</p><button class="primary">Save church role</button>';
  form.onchange=()=>drafts.set(p.id,{...(drafts.get(p.id)||{}),ministry_role:new FormData(form).get('ministry_role'),expected_ministry_role:draft.expected_ministry_role??p.ministry_role});
  form.onsubmit=e=>{e.preventDefault();const value=new FormData(form).get('ministry_role');if(!confirm('Change church role for '+(p.full_name||p.id)+' to '+value+'?'))return;void perform(()=>api.req('/rest/v1/rpc/cf7_set_church_role','POST',{target_user:p.id,new_ministry_role:value,expected_ministry_role:drafts.get(p.id)?.expected_ministry_role??p.ministry_role}),p.id,'Church role saved.')};edit.append(form);
  if(p.id!==api.profile.id){
   const access=draft.access||p,f=document.createElement('form');
   f.innerHTML=`<label>Account access role<select name="role">${[['member','Registered user'],['facilitator','Connect Group facilitator'],['admin','Administrator']].map(([v,t])=>option(v,t,access.role)).join('')}</select></label><label><input type="checkbox" name="approved" ${access.approved?'checked':''}> Approved for general account access</label><label><input type="checkbox" name="connect_group_access" ${access.connect_group_access?'checked':''}> Pastor eligible for Connect Groups</label><label><input type="checkbox" name="sweet_savvy_access" ${access.sweet_savvy_access?'checked':''}> Verified pastor’s wife — Sweet &amp; Savvy access</label><button class="primary">Save access</button>`;
   const values=()=>{const d=new FormData(f);return{role:d.get('role'),approved:d.has('approved'),connect_group_access:d.has('connect_group_access'),sweet_savvy_access:d.has('sweet_savvy_access')}};
   f.onchange=()=>drafts.set(p.id,{...(drafts.get(p.id)||{}),access:values()});
   f.onsubmit=e=>{e.preventDefault();const v=values();if(!confirm('Change access for '+(p.full_name||p.id)+'?'))return;void perform(()=>api.req('/rest/v1/rpc/cf8_set_account_access','POST',{target_user:p.id,new_role:v.role,new_approved:v.approved,new_connect_access:v.connect_group_access,new_sweet_savvy_access:v.sweet_savvy_access}),p.id,'Account access saved.')};edit.append(f);
  }
  list.append(item);
 }
 if(loaded&&total>25){
  const controls=document.createElement('div');controls.className='account-directory-pages';controls.innerHTML=`<button data-account-previous ${page<=1||busy||loading?'disabled':''}>Previous page</button><span>Page ${page} of ${Math.ceil(total/25)}</span><button data-account-next ${page*25>=total||busy||loading?'disabled':''}>Next page</button>`;
  controls.querySelector('[data-account-previous]').onclick=()=>{page--;void load()};controls.querySelector('[data-account-next]').onclick=()=>{page++;void load()};el.append(controls);
 }
 if(busy)el.querySelectorAll('input,select,button').forEach(x=>x.disabled=true);
 if(name){const input=el.querySelector('[name="'+name+'"]');if(input){input.focus();if(typeof start==='number'&&input.setSelectionRange&&['search','text'].includes(input.type))input.setSelectionRange(start,start)}}
}
async function load(preserveNotice=false){
 if(!preserveNotice)notice='';
 if(!admin()){draw();return}const id=api.profile.id;if(owner!==id)reset(id);const ticket=++seq;loading=true;draw();
 const params=new URLSearchParams({search_text:query,church_role:role,approval,sort_order:sort,page_number:String(page)});
 try{const result=await api.req('/rest/v1/rpc/cf23_admin_accounts?'+params);if(ticket!==seq||!admin()||api.profile.id!==id)return;rows=result.accounts;roles=result.church_roles;total=result.total;page=result.page;loaded=true}
 catch(e){if(ticket===seq){rows=[];loaded=false;notice=e.message||'Accounts could not load. Please retry.'}}
 finally{if(ticket===seq){loading=false;draw()}}
}
async function perform(action,target,success){
 if(busy||!admin())return;const id=api.profile.id;busy=true;notice='Saving…';draw();
 try{await action();if(!admin()||api.profile.id!==id)return;drafts.delete(target);notice=success}
 catch(e){if(api.profile?.id===id)notice=e.message||'Could not save. Refresh accounts before retrying.'}
 finally{busy=false;if(root()&&admin()&&api.profile.id===id)await load(true);else draw()}
}
function render(){if(api.profile&&api.profile.id!==owner)reset(api.profile.id);draw();if(admin())void load()}
window.addEventListener('cf:access',()=>{++seq;loading=false;if((api.profile&&api.profile.id!==owner)||(!api.signedIn&&!api.checking)||(api.profile&&!admin()))reset(api.profile?.id||null);if(root()){draw();if(admin()&&!busy)void load()}});
return{render};
})();
