import json, subprocess, os, sys, tempfile
import urllib.error
from pathlib import Path
# Helpers live in scripts/; also accept copies sitting next to this file.
_SCRIPTS = Path(__file__).resolve().parents[1] / 'scripts'
sys.path.insert(0, str(_SCRIPTS))
from ha import post, get

def _ws_mjs():
    sibling = Path(__file__).resolve().with_name('ws.mjs')
    return str(sibling if sibling.is_file() else _SCRIPTS / 'ws.mjs')
E='sensor.snek_cage_govee_sensor_temperature'
BAT='sensor.snek_cage_govee_sensor_battery'
S9='switch.mistyminer_active'
W='sensor.mistyminer_miner_consumption'
HEAT='switch.misty_heat_lamp'
PLUG3='switch.misty_power_strip_plug_3'
HEATERS=[HEAT,PLUG3]
TRIP='input_boolean.misty_heater_safety_trip'
PHONE='notify.mobile_app_phone'
STALL_AT='input_datetime.misty_s9_last_stall_cycle'
COLD_AT='input_datetime.misty_last_cold_cage_alert'
PWR='number.mistyminer_power_limit'
PWR_SET='input_number.misty_s9_power_target'
PWR_AT='input_datetime.misty_s9_last_power_change'
PWR_ALERT_AT='input_datetime.misty_s9_last_power_alert'
BAND='input_text.misty_s9_temp_band'
BAND_AT='input_datetime.misty_s9_temp_band_since'
WIN_T='input_number.misty_s9_temp_window_high'
WIN_AT='input_datetime.misty_s9_temp_window_high_at'
BASE_W,T1_W,T2_W,T3_W,MAX_W=330,500,650,800,800
def pn(id,title,msg): return {"action":"persistent_notification.create","data":{"notification_id":id,"title":title,"message":msg}}
def ph(title,msg): return {"action":PHONE,"continue_on_error":True,"data":{"title":title,"message":msg}}
def ensure_datetime(oid,name,icon):
    eid='input_datetime.'+oid
    try:
        get('/api/states/'+eid)
        print('helper exists', eid)
        return
    except urllib.error.HTTPError as ex:
        if ex.code!=404:
            raise
    ws=_ws_mjs()
    out=tempfile.mktemp(prefix='misty-helper-', suffix='.json')
    msgs=[{"type":"input_datetime/create","name":name,"has_date":True,"has_time":True,"icon":icon}]
    subprocess.run(["node",ws,json.dumps(msgs),out],check=True,timeout=20)
    os.chmod(out,0o600)
    data=json.loads(Path(out).read_text())
    Path(out).unlink(missing_ok=True)
    rec=data.get("1") or {}
    print('helper create', oid, 'success', rec.get('success'), 'error', rec.get('error'), 'result', rec.get('result'))
def _ws(msgs):
    ws=_ws_mjs()
    out=tempfile.mktemp(prefix='misty-helper-', suffix='.json')
    subprocess.run(["node",ws,json.dumps(msgs),out],check=True,timeout=20)
    os.chmod(out,0o600)
    data=json.loads(Path(out).read_text())
    Path(out).unlink(missing_ok=True)
    return data.get('1') or {}
def ensure_number(oid,name,minv,maxv,step,initial,unit,icon,mode='box'):
    eid='input_number.'+oid
    try:
        get('/api/states/'+eid)
        print('helper exists', eid)
        return
    except urllib.error.HTTPError as ex:
        if ex.code!=404:
            raise
    rec=_ws([{"type":"input_number/create","name":name,"min":minv,"max":maxv,"step":step,"initial":initial,"mode":mode,"unit_of_measurement":unit,"icon":icon}])
    print('helper create', oid, 'success', rec.get('success'), 'error', rec.get('error'), 'result', rec.get('result'))
def ensure_text(oid,name,initial,icon):
    eid='input_text.'+oid
    try:
        get('/api/states/'+eid)
        print('helper exists', eid)
        return
    except urllib.error.HTTPError as ex:
        if ex.code!=404:
            raise
    rec=_ws([{"type":"input_text/create","name":name,"initial":initial,"icon":icon,"max":32}])
    print('helper create', oid, 'success', rec.get('success'), 'error', rec.get('error'), 'result', rec.get('result'))
