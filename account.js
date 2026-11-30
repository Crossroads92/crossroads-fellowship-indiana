/* Alpha 1: Supabase Auth and PostgREST; no privileged client credentials. */
window.cfAccount=(()=>{
 const base='https://cwpwvintxemnquiemnqw.supabase.co', key='sb_publishable_SFUz6g6RzJJOcHGt8tSloQ_GuXWvo9n';
 let session=null, profile=null, busy=false, mode='login';
 const root=()=>document.getElementById('account');
 const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function req(path,method='GET',body,token=session?.access_token){
  const headers={apikey:key,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
  const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}
  if(!r.ok)throw Error(data?.msg||data?.message||data?.error_description||'Request failed ('+r.status+')');return data;
 }
 async function load(){const user=await req('/auth/v1/user');const rows=await req('/rest/v1/profiles?id=eq.'+encodeURIComponent(user.id)+'&select=id,full_name,church_name,ministry_role,role,approved');profile=rows[0];if(!profile)throw Error('Profile not available. Contact Crossroads.');}
 function status(t){const el=document.getElementById('account-status');if(el)el.textContent=t;}
 async function run(fn){if(busy)return;busy=true;try{await fn()}catch(e){status(e.message)}finally{busy=false}}
 function render(){const el=root();if(!el)return;
  el.innerHTML='<h1>My Account</h1><p class="note">Alpha 1 preview. Ministry worksheets remain on this device. Account sessions are kept in memory; reopening or refreshing requires login.</p>';
  if(!session||!profile){el.innerHTML+=`<article><h2>${mode==='login'?'Sign in':'Request an account'}</h2><form id="auth-form"><label>Email<input name="email" type="email" autocomplete="email" required></label><label>Password<input name="password" type="password" autocomplete="${mode==='login'?'current-password':'new-password'}" minlength="8" required></label><button class="primary" type="submit">${mode==='login'?'Sign in':'Register'}</button></form><button class="back" id="switch-auth">${mode==='login'?'Create an account':'Return to sign in'}</button></article>`;
   el.querySelector('#switch-auth').onclick=()=>{mode=mode==='login'?'register':'login';render()};
   el.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);run(async()=>{const body={email:f.get('email').trim(),password:f.get('password')};if(mode==='register'){await req('/auth/v1/signup','POST',body,null);mode='login';render();status('Registration submitted. Confirm your email if requested, then sign in. Approval is required for protected features.');}else{session=await req('/auth/v1/token?grant_type=password','POST',body,null);try{await load()}catch(e){session=null;profile=null;throw e}render()}})};
  }else{el.innerHTML+=`<article><h2>${safe(profile.full_name||session.user?.email||'Your profile')}</h2><p>${profile.approved?'Approved account':'Awaiting Crossroads approval'}</p><form id="profile-form"><label>Full name<input name="full_name" value="${safe(profile.full_name)}"></label><label>Church<input name="church_name" value="${safe(profile.church_name)}"></label><label>Ministry role<input name="ministry_role" value="${safe(profile.ministry_role)}"></label><button class="primary">Save profile</button></form><button class="back" id="logout">Sign out</button></article>`;
   el.querySelector('#profile-form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);run(async()=>{await req('/rest/v1/profiles?id=eq.'+encodeURIComponent(profile.id),'PATCH',Object.fromEntries(f));await load();render();status('Profile saved.')})};
   el.querySelector('#logout').onclick=()=>run(async()=>{try{await req('/auth/v1/logout','POST')}finally{session=null;profile=null;render()}});
   if(profile.approved){el.insertAdjacentHTML('beforeend','<article><h2>Protected contact access</h2><button class="primary" id="contacts">Check access</button><p id="contact-result"></p></article>');el.querySelector('#contacts').onclick=()=>run(async()=>{const rows=await req('/rest/v1/facilitator_contacts?select=group_id');const out=document.getElementById('contact-result');if(out)out.textContent=rows.length+' protected contact records accessible. Phone numbers are not displayed in Alpha 1.'})}
   if(profile.approved&&profile.role==='admin'){el.insertAdjacentHTML('beforeend','<article><h2>Administrator dashboard</h2><button class="primary" id="users">Load accounts</button><div id="accounts-list"></div></article>');el.querySelector('#users').onclick=()=>run(listUsers)}
  }
  el.insertAdjacentHTML('beforeend','<p id="account-status" role="status"></p>');
 }
 async function listUsers(){const rows=await req('/rest/v1/profiles?select=id,full_name,church_name,ministry_role,role,approved&order=created_at.desc');const list=document.getElementById('accounts-list');if(!list)return;list.replaceChildren();for(const p of rows){const item=document.createElement('article');item.innerHTML=`<strong>${safe(p.full_name||'Unnamed account')}</strong><p>${safe(p.church_name)} · ${safe(p.ministry_role)}</p><small>${safe(p.id)}</small><p>${p.approved?'Approved':'Pending'} · ${safe(p.role)}</p>`;if(p.id!==profile.id){const form=document.createElement('form');form.innerHTML=`<label>Role<select name="role">${['member','facilitator','admin'].map(r=>`<option ${r===p.role?'selected':''}>${r}</option>`).join('')}</select></label><label><input type="checkbox" name="approved" ${p.approved?'checked':''}> Approved</label><button class="primary">Save access</button>`;form.onsubmit=e=>{e.preventDefault();const f=new FormData(form);if(!confirm('Change access for '+(p.full_name||p.id)+'?'))return;run(async()=>{await req('/rest/v1/rpc/admin_set_access','POST',{target_user:p.id,new_role:f.get('role'),new_approved:f.has('approved')});await listUsers();status('Access updated.')})};item.append(form)}list.append(item)}}
 return {render};
})();
