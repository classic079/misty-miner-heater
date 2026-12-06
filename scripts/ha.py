"""Minimal Home Assistant REST helper.

Set HA_URL and HA_TOKEN in the environment (see .env.example).
This module never reads a token file and never hard-codes a host.
"""
import json
import os
import urllib.request

HA_URL = os.environ['HA_URL'].rstrip('/')
HA_TOKEN = os.environ['HA_TOKEN']


def _headers():
    return {'Authorization': 'Bearer ' + HA_TOKEN, 'Content-Type': 'application/json'}


def get(path):
    req = urllib.request.Request(HA_URL + path, headers=_headers())
    with urllib.request.urlopen(req, timeout=120) as resp:
        return json.load(resp)


def post(path, body):
    req = urllib.request.Request(
        HA_URL + path,
        data=json.dumps(body).encode(),
        headers=_headers(),
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        return json.load(resp)