ensure_datetime('misty_s9_last_stall_cycle','Misty S9 Last Stall Cycle','mdi:restart')
ensure_datetime('misty_last_cold_cage_alert','Misty Last Cold Cage Alert','mdi:thermometer-alert')
ensure_datetime('misty_s9_last_power_change','Misty S9 Last Power Change','mdi:lightning-bolt')
ensure_datetime('misty_s9_last_power_alert','Misty S9 Last Power Alert','mdi:bell-alert')
ensure_datetime('misty_s9_temp_band_since','Misty S9 Temp Band Since','mdi:timer')
ensure_datetime('misty_s9_temp_window_high_at','Misty S9 Temp Window High At','mdi:thermometer-high')
ensure_number('misty_s9_power_target','Misty S9 Power Target',100,800,10,330,'W','mdi:flash','box')
ensure_number('misty_s9_temp_window_high','Misty S9 Temp Window High',50,120,0.01,75,'°F','mdi:thermometer-high','box')
ensure_text('misty_s9_temp_band','Misty S9 Temp Band','init','mdi:chart-bell-curve')
tv="states('%s')|float(0)"%E
H='sensor.snek_cage_govee_sensor_humidity'
age="(now().timestamp() - [as_timestamp(states.%s.last_reported,0), as_timestamp(states.%s.last_reported,0)]|max)"%(E,H)
valid="is_number(states('%s')) and %s < 900"%(E,age)
stall="(not is_number(states('%s')) or states('%s')|float(0) < 50)"%(W,W)
cd_stall="(states('%s') in ['unknown','unavailable',''] or (now().timestamp() - as_timestamp(states('%s'),0)) >= 1800)"%(STALL_AT,STALL_AT)
cd_power="(states('%s') in ['unknown','unavailable',''] or (now().timestamp() - as_timestamp(states('%s'),0)) >= 900)"%(PWR_AT,PWR_AT)
cd_pwr_alert="(states('%s') in ['unknown','unavailable',''] or (now().timestamp() - as_timestamp(states('%s'),0)) >= 1800)"%(PWR_ALERT_AT,PWR_ALERT_AT)
cd_cold="(states('%s') in ['unknown','unavailable',''] or (now().timestamp() - as_timestamp(states('%s'),0)) >= 1800)"%(COLD_AT,COLD_AT)
status="Cage is {{ states('%s') }}F. Ceramic heater (plug 3): {{ states('%s') }}. Heat-lamp outlet: {{ states('%s') }}. S9: {{ states('%s') }} (consumption {{ states('%s') }} W). Safety trip: {{ states('%s') }}."%(E,PLUG3,HEAT,S9,W,TRIP)
A={}
A['misty_s9_stop_cage_over_79f']={
 "alias":"Misty - S9 Stop When Cage Over 79F",
 "description":"Stops the Antminer S9 (switch.mistyminer_active, Braiins OS pause) when the cage Govee reads above 79F for 2 min (also re-checked every 5 min). Restart is a separate automation (below 77F). Routine stop is silent; phone/persistent alerts are not sent for a normal 79F shutdown. A failure alert still fires if the S9 does not actually turn off after 60s. Out-of-range temperature alerts are handled by Misty - Cold Cage Alert (under 72F / urgent under 68F) and Misty - Heater Off When Cage Over 84F.",
 "triggers":[{"trigger":"numeric_state","entity_id":E,"above":79,"for":"00:02:00","id":"hot"},{"trigger":"time_pattern","minutes":"/5","id":"recheck"}],
 "conditions":[{"condition":"template","value_template":"{{ %s > 79 and is_number(states('%s')) and is_state('%s','on') }}"%(tv,E,S9)}],
 "actions":[
  {"action":"switch.turn_off","target":{"entity_id":S9}},
  {"delay":"00:01:00"},
  {"if":[{"condition":"not","conditions":[{"condition":"state","entity_id":S9,"state":"off"}]}],
   "then":[pn("misty_s9_stop_failed","Misty: S9 DID NOT STOP","Tried to stop the S9 but switch.mistyminer_active is {{ states('%s') }} after 60s. Cage temp {{ states('%s') }}F."%(S9,E)),ph("Misty: S9 did not stop","Stop command did not take effect; cage {{ states('%s') }}F. Check the S9."%E)]}],
 "mode":"single","max_exceeded":"silent"}
