// #1483: one announced retry after a navigation destroyed the evaluation context; nothing else is retried.
import assert from 'node:assert/strict';
import {createEvaluate,NAVIGATED} from './cdp-client.mjs';

const nav=()=>{throw Error('{"code":-32000,"message":"Inspected target navigated or closed"}')};
function harness(script){
 const calls=[],logs=[];let i=0;
 const send=async(method,params)=>{calls.push(params.expression);const step=script[i++];if(!step)throw Error('unexpected call');return step(params)};
 return {calls,logs,evaluate:createEvaluate(()=>send,{wait:async()=>{},log:m=>logs.push(m)})};
}
const value=v=>()=>({result:{value:v}});

{ // success: one call, no log
 const h=harness([value(42)]);
 assert.equal(await h.evaluate('6*7'),42);assert.equal(h.calls.length,1);assert.equal(h.logs.length,0);
}
{ // navigation mid-flight: wait for the new page, run again once, say so
 const h=harness([nav,nav,value(false),value(true),value('ok')]);
 assert.equal(await h.evaluate('probe()'),'ok');
 assert.deepEqual(h.calls,['probe()',"document.readyState==='complete'","document.readyState==='complete'","document.readyState==='complete'",'probe()']);
 assert.equal(h.logs.length,1);assert.match(h.logs[0],/retried once after a navigation · probe\(\)/);
}
{ // a second navigation failure is thrown, with the expression
 const h=harness([nav,value(true),nav]);
 await assert.rejects(h.evaluate('probe()'),e=>NAVIGATED.test(e.message)&&/after one retry · probe\(\)/.test(e.message));
}
{ // a real failure of the page is never retried
 const h=harness([()=>({exceptionDetails:{exception:{description:'TypeError: x is not a function'}}})]);
 await assert.rejects(h.evaluate('x()'),/TypeError: x is not a function/);assert.equal(h.calls.length,1);assert.equal(h.logs.length,0);
}
{ // a protocol timeout is never retried
 const h=harness([()=>{throw Error('CDP timeout after 15s: Runtime.evaluate')}]);
 await assert.rejects(h.evaluate('slow()'),/CDP timeout/);assert.equal(h.calls.length,1);
}
{ // a failing assertion after the retry still fails
 const h=harness([nav,value(true),()=>({exceptionDetails:{exception:{description:'Error: wrong state'}}})]);
 await assert.rejects(h.evaluate('check()'),/wrong state · after one retry/);
}
console.log('cdp client: ok');
