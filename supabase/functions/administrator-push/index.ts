import webpush from 'npm:web-push@3.6.7';
import nodemailer from 'npm:nodemailer@10.6.3';
import { timingSafeEqual } from 'node:crypto';
const APP='https://crossroads-fellowship-indiana.vercel.app';
const BASE=Deno.env.get('SUPABASE_URL')!;
const SERVICE=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers=(origin:string|null)=>({'Content-Type':'application/json','Access-Control-Allow-Origin':origin===APP?APP:'null','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'});
const reply=(data:unknown,status=200,origin:string|null=null)=>new Response(JSON.stringify(data),{status,headers:headers(origin)});
async function rpc(name:string,args:unknown={}){const r=await fetch(BASE+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:SERVICE,Authorization:'Bearer '+SERVICE,'Content-Type':'application/json'},body:JSON.stringify(args)});if(!r.ok)throw Error('Push database operation failed');const body=await r.text();return body?JSON.parse(body):null}
async function actor(token:string){const r=await fetch(BASE+'/auth/v1/user',{headers:{apikey:SERVICE,Authorization:'Bearer '+token}});if(!r.ok)return null;const user=await r.json();if(!user.id||!user.email_confirmed_at)return null;const role=await rpc('cf10_push_service_actor',{target_user:user.id});return role?.exists?{id:user.id,email:user.email,admin:role.admin===true}:null}
const same=(a:string,b:string)=>{const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);return x.length===y.length&&timingSafeEqual(x,y)};
function payload(tag:string,test=false){return JSON.stringify({title:'Crossroads Fellowship',body:test?'Push notifications are working on this device.':'A new message is available. Open the app to read it.',url:APP+'/#messages',tag:'crossroads-'+tag})}
function validEndpoint(endpoint:string){try{const u=new URL(endpoint);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(u.hostname)}catch{return false}}
async function deliver(target:any,body:string,cfg:any){if(!validEndpoint(target.endpoint))return 400;try{const r=await webpush.sendNotification({endpoint:target.endpoint,keys:target.keys},body,{vapidDetails:{subject:APP,publicKey:cfg.public_key,privateKey:cfg.private_key},TTL:3600,timeout:8000,urgency:'normal'});return r.statusCode}catch(e){return Number((e as any)?.statusCode)||0}}
const gmailTransport=(password?:string)=>nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,
 ...(password?{auth:{user:'indianapastors@gmail.com',pass:password}}:{}),connectionTimeout:8000,greetingTimeout:5000,socketTimeout:8000,tls:{minVersion:'TLSv1.2'}});