A['misty_s9_resume_cage_under_77f']={
 "alias":"Misty - S9 Resume When Cage Under 77F",
 "description":"Starts the S9 again when the cage Govee is below 77F for 2 min and the S9 has been off for over a minute (hysteresis with the 79F stop). Routine restart is silent; phone/persistent alerts are not sent for a normal 77F start. Out-of-range temperature alerts are handled by Misty - Cold Cage Alert (under 72F / urgent under 68F) and Misty - Heater Off When Cage Over 84F. Needs a fresh Govee reading.",
 "triggers":[{"trigger":"numeric_state","entity_id":E,"below":77,"for":"00:02:00"},{"trigger":"time_pattern","minutes":"/5"}],
 "conditions":[{"condition":"template","value_template":"{{ %s and %s < 77 }}"%(valid,tv)},
  {"condition":"state","entity_id":S9,"state":"off"},
  {"condition":"template","value_template":"{{ (now() - states.%s.last_changed).total_seconds() > 60 }}"%S9}],
 "actions":[{"action":"switch.turn_on","target":{"entity_id":S9}}],
 "mode":"single","max_exceeded":"silent"}
A['misty_heater_off_cage_over_84f']={
 "alias":"Misty - Heater Off When Cage Over 84F",
 "description":"Safety: turns the ceramic/red heat emitters (switch.misty_power_strip_plug_3) and the heat-lamp outlet (switch.misty_heat_lamp, which may also power a heat bulb) OFF and notifies when the cage Govee is above 84F for 2 min. Sets input_boolean.misty_heater_safety_trip so only this automation's own shutoff is reversed. Heaters are otherwise left on (they take priority over the S9).",
 "triggers":[{"trigger":"numeric_state","entity_id":E,"above":84,"for":"00:02:00"}],
 "conditions":[{"condition":"or","conditions":[{"condition":"state","entity_id":HEAT,"state":"on"},{"condition":"state","entity_id":PLUG3,"state":"on"}]}],
 "actions":[{"action":"input_boolean.turn_on","target":{"entity_id":TRIP}},
  {"action":"switch.turn_off","target":{"entity_id":HEATERS}},
  pn("misty_heater_tripped","Misty: HEATERS OFF - cage over 84F","Cage temp {{ states('%s') }}F stayed above 84F for 2 min. Ceramic heater (plug 3) and the heat-lamp outlet were turned off. They turn back on below 82F."%E),
  ph("Misty: heaters turned OFF","Cage {{ states('%s') }}F (over 84F). Tank heaters off; back on below 82F."%E)],
 "mode":"single","max_exceeded":"silent"}
A['misty_heater_on_cage_under_82f']={
 "alias":"Misty - Heater Back On When Cage Under 82F",
 "description":"Turns the ceramic/red heat emitters (plug 3) and the heat-lamp outlet back on once the cage Govee is below 82F, only if Misty - Heater Off When Cage Over 84F turned them off (input_boolean.misty_heater_safety_trip). Needs a fresh reading.",
 "triggers":[{"trigger":"numeric_state","entity_id":E,"below":82},{"trigger":"time_pattern","minutes":"/5"}],
 "conditions":[{"condition":"state","entity_id":TRIP,"state":"on"},
  {"condition":"template","value_template":"{{ %s and %s < 82 }}"%(valid,tv)}],
 "actions":[{"action":"switch.turn_on","target":{"entity_id":HEATERS}},
  {"action":"input_boolean.turn_off","target":{"entity_id":TRIP}},
  pn("misty_heater_restored","Misty: heaters back on","Cage temp {{ states('%s') }}F is under 82F. Ceramic heater (plug 3) and the heat-lamp outlet were turned back on."%E),
  ph("Misty: heaters back on","Cage {{ states('%s') }}F (under 82F). Tank heaters on again."%E)],
 "mode":"single","max_exceeded":"silent"}
