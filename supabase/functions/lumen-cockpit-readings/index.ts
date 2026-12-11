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

Deno.serve(cockpitReadingsHandler({
 configured:!!(endpoint&&serviceKey),keys,
 audience:'lumen-cockpit-readings',
 // Numeric ids survive a rename and cannot be claimed by another repository.
 expected:{repository_id:'1401296378',repository_owner_id:'17879760',repository:'Anuponk/project-menlu',
  ref:'refs/heads/main',workflow_ref:WORKFLOW,job_workflow_ref:WORKFLOW,runner_environment:'github-hosted'},
 store:async(reading:Reading)=>{
  const response=await fetch(endpoint+'/rest/v1/rpc/lumen_cockpit_store_actions_jobs_v1',{
   method:'POST',headers:{apikey:serviceKey??'',Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},
   body:JSON.stringify({p_day:reading.day,p_minutes:reading.minutes,p_runs:reading.runs,p_jobs:reading.jobs}),
   signal:AbortSignal.timeout(5000)
  });
  if(!response.ok)throw new Error('cockpit_reading_rpc');
 }
}));
