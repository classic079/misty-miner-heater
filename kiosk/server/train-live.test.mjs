import {test} from 'node:test';import assert from 'node:assert/strict';import {trainRecovery,rewindTarget,errorRetryDelay} from '../app/train-live.mjs';
const sample={hidden:false,now:100000,lastProgress:99000,lastRecovery:0,lag:8,state:1};
test('train leaves healthy playback alone',()=>assert.equal(trainRecovery(sample),'none'));
test('train catches a four-minute delay and resumes pauses',()=>{assert.equal(trainRecovery({...sample,lag:240}),'live');assert.equal(trainRecovery({...sample,state:2,lag:8}),'live');});
test('a playing player that is already near live is not remounted just because the clock looks stuck',()=>assert.equal(trainRecovery({...sample,lastProgress:50000}),'none'));
test('a 45s stall far from live seeks first instead of remounting',()=>assert.equal(trainRecovery({...sample,lastProgress:50000,lag:200}),'live'));
test('a second stall after a live seek remounts the player',()=>assert.equal(trainRecovery({...sample,lastProgress:50000,lag:200,liveAttempts:1}),'reload'));
test('Misty pauses do not trigger recovery',()=>assert.equal(trainRecovery({...sample,hidden:true,lastProgress:0,lag:240,state:2}),'none'));
test('train gives recovery time to settle',()=>assert.equal(trainRecovery({...sample,lastRecovery:90000,lastProgress:0,lag:240}),'none'));

test('intentional replay is not interrupted by catch-up or pause recovery',()=>{assert.equal(trainRecovery({...sample,replaying:true,lag:240,state:2,lastProgress:0}),'none');assert.equal(trainRecovery({...sample,replaying:false,lag:240}),'live');});
test('rewind subtracts ten seconds repeatedly and clamps to available start',()=>{assert.equal(rewindTarget(100),90);assert.equal(rewindTarget(rewindTarget(100)),80);assert.equal(rewindTarget(4),0);assert.equal(rewindTarget(NaN),null);});

test('lag-to-live threshold is 45 seconds',()=>{assert.equal(trainRecovery({...sample,lag:45}),'none');assert.equal(trainRecovery({...sample,lag:46}),'live');});
test('unstarted and cued players try to go live',()=>{assert.equal(trainRecovery({...sample,state:-1}),'live');assert.equal(trainRecovery({...sample,state:5}),'live');});
test('a stuck unstarted player seeks live first, then remounts',()=>{assert.equal(trainRecovery({...sample,state:-1,lastProgress:50000}),'live');assert.equal(trainRecovery({...sample,state:-1,lastProgress:50000,liveAttempts:1}),'reload');});
test('unready players remount after 45s even without a state reading',()=>{assert.equal(trainRecovery({...sample,state:Number.NaN,lag:Number.NaN,lastProgress:50000}),'reload');assert.equal(trainRecovery({...sample,state:Number.NaN,lag:Number.NaN}),'none');});
test('error remount backoff is 5s, 15s, 30s, then every 60s',()=>{assert.equal(errorRetryDelay(0),5000);assert.equal(errorRetryDelay(1),15000);assert.equal(errorRetryDelay(2),30000);assert.equal(errorRetryDelay(3),60000);assert.equal(errorRetryDelay(10),60000);});
