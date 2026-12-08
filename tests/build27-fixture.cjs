const fs=require('node:fs');
const {createSweetSavvyDatabase,IDS,id}=require('./sweet-savvy-fixture.cjs');
async function createBuild27Database(){
 const f=await createSweetSavvyDatabase();
 await f.db.exec(`CREATE ROLE service_role; ALTER TABLE auth.users ADD COLUMN email_confirmed_at timestamptz DEFAULT now(),ADD COLUMN raw_user_meta_data jsonb DEFAULT '{}'; UPDATE auth.users SET email_confirmed_at=NULL WHERE id IN ('${IDS.pending}','${f.PENDING_WIFE}'); CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid); INSERT INTO auth.sessions SELECT id,id FROM auth.users;
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('session_id',auth.uid()) $$;
 CREATE SCHEMA vault; CREATE TABLE vault.decrypted_secrets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),decrypted_secret text); CREATE FUNCTION vault.create_secret(secret text,name text) RETURNS uuid LANGUAGE plpgsql AS $$ DECLARE item uuid; BEGIN INSERT INTO vault.decrypted_secrets(decrypted_secret) VALUES(secret) RETURNING id INTO item; RETURN item; END $$;`);
 for(const file of ['BUILD9-MESSAGES.sql','BUILD10-PUSH.sql','BUILD10-EMAIL.sql','BUILD11-GMAIL.sql','BUILD13-DIRECT-MESSAGES.sql','BUILD22-CHURCH-ROLE.sql','BUILD23-ACCOUNT-DIRECTORY.sql','BUILD24-PRAYER.sql','BUILD25-APPROVALS.sql','BUILD26-HEALTH-DIAGNOSTIC.sql','BUILD27-ACCOUNTS-GROUPS.sql','BUILD27-RESIDENT-ROLE.sql']) await f.db.exec(fs.readFileSync('database/'+file,'utf8'));
 await f.db.exec('CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user()');
 return f;
}
module.exports={createBuild27Database,IDS,id};
if(require.main===module)createBuild27Database().then(async f=>{await f.db.close();console.log('PASS Build 27 migration applies to the full application fixture')}).catch(e=>{console.error(e);process.exit(1)});
