import {useEffect,useRef,useState,useCallback} from 'react';
import {Button} from '@/components/ui/button';
import {House,Maximize2,Minimize2,Volume2,VolumeX,RefreshCw,TrainFront} from 'lucide-react';
import {CameraFeed,type Snapshot} from './page';
import {automaticMisty,isMistyTime,updateMistyMode} from './motion.mjs';
import './living-room.css';
import {mistyStats} from './misty-stats.mjs';
import {trainRecovery,rewindTarget,errorRetryDelay} from './train-live.mjs';

type Player={getDuration:()=>number;getCurrentTime:()=>number;getPlayerState:()=>number;seekTo:(seconds:number,allowSeekAhead:boolean)=>void;mute:()=>void;unMute:()=>void;setVolume:(v:number)=>void;playVideo:()=>void;pauseVideo:()=>void;destroy:()=>void};
type YTWindow=Window & {YT?:{Player:new(el:HTMLElement,options:object)=>Player};onYouTubeIframeAPIReady?:()=>void};
const TRAIN_YOUTUBE_ID = (import.meta as {env?: {VITE_TRAIN_YOUTUBE_ID?: string}}).env?.VITE_TRAIN_YOUTUBE_ID || 'YOUR_TRAIN_STREAM_ID';
function Train({hidden=false}:{hidden?:boolean}){
 const mount=useRef<HTMLDivElement>(null),player=useRef<Player|null>(null);
 const hiddenRef=useRef(hidden),mutedRef=useRef(true),readyRef=useRef(false);
 const replayRef=useRef(false);
 const recovery=useRef({lastProgress:performance.now(),lastRecovery:0,lastTime:-1,lastDuration:-1,liveAttempts:0});
 const errorAttempt=useRef(0);
 const errorTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [status,setStatus]=useState('Connecting to train cam…'),[muted,setMuted]=useState(true),[retry,setRetry]=useState(0),[failed,setFailed]=useState(false);
 useEffect(()=>{mutedRef.current=muted;},[muted]);
 const remount=useCallback((reason='Reconnecting to live…')=>{
  if(errorTimer.current){clearTimeout(errorTimer.current);errorTimer.current=null;}
  const now=performance.now();
  recovery.current.lastRecovery=now;recovery.current.lastProgress=now;recovery.current.lastTime=-1;recovery.current.lastDuration=-1;recovery.current.liveAttempts=0;
  readyRef.current=false;setStatus(reason);setRetry(v=>v+1);
 },[]);
 const scheduleErrorRetry=useCallback(()=>{
  if(errorTimer.current)return;
  const delay=errorRetryDelay(errorAttempt.current);
  errorAttempt.current+=1;
  errorTimer.current=setTimeout(()=>{errorTimer.current=null;remount('Reconnecting to live…');},delay);
 },[remount]);
 const markPlaying=useCallback(()=>{
  errorAttempt.current=0;
  if(errorTimer.current){clearTimeout(errorTimer.current);errorTimer.current=null;}
  setFailed(false);
 },[]);
 useEffect(()=>()=>{if(errorTimer.current)clearTimeout(errorTimer.current);},[]);
 const goLive=useCallback(()=>{
  const p=player.current;if(!p||!readyRef.current||hiddenRef.current)return;
  replayRef.current=false;
  recovery.current.lastRecovery=performance.now();
  const end=p.getDuration();if(Number.isFinite(end)&&end>0)p.seekTo(end,true);
  p.playVideo();setStatus('Catching up to live…');
 },[]);
 const rewind=useCallback(()=>{
  const p=player.current;if(!p||!readyRef.current||hiddenRef.current)return;
  const target=rewindTarget(p.getCurrentTime());if(target===null)return;
  replayRef.current=true;p.seekTo(target,true);p.playVideo();
  recovery.current.lastProgress=performance.now();setStatus('Replay · Go live when ready');
 },[]);
 useEffect(()=>{
  const control=(e:Event)=>{const d=(e as CustomEvent).detail;if(d?.action==='train_rewind')rewind();else if(d?.action==='train_live')goLive();};
  window.addEventListener('kiosk-control',control);return()=>window.removeEventListener('kiosk-control',control);
 },[rewind,goLive]);
 useEffect(()=>{hiddenRef.current=hidden;if(hidden){player.current?.mute?.();player.current?.pauseVideo?.();}else if(replayRef.current){player.current?.playVideo?.();}else{goLive();}},[hidden,goLive]);
 useEffect(()=>{
  const timer=setInterval(()=>{
   try{
    if(hiddenRef.current)return;
    const now=performance.now(),tracker=recovery.current,p=player.current;
    if(!readyRef.current||!p){
     if(trainRecovery({hidden:false,replaying:replayRef.current,now,lastProgress:tracker.lastProgress,lastRecovery:tracker.lastRecovery,lag:Number.NaN,state:Number.NaN})==='reload')remount('Reconnecting to live…');
     return;
    }
    const pos=p.getCurrentTime(),end=p.getDuration(),state=p.getPlayerState();
    const lag=Number.isFinite(end)&&end>0&&Number.isFinite(pos)?Math.max(0,end-pos):NaN;
    const timeMoved=Number.isFinite(pos)&&Math.abs(pos-tracker.lastTime)>.1;
    const durMoved=Number.isFinite(end)&&tracker.lastDuration>=0&&Math.abs(end-tracker.lastDuration)>.1;
    if(timeMoved){tracker.lastTime=pos;tracker.lastProgress=now;tracker.liveAttempts=0;}
    else if(state===1&&durMoved){tracker.lastProgress=now;tracker.liveAttempts=0;}
    else if(state===1&&Number.isFinite(lag)&&lag<=45){tracker.lastProgress=now;tracker.liveAttempts=0;}
    if(Number.isFinite(end))tracker.lastDuration=end;
    const stalled=now-tracker.lastProgress>=45000;
    const action=trainRecovery({hidden:false,replaying:replayRef.current,now,lastProgress:tracker.lastProgress,lastRecovery:tracker.lastRecovery,lag,state,liveAttempts:tracker.liveAttempts});
    if(action==='reload')remount('Reconnecting to live…');
    else if(action==='live'){if(stalled)tracker.liveAttempts+=1;goLive();}
    else if(replayRef.current)setStatus('Replay'+(Number.isFinite(lag)?' · '+Math.round(lag)+'s behind':'')+' · Go live when ready');
    else if(state===1)setStatus(Number.isFinite(lag)?(lag<=30?'Near live · '+Math.round(lag)+'s behind':'Catching up · '+Math.round(lag)+'s behind'):'Playing · live delay unavailable');
   }catch{
    if(performance.now()-recovery.current.lastRecovery<30000)return;
    remount('Reconnecting to live…');
   }
  },5000);
  const resume=()=>{if(!document.hidden&&!hiddenRef.current){if(replayRef.current)player.current?.playVideo?.();else goLive();}};
  window.addEventListener('online',resume);document.addEventListener('visibilitychange',resume);
  return()=>{clearInterval(timer);window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};
 },[goLive,remount]);
 useEffect(()=>{
  const control=(e:Event)=>{const d=(e as CustomEvent).detail;if(d?.action!=='train_sound'||typeof d.value!=='boolean')return;setMuted(!d.value);if(!hiddenRef.current&&d.value)player.current?.unMute?.();else player.current?.mute?.();};
  window.addEventListener('kiosk-control',control);return()=>window.removeEventListener('kiosk-control',control);
 },[]);

 useEffect(()=>{
  let gone=false;readyRef.current=false;const w=window as YTWindow;
  recovery.current.lastProgress=performance.now();
  const timer=setTimeout(()=>{if(!gone)setStatus('If playback has not started, press Go live');},20000);
  const ready=()=>{
   if(gone||!mount.current||!w.YT)return;
   const frame=document.createElement('iframe');
   frame.title='Live train camera';
   frame.referrerPolicy='strict-origin-when-cross-origin';
   frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
   frame.allowFullscreen=true;
   frame.src='https://www.youtube.com/embed/'+encodeURIComponent(TRAIN_YOUTUBE_ID)+'?enablejsapi=1&autoplay=1&mute=1&playsinline=1&rel=0&origin='+encodeURIComponent(location.origin);
   mount.current.replaceChildren(frame);
   player.current=new w.YT.Player(frame,{
    events:{
     onReady:({target}:{target:Player})=>{if(gone)return;readyRef.current=true;recovery.current.lastProgress=performance.now();target.mute();target.setVolume(40);if(!hiddenRef.current)goLive();else target.pauseVideo();},
     onStateChange:({data}:{data:number})=>{if(gone)return;clearTimeout(timer);if(data===1){markPlaying();if(hiddenRef.current){player.current?.mute();player.current?.pauseVideo();return;}if(!mutedRef.current)player.current?.unMute();}setStatus(data===1?'Playing':data===2?'Paused':data===3?'Buffering…':data===0?'Stream ended':'Ready');},
     onAutoplayBlocked:()=>{if(!gone)setStatus('Press Go live to start');},
     onError:()=>{if(!gone){clearTimeout(timer);setFailed(true);setStatus('YouTube playback unavailable');scheduleErrorRetry();}}
    }
   });
  };
  if(w.YT?.Player)ready();else{
   w.onYouTubeIframeAPIReady=ready;
   if(!document.getElementById('rail-youtube-api')){
    const script=document.createElement('script');script.id='rail-youtube-api';script.src='https://www.youtube.com/iframe_api';
    script.onerror=()=>{if(!gone){setFailed(true);setStatus('YouTube could not connect');script.remove();scheduleErrorRetry();}};
    document.head.appendChild(script);
   }
  }
  return()=>{gone=true;readyRef.current=false;clearTimeout(timer);player.current?.destroy();player.current=null;if(w.onYouTubeIframeAPIReady===ready)w.onYouTubeIframeAPIReady=undefined;};
 },[retry,goLive,markPlaying,scheduleErrorRetry]);
 useEffect(()=>{if(!hidden&&!muted)player.current?.unMute?.();},[hidden,muted]);
 return <><div className="lr-train-video" ref={mount}/><div className="lr-train-controls"><output>{status}</output><Button aria-label="Rewind train feed 10 seconds" onClick={rewind}>↶ 10 sec</Button><Button onClick={goLive}>Go live</Button><Button aria-label={muted?'Turn train sound on':'Mute train sound'} onClick={()=>{if(!player.current)return;if(muted)player.current.unMute();else player.current.mute();setMuted(!muted);}}>{muted?<VolumeX/>:<Volume2/>}{muted?'Sound off':'Sound on'}</Button><Button aria-label="Reconnect train stream" onClick={()=>{errorAttempt.current=0;if(errorTimer.current){clearTimeout(errorTimer.current);errorTimer.current=null;}recovery.current.lastProgress=performance.now();recovery.current.lastRecovery=performance.now();setFailed(false);setStatus("Connecting to train cam…");setMuted(true);setRetry(v=>v+1);}}><RefreshCw/></Button>{failed&&<a href={`https://www.youtube.com/watch?v=${TRAIN_YOUTUBE_ID}`}>Open on YouTube ↗</a>}</div></>;
}

