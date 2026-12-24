import crypto from 'crypto';

/**
 * Where pictures of the screen are kept: any S3-compatible storage (Backblaze B2, Cloudflare R2,
 * AWS S3 and others), chosen by four environment values. Without them the timer works as before
 * and takes no pictures. The bucket must be private: people only ever get pictures through
 * /api/work-timer/pictures, which checks who is asking.
 */
export interface StoredFile {
  key: string;
  /** Storage that keeps old versions only really deletes a file when the version is named. */
  version?: string;
}

export interface PictureStore {
  put(key: string, body: Buffer, contentType: string): Promise<StoredFile>;
  get(file: StoredFile): Promise<Buffer | null>;
  remove(file: StoredFile): Promise<void>;
}

interface S3Config {
  endpoint: string;
  bucket: string;
  keyId: string;
  secret: string;
  region: string;
}

/** s3.us-west-004.backblazeb2.com and s3.eu-central-1.amazonaws.com carry the region, R2 calls it auto. */
export function regionOf(endpoint: string): string {
  const host = new URL(endpoint).hostname;
  return host.match(/^s3[.-]([a-z0-9-]+)\.(?:backblazeb2|amazonaws|wasabisys)\.com$/)?.[1] ?? (host.endsWith('.r2.cloudflarestorage.com') ? 'auto' : 'us-east-1');
}

function config(): S3Config | null {
  const v = (name: string) => process.env[name]?.trim() || '';
  const endpoint = v('SCREENSHOT_S3_ENDPOINT').replace(/\/+$/, '');
  const [bucket, keyId, secret] = [v('SCREENSHOT_S3_BUCKET'), v('SCREENSHOT_S3_KEY_ID'), v('SCREENSHOT_S3_SECRET')];
  if (!endpoint || !bucket || !keyId || !secret) return null;
  // B2 shows its endpoint without https://
  const url = /^https?:\/\//.test(endpoint) ? endpoint : `https://${endpoint}`;
  return { endpoint: url, bucket, keyId, secret, region: v('SCREENSHOT_S3_REGION') || regionOf(url) };
}

const sha256 = (data: Buffer | string) => crypto.createHash('sha256').update(data).digest('hex');
const hmac = (key: Buffer | string, data: string) => crypto.createHmac('sha256', key).update(data).digest();
const encode = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** AWS Signature Version 4, the way every S3-compatible storage checks a request. */
export function signRequest(
  c: Pick<S3Config, 'keyId' | 'secret' | 'region'>,
  r: { method: string; host: string; path: string; query?: Record<string, string>; headers?: Record<string, string>; body?: Buffer },
  now = new Date()
): { headers: Record<string, string>; queryString: string } {
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = time.slice(0, 8);
  const hash = sha256(r.body ?? '');
  const headers: Record<string, string> = { ...r.headers, host: r.host, 'x-amz-content-sha256': hash, 'x-amz-date': time };
  const names = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v.trim()]));
  const queryString = Object.entries(r.query ?? {}).map(([k, v]) => `${encode(k)}=${encode(v)}`).sort().join('&');
  const canonical = [r.method, r.path, queryString, ...names.map((n) => `${n}:${lower[n]}`), '', names.join(';'), hash].join('\n');
  const scope = `${day}/${c.region}/s3/aws4_request`;
  const key = ['s3', 'aws4_request'].reduce((k, part) => hmac(k, part), hmac(hmac(`AWS4${c.secret}`, day), c.region));
  const signature = hmac(key, ['AWS4-HMAC-SHA256', time, scope, sha256(canonical)].join('\n')).toString('hex');
  return {
    queryString,
    headers: { ...headers, authorization: `AWS4-HMAC-SHA256 Credential=${c.keyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` },
  };
}

function s3Store(c: S3Config): PictureStore {
  const call = async (method: string, file: StoredFile, body?: Buffer, contentType?: string) => {
    const path = `/${[c.bucket, ...file.key.split('/')].map(encode).join('/')}`;
    const { headers, queryString } = signRequest(c, {
      method,
      host: new URL(c.endpoint).host,
      path,
      query: file.version ? { versionId: file.version } : {},
      headers: contentType ? { 'content-type': contentType } : {},
      body,
    });
    // fetch sets the host header itself
    delete headers.host;
    return fetch(`${c.endpoint}${path}${queryString ? `?${queryString}` : ''}`, {
      method,
      headers,
      body: body ? new Uint8Array(body) : undefined,
      signal: AbortSignal.timeout(25_000),
      cache: 'no-store',
    });
  };
  const fail = async (what: string, res: Response) => {
    // The storage's own words help in the server log, they never go to the browser.
    throw new Error(`Picture store: ${what} answered ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
  };
  return {
    async put(key, body, contentType) {
      const res = await call('PUT', { key }, body, contentType);
      if (!res.ok) return fail('saving', res);
      const version = res.headers.get('x-amz-version-id');
      return { key, ...(version && version !== 'null' ? { version } : {}) };
    },
    async get(file) {
      const res = await call('GET', file);
      if (res.status === 404) return null;
      if (!res.ok) return fail('reading', res);
      return Buffer.from(await res.arrayBuffer());
    },
    async remove(file) {
      const res = await call('DELETE', file);
      if (!res.ok && res.status !== 404) await fail('deleting', res);
    },
  };
}

/** null: no storage is set up, so no pictures. */
export function pictureStore(): PictureStore | null {
  const testStore = (globalThis as { __TEST_PICTURE_STORE__?: PictureStore }).__TEST_PICTURE_STORE__;
  if (process.env.NODE_ENV === 'test' && testStore) return testStore;
  const c = config();
  return c ? s3Store(c) : null;
}
