// Stands between the ERP and the test database. PUT /<ms> on 27099 sets how long every answer takes.
import net from 'node:net'; import http from 'node:http';
let delay = 0;
net.createServer((c) => {
  const up = net.connect(27017, '127.0.0.1');
  let q = Promise.resolve();
  c.pipe(up);
  up.on('data', (d) => { const t = Date.now() + delay; q = q.then(() => new Promise((r) => setTimeout(r, Math.max(0, t - Date.now())))).then(() => { if (!c.destroyed) c.write(d); }); });
  const end = () => { c.destroy(); up.destroy(); };
  c.on('error', end); up.on('error', end); c.on('close', end); up.on('close', end);
}).listen(27018);
http.createServer((q, r) => { delay = Number(q.url.slice(1)) || 0; r.end(String(delay)); }).listen(27099);
