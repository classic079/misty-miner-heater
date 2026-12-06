// Read-only display mapping for the living-room train overlay.
// Independent of legacy dashboard control mappings in server/model.mjs.
export const MISTY_STATS = Object.freeze({
 temp:'sensor.snek_cage_govee_sensor_temperature',
 humidity:'sensor.snek_cage_govee_sensor_humidity',
 ceramic:'switch.misty_power_strip_plug_3',
 heatLamp:'switch.misty_heat_lamp',
 s9:'switch.mistyminer_active',
 watts:'sensor.mistyminer_miner_consumption',
});
const FRESH_MS=15*60*1000;
const TRANSPORT_MS=90*1000;
const age=(at,now)=>{const n=typeof at==='number'?at:Date.parse(at||'');return Number.isFinite(n)?now-n:Infinity;};
const fresh=(at,limit,now)=>age(at,now)>=0&&age(at,now)<limit;
const numeric=s=>typeof s?.state==='string'&&s.state.trim()!==''&&Number.isFinite(Number(s.state))?Number(s.state):null;
const unavailable=(label,detail='Unavailable')=>({label,value:'—',status:'unavailable',detail});
const formatTime=ts=>{
 if(!Number.isFinite(ts))return null;
 return new Date(ts).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
};
const tempTone=n=>n>=75?'ok':n>=72?'warn':'cold';
export function mistyStats(entry,connected,now=Date.now()){
 const s=entry?.data||{};
 const transport=connected&&!entry?.error&&fresh(entry?.updatedAt,TRANSPORT_MS,now);
 const stamp=entity=>{
  const n=typeof entity?.last_reported==='number'?entity.last_reported:Date.parse(entity?.last_reported||'');
  return Number.isFinite(n)?n:null;
 };
 const numberReading=(entity,label,unitOk,format)=>{
  const n=numeric(entity),unit=entity?.attributes?.unit_of_measurement;
  if(n===null||!unitOk(unit,n))return unavailable(label);
  const isStale=!transport||!fresh(entity.last_reported,FRESH_MS,now);
  return {label,value:format(n),status:isStale?'stale':'live',detail:isStale?'Stale · waiting for a fresh reading':'Sensor reported',reportedAt:stamp(entity)};
 };
 const temp=()=>{
  const entity=s[MISTY_STATS.temp];
  const reading=numberReading(entity,'Cage',(unit,n)=>['F','°F'].includes(unit)&&n>=0&&n<=140,n=>n.toFixed(1)+'°F');
  if(reading.status!=='unavailable')reading.tone=tempTone(numeric(entity));
  return reading;
 };
 const humidity=()=>numberReading(s[MISTY_STATS.humidity],'Humidity',(unit,n)=>unit==='%'&&n>=0&&n<=100,n=>n.toFixed(1)+'%');
 const sw=(entity,label)=>{
  if(!['on','off'].includes(entity?.state))return unavailable(label);
  const isStale=!transport;
  return {label,value:entity.state==='on'?'On':'Off',status:isStale?'stale':'live',detail:'HA switch state'};
 };
 const s9=()=>{
  const swEnt=s[MISTY_STATS.s9], wattsEnt=s[MISTY_STATS.watts], w=numeric(wattsEnt);
  if(!['on','off'].includes(swEnt?.state))return unavailable('S9');
  const watts=w===null?'— W':Math.round(w)+' W';
  const value=swEnt.state==='on'?'On · '+watts:'Off';
  const isStale=!transport||(w!==null&&!fresh(wattsEnt.last_reported,FRESH_MS,now)&&swEnt.state==='on');
  return {label:'S9',value,status:isStale?'stale':'live',detail:'HA switch and consumption'};
 };
 const readings=[temp(),humidity(),sw(s[MISTY_STATS.ceramic],'Ceramic'),sw(s[MISTY_STATS.heatLamp],'Heat lamp'),s9()];
 const times=[stamp(s[MISTY_STATS.temp]),stamp(s[MISTY_STATS.humidity]),typeof entry?.updatedAt==='number'?entry.updatedAt:null].filter(t=>t!==null);
 const updatedAt=times.length?Math.max(...times):null;
 const clock=formatTime(updatedAt);
 const marked=readings.some(r=>r.status==='stale');
 const updatedLabel=clock?(marked?'Updated '+clock+' · stale':'Updated '+clock):'Updated —';
 return {readings,updatedAt,updatedLabel};
}
