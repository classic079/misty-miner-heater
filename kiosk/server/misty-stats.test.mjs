import test from 'node:test';
import assert from 'node:assert/strict';
import {MISTY_STATS as ids,mistyStats} from '../app/misty-stats.mjs';
import {readMistyStats} from './misty-stats.mjs';
const now=Date.parse('2026-12-03T20:32:00-05:00');
const entity=(state,unit,last=now)=>({state,last_reported:new Date(last).toISOString(),attributes:unit?{unit_of_measurement:unit}:{}});
const sample=()=>({updatedAt:now,data:{
 [ids.temp]:entity('76.2','°F'),
 [ids.humidity]:entity('58.4','%'),
 [ids.ceramic]:entity('on'),
 [ids.heatLamp]:entity('on'),
 [ids.s9]:entity('on'),
 [ids.watts]:entity('330','W'),
}});
test('maps Govee cage temp, humidity, both heaters, and S9 watts',()=>{
 assert.equal(ids.temp,'sensor.snek_cage_govee_sensor_temperature');
 assert.equal(ids.humidity,'sensor.snek_cage_govee_sensor_humidity');
 assert.equal(ids.ceramic,'switch.misty_power_strip_plug_3');
 assert.equal(ids.heatLamp,'switch.misty_heat_lamp');
 assert.equal(ids.s9,'switch.mistyminer_active');
 assert.equal(ids.watts,'sensor.mistyminer_miner_consumption');
 const {readings,updatedLabel}=mistyStats(sample(),true,now);
 assert.deepEqual(readings.map(r=>[r.label,r.value,r.status]),[
  ['Cage','76.2°F','live'],['Humidity','58.4%','live'],['Ceramic','On','live'],['Heat lamp','On','live'],['S9','On · 330 W','live'],
 ]);
 assert.equal(readings[0].tone,'ok');
 assert.match(updatedLabel,/^Updated /);
 assert.doesNotMatch(updatedLabel,/stale/);
});
test('cage temp is green at 75F+, amber from 72 up to 75, red below 72',()=>{
 for(const [t,tone] of [['75','ok'],['74.9','warn'],['72','warn'],['71.9','cold'],['68','cold']]){
  const s=sample();s.data[ids.temp].state=t;
  assert.equal(mistyStats(s,true,now).readings[0].tone,tone,t);
 }
});
test('Govee temp older than 15 min is marked stale but still shows the last value',()=>{
 const s=sample();s.data[ids.temp].last_reported=new Date(now-15*60*1000).toISOString();
 const r=mistyStats(s,true,now).readings[0];
 assert.equal(r.status,'stale');assert.equal(r.value,'76.2°F');assert.equal(r.tone,'ok');
 s.data[ids.temp].last_reported=new Date(now-15*60*1000+1).toISOString();
 assert.equal(mistyStats(s,true,now).readings[0].status,'live');
});
test('humidity stale after 15 min still shows the last value',()=>{
 const s=sample();s.data[ids.humidity].last_reported=new Date(now-15*60*1000).toISOString();
 const r=mistyStats(s,true,now).readings[1];
 assert.equal(r.status,'stale');assert.equal(r.value,'58.4%');
});
test('transport stall or poll error marks readings stale without wiping the last values',()=>{
 const live=mistyStats(sample(),true,now+89999);
 assert.ok(live.readings.every(r=>r.status==='live'));
 const stalled=mistyStats(sample(),true,now+90000);
 assert.ok(stalled.readings.every(r=>r.status==='stale'));
 assert.equal(stalled.readings[0].value,'76.2°F');
 assert.match(stalled.updatedLabel,/stale/);
 assert.ok(mistyStats({...sample(),error:'Timed out'},true,now).readings.every(r=>r.status==='stale'));
});
test('disconnect with no payload is unavailable, not a fake zero',()=>{
 const {readings}=mistyStats(null,false,now);
 assert.ok(readings.every(r=>r.status==='unavailable'&&r.value==='—'));
});
test('invalid or missing sensors never become zero; actual zero humidity is valid',()=>{
 for(const value of ['',' ','unavailable','unknown','NaN',null]){
  const s=sample();s.data[ids.temp].state=value;
  assert.equal(mistyStats(s,true,now).readings[0].value,'—');
 }
 for(const value of ['-1','101']){
  const s=sample();s.data[ids.humidity].state=value;
  assert.equal(mistyStats(s,true,now).readings[1].status,'unavailable');
 }
 const s=sample();s.data[ids.humidity].state='0';
 assert.equal(mistyStats(s,true,now).readings[1].value,'0.0%');
 s.data[ids.temp].attributes.unit_of_measurement='°C';
 assert.equal(mistyStats(s,true,now).readings[0].status,'unavailable');
});
test('heaters and S9 report HA switch state; unavailable is not off',()=>{
 for(const state of ['on','off','unavailable','unknown']){
  const s=sample();s.data[ids.ceramic].state=state;s.data[ids.heatLamp].state=state;s.data[ids.s9].state=state;
  const {readings}=mistyStats(s,true,now);
  const expect=state==='on'?'On':state==='off'?'Off':'—';
  assert.equal(readings[2].value,expect);
  assert.equal(readings[3].value,expect);
  if(state==='on')assert.equal(readings[4].value,'On · 330 W');
  else if(state==='off')assert.equal(readings[4].value,'Off');
  else assert.equal(readings[4].value,'—');
 }
});
test('reader requests the six overlay entities and strips unrelated attributes',async()=>{
 const seen=[];const data=await readMistyStats(async id=>{seen.push(id);return {...sample().data[id],attributes:{unit_of_measurement:'°F',access_token:'secret'},context:{secret:'secret'}};});
 assert.deepEqual(seen,Object.values(ids));assert.ok(!JSON.stringify(data).includes('secret'));
 assert.ok(data[ids.temp].last_reported);
});
test('missing entities stay missing, and HTTP failure rejects the poll for stale treatment',async()=>{
 const data=await readMistyStats(async()=>null);assert.ok(Object.values(data).every(v=>v===null));
 await assert.rejects(readMistyStats(async()=>{throw Error('Offline');}));
});
