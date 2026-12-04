const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{stripTypeScriptTypes}=require('node:module'),{timingSafeEqual}=require('node:crypto');
const APP='https://crossroads-fellowship-indiana.vercel.app',BASE='https://fixture.supabase.co';
let handler,calls=[],pushes=[],emails=[],smtpSent=[],smtpVerified=0;let smtpFailure=false;
const cfg={public_key:'A'.repeat(87),private_key:'B'.repeat(43),dispatch_token:'private-dispatch-token',email_api_key:'re_fixture_only',email_from:'notifications@crossroadsfellowship.us'};
const id='00000000-0000-4000-8000-000000000001';
const fetch=async(url,opt={})=>{
 calls.push({url,opt});if(url===BASE+'/auth/v1/user')return Response.json({id:opt.headers.Authorization==='Bearer admin'?'admin-id':'member-id',email:'owner@example.test',email_confirmed_at:'2026-01-01'});
 if(url.includes('/rest/v1/profiles?'))return Response.json([{role:url.includes('admin-id')?'admin':'member',approved:true}]);
 if(url==='https://api.resend.com/emails'){emails.push({body:JSON.parse(opt.body),headers:opt.headers});return Response.json({id:'accepted'})}
 const name=url.split('/').at(-1),args=JSON.parse(opt.body||'{}');
 if(name==='cf10_push_service_actor')return Response.json({exists:true,admin:args.target_user==='admin-id'});
 if(name==='cf10_push_service_config')return Response.json(cfg);
 if(name==='cf10_push_claim_jobs')return Response.json([{id,lease_token:id,message_id:id,endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:'x',auth:'y'}}]);
 if(name==='cf10_email_claim_jobs')return Response.json([{id,lease_token:id,to:'recipient@example.test',reply_to:'sender@example.test',sender_name:'Sender',title:'Private subject',body:'Private email message',unsubscribe_token:id}]);
 if(name==='cf10_email_test_target'){assert.equal(args.target_user,'member-id');return Response.json({email:'owner@example.test',unsubscribe_token:id})}
 if(name==='cf10_push_test_target'){assert.equal(args.target_user,'member-id');return Response.json({endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:'x',auth:'y'}})}
 if(['cf11_gmail_set_config','cf10_email_set_config','cf10_push_finish_job','cf10_email_finish_job'].includes(name))return new Response(null,{status:204});
 return Response.json(null);
};
const webpush={generateVAPIDKeys(){return {publicKey:cfg.public_key,privateKey:cfg.private_key}},async sendNotification(target,body,options){pushes.push({target,body:JSON.parse(body),options});return {statusCode:201}}};
let source=fs.readFileSync('supabase/functions/administrator-push/index.ts','utf8').replace(/^import .*;\n/gm,'');source=stripTypeScriptTypes(source);
vm.runInNewContext(source,{nodemailer:{createTransport(options){return {verify:async()=>{smtpVerified++;if(smtpFailure)throw Error('fixture auth failed');return true},sendMail:async value=>{smtpSent.push({options,value});return {accepted:[value.to]}},close(){}}}},webpush,timingSafeEqual,Deno:{env:{get:k=>k==='SUPABASE_URL'?BASE:'fixture-service-key'},serve:fn=>handler=fn},Request,Response,URL,TextEncoder,crypto:globalThis.crypto,AbortSignal,fetch,console});
const post=(action,token,extra={},origin=APP)=>handler(new Request(BASE+'/functions/v1/administrator-push',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,...extra})}));
(async()=>{
 assert.equal((await post('dispatch',null)).status,401);assert.equal((await post('dispatch','member')).status,403);assert.equal((await post('initialize','member')).status,403);assert.equal((await post('email_config','member')).status,403);assert.equal((await post('dispatch','admin',{},'https://evil.test')).status,403);
 const dispatch=await post('dispatch',cfg.dispatch_token);assert.equal(dispatch.status,200);assert.equal(pushes.length,1);assert.equal(pushes[0].body.body,'A new message is available. Open the app to read it.');assert.ok(!JSON.stringify(pushes[0].body).includes('Private'));assert.equal(emails.length,1);assert.equal(emails[0].body.reply_to,'sender@example.test');assert.equal(emails[0].body.to.length,1);assert.ok(emails[0].headers['Idempotency-Key']);assert.equal(emails[0].body.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');assert.equal((await dispatch.text()).includes(cfg.private_key),false);
 await post('email_test','member',{to:'forged@example.test',user_id:'forged'});assert.equal(emails.at(-1).body.to[0],'owner@example.test');
 await post('test','member',{device_token:id,user_id:'forged'});assert.equal(pushes.at(-1).body.body,'Push notifications are working on this device.');
 assert.equal((await post('gmail_connection_check','member')).status,403);assert.equal((await post('gmail_connection_check','admin')).status,200);
 assert.equal((await post('gmail_config','member',{gmail_address:'indianapastors@gmail.com',app_password:'A'.repeat(16)})).status,403);
 assert.equal((await post('gmail_config','admin',{gmail_address:'forged@gmail.com',app_password:'A'.repeat(16)})).status,400);
 smtpFailure=true;assert.equal((await post('gmail_config','admin',{gmail_address:'indianapastors@gmail.com',app_password:'A'.repeat(16)})).status,502);smtpFailure=false;
 assert.equal((await post('gmail_config','admin',{gmail_address:'Indianapastors@gmail.com',app_password:'aaaa bbbb cccc dddd'})).status,200);
 cfg.email_provider='gmail';cfg.email_from='indianapastors@gmail.com';await post('email_test','member');assert.equal(smtpSent.at(-1).value.to,'owner@example.test');assert.equal(smtpSent.at(-1).options.host,'smtp.gmail.com');assert.equal(smtpSent.at(-1).options.port,465);assert.equal(smtpSent.at(-1).options.secure,true);assert.equal(smtpSent.at(-1).value.from.address,'indianapastors@gmail.com');
 console.log('PASS Gmail admin-only setup, fixed sender, TLS connection verification and own-recipient test');
 const before=calls.length;await handler(new Request(BASE+'/functions/v1/administrator-push?unsubscribe='+id));assert.equal(calls.length,before);assert.equal((await handler(new Request(BASE+'/functions/v1/administrator-push?unsubscribe='+id,{method:'POST'}))).status,200);
 console.log('PASS worker authentication, audience-based claims, generic push payload, email Reply-To, deduplication header and safe unsubscribe confirmation');
 const handlers={},shown=[],opened=[];const self={location:{href:APP+'/sw.js',origin:APP},addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(t,o)=>shown.push({t,o})},clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}};
 vm.runInNewContext(fs.readFileSync('sw.js','utf8'),{self,URL});let work;handlers.push({data:{json:()=>({body:'Private text',url:'https://evil.test'})},waitUntil:p=>work=p});await work;assert.equal(shown[0].o.body,'A new message is available. Open the app to read it.');handlers.notificationclick({notification:{close(){}},waitUntil:p=>work=p});await work;assert.equal(opened[0],APP+'/#messages');
 console.log('PASS service worker displays generic alerts and only opens the Crossroads inbox');
})().catch(e=>{console.error(e);process.exitCode=1});
