# Misty miner-heater

A ball python enclosure ("Misty") kept warm by two coordinated heat sources. Tank heaters are the priority. An Antminer S9 is the secondary source: its waste heat warms the room, and Home Assistant pauses it when the cage is already warm enough.

The miner is not the safety heat. Ceramic emitters and a heat-lamp outlet stay in charge of the cage. The S9 is stopped when the cage is warm, when the cage sensor goes silent, or when the miner is switched on but not actually drawing power.

A Shelly Dimmer 2 used to be in the lighting path. It was physically removed and is not part of this tree. There is no dimmer firmware or automation here.

## Why

An S9 turns electricity into hash and heat. This project points that heat at the enclosure instead of running a separate space heater beside a miner that would dump the same watts into the room anyway. Hashing continues only while the cage can use the heat, and only inside a hard power cap.

## Architecture

```mermaid
flowchart LR
  Govee["Govee cage sensor<br/>temp and humidity"] --> HA["Home Assistant<br/>automations/build.py"]
  ESP["ESP32-S3 Dallas probes<br/>not the live control path"] -.-> HA
  HA --> Heaters["TP-Link KP303<br/>tank heaters"]
  HA --> S9["Antminer S9<br/>Braiins OS"]
  HA --> Kiosk["Living-room kiosk<br/>stats overlay"]
  Cam["Tapo cage camera"] --> Kiosk
```

Live cage temperature and humidity come from a Govee sensor on the cool side. Home Assistant automations, defined in [`automations/build.py`](automations/build.py), switch the tank heaters and pause or resume the miner. The living-room kiosk shows cage temp, humidity, both heaters, and S9 on/off plus watts. The Home Assistant token stays on the server. The browser only receives the display fields.

An ESP32-S3 with Dallas one-wire probes was built for hot-side and cool-side readings. Those probes were later found unresponsive, so current control uses the Govee. [`esphome/snake-temp-sensor.yaml`](esphome/snake-temp-sensor.yaml) is included so the board can be rebuilt.

Full timing, tier, and failsafe rules are in [docs/architecture.md](docs/architecture.md).

## Hardware

| Piece | Role |
| --- | --- |
| Antminer S9, Braiins OS | Room heat and hashing. `switch.mistyminer_active` pauses and resumes it. `number.mistyminer_power_limit` sets the Braiins power target. |
| Govee temp/humidity | Live cage reading used by the heat automations. |
| ESP32-S3 + Dallas probes | Hot-side and cool-side probes on GPIO16. Designed, later unresponsive. Control uses the Govee. |
| TP-Link KP303 | Ceramic / red emitters on one outlet (`switch.misty_power_strip_plug_3`) and a heat-lamp outlet (`switch.misty_heat_lamp`). |
| Tapo camera | Cage view on the kiosk (`camera.mistycam`, via go2rtc). |
| Shelly Dimmer 2 | Removed. Not in the current automations. |
| Living-room kiosk | Local Node dashboard. Misty stats sit on the video pane. |

Entity IDs in this export are slightly generalized (power-strip suffixes and the phone notify target). Point them at your own entities before running the builder.

## Control and safety

Routine miner start and stop is silent. Alerts still fire when the cage is well outside the normal range or a command fails.

| Rule | Threshold |
| --- | --- |
| S9 off | Cage above **79°F** for 2 minutes. A failure alert fires if the switch is still not off after 60 seconds. |
| S9 on | Cage below **77°F** for 2 minutes, and the switch has been off for more than 60 seconds. Needs a fresh Govee reading. |
| Tank heaters off | Cage above **84°F** for 2 minutes. Sets a safety-trip flag. |
| Tank heaters back on | Cage below **82°F**, and only if this system tripped them. |
| Heater-first | If either tank heater is off while the cage is under 84°F and the trip is not set, turn both back on. Tank heaters outrank the S9. |
| Cold alert | Under **72°F** for 10 minutes. Turns tank heaters on unless the 84°F trip is set. |
| Urgent cold alert | Under **68°F** for 5 minutes. Same heater action, urgent alert. |
| Govee silent | No temperature or humidity report for **15 minutes** (or the sensor is unknown). Alert, stop the S9, and restore tank heaters if this system had tripped them. Heaters are not switched off on a dead sensor. |
| S9 stall watchdog | Switch on, cage under 77°F, consumption under 50 W or unknown for 10 minutes: cycle the switch off for 30 seconds, then on. At most once per 30 minutes. Ignores low watts for 15 minutes after a power-target change. |
| Power tiers | At or above 75°F: **330 W**. 72–75°F for 10 minutes: **500 W**. Under 72°F for 10 minutes: **650 W**. Under 68°F for 10 minutes: **800 W**. |
| Hard cap | **800 W**. Any target above 800 W is clamped back to 800 W. One change at most every 10 minutes. A drop of 1.5°F within 30 minutes jumps up one tier. If the Govee is silent, the current target is held (not reset to 330 W) and an alert is sent. Step-down is one tier at a time: not below 500 W until 75°F, and back to 330 W only at or above 75°F. |