A['misty_heaters_keep_on_under_84f']={
 "alias":"Misty - Heaters On When Cage Under 84F",
 "description":"Tank heaters (plug 3 ceramic/red heat and the heat-lamp outlet) take priority over the S9. If either is off while the cage Govee is under 84F and the 84F safety trip is not set, turn them back on after 2 min (re-checked every 5 min). Does not run after a safety trip; that restore is only below 82F, so this will not fight the 84F cutoff. Does not change the S9 79/77 thresholds.",
 "triggers":[{"trigger":"state","entity_id":PLUG3,"to":"off","for":"00:02:00"},
  {"trigger":"state","entity_id":HEAT,"to":"off","for":"00:02:00"},
  {"trigger":"time_pattern","minutes":"/5"}],
 "conditions":[{"condition":"state","entity_id":TRIP,"state":"off"},
  {"condition":"template","value_template":"{{ %s and %s < 84 }}"%(valid,tv)},
  {"condition":"or","conditions":[{"condition":"state","entity_id":PLUG3,"state":"off"},{"condition":"state","entity_id":HEAT,"state":"off"}]}],
 "actions":[{"action":"switch.turn_on","target":{"entity_id":HEATERS}}],
 "mode":"single","max_exceeded":"silent"}
stale_cond="{{ not is_number(states('%s')) and (now() - states.%s.last_changed).total_seconds() > 600 or %s > 900 }}"%(E,E,age)
A['misty_govee_stale_alert_stop_s9']={
 "alias":"Misty - Govee Silent 15 Min: Alert and Stop S9",
 "description":"If the cage Govee has not reported (neither temperature nor humidity; humidity updates every few seconds, temperature only when it changes) for 15 min (or is unknown/unavailable), alerts and stops the S9 (the uncontrolled heat source). Heaters are NOT switched off, except that heaters this system tripped off are turned back on (plug 3 and the heat-lamp outlet) because temperature is unknown. Re-checked every 5 min to keep the S9 stopped while the sensor is dead. Cold-cage and S9-stall watchdogs require a live Govee reading; this automation is what covers a dead sensor.",
 "triggers":[{"trigger":"template","value_template":"{{ %s > 900 }}"%age,"id":"alert"},
  {"trigger":"state","entity_id":E,"to":["unavailable","unknown"],"for":"00:15:00","id":"alert"},
  {"trigger":"time_pattern","minutes":"/5","id":"enforce"}],
 "conditions":[{"condition":"template","value_template":stale_cond}],
 "actions":[
  {"if":[{"condition":"state","entity_id":S9,"state":"on"}],"then":[{"action":"switch.turn_off","target":{"entity_id":S9}}]},
  {"if":[{"condition":"state","entity_id":TRIP,"state":"on"}],"then":[{"action":"switch.turn_on","target":{"entity_id":HEATERS}},{"action":"input_boolean.turn_off","target":{"entity_id":TRIP}}]},
  {"if":[{"condition":"trigger","id":"alert"}],"then":[
    pn("misty_govee_silent","Misty: cage sensor silent","The cage Govee has not reported for 15+ min. S9 miner stopped (if it was running). Tank heaters left on (or restored if this system had tripped them). Check the sensor/battery."),
    ph("Misty: cage sensor silent","Govee silent 15+ min. S9 stopped; tank heaters left on. Check sensor/battery.")]}],
 "mode":"single","max_exceeded":"silent"}
A['misty_govee_battery_low']={
 "alias":"Misty - Govee Battery Low",
 "description":"Alerts when the cage Govee battery is below 25% (when it drops below for 10 min, and again daily at 9 AM while still low).",
 "triggers":[{"trigger":"numeric_state","entity_id":BAT,"below":25,"for":"00:10:00"},{"trigger":"time","at":"09:00:00"}],
 "conditions":[{"condition":"template","value_template":"{{ is_number(states('%s')) and states('%s')|float(100) < 25 }}"%(BAT,BAT)}],
 "actions":[pn("misty_govee_battery","Misty: cage sensor battery low","Govee battery is {{ states('%s') }}%%. Replace the battery soon; heat safety depends on this sensor."%BAT),
  ph("Misty: Govee battery low","Cage Govee battery is {{ states('%s') }}%%. Replace it soon."%BAT)],
 "mode":"single","max_exceeded":"silent"}
