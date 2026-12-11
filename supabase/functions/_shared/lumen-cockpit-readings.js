// #1217: unattended cockpit readings sent by a GitHub Actions workflow.
// No secret is shared with GitHub. The workflow proves who it is with the OIDC token
// GitHub signs for that run; this module verifies the signature against GitHub's public
// keys and accepts only the one workflow of this repository, on its main branch.
// The only reading accepted is the job duration of a closed UTC day: informative, with
// no ceiling. Nothing here reads a secret, a log or a player's data.
const ISSUER='https://token.actions.githubusercontent.com';
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const BEARER=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});

const bytes=part=>Uint8Array.from(atob(part.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-part.length%4)%4)),c=>c.charCodeAt(0));
const json=part=>JSON.parse(new TextDecoder().decode(bytes(part)));

// The verified claims of a GitHub Actions OIDC token, or null. `expected` lists the
// claims that must match exactly (repository and owner ids, branch, workflow file).
export async function verifyGithubOidc(token,{jwks,audience,expected,events,now=Date.now()}){
 if(typeof token!=='string'||token.length>8192)return null;
 const parts=token.split('.');
 if(parts.length!==3)return null;
 let header,claims;
 try{header=json(parts[0]);claims=json(parts[1])}catch{return null}
 if(header?.alg!=='RS256'||typeof header.kid!=='string'||!claims||typeof claims!=='object')return null;
 const key=(Array.isArray(jwks?.keys)?jwks.keys:[]).find(k=>k?.kid===header.kid&&k.kty==='RSA'&&(k.use??'sig')==='sig');
 if(!key)return null;
 try{
  const publicKey=await crypto.subtle.importKey('jwk',{kty:'RSA',n:key.n,e:key.e,alg:'RS256',ext:true},
   {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',publicKey,bytes(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))return null;
 }catch{return null}
 const seconds=Math.floor(now/1000);
 if(claims.iss!==ISSUER||claims.aud!==audience)return null;
 if(!Number.isInteger(claims.exp)||claims.exp<=seconds||!Number.isInteger(claims.iat)||claims.iat>seconds+60
    ||(claims.nbf!=null&&(!Number.isInteger(claims.nbf)||claims.nbf>seconds+60)))return null;
 for(const [name,value] of Object.entries(expected))if(claims[name]!==value)return null;
 if(!events.includes(claims.event_name))return null;
 return claims;
}

// The reading of one closed UTC day, or null: yesterday at the latest, a week at most.
export function actionsJobsReading(body,now=Date.now()){
 const {kind,day,minutes,runs,jobs}=body??{};
 if(kind!=='actions_jobs'||typeof day!=='string'||!DAY.test(day))return null;
 const start=Date.parse(day+'T00:00:00Z'),today=Math.floor(now/864e5)*864e5;
 if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==day||start>=today||start<today-7*864e5)return null;
 if(typeof minutes!=='number'||!Number.isFinite(minutes)||minutes<0||minutes>1e6)return null;
 if(!Number.isInteger(runs)||runs<0||runs>1e5||!Number.isInteger(jobs)||jobs<0||jobs>1e6)return null;
 return {day,minutes:Math.round(minutes*100)/100,runs,jobs};
}

export function cockpitReadingsHandler({configured,keys,audience,expected,events=['schedule','workflow_dispatch'],store,now=Date.now}){
 return async request=>{
  if(request.method!=='POST')return reply(405,{status:'method_not_allowed'});
  if(!configured)return reply(503,{status:'unavailable'});
  const token=BEARER.exec(request.headers.get('Authorization')||'')?.[1];
  if(!token)return reply(401,{status:'unauthorized'});
  let jwks;
  try{jwks=await keys()}catch{return reply(503,{status:'keys_unavailable'})}
  if(!await verifyGithubOidc(token,{jwks,audience,expected,events,now:now()}))return reply(401,{status:'unauthorized'});
  let body;
  try{
   const raw=await request.text();
   if(raw.length>2048)return reply(400,{status:'invalid_reading'});
   body=JSON.parse(raw);
  }catch{return reply(400,{status:'invalid_reading'})}
  const reading=actionsJobsReading(body,now());
  if(!reading)return reply(400,{status:'invalid_reading'});
  try{await store(reading)}catch{return reply(503,{status:'store_unavailable'})}
  return reply(200,{status:'stored',day:reading.day});
 };
}
