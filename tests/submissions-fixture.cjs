const fs=require('node:fs'),path=require('node:path');
const {createDatabase,IDS}=require('./database-fixture.cjs');
const ROOT=path.resolve(__dirname,'..'),CATEGORY='00000000-0000-4000-8000-000000000201';
async function createSubmissionsDatabase(){
 const f=await createDatabase();
 await f.db.exec(`CREATE SCHEMA storage;GRANT USAGE ON SCHEMA storage TO anon,authenticated;
 CREATE TABLE storage.buckets(id text PRIMARY KEY,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text,name text,metadata jsonb,owner_id text,UNIQUE(bucket_id,name));
 CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$SELECT (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1]$$;
 GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO anon,authenticated;ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
 CREATE TABLE resource_categories(id uuid PRIMARY KEY,name text,sort_order int DEFAULT 0);GRANT SELECT ON resource_categories TO anon,authenticated;
 CREATE TABLE resources(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),publication_code text UNIQUE,category_id uuid NOT NULL REFERENCES resource_categories(id),title text NOT NULL,subtitle text,author_name text NOT NULL,author_church text,resource_type text,summary text,content text,pdf_url text,pathway text[] NOT NULL DEFAULT '{}',health_marks text[] NOT NULL DEFAULT '{}',featured boolean NOT NULL DEFAULT false,status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','review','published','archived')),published_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());ALTER TABLE resources ENABLE ROW LEVEL SECURITY;GRANT SELECT ON resources TO anon;GRANT SELECT,INSERT,UPDATE,DELETE ON resources TO authenticated;CREATE POLICY resources_public_read ON resources FOR SELECT TO anon,authenticated USING(status='published' AND published_at IS NOT NULL AND published_at<=now());CREATE POLICY resources_admin_manage ON resources FOR ALL TO authenticated USING(is_admin()) WITH CHECK(is_admin());CREATE FUNCTION storage.allow_any_operation(text[]) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT current_setting('storage.operation',true)=ANY($1)$$;
 CREATE TABLE resource_submissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),submitted_by uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id),category_id uuid REFERENCES resource_categories(id),title text NOT NULL,author_name text NOT NULL,author_church text,resource_type text,description text,ministry_benefit text,manuscript_path text,ownership_confirmed boolean NOT NULL CHECK(ownership_confirmed),review_agreed boolean NOT NULL CHECK(review_agreed),publication_permission boolean NOT NULL DEFAULT false,status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','under_review','revision_requested','approved','declined','published')),editorial_feedback text,published_resource_id uuid REFERENCES resources(id),submitted_at timestamptz NOT NULL DEFAULT now());
 ALTER TABLE resource_submissions ENABLE ROW LEVEL SECURITY;GRANT SELECT,UPDATE ON resource_submissions TO authenticated;
 CREATE POLICY submissions_read ON resource_submissions FOR SELECT TO authenticated USING(submitted_by=auth.uid() OR is_admin());
 CREATE POLICY submissions_insert ON resource_submissions FOR INSERT TO authenticated WITH CHECK(submitted_by=auth.uid() AND is_approved() AND status='submitted' AND editorial_feedback IS NULL AND published_resource_id IS NULL AND publication_permission=false);
 CREATE POLICY submissions_admin_update ON resource_submissions FOR UPDATE TO authenticated USING(is_admin()) WITH CHECK(is_admin());
 CREATE POLICY crossroads_manuscripts_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='submitted-manuscripts' AND is_approved() AND (storage.foldername(name))[1]=auth.uid()::text);
 CREATE POLICY crossroads_manuscripts_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='submitted-manuscripts' AND (is_admin() OR (is_approved() AND (storage.foldername(name))[1]=auth.uid()::text)));
 CREATE POLICY crossroads_manuscripts_admin_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='submitted-manuscripts' AND is_admin());
 INSERT INTO storage.buckets VALUES('submitted-manuscripts',false,20971520,ARRAY['application/pdf']);`);
 await f.db.exec(fs.readFileSync(path.join(ROOT,'database/BUILD5-SETUP.sql'),'utf8'));
 await f.db.exec(fs.readFileSync(path.join(ROOT,'database/BUILD6-SETUP.sql'),'utf8'));
 await f.db.query('INSERT INTO resource_categories(id,name) VALUES($1,$2)',[CATEGORY,'Leadership']);
 const write=(actor,body)=>{const keys=Object.keys(body);return f.as(actor,'INSERT INTO resource_submissions('+keys.join(',')+') VALUES('+keys.map((_,i)=>'$'+(i+1)).join(',')+') RETURNING *',Object.values(body)).then(r=>r.rows[0])};
 return {...f,write,CATEGORY};
}
module.exports={createSubmissionsDatabase,IDS,CATEGORY};
