import {MISTY_STATS} from '../app/misty-stats.mjs';
// Poll these states because unchanged reports do not emit state_changed events.
// Only display fields leave this boundary; no credential-bearing attributes.
export async function readMistyStats(readState){
 return Object.fromEntries(await Promise.all(Object.values(MISTY_STATS).map(async id=>{
  const s=await readState(id);
  return [id,s?{state:s.state,last_reported:s.last_reported,attributes:{unit_of_measurement:s.attributes?.unit_of_measurement}}:null];
 })));
}
