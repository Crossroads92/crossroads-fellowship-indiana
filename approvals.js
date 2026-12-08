/* Administrator-only approval queue. Records and feedback drafts stay in memory. */
window.cfApprovals=(()=>{
'use strict';
const api=window.cfAccount,root=()=>document.getElementById('approval-center');
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const allowed=()=>api.profile?.approved&&api.profile.role==='admin';
const types={connect:'Connect memberships',sweet:'Sweet & Savvy memberships',article:'Articles',prayer:'Prayer requests'};
const nav=p=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:p}));
const key=r=>[r.kind,r.id,r.group_id||''].join(':');
let owner=null,rows=[],filter='all',search='',notice='',failures=[],drafts=new Map(),loading=false,loadError=false,busy=false,seq=0,preview=null;
function clear(){loadError=false;rows=[];drafts.clear();failures=[];preview=null;notice='';filter='all';search=''}
function filtered(){const q=search.toLowerCase().trim();return rows.filter(r=>(filter==='all'||r.kind===filter)&&(!q||[r.person,r.church,r.detail,r.label].join(' ').toLowerCase().includes(q)))}
function draw(){
 const el=root();if(!el)return;
 const active=el.contains(document.activeElement)?document.activeElement:null,focusKey=active?.getAttribute('data-feedback'),wasSearch=active?.name==='approval_search',caret=active?.selectionStart;
 el.innerHTML='<button class="back" data-approval-back>‹ My Account</button><h1>Approval center</h1>';
 el.querySelector('[data-approval-back]').onclick=()=>nav('Account');
 if(!allowed()){el.insertAdjacentHTML('beforeend','<p role="status">'+(api.checking?'Checking administrator access…':'An approved administrator account is required.')+'</p>');return}
 el.insertAdjacentHTML('beforeend','<p>Review all pending approvals here. Approve items individually or review the list for Approve all.</p><p class="note">General accounts activate after email verification during beta testing. Ministry roles determine group eligibility automatically; individual memberships still require review. Article approval keeps the manuscript private until separately published with the author’s permission. Approving a prayer request shares it with all approved registered users.</p><div class="approval-tools"><label>Approval type<select name="approval_type"><option value="all">All types ('+rows.length+')</option>'+Object.entries(types).map(([k,v])=>'<option value="'+k+'">'+safe(v)+' ('+rows.filter(r=>r.kind===k).length+')</option>').join('')+'</select></label><label>Find a person or request<input name="approval_search" type="search" maxlength="200" placeholder="Name, church, group, or title" value="'+safe(search)+'"></label></div><div class="prayer-actions"><button data-approval-refresh>Refresh approvals</button><button data-approval-accounts>Manage accounts</button><button class="primary" data-approval-all></button></div><p role="status" aria-live="polite">'+safe(notice||(loading?'Loading pending approvals…':''))+'</p>');
 const select=el.querySelector('[name=approval_type]');select.value=filter;select.onchange=()=>{filter=select.value;preview=null;draw()};
 const input=el.querySelector('[name=approval_search]');input.oninput=()=>{search=input.value;preview=null;draw()};
 el.querySelector('[data-approval-refresh]').onclick=()=>{notice='';void load()};el.querySelector('[data-approval-accounts]').onclick=()=>nav('AccountsAdmin');
 const visible=filtered(),eligible=visible.filter(r=>!r.blocked),all=el.querySelector('[data-approval-all]');all.textContent='Approve all'+(filter!=='all'||search?' matching':'')+' ('+eligible.length+')';all.disabled=loading||busy||!eligible.length;all.onclick=()=>{preview=eligible.map(r=>({...r,feedback:drafts.get(key(r))||''}));draw()};
 if(failures.length)el.insertAdjacentHTML('beforeend','<section class="note"><h2>Still needs attention</h2><ul>'+failures.map(r=>'<li>'+safe(r.name)+': '+safe(r.error)+'</li>').join('')+'</ul></section>');
 if(preview){
  const panel=document.createElement('section');panel.className='approval-preview';panel.innerHTML='<h2>Review bulk approval</h2><p>Approve these '+preview.length+' items? New requests arriving later are not included. Changed or ineligible items will stay pending.</p><ul>'+preview.map(r=>'<li>'+safe(r.label)+' — '+safe(r.person)+' — '+safe(r.detail)+'</li>').join('')+'</ul><p>Articles will be approved but not published. Prayer requests will be shared fellowship-wide. Account access roles and group eligibility stay unchanged.</p><button class="primary" data-approval-confirm>Confirm '+preview.length+' approvals</button> <button data-approval-cancel>Cancel</button>';el.append(panel);
  panel.querySelector('[data-approval-confirm]').onclick=()=>{const snapshot=preview;preview=null;void approve(snapshot)};panel.querySelector('[data-approval-cancel]').onclick=()=>{preview=null;draw()};
 }
 if(!loading&&!loadError){
  el.insertAdjacentHTML('beforeend','<p>'+visible.length+' pending item'+(visible.length===1?'':'s')+(visible.length!==rows.length?' matching your filters':'')+'. '+(visible.length-eligible.length?'Some need eligibility or account review first.':'')+'</p>');
  if(!visible.length)el.insertAdjacentHTML('beforeend','<p>'+ (rows.length?'No pending approvals match these filters.':'You’re caught up. No approvals are waiting.')+'</p>');
  for(const r of visible){const card=document.createElement('article');card.className='approval-card';card.innerHTML='<small>'+safe(r.label)+' · '+safe(new Date(r.requested_at).toLocaleDateString())+'</small><h2>'+safe(r.detail||r.person)+'</h2><p>'+safe(r.person)+(r.church?' / '+safe(r.church):'')+'</p>'+(r.kind==='account'?'<p>'+safe(r.extra.email)+'</p>':'')+(r.blocked?'<p class="note">'+safe(r.blocked)+'</p>':'');
   if(r.kind==='prayer')card.insertAdjacentHTML('beforeend','<p class="prayer-body">'+safe(r.extra.body)+'</p>');
   if(r.kind==='article')card.insertAdjacentHTML('beforeend','<p class="prayer-body">'+safe(r.extra.description)+'</p><p><strong>Ministry benefit:</strong> '+safe(r.extra.benefit)+'</p>'+(r.extra.feedback?'<p><strong>Existing feedback:</strong> '+safe(r.extra.feedback)+'</p>':''));
   if(['sweet','article','prayer'].includes(r.kind)){const label=document.createElement('label');label.textContent='Feedback (optional)';const field=document.createElement('textarea');field.rows=2;field.maxLength=2000;field.setAttribute('data-feedback',key(r));field.value=drafts.get(key(r))||'';field.oninput=()=>drafts.set(key(r),field.value);label.append(field);card.append(label)}
   const actions=document.createElement('div');actions.className='prayer-actions';const button=document.createElement('button');button.className='primary';button.textContent=r.kind==='prayer'?'Approve fellowship-wide sharing':r.kind==='article'?'Approve article':'Approve';button.disabled=!!r.blocked;button.onclick=()=>{if(r.kind==='prayer'&&!confirm('Share this prayer request with all approved registered users?'))return;void approve([{...r,feedback:drafts.get(key(r))||''}])};actions.append(button);
   const details=document.createElement('button');details.textContent=r.kind==='article'?'Manuscript and full editorial review':r.kind==='prayer'?'Full prayer review':r.kind==='account'?'Account settings':r.kind==='sweet'?'Membership details':'Connect dashboard';details.onclick=()=>nav(({account:'AccountsAdmin',connect:'Facilitator',sweet:'SweetSavvy',article:'ReviewSubmissions',prayer:'PrayerReview'})[r.kind]);actions.append(details);card.append(actions);el.append(card);
  }
 }
 if(busy||loading)el.querySelectorAll('input,textarea,select,button').forEach(x=>x.disabled=true);
 const restore=wasSearch?el.querySelector('[name=approval_search]'):focusKey?[...el.querySelectorAll('[data-feedback]')].find(x=>x.getAttribute('data-feedback')===focusKey):null;
 if(restore){restore.focus();if(typeof caret==='number'&&restore.setSelectionRange)restore.setSelectionRange(caret,caret)}
}
async function load(){if(!allowed()){draw();return}const id=api.profile.id;if(owner!==id){clear();owner=id}const ticket=++seq;loading=true;loadError=false;draw();try{const result=await api.req('/rest/v1/rpc/cf25_approval_queue');if(ticket===seq&&allowed()&&api.profile.id===id){rows=result.items;for(const k of drafts.keys())if(!rows.some(r=>key(r)===k))drafts.delete(k)}}catch(e){if(ticket===seq){loadError=true;rows=[];notice=e.message||'Unable to load approvals.'}}finally{if(ticket===seq){loading=false;draw()}}}
async function approve(snapshot){
 if(busy||!allowed()||!snapshot?.length)return;const id=api.profile.id;busy=true;failures=[];notice='Approving…';draw();let count=0;
 try{for(let i=0;i<snapshot.length;i+=50){if(!allowed()||api.profile.id!==id)break;const batch=snapshot.slice(i,i+50);const result=await api.req('/rest/v1/rpc/cf25_approve','POST',{items:batch.map(r=>({kind:r.kind,id:r.id,group_id:r.group_id,token:r.token,extra:r.extra,feedback:r.feedback}))});if(!allowed()||api.profile.id!==id)return;count+=result.approved;for(const r of result.results)if(!r.ok){const original=batch.find(x=>key(x)===key(r));failures.push({name:[original?.person,original?.detail].filter(Boolean).join(' — ')||r.kind,error:r.error})}}
 if(allowed()&&api.profile.id===id)notice=count+' item'+(count===1?'':'s')+' approved.'+(failures.length?' '+failures.length+' still need attention.':'');
 }catch(e){if(api.profile?.id===id)notice=count+' approvals confirmed. '+(e.message||'Connection interrupted.')+' Refresh and review the queue before retrying.'}
 finally{busy=false;if(allowed()&&api.profile.id===id)await load();else draw()}
}
function render(){if(owner!==api.profile?.id){clear();owner=api.profile?.id}draw();if(allowed())void load()}
window.addEventListener('cf:access',()=>{++seq;loading=false;if((api.profile?.id&&owner!==api.profile.id)||(!api.signedIn&&!api.checking)||(api.profile&&!allowed())){clear();owner=api.profile?.id}if(root()){draw();if(allowed()&&!busy)void load()}});
return{render};
})();
