/* Public library: explicitly anonymous requests, with the original local catalog as an offline fallback. */
window.cfLibrary=(()=>{
'use strict';
const api=window.cfAccount,safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const root=()=>document.getElementById('resource-library');let remote=[],loading=false,message='',query='',category='All',ticket=0,saved=()=>[],toggle=()=>{};
let reader=null,readerURL=null,readerTicket=0,readerCleanup=null;
const originals=()=>[['Healthy Church Pathway','Church Growth & Health','pathway-booklet.pdf'],['Church Budget Health Worksheet','Church Administration','Budget'],...window.cfPublications.papers].map(p=>({title:p[0],category:p[1],local:p[2],summary:p[3]||'',code:p[4]||''}));
function draw(){const el=root();if(!el||reader?.isConnected)return;const focus=el.contains(document.activeElement)?document.activeElement:null,name=focus?.id,start=focus?.selectionStart,end=focus?.selectionEnd;
 const items=[...remote,...originals()],cats=[...new Set(items.map(i=>i.category))].sort();if(category!=='All'&&!cats.includes(category))category='All';
 const q=query.toLowerCase(),found=items.filter(i=>(category==='All'||i.category===category)&&[i.title,i.category,i.summary,i.author_name,i.author_church,i.code].join(' ').toLowerCase().includes(q));
 el.innerHTML=window.cfPublications.highlight+`<h1>Ministry Resource Library</h1><p>Biblically faithful. Practically helpful. Missionally focused.</p><label>Search resources<input id="search" aria-label="Search resources" value="${safe(query)}"></label><label>Category<select id="category" aria-label="Category"><option>All</option>${cats.map(c=>`<option ${c===category?'selected':''}>${safe(c)}</option>`).join('')}</select></label><button class="back" id="library-refresh" ${loading?'disabled':''}>${loading?'Loading library…':'Refresh library'}</button><p role="status">${safe(message)}</p><p>${window.cfPublications.papers.length+remote.length} ministry publications, plus the Healthy Church Pathway and budget worksheet.</p>${remote.length>=200?'<p class="note">Showing the latest 200 newly published articles.</p>':''}<div id="list" aria-live="polite">${found.map(i=>`<article><small>${safe(i.category)}</small><h3>${safe(i.title)}</h3>${i.author_name?`<p>By ${safe(i.author_name)}${i.author_church?' · '+safe(i.author_church):''}</p>`:''}<p>${safe(i.summary)}</p>${i.local==='Budget'?'<button class="primary" data-go="Budget">Open worksheet</button>':i.local?`<button class="primary" data-read-local="${safe(i.local)}" aria-label="Read ${safe(i.title)} (PDF)">Read PDF</button>`:`<button class="primary" data-read="${safe(i.id)}">Read article</button> <button class="back" data-document="${safe(i.id)}">${i.document_mime==='application/pdf'?'Download PDF':'Download Word'}</button>`}<button class="back" data-bookmark="${safe(i.title)}">${saved().includes(i.title)?'★ Saved':'☆ Bookmark'}</button></article>`).join('')||'<p>No matches.</p>'}</div>`;
 el.querySelector('#search').oninput=e=>{query=e.target.value;draw()};el.querySelector('#category').onchange=e=>{category=e.target.value;draw()};el.querySelector('#library-refresh').onclick=()=>{void load()};
 for(const b of el.querySelectorAll('[data-go]'))b.onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:b.dataset.go}));for(const b of el.querySelectorAll('[data-bookmark]'))b.onclick=()=>{toggle(b.dataset.bookmark);draw()};
 for(const b of el.querySelectorAll('[data-read-local]'))b.onclick=()=>{const row=originals().find(r=>r.local===b.dataset.readLocal);if(row)void readArticle({...row,document_mime:'application/pdf',document_name:row.local})};
 for(const b of el.querySelectorAll('[data-read]'))b.onclick=()=>{const row=remote.find(r=>r.id===b.dataset.read);if(row)void readArticle(row)};
 for(const b of el.querySelectorAll('[data-document]'))b.onclick=async()=>{const row=remote.find(r=>r.id===b.dataset.document);if(!row)return;b.disabled=true;try{const blob=await api.publicDocument(row.document_path);const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=row.document_name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);message='Download prepared.'}catch{message='This article is unavailable. Refresh the library to check its current publication status.'}finally{draw()}};
 if(name){const input=el.querySelector('#'+name);if(input){input.focus({preventScroll:true});if(name==='search'&&typeof start==='number')input.setSelectionRange(start,end)}}
}

