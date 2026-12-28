import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';

/**
 * Reads a public web page for the lead finder. The addresses come from an open list anyone can add to,
 * so only public servers on the usual ports are reached: never this server, its network or its host.
 */

export interface PageAnswer {
  /** Address after redirects. */
  url: string;
  status: number;
  html: string;
  /** The server turned an automatic visitor away; says nothing about what people see. */
  refused: boolean;
}

/** Why a page could not be read. Only `dead` means that nobody can open it. */
export type FailKind = 'dead' | 'certificate' | 'unclear';

export class PageError extends Error {
  constructor(readonly kind: FailKind, message: string, readonly code = '') {
    super(message);
  }
}

const MAX_BYTES = 3_000_000;
const TIMEOUT_MS = 15_000;
const AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

const PHONE_AGENT = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';

const PRIVATE = new net.BlockList();
for (const [range, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) PRIVATE.addSubnet(range, bits, 'ipv4');

export function isPublicAddress(address: string): boolean {
  const kind = net.isIP(address);
  if (kind === 4) return !PRIVATE.check(address, 'ipv4');
  if (kind !== 6) return false;
  // Only global unicast, and not the ranges that wrap an IPv4 address.
  const first = parseInt(address.split(':')[0] || '0', 16);
  return first >= 0x2000 && first <= 0x3fff && !/^(2002|2001:0{0,4}:|2001::|2001:db8)/i.test(address);
}

/** Looks the name up and refuses to connect when the answer is not a public server. */
const publicLookup: net.LookupFunction = (hostname, options, done) => {
  dns.lookup(hostname, { ...options, all: true }, (error, found) => {
    if (error) return done(error, '', 0);
    const open = (found as dns.LookupAddress[]).filter((a) => isPublicAddress(a.address));
    if (!open.length) return done(Object.assign(new Error('Not a public address'), { code: 'EPRIVATE' }), '', 0);
    if ((options as dns.LookupOptions).all) (done as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, open);
    else done(null, open[0].address, open[0].family);
  });
};

function failure(error: NodeJS.ErrnoException): PageError {
  const code = error.code || '';
  if (code === 'CERT_HAS_EXPIRED') return new PageError('certificate', 'The security certificate has expired.', code);
  if (code === 'ERR_TLS_CERT_ALTNAME_INVALID') return new PageError('certificate', 'The security certificate belongs to another website.', code);
  if (code === 'DEPTH_ZERO_SELF_SIGNED_CERT') return new PageError('certificate', 'The security certificate was not issued by anyone browsers trust.', code);
  if (code === 'ENOTFOUND') return new PageError('dead', 'The web address leads nowhere.', code);
  if (code === 'ECONNREFUSED') return new PageError('dead', 'The server refuses every visit.', code);
  return new PageError('unclear', 'The website did not answer.', code || error.message);
}

export interface FetchOptions {
  /** Read on although the certificate is bad, to see what the page says. Nothing is ever sent. */
  ignoreCertificate?: boolean;
  timeoutMs?: number;
  /** Ask for the page the way a phone does. */
  asPhone?: boolean;
}

function once(url: URL, { ignoreCertificate = false, timeoutMs = TIMEOUT_MS, asPhone = false }: FetchOptions): Promise<{ status: number; location: string; html: string }> {
  return new Promise((resolve, reject) => {
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, '')) || !url.hostname.includes('.')) return reject(new PageError('unclear', 'Not a public website.', 'EPRIVATE'));
    if (url.port && !['80', '443'].includes(url.port)) return reject(new PageError('unclear', 'Not a public website.', 'EPORT'));
    const secure = url.protocol === 'https:';
    const timer = setTimeout(() => req.destroy(Object.assign(new Error('Timed out'), { code: 'ETIMEDOUT' })), timeoutMs);
    const fail = (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(failure(error));
    };
    const req = (secure ? https : http).request(
      url,
      {
        lookup: publicLookup,
        agent: false,
        ...(secure ? { rejectUnauthorized: !ignoreCertificate } : {}),
        headers: {
          'User-Agent': asPhone ? PHONE_AGENT : AGENT,
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        const location = res.headers.location || '';
        const type = String(res.headers['content-type'] || 'text/html');
        const finish = (html: string) => {
          clearTimeout(timer);
          resolve({ status, location, html });
        };
        if ((status >= 300 && status < 400) || !/html|xml|text\/plain/i.test(type)) {
          res.destroy();
          return finish('');
        }
        const encoding = String(res.headers['content-encoding'] || '').toLowerCase();
        const body =
          encoding === 'br' ? res.pipe(zlib.createBrotliDecompress()) : encoding === 'gzip' || encoding === 'deflate' ? res.pipe(zlib.createUnzip()) : res;
        const parts: Buffer[] = [];
        let size = 0;
        const end = () => finish(Buffer.concat(parts).toString(/charset=["']?(?:iso-8859-1|windows-1252|latin1)/i.test(type) ? 'latin1' : 'utf8'));
        body.on('data', (part: Buffer) => {
          parts.push(part);
          size += part.length;
          if (size > MAX_BYTES) {
            end();
            res.destroy();
          }
        });
        body.on('end', end);
        // A cut-off page is still worth reading when most of it came.
        body.on('error', (e: NodeJS.ErrnoException) => (size > 2000 ? end() : fail(e)));
        res.on('error', fail);
      }
    );
    req.on('error', fail);
    req.end();
  });
}

const CHALLENGE =
  /<title>\s*(?:just a moment|attention required|access denied|403 forbidden|security check|one moment, please|robot challenge|are you a robot)|cf-chl|cf-browser-verification|sgcaptcha|sucuri_cloudproxy|_Incapsula_Resource|checking your browser before|px-captcha|captcha-delivery/i;

/** Pages of a bot check, whatever status they come with. */
export const isChallenge = (status: number, html: string): boolean =>
  [401, 403, 405, 406, 409, 429, 503].includes(status) || (html.length < 25_000 && CHALLENGE.test(html));

export async function fetchPage(address: string, options: FetchOptions = {}): Promise<PageAnswer> {
  let url = new URL(address);
  for (let hop = 0; hop < 8; hop++) {
    if (!/^https?:$/.test(url.protocol)) throw new PageError('unclear', 'Not a web page.', 'EPROTOCOL');
    const { status, location, html } = await once(url, options);
    if (status >= 300 && status < 400 && location) {
      url = new URL(location, url);
      continue;
    }
    return { url: url.toString(), status, html, refused: isChallenge(status, html) };
  }
  throw new PageError('unclear', 'The website sends visitors round in circles.', 'ELOOP');
}

/** Whether the owner asks automatic visitors to stay out of the whole site. */
export async function visitsAllowed(origin: string, open = fetchPage): Promise<boolean> {
  try {
    const { status, html } = await open(`${origin}/robots.txt`, { ignoreCertificate: true, timeoutMs: 8000 });
    if (status !== 200 || /<html/i.test(html)) return true;
    return !blocksEveryone(html);
  } catch {
    return true;
  }
}

/** "User-agent: *" followed by "Disallow: /" with no "Allow". */
export function blocksEveryone(robots: string): boolean {
  let forAll = false;
  let inNames = false;
  let blocked = false;
  for (const line of robots.split(/\r?\n/)) {
    const [, field, value] = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(line) || [];
    if (!field) continue;
    if (/^user-agent$/i.test(field)) {
      forAll = (inNames && forAll) || value.trim() === '*';
      inNames = true;
      continue;
    }
    inNames = false;
    if (!forAll) continue;
    if (/^disallow$/i.test(field) && value.trim() === '/') blocked = true;
    if (/^allow$/i.test(field) && value.trim()) return false;
  }
  return blocked;
}

/** Whether a domain takes mail at all. A failed lookup says nothing. */
export async function takesMail(domain: string): Promise<boolean | null> {
  try {
    const mx = await dns.promises.resolveMx(domain);
    return mx.some((m) => m.exchange && m.exchange !== '.');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOTFOUND') return false;
    return code === 'ENODATA' ? false : null;
  }
}

/**
 * Whether a name is really gone: asks two public name servers, not only the one of our own server.
 * Any address in an answer, or no clear answer, means that it is not proven.
 */
export async function nameIsGone(host: string): Promise<boolean> {
  const answers = await Promise.all(
    [['8.8.8.8'], ['1.1.1.1']].map(async (servers) => {
      const resolver = new dns.promises.Resolver({ timeout: 4000, tries: 2 });
      resolver.setServers(servers);
      try {
        await resolver.resolve4(host);
        return 'here';
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        return code === 'ENOTFOUND' || code === 'ENODATA' || code === 'ESERVFAIL' ? 'gone' : 'unclear';
      }
    })
  );
  return !answers.includes('here') && answers.includes('gone');
}

/** A dead address only counts when our own name lookups work, or every site would look dead. */
export async function ownNetworkWorks(): Promise<boolean> {
  try {
    await dns.promises.lookup('www.wikipedia.org');
    return true;
  } catch {
    return false;
  }
}
