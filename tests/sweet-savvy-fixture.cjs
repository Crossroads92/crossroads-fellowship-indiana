const fs=require('node:fs'),path=require('node:path');
const {createSubmissionsDatabase,IDS}=require('./submissions-fixture.cjs');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function createSweetSavvyDatabase(){
 const f=await createSubmissionsDatabase();
 await f.db.exec("ALTER TABLE auth.users ADD COLUMN email text; UPDATE auth.users SET email='fixture@example.test'; CREATE TABLE public.facilitator_contacts(group_id uuid PRIMARY KEY,phone text,email text); ALTER TABLE public.facilitator_contacts ENABLE ROW LEVEL SECURITY; GRANT SELECT ON public.facilitator_contacts TO authenticated; CREATE POLICY contacts_approved_read ON public.facilitator_contacts FOR SELECT TO authenticated USING(public.is_approved());");
 await f.db.exec(fs.readFileSync(path.join(__dirname,'../database/BUILD7-SETUP.sql'),'utf8'));
 await f.db.exec(fs.readFileSync(path.join(__dirname,'../database/BUILD8-SETUP.sql'),'utf8'));
 await f.db.exec(fs.readFileSync(path.join(__dirname,'../database/BUILD8-MEETING-DETAILS.sql'),'utf8'));
 const privateData=process.env.SWEET_SAVVY_DATA_FILE?JSON.parse(fs.readFileSync(process.env.SWEET_SAVVY_DATA_FILE,'utf8')):Array.from({length:6},(_,i)=>({name:'Fixture Region '+(i+1),region:'Fixture Region '+(i+1),dates:['2099-01-01','2099-04-01','2099-08-01']}));
 for(const [index,group] of privateData.entries()){
  const row=(await f.db.query('INSERT INTO sweet_savvy_groups(name,region,sort_order) VALUES($1,$2,$3) RETURNING id',[group.name,group.region,index+1])).rows[0];
  for(const date of group.dates)await f.db.query('INSERT INTO sweet_savvy_gatherings(group_id,meeting_date) VALUES($1,$2)',[row.id,date]);
 }

 for(const [n,name,approved,access] of [[31,'First Wife',true,false],[32,'Second Wife',true,true],[33,'Pending Wife',false,true],[34,'Church Member',true,false]]){
  await f.db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)',[id(n),'fixture'+n+'@example.test']);
  await f.db.query('INSERT INTO profiles(id,full_name,church_name,ministry_role,approved,sweet_savvy_access) VALUES($1,$2,$3,$4,$5,$6)',[id(n),name,'Example Church',n===34?'Church Member':"Pastor's Wife",approved,access]);
 }
 const action=(actor,action,payload)=>f.as(actor,'SELECT public.cf8_sweet_savvy_action($1,$2::jsonb) result',[action,JSON.stringify(payload)]);
 const access=(actor,target,approved,connect,sweet)=>f.as(actor,"SELECT public.cf8_set_account_access($1,'member',$2,$3,$4)",[target,approved,connect,sweet]);
 return {...f,id,action,access,WIFE:id(31),OTHER_WIFE:id(32),PENDING_WIFE:id(33),LAY:id(34)};
}
module.exports={createSweetSavvyDatabase,IDS,id};
