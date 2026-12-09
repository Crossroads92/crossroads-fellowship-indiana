/* Private, action-oriented reflection: six categories, five original questions each. */
window.cfHealth=(()=>{
'use strict';
const api=window.cfAccount,bank=window.cfHealthQuestions,groups=bank.groups,root=()=>document.getElementById('health-diagnostic');
const labels=['Strongly disagree','Disagree','Neither agree nor disagree','Agree','Strongly agree'];
const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eligible=p=>!!p?.approved&&(p.role==='admin'||p.connect_group_access===true);
const nav=p=>window.dispatchEvent(new CustomEvent('cf:navigate',{detail:p}));
const blank=()=>({question_set:bank.questionSet,answers:Array(30).fill(null),priorities:[],church_name:api.profile?.church_name||'',observation:'',action:'',action_owner:'',partner:'',review_date:'',completed:false});
let owner=null,draft=blank(),previous=null,revision=0,updated=null,loaded=false,loading=false,busy=false,dirty=false,error='',notice='',seq=0,view='assessment',section=0,manualCopy='';
function reset(id){owner=id;draft=blank();previous=null;revision=0;updated=null;loaded=false;loading=false;dirty=false;notice='';error='';manualCopy='';view='assessment';section=0}
const complete=()=>draft.answers.length===30&&draft.answers.every(n=>Number.isInteger(n)&&n>=1&&n<=5);
const countIn=i=>draft.answers.slice(i*5,i*5+5).filter(n=>n!==null).length;
const playLabel=q=>'Play '+q.play.number+' — '+q.play.title+' · p. '+q.play.page;
const playLink=q=>'<a href="'+safe(bank.playbook.file)+'#page='+q.play.pdfPage+'" target="_blank" rel="noopener">'+safe(playLabel(q))+'</a>';
function reviewOption(el){el.insertAdjacentHTML('beforeend','<article class="health-review"><h3>Review your next steps with Jon Beight</h3><p>You do not have to work through this alone. Choose an optional 30-minute conversation to discuss your church’s context, these suggestions, and a next faithful step.</p><a class="primary" href="'+safe(bank.playbook.reviewUrl)+'" target="_blank" rel="noopener noreferrer">Schedule a review with Jon Beight</a><p class="muted">Your responses are not sent to Calendly. Use “Copy reflection and next step” if you choose to share a summary with Jon.</p></article>')}
function changed(){dirty=true;notice='';manualCopy=''}
function moveToSection(i){section=i;draw();root()?.querySelector('[data-section-heading]')?.scrollIntoView({block:'start'})}
function summary(){
 return ['Crossroads Healthy Church Pathway',draft.church_name,'Leadership reflection: discuss examples and choose a practical next step.',...bank.items.map(q=>groups[q.category].name+' — '+q.statement+': '+(draft.answers[q.answerIndex]?labels[draft.answers[q.answerIndex]-1]+' ('+draft.answers[q.answerIndex]+'/5)':'Not answered')),
 'Two suggested next steps:',...bank.recommendations(draft.answers,draft.priorities).map((q,i)=>(i+1)+'. '+q.title+' — '+q.action+'\n'+playLabel(q)+' ('+bank.playbook.edition+' Healthy Church Playbook)'),
 'Optional review with Jon Beight: '+bank.playbook.reviewUrl,
 'Chosen focus: '+(draft.priorities.map(i=>groups[i].name).join(', ')||'Not chosen'),'Observations: '+draft.observation,'Our next step: '+draft.action,'Owner: '+draft.action_owner,'Partner: '+draft.partner,'Review date: '+draft.review_date,'Action completed: '+(draft.completed?'Yes':'No'),dirty?'Includes unsaved changes.':'Saved progress as of '+(updated?new Date(updated).toLocaleString():'this visit')].join('\n');
}
function earlierReflection(el){
 if(!previous)return;
 const details=document.createElement('details');details.className='health-earlier';
 details.innerHTML='<summary>Earlier six-question reflection and plan</summary><p>Your earlier responses and next-step notes are preserved here. Answer the expanded questions afresh.</p>'+groups.map((g,i)=>'<p><strong>'+safe(g.name)+':</strong> '+safe(previous.answers?.[i]?labels[previous.answers[i]-1]:'Not answered')+'</p>').join('')+
 '<p><strong>Earlier focus:</strong> '+safe((previous.priorities||[]).map(i=>groups[i]?.name).filter(Boolean).join(', ')||'Not chosen')+'</p>'+
 ['observation','action','action_owner','partner','review_date'].map(k=>'<p><strong>'+safe({observation:'Observations',action:'Next step',action_owner:'Owner',partner:'Partner',review_date:'Review date'}[k])+':</strong> '+safe(previous[k]||'—')+'</p>').join('')+'<p>Earlier action completed: '+(previous.completed?'Yes':'No')+'</p>';
 el.append(details);
}
function draw(){
 const el=root();if(!el)return;
 const active=el.contains(document.activeElement)?document.activeElement:null,name=active?.name,radioValue=active?.type==='radio'?active.value:null,caret=active?.selectionStart;
 el.innerHTML='<button class="back" data-health-home>‹ Home</button><h1>Healthy Church Pathway</h1>';
 el.querySelector('[data-health-home]').onclick=()=>nav('Home');
 if(!eligible(api.profile)){el.insertAdjacentHTML('beforeend','<p role="status">'+(api.checking?'Checking account access…':'This reflection is available to pastors at every ministry level, pastoral residents and interns, elders, and administrators with active accounts.')+'</p><button class="primary" data-health-account>My Account</button>');el.querySelector('[data-health-account]').onclick=()=>nav('Account');return}
 el.insertAdjacentHTML('beforeend','<p>Six categories. Thirty questions. Two suggested next steps.</p><p>Use your responses to begin an honest leadership conversation and choose a practical next step.</p><p class="muted">Your saved reflection is private to your account. Other leaders can complete their own reflections and choose to share their summaries.</p><p role="status" aria-live="polite">'+safe(error||notice||(loading?'Loading your saved reflection…':dirty?'Unsaved changes.':loaded?(updated?'Progress saved '+new Date(updated).toLocaleString()+'.':'No answers selected yet.'):''))+'</p>');
 if(!loaded){const retry=document.createElement('button');retry.textContent='Load saved progress';retry.disabled=loading;retry.onclick=()=>void load();el.append(retry);return}
 const tabs=document.createElement('div');tabs.className='health-tabs';el.append(tabs);
 for(const [v,l] of [['assessment','Thirty-question reflection'],['analysis','Two next-step suggestions'],['plan','My next step']]){const b=document.createElement('button');b.textContent=l;b.setAttribute('aria-pressed',String(view===v));b.disabled=busy||(v!=='assessment'&&!complete());b.onclick=()=>{view=v;draw()};tabs.append(b)}
 if(view==='assessment'){
  el.insertAdjacentHTML('beforeend','<h2>Reflect on your church’s ministry</h2><p>Rate each statement from 1 to 5. Consider recent examples and the church’s usual pattern. If you do not have enough information, leave the question unanswered and ask before finishing.</p><p><strong>'+draft.answers.filter(n=>n!==null).length+' of 30 answered</strong></p><progress max="30" value="'+draft.answers.filter(n=>n!==null).length+'" aria-label="Questions answered"></progress>');
  const sections=document.createElement('div');sections.className='health-sections';sections.setAttribute('aria-label','Diagnostic categories');el.append(sections);
  groups.forEach((g,i)=>{const b=document.createElement('button');b.textContent=(i+1)+'. '+g.name+' ('+countIn(i)+'/5)';b.setAttribute('aria-pressed',String(section===i));b.disabled=busy;b.onclick=()=>moveToSection(i);sections.append(b)});
  const group=groups[section];el.insertAdjacentHTML('beforeend','<h2 data-section-heading>Category '+(section+1)+' of 6: '+safe(group.name)+'</h2><p>'+safe(group.prompt)+'</p>');
  for(const q of bank.items.filter(q=>q.category===section)){
   const card=document.createElement('fieldset');card.className='health-question';card.innerHTML='<legend>Question '+(q.answerIndex+1)+' of 30</legend><p class="health-statement">'+safe(q.statement)+'</p><div class="health-scale">'+labels.map((l,j)=>'<label><input type="radio" name="health_answer_'+q.answerIndex+'" value="'+(j+1)+'" '+(draft.answers[q.answerIndex]===j+1?'checked':'')+'> <span>'+(j+1)+' — '+safe(l)+'</span></label>').join('')+'</div>';
   card.querySelectorAll('input').forEach(r=>r.onchange=()=>{draft.answers[q.answerIndex]=Number(r.value);changed();draw()});el.append(card);
  }
  const paging=document.createElement('div');paging.className='prayer-actions';el.append(paging);
  if(section>0){const back=document.createElement('button');back.textContent='Previous category';back.onclick=()=>moveToSection(section-1);paging.append(back)}
  if(section<5){const next=document.createElement('button');next.className='primary';next.textContent='Next category';next.onclick=()=>moveToSection(section+1);paging.append(next)}
  const analysis=document.createElement('button');analysis.className='primary';analysis.textContent='View two next-step suggestions';analysis.disabled=!complete()||busy;analysis.onclick=()=>{view='analysis';draw();el.querySelector('h2')?.scrollIntoView({block:'start'})};paging.append(analysis);
 }
 if(view==='analysis'){
  el.insertAdjacentHTML('beforeend','<h2>Two suggested next steps</h2><p>These suggestions apply the Healthy Church Playbook to your responses and any focus areas you select. Discuss specific examples and different perspectives with your leaders before choosing an action.</p><p class="muted">References use the printed page numbers in the October 2026 playbook. Each play link opens the matching PDF page.</p>');
  bank.recommendations(draft.answers,draft.priorities).forEach((q,i)=>{
   const response=draft.answers[q.answerIndex],card=document.createElement('article');card.className='health-suggestion';card.dataset.questionId=q.id;
   card.innerHTML='<h3>'+(i+1)+'. '+safe(q.title)+'</h3><p class="muted">'+safe(groups[q.category].name)+'</p><p><strong>Why this suggestion:</strong> You selected “'+safe(labels[response-1])+'” for “'+safe(q.statement)+'”'+(response>=4?' Consider how to sustain this practice and help others grow.':' Look for examples that explain your response.')+'</p><p><strong>A practical next step:</strong> '+safe(q.action)+'</p><p><strong>Discuss:</strong> '+safe(q.discussion)+'</p><p class="muted">Scripture for discussion: '+safe(groups[q.category].scripture)+'</p><button class="primary" data-health-use>Use this next step</button>';
   card.querySelector('[data-health-use]').insertAdjacentHTML('beforebegin','<p class="health-play-reference"><strong>Adapted from:</strong> '+playLink(q)+'</p>');
   card.querySelector('button').onclick=()=>{if(draft.action.trim()&&draft.action!==q.action&&!confirm('Replace your planned action with this suggestion? Your other notes will be kept.'))return;draft.priorities=[q.category];draft.action=q.action;draft.completed=false;changed();view='plan';draw();el.querySelector('h2')?.scrollIntoView({block:'start'})};el.append(card);
  });
  const choices=document.createElement('fieldset');choices.className='health-focus';choices.innerHTML='<legend>Choose a different focus if helpful</legend><p>With no focus selected, the suggestions draw from two categories. Select one category for two options in that area, or two categories for one option in each.</p>';
  groups.forEach((g,i)=>{const label=document.createElement('label');label.innerHTML='<input type="checkbox" data-health-priority="'+i+'" '+(draft.priorities.includes(i)?'checked':'')+' '+(draft.priorities.length>=2&&!draft.priorities.includes(i)?'disabled':'')+'> '+safe(g.name);label.querySelector('input').onchange=e=>{draft.priorities=e.target.checked?[...draft.priorities,i]:draft.priorities.filter(n=>n!==i);changed();draw()};choices.append(label)});el.append(choices);
  const own=document.createElement('button');own.textContent='Plan my own next step';own.disabled=!draft.priorities.length||busy;own.onclick=()=>{view='plan';draw()};el.append(own);reviewOption(el);
 }
 if(view==='plan'){
  el.insertAdjacentHTML('beforeend','<h2>My next faithful step</h2><p><strong>Our focus:</strong> '+safe(draft.priorities.map(i=>groups[i].name).join(', ')||'Choose a focus in the suggestions tab.')+'</p>');
  const selected=bank.items.find(q=>q.action===draft.action);el.insertAdjacentHTML('beforeend','<p class="health-plan-reference" '+(selected?'':'hidden')+'>'+(selected?'Suggested action adapted from '+playLink(selected):'')+'</p>');
  for(const [k,l,max,area] of [['church_name','Church',200],['observation','Examples and observations to discuss',3000,true],['action','One manageable action',2000,true],['action_owner','Who will own this step?',200],['partner','Who will walk with us?',200],['review_date','When will we review progress?',10]]){
   const label=document.createElement('label');label.textContent=l;const field=document.createElement(area?'textarea':'input');field.name=k;field.maxLength=max;if(area)field.rows=3;else field.type=k==='review_date'?'date':'text';field.value=draft[k]||'';field.oninput=()=>{draft[k]=field.value;changed();el.querySelector('[role=status]').textContent='Unsaved changes.';if(k==='action'){const done=el.querySelector('[name=health_completed]');done.disabled=!draft.action.trim()||!draft.priorities.length;if(!draft.action.trim()){draft.completed=false;done.checked=false}}};label.append(field);el.append(label);
  }
  el.querySelector('[name=action]').addEventListener('input',()=>{const selected=bank.items.find(q=>q.action===draft.action),reference=el.querySelector('.health-plan-reference');reference.hidden=!selected;reference.innerHTML=selected?'Suggested action adapted from '+playLink(selected):''});
  const done=document.createElement('label');done.innerHTML='<input type="checkbox" name="health_completed" '+(draft.completed?'checked':'')+'> Action completed';done.querySelector('input').disabled=!draft.action.trim()||!draft.priorities.length;done.querySelector('input').onchange=e=>{draft.completed=e.target.checked;changed()};el.append(done);
  el.insertAdjacentHTML('beforeend','<p>Agree on the action with fellow leaders, name a responsible person, and choose when to review what you learn.</p><div class="prayer-actions"><button data-health-playbook>Explore the Healthy Church Playbook</button><button data-health-resources>Browse ministry resources</button></div>');el.querySelector('[data-health-playbook]').onclick=()=>nav('Playbook');el.querySelector('[data-health-resources]').onclick=()=>nav('Resources');
  reviewOption(el);
 }
 const actions=document.createElement('div');actions.className='prayer-actions';actions.innerHTML='<button class="primary" data-health-save>'+(busy?'Saving…':'Save progress')+'</button><button data-health-reload>Reload saved progress</button><button data-health-copy>Copy reflection and next step</button>';el.append(actions);
 actions.querySelector('[data-health-save]').onclick=()=>void save();actions.querySelector('[data-health-reload]').onclick=()=>{if(!dirty||confirm('Replace your unsaved changes with the last saved reflection?'))void load(true)};
 actions.querySelector('[data-health-copy]').onclick=async()=>{const text=summary(),id=owner;try{await navigator.clipboard.writeText(text);if(owner===id){notice='Reflection and next step copied. Share it with the people you choose.';draw()}}catch{if(owner===id){manualCopy=text;notice='Select and copy the summary below.';draw()}}};
 if(manualCopy){const label=document.createElement('label');label.textContent='Reflection summary to copy';const text=document.createElement('textarea');text.value=manualCopy;text.readOnly=true;text.rows=12;label.append(text);el.append(label)}
 earlierReflection(el);
 el.insertAdjacentHTML('beforeend','<details class="health-about"><summary>About these questions and next steps</summary><p>Suggested actions are practical adaptations of the <a href="healthy-church-playbook.pdf" target="_blank" rel="noopener">October 2026 Crossroads Healthy Church Playbook</a>, with local leaders retaining responsibility for decisions and implementation.</p><p>Original Crossroads questions expanded from <a href="cf-003.pdf" target="_blank" rel="noopener">Six Marks of a Healthy Church (CF-003)</a>. The Malphurs Group’s public writing on mission, discipleship, leadership, and follow-through informed this expansion. Further reading: <a href="https://malphursgroup.com/is-your-church-healthy/" target="_blank" rel="noopener">Is Your Church Healthy?</a> and <a href="https://malphursgroup.com/assessing-your-churchs-health/" target="_blank" rel="noopener">Assessing Your Church’s Health</a>.</p></details>');
 if(busy)el.querySelectorAll('button,input,textarea,select').forEach(x=>x.disabled=true);
 if(name){const field=el.querySelector('[name="'+name+'"]'+(radioValue?'[value="'+radioValue+'"]':''));if(field){field.focus();if(typeof caret==='number'&&field.setSelectionRange&&['text','textarea'].includes(field.type))field.setSelectionRange(caret,caret)}}
}
async function load(force=false){
 if(!eligible(api.profile)||loading||busy)return;const id=api.profile.id;if(owner!==id)reset(id);if(loaded&&!force){draw();return}const ticket=++seq;loading=true;error='';draw();
 try{const result=await api.req('/rest/v1/rpc/cf28_health_load');if(ticket!==seq||!eligible(api.profile)||api.profile.id!==id)return;const a=result.assessment;previous=result.previous_assessment||null;
  draft=a?Object.fromEntries(Object.keys(blank()).map(k=>[k,a[k]??blank()[k]])):blank();
  if(!a&&previous)for(const key of ['church_name','observation','action','action_owner','partner','review_date'])if(previous[key])draft[key]=previous[key];
  revision=a?.revision||0;updated=a?.updated_at||null;dirty=false;loaded=true;if(!complete())view='assessment';manualCopy='';
 }catch(e){if(ticket===seq)error=e.message||'Unable to load your reflection.'}finally{if(ticket===seq){loading=false;draw()}}
}
async function save(){if(busy||!loaded||!eligible(api.profile))return;const id=owner,payload=JSON.parse(JSON.stringify(draft));busy=true;error='';notice='Saving…';draw();try{const result=await api.req('/rest/v1/rpc/cf28_health_save','POST',{payload,expected_revision:revision});if(owner!==id||!eligible(api.profile)||api.profile.id!==id)return;revision=result.assessment.revision;updated=result.assessment.updated_at;dirty=false;notice='Progress saved to your account.'}catch(e){if(owner===id){error=e.message||'Could not save. Your changes remain on this page.';notice=''}}finally{busy=false;draw()}}
function render(initial='assessment'){if(owner!==api.profile?.id&&api.profile)reset(api.profile.id);view=initial;if(loaded&&!complete()&&view!=='assessment')view='assessment';draw();if(eligible(api.profile))void load()}
window.addEventListener('cf:access',()=>{++seq;loading=false;if((api.profile&&owner!==api.profile.id)||(!api.signedIn&&!api.checking)||(api.profile&&!eligible(api.profile)))reset(api.profile?.id||null);if(root()){draw();if(eligible(api.profile)&&!busy&&!loaded)void load()}});
return {render,eligible,focusLabels:()=>eligible(api.profile)&&owner===api.profile.id?draft.priorities.map(i=>groups[i].name):[]};
})();