A['misty_s9_stall_watchdog']={
 "alias":"Misty - S9 Stall Watchdog",
 "description":"If the S9 switch is ON and the cage Govee is under 77F (so the S9 should be heating) but miner consumption is under 50W, unknown, or unavailable for 10 min (re-checked every 5 min), cycle the S9 switch off (30s) then on, wait 5 min for boot, and alert if it is still not drawing 50W+. Auto-cycle at most once per 30 min to avoid loops. Short VONETS dropouts under 10 min are ignored. A power-target change can make consumption dip briefly while the tuner retunes, so this automation does not cycle the S9 for 15 min after Misty - Set S9 Power Target (max 800W) last ran. Needs a fresh Govee reading; a dead sensor is handled by Misty - Govee Silent 15 Min.",
 "triggers":[
  {"trigger":"numeric_state","entity_id":W,"below":50,"for":"00:10:00","id":"low"},
  {"trigger":"state","entity_id":W,"to":["unavailable","unknown"],"for":"00:10:00","id":"missing"},
  {"trigger":"template","value_template":"{{ %s }}"%stall,"for":"00:10:00","id":"stall"},
  {"trigger":"time_pattern","minutes":"/5","id":"recheck"}],
 "conditions":[
  {"condition":"state","entity_id":S9,"state":"on"},
  {"condition":"template","value_template":"{{ %s and %s < 77 }}"%(valid,tv)},
  {"condition":"template","value_template":"{{ %s }}"%stall},
  {"condition":"template","value_template":"{{ %s }}"%cd_stall},
  {"condition":"template","value_template":"{{ %s }}"%cd_power}],
 "actions":[
  {"action":"input_datetime.set_datetime","target":{"entity_id":STALL_AT},"data":{"datetime":"{{ now().strftime('%Y-%m-%d %H:%M:%S') }}"}},
  {"action":"switch.turn_off","target":{"entity_id":S9}},
  {"delay":"00:00:30"},
  {"action":"switch.turn_on","target":{"entity_id":S9}},
  {"delay":"00:05:00"},
  {"if":[{"condition":"template","value_template":"{{ %s and %s < 77 and %s }}"%(valid,tv,stall)}],
   "then":[
    pn("misty_s9_stall","Misty: S9 is not heating","Tried an automatic restart but the S9 is still not heating. "+status+" Please check the miner and the VONETS bridge."),
    ph("Misty: S9 is not heating","Cage {{ states('%s') }}F (under 77F, S9 should be on). Consumption {{ states('%s') }} W after an auto restart. Tank heaters: plug 3 {{ states('%s') }}, heat-lamp {{ states('%s') }}. Please check the miner / VONETS."%(E,W,PLUG3,HEAT))]}],
 "mode":"single","max_exceeded":"silent"}
A['misty_cold_cage_alert']={
 "alias":"Misty - Cold Cage Alert",
 "description":"If the cage Govee is under 72F for 10 min (or under 68F for 5 min; also re-checked every 5 min), turn tank heaters (plug 3 and the heat-lamp outlet) on unless the 84F safety trip is set, and alert with the current temp and heater/S9 state. Under 68F the alert is urgent. Phone+persistent alerts at most every 30 min. Needs a fresh Govee reading; a dead sensor is handled by Misty - Govee Silent 15 Min.",
 "triggers":[
  {"trigger":"numeric_state","entity_id":E,"below":72,"for":"00:10:00","id":"cold"},
  {"trigger":"numeric_state","entity_id":E,"below":68,"for":"00:05:00","id":"urgent"},
  {"trigger":"time_pattern","minutes":"/5","id":"recheck"}],
 "conditions":[{"condition":"template","value_template":"{{ %s and %s < 72 }}"%(valid,tv)}],
 "actions":[
  {"if":[{"condition":"state","entity_id":TRIP,"state":"off"},
         {"condition":"or","conditions":[{"condition":"state","entity_id":PLUG3,"state":"off"},{"condition":"state","entity_id":HEAT,"state":"off"}]}],
   "then":[{"action":"switch.turn_on","target":{"entity_id":HEATERS}}]},
  {"if":[{"condition":"template","value_template":"{{ %s }}"%cd_cold}],
   "then":[
    {"action":"input_datetime.set_datetime","target":{"entity_id":COLD_AT},"data":{"datetime":"{{ now().strftime('%Y-%m-%d %H:%M:%S') }}"}},
    {"if":[{"condition":"template","value_template":"{{ %s < 68 }}"%tv}],
     "then":[pn("misty_cold_cage","Misty: CAGE IS COLD","URGENT: "+status+" Tank heaters are turned on unless the 84F safety trip is set."),
             ph("Misty: CAGE IS COLD","URGENT: cage {{ states('%s') }}F (under 68F). S9 is {{ states('%s') }} ({{ states('%s') }} W). Ceramic heater (plug 3) {{ states('%s') }}, heat-lamp {{ states('%s') }}. Safety trip {{ states('%s') }}."%(E,S9,W,PLUG3,HEAT,TRIP))],
     "else":[pn("misty_cold_cage","Misty: cage is getting cold",status+" Tank heaters are turned on unless the 84F safety trip is set."),
             ph("Misty: cage is getting cold","Cage {{ states('%s') }}F (under 72F). S9 is {{ states('%s') }} ({{ states('%s') }} W). Ceramic heater (plug 3) {{ states('%s') }}, heat-lamp {{ states('%s') }}. Safety trip {{ states('%s') }}."%(E,S9,W,PLUG3,HEAT,TRIP))]}]}],
 "mode":"single","max_exceeded":"silent"}
