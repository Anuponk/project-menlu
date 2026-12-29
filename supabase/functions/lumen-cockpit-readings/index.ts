// #1217: receives the unattended cockpit readings of the workflow
// `.github/workflows/cockpit-readings.yml`. Deploy with --no-verify-jwt: the caller is
// not a Supabase account, it is that workflow, proven by the OIDC token GitHub signs for
// its run (verified here against GitHub's public keys). No shared secret exists.
import {cockpitReadingsHandler} from '../_shared/lumen-cockpit-readings.js';

const endpoint=Deno.env.get('SUPABASE_URL');
const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const JWKS='https://token.actions.githubusercontent.com/.well-known/jwks';
const WORKFLOW='Anuponk/project-menlu/.github/workflows/cockpit-readings.yml@refs/heads/main';

// GitHub rotates its keys rarely: one read an hour at most, per warm instance.
let cached:{at:number;value:unknown}|null=null;
async function keys(){
 if(cached&&Date.now()-cached.at<3600_000)return cached.value;
 const response=await fetch(JWKS,{signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw new Error('jwks');
 cached={at:Date.now(),value:await response.json()};
 return cached.value;
}

type Reading={day:string;minutes:number;runs:number;jobs:number};
type Build={sha:string;run_id:number;status:string;checks:number;failed:number};
type Backup={run_id:number;finished_at:string;archive:boolean;restore:boolean};
const rpc=(name:string,body:unknown)=>fetch(endpoint+'/rest/v1/rpc/'+name,{
 method:'POST',headers:{apikey:serviceKey??'',Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},
 body:JSON.stringify(body),signal:AbortSignal.timeout(5000)
});

Deno.serve(cockpitReadingsHandler({
 configured:!!(endpoint&&serviceKey),keys,
 audience:'lumen-cockpit-readings',
 // Numeric ids survive a rename and cannot be claimed by another repository.
 expected:{repository_id:'1401296378',repository_owner_id:'17879760',repository:'Anuponk/project-menlu',
  ref:'refs/heads/main',workflow_ref:WORKFLOW,job_workflow_ref:WORKFLOW,runner_environment:'github-hosted'},
 store:async(reading:Reading)=>{
  const response=await rpc('lumen_cockpit_store_actions_jobs_v1',
   {p_day:reading.day,p_minutes:reading.minutes,p_runs:reading.runs,p_jobs:reading.jobs});
  if(!response.ok)throw new Error('cockpit_reading_rpc');
 },
 // The build proof of main: false when a more recent automatic proof is already stored.
 storeBuild:async(build:Build)=>{
  const response=await rpc('lumen_cockpit_store_main_build_v1',
   {p_sha:build.sha,p_run_id:build.run_id,p_status:build.status,p_checks:build.checks,p_failed:build.failed});
  if(!response.ok)throw new Error('cockpit_build_rpc');
  return await response.json()!==false;
 },
 // #1459: one finished run of the weekly backup. False when it was already known.
 storeBackup:async(backup:Backup)=>{
  const response=await rpc('lumen_cockpit_store_backup_check_v1',
   {p_run_id:backup.run_id,p_finished_at:backup.finished_at,p_archive:backup.archive,p_restore:backup.restore});
  if(!response.ok)throw new Error('cockpit_backup_rpc');
  return await response.json()!==false;
 }
}));
