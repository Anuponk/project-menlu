import test from 'node:test';
import assert from 'node:assert/strict';
import { observedDeviceKind } from '../src/persistence/device-kind.js';
import { playerDeviceLabel, playerPlan } from '../src/admin/views.js';
test('conservative device observation, never from absence of Android',()=>{
 assert.equal(observedDeviceKind({userAgent:'Mozilla Windows NT 10.0',maxTouchPoints:0}),'computer');
 assert.equal(observedDeviceKind({userAgent:'Mozilla X11 Linux x86_64',maxTouchPoints:0}),'computer');
 assert.equal(observedDeviceKind({userAgent:'Mozilla Macintosh',maxTouchPoints:5}),'mobile');
 assert.equal(observedDeviceKind({userAgent:'Mozilla Windows NT 10.0',maxTouchPoints:5}),'unknown');
 assert.equal(observedDeviceKind({userAgent:'Mozilla Linux Android',maxTouchPoints:0}),'mobile');
 assert.equal(observedDeviceKind({userAgent:'Mozilla Macintosh'}),'unknown');
 assert.equal(observedDeviceKind({},true),'mobile');
 assert.equal(observedDeviceKind({}),'unknown');
});
test('cockpit distinguishes missing, stale and multi-device observations',()=>{
 const at='2027-01-01T08:00:00Z';
 assert.equal(playerDeviceLabel(null),'Non observé');
 assert.match(playerDeviceLabel({firstArrival:{platform:'desktop',at}}),/Non observé.*première arrivée.*non probante/);
 assert.match(playerDeviceLabel({at,last:'mobile',computer:true,computerAt:at,mobile:true,mobileAt:at}),/Ordinateur.*Mobile\/tablette.*dernière observation : Mobile/);
 assert.match(playerDeviceLabel({at,last:'computer',computerAt:at,stale:true}),/ancien/);
 assert.equal(playerPlan('players','computer'),'computer');
 assert.equal(playerPlan('premium','computer'),'all');
});
