// Home Assistant websocket helper.
// Usage: node ws.mjs '<json array of commands>' outfile.json
// Requires HA_URL and HA_TOKEN in the environment. See .env.example.
import fs from 'node:fs';

const token = process.env.HA_TOKEN;
if (!token) {
  console.error('HA_TOKEN is required');
  process.exit(1);
}
const haUrl = process.env.HA_URL;
if (!haUrl) { console.error('HA_URL is required'); process.exit(1); }
const base = haUrl.replace(/^http/, 'ws');
const cmds = JSON.parse(process.argv[2]);
const outPath = process.argv[3];
const ws = new WebSocket(`${base}/api/websocket`);
const out = {};

ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data);
  if (d.type === 'auth_required') {
    ws.send(JSON.stringify({type: 'auth', access_token: token}));
  } else if (d.type === 'auth_ok') {
    cmds.forEach((c, i) => ws.send(JSON.stringify({...c, id: i + 1})));
  } else if (d.type === 'auth_invalid') {
    console.error('auth invalid');
    process.exit(1);
  } else if (d.type === 'result') {
    out[d.id] = d;
    if (Object.keys(out).length === cmds.length) {
      fs.writeFileSync(outPath, JSON.stringify(out));
      ws.close();
      process.exit(0);
    }
  }
});

setTimeout(() => {
  console.error('timeout');
  process.exit(2);
}, 60000);