function CageStats({data,connected,now}:{data:Snapshot|null;connected:boolean;now:number}){
 const stats=mistyStats(data?.feeds.mistyStats,connected,now);
 return <aside className="lr-cage-stats" aria-label="Misty cage readings">
  <dl>{stats.readings.map(r=><div key={r.label} className={'lr-cage-reading '+r.status+(r.tone?' '+r.tone:'')} aria-label={r.label+': '+r.value+(r.status==='stale'?' (stale)':r.status==='unavailable'?' (unavailable)':'')+(r.detail?'; '+r.detail:'')}><dt>{r.label}{r.status==='stale'?' · stale':''}</dt><dd>{r.value}</dd></div>)}</dl>
  <p className="lr-cage-updated">{stats.updatedLabel}</p>
 </aside>;
}
function MistySwitch({onShowing,data,connected,now:statsNow}:{onShowing:(visible:boolean)=>void;data:Snapshot|null;connected:boolean;now:number}){
 const videoBox=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const box=videoBox.current,controls=box?.querySelector('.lr-train-controls');
  if(!box||!controls)return;
  const resize=()=>box.style.setProperty('--lr-player-controls-height',controls.getBoundingClientRect().height+'px');
  const observer=new ResizeObserver(resize);observer.observe(controls);resize();
  return()=>observer.disconnect();
 },[]);
 const [mode,setMode]=useState({enabled:true,manual:false,lastMotion:0});
 const {enabled,manual,lastMotion}=mode;
 const [now,setNow]=useState(()=>Date.now()),[watching,setWatching]=useState(false);
 const motion=useCallback(()=>{const now=Date.now();if(isMistyTime(now))setMode(s=>({...s,lastMotion:now}));},[]);
 useEffect(()=>{
  const control=(e:Event)=>{const d=(e as CustomEvent).detail;setMode(s=>updateMistyMode(s,d));};
  window.addEventListener('kiosk-control',control);return()=>window.removeEventListener('kiosk-control',control);
 },[]);

 const showing=manual||automaticMisty(enabled,lastMotion,now);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[]);
 useEffect(()=>onShowing(showing),[showing,onShowing]);
 return <div className={'lr-switch '+(showing?'show-misty':'')}>
  <div className="lr-switch-video" ref={videoBox}>
   <div className="lr-train-layer" style={{visibility:showing?'hidden':'visible'}}><Train hidden={showing}/></div>
   <div className="lr-misty-layer"><CameraFeed id="misty" title="Misty" subtitle="Cage camera" focus={false} onFocus={()=>{}} onMotion={motion} onWatch={setWatching}><span/></CameraFeed></div>
   <CageStats data={data} connected={connected} now={statsNow}/>
  </div>
  <div className="lr-auto-controls"><output>{manual?'Misty camera · manual view':showing?'Cage movement · returning after quiet':enabled?(!isMistyTime(now)?'Auto Misty: 8:30 p.m.–7 a.m.':watching?'Watching for Misty':'Misty camera reconnecting'):'Automatic switch paused'}</output><Button onClick={()=>{setMode(s=>updateMistyMode(s,{action:'misty_manual',value:!s.manual}));}}>{manual?'Back to trains':'View Misty'}</Button><Button aria-pressed={enabled} onClick={()=>{setMode(s=>updateMistyMode(s,{action:'misty_auto',value:!s.enabled}));}}>{enabled?'Auto Misty: on':'Auto Misty: off'}</Button></div>
 </div>;
}
const number=(v:unknown)=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
const fmt=(v:unknown,d=0)=>number(v)===null?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:d});
export default function LivingRoom(){
 const [data,setData]=useState<Snapshot|null>(null),[connected,setConnected]=useState(false),[clock,setClock]=useState(new Date()),[focus,setFocus]=useState<'battle'|'train'|null>(null),[battleVersion,setBattleVersion]=useState(0),[battleOnline,setBattleOnline]=useState<boolean|null>(null);
 const [mistyShowing,setMistyShowing]=useState(false);
 useEffect(()=>{
  const control=(e:Event)=>{const d=(e as CustomEvent).detail;if(d?.action==='focus'&&['all','battle','train'].includes(d.value))setFocus(d.value==='all'?null:d.value);};
  window.addEventListener('kiosk-control',control);return()=>window.removeEventListener('kiosk-control',control);
 },[]);

 const battleBox=useRef<HTMLDivElement>(null),battle=useRef<HTMLIFrameElement>(null);
 useEffect(()=>{
  document.title='Living Room · Battle / Rail / Home';
  const es=new EventSource('/api/events');es.onmessage=e=>{try{setData(JSON.parse(e.data));setConnected(true);}catch{setConnected(false);}};es.onerror=()=>setConnected(false);
  const timer=setInterval(()=>setClock(new Date()),1000);
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setFocus(null);};window.addEventListener('keydown',key);
  return()=>{es.close();clearInterval(timer);window.removeEventListener('keydown',key);};
 },[]);
 useEffect(()=>{
  if(!battleBox.current)return;
  const resize=()=>{if(!battleBox.current||!battle.current)return;const {width,height}=battleBox.current.getBoundingClientRect();const renderWidth=Math.max(960,Math.min(width,1600));const scale=width/renderWidth;battle.current.style.width=renderWidth+'px';battle.current.style.height=height/scale+'px';battle.current.style.transform='scale('+scale+')';};
  const observer=new ResizeObserver(resize);observer.observe(battleBox.current);resize();return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  let gone=false,wasDown=false,busy=false;
  const check=async()=>{if(busy)return;busy=true;try{const r=await fetch('/api/battle-health',{signal:AbortSignal.timeout(10000),cache:'no-store'});if(!r.ok)throw Error();const h=await r.json() as {reachable:boolean};if(gone)return;setBattleOnline(!!h.reachable);if(h.reachable&&wasDown)setBattleVersion(v=>v+1);wasDown=!h.reachable;}catch{if(!gone){setBattleOnline(false);wasDown=true;}}finally{busy=false;}};
  void check();const timer=setInterval(check,30000);return()=>{gone=true;clearInterval(timer);};
 },[]);
 const online=connected&&!!data?.ha.connected;
 const entity=(id:string)=>data?.states[id];
 const value=(id:string)=>online?entity(id)?.state:undefined;
 const weather=entity('weather.openweathermap')||entity('weather.forecast_home');
 const headerWeather=entity('weather.forecast_home')||weather;
 const headerWeatherFresh=online&&!!headerWeather?.last_updated&&clock.getTime()-Date.parse(headerWeather.last_updated)<2*60*60*1000;
 const flowReady=online&&entity('sensor.droplet_server_status')?.state==='connected';
 const alert=online&&(entity('binary_sensor.basement_droplet_high_flow_alert')?.state==='on'?'High water flow':entity('binary_sensor.basement_droplet_unusual_flow_alert')?.state==='on'?'Unusual water flow':null);
 const calendar=data?.feeds.calendar;
 const agendaFresh=connected&&!!calendar?.updatedAt&&clock.getTime()-calendar.updatedAt<15*60*1000&&!calendar.error;
 const today=clock.toLocaleDateString('en-CA',{timeZone:'America/New_York'});
 const events=(calendar?.data.events||[]).filter(e=>!e.done&&(e.day||e.start?.date||e.start?.dateTime?.slice(0,10)||'')>=today).slice(0,3);
 const tasks=(calendar?.data.tasks||[]).filter(t=>!t.done).slice(0,2);
 const expand=(which:'battle'|'train')=>setFocus(focus===which?null:which);
 return <main className={'lr-shell'+(focus?' lr-focus-'+focus:'')}>
  <header className="lr-top"><div className="lr-brand"><span>HOME /</span> LIVING ROOM</div><nav aria-label="Living room controls"><Button onClick={()=>location.assign("/")}><House/>Dashboard</Button>{focus&&<Button onClick={()=>setFocus(null)}><Minimize2/>All three</Button>}<Button onClick={()=>document.documentElement.requestFullscreen().catch(()=>{})}><Maximize2/>Full screen</Button></nav><div className="lr-clock-weather"><div className="lr-header-weather" aria-label="Local temperature"><strong>{fmt(headerWeatherFresh?headerWeather?.attributes.temperature:null)}{headerWeatherFresh?(headerWeather?.attributes.temperature_unit||'°F'):''}</strong><small>Local · {headerWeatherFresh?headerWeather?.state.replaceAll('_',' '):'Weather unavailable'}</small></div><time>{clock.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}<small>{clock.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}</small></time></div></header>
  <div className="lr-layout">
   <section className="lr-panel lr-battle"><header><div><span className="lr-index">01</span><h1>BTC BATTLE</h1></div><div>{battleOnline===false&&<span className="lr-warning">Reconnecting…</span>}<Button aria-label="Reload Battle" onClick={()=>setBattleVersion(v=>v+1)}><RefreshCw/></Button><Button aria-label={focus==='battle'?'Return to all three':'Expand Battle'} onClick={()=>expand('battle')}>{focus==='battle'?<Minimize2/>:<Maximize2/>}</Button></div></header><div className="lr-battle-body" ref={battleBox}><iframe ref={battle} title="Live Bitcoin Battle" src={'https://battle.h8s.us/?quality=epic&screen=living-room&reload='+battleVersion} allow="fullscreen" allowFullScreen/></div></section>
   <section className="lr-panel lr-rail"><header><div><span className="lr-index">02</span><TrainFront/><h2>{mistyShowing?'MISTY / CAGE CAM':'TRAIN CAM'}</h2></div><div><span className="lr-credit">{mistyShowing?'Live cage camera':'Live train feed'}</span><Button aria-label={focus==='train'?'Return to all three':'Expand train stream'} onClick={()=>expand('train')}>{focus==='train'?<Minimize2/>:<Maximize2/>}</Button></div></header><MistySwitch onShowing={setMistyShowing} data={data} connected={connected} now={clock.getTime()}/></section>
   <section className="lr-panel lr-home"><header><div><span className="lr-index">03</span><h2>AT HOME</h2></div><span className={'lr-status '+(online?'':'lr-warning')}>{online?'Connected':'Home data unavailable'}</span></header>
    <div className="lr-home-content"><div className="lr-metrics">
     <div><span>WATER NOW</span><strong>{fmt(flowReady?entity('sensor.droplet_flow_rate')?.state:null,2)}</strong><small>{flowReady?entity('sensor.droplet_flow_rate')?.attributes.unit_of_measurement||'gal/min':'Unavailable'}</small></div>
     <div><span>WATER TODAY</span><strong>{fmt(value('sensor.water_daily'),1)}</strong><small>{entity('sensor.water_daily')?.attributes.unit_of_measurement||'gal'}</small></div>
     <div><span>POWER NOW</span><strong>{fmt(value('sensor.house_power_minute_average'))}</strong><small>watts</small></div>
     <div><span>ENERGY TODAY</span><strong>{fmt(value('sensor.house_energy_today'),1)}</strong><small>kWh</small></div>
    </div>
    {alert&&<p className="lr-water-alert" role="alert">{alert}</p>}
    <div className="lr-agenda-head"><h3>Coming up</h3><span>{agendaFresh?(calendar?.data.partial?'Some calendars unavailable':'Calendars'):'Agenda unavailable'}</span></div>
    <div className="lr-events">{events.length?events.map((e,i)=><div className="lr-event" key={(e.summary||'')+i}><div><strong>{e.summary}</strong><small>{e.calendar}{!agendaFresh?' · Last received':''}</small></div><time>{new Date(e.start.dateTime||(e.start.date+'T12:00:00')).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}<small>{e.start.dateTime?new Date(e.start.dateTime).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'All day'}</small></time></div>):<p className="lr-empty">{agendaFresh?'Nothing else scheduled':'Waiting for agenda…'}</p>}</div>
    {tasks.length>0&&<div className="lr-tasks"><span>TO DO</span>{tasks.map(t=><span key={t.id}>{t.title}</span>)}</div>}
    </div>
   </section>
  </div>
 </main>;
}
