/* Public library: explicitly anonymous requests, with the original local catalog as an offline fallback. */
window.cfLibrary=(()=>{
'use strict';
const api=window.cfAccount,safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const root=()=>document.getElementById('resource-library');let remote=[],loading=false,message='',query='',category='',ticket=0,saved=()=>[],toggle=()=>{};
let reader=null,readerURL=null,readerTicket=0,readerCleanup=null,readerPrivate=false;
const proposalTitle='Crossroads Constitution Changes 2027';
const proposalId='d29a6478-db53-4bea-8167-ce1b403723b0';
let restricted=null,privateTicket=0;
const currentRestricted=()=>restricted?.epoch===api.epoch&&restricted?.user===api.profile?.id?restricted:null;
const listedRow=id=>remote.find(r=>r.id===id)||(currentRestricted()?.id===id?currentRestricted():null);
const documentBlob=row=>row.user?api.manuscript('download',row.document_path,null,row.user,row.document_mime):api.publicDocument(row.document_path);
const podcast={title:'Heartland Pastors Podcast',category:'Heartland Pastors Podcast',summary:'Conversations with Jon Beight and Will Hatfield, with practical ministry help and biblical encouragement.',links:[['Listen on Spotify','https://open.spotify.com/show/6BYqTkgXVW6X2cI5tHwE8U'],['Listen on Apple Podcasts','https://podcasts.apple.com/us/podcast/heartland-pastors/id6809927926'],['Watch on YouTube','https://www.youtube.com/channel/UCZzLCT6NFsQ2lcEtzWClwvA']]};
const originals=()=>[['Crossroads Healthy Church Playbook','Church Growth & Health','healthy-church-playbook.pdf','A shared pathway with practical Connect, Strengthen, and Multiply plays for churches growing in health and gospel reproduction.'],['Healthy Church Pathway','Church Growth & Health','pathway-booklet.pdf'],['Church Budget Health Worksheet','Church Administration','Budget'],...window.cfPublications.papers].map(p=>({title:p[0],category:p[1],local:p[2],summary:p[3]||'',code:p[4]||''})).concat(podcast);
const categories=[
 ['Church Administration','Administration','<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 9h6M9 13h6M9 17h4"/>'],
 ['Church Growth & Health','Church Health','<path d="M3 12h4l3-8 4 16 3-8h4"/>'],
 ['Theological Issues','Theology','<path d="M12 5v16M12 5C8 2 4 3 2 4v15c3-1 6-1 10 2 4-3 7-3 10-2V4c-2-1-6-2-10 1Z"/>'],
 ['Discipleship','Discipleship','<circle cx="8" cy="7" r="3"/><circle cx="18" cy="9" r="2"/><path d="M2 21v-3a6 6 0 0 1 12 0v3M16 15a4 4 0 0 1 6 4v2"/>'],
 ['Leadership','Leadership','<path d="M6 22V3m0 1h13l-3 5 3 5H6"/>'],
 ['Church Multiplication & Cooperation','Multiplication','<circle cx="12" cy="4" r="2"/><circle cx="4" cy="20" r="2"/><circle cx="20" cy="20" r="2"/><path d="M12 6v5M4 18v-7h16v7M12 11v9m-3-3 3 3 3-3"/>'],
 ['Evangelism','Evangelism','<path d="m3 10 15-6v16L3 14Zm3 5 2 6h4l-2-5M21 9v6"/>'],
 ['Heartland Pastors Podcast','Heartland Pastors Podcast','<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8"/>']
];
const icon=paths=>`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
function card(i){return `<article class="resource-card"><small>${safe(i.category)}</small><h3>${safe(i.title)}</h3>${i.author_name?`<p>By ${safe(i.author_name)}${i.author_church?' · '+safe(i.author_church):''}</p>`:''}<p>${safe(i.summary)}</p>${i.links?`<img class="podcast-logo" src="heartland-pastors-logo.png" alt="Heartland Pastors Podcast logo" width="2047" height="1135"><div class="podcast-links">${i.links.map(([label,url])=>`<a class="primary" href="${safe(url)}" target="_blank" rel="noopener noreferrer">${safe(label)}</a>`).join('')}</div>`:i.local==='Budget'?'<button class="primary" data-go="Budget">Open worksheet</button>':i.local?`<button class="primary" data-read-local="${safe(i.local)}" aria-label="Read ${safe(i.title)} (PDF)">Read PDF</button>`:`<button class="primary" data-read="${safe(i.id)}">Read article</button> <button class="back" data-document="${safe(i.id)}">${i.document_mime==='application/pdf'?'Download PDF':'Download Word'}</button>`}${i.user?'':`<button class="back" data-bookmark="${safe(i.title)}">${saved().includes(i.title)?'★ Saved':'☆ Bookmark'}</button>`}</article>`}
function draw(){const el=root();if(!el||reader?.isConnected)return;const focus=el.contains(document.activeElement)?document.activeElement:null,name=focus?.id,start=focus?.selectionStart,end=focus?.selectionEnd;
 const privateItem=currentRestricted();
 const items=[...(privateItem?[privateItem]:[]),...remote,...originals()],cats=[...categories,...[...new Set(items.map(i=>i.category))].filter(c=>!categories.some(row=>row[0]===c)).sort().map(c=>[c,c,categories[2][2]])];
 const q=query.trim().toLowerCase(),browsing=!!category||!!q,found=items.filter(i=>(!category||i.category===category)&&[i.title,i.category,i.summary,i.author_name,i.author_church,i.code].join(' ').toLowerCase().includes(q));
 // Remote rows arrive newest first by publication date. The original catalog is in issue order.
 const latest=remote[0]||originals().filter(i=>i.code).at(-1);
 el.innerHTML=`<h1>Ministry Resource Library</h1><p>Biblically faithful. Practically helpful. Missionally focused.</p><h2 class="resource-category-heading">Browse by category</h2><div class="resource-categories" role="group" aria-label="Resource categories">${cats.map(([value,label,paths],index)=>`<button type="button" id="resource-category-${index}" class="resource-category" data-category="${safe(value)}" aria-label="${safe(value)}" aria-pressed="${category===value}">${icon(paths)}<span>${safe(label)}</span></button>`).join('')}</div><label>Search resources<input id="search" aria-label="Search resources" value="${safe(query)}"></label><div class="resource-library-actions">${browsing?'<button class="back" id="library-home">Back to latest resource</button>':''}<button class="back" id="library-refresh" ${loading?'disabled':''}>${loading?'Loading library…':'Refresh library'}</button></div><p role="status">${safe(message)}</p>${browsing?`<section aria-labelledby="resource-results-heading"><h2 id="resource-results-heading">${safe(category||'Search results')}</h2><p>${found.length} ${found.length===1?'resource':'resources'}${q?' matching your search':''}</p><div id="list" aria-live="polite">${found.map(card).join('')||'<p>No resources here yet. Try another category or search.</p>'}</div></section>`:window.cfPublications.highlight+(privateItem?`<section aria-labelledby="lead-pastor-resources"><h2 id="lead-pastor-resources">Lead pastor resources</h2>${card(privateItem)}</section>`:'')+`<section class="latest-resource" aria-labelledby="latest-resource-heading"><h2 id="latest-resource-heading">Latest resource</h2>${latest?card(latest):'<p>No resources published yet.</p>'}</section>`}`;
 el.querySelector('#search').oninput=e=>{query=e.target.value;draw()};for(const button of el.querySelectorAll('[data-category]'))button.onclick=()=>{category=button.dataset.category;query='';draw()};el.querySelector('#library-home')?.addEventListener('click',()=>{category='';query='';draw()});el.querySelector('#library-refresh').onclick=()=>{void load();void loadRestricted()};
 for(const b of el.querySelectorAll('[data-go]'))b.onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:b.dataset.go}));for(const b of el.querySelectorAll('[data-bookmark]'))b.onclick=()=>{toggle(b.dataset.bookmark);draw()};
 for(const b of el.querySelectorAll('[data-read-local]'))b.onclick=()=>{const row=originals().find(r=>r.local===b.dataset.readLocal);if(row)void readArticle({...row,document_mime:'application/pdf',document_name:row.local})};
 for(const b of el.querySelectorAll('[data-read]'))b.onclick=()=>{const row=listedRow(b.dataset.read);if(row)void readArticle(row)};
 for(const b of el.querySelectorAll('[data-document]'))b.onclick=async()=>{const row=listedRow(b.dataset.document);if(!row)return;b.disabled=true;try{const blob=await documentBlob(row);if(row.user&&currentRestricted()!==row)return;const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=row.document_name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);message='Download prepared.'}catch{message='This article is unavailable. Refresh the library to check its current publication status.'}finally{draw()}};
 if(name){const input=document.getElementById(name);if(input){input.focus({preventScroll:true});if(name==='search'&&typeof start==='number')input.setSelectionRange(start,end)}}
}

function closeReader(redraw=false){
 ++readerTicket;if(readerCleanup){readerCleanup();readerCleanup=null}if(readerURL){URL.revokeObjectURL(readerURL);readerURL=null}const previous=reader;reader=null;previous?.remove();if(redraw)draw();
}
async function readArticle(row){
 closeReader();const host=root();if(!host)return;const token=++readerTicket;readerPrivate=!!row.user;
 const dialog=document.createElement('dialog');reader=dialog;dialog.className='article-reader';dialog.setAttribute('aria-labelledby','article-reader-title');
 dialog.innerHTML=`<header class="reader-header"><button class="back" data-reader-close>Back to resources</button><h2 id="article-reader-title">${safe(row.title)}</h2>${row.author_name?`<p>By ${safe(row.author_name)}${row.author_church?' · '+safe(row.author_church):''}</p>`:''}<div data-reader-actions></div></header><div class="reader-content" data-reader-content><p role="status">Opening article…</p></div>`;
 host.append(dialog);dialog.querySelector('[data-reader-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{if(reader===dialog)closeReader(true)});dialog.showModal();
 try{
  const blob=row.local?await fetch(row.local).then(response=>{if(!response.ok)throw Error('Unavailable');return response.blob()}):await documentBlob(row);if(token!==readerTicket||!dialog.isConnected)return;
  const bytes=await blob.arrayBuffer();if(token!==readerTicket||!dialog.isConnected)return;
  const mime=row.document_mime;readerURL=URL.createObjectURL(new Blob([bytes],{type:mime}));
  const actions=dialog.querySelector('[data-reader-actions]'),download=document.createElement('a');download.className='back';download.href=readerURL;download.download=row.document_name;download.textContent=mime==='application/pdf'?'Download PDF':'Download Word';actions.append(download);
  const content=dialog.querySelector('[data-reader-content]');
  const sizeLabel=document.createElement('label');sizeLabel.className='reader-size';sizeLabel.textContent='Text size ';const size=document.createElement('select');size.setAttribute('aria-label','Reading text size');
  for(const [value,label] of [['18','Standard'],['20','Large'],['22','Extra large']]){const option=document.createElement('option');option.value=value;option.textContent=label;size.append(option)}
  size.onchange=()=>{content.style.setProperty('--reader-font-size',size.value+'px')};sizeLabel.append(size);actions.append(sizeLabel);

  if(mime==='application/pdf'){
   const pdfjs=await import('./vendor/pdf.min.mjs?v=4.0-a2-b18-podcast-logo1');if(token!==readerTicket||!dialog.isConnected)return;
   pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs?v=4.0-a2-b18-podcast-logo1',document.baseURI).href;
   const loadingTask=pdfjs.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:true});let renderTask=null,documentPDF=null;
   readerCleanup=()=>{renderTask?.cancel();void loadingTask.destroy()};
   documentPDF=await loadingTask.promise;if(token!==readerTicket||!dialog.isConnected)return;
   const controls=document.createElement('div');controls.className='reader-pages';
   const previous=document.createElement('button'),next=document.createElement('button'),status=document.createElement('span');
   previous.className=next.className='back';previous.textContent='Previous page';next.textContent='Next page';status.setAttribute('role','status');controls.append(previous,status,next);
   const canvas=document.createElement('canvas');canvas.className='reader-pdf';canvas.setAttribute('role','img');
   const pageText=document.createElement('article');pageText.className='reader-page-text reader-word';
   const modes=document.createElement('div');modes.className='reader-modes';const reading=document.createElement('button'),original=document.createElement('button');reading.className=original.className='back';reading.textContent='Reading view';original.textContent='Original page';
   let textMode=window.matchMedia('(max-width:600px)').matches;
   function applyMode(){canvas.hidden=textMode;pageText.hidden=!textMode;reading.setAttribute('aria-pressed',String(textMode));original.setAttribute('aria-pressed',String(!textMode))}
   reading.onclick=()=>{textMode=true;applyMode()};original.onclick=()=>{textMode=false;applyMode()};modes.append(reading,original);actions.append(modes);
   content.replaceChildren(controls,canvas,pageText);applyMode();let pageNumber=1;
   async function showPage(number){
    previous.disabled=next.disabled=true;status.textContent='Opening page '+number+'…';
    try{
     const page=await documentPDF.getPage(number);if(token!==readerTicket||!dialog.isConnected)return;
     const natural=page.getViewport({scale:1}),width=Math.min(1000,content.clientWidth-44),ratio=Math.min(window.devicePixelRatio||1,2),viewport=page.getViewport({scale:width/natural.width*ratio});
     canvas.width=Math.round(viewport.width);canvas.height=Math.round(viewport.height);canvas.setAttribute('aria-label',row.title+' — page '+number+' of '+documentPDF.numPages);
     renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport});await renderTask.promise;
     if(token!==readerTicket||!dialog.isConnected)return;
     const text=await page.getTextContent();if(token!==readerTicket||!dialog.isConnected)return;
     const lines=[];let line=null;
     for(const item of text.items){if(typeof item.str!=='string')continue;const y=item.transform[5],height=Math.abs(item.height)||12;
      if(line&&Math.abs(y-line.y)>Math.max(height,line.height)*.35){lines.push(line);line=null}
      if(!line)line={text:'',y,height};line.text+=(line.text&&!line.text.endsWith(' ')?' ':'')+item.str;
      if(item.hasEOL){lines.push(line);line=null}
     }if(line)lines.push(line);
     pageText.replaceChildren();let paragraph=null,last=null;
     for(const current of lines){const value=current.text.trim();if(!value)continue;
      if(!paragraph||!last||Math.abs(last.y-current.y)>Math.max(last.height,current.height)*1.55||Math.abs(last.height-current.height)>1.5){paragraph=document.createElement('p');pageText.append(paragraph)}
      paragraph.append(document.createTextNode((paragraph.textContent?' ':'')+value));last=current;
     }
     reading.disabled=!pageText.textContent.trim();if(reading.disabled){const note=document.createElement('p');note.textContent='This page contains images without readable text. View the original page or download the PDF.';pageText.append(note);textMode=false;applyMode()}
     pageNumber=number;status.textContent='Page '+number+' of '+documentPDF.numPages;
     previous.disabled=number<=1;next.disabled=number>=documentPDF.numPages;content.scrollTop=0;
    }catch(error){if(token!==readerTicket||!dialog.isConnected)return;status.textContent='This page could not be displayed. Use Download PDF to read the original.';previous.disabled=pageNumber<=1;next.disabled=pageNumber>=documentPDF.numPages}
   }
   previous.onclick=()=>{void showPage(pageNumber-1)};next.onclick=()=>{void showPage(pageNumber+1)};await showPage(1);
  }else{
   if(!window.mammoth||!window.DOMPurify?.isSupported)throw Error('Reader unavailable');
   const converted=await window.mammoth.convertToHtml({arrayBuffer:bytes},{externalFileAccess:false});
   if(token!==readerTicket||!dialog.isConnected)return;
   const fragment=window.DOMPurify.sanitize(converted.value,{RETURN_DOM_FRAGMENT:true,ALLOWED_TAGS:['p','h1','h2','h3','h4','h5','h6','strong','em','b','i','u','s','sup','sub','ul','ol','li','blockquote','table','thead','tbody','tr','th','td','a','br','hr','img'],ALLOWED_ATTR:['href','src','alt','id','colspan','rowspan'],ALLOW_DATA_ATTR:false});
   for(const image of fragment.querySelectorAll('img'))if(!/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(image.getAttribute('src')||''))image.remove();
   for(const link of fragment.querySelectorAll('a')){const href=link.getAttribute('href')||'';if(!/^(https?:|mailto:|#)/i.test(href))link.removeAttribute('href');else if(!href.startsWith('#')){link.target='_blank';link.rel='noopener noreferrer'}}
   const article=document.createElement('article');article.className='reader-word';article.append(fragment);
   const hint=document.createElement('p');hint.className='muted';hint.textContent='Reading view. Download the Word document for its original page layout.';content.replaceChildren(hint,article);
  }
 }catch{
  if(token!==readerTicket||!dialog.isConnected)return;dialog.querySelector('[data-reader-content]').innerHTML='<p role="alert">This article could not be opened. Return to resources and refresh the library, or use the download option if it is available.</p>';
 }
}

async function load(){const id=++ticket;loading=true;message='';draw();try{const rows=await api.req('/rest/v1/resources?select=id,title,author_name,author_church,summary,document_path,document_mime,document_name,published_at,resource_categories(name)&status=eq.published&source_submission_id=not.is.null&order=published_at.desc,id&limit=200','GET',undefined,true);if(id!==ticket)return;remote=rows.filter(r=>r.id!==proposalId&&r.title!==proposalTitle&&r.document_path&&['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(r.document_mime)).map(r=>({...r,category:r.resource_categories?.name||'Ministry Articles'}))}catch{if(id!==ticket)return;remote=[];message='Newly published articles could not load. The original library remains available; refresh to retry.'}finally{if(id===ticket){loading=false;draw()}}}
async function loadRestricted(){
 const seq=++privateTicket, p=api.profile, epoch=api.epoch;
 if(!root()||!p?.approved){restricted=null;draw();return}
 try{
  const select='id,title,author_name,author_church,summary,document_path,document_mime,document_name,resource_categories(name)';
  const rows=await api.req('/rest/v1/resources?select='+select+'&status=eq.published&id=eq.'+proposalId+'&limit=2');
  if(seq!==privateTicket||epoch!==api.epoch||p.id!==api.profile?.id)return;
  const r=rows.length===1?rows[0]:null;
  restricted=r?.document_path&&r.document_mime==='application/pdf'?{...r,category:r.resource_categories?.name||'Church Administration',user:p.id,epoch}:null;
 }catch{if(seq===privateTicket)restricted=null}
 if(seq===privateTicket)draw()
}
function render(getSaved,toggleSaved){saved=getSaved;toggle=toggleSaved;draw();void load();void loadRestricted()}
window.addEventListener('cf:access',()=>{if(!window.cfPublications.canContribute)root()?.querySelector('.publication-highlight')?.remove();if(!currentRestricted()){restricted=null;if(readerPrivate){closeReader();readerPrivate=false}}draw();void loadRestricted()});
return {render,closeReader};
})();
