/**
 * Stand-in for a mail account: SMTP to send, IMAP to read, and a small web address for the tests.
 * Nothing leaves this computer. Only the commands that nodemailer and node-imap use are answered.
 *
 *   GET  /sent            everything that was sent, as raw mail
 *   POST /inbox           puts a raw mail in the inbox ({ raw, folder? })
 *   POST /reset           empties the account
 */
import http from 'node:http';
import net from 'node:net';

const PORT = Number(process.env.MAIL_MOCK_PORT || 3196);
const SMTP_PORT = Number(process.env.MAIL_MOCK_SMTP_PORT || PORT + 1000);
const IMAP_PORT = Number(process.env.MAIL_MOCK_IMAP_PORT || PORT + 2000);

let uid = 0;
/** @type {{ to: string, raw: string }[]} */
let sent = [];
/** @type {Record<string, { uid: number, raw: Buffer, at: Date }[]>} */
let folders = { INBOX: [], 'Sent Mail': [] };
const put = (folder, raw) => folders[folder].push({ uid: ++uid, raw: Buffer.from(raw.replace(/\r?\n/g, '\r\n')), at: new Date() });

// ---------- SMTP ----------
net
  .createServer((socket) => {
    let buffer = '';
    let inData = false;
    let to = '';
    const say = (line) => socket.write(`${line}\r\n`);
    say('220 mock ready');
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      for (;;) {
        if (inData) {
          const end = buffer.indexOf('\r\n.\r\n');
          if (end < 0) return;
          const raw = buffer.slice(0, end).replace(/^\.\./gm, '.');
          buffer = buffer.slice(end + 5);
          inData = false;
          sent.push({ to, raw });
          say('250 kept');
          continue;
        }
        const end = buffer.indexOf('\r\n');
        if (end < 0) return;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const command = line.slice(0, 4).toUpperCase();
        if (command === 'EHLO' || command === 'HELO') say('250-mock\r\n250 AUTH PLAIN LOGIN');
        else if (command === 'AUTH') say('235 welcome');
        else if (command === 'RCPT') {
          to = line.match(/<([^>]*)>/)?.[1] || '';
          say(to.startsWith('nobody') ? '550 No such user here' : '250 ok');
        } else if (command === 'DATA') {
          inData = true;
          say('354 go on');
        } else if (command === 'QUIT') {
          say('221 bye');
          socket.end();
        } else say('250 ok');
      }
    });
  })
  .listen(SMTP_PORT, '127.0.0.1');

// ---------- IMAP ----------
const headerOf = (raw, names) => {
  const head = raw.toString('utf8').split('\r\n\r\n')[0].replace(/\r\n[ \t]+/g, ' ');
  return `${head.split('\r\n').filter((l) => names.includes(l.split(':')[0].toUpperCase())).join('\r\n')}\r\n\r\n`;
};

net
  .createServer((socket) => {
    let buffer = '';
    let open = [];
    socket.write('* OK mock ready\r\n');
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let end;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const [tag, ...rest] = line.split(' ');
        const command = rest.join(' ');
        const word = command.toUpperCase();
        const done = (text = 'done') => socket.write(`${tag} OK ${text}\r\n`);
        if (word.startsWith('CAPABILITY')) {
          socket.write('* CAPABILITY IMAP4rev1\r\n');
          done();
        } else if (word.startsWith('LOGIN')) {
          if (command.includes('wrong-password')) socket.write(`${tag} NO Invalid credentials\r\n`);
          else done();
        } else if (word.startsWith('LIST "" ""')) {
          socket.write('* LIST (\\Noselect) "/" ""\r\n');
          done();
        } else if (word.startsWith('LIST')) {
          socket.write('* LIST (\\HasNoChildren) "/" "INBOX"\r\n* LIST (\\HasNoChildren \\Sent) "/" "Sent Mail"\r\n');
          done();
        } else if (word.startsWith('SELECT') || word.startsWith('EXAMINE')) {
          open = folders[command.match(/"([^"]*)"/)?.[1] || 'INBOX'] || [];
          socket.write(`* ${open.length} EXISTS\r\n* 0 RECENT\r\n* FLAGS (\\Seen)\r\n* OK [UIDVALIDITY 1] ok\r\n* OK [UIDNEXT ${uid + 1}] ok\r\n`);
          done('[READ-WRITE] open');
        } else if (word.startsWith('UID SEARCH')) {
          socket.write(`* SEARCH${open.map((m) => ` ${m.uid}`).join('')}\r\n`);
          done();
        } else if (word.startsWith('UID FETCH')) {
          const uids = new Set(command.split(' ')[2].split(',').flatMap((r) => {
            const [a, b = a] = r.split(':').map(Number);
            return Array.from({ length: b - a + 1 }, (_, i) => a + i);
          }));
          const part = command.match(/BODY(?:\.PEEK)?\[([^\]]*)\]/i)?.[1] || '';
          const names = part.match(/\(([^)]*)\)/)?.[1].toUpperCase().split(' ');
          open.forEach((m, i) => {
            if (!uids.has(m.uid)) return;
            const body = names ? Buffer.from(headerOf(m.raw, names)) : m.raw;
            socket.write(`* ${i + 1} FETCH (UID ${m.uid} FLAGS () INTERNALDATE "01-Jan-2026 00:00:00 +0000" BODY[${part}] {${body.length}}\r\n`);
            socket.write(body);
            socket.write(')\r\n');
          });
          done();
        } else if (word.startsWith('LOGOUT')) {
          socket.write('* BYE\r\n');
          done();
          socket.end();
        } else done();
      }
    });
  })
  .listen(IMAP_PORT, '127.0.0.1');

// ---------- For the tests ----------
http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    if (req.url === '/inbox') {
      const { raw, folder = 'INBOX' } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      put(folder, raw);
    } else if (req.url === '/reset') {
      sent = [];
      folders = { INBOX: [], 'Sent Mail': [] };
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(sent));
  })
  .listen(PORT, '127.0.0.1');
