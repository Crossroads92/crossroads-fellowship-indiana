/* Private administrator broadcasts and each registered user's inbox. */
window.cfMessages=(()=>{
'use strict';
const api=window.cfAccount,safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const root=()=>document.getElementById('messages'),nav=page=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:page}));
let owner=null,seq=0,badgeSeq=0,rows=[],adminData=null,preview=null,draft={audience:'',group_id:'',title:'',body:''},requestId=null,busy=false,loading=false,notice='',unread=0,hasMore=false;
const isAdmin=()=>api.profile?.approved&&api.profile.role==='admin';
function reset(id){owner=id;rows=[];adminData=null;preview=null;draft={audience:'',group_id:'',title:'',body:''};requestId=null;notice='';unread=0;hasMore=false}
function badge(){
 const label=unread?String(unread>99?'99+':unread):'';
 const navButton=document.querySelector('nav button[data-go="Account"]');if(navButton){let b=navButton.querySelector('[data-message-badge]');if(!b){b=document.createElement('span');b.dataset.messageBadge='';b.setAttribute('aria-hidden','true');navButton.append(b)}b.hidden=!label;b.textContent=label?' '+label:''}
 for(const b of document.querySelectorAll('[data-message-count]'))b.textContent=unread?' ('+unread+' unread)':'';
}
async function refreshUnread(){
 const p=api.profile,ticket=++badgeSeq;if(!p){unread=0;badge();return}
 try{const count=await api.req('/rest/v1/rpc/cf9_message_unread');if(ticket!==badgeSeq||api.profile?.id!==p.id)return;unread=Number(count)||0;badge()}catch{if(ticket===badgeSeq){unread=0;badge()}}
}
const dateLabel=x=>new Date(x).toLocaleString();
function draw(){
 const el=root();if(!el)return;el.innerHTML='<button class="back" data-message-back>‹ Account</button><h1>Messages</h1>';el.querySelector('[data-message-back]').onclick=()=>nav('Account');
 if(!api.profile){el.insertAdjacentHTML('beforeend','<p role="status">'+(api.checking?'Checking account access…':'Sign in to read your messages.')+'</p>');return}
 el.insertAdjacentHTML('beforeend','<p role="status" aria-live="polite">'+safe(notice)+'</p><button data-message-refresh '+(busy||loading?'disabled':'')+'>Refresh messages</button>');el.querySelector('[data-message-refresh]').onclick=()=>{preview=null;void load()};
 if(isAdmin()){
  el.insertAdjacentHTML('beforeend','<section class="message-compose"><h2>Send an administrator message</h2><p>Messages appear inside the app. No email or push notification is sent. Group audiences include approved members and assigned Connect Group leaders. Each person receives one copy. All registered users includes accounts awaiting approval.</p><form id="message-compose"><label>Send to<select name="audience" required><option value="">Choose an audience</option><option value="connect_group">One Connect Group</option><option value="all_connect">All Connect Groups</option><option value="sweet_group">One Sweet &amp; Savvy group</option><option value="all_sweet">All Sweet &amp; Savvy groups</option><option value="all_registered">All registered users</option></select></label><div data-target-group></div><label>Message title<input name="title" required maxlength="140"></label><label>Message<textarea name="body" rows="7" required maxlength="5000"></textarea></label><button class="primary" '+(busy||loading||!adminData?'disabled':'')+'>Preview message</button></form><div data-message-preview></div></section>');
  const form=el.querySelector('#message-compose');for(const name of ['audience','title','body'])form.elements[name].value=draft[name];
  const groupList=draft.audience==='connect_group'?adminData?.connect_groups:draft.audience==='sweet_group'?adminData?.sweet_groups:null;
  if(groupList){form.querySelector('[data-target-group]').innerHTML='<label>Group<select name="group_id" required><option value="">Choose a group</option>'+groupList.map(g=>'<option value="'+safe(g.id)+'">'+safe(g.name)+'</option>').join('')+'</select></label>';form.elements.group_id.value=draft.group_id}
  form.oninput=()=>{draft={...draft,...Object.fromEntries(new FormData(form))};preview=null;requestId=null;el.querySelector('[data-message-preview]').replaceChildren()};
  form.elements.audience.onchange=()=>{draft={...draft,...Object.fromEntries(new FormData(form)),group_id:''};preview=null;requestId=null;draw()};
  form.onsubmit=event=>{event.preventDefault();draft={...draft,...Object.fromEntries(new FormData(form))};void perform(async()=>{preview=await api.req('/rest/v1/rpc/cf9_message_preview','POST',{audience:draft.audience,target_group:draft.group_id||null});requestId=requestId||crypto.randomUUID()},'Review your message and audience below before sending.',false)};
  if(preview){const box=el.querySelector('[data-message-preview]');box.innerHTML='<article class="message-preview"><h3>Review before sending</h3><p><strong>'+safe(preview.audience_label)+'</strong> · '+safe(preview.recipient_count)+' recipients</p><h3>'+safe(draft.title)+'</h3><p class="message-body">'+safe(draft.body)+'</p><button class="primary" data-send '+(busy||!preview.recipient_count?'disabled':'')+'>Send message to '+safe(preview.recipient_count)+' recipients</button></article>';box.querySelector('[data-send]').onclick=()=>{void perform(async()=>{const result=await api.req('/rest/v1/rpc/cf9_message_send','POST',{message_id:requestId,audience:draft.audience,target_group:draft.group_id||null,title:draft.title,body:draft.body,expected_recipient_count:preview.recipient_count});draft={audience:'',group_id:'',title:'',body:''};preview=null;requestId=null;notice='Message sent to '+result.recipient_count+' recipients.'},null,true)}}
 }
 el.insertAdjacentHTML('beforeend','<section data-inbox><h2>Your inbox<span data-message-count></span></h2></section>');const inbox=el.querySelector('[data-inbox]');
 for(const m of rows){const item=document.createElement('article');item.className='inbox-message';item.innerHTML='<p class="muted">'+safe(m.audience_label)+' · '+safe(dateLabel(m.created_at))+'</p><h3>'+safe(m.title)+'</h3><p class="message-body">'+safe(m.body)+'</p><p>'+(!m.read_at?'Unread':'Read')+'</p>';if(!m.read_at){const b=document.createElement('button');b.textContent='Mark as read';b.disabled=busy;b.onclick=()=>{void perform(async()=>{await api.req('/rest/v1/rpc/cf9_message_mark_read','POST',{target_message:m.id});m.read_at=new Date().toISOString()},'Message marked as read.',false)};item.append(b)}inbox.append(item)}
 if(!rows.length)inbox.insertAdjacentHTML('beforeend','<p>'+(loading?'Loading messages…':'No messages yet.')+'</p>');
 if(hasMore){const b=document.createElement('button');b.textContent='Load older messages';b.disabled=busy||loading;b.onclick=()=>{void load(true)};inbox.append(b)}
 if(isAdmin()&&adminData){const sent=document.createElement('details');sent.innerHTML='<summary>Recently sent messages</summary>';for(const m of adminData.sent){const item=document.createElement('article');item.innerHTML='<h3>'+safe(m.title)+'</h3><p>'+safe(m.audience_label)+' · '+safe(m.recipient_count)+' recipients · '+safe(dateLabel(m.created_at))+'</p><p class="message-body">'+safe(m.body)+'</p>';sent.append(item)}if(!adminData.sent.length)sent.insertAdjacentHTML('beforeend','<p>No administrator messages have been sent.</p>');el.append(sent)}
 if(busy)el.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=true);badge();
}
async function load(older=false){
 const p=api.profile;if(!p){draw();return}if(owner!==p.id)reset(p.id);const ticket=++seq;loading=true;draw();
 try{const [inbox,data]=await Promise.all([api.req('/rest/v1/rpc/cf9_message_inbox'+(older?'?before_id='+encodeURIComponent(rows.at(-1).id):'')),isAdmin()?api.req('/rest/v1/rpc/cf9_message_admin_data'):Promise.resolve(null)]);if(ticket!==seq||api.profile?.id!==p.id)return;rows=older?[...rows,...inbox]:inbox;hasMore=inbox.length===50;adminData=data}
 catch(e){if(ticket===seq)notice=e.message||'Messages could not load. Please retry.'}
 finally{if(ticket===seq){loading=false;draw();void refreshUnread()}}
}
async function perform(action,success,reload){
 if(busy||!api.profile)return;const actor=api.profile.id;busy=true;notice='Working…';draw();
 try{await action();if(api.profile?.id!==actor)return;if(success)notice=success}
 catch(e){if(api.profile?.id===actor){notice=e.name==='AbortError'?'Request timed out. Refresh messages to check the result before retrying.':e.message;preview=null}}
 finally{busy=false;if(root()&&api.profile?.id===actor){if(reload)await load();else draw()}void refreshUnread()}
}
function render(){if(owner!==api.profile?.id)reset(api.profile?.id||null);draw();void load()}
window.addEventListener('cf:access',()=>{++seq;++badgeSeq;if((api.profile&&api.profile.id!==owner)||(!api.signedIn&&!api.checking)){reset(api.profile?.id||null)}if(root()){draw();if(api.profile&&!busy)void load()}badge();if(api.profile)void refreshUnread()});
setInterval(()=>{if(document.visibilityState==='visible'&&api.profile)void refreshUnread()},60000);
return {render,refreshUnread,badge};
})();