# Desired S9 watts from cage temp, current setpoint, 10 min band, drop rule, 800 W hard cap.
desired_w="""{%% set t = %s %%}
{%% set cur = [800, states('%s')|int(states('%s')|int(330))] | min %%}
{%% set base, t1, t2, t3 = 330, 500, 650, 800 %%}
{%% if cur < 400 %%}{%% set i = 0 %%}
{%% elif cur < 575 %%}{%% set i = 1 %%}
{%% elif cur < 725 %%}{%% set i = 2 %%}
{%% else %%}{%% set i = 3 %%}
{%% endif %%}
{%% set tiers = [base, t1, t2, t3] %%}
{%% set high = states('%s')|float(t) %%}
{%% set high_at = as_timestamp(states('%s'), 0) %%}
{%% set drop = high_at > 0 and (now().timestamp() - high_at) <= 1800 and (high - t) >= 1.5 %%}
{%% set band_at = as_timestamp(states('%s'), 0) %%}
{%% set in_band_10 = band_at > 0 and (now().timestamp() - band_at) >= 600 %%}
{%% set desired_i = i %%}
{%% if drop %%}
  {%% set desired_i = [i + 1, 3] | min %%}
{%% elif t >= 75 %%}
  {%% set desired_i = [i - 1, 0] | max %%}
{%% elif t >= 74 %%}
  {%% if i > 1 %%}{%% set desired_i = i - 1 %%}
  {%% elif i < 1 and in_band_10 %%}{%% set desired_i = 1 %%}
  {%% endif %%}
{%% elif t >= 72 %%}
  {%% if i < 1 and in_band_10 %%}{%% set desired_i = 1 %%}
  {%% endif %%}
{%% elif t >= 68 %%}
  {%% if i < 2 and in_band_10 %%}{%% set desired_i = 2 %%}
  {%% endif %%}
{%% else %%}
  {%% if i < 3 and in_band_10 %%}{%% set desired_i = 3 %%}
  {%% endif %%}
{%% endif %%}
{{ [800, tiers[desired_i]] | min }}"""%(tv,PWR_SET,PWR,WIN_T,WIN_AT,BAND_AT)
band_t="""{%% set t = %s %%}{%% if t >= 75 %%}ge75{%% elif t >= 74 %%}ge74{%% elif t >= 72 %%}ge72{%% elif t >= 68 %%}ge68{%% else %%}lt68{%% endif %%}"""%tv
script={
 "alias":"Misty - Set S9 Power Target (max 800W)",
 "description":"Sets the Misty S9 Braiins power target through number.mistyminer_power_limit. HARD CLAMP: the value sent is always min(requested, 800) and never more than 800 W. Also writes input_number.misty_s9_power_target and input_datetime.misty_s9_last_power_change so the stall watchdog ignores tuner dips for 15 minutes after a change.",
 "mode":"queued",
 "max":3,
 "fields":{"watts":{"required":True,"selector":{"number":{"min":100,"max":800,"unit_of_measurement":"W"}}}},
 "variables":{"raw":"{{ watts | int(330) }}","target":"{{ [800, [100, raw | int] | max] | min }}"},
 "sequence":[
  {"condition":"template","value_template":"{{ (target | int) <= 800 and (target | int) >= 100 }}"},
  {"action":"input_datetime.set_datetime","target":{"entity_id":PWR_AT},"data":{"datetime":"{{ now().strftime('%Y-%m-%d %H:%M:%S') }}"}},
  {"action":"number.set_value","target":{"entity_id":PWR},"data":{"value":"{{ [800, target | int] | min }}"}},
  {"action":"input_number.set_value","target":{"entity_id":PWR_SET},"data":{"value":"{{ [800, target | int] | min }}"}},
 ]
}
print('script', post('/api/config/script/config/misty_s9_set_power_target', script))

