/** A tiny stand-in for the S3-compatible storage of the screenshots, in memory, for the browser tests only. */
import http from 'node:http';

const files = new Map();
http
  .createServer(async (req, res) => {
    const key = decodeURIComponent(new URL(req.url, 'http://store').pathname);
    if (req.method === 'PUT') {
      const parts = [];
      for await (const p of req) parts.push(p);
      files.set(key, Buffer.concat(parts));
      return res.end();
    }
    if (key === '/count') return res.end(String(files.size));
    if (req.method === 'DELETE') return res.writeHead(files.delete(key) ? 204 : 404).end();
    return files.has(key) ? res.end(files.get(key)) : res.writeHead(404).end();
  })
  .listen(Number(process.env.PICTURE_STORE_PORT || 3199), '127.0.0.1');
