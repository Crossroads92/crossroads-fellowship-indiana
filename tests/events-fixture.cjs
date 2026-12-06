const fs=require('node:fs'),path=require('node:path');
const {createDatabase,IDS}=require('./database-fixture.cjs');
async function createEventsDatabase(){const f=await createDatabase();await f.db.exec(fs.readFileSync(path.join(__dirname,'../database/BUILD4-SETUP.sql'),'utf8'));await f.db.exec(fs.readFileSync(path.join(__dirname,'../database/BUILD15-EVENT-DETAILS.sql'),'utf8'));return f}
const general='https://www.zeffy.com/en-US/organizations/crossroads-fellowship-2';
async function insert(f,actor,values={}){const data={title:'Future gathering',description:'Encouragement and fellowship',status:'draft',...values};const names=Object.keys(data);return (await f.as(actor,'INSERT INTO public.cf4_events('+names.join(',')+') VALUES('+names.map((_,i)=>'$'+(i+1)).join(',')+') RETURNING *',names.map(k=>data[k]))).rows[0]}
module.exports={createEventsDatabase,insert,general,IDS};