function closeReader(redraw=false){
 ++readerTicket;if(readerCleanup){readerCleanup();readerCleanup=null}if(readerURL){URL.revokeObjectURL(readerURL);readerURL=null}const previous=reader;reader=null;previous?.remove();if(redraw)draw();
}
async function readArticle(row){
 closeReader();const host=root();if(!host)return;const token=++readerTicket;
 const dialog=document.createElement('dialog');reader=dialog;dialog.className='article-reader';dialog.setAttribute('aria-labelledby','article-reader-title');
 dialog.innerHTML=`<header class="reader-header"><button class="back" data-reader-close>Back to resources</button><h2 id="article-reader-title">${safe(row.title)}</h2>${row.author_name?`<p>By ${safe(row.author_name)}${row.author_church?' · '+safe(row.author_church):''}</p>`:''}<div data-reader-actions></div></header><div class="reader-content" data-reader-content><p role="status">Opening article…</p></div>`;
 host.append(dialog);dialog.querySelector('[data-reader-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{if(reader===dialog)closeReader(true)});dialog.showModal();
 try{
  const blob=row.local?await fetch(row.local).then(response=>{if(!response.ok)throw Error('Unavailable');return response.blob()}):await api.publicDocument(row.document_path);if(token!==readerTicket||!dialog.isConnected)return;
  const bytes=await blob.arrayBuffer();if(token!==readerTicket||!dialog.isConnected)return;
  const mime=row.document_mime;readerURL=URL.createObjectURL(new Blob([bytes],{type:mime}));
  const actions=dialog.querySelector('[data-reader-actions]'),download=document.createElement('a');download.className='back';download.href=readerURL;download.download=row.document_name;download.textContent=mime==='application/pdf'?'Download PDF':'Download Word';actions.append(download);
  const content=dialog.querySelector('[data-reader-content]');
  const sizeLabel=document.createElement('label');sizeLabel.className='reader-size';sizeLabel.textContent='Text size ';const size=document.createElement('select');size.setAttribute('aria-label','Reading text size');
  for(const [value,label] of [['18','Standard'],['20','Large'],['22','Extra large']]){const option=document.createElement('option');option.value=value;option.textContent=label;size.append(option)}
  size.onchange=()=>{content.style.setProperty('--reader-font-size',size.value+'px')};sizeLabel.append(size);actions.append(sizeLabel);

  if(mime==='application/pdf'){
   const pdfjs=await import('./vendor/pdf.min.mjs?v=4.0-a2-b12-recovery1');if(token!==readerTicket||!dialog.isConnected)return;
   pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs?v=4.0-a2-b12-recovery1',document.baseURI).href;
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

async function load(){const id=++ticket;loading=true;message='';draw();try{const rows=await api.req('/rest/v1/resources?select=id,title,author_name,author_church,summary,document_path,document_mime,document_name,published_at,resource_categories(name)&status=eq.published&source_submission_id=not.is.null&order=published_at.desc,id&limit=200','GET',undefined,true);if(id!==ticket)return;remote=rows.filter(r=>r.document_path&&['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(r.document_mime)).map(r=>({...r,category:r.resource_categories?.name||'Ministry Articles'}))}catch{if(id!==ticket)return;remote=[];message='Newly published articles could not load. The original library remains available; refresh to retry.'}finally{if(id===ticket){loading=false;draw()}}}
function render(getSaved,toggleSaved){saved=getSaved;toggle=toggleSaved;draw();void load()}
window.addEventListener('cf:access',()=>{if(!window.cfPublications.canContribute)root()?.querySelector('.publication-highlight')?.remove();draw()});
return {render,closeReader};
})();