def _band_for(temp):
    if temp>=75: return 'ge75'
    if temp>=74: return 'ge74'
    if temp>=72: return 'ge72'
    if temp>=68: return 'ge68'
    return 'lt68'

def _now_dt():
    import datetime as _dt
    return _dt.datetime.now().strftime('%Y-%m-%d %H:%M:%S')

def _initial_tier():
    try:
        temp=float(get('/api/states/'+E)['state'])
    except (TypeError, ValueError, urllib.error.HTTPError) as ex:
        print('skip initial tier, no numeric temp', ex)
        return
    if temp>=75: watts=BASE_W
    elif temp>=72: watts=T1_W
    elif temp>=68: watts=T2_W
    else: watts=T3_W
    post('/api/services/input_text/set_value', {"entity_id":BAND,"value":_band_for(temp)})
    post('/api/services/input_number/set_value', {"entity_id":WIN_T,"value":round(temp,2)})
    post('/api/services/input_datetime/set_datetime', {"entity_id":BAND_AT,"datetime":_now_dt()})
    post('/api/services/input_datetime/set_datetime', {"entity_id":WIN_AT,"datetime":_now_dt()})
    import time
    try:
        cur=int(float(get('/api/states/'+PWR_SET)['state']))
    except Exception:
        try:
            cur=int(float(get('/api/states/'+PWR)['state']))
        except Exception:
            cur=None
    if cur==watts:
        print('initial tier already set', watts, 'temp', temp)
        return
    last=None
    for i in range(10):
        try:
            last=post('/api/services/script/misty_s9_set_power_target', {"watts":watts})
            print('initial tier', watts, 'temp', temp, 'from', cur, last)
            return
        except Exception as ex:
            last=ex
            print('script not ready', i, ex)
            time.sleep(1)
    print('initial tier failed', last)

_initial_tier()

A['misty_s9_set_power_hard_cap']={
 "alias":"Misty - S9 Power Limit Hard Cap 800W",
 "description":"Safety: if number.mistyminer_power_limit is ever set above 800 W (manual or otherwise), immediately clamp it back to 800 W. This is a hard circuit ceiling and must never be exceeded.",
 "triggers":[
  {"trigger":"numeric_state","entity_id":PWR,"above":800,"id":"over"},
  {"trigger":"numeric_state","entity_id":PWR_SET,"above":800,"id":"helper"},
  {"trigger":"time_pattern","minutes":"/5","id":"recheck"}],
 "conditions":[{"condition":"or","conditions":[
  {"condition":"template","value_template":"{{ is_number(states('%s')) and states('%s')|float(0) > 800 }}"%(PWR,PWR)},
  {"condition":"template","value_template":"{{ is_number(states('%s')) and states('%s')|float(0) > 800 }}"%(PWR_SET,PWR_SET)}]}],
 "actions":[
  {"action":"script.misty_s9_set_power_target","data":{"watts":800}},
  pn("misty_s9_power_capped","Misty: S9 power target clamped to 800W","A power target above 800 W was detected and reset to 800 W (circuit ceiling). Cage {{ states('%s') }}F. S9 {{ states('%s') }} ({{ states('%s') }} W)."%(E,S9,W)),
  ph("Misty: S9 power clamped to 800W","A target above 800 W was reset to 800 W (circuit limit).")],
 "mode":"single","max_exceeded":"silent"}
