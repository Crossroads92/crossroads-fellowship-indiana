const fs=require('node:fs'),path=require('node:path');
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const ROOT=path.resolve(__dirname,'..');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const IDS={admin:id(1),fac:id(2),otherFac:id(3),member:id(4),pending:id(5),unassigned:id(6),group:id(101),otherGroup:id(102),inactive:id(103)};
async function createDatabase(){
 const db=new PGlite();await db.waitReady;
 await db.exec(fs.readFileSync(path.join(__dirname,'baseline-schema.sql'),'utf8'));
 await db.exec(fs.readFileSync(path.join(__dirname,'baseline-policies.sql'),'utf8'));
 for(const [n,name,role,approved] of [[1,'Administrator','admin',true],[2,'Assigned Facilitator','facilitator',true],[3,'Other Facilitator','facilitator',true],[4,'Member Pastor','member',true],[5,'Pending Pastor','member',false],[6,'Unassigned Facilitator','facilitator',true]]){
  await db.query('INSERT INTO auth.users(id) VALUES($1)',[id(n)]);
  await db.query('INSERT INTO public.profiles(id,full_name,church_name,ministry_role,role,approved) VALUES($1,$2,$3,$4,$5,$6)',[id(n),name,'Example Church','Pastor',role,approved]);
 }
 for(const [n,name,status] of [[101,'Lafayette Connect','active'],[102,'Indy Connect','active'],[103,'Inactive Connect','inactive']])await db.query('INSERT INTO public.connect_groups(id,name,status,region) VALUES($1,$2,$3,$4)',[id(n),name,status,'Indiana']);
 // Pre-Build-3 subscriber must be grandfathered rather than silently losing access.
 await db.query('INSERT INTO public.group_subscriptions(group_id,user_id) VALUES($1,$2)',[IDS.group,IDS.member]);
 await db.exec(fs.readFileSync(path.join(ROOT,'database/BUILD3-SETUP.sql'),'utf8'));
 await db.query('INSERT INTO public.group_facilitators(group_id,user_id) VALUES($1,$2),($3,$4)',[IDS.group,IDS.fac,IDS.otherGroup,IDS.otherFac]);
 let queue=Promise.resolve();
 const as=(user,sql,params=[],role=user?'authenticated':'anon',storageOperation=null)=>{
  const operation=queue.then(()=>db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE '+role);
   await tx.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[user||'']);
   if(storageOperation)await tx.query("SELECT set_config('storage.operation',$1,true)",[storageOperation]);
   return tx.query(sql,params);
  }));queue=operation.catch(()=>{});return operation;
 };
 const action=(user,action,payload)=>as(user,'SELECT public.cf3_action($1,$2::jsonb) AS result',[action,JSON.stringify(payload)]).then(r=>r.rows[0].result);
 const dashboard=user=>as(user,'SELECT public.cf3_dashboard() AS result').then(r=>r.rows[0].result);
 const snapshot=user=>as(user,'SELECT public.cf3_member_snapshot() AS result').then(r=>r.rows[0].result);
 return {db,as,action,dashboard,snapshot,IDS,id};
}
module.exports={createDatabase,IDS,id};
