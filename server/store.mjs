import {openDatabase} from './db.mjs';
import pg from 'pg';
import {readFileSync} from 'node:fs';
import {rootCertificates} from 'node:tls';
function connectionOptions(){
 const url=new URL(process.env.DATABASE_URL);
 // pg's connection-string SSL parameters otherwise replace the explicit CA
 // configuration. This app always verifies the database certificate/host.
 for(const name of ['sslmode','sslrootcert','sslcert','sslkey'])url.searchParams.delete(name);
 return {connectionString:url.href,ssl:{rejectUnauthorized:true,ca:[...rootCertificates,readFileSync(new URL('./certs/supabase-ca.crt',import.meta.url),'utf8')]},max:5,connectionTimeoutMillis:10000,idleTimeoutMillis:30000};
}
export async function openStore(dataDir,poolOverride){
 if(!process.env.DATABASE_URL&&!poolOverride){const db=openDatabase(dataDir);db.exec(extraSchema);return {query:async(sql,args=[])=>{const statement=db.prepare(sql);return /^(SELECT|WITH)|RETURNING/i.test(sql)?statement.all(...args):statement.run(...args);},manage(id,actor,status,team,note,now,eventId){db.exec('BEGIN IMMEDIATE');try{db.prepare('UPDATE incidents SET status=?,team=?,updated=? WHERE id=?').run(status,team,now,id);db.prepare('INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?)').run(eventId,id,actor,'manage',status,team,note,now);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}},close:async()=>db.close(),kind:'sqlite'};}
 const pool=poolOverride||new pg.Pool(connectionOptions());
 const query=async(sql,args=[])=>{let i=0;const result=await pool.query(sql.replace(/\?/g,()=>'$'+(++i)),args);return result.rows;};
 await pool.query(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY,email TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'citizen');
 ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'citizen';
 CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS oauth_states (token TEXT PRIMARY KEY,nonce TEXT NOT NULL,verifier TEXT NOT NULL,expires BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS incidents (id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES users(id),location TEXT NOT NULL,lat DOUBLE PRECISION NOT NULL,lng DOUBLE PRECISION NOT NULL,severity TEXT NOT NULL,description TEXT NOT NULL,photo TEXT,photo_type TEXT,status TEXT NOT NULL DEFAULT 'Reported',team TEXT NOT NULL DEFAULT 'Unassigned',created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS confirmations (incident TEXT NOT NULL REFERENCES incidents(id),owner TEXT NOT NULL REFERENCES users(id),PRIMARY KEY(incident,owner));
 CREATE INDEX IF NOT EXISTS incidents_created_idx ON incidents(created);`+extraSchema);
 // All data access goes through this server. Ensure RLS with explicit policies.
 for(const table of ['users','sessions','oauth_states','incidents','confirmations','audit_events','native_challenges','oauth_destinations'])await pool.query('ALTER TABLE '+table+' ENABLE ROW LEVEL SECURITY');
 await pool.query(rlsPolicies);
 return {query,close:()=>pool.end(),kind:'postgres'};
}
const extraSchema=`
 CREATE TABLE IF NOT EXISTS audit_events (id TEXT PRIMARY KEY,incident TEXT NOT NULL REFERENCES incidents(id),actor TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,status TEXT NOT NULL,team TEXT NOT NULL,note TEXT NOT NULL,created TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS audit_incident_idx ON audit_events(incident,created);
 CREATE TABLE IF NOT EXISTS native_challenges (token TEXT PRIMARY KEY,nonce TEXT NOT NULL,expires BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS oauth_destinations (token TEXT PRIMARY KEY,destination TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires);`;
const rlsPolicies=`DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'users' AND policyname = 'users_read_all') THEN
    CREATE POLICY "users_read_all" ON public.users FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'incidents' AND policyname = 'incidents_read_all') THEN
    CREATE POLICY "incidents_read_all" ON public.incidents FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'incidents' AND policyname = 'incidents_insert') THEN
    CREATE POLICY "incidents_insert" ON public.incidents FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'incidents' AND policyname = 'incidents_update') THEN
    CREATE POLICY "incidents_update" ON public.incidents FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'confirmations' AND policyname = 'confirmations_read_all') THEN
    CREATE POLICY "confirmations_read_all" ON public.confirmations FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'confirmations' AND policyname = 'confirmations_insert') THEN
    CREATE POLICY "confirmations_insert" ON public.confirmations FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'audit_events' AND policyname = 'audit_events_read_all') THEN
    CREATE POLICY "audit_events_read_all" ON public.audit_events FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'audit_events' AND policyname = 'audit_events_insert') THEN
    CREATE POLICY "audit_events_insert" ON public.audit_events FOR INSERT WITH CHECK (true);
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'sessions' AND policyname = 'sessions_service_role_all') THEN
      CREATE POLICY "sessions_service_role_all" ON public.sessions FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'oauth_states' AND policyname = 'oauth_states_service_role_all') THEN
      CREATE POLICY "oauth_states_service_role_all" ON public.oauth_states FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'native_challenges' AND policyname = 'native_challenges_service_role_all') THEN
      CREATE POLICY "native_challenges_service_role_all" ON public.native_challenges FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'oauth_destinations' AND policyname = 'oauth_destinations_service_role_all') THEN
      CREATE POLICY "oauth_destinations_service_role_all" ON public.oauth_destinations FOR ALL TO service_role USING (true) WITH CHECK (true);
    END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'sessions' AND policyname = 'sessions_all') THEN
      CREATE POLICY "sessions_all" ON public.sessions FOR ALL USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'oauth_states' AND policyname = 'oauth_states_all') THEN
      CREATE POLICY "oauth_states_all" ON public.oauth_states FOR ALL USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'native_challenges' AND policyname = 'native_challenges_all') THEN
      CREATE POLICY "native_challenges_all" ON public.native_challenges FOR ALL USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'oauth_destinations' AND policyname = 'oauth_destinations_all') THEN
      CREATE POLICY "oauth_destinations_all" ON public.oauth_destinations FOR ALL USING (true) WITH CHECK (true);
    END IF;
  END IF;
END $$;`;