A['misty_s9_adaptive_power']={
 "alias":"Misty - S9 Adaptive Power By Cage Temp",
 "description":"Raises or lowers the S9 Braiins power target from cage Govee temp to help keep Misty warm, with a HARD 800 W ceiling. Tiers: >=75F base 330 W; 72-75F for 10 min: 500 W; <72F for 10 min: 650 W; <68F for 10 min: 800 W. Steps down one tier at a time when temp recovers to >=74F (not below 500 W) and to 330 W only at >=75F. At most one change per 10 min. A drop of 1.5F or more within 30 min jumps up one tier. If the Govee is silent, the current target is held and an alert is sent (does not fall back to base). Does not change the S9 79/77 stop/resume rules or tank-heater priority. Uses script.misty_s9_set_power_target so every set is clamped to 800 W.",
 "variables":{"desired":desired_w},
 "triggers":[
  {"trigger":"numeric_state","entity_id":E,"above":72,"below":75,"for":"00:10:00","id":"band_500"},
  {"trigger":"numeric_state","entity_id":E,"below":72,"for":"00:10:00","id":"band_650"},
  {"trigger":"numeric_state","entity_id":E,"below":68,"for":"00:10:00","id":"band_800"},
  {"trigger":"numeric_state","entity_id":E,"above":74,"id":"down"},
  {"trigger":"numeric_state","entity_id":E,"above":75,"id":"down_base"},
  {"trigger":"state","entity_id":E,"id":"temp"},
  {"trigger":"time_pattern","minutes":"/5","id":"recheck"}],
 "actions":[
  {"if":[{"condition":"template","value_template":"{{ %s }}"%valid}],
   "then":[
    {"if":[{"condition":"or","conditions":[
      {"condition":"template","value_template":"{{ states('%s') in ['unknown','unavailable',''] or (now().timestamp() - as_timestamp(states('%s'),0)) > 1800 }}"%(WIN_AT,WIN_AT)},
      {"condition":"template","value_template":"{{ is_number(states('%s')) and %s > states('%s')|float(0) }}"%(WIN_T,tv,WIN_T)}]}],
     "then":[
      {"action":"input_number.set_value","target":{"entity_id":WIN_T},"data":{"value":"{{ %s }}"%tv}},
      {"action":"input_datetime.set_datetime","target":{"entity_id":WIN_AT},"data":{"datetime":"{{ now().strftime('%Y-%m-%d %H:%M:%S') }}"}}]},
    {"variables":{"new_band":band_t}},
    {"if":[{"condition":"template","value_template":"{{ new_band != states('%s') }}"%BAND}],
     "then":[
      {"action":"input_text.set_value","target":{"entity_id":BAND},"data":{"value":"{{ new_band }}"}},
      {"action":"input_datetime.set_datetime","target":{"entity_id":BAND_AT},"data":{"datetime":"{{ now().strftime('%Y-%m-%d %H:%M:%S') }}"}}]}],
   "else":[
    {"if":[{"condition":"template","value_template":"{{ %s }}"%cd_pwr_alert}],
     "then":[
      {"action":"input_datetime.set_datetime","target":{"entity_id":PWR_ALERT_AT},"data":{"datetime":"{{ now().strftime('%Y-%m-%d %H:%M:%S') }}"}},
      pn("misty_s9_power_held","Misty: cage sensor silent, S9 power target held","The cage Govee is silent or stale, so the S9 power target was left at {{ [800, states('%s')|int(330)] | min }} W (not reset to base). "%PWR_SET+status),
      ph("Misty: S9 power target held","Govee is silent; S9 power target held at {{ [800, states('%s')|int(330)] | min }} W (not reset to 330). Check the sensor."%PWR_SET)]}]},
  {"if":[{"condition":"template","value_template":"{{ %s }}"%valid},
         {"condition":"template","value_template":"{{ %s }}"%cd_power},
         {"condition":"template","value_template":"{{ desired|int != [800, states('%s')|int(states('%s')|int(330))]|min }}"%(PWR_SET,PWR)}],
   "then":[
    {"action":"script.misty_s9_set_power_target","data":{"watts":"{{ [800, desired|int] | min }}"}},
    pn("misty_s9_power_changed","Misty: S9 power target {{ [800, desired|int] | min }} W","Cage {{ states('%s') }}F. New S9 power target is {{ [800, desired|int] | min }} W (hard cap 800 W). Measured consumption was {{ states('%s') }} W. S9 is {{ states('%s') }}."%(E,W,S9))]}],
 "mode":"single","max_exceeded":"silent"}
for k,v in A.items():
    v['id']=k
    print(k,post('/api/config/automation/config/'+k,v))
