# Architecture

Misty is a ball python enclosure heated by two sources, supervised by Home Assistant.

1. **Tank heaters (priority)** on a TP-Link KP303: ceramic / red emitters on one outlet, and a heat-lamp outlet on another. They stay on whenever the cage is under 84°F, unless a safety trip has fired.
2. **Antminer S9 heat reuse**, running Braiins OS. The miner is a room heater and a secondary source. It is stopped if the cage Govee is stale, or if the cage is already warm enough.

Live cage temperature and humidity come from a Govee sensor on the cool side (`sensor.snek_cage_govee_sensor_temperature`, Fahrenheit). A Tapo cage camera is brought into Home Assistant (go2rtc relay, `camera.mistycam`) and can be shown on the living-room kiosk.

The kiosk stats overlay reads cage temp, humidity, both heaters, and S9 on/off plus watts. The Home Assistant token stays on the server. [`kiosk/server/misty-stats.mjs`](../kiosk/server/misty-stats.mjs) forwards only `state`, `last_reported`, and `unit_of_measurement`. [`kiosk/app/living-room.tsx`](../kiosk/app/living-room.tsx) is the pane that draws the overlay. It also contains the train-camera player that shares that screen, and a few other household tiles that shipped with this export. Those tiles are not part of the heat control.

## Hardware

| Piece | Role |
| --- | --- |
| Antminer S9 (Braiins OS) | Room-level heat and hashing. `switch.mistyminer_active` pauses and resumes it. `number.mistyminer_power_limit` sets the Braiins power target. |
| Govee temp/humidity | Live cage reading used by the heat automations. |
| ESP32-S3 + Dallas one-wire probes | Hot-side and cool-side probes ([`esphome/snake-temp-sensor.yaml`](../esphome/snake-temp-sensor.yaml), GPIO16). Later found unresponsive. Current control uses the Govee. The YAML is here so the board can be rebuilt. |
| TP-Link KP303 | Ceramic / red emitters (`switch.misty_power_strip_plug_3`) and the heat-lamp outlet (`switch.misty_heat_lamp`). |
| Tapo camera | Cage view on the kiosk (`camera.mistycam`). |
| Shelly Dimmer 2 | Previously in the lighting path. Physically removed. Not part of the automations, and this repo has no dimmer source. |
| Living-room kiosk | Local Node dashboard. Compact Misty stats on the video pane. |

Entity IDs here are slightly generalized (power-strip suffixes and the phone notify target, `notify.mobile_app_phone`). Point them at your own entities before running [`automations/build.py`](../automations/build.py).

## Control logic

Defined in `automations/build.py` and pushed to Home Assistant. Routine miner start/stop at the 79/77 band is silent. Temperature alerts still fire when the cage is well outside the normal range.

- **S9 stop / resume.** Turn the miner off when the cage is above **79°F for 2 minutes**. Turn it back on when the cage is below **77°F for 2 minutes** and the switch has been off for more than 60 seconds. If a stop command has not taken effect after 60 seconds, a failure alert fires.
- **Tank heater safety.** Turn both tank heaters off when the cage is above **84°F for 2 minutes**, and set a safety trip flag. Restore them only when the cage is below **82°F**. Independently, if either heater is off while the cage is under 84°F and the trip is not set, turn them back on. Tank heaters take priority over the S9.
- **Low-temp alerts.** Under **72°F for 10 minutes**: alert and turn the tank heaters on, unless the 84°F trip is set. Under **68°F for 5 minutes**: the same automation alerts as urgent. Phone and persistent notifications are limited to one burst per 30 minutes.
- **Govee silent (15 minutes).** If neither temperature nor humidity has reported for 15 minutes, or the sensor is unknown, alert, stop the S9, and restore tank heaters if this system had tripped them. Heaters are not switched off when the sensor is dead. Cold-cage and stall watchdogs require a live reading. This automation covers a dead sensor.
- **Govee battery.** Alert when the battery is below 25% for 10 minutes, and again daily at 9:00 while it is still low.
- **S9 stall watchdog.** If the S9 switch is on, the cage is under 77°F, and miner consumption is under 50 W (or unknown) for 10 minutes, cycle the switch off for 30 seconds, then on. Auto-cycle at most once per 30 minutes. A power-target change can make consumption dip while the tuner retunes, so the watchdog ignores low watts for 15 minutes after a target change.
- **Adaptive S9 power, hard ceiling 800 W.**
  - At or above 75°F: base **330 W**
  - 72–75°F for 10 minutes: **500 W**
  - Under 72°F for 10 minutes: **650 W**
  - Under 68°F for 10 minutes: **800 W**
  - Step down one tier at a time. From 74°F up to 75°F the target does not go below 500 W. It returns to 330 W only at or above 75°F.
  - At most one change per 10 minutes.
  - A drop of 1.5°F within 30 minutes jumps up one tier.
  - If the Govee is silent, the current target is held. It is not reset to the 330 W base, and an alert is sent.
  - A guard resets any target above 800 W, including a manual one, back to 800 W.

Every power write goes through `script.misty_s9_set_power_target`, which clamps the value to 100–800 W before it touches `number.mistyminer_power_limit`.

## Measured figures

Taken from the live S9 and Home Assistant while the miner was hashing.

- At the base heat setting (330 W target) the miner drew about **324–330 W** and hashed about **3.2–3.3 TH/s**.
- A brief 400 W acceptance test settled near **399 W**.
- At the 500 W tier the miner settled near **498 W** and about **5.8–6.0 TH/s**.
- 650 W and 800 W are configured and were not force-tested, so there are no measured watts for those setpoints.
- The Home Assistant power-limit entity is the control that changes real watts. The 400 W test confirmed it: the Braiins tuner power limit and the measured draw followed that number entity.

## What this repo does not include

- Tokens, passwords, Wi-Fi SSIDs or PSKs, ESPHome API or OTA keys, MAC addresses, LAN or public IPs, LAN hostnames, emails, phone numbers, or a home address. The living-room pane embeds one public site URL that shipped with that screen.
- Home Assistant history dumps, Lovelace backups, or camera recordings.
- A working `secrets.yaml` or a file named `.env`.
- Dimmer firmware or automations. The Shelly Dimmer 2 was removed.