async function deliverEmail(job:any,cfg:any){
 if(!cfg.email_api_key||!cfg.email_from)return 503;
 const unsubscribe=BASE+'/functions/v1/administrator-push?unsubscribe='+job.unsubscribe_token;
 const text=job.body+'\n\nFrom: '+job.sender_name+'\nOpen Crossroads Fellowship: '+APP+'/#messages\n\nTurn off email messages: '+unsubscribe+'\nChange notification preferences in My Account.';
 if(cfg.email_provider==='gmail'){
  if(cfg.email_from!=='indianapastors@gmail.com')return 400;
  const transport=gmailTransport(cfg.email_api_key);
  try{const result=await transport.sendMail({from:{name:'Crossroads Fellowship',address:cfg.email_from},to:job.to,replyTo:job.reply_to,subject:job.title,text,
   messageId:'<crossroads-'+job.id+'@gmail.com>',disableFileAccess:true,disableUrlAccess:true,
   headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}});
   return result.accepted?.some((address:any)=>String(address).toLowerCase()===String(job.to).toLowerCase())?200:400;
  }catch(error){const e=error as any;if(e.command==='DATA'&&e.code==='ETIMEDOUT')return 409;return e.responseCode>=500?400:e.responseCode>=400?503:0}finally{transport.close()}
 }
 try{const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.email_api_key,'Content-Type':'application/json','Idempotency-Key':'crossroads-message-'+job.id},body:JSON.stringify({from:'Crossroads Fellowship <'+cfg.email_from+'>',to:[job.to],reply_to:job.reply_to,subject:job.title,text,headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}}),signal:AbortSignal.timeout(8000)});return r.status}catch{return 0}
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin'),link=new URL(req.url).searchParams.get('unsubscribe');
 // A GET only shows confirmation; a POST performs opt-out, including RFC 8058 one-click.
 if(link&&/^[a-f0-9-]{36}$/.test(link)){
  if(req.method==='GET')return new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Crossroads email preferences</title><h1>Crossroads Fellowship</h1><p>Turn off administrator message emails? You can still read messages in the app.</p><form method="post"><button>Turn off email messages</button></form>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
  if(req.method==='POST'){try{await rpc('cf10_email_unsubscribe',{email_token:link});return new Response('Email messages are turned off. You can change your preferences in My Account.',{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})}catch{return reply({error:'Please try again'},500,origin)}}
 }
 if(origin&&origin!==APP)return reply({error:'Origin not allowed'},403,origin);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:headers(origin)});
 if(req.method!=='POST')return reply({error:'POST required'},405,origin);
 try{
  const token=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'')||'';if(!token)return reply({error:'Sign in required'},401,origin);
  if(Number(req.headers.get('content-length')||0)>4096)return reply({error:'Request too large'},413,origin);
  const input=await req.json();let cfg=await rpc('cf10_push_service_config');
  const worker=cfg&&same(token,cfg.dispatch_token);const user=worker?null:await actor(token);
  if(!worker&&!user)return reply({error:'Sign in required'},401,origin);
  if(input.action==='initialize'){
   if(!user?.admin)return reply({error:'Administrator access required'},403,origin);
   if(!cfg){const keys=webpush.generateVAPIDKeys();cfg=await rpc('cf10_push_service_config',{candidate:{public_key:keys.publicKey,private_key:keys.privateKey,dispatch_token:crypto.randomUUID()+crypto.randomUUID()}})}
   return reply({ready:true,public_key:cfg.public_key},200,origin);
  }
  if(!cfg)return reply({error:'An administrator must finish notification setup first'},409,origin);
  if(input.action==='gmail_connection_check'){
   if(!user?.admin)return reply({error:'Administrator access required'},403,origin);
   const transport=gmailTransport();try{await transport.verify();return reply({reachable:true},200,origin)}catch{return reply({error:'The app could not reach Gmail securely. Please retry.'},502,origin)}finally{transport.close()}
  }
  if(input.action==='gmail_config'){
   if(!user?.admin)return reply({error:'Administrator access required'},403,origin);
   const address=String(input.gmail_address||'').trim().toLowerCase(),password=String(input.app_password||'').replace(/\s/g,'');
   if(address!=='indianapastors@gmail.com'||!(/^[A-Za-z0-9]{16}$/).test(password))return reply({error:'Use indianapastors@gmail.com and its 16-character Google app password'},400,origin);
   const transport=gmailTransport(password);try{await transport.verify()}catch{return reply({error:'Gmail did not authorize the connection. Check the Google app password and account settings.'},502,origin)}finally{transport.close()}
   await rpc('cf11_gmail_set_config',{gmail_address:address,app_password:password});return reply({connected:true,sender:address},200,origin);
  }
  if(input.action==='email_config'){
   if(!user?.admin)return reply({error:'Administrator access required'},403,origin);
   await rpc('cf10_email_set_config',{api_key:input.api_key,from_address:input.from_address});return reply({connected:true},200,origin);
  }
  if(input.action==='email_test'){
   if(!user)return reply({error:'Sign in required'},401,origin);
   if(!cfg.email_api_key||!cfg.email_from)return reply({error:'Crossroads email delivery is not connected yet'},409,origin);
   const target=await rpc('cf10_email_test_target',{target_user:user.id});
   if(!target)return reply({error:'Choose Email or Both in My Account, or wait one minute before another test'},409,origin);
   const testId=crypto.randomUUID();const status=await deliverEmail({id:testId,to:target.email,reply_to:user.admin?user.email:cfg.email_from,title:'Crossroads Fellowship email delivery test',body:'Your Crossroads email delivery connection is working.',sender_name:'Crossroads Fellowship',unsubscribe_token:target.unsubscribe_token},cfg);
   return reply({accepted:status>=200&&status<300},status>=200&&status<300?200:502,origin);
  }
  if(input.action==='test'){
   if(!user||typeof input.device_token!=='string'||!/^[a-f0-9-]{36}$/.test(input.device_token))return reply({error:'Invalid test device'},400,origin);
   const target=await rpc('cf10_push_test_target',{target_user:user.id,device_token:input.device_token});if(!target)return reply({error:'Enable notifications first, or wait one minute before another test'},409,origin);
   const status=await deliver(target,payload('test',true),cfg);return reply({accepted:status>=200&&status<300},status>=200&&status<300?200:502,origin);
  }
  if(input.action!=='dispatch'||(!worker&&!user?.admin))return reply({error:'Administrator access required'},403,origin);
  const jobs=await rpc('cf10_push_claim_jobs');let accepted=0,failed=0;
  for(let offset=0;offset<jobs.length;offset+=5)await Promise.all(jobs.slice(offset,offset+5).map(async(job:any)=>{
   const status=await deliver(job,payload(job.message_id),cfg);
   await rpc('cf10_push_finish_job',{job_id:job.id,job_lease:job.lease_token,http_status:status});if(status>=200&&status<300)accepted++;else failed++;
  }));
  const emails=await rpc('cf10_email_claim_jobs');let emailAccepted=0;
  for(let offset=0;offset<emails.length;offset+=5)await Promise.all(emails.slice(offset,offset+5).map(async(job:any)=>{const status=await deliverEmail(job,cfg);await rpc('cf10_email_finish_job',{job_id:job.id,job_lease:job.lease_token,http_status:status});if(status>=200&&status<300)emailAccepted++}));
  return reply({processed:jobs.length,accepted,failed,email_processed:emails.length,email_accepted:emailAccepted},200,origin);
 }catch{return reply({error:'Notifications could not be processed. Please retry.'},500,origin)}
});
