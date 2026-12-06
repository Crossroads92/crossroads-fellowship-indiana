/* Build 4: public event listings; reservations are completed on Zeffy. */
window.cfEvents=(()=>{
'use strict';
const api=window.cfAccount,ZEFFY='https://www.zeffy.com/en-US/organizations/crossroads-fellowship-2';
const columns='id,title,description,starts_at,ends_at,location,reservation_url,time_tba,event_url,status,revision,created_at,updated_at';
const endpoint='/rest/v1/cf4_events',root=()=>document.getElementById('events'),adminRoot=()=>document.getElementById('events-admin');
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isAdmin=()=>!!api.profile?.approved&&api.profile.role==='admin';
const date=x=>x?new Date(x):null;
const format=x=>{const d=date(x);return d&&!Number.isNaN(d.getTime())?d.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})+' '+(new Intl.DateTimeFormat(undefined,{timeZoneName:'short'}).formatToParts(d).find(p=>p.type==='timeZoneName')?.value||''):'Date to be announced'};
const local=x=>{const d=date(x);return d&&!Number.isNaN(d.getTime())?new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16):''};
// Dates without confirmed times remain calendar dates in Indiana, independent of the visitor's zone.
const calendarDate=x=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Indiana/Indianapolis',dateStyle:'medium'}).format(new Date(x));
const eventWhen=e=>e.time_tba?calendarDate(e.starts_at)+(e.ends_at&&calendarDate(e.ends_at)!==calendarDate(e.starts_at)?' – '+calendarDate(e.ends_at):'')+' · Time to be announced':format(e.starts_at)+(e.ends_at?' — '+format(e.ends_at):'');
function eventWebsite(value){const text=String(value||'').trim();if(!text)return '';const url=new URL(text);if(url.protocol!=='https:'||url.username||url.password||/[\\\s<>"]/.test(text))throw Error('Use an HTTPS event website link.');return url.href}
function reservation(value){
 const text=String(value||'').trim();if(!text)return ZEFFY;
 const u=new URL(text);if(u.protocol!=='https:'||!['www.zeffy.com','zeffy.com'].includes(u.hostname)||u.username||u.password||u.port||/[\s<>"\\]/.test(text))throw Error('Use an HTTPS reservation link on zeffy.com, or leave it blank for the Crossroads Zeffy page.');
 return u.href;
}
function toInstant(value,label,indiana=false){
 if(value&&indiana){
  const [day,clock]=value.split('T'),[y,m,d]=day.split('-').map(Number),[h,n]=clock.split(':').map(Number),desired=Date.UTC(y,m-1,d,h,n);let stamp=desired;
  const zone=new Intl.DateTimeFormat('en-US',{timeZone:'America/Indiana/Indianapolis',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  for(let i=0;i<3;i++){const parts=Object.fromEntries(zone.formatToParts(stamp).map(p=>[p.type,p.value]));const shown=Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour,+parts.minute);stamp+=desired-shown}
  return new Date(stamp).toISOString();
 }

 if(!value)return null;const d=new Date(value);
 if(Number.isNaN(d.getTime())||local(d.toISOString())!==value)throw Error(label+' is not a valid local time. Check the date and daylight-saving change.');
 return d.toISOString();
}
function inputDates(e){
 const parts=value=>{const text=local(value);if(!text)return {day:'',clock:''};const [day,clock]=text.split('T'),[year,month,date]=day.split('-'),[hour,minute]=clock.split(':');return {day:month+'/'+date+'/'+year,clock:(Number(hour)%12||12)+':'+minute+' '+(Number(hour)>=12?'PM':'AM')}};
 const dateParts=value=>{if(!value)return {day:'',clock:''};const a=new Intl.DateTimeFormat('en-US',{timeZone:'America/Indiana/Indianapolis',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));return {day:a,clock:''}};const start=e.time_tba?dateParts(e.starts_at):parts(e.starts_at),end=e.time_tba?dateParts(e.ends_at):parts(e.ends_at);return {start_date:start.day,start_time:start.clock,end_date:end.day,end_time:end.clock};
}
function formDate(values,prefix){
 const dayKey=prefix+'_date',clockKey=prefix+'_time';
 if(!Object.prototype.hasOwnProperty.call(values,dayKey))return values[prefix==='start'?'starts_at':'ends_at'];
 const label=prefix==='start'?'Start':'End',day=String(values[dayKey]||'').trim(),clock=String(values[clockKey]||'').trim();
 if(!day&&!clock)return '';
 if(values.time_tba){if(!day)return '';return formDate({...values,time_tba:false,[clockKey]:prefix==='start'?'12:00 AM':'11:59 PM'},prefix)}
 if(!day||!clock)throw Error('Enter both the '+prefix+' date and time, or clear both fields.');
 let year,month,date,match;
 if((match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(day))){[,year,month,date]=match}
 else if((match=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(day))){[,month,date,year]=match}
 else if((match=/^(\d{2})(\d{2})(\d{4})$/.exec(day))){[,month,date,year]=match}
 else throw Error(label+' date must use MM/DD/YYYY, for example 01/20/2027.');
 year=Number(year);month=Number(month);date=Number(date);
 const calendar=new Date(Date.UTC(year,month-1,date));
 if(year<1000||year>9999||calendar.getUTCFullYear()!==year||calendar.getUTCMonth()!==month-1||calendar.getUTCDate()!==date)throw Error(label+' date is not a valid calendar date.');
 match=/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(clock.replace(/\./g,''));
 if(!match)throw Error(label+' time must look like 10:00 AM or 14:30.');
 let hour=Number(match[1]),minute=Number(match[2]||0);const meridiem=match[3]?.toUpperCase();
 if(minute>59||(meridiem?(hour<1||hour>12):hour>23))throw Error(label+' time must look like 10:00 AM or 14:30.');
 if(meridiem)hour=hour%12+(meridiem==='PM'?12:0);
 const pad=n=>String(n).padStart(2,'0');
 return year+'-'+pad(month)+'-'+pad(date)+'T'+pad(hour)+':'+pad(minute);
}
let publicGeneration=0,adminGeneration=0,filter='upcoming',busy=false,queued=false,owner='',message='';
const drafts=new Map();
function freshDraft(){return {id:crypto.randomUUID(),revision:'',title:'',description:'',starts_at:'',ends_at:'',start_date:'',start_time:'',end_date:'',end_time:'',location:'',reservation_url:'',time_tba:false,event_url:'',status:'draft'}}
function capture(){if(busy)return;const form=adminRoot()?.querySelector('#event-form');if(form&&form.dataset.owner===owner&&owner){const focused=document.activeElement,focus=form.contains(focused)&&focused.name&&['INPUT','TEXTAREA'].includes(focused.tagName)?{name:focused.name,start:focused.selectionStart,end:focused.selectionEnd,scrollY:window.scrollY}:drafts.get(owner)?._focus;drafts.set(owner,{...drafts.get(owner),...Object.fromEntries(new FormData(form)),time_tba:form.elements.time_tba.checked,_focus:focus})}}
function status(text){message=text;const out=adminRoot()?.querySelector('#event-admin-status');if(out)out.textContent=text}
function manageLink(){const area=root()?.querySelector('#event-admin-access');if(!area)return;area.replaceChildren();if(isAdmin()){const b=document.createElement('button');b.type='button';b.className='primary';b.dataset.private='';b.textContent='Manage events';b.onclick=()=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:'EventsAdmin'}));area.append(b)}}
function link(label,url){return '<a class="primary" href="'+safe(url)+'" target="_blank" rel="noopener noreferrer">'+safe(label)+'</a>'}
async function render(){
 const el=root();if(!el)return;const ticket=++publicGeneration;
 el.innerHTML='<h1>Events</h1><p>Gather for encouragement, learning, and fellowship.</p><article><h2>Find your next gathering</h2><p>Visit Crossroads Fellowship on Zeffy for current events and reservations.</p>'+link('Browse events & reserve on Zeffy',ZEFFY)+'<p class="muted">Opens Zeffy in a new tab. Complete your reservation there.</p></article><div id="event-admin-access"></div><div class="event-controls"><button type="button" id="events-upcoming">Upcoming events</button><button type="button" id="events-past">Past events</button><button type="button" id="events-refresh">Refresh events</button></div><p id="events-status" role="status" aria-live="polite">Loading event details…</p><div id="event-list"></div>';
 manageLink();el.querySelector('#events-refresh').onclick=()=>{void render()};
 try{
  const all=await api.req(endpoint+'?select='+columns+'&status=in.(published,cancelled)&order=starts_at.asc,id.asc&limit=201','GET',undefined,true);
  if(root()!==el||ticket!==publicGeneration)return;
  if(!Array.isArray(all))throw Error('Event details could not be read.');
  const events=all.filter(e=>['published','cancelled'].includes(e.status)&&e.starts_at).slice(0,200);
  const draw=()=>{
   if(root()!==el||ticket!==publicGeneration)return;
   el.querySelector('#events-upcoming').setAttribute('aria-pressed',String(filter==='upcoming'));el.querySelector('#events-past').setAttribute('aria-pressed',String(filter==='past'));
   const now=Date.now(),items=events.filter(e=>(new Date(e.ends_at||e.starts_at).getTime()>=now)===(filter==='upcoming'));
   if(filter==='past')items.sort((a,b)=>new Date(b.starts_at)-new Date(a.starts_at));
   const list=el.querySelector('#event-list');list.replaceChildren();
   for(const e of items){const item=document.createElement('article');item.className='event-card'+(e.status==='cancelled'?' event-cancelled':'');
    let url=ZEFFY;try{url=reservation(e.reservation_url)}catch{}
    item.innerHTML='<h2>'+safe(e.title)+'</h2><p class="event-meta">'+safe(eventWhen(e))+'</p><p>'+safe(e.location||'Location to be announced')+'</p>'+(e.status==='cancelled'?'<p class="event-status">Cancelled</p>':'')+'<p class="event-description">'+safe(e.description)+'</p>'+(e.status==='published'&&filter==='upcoming'?(e.event_url?link('Event website',eventWebsite(e.event_url)):link(url===ZEFFY?'Find this event on Zeffy':'Reserve on Zeffy',url))+'<p class="muted">'+(e.event_url?'Visit the event website for details and registration.':'Reservations are handled on Zeffy.')+'</p>':'');
    list.append(item);
   }
   el.querySelector('#events-status').textContent=(all.length>200?'Showing up to 200 listings. Visit Zeffy for the full event collection. ':'')+(items.length?'Confirmed times are shown in your device timezone. Dates with times to be announced use Indiana time.':filter==='past'?'No past event listings yet.':'Event details will be added here. Visit Zeffy for current dates and reservations.');
  };
  el.querySelector('#events-upcoming').onclick=()=>{filter='upcoming';draw()};el.querySelector('#events-past').onclick=()=>{filter='past';draw()};draw();
 }catch(error){if(root()!==el||ticket!==publicGeneration)return;el.querySelector('#events-status').textContent=error.name==='AbortError'?'Event details timed out. You can still open Zeffy or refresh events.':'Event details are temporarily unavailable. You can still open Zeffy or refresh events.'}
}
function note(text){const el=adminRoot();if(el)el.innerHTML='<h1>Manage events</h1><p class="note" role="status">'+safe(text)+'</p>'}
function action(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;b.disabled=busy;return b}
async function save(values){
 if(busy||!isAdmin()||api.profile.id!==owner)return;
 capture();const acting=owner;let payload;
 try{
  payload={title:values.title.trim(),description:values.description.trim(),starts_at:toInstant(formDate(values,'start'),'Start time',!!values.time_tba),ends_at:toInstant(formDate(values,'end'),'End time',!!values.time_tba),location:values.location.trim(),reservation_url:reservation(values.reservation_url),time_tba:!!values.time_tba,event_url:eventWebsite(values.event_url),status:values.status};
  if(!payload.title||payload.title.length>200)throw Error('Enter an event title (up to 200 characters).');
  if(['published','cancelled'].includes(payload.status)&&!payload.starts_at)throw Error('Add a start date and a time, or choose Time to be announced, before publishing.');
  if(payload.ends_at&&(!payload.starts_at||payload.ends_at<payload.starts_at))throw Error('The end time must be on or after the start time.');
 }catch(error){status(error.message);return}
 busy=true;status('Saving event…');adminRoot()?.querySelectorAll('button,input,select,textarea').forEach(x=>x.disabled=true);
 try{
  const editing=!!values.revision,path=editing?endpoint+'?id=eq.'+encodeURIComponent(values.id)+'&revision=eq.'+encodeURIComponent(values.revision):endpoint;
  const result=await api.req(path,editing?'PATCH':'POST',editing?payload:{id:values.id,...payload});
  if(!Array.isArray(result)||result.length!==1||result[0].id!==values.id)throw Error('This event changed elsewhere. Reload the event list and open the latest version before saving again. Your draft is still available.');
  if(api.profile?.id===acting){drafts.set(acting,freshDraft());message='Event saved. '+({draft:'This draft is visible only to administrators.',published:'The event is published.',cancelled:'The public event is marked cancelled.',archived:'The event is archived and hidden from the public list.'}[payload.status]||'')}
 }catch(error){if(owner===acting)message=error.name==='AbortError'?'The request timed out. Reload the event list to check whether it saved before retrying. Your draft is retained.':error.status===409?'This event may already have been saved. Reload the event list before retrying.':error.message}
 finally{busy=false;if(adminRoot())await renderAdmin()}
}
async function renderAdmin(){
 const el=adminRoot();if(!el)return;if(busy){note('Saving event…');return}capture();const p=api.profile,ticket=++adminGeneration,epoch=api.epoch;
 if(!p?.approved||p.role!=='admin'){note(api.checking?'Checking administrator access…':'Sign in with an approved administrator account to manage events.');return}
 if(owner!==p.id){owner=p.id;drafts.clear();message=''}
 if(!drafts.has(owner))drafts.set(owner,freshDraft());note('Loading event listings…');
 try{
  const rows=await api.req(endpoint+'?select='+columns+'&order=created_at.desc,id.asc&limit=201');
  if(adminRoot()!==el||ticket!==adminGeneration||epoch!==api.epoch||!isAdmin()||api.profile.id!==owner)return;
  if(!Array.isArray(rows))throw Error('Event listings could not be read.');drawAdmin(el,rows.slice(0,200),rows.length>200);
 }catch(error){if(adminRoot()!==el||ticket!==adminGeneration||epoch!==api.epoch)return;note(['42P01','PGRST205'].includes(error.code)||error.status===404?'The Events database setup is not installed yet. Public visitors can still use the Crossroads Zeffy link.':error.name==='AbortError'?'Event listings timed out. Please retry.':error.message);el.append(action('Retry event listings',()=>{void renderAdmin()}))}
}
function drawAdmin(el,rows,limited){
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'your device timezone',d=drafts.get(owner);
 el.innerHTML='<h1>Manage events</h1><p>Prepare a draft, publish it when ready, or update an existing listing. Reservations are completed on Zeffy.</p><p id="event-admin-status" role="status" aria-live="polite">'+safe(message)+'</p><div class="event-controls"><button type="button" id="event-new">New event</button><button type="button" id="event-reload">Reload event list</button></div><section data-private><h2 id="event-form-heading">'+(d.revision?'Edit event':'New event')+'</h2><form id="event-form" class="event-form" data-owner="'+safe(owner)+'"><input name="id" type="hidden"><input name="revision" type="hidden"><label>Event title<input name="title" required maxlength="200"></label><label>Event description<textarea name="description" rows="4" maxlength="5000"></textarea></label><p class="muted">Enter times in '+safe(zone)+'. Visitors see times in their own device timezone. Dates can be left blank for a draft.</p><p class="muted">Type a date as MM/DD/YYYY (eight digits also work), and a time such as 10:00 AM or 14:30.</p><label><input name="time_tba" type="checkbox"> Time to be announced (publish dates without meeting times)</label><div class="event-date-fields"><label>Start date (MM/DD/YYYY)<input name="start_date" type="text" inputmode="numeric" maxlength="10" placeholder="MM/DD/YYYY" autocomplete="off"></label><label>Start time<input name="start_time" type="text" maxlength="12" placeholder="10:00 AM" autocomplete="off"></label><label>End date (optional, MM/DD/YYYY)<input name="end_date" type="text" inputmode="numeric" maxlength="10" placeholder="MM/DD/YYYY" autocomplete="off"></label><label>End time (optional)<input name="end_time" type="text" maxlength="12" placeholder="12:00 PM" autocomplete="off"></label></div><label>Event location<input name="location" maxlength="300"></label><label>Event website (optional)<input name="event_url" type="url" maxlength="2000" placeholder="https://"></label><label>Zeffy reservation link (optional)<input name="reservation_url" type="url" maxlength="2000" placeholder="Use general Zeffy page"></label><p class="muted">An empty link uses the general Crossroads Zeffy page. Only HTTPS Zeffy links are accepted.</p><label>Listing status<select name="status" aria-label="Listing status"><option value="draft">Draft — administrators only</option><option value="published">Published — visible to everyone</option><option value="cancelled">Cancelled — shown with a cancellation notice</option><option value="archived">Archived — hidden from the public list</option></select></label><button class="primary" type="submit">Save event</button></form></section><section data-private><h2>Event listings</h2>'+(limited?'<p>Showing the 200 newest listings.</p>':'')+'<div id="event-admin-list"></div></section>';
 const form=el.querySelector('#event-form');for(const [k,v] of Object.entries(d)){const field=form.elements.namedItem(k);if(field){if(field.type==='checkbox')field.checked=!!v;else field.value=v??''}}
 form.oninput=capture;form.onchange=capture;form.onsubmit=e=>{e.preventDefault();capture();void save({...drafts.get(owner)})};
 el.querySelector('#event-new').onclick=()=>{capture();if(form.elements.title.value&&!confirm('Start a new event? Unsaved changes in this form will be cleared.'))return;drafts.set(owner,freshDraft());message='';drawAdmin(el,rows,limited)};
 el.querySelector('#event-reload').onclick=()=>{capture();void renderAdmin()};
 const list=el.querySelector('#event-admin-list');
 const edit=e=>{capture();drafts.set(owner,{...e,...inputDates(e),reservation_url:e.reservation_url===ZEFFY?'':e.reservation_url});message='';drawAdmin(el,rows,limited);el.querySelector('#event-form-heading').scrollIntoView({behavior:'smooth',block:'start'})};
 for(const e of rows){const item=document.createElement('article');item.className='event-card';item.innerHTML='<h3>'+safe(e.title)+'</h3><p class="status-badge">'+safe(e.status)+'</p><p>'+safe(e.starts_at?eventWhen(e):'Date to be announced')+'</p><p>'+safe(e.location)+'</p><p class="event-description">'+safe(e.description)+'</p>';const controls=document.createElement('div');controls.className='event-controls';controls.append(action('Edit event',()=>edit(e)));if(e.status==='published')controls.append(action('Cancel event',()=>{if(confirm('Mark '+e.title+' as cancelled? It will remain visible with a cancellation notice.'))void save({...e,starts_at:local(e.starts_at),ends_at:local(e.ends_at),status:'cancelled'})}));if(e.status!=='archived')controls.append(action('Archive event',()=>{if(confirm('Archive '+e.title+' and hide it from public listings?'))void save({...e,starts_at:local(e.starts_at),ends_at:local(e.ends_at),status:'archived'})}));item.append(controls);list.append(item)}
 const focus=d._focus;if(focus){const input=form.elements.namedItem(focus.name);if(input){input.focus({preventScroll:true});if(typeof focus.start==='number')input.setSelectionRange(focus.start,focus.end);if(typeof focus.scrollY==='number')window.scrollTo(0,focus.scrollY)}}
 if(!rows.length)list.textContent='No event listings yet. The public Events page already links to Crossroads Fellowship on Zeffy.';
}
window.addEventListener('cf:access',()=>{
 capture();adminGeneration++;manageLink();
 if(!api.signedIn){owner='';message='';drafts.clear()}
 if(adminRoot())note(busy?'Saving event…':api.checking?'Checking administrator access…':'Refreshing administrator access…');
 if(adminRoot()&&!busy&&!queued){queued=true;queueMicrotask(()=>{queued=false;void renderAdmin()})}
});
return {render,renderAdmin};
})();