650 W and 800 W are configured. They were not force-tested, so this repo has no measured watts for those setpoints.

## Measured power and hashrate

Taken from the live S9 and Home Assistant while the miner was hashing. These are measured readings, not estimates.

| Setpoint | What was measured |
| --- | --- |
| 330 W heat setting | About **324–330 W** and about **3.2–3.3 TH/s**. |
| 400 W acceptance test | Settled near **399 W**. |
| 500 W tier | Settled near **498 W** and about **5.8–6.0 TH/s**. |
| 650 W and 800 W | Configured, not force-tested. No measured watts here. |

The 400 W test confirmed that `number.mistyminer_power_limit` is the control that changes real watts: the Braiins tuner power limit and the measured draw both followed that Home Assistant number.

## Layout

```
automations/build.py     Home Assistant helpers, script, and automations
scripts/ha.py            REST helper. Reads HA_URL and HA_TOKEN from the environment
scripts/ws.mjs           Websocket helper used to create HA helpers
scripts/s9.py            Braiins OS cgminer read helper (summary + HA state)
esphome/                 ESP32-S3 Dallas probe firmware
kiosk/app/               Stats overlay, train-player recovery, living-room pane
kiosk/server/            Stats reader and node:test tests
docs/architecture.md     Control rules in one place
.env.example             Variable names only. No secrets
```

## How to run and adapt

This repo does not ship tokens, Wi-Fi credentials, host addresses, or a file named `.env`. Copy the examples and fill them in locally. Both `secrets.yaml` and `.env` are gitignored.

```bash
# Home Assistant and the S9. Use your own URL and host.
# Copy .env.example to a gitignored file if you want the values on disk.
export HA_URL='<HA_URL>'
export HA_TOKEN='<HA_TOKEN>'
export S9_HOST='<S9_HOST>'
export S9_API_PORT=4028   # optional, this is the default

# ESPHome board. Then set real SSIDs, keys, and Dallas ROM IDs.
cp esphome/secrets.example.yaml esphome/secrets.yaml
```

**Push automations.** `automations/build.py` writes to a live Home Assistant: it creates helpers if they are missing, uploads `script.misty_s9_set_power_target`, upserts every Misty automation, and sets an initial power tier from the current cage temperature. Run it only against an instance you intend to change.

```bash
python3 automations/build.py
```

The builder imports `scripts/ha.py` and shells out to `scripts/ws.mjs`. Node is required for the websocket helper. Retarget the entity IDs at the top of `automations/build.py` (cage sensor, miner switch, power limit, heater outlets, `notify.mobile_app_phone`) before you run it.

**Read the miner.** `scripts/s9.py` is a small library. From the repo root, with the variables above set:

```bash
python3 -c 'import sys; sys.path.insert(0, "scripts"); import s9; print(s9.snap())'
```

That prints the cgminer 5-second hashrate (or an error), the miner switch state, and the cage temperature.

**ESPHome.** After `secrets.yaml` is filled in, compile or flash with the ESPHome CLI:

```bash
esphome compile esphome/snake-temp-sensor.yaml
```

Replace `dallas_hot_address` and `dallas_cool_address` in the YAML with the ROM IDs from your probe logs. The shipped IDs are placeholders.

**Kiosk overlay.** The display mapping and the server reader are plain Node modules. The reader copies state, `last_reported`, and the unit. It drops other attributes so a credential sitting on an entity cannot ride along to the browser.

```bash
node --test kiosk/server/misty-stats.test.mjs kiosk/server/train-live.test.mjs
```

[`kiosk/app/living-room.tsx`](kiosk/app/living-room.tsx) is the pane that hosts the overlay, including the train-camera recovery that shares that screen. It imports dashboard pieces that are not in this repo (`@/components/ui/button`, `./page`, `./motion.mjs`), so that file does not build on its own. `VITE_TRAIN_YOUTUBE_ID` in `.env.example` is the optional train-stream id for that pane.

## Tech stack

- Home Assistant automation and script config API, plus a short-lived websocket session to create helpers
- Python 3 standard library for the builder and the S9 reader (no third-party packages)
- ESPHome on an ESP32-S3 (Arduino framework), Dallas one-wire temperature
- Braiins OS cgminer API on port 4028
- Node.js for the websocket helper, the kiosk stats modules, and `node:test`

## Built by

Built by [classic079](https://github.com/classic079). The S9 is a room heater that happens to hash: tank heaters keep the enclosure safe, and the miner runs only while that heat is useful.
