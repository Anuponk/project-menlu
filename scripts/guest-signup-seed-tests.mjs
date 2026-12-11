// #876: what an email signup carries of this browser's guest progress, and how.
import assert from 'node:assert/strict';
import {guestSignupSeed,GUEST_SIGNUP_SEED_LIMIT} from '../src/persistence/guest-account.js';
import {createCloudPersistence} from '../src/persistence/cloud.js';
import {currentCatalogueOrigin} from '../src/campaign/catalogue-origin.js';

const store=(entries={})=>{const data=new Map(Object.entries(entries));return {getItem:k=>data.has(k)?data.get(k):null}};
const played={solved:{0:1,1:1,2:1},historyBackup:{0:1,1:1,2:1},badges:{},stars:{},performances:{},noHint:{},
 daily:{dates:{},rewards:{}},challenges:{},xp:45,skyScore:3,skyHistoryVersion:4,shards:4,catalogueOrigin:currentCatalogueOrigin};
const virgin={solved:{},historyBackup:{},badges:{},stars:{},performances:{},noHint:{},
 daily:{dates:{},rewards:{}},challenges:{},xp:0,skyScore:0,skyHistoryVersion:4,shards:3,catalogueOrigin:currentCatalogueOrigin};

assert.equal(guestSignupSeed(store()),null,'nothing saved, nothing sent');
assert.equal(guestSignupSeed(store({lumenProgressV1:JSON.stringify(virgin)})),null,'a virgin browser sends nothing');
assert.deepEqual(guestSignupSeed(store({lumenProgressV1:JSON.stringify(played)})),played,'a guest who played hands on their progress');
assert.equal(guestSignupSeed(store({lumenProgressV1:JSON.stringify(played),lumenCloudOwnerId:'someone'})),null,'an account cache is never handed to another account');
assert.equal(guestSignupSeed(store({lumenProgressV1:JSON.stringify({...played,walletRevision:2})})),null,'a cache with an account wallet is not a guest');
assert.equal(guestSignupSeed(store({lumenProgressV1:'{not json'})),null,'an unreadable save sends nothing');
assert.equal(guestSignupSeed(store({lumenProgressV1:JSON.stringify({...played,notes:'x'.repeat(GUEST_SIGNUP_SEED_LIMIT)})})),null,'above 2 MiB, nothing is sent');
const noShards={...played};delete noShards.shards;
assert.equal(guestSignupSeed(store({lumenProgressV1:JSON.stringify(noShards)})).shards,3,'the guest starter reserve is filled in as at a first login');

// The signup request carries the seed next to the daily receipt; a login never does.
const sent=[];
globalThis.fetch=async(url,init)=>{sent.push({url,body:JSON.parse(init.body)});return new Response(JSON.stringify({ok:true}),{status:200})};
const model={lumenSupabase:{auth:{signInWithPassword:async()=>({data:{session:{}},error:null})}}};
const cloud=createCloudPersistence(model,{getLocale:()=>'fr'},{setTimeout,console});
let result=await cloud.emailPasswordAuth('Player@Example.test','a-valid-password','https://lumen.nopuna.fr/',{createUser:true,guestSeed:played,dailyGuest:{day:'2026-12-10',key:'f'.repeat(64)}});
assert.deepEqual(result,{ok:true,pendingConfirmation:true});
assert.match(sent[0].url,/\/functions\/v1\/lumen-auth-mail$/);
assert.deepEqual(sent[0].body.guestSeed,played);
assert.deepEqual(sent[0].body.dailyGuest,{day:'2026-12-10',key:'f'.repeat(64)});
result=await cloud.emailPasswordAuth('player@example.test','a-valid-password','https://lumen.nopuna.fr/',{createUser:true});
assert.equal('guestSeed' in sent[1].body,false,'no seed, no field');
await cloud.emailPasswordAuth('player@example.test','any','https://lumen.nopuna.fr/',{guestSeed:played});
assert.equal(sent.length,2,'a login sends no mail request and no seed');
// #1294: the guest's ranking ticket rides along with a signup only.
await cloud.emailPasswordAuth('player@example.test','a-valid-password','https://lumen.nopuna.fr/',{createUser:true,guestTicket:'ab'.repeat(32)});
assert.equal(sent[2].body.guestTicket,'ab'.repeat(32));
assert.equal('guestTicket' in sent[1].body,false,'no ticket, no field');
await cloud.emailPasswordAuth('player@example.test','any','https://lumen.nopuna.fr/',{guestTicket:'ab'.repeat(32)});
assert.equal(sent.length,3,'a login sends no ticket');
console.log('Guest signup seed (#876): virgin browser, guest progress, account cache, wallet cache, size limit and signup request passed');
