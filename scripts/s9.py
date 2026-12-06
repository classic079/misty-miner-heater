"""Read a Braiins OS Antminer S9 via the local cgminer API (port 4028).

Set S9_HOST (and optional S9_API_PORT) in the environment. See .env.example.
"""
import json
import os
import socket

from ha import get

S9_HOST = os.environ['S9_HOST']
S9_PORT = int(os.environ.get('S9_API_PORT', '4028'))


def api(cmd):
    try:
        s = socket.create_connection((S9_HOST, S9_PORT), timeout=6)
        s.sendall(json.dumps({'command': cmd}).encode())
        chunks = []
        while True:
            chunk = s.recv(65536)
            if not chunk:
                break
            chunks.append(chunk)
        s.close()
        return json.loads(b''.join(chunks).decode(errors='ignore').replace('\x00', ''))
    except Exception as e:
        return {'err': str(e)}


def snap():
    x = api('summary')
    if 'SUMMARY' in x:
        h = x.get('SUMMARY', [{}])[0].get('MHS 5s')
    else:
        h = x.get('err') or x['STATUS'][0].get('Msg')
    return (
        h,
        get('/api/states/switch.mistyminer_active')['state'],
        get('/api/states/sensor.snek_cage_govee_sensor_temperature')['state'],
    )
