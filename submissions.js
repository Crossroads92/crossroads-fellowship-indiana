/* Build 5: private manuscript uploads and editorial review. No file bodies or private records are cached. */
window.cfSubmissions=(()=>{
'use strict';
const api=window.cfAccount,endpoint='/rest/v1/resource_submissions',limit=5*1024*1024;
const cols='id,published_resource_id,publication_permission,publication_permission_at,submitted_by,category_id,title,author_name,author_church,resource_type,description,ministry_benefit,manuscript_path,ownership_confirmed,review_agreed,status,editorial_feedback,submitted_at,file_name,file_size,file_mime,upload_completed,revision,updated_at,reviewed_at';
const labels={submitted:'Submitted',under_review:'Under review',revision_requested:'Revisions requested',approved:'Approved for publication',declined:'Declined',published:'Published'};
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const root=()=>document.getElementById('article-submissions');
let view='author',owner=null,rows=[],categories=[],draft={},file=null,attempt=null,notice='',busy=false,loading=false,loadSeq=0,opSeq=0,reviewDrafts=new Map();
const urls=new Set();let focusMemo=null;
const allowed=()=>!document.hidden&&navigator.onLine&&!!api.profile?.approved&&(view!=='review'||api.profile.role==='admin');
function revoke(){for(const u of urls)URL.revokeObjectURL(u);urls.clear()}
function reset(){owner=null;rows=[];categories=[];draft={};file=null;attempt=null;notice='';busy=false;loading=false;reviewDrafts.clear();loadSeq++;opSeq++;focusMemo=null;revoke()}
function scope(p){if(owner!==p.id){reset();owner=p.id;draft={author_name:p.full_name||'',author_church:p.church_name||''}}}
function capture(){const form=root()?.querySelector('#manuscript-form');if(form){for(const input of form.querySelectorAll('[name]')){if(input.type==='file')continue;draft[input.name]=input.type==='checkbox'?input.checked:input.value}}for(const form of root()?.querySelectorAll('[data-review-form]')||[])reviewDrafts.set(form.dataset.reviewForm,{status:form.elements.status.value,editorial_feedback:form.elements.editorial_feedback.value,revision:reviewDrafts.get(form.dataset.reviewForm)?.revision??rows.find(r=>r.id===form.dataset.reviewForm)?.revision})}
function date(value){return new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}
function errorText(e){if(e?.name==='AbortError')return 'The request timed out. Your submission may still be saved. Refresh the list or retry to check it safely.';if(['PGRST204','PGRST205','42703'].includes(e?.code))return 'Article submissions are not available yet. Please retry later or contact Crossroads.';return e?.message||'Unable to complete the request. Please retry.'}
function draw(){
 const el=root();if(!el)return;
 const focus=el.contains(document.activeElement)?document.activeElement:null,focusName=focus?.name,formId=focus?.form?.id,start=focus?.selectionStart,end=focus?.selectionEnd,scroll=window.scrollY;
 if(focusName&&formId)focusMemo={name:focusName,formId,start,end,scroll};
 const p=api.profile;
 if(!allowed()){
  revoke();el.innerHTML=`<h1>${view==='review'?'Article review':'Submit a ministry article'}</h1><p role="status">${api.checking?'Checking account access…':view==='review'?'Sign in with an approved administrator account to review submissions.':api.signedIn?'Your account needs Crossroads approval before you can upload an article. If access could not be checked, refresh and retry.':'Sign in with an approved Crossroads account to upload an article.'}</p><button class="primary" data-account>Open My Account</button><button class="back" data-refresh>Refresh access</button>`;
  el.querySelector('[data-account]').onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'Account'}));el.querySelector('[data-refresh]').onclick=()=>{void api.refresh()};return;
 }
 scope(p);
 const status=`<p id="submission-status" role="status" aria-live="polite">${safe(notice)}</p>`;
 if(view==='author'){
  const disabled=busy?' disabled':'',locked=attempt?' disabled':'';
  el.innerHTML=`<h1>Submit a ministry article</h1><p>Your manuscript stays private during review. Only an administrator can publish an approved article, with your publication permission.</p>${status}<form id="manuscript-form" data-private><fieldset${disabled}><legend>Your article</legend>${attempt?'<p class="note">This upload is reserved. Keep the same file name and size when retrying. Finish the upload below, or start a different submission.</p>':''}
  <label>Article title<input name="title" required maxlength="200" value="${safe(draft.title)}"${locked}></label>
  <label>Author name<input name="author_name" required maxlength="200" value="${safe(draft.author_name)}"${locked}></label>
  <label>Church<input name="author_church" maxlength="200" value="${safe(draft.author_church)}"${locked}></label>
  <label>Resource category<select name="category_id" aria-label="Resource category" required${locked}><option value="">Choose a category</option>${categories.map(c=>`<option value="${safe(c.id)}" ${draft.category_id===c.id?'selected':''}>${safe(c.name)}</option>`).join('')}</select></label>
  <label>Short description<textarea name="description" required maxlength="4000" rows="3"${locked}>${safe(draft.description)}</textarea></label>
  <label>How could this help another pastor?<textarea name="ministry_benefit" required maxlength="4000" rows="3"${locked}>${safe(draft.ministry_benefit)}</textarea></label>
  <label>Manuscript file<input type="file" name="manuscript" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" ${file?'':'required'}></label><p class="muted">PDF or Word (.docx), up to 5 MB. Export a Pages document as PDF or Word first.</p><p id="selected-manuscript">${file?'Selected: '+safe(file.name):attempt?'Select '+safe(attempt.file_name)+' to finish this upload.':'No file selected.'}</p>
  <label><input name="ownership_confirmed" type="checkbox" ${draft.ownership_confirmed?'checked':''} required${locked}> I own this work or have permission to share it for review.</label>
  <label><input name="review_agreed" type="checkbox" ${draft.review_agreed?'checked':''} required${locked}> I understand Crossroads will review the article before any publication.</label>
  <label><input name="publication_permission" type="checkbox" ${draft.publication_permission?'checked':''}${locked}> I give Crossroads permission to publish this article, my name, church and description in the public resource library after approval.</label><button class="primary" ${loading?'disabled':''}>${busy?'Uploading and submitting…':attempt?'Finish upload and submit':'Upload and submit for review'}</button>${attempt?'<button type="button" class="back" id="new-manuscript">Start a different submission</button>':''}</fieldset></form><p class="muted">Unsaved fields and selected files stay only in memory during this visit. After submission, your file and review status are saved to your account.</p><h2>My article submissions</h2><button class="back" data-list-refresh ${busy||loading?'disabled':''}>${loading?'Loading submissions…':'Refresh my submissions'}</button><div id="submission-list" data-private>${authorList()}</div>`;
  const form=el.querySelector('#manuscript-form');form.oninput=capture;form.elements.manuscript.onchange=e=>{file=e.target.files?.[0]||null;el.querySelector('#selected-manuscript').textContent=file?'Selected: '+file.name:'No file selected.'};form.onsubmit=e=>{e.preventDefault();capture();void run(submit)};
  el.querySelector('#new-manuscript')?.addEventListener('click',()=>{if(busy)return;attempt=null;file=null;draft={author_name:p.full_name||'',author_church:p.church_name||''};notice='Ready for a new submission. An unfinished upload remains in your list until completed.';draw()});
 }else{
  el.innerHTML=`<h1>Article review</h1><p>Review manuscripts submitted by approved Crossroads users. Approve the article first, then publish it with the author’s publication permission. Publishing makes the manuscript, author name, church and description public.</p>${status}<button class="back" data-list-refresh ${busy||loading?'disabled':''}>${loading?'Loading submissions…':'Refresh review queue'}</button><div id="submission-list" data-private>${reviewList()}</div>`;
  for(const form of el.querySelectorAll('[data-review-form]')){form.oninput=capture;form.onsubmit=e=>{e.preventDefault();capture();const row=rows.find(r=>r.id===form.dataset.reviewForm);void run(()=>review(row))}}
 }
 el.querySelector('[data-list-refresh]')?.addEventListener('click',()=>{void api.refresh()});
 for(const button of el.querySelectorAll('[data-download]'))button.onclick=()=>{const row=rows.find(r=>r.id===button.dataset.download);void run(()=>download(row))};
 for(const button of el.querySelectorAll('[data-permission]'))button.onclick=()=>{const row=rows.find(r=>r.id===button.dataset.permission);if(!row)return;if(!row.publication_permission&&!confirm('Allow Crossroads to publish this manuscript, your name, church and description after approval?'))return;void run(async()=>{const p=await api.requireAccess('approved');if(p.id!==row.submitted_by)throw Error('Only the author can change publication permission.');const result=await api.req(endpoint+'?id=eq.'+row.id+'&revision=eq.'+row.revision,'PATCH',{publication_permission:!row.publication_permission});if(!result?.length)throw Error('This submission changed. Refresh before changing permission.');notice='Publication permission updated.'})};
 for(const button of el.querySelectorAll('[data-publish],[data-unpublish]'))button.onclick=()=>{const row=rows.find(r=>r.id===(button.dataset.publish||button.dataset.unpublish));if(!row)return;const publish=!!button.dataset.publish;capture();const pending=reviewDrafts.get(row.id);if(publish&&pending&&(pending.status!==row.status||String(pending.editorial_feedback||'').trim()!==String(row.editorial_feedback||'').trim())){notice='Save or discard your review changes before publishing this article.';draw();return}if(!confirm(publish?'Publish "'+row.title+'" to the public resource library? The manuscript, author name, church and description will be public.':'Unpublish "'+row.title+'" from the resource library and block new public downloads?'))return;void run(()=>publishArticle(row,publish))};
 for(const button of el.querySelectorAll('[data-latest]'))button.onclick=()=>{reviewDrafts.delete(button.dataset.latest);draw()};
 for(const button of el.querySelectorAll('[data-resume]'))button.onclick=()=>{if(busy)return;const row=rows.find(r=>r.id===button.dataset.resume);attempt={...row};draft={...row};file=null;notice='Select the reserved file to finish submitting it.';draw();el.querySelector('#manuscript-form')?.scrollIntoView({behavior:'smooth'})};
 if(focusMemo){const input=document.getElementById(focusMemo.formId)?.elements.namedItem(focusMemo.name);if(input&&!input.disabled&&input.type!=='file'){input.focus({preventScroll:true});if(['text','textarea'].includes(input.type)&&typeof focusMemo.start==='number')input.setSelectionRange(focusMemo.start,focusMemo.end);window.scrollTo(0,focusMemo.scroll);focusMemo=null}}else window.scrollTo(0,scroll);
}
function card(row){return `<small>${safe(date(row.submitted_at))}</small><h3>${safe(row.title)}</h3><p>${safe(row.author_name)}${row.author_church?' · '+safe(row.author_church):''}</p><p class="status-badge">${row.upload_completed?safe(labels[row.status]||row.status):'Upload not finished'}</p><p>${safe(row.file_name)} · ${(Number(row.file_size)/1024).toFixed(0)} KB</p>`}
function authorList(){return (rows.length>=200?'<p class="note">Showing the latest 200 submissions.</p>':'')+(rows.map(row=>`<article>${card(row)}${row.upload_completed?`<button class="back" data-download="${safe(row.id)}" ${busy?'disabled':''}>Download my manuscript</button>`:`<p>Choose the same file to finish this reserved upload.</p><button class="back" data-resume="${safe(row.id)}" ${busy?'disabled':''}>Finish this upload</button>`}${row.upload_completed&&row.status!=='published'?`<p>Publication permission: ${row.publication_permission?'Granted':'Not granted'}</p><button class="back" data-permission="${safe(row.id)}" ${busy?'disabled':''}>${row.publication_permission?'Withdraw publication permission':'Allow publication after approval'}</button>`:row.status==='published'?'<p>This article is published in the public resource library.</p>':''}${row.editorial_feedback?`<h4>Editorial feedback</h4><p class="submission-text">${safe(row.editorial_feedback)}</p>`:''}${row.status==='revision_requested'?'<p>Prepare the requested changes and submit the revised manuscript as a new article, noting the earlier title in its description.</p>':''}${row.status==='approved'?'<p>The file remains private until an administrator publishes it with your permission.</p>':''}</article>`).join('')||'<p>No submissions yet.</p>')}
function reviewList(){return (rows.length>=200?'<p class="note">Showing the latest 200 completed submissions.</p>':'')+(rows.map(row=>{const d=reviewDrafts.get(row.id)||row;return `<article>${card(row)}<p class="submission-text">${safe(row.description)}</p><h4>Ministry benefit</h4><p class="submission-text">${safe(row.ministry_benefit)}</p><button class="back" data-download="${safe(row.id)}" ${busy?'disabled':''}>Download manuscript</button>${row.status==='published'?`<p>Published in the resource library.</p><button class="primary" data-unpublish="${safe(row.id)}" ${busy?'disabled':''}>Unpublish from library</button>`:row.status==='approved'?row.publication_permission?`<button class="primary" data-publish="${safe(row.id)}" ${busy?'disabled':''}>Publish to resource library</button>`:'<p class="note">The author must grant publication permission in My article submissions before this article can be published.</p>':''}${row.status==='published'?'':`<div>${d.revision&&Number(d.revision)!==Number(row.revision)?`<p class="note">A newer review was saved. Latest feedback: ${safe(row.editorial_feedback||'No feedback.')}</p><button class="back" data-latest="${safe(row.id)}">Load latest review (discard draft)</button>`:''}<form id="review-${safe(row.id)}" data-review-form="${safe(row.id)}"><fieldset ${busy||loading?'disabled':''}><legend>Editorial decision</legend><label>Review status<select name="status" aria-label="Review status">${['submitted','under_review','revision_requested','approved','declined'].map(status=>`<option value="${status}" ${d.status===status?'selected':''}>${safe(labels[status])}</option>`).join('')}</select></label><label>Feedback to the author<textarea name="editorial_feedback" maxlength="10000" rows="4">${safe(d.editorial_feedback)}</textarea></label><button class="primary">Save review</button></fieldset></form></div>`}</article>`}).join('')||'<p>No completed submissions to review.</p>')}
async function load(){
 if(!root()||!allowed()||busy)return;const p=api.profile;scope(p);const ticket=++loadSeq,id=p.id;loading=true;draw();
 try{
  const [cats,list]=await Promise.all([api.req('/rest/v1/resource_categories?select=id,name&order=sort_order,name'),api.req(endpoint+'?select='+cols+(view==='review'?'&upload_completed=eq.true':'&submitted_by=eq.'+id)+'&order=submitted_at.desc,id&limit=200')]);
  if(ticket!==loadSeq||api.profile?.id!==id||!allowed()||!root())return;
  categories=cats;rows=list;
 }catch(e){if(ticket===loadSeq&&api.profile?.id===id)notice=errorText(e)}finally{if(ticket===loadSeq){loading=false;draw()}}
}
async function run(action){if(busy||!allowed())return;capture();const p=api.profile;scope(p);const ticket=++opSeq,id=p.id;busy=true;notice='Working…';draw();try{await action();if(ticket===opSeq&&api.profile?.id===id&&notice==='Working…')notice='Saved.'}catch(e){if(ticket===opSeq&&api.profile?.id===id)notice=errorText(e)}finally{if(ticket===opSeq){busy=false;draw();if(api.profile?.id===id)void load()}}}
async function validateFile(value){
 if(!value||value.size<1||value.size>limit)throw Error('Choose a PDF or Word (.docx) file up to 5 MB.');
 const ext=value.name.toLowerCase().endsWith('.pdf')?'pdf':value.name.toLowerCase().endsWith('.docx')?'docx':null;
 if(!ext||value.name.length>255||/[\/\\]/.test(value.name))throw Error('Choose a PDF or Word (.docx) file with a valid file name.');
 const bytes=new Uint8Array(await value.slice(0,5).arrayBuffer());
 if(ext==='pdf'&&String.fromCharCode(...bytes)!=='%PDF-')throw Error('This file does not look like a PDF. Export it again and retry.');
 if(ext==='docx'&&!(bytes[0]===0x50&&bytes[1]===0x4b&&bytes[2]===3&&bytes[3]===4))throw Error('This file does not look like a Word (.docx) document.');
 return {ext,mime:ext==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
}
async function submit(){
 const selected=file,values={...draft},p=await api.requireAccess('approved');if(p.id!==owner)throw Error('Your account changed. Please retry.');
 const type=await validateFile(selected);
 if(!attempt){
  for(const [name,max] of [['title',200],['author_name',200],['description',4000],['ministry_benefit',4000]])if(!String(values[name]||'').trim()||values[name].length>max)throw Error('Complete the article title, author, description and ministry benefit.');
  if(!categories.some(c=>c.id===values.category_id)||!values.ownership_confirmed||!values.review_agreed)throw Error('Choose a category and confirm ownership and editorial review.');
  const id=crypto.randomUUID();attempt={id,submitted_by:p.id,category_id:values.category_id,title:values.title.trim(),author_name:values.author_name.trim(),author_church:String(values.author_church||'').trim(),resource_type:'Article',description:values.description.trim(),ministry_benefit:values.ministry_benefit.trim(),manuscript_path:p.id+'/'+id+'/manuscript.'+type.ext,ownership_confirmed:true,review_agreed:true,publication_permission:!!values.publication_permission,file_name:selected.name,file_size:selected.size,file_mime:type.mime};
 }
 const current={...attempt};if(current.submitted_by!==p.id||current.file_name!==selected.name||Number(current.file_size)!==selected.size||current.file_mime!==type.mime)throw Error('Select the same file name, size and type reserved for this submission, or start a different submission.');
 // A stable id and immutable storage path make uncertain retries safe across reloads.
 let existing=await api.req(endpoint+'?select='+cols+'&id=eq.'+current.id);
 if(!existing.length){const body=Object.fromEntries(['id','submitted_by','category_id','title','author_name','author_church','resource_type','description','ministry_benefit','manuscript_path','ownership_confirmed','review_agreed','publication_permission','file_name','file_size','file_mime'].map(k=>[k,current[k]]));existing=await api.req(endpoint,'POST',body)}
 if(existing[0]?.submitted_by!==p.id)throw Error('The upload reservation could not be verified. Retry safely.');
 if(!existing[0].upload_completed){
  let uploadError=null;try{await api.manuscript('upload',current.manuscript_path,selected,p.id,type.mime)}catch(e){uploadError=e}
  try{const done=await api.req(endpoint+'?id=eq.'+current.id,'PATCH',{upload_completed:true});if(done?.length!==1)throw Error('Unable to confirm this submission. Refresh the list before retrying.')}catch(e){throw uploadError||e}
 }
 if(api.profile?.id!==p.id||owner!==p.id)throw Error('Your account changed. Please retry.');
 attempt=null;file=null;draft={author_name:p.full_name||'',author_church:p.church_name||''};notice='Article submitted for review. You can check its status and editorial feedback below.';
}
async function review(row){
 const p=await api.requireAccess('admin');if(p.id!==owner)throw Error('Your account changed.');
 const values=reviewDrafts.get(row.id)||row,status=values.status,feedback=String(values.editorial_feedback||'').trim();
 if(!Object.hasOwn(labels,status)||status==='published')throw Error('Choose a review status.');if(['revision_requested','declined'].includes(status)&&!feedback)throw Error('Add feedback for a revision request or decline.');
 const result=await api.req(endpoint+'?id=eq.'+row.id+'&revision=eq.'+(values.revision||row.revision),'PATCH',{status,editorial_feedback:feedback||null});
 if(!result?.length)throw Error('This submission changed elsewhere. Refresh the queue before saving; your feedback draft is still here.');reviewDrafts.delete(row.id);notice='Review saved. The pastor can see this status and feedback in My article submissions.';
}
async function publishArticle(row,publish){
 const p=await api.requireAccess('admin');if(p.id!==owner)throw Error('Your account changed.');
 const status=publish?'published':'approved';let result=await api.req(endpoint+'?id=eq.'+row.id+'&revision=eq.'+row.revision,'PATCH',{status});
 if(!result?.length){result=await api.req(endpoint+'?select='+cols+'&id=eq.'+row.id);if(result[0]?.status!==status||(publish&&!result[0].published_resource_id))throw Error('This article changed elsewhere. Refresh the queue before publishing.');}
 reviewDrafts.delete(row.id);notice=publish?'Article published to the public resource library.':'Article unpublished. New public downloads are blocked; copies already downloaded cannot be recalled.';
}
async function download(row){
 const blob=await api.manuscript('download',row.manuscript_path,null,owner);if(!allowed())throw Error('Access must be verified before downloading.');const url=URL.createObjectURL(blob);urls.add(url);const a=document.createElement('a');a.href=url;a.download=row.file_name;document.body.append(a);a.click();a.remove();setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url)},30000);notice='Download prepared. Manuscripts remain private in the app.';
}
function render(mode='author'){capture();if(view!==mode){view=mode;rows=[];loadSeq++}draw();if(allowed()&&!busy)void load()}
window.addEventListener('cf:access',()=>{
 capture();loadSeq++;loading=false;
 const p=api.profile;
 if(!api.signedIn){reset()}else if(p&&!p.approved){reset()}else if(p){scope(p);if(view==='review'&&p.role!=='admin'){rows=[];reviewDrafts.clear();revoke()}}
 if(root()){draw();if(allowed()&&!busy)void load()}else if(!p)revoke();
});
return {render};
})();
