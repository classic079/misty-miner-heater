/** Recovery for an always-live unattended player. All times are monotonic milliseconds. */
export function trainRecovery({hidden,replaying=false,now,lastProgress,lastRecovery,lag,state,liveAttempts=0}){
 if(hidden||replaying||now-lastRecovery<30000)return 'none';
 const nearLive=state===1&&Number.isFinite(lag)&&lag<=45;
 if(now-lastProgress>=45000){
  if(nearLive)return 'none';
  const hasPlayer=state===-1||state===0||state===1||state===2||state===3||state===5;
  if(hasPlayer&&liveAttempts<1)return 'live';
  return 'reload';
 }
 if(state===2||state===0||state===-1||state===5||Number.isFinite(lag)&&lag>45)return 'live';
 return 'none';
}

export function rewindTarget(position){return Number.isFinite(position)?Math.max(0,position-10):null;}

/** Delay before the next auto-remount after a playback error. attempt is 0-based. */
export function errorRetryDelay(attempt){
 if(attempt<=0)return 5000;
 if(attempt===1)return 15000;
 if(attempt===2)return 30000;
 return 60000;
}
