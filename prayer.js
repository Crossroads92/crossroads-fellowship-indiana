/* Prayer content stays in the authenticated app; it is never saved in browser storage. */
window.cfPrayer=(()=>{
'use strict';
const api=window.cfAccount,root=()=>document.getElementById('prayer-requests');
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nav=page=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:page}));
const approved=()=>api.profile?.approved,admin=()=>approved()&&api.profile.role==='admin';
let owner=null,seq=0,view='shared',page=1,total=0,rows=[],groups=[],draft=null,loading=false,busy=false,notice='';
function reset(id){owner=id;rows=[];groups=[];draft=null;page=1;total=0;notice=''}
function audienceText(){
 if(draft?.audience==='fellowship')return 'After administrator approval, all approved registered users can read this request. Until then, only you and Crossroads administrators can see it. Edits require another review.';
 if(draft?.audience==='group'){const g=groups.find(g=>g.kind+':'+g.id===draft.group_key);return g?'Shared with '+g.name+', including its approved members and assigned leaders, and Crossroads administrators.':'Choose one of your approved groups. Crossroads administrators can also read group requests.'}
 return 'Only you and Crossroads administrators can read this request.';
}
function capture(form){draft={...draft,...Object.fromEntries(new FormData(form))}}
function draw(){
 const el=root();if(!el)return;const focus=el.contains(document.activeElement)?document.activeElement:null,name=focus?.name,start=focus?.selectionStart;
 el.innerHTML='<button class="back" data-prayer-home>‹ Home</button><h1>Prayer requests</h1>';
 el.querySelector('[data-prayer-home]').onclick=()=>nav('Home');
 if(!approved()){el.insertAdjacentHTML('beforeend','<p role="status">'+(api.checking?'Checking account access…':'Prayer requests are available to approved registered users.')+'</p><button class="primary" data-prayer-account>My Account</button>');el.querySelector('[data-prayer-account]').onclick=()=>nav('Account');return}
 if(view==='review'&&!admin()){el.insertAdjacentHTML('beforeend','<p>Administrator access is required to review fellowship-wide requests.</p>');return}
 el.insertAdjacentHTML('beforeend','<p>Pray for one another. Choose who can read each request before sharing it.</p><div class="prayer-tabs"></div><p role="status" aria-live="polite">'+safe(notice|| (loading?'Loading prayer requests…':''))+'</p>');
 const tabs=el.querySelector('.prayer-tabs');
 for(const [value,label] of [['shared','Shared with me'],['mine','My requests'],...(admin()?[['review','Review fellowship requests']]:[])]){
  const button=document.createElement('button');button.textContent=label;button.setAttribute('aria-pressed',String(view===value));button.disabled=busy;button.onclick=()=>{view=value;page=1;notice='';void load()};tabs.append(button);
 }
 const refresh=document.createElement('button');refresh.textContent='Refresh requests';refresh.disabled=busy||loading;refresh.onclick=()=>{notice='';void load()};tabs.append(refresh);
 if(!draft){const add=document.createElement('button');add.className='primary';add.textContent='New prayer request';add.disabled=busy||loading;add.onclick=()=>{draft={id:crypto.randomUUID(),title:'',body:'',audience:'administrators',group_key:'',expected_revision:null};draw()};el.append(add)}
 if(draft){
  el.insertAdjacentHTML('beforeend',`<section class="prayer-compose"><h2>${draft.expected_revision?'Edit prayer request':'New prayer request'}</h2><form id="prayer-form"><label>Title<input name="title" maxlength="140" required value="${safe(draft.title)}"></label><label>Prayer request<textarea name="body" rows="6" maxlength="5000" required>${safe(draft.body)}</textarea></label><label>Who can read this request?<select name="audience"><option value="administrators">Crossroads administrators only</option><option value="group" ${groups.length?'':'disabled'}>One of my approved groups</option><option value="fellowship">All approved registered users (administrator review required)</option></select></label><div data-prayer-group></div><p class="note" data-prayer-audience></p><p class="muted">Share only personal details you have permission to share. Prayer requests stay inside the app.</p><button class="primary" data-prayer-submit>${draft.audience==='fellowship'?'Submit for administrator review':'Share request'}</button> <button type="button" class="back" data-prayer-cancel>Cancel</button></form></section>`);
  const form=el.querySelector('#prayer-form');form.querySelector('[name=audience]').value=draft.audience;
  if(draft.audience==='group'){
   form.querySelector('[data-prayer-group]').innerHTML='<label>Approved group<select name="group_key" required><option value="">Choose a group</option>'+groups.map(g=>'<option value="'+safe(g.kind+':'+g.id)+'">'+safe(g.name)+' ('+(g.kind==='connect_group'?'Connect Group':'Sweet &amp; Savvy')+')</option>').join('')+'</select></label>';
   form.querySelector('[name=group_key]').value=draft.group_key;
  }
  form.querySelector('[data-prayer-audience]').textContent=audienceText();
  form.oninput=()=>capture(form);
  form.querySelector('[name=audience]').onchange=()=>{capture(form);draft.group_key='';draw()};
  if(form.querySelector('[name=group_key]'))form.querySelector('[name=group_key]').onchange=()=>{capture(form);form.querySelector('[data-prayer-audience]').textContent=audienceText()};
  form.querySelector('[data-prayer-cancel]').onclick=()=>{draft=null;draw()};
  form.onsubmit=e=>{e.preventDefault();capture(form);const [kind,gid]=(draft.group_key||'').split(':');const payload={id:draft.id,title:draft.title.trim(),body:draft.body.trim(),audience:draft.audience==='group'?kind:draft.audience,group_id:draft.audience==='group'?gid:null,expected_revision:draft.expected_revision};
   void perform('save',payload,result=>{draft=null;view='mine';page=1;return result.review_status==='pending'?'Submitted for administrator review. Only you and Crossroads administrators can see it until approval.':'Prayer request shared with your selected audience.'})};
 }
 const section=document.createElement('section');section.className='prayer-list';section.innerHTML='<h2>'+({shared:'Shared with me',mine:'My requests',review:'Awaiting administrator review'})[view]+'</h2>';el.append(section);
 if(!loading){
  if(!rows.length)section.insertAdjacentHTML('beforeend','<p>'+ (view==='review'?'No fellowship-wide requests are awaiting review.':view==='mine'?'You have not submitted any prayer requests yet.':'No prayer requests have been shared with you yet.')+'</p>');
  for(const r of rows){
   const own=r.author_id===api.profile.id,item=document.createElement('article');item.className='prayer-card';
   const status=r.state==='withdrawn'?'Withdrawn':r.review_status==='pending'?'Awaiting administrator review':r.review_status==='declined'?'Changes requested':r.state==='answered'?'Answered':'Shared';
   item.innerHTML='<p class="status-badge">'+safe(status)+'</p><h3>'+safe(r.title)+'</h3><p class="muted">'+safe(r.author_name||'Crossroads participant')+(r.author_church?' / '+safe(r.author_church):'')+'<br>'+safe(r.audience_label)+'<br>'+safe(new Date(r.created_at).toLocaleDateString())+'</p><p class="prayer-body">'+safe(r.body)+'</p>'+(r.feedback?'<p class="note"><strong>Administrator feedback:</strong> '+safe(r.feedback)+'</p>':'');
   const actions=document.createElement('div');actions.className='prayer-actions';item.append(actions);
   const action=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;actions.append(b)};
   if(own&&r.state!=='withdrawn'){
    action('Edit request',()=>{draft={id:r.id,title:r.title,body:r.body,audience:['connect_group','sweet_group'].includes(r.audience)?'group':r.audience,group_key:r.connect_group_id?'connect_group:'+r.connect_group_id:r.sweet_group_id?'sweet_group:'+r.sweet_group_id:'',expected_revision:r.revision};draw();el.querySelector('.prayer-compose')?.scrollIntoView({block:'start'})});
    if(r.state==='open')action('Mark answered',()=>{void perform('answered',{id:r.id,expected_revision:r.revision},()=> 'Prayer request marked answered.')});
   }
   if((own||admin())&&r.state!=='withdrawn')action(own?'Withdraw request':'Remove from shared requests',()=>{if(confirm('Withdraw this prayer request? It will remain in the author’s requests and administrator records, but will no longer be shared.'))void perform('withdraw',{id:r.id,expected_revision:r.revision},()=> 'Prayer request withdrawn from sharing.')});
   if(admin()&&r.audience==='fellowship'&&r.review_status==='pending'&&r.state!=='withdrawn'){
    const review=document.createElement('form');review.className='prayer-review';review.innerHTML='<h4>Review fellowship-wide sharing</h4><label>Decision<select name="decision"><option value="approve">Approve sharing with all approved registered users</option><option value="decline">Request changes</option></select></label><label>Feedback for the author<textarea name="feedback" rows="3" maxlength="2000"></textarea></label><p class="muted">Provide feedback when requesting changes. Approving makes this request visible to all approved registered users.</p><button class="primary">Save review</button>';
    review.onsubmit=e=>{e.preventDefault();const f=new FormData(review);void perform('review',{id:r.id,expected_revision:r.revision,decision:f.get('decision'),feedback:f.get('feedback')},()=> 'Review saved. The author can see the status and feedback.')};item.append(review);
   }
   section.append(item);
  }
 }
 if(total>25){const pages=document.createElement('div');pages.className='prayer-actions';pages.innerHTML=`<button data-prayer-prev ${page<=1||loading?'disabled':''}>Previous page</button><span>Page ${page} of ${Math.ceil(total/25)}</span><button data-prayer-next ${page*25>=total||loading?'disabled':''}>Next page</button>`;pages.querySelector('[data-prayer-prev]').onclick=()=>{page--;void load()};pages.querySelector('[data-prayer-next]').onclick=()=>{page++;void load()};el.append(pages)}
 if(busy)el.querySelectorAll('input,textarea,select,button').forEach(x=>x.disabled=true);
 if(name){const field=el.querySelector('[name="'+name+'"]');if(field){field.focus();if(typeof start==='number'&&field.setSelectionRange&&(!field.type||['text','textarea'].includes(field.type)))field.setSelectionRange(start,start)}}
}
async function load(){
 if(!approved()||(view==='review'&&!admin())){draw();return}const id=api.profile.id;if(owner!==id)reset(id);const ticket=++seq;loading=true;draw();
 try{const result=await api.req('/rest/v1/rpc/cf24_prayer_list?'+new URLSearchParams({view_name:view,page_number:String(page)}));if(ticket!==seq||!approved()||api.profile.id!==id)return;rows=result.requests;groups=result.groups;total=result.total;page=result.page}
 catch(e){if(ticket===seq){rows=[];total=0;notice=e.message||'Prayer requests could not load. Please retry.'}}
 finally{if(ticket===seq){loading=false;draw()}}
}
async function perform(action,payload,success){
 if(busy||!approved())return;const id=api.profile.id;busy=true;notice='Saving…';draw();
 try{const result=await api.req('/rest/v1/rpc/cf24_prayer_action','POST',{action,payload});if(!approved()||api.profile.id!==id)return;notice=success(result)}
 catch(e){if(api.profile?.id===id)notice=e.message||'Could not save. Refresh before retrying.'}
 finally{busy=false;if(root()&&approved()&&api.profile.id===id)await load();else draw()}
}
function render(initial='shared'){if(api.profile&&api.profile.id!==owner)reset(api.profile.id);view=initial;draw();if(approved())void load()}
window.addEventListener('cf:access',()=>{++seq;loading=false;if((api.profile&&api.profile.id!==owner)||(!api.signedIn&&!api.checking)||(api.profile&&!approved()))reset(api.profile?.id||null);if(root()){draw();if(approved()&&!busy)void load()}});
return{render};
})();
