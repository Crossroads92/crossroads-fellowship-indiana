/* Website preview UI. Only the existing anonymous catalog/download policy is used. */
(()=>{
'use strict';
const catalog=window.cfPublicCatalog;
// Same public API endpoint and publishable key as account.js. No sign-in/session or service credentials.
const base='https://cwpwvintxemnquiemnqw.supabase.co',key='sb_publishable_SFUz6g6RzJJOcHGt8tSloQ_GuXWvo9n';
const element=id=>document.getElementById(id);
let remote=[],category='',query='',loading=false,ticket=0,loaded=false,hadError=false;
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=paths=>'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+paths+'</svg>';
const articles=()=>[...remote,...catalog.originals()];
const filename=row=>row.document_mime==='application/pdf'?'PDF':'Word';
const href=url=>safe(url);
const template=(row,featured=false)=>{
 const label=row.links?'Podcast':row.local==='Budget'?'Ministry tool':row.local?'PDF':filename(row);
 const actions=row.links?row.links.map(([label,url])=>'<a class="button secondary" href="'+href(url)+'" target="_blank" rel="noopener noreferrer">'+safe(label)+' ↗</a>').join(''):
 row.local==='Budget'?'<a class="button" href="https://crossroads-fellowship-indiana.vercel.app/#resources">Open in app ↗</a>':
 row.local?'<a class="button" href="'+href(row.local)+'" target="_blank" rel="noopener">Read PDF ↗</a><a class="button secondary" href="'+href(row.local)+'" download>Download PDF</a>':
 '<button type="button" class="button" data-download="'+safe(row.id)+'">Download '+filename(row)+'</button>';
 return '<article class="card"><span class="tag">'+safe(row.category)+' · '+safe(row.code||label)+'</span><h3>'+safe(row.title)+'</h3>'+
 (row.author_name?'<p class="byline">By '+safe(row.author_name)+(row.author_church?' · '+safe(row.author_church):'')+'</p>':'')+
 (row.summary?'<p class="summary">'+safe(row.summary)+'</p>':'')+'<div class="card-actions">'+actions+'</div><p class="download-status" role="status" hidden></p></article>';
};
function render(){
 const items=articles(),focused=document.activeElement?.dataset?.category;
 element('category-list').innerHTML=catalog.categoriesFor(items).map(([name,label,paths])=>{
  const count=items.filter(i=>i.category===name).length;
  return '<button type="button" class="category" data-category="'+safe(name)+'" aria-label="'+safe(name)+', '+count+' resources" aria-pressed="'+(category===name)+'">'+icon(paths)+'<span class="cat-label">'+safe(name)+'<span class="cat-count">'+count+' '+(count===1?'resource':'resources')+'</span></span></button>';
 }).join('');
 if(focused){Array.from(element('category-list').querySelectorAll('button')).find(b=>b.dataset.category===focused)?.focus({preventScroll:true})}
 const results=catalog.search(items,category,query),filtering=Boolean(category||query.trim()),latest=catalog.latest(remote);
 element('featured').hidden=filtering||!latest;
 element('featured-card').innerHTML=latest?template(latest,true):'';
 element('results-heading').textContent=category|| (query.trim()?'Search results':'All resources');
 element('result-count').textContent=results.length+' '+(results.length===1?'resource':'resources');
 element('results').innerHTML=results.length?results.map(row=>template(row)).join(''):'<p class="empty">No resources match your selection. Try another category or search.</p>';
 element('refresh').disabled=loading;
 element('sync-status').textContent=loading?'Checking for published resources…':hadError?'New articles are temporarily unavailable. Original resources remain available; refresh to retry.':loaded?'Library up to date · Public resources only.':'Original resources available.';
}
async function timedGet(url,headers,ms){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),ms);try{return await fetch(url,{method:'GET',headers,credentials:'omit',cache:'no-store',signal:controller.signal});}finally{clearTimeout(timer)}}
async function publicGet(path){
 // Limit the only JSON read to the known anonymous published resources query.
 if(path!==catalog.publicPath)throw Error('Unsupported public request');
 const response=await timedGet(base+path,{apikey:key,Accept:'application/json'},12000);
 if(!response.ok)throw Error('Library unavailable.');
 return response.json();
}
async function refresh(){
 const current=++ticket;loading=true;render();
 try{const rows=await catalog.loadPublished(publicGet);if(current!==ticket)return;remote=rows;loaded=true;hadError=false;}
 catch{if(current!==ticket)return;remote=[];hadError=true;}
 finally{if(current===ticket){loading=false;render()}}
}
async function download(row,button){
 if(!row||!catalog.validDocumentPath(row.document_path))return;
 const status=button.closest('.card').querySelector('.download-status');
 button.disabled=true;status.hidden=false;status.textContent='Preparing download…';
 try{
  // Storage policy checks publication status anew. Never persist a signed URL.
  const response=await timedGet(base+'/storage/v1/object/authenticated/submitted-manuscripts/'+row.document_path,{apikey:key},20000);
  if(!response.ok)throw Error('Resource unavailable');
  const blob=await response.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=(row.document_name||'crossroads-resource.'+(filename(row)==='PDF'?'pdf':'docx')).replace(/[\\/\\\\]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  status.textContent='Download ready.';
 }catch{status.textContent='This article is unavailable. Refresh the library and try again.'}
 finally{button.disabled=false;}
}
element('category-list').addEventListener('click',e=>{
 const button=e.target.closest('[data-category]');if(!button)return;category=category===button.dataset.category?'':button.dataset.category;render();
});
element('search').addEventListener('input',e=>{query=e.target.value;render()});
element('clear').addEventListener('click',()=>{category='';query='';element('search').value='';render();element('search').focus()});
element('refresh').addEventListener('click',()=>void refresh());
element('main').addEventListener('click',e=>{const button=e.target.closest('[data-download]');if(button)void download(remote.find(row=>row.id===button.dataset.download),button)});
void refresh();
// Refresh visible previews without requiring a manual republish. Inactive tabs refresh when revisited.
setInterval(()=>{if(!document.hidden&&!loading)void refresh()},120000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!loading)void refresh()});
})();
