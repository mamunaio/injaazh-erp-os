/**
 * Phase 07B: Screenshots of the work timer
 *
 * Verifies:
 * 1. Pictures are only taken for a running session, by its own person, and never closer than a few minutes.
 * 2. Only the person and the owner can list or open them; there is no other address for a picture.
 * 3. Deleting one really deletes the files and takes its minutes out of a running or a saved session.
 * 4. After 30 days a picture cannot be opened, and files and facts are removed.
 * 5. Without storage nothing is taken, and the timer works as before.
 * 6. Requests to the storage are signed the way S3-compatible storage expects.
 *
 * All people here are invented. Run via: npx tsx tests/security/phase07b-screenshots.test.ts
 */

import { mockUserStore, mockSessionStore } from './test-env';
import { Project } from '../../models/Project';
import { SystemSettings } from '../../models/SystemSettings';
import TimeLog from '../../models/TimeLog';
import User from '../../models/User';
import WorkPicture from '../../models/WorkPicture';
import WorkTimer from '../../models/WorkTimer';
import { GET, POST } from '../../app/api/work-timer/pictures/route';
import { DELETE, GET as OPEN } from '../../app/api/work-timer/pictures/[id]/route';
import { generateAuthToken } from '../../lib/auth';
import { actWithPicture, actWithoutPicture, cleanUp, deletePicture, deleteSessionPictures, listPictures, savePicture } from '../../lib/workTimer/pictures';
import { pictureStore, regionOf, signRequest, type PictureStore, type StoredFile } from '../../lib/workTimer/pictureStore';
import { getTimer, startTimer, stopTimer, teamTime, timerEvent } from '../../lib/workTimer/server';
import { countedSeconds, newTimerState, nextPictureIn, pictureStretch } from '../../lib/workTimer/time';
import { memModel } from './helpers/mem-model';

const tests: Array<[string, () => Promise<void> | void]> = [];
const test = (name: string, fn: () => Promise<void> | void) => void tests.push([name, fn]);
const eq = (actual: unknown, expected: unknown, what = 'value') => {
  const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== b) throw new Error(`${what}: expected ${b}, got ${a}`);
};
const ok = (cond: unknown, what: string) => {
  if (!cond) throw new Error(what);
};
const fails = async (p: Promise<unknown>, message: RegExp) => {
  const err: any = await p.then(() => null, (e) => e);
  ok(err && message.test(err.message), `expected ${message}, got ${err?.message ?? 'success'}`);
};

const MIN = 60_000;
const DAY = 86_400_000;
const DHAKA = 'Asia/Dhaka';

const logs = memModel(TimeLog, 'timelogs', { unique: ['_id'] });
const timers = memModel(WorkTimer, 'worktimers', { unique: ['_id'] });
const pictures = memModel(WorkPicture, 'workpictures');
memModel(Project, 'projects');
memModel(SystemSettings, 'settings');
(User as any).find = () => {
  const c: any = { select: () => c, lean: async () => Object.values(mockUserStore).filter((u: any) => String(u._id).startsWith('aaaa')) };
  return c;
};

const files = new Map<string, Buffer>();
let storeDown = false;
/** The files of the next picture stay on their way until released. */
const slow = { files: 0, waiting: [] as (() => void)[] };
const memStore: PictureStore = {
  async put(key, body) {
    if (storeDown) throw new Error('storage down');
    if (slow.files > 0) {
      slow.files--;
      await new Promise<void>((done) => slow.waiting.push(done));
    }
    files.set(key, body);
    return { key, version: `v-${key}` };
  },
  get: async (f: StoredFile) => files.get(f.key) ?? null,
  async remove(f) {
    if (storeDown) throw new Error('storage down');
    if (f.version !== `v-${f.key}`) throw new Error('the version is needed to really delete a file');
    files.delete(f.key);
  },
};
const useStore = (on: boolean) => ((globalThis as any).__TEST_PICTURE_STORE__ = on ? memStore : undefined);

const ANIKA = 'aaaaaaaaaaaaaaaaaaaaaa01';
const RAFI = 'aaaaaaaaaaaaaaaaaaaaaa02';
const BOSS = 'aaaaaaaaaaaaaaaaaaaaaa03';
const GUEST = 'aaaaaaaaaaaaaaaaaaaaaa04';
const ADMIN = 'aaaaaaaaaaaaaaaaaaaaaa05';
for (const [id, name, role] of [[ANIKA, 'Anika Sample', 'editor'], [RAFI, 'Rafi Sample', 'marketplace_team'], [BOSS, 'Boss Sample', 'owner'], [GUEST, 'Guest Sample', 'viewer'], [ADMIN, 'Admin Sample', 'admin']]) {
  mockUserStore[id] = { _id: id, name, email: `${name.split(' ')[0].toLowerCase()}@example.test`, role, tokenVersion: 0 };
  mockSessionStore[`s_${id}`] = { sessionId: `s_${id}`, isValid: true, userId: id };
}
const reset = () => {
  logs.length = timers.length = pictures.length = 0;
  files.clear();
  storeDown = false;
  useStore(true);
};

const webp = (text = 'x') => Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 '), Buffer.from(text)]);
async function call(userId: string | null, method: string, path: string, handler: (r: Request, c: any) => Promise<Response>, id = '', form?: FormData) {
  const headers: Record<string, string> = {};
  if (userId) {
    const u = mockUserStore[userId];
    headers.authorization = `Bearer ${await generateAuthToken({ id: userId, email: u.email, role: u.role, sessionId: `s_${userId}`, tokenVersion: 0 } as any)}`;
  }
  return handler(new Request(`http://localhost/api/work-timer/pictures${path}`, { method, headers, body: form }), { params: Promise.resolve({ id }) });
}
const upload = (sessionId: string, full: Buffer, thumb = webp()) => {
  const f = new FormData();
  f.set('sessionId', sessionId);
  f.set('full', new Blob([new Uint8Array(full)]));
  f.set('thumb', new Blob([new Uint8Array(thumb)]));
  return f;
};
/** A session with a sign of life every five minutes and pictures at the given minutes. */
async function session(userId: string, start: number, until: number, at: number[]) {
  const t = await startTimer(userId, { project: 'Bakery', task: 'Menu page', timeZone: DHAKA, pictures: true }, start);
  for (let m = 1; m <= until; m++) {
    if (m % 5 === 0) await timerEvent(userId, t.sessionId, { type: 'touch' }, start + m * MIN);
    if (at.includes(m)) await savePicture(userId, t.sessionId, webp(`shot ${m}`), webp('small'), start + m * MIN);
  }
  return t.sessionId;
}

test('the next picture comes 4 to 6 minutes later, at a random moment', () => {
  eq([nextPictureIn(0), nextPictureIn(0.5), nextPictureIn(0.99999)], [240_000, 300_000, 359_999]);
});

test('a picture stands for the work since the one before, never for a pause', () => {
  const t0 = Date.parse('2026-03-10T04:00:00Z');
  const t = newTimerState(t0);
  eq(pictureStretch(t, t0 + 5 * MIN, null), { from: t0, to: t0 + 5 * MIN }, 'first');
  eq(pictureStretch(t, t0 + 10 * MIN, t0 + 5 * MIN), { from: t0 + 5 * MIN, to: t0 + 10 * MIN }, 'next');
  eq(pictureStretch(t, t0 + 60 * MIN, t0 + 5 * MIN), { from: t0 + 53 * MIN, to: t0 + 60 * MIN }, 'after a gap at most 7 minutes');
  const resumed = { ...t, segments: [{ start: t0, end: t0 + 6 * MIN }, { start: t0 + 30 * MIN, end: null }] };
  eq(pictureStretch(resumed, t0 + 32 * MIN, t0 + 5 * MIN), { from: t0 + 30 * MIN, to: t0 + 32 * MIN }, 'after a pause');
});

test('only a running session of the same person gets pictures, and not too often', async () => {
  reset();
  const now = Date.now();
  const id = await session(ANIKA, now - 10 * MIN, 10, [5]);
  await fails(savePicture(ANIKA, id, webp(), webp(), now - 4 * MIN), /just taken/);
  await fails(savePicture(RAFI, id, webp(), webp(), now), /No timer/);
  await fails(savePicture(ANIKA, 'another-session', webp(), webp(), now), /No timer/);
  await timerEvent(ANIKA, id, { type: 'pause' }, now);
  await fails(savePicture(ANIKA, id, webp(), webp(), now), /No timer/);
  eq([pictures.length, files.size], [1, 2]);
});

test('uploads: signed in, not read-only, a real picture, saved without its type being trusted', async () => {
  reset();
  const id = await session(ANIKA, Date.now() - 5 * MIN, 5, []);
  eq((await call(null, 'POST', '', POST, '', upload(id, webp()))).status, 401, 'signed out');
  eq((await call(GUEST, 'POST', '', POST, '', upload(id, webp()))).status, 403, 'read-only');
  eq((await call(ANIKA, 'POST', '', POST, '', upload(id, Buffer.from('<script>alert(1)</script>')))).status, 409, 'not a picture');
  eq((await call(ANIKA, 'POST', '', POST, '', upload(id, Buffer.concat([webp(), Buffer.alloc(2 * 1024 * 1024)])))).status, 409, 'too large');
  eq(files.size, 0);
  const res = await call(ANIKA, 'POST', '', POST, '', upload(id, webp()));
  const body = await res.json();
  eq([res.status, body.id, body.task, body.seconds >= 299 && body.seconds <= 301], [201, String(pictures[0]._id), 'Menu page', true], 'what the popup shows');
  eq([...files.keys()].every((k) => k.startsWith(`pictures/${ANIKA}/`) && k.endsWith('.webp')), true);
  ok((await getTimer(ANIKA))!.lastPictureAt! > Date.now() - 5000, 'the timer knows about it');
});

test('if the storage is down nothing stays half saved, and the next try works', async () => {
  reset();
  const now = Date.now();
  const id = await session(ANIKA, now - 6 * MIN, 5, []);
  storeDown = true;
  await fails(savePicture(ANIKA, id, webp(), webp(), now), /storage down/);
  eq([pictures.length, (await getTimer(ANIKA))!.lastPictureAt], [0, null]);
  storeDown = false;
  await savePicture(ANIKA, id, webp(), webp(), now);
  eq(pictures.length, 1);
});

test('a person sees only their own, the owner sees all, an admin does not', async () => {
  reset();
  await session(ANIKA, Date.now() - 6 * MIN, 6, [5]);
  const [p] = pictures;
  const list = (who: string | null, person?: string) => call(who, 'GET', `?day=${p.day}${person ? `&user=${person}` : ''}`, GET);
  eq((await (await list(ANIKA)).json()).pictures.length, 1, 'own');
  eq((await (await list(RAFI)).json()).pictures.length, 0, 'not in a colleague\'s list');
  eq([(await list(RAFI, ANIKA)).status, (await list(ADMIN, ANIKA)).status, (await list(null, ANIKA)).status], [403, 403, 401]);
  const seen = (await (await list(BOSS, ANIKA)).json()).pictures;
  eq([seen.length, 'key' in seen[0], JSON.stringify(seen).includes('pictures/')], [1, false, false], 'no storage address in the answer');

  const open = (who: string | null, q = '') => call(who, 'GET', q, OPEN, p._id);
  eq([(await open(RAFI)).status, (await open(ADMIN)).status, (await open(null)).status], [404, 404, 401]);
  const res = await open(BOSS, '?download=1');
  eq([res.status, res.headers.get('content-type'), res.headers.get('x-content-type-options')], [200, 'image/webp', 'nosniff']);
  ok(/^attachment; filename="screen-/.test(res.headers.get('content-disposition')!), 'download has a name');
  ok(/private/.test(res.headers.get('cache-control')!) && res.headers.get('vary') === 'Cookie', 'kept for this person only');
  ok(Buffer.from(await res.arrayBuffer()).toString().endsWith('shot 5'), 'the picture itself');
  ok(Buffer.from(await (await open(ANIKA, '?size=thumb')).arrayBuffer()).toString().endsWith('small'), 'the small one');
  eq((await call(BOSS, 'GET', '', OPEN, 'not-an-id')).status, 404);
});

test('deleting takes the minutes out of the running timer, once, and only for its own person', async () => {
  reset();
  const now = Date.now();
  const id = await session(ANIKA, now - 20 * MIN, 20, [5, 10, 15]);
  const second = pictures[1];
  eq((await call(RAFI, 'DELETE', '', DELETE, second._id)).status, 404, 'a colleague');
  eq((await call(BOSS, 'DELETE', '', DELETE, second._id)).status, 404, 'not even the owner');
  eq(await deletePicture(second._id, ANIKA, now), { removedSeconds: 300 });
  const t = (await getTimer(ANIKA))!;
  eq([t.sessionId, countedSeconds(t, now)], [id, 15 * 60], 'still running, five minutes less');
  eq(await deletePicture(second._id, ANIKA, now), null, 'a second press');
  eq(files.size, 4, 'both files are gone');
  eq((await call(BOSS, 'GET', '', OPEN, second._id)).status, 404, 'nobody can open it');
  const list = await listPictures(ANIKA, second.day, now);
  eq(list.map((x) => x.deleted), [false, true, false], 'that it was deleted stays visible');

  const saved = await stopTimer(ANIKA, id, now);
  eq(saved.status === 'saved' && saved.logs.reduce((n, l) => n + l.durationSeconds, 0), 15 * 60, 'saved without them');
});

test('deleting after stopping corrects the saved entry, also after its length was changed', async () => {
  reset();
  const now = Date.parse('2026-12-10T06:00:00Z');
  const id = await session(ANIKA, now - 20 * MIN, 20, [5, 10]);
  await stopTimer(ANIKA, id, now);
  eq(await deletePicture(pictures[0]._id, ANIKA, now), { removedSeconds: 300 });
  eq([logs[0].durationSeconds, logs[0].trackedSeconds, logs[0].segments.length], [900, 900, 1]);
  logs[0].durationSeconds = 120;
  await deletePicture(pictures[1]._id, ANIKA, now);
  eq(logs.length, 0, 'nothing is left of it');
});

test('a delete while the storage is down is finished later', async () => {
  reset();
  const now = Date.now();
  await session(ANIKA, now - 10 * MIN, 10, [5]);
  storeDown = true;
  eq(await deletePicture(pictures[0]._id, ANIKA, now), { removedSeconds: 300 });
  eq((await call(BOSS, 'GET', '', OPEN, pictures[0]._id)).status, 404, 'closed at once');
  eq(files.size, 2);
  storeDown = false;
  await cleanUp(now, true);
  eq(files.size, 0);
});

test('after 30 days a picture cannot be opened and is removed for good', async () => {
  reset();
  const now = Date.now();
  await session(ANIKA, now - 30 * DAY - 10 * MIN, 5, [5]);
  timers.length = 0;
  await session(ANIKA, now - 29 * DAY, 5, [5]);
  eq((await call(ANIKA, 'GET', '', OPEN, pictures[0]._id)).status, 404, 'closed before the clean-up');
  eq((await call(ANIKA, 'GET', '', OPEN, pictures[1]._id)).status, 200, 'a younger one opens');
  eq(await cleanUp(now, true), 1);
  eq([pictures.length, files.size], [1, 2]);
});

test('a discarded session leaves no pictures', async () => {
  reset();
  const id = await session(ANIKA, Date.now() - 12 * MIN, 12, [5, 10]);
  await deleteSessionPictures(ANIKA, id);
  eq([pictures.length, files.size], [0, 0]);
});

const both = (text = 'x') => ({ full: webp(text), thumb: webp('small') });
const startFields = { project: 'Bakery', task: 'Menu page', timeZone: DHAKA };
const saves = (r: any) => (r.result?.status === 'saved' ? r.result.logs.reduce((n: number, l: any) => n + l.durationSeconds, 0) : r.result?.status);

test('the timer starts only once the first picture is saved', async () => {
  reset();
  const now = Date.now();
  await fails(actWithoutPicture(ANIKA, 'start', startFields, now), /screenshot is needed/);
  storeDown = true;
  await fails(actWithPicture(ANIKA, 'start', startFields, both(), now), /storage down/);
  storeDown = false;
  await fails(actWithPicture(ANIKA, 'start', { ...startFields, task: '' }, both(), now), /what you are working on/);
  await fails(actWithPicture(ANIKA, 'start', startFields, { full: Buffer.from('no'), thumb: webp() }, now), /not a usable/);
  eq([timers.length, pictures.length, files.size], [0, 0, 0], 'nothing is left of the tries');
  const res = await actWithPicture(ANIKA, 'start', startFields, both(), now);
  eq([res.picture!.kind, res.timer!.pictures, res.timer!.lastPictureAt === now, files.size], ['start', true, true, 2]);
  await fails(actWithPicture(ANIKA, 'start', startFields, both(), now), /already running/);
  eq([pictures.length, files.size], [1, 2], 'a second start leaves nothing');
});

test('pause and stop end with a picture, resume begins with one, a stop from a pause needs none', async () => {
  reset();
  const t0 = Date.now() - 60 * MIN;
  const { timer } = await actWithPicture(ANIKA, 'start', startFields, both(), t0);
  const s = { sessionId: timer!.sessionId };
  await fails(actWithoutPicture(ANIKA, 'pause', s, t0 + 5 * MIN), /needed first/);
  await fails(actWithoutPicture(ANIKA, 'stop', s, t0 + 5 * MIN), /needed first/);
  const paused = await actWithPicture(ANIKA, 'pause', s, both(), t0 + 5 * MIN);
  eq([paused.picture!.kind, paused.picture!.seconds], ['stop', 300]);
  await fails(actWithoutPicture(ANIKA, 'resume', s, t0 + 30 * MIN), /needed to go on/);
  eq((await actWithPicture(ANIKA, 'resume', s, both(), t0 + 30 * MIN)).picture!.kind, 'start');
  await actWithPicture(ANIKA, 'pause', s, both(), t0 + 34 * MIN);
  const done = await actWithoutPicture(ANIKA, 'stop', s, t0 + 40 * MIN);
  eq([saves(done), timers.length, pictures.length, logs[0].missingPicture], [9 * 60, 0, 4, undefined]);
});

test('a stop without a picture keeps the time, and the owner sees that it is missing', async () => {
  reset();
  const now = Date.now();
  const { timer } = await actWithPicture(ANIKA, 'start', startFields, both(), now - 9 * MIN);
  const s = { sessionId: timer!.sessionId };
  storeDown = true;
  await fails(actWithPicture(ANIKA, 'stop', s, both(), now), /storage down/);
  eq([timers.length, timers[0].endedAt], [1, null], 'still running after the failed try');
  eq(saves(await actWithoutPicture(ANIKA, 'stop', { ...s, missing: 'failed' }, now)), 9 * 60);
  storeDown = false;
  const entry = (await teamTime({ timeZone: DHAKA }, now)).members.find((m) => m.id === ANIKA)!.entries[0];
  eq(entry.missingPicture, 'failed');
  eq(saves(await actWithoutPicture(ANIKA, 'stop', s, now)), 9 * 60, 'pressed again, the same entry is the answer');
  eq(logs.length, 1);
});

test('without a shared screen it ends at once and says so, but not for just any reason', async () => {
  reset();
  const now = Date.now();
  const { timer } = await actWithPicture(ANIKA, 'start', startFields, both(), now - 9 * MIN);
  const s = { sessionId: timer!.sessionId };
  await fails(actWithoutPicture(ANIKA, 'stop', { ...s, missing: 'whatever' }, now), /needed first/);
  eq(saves(await actWithoutPicture(ANIKA, 'stop', { ...s, missing: 'not-shared' }, now)), 9 * 60);
  eq((await teamTime({ timeZone: DHAKA }, now)).members.find((m) => m.id === ANIKA)!.entries[0].missingPicture, 'not-shared');
});

test('a last picture that arrives too late changes nothing any more', async () => {
  reset();
  const now = Date.now();
  const { timer } = await actWithPicture(ANIKA, 'start', startFields, both(), now - 9 * MIN);
  const s = { sessionId: timer!.sessionId };
  // The browser gave up waiting, paused without it, and the person already went on.
  const onItsWay = async () => {
    while (slow.waiting.length < 2) await new Promise((r) => setTimeout(r, 1));
  };
  const arrive = () => slow.waiting.splice(0).forEach((done) => done());
  slow.files = 2;
  let late = actWithPicture(ANIKA, 'pause', s, both(), now - 2 * MIN);
  await onItsWay();
  await actWithoutPicture(ANIKA, 'pause', { ...s, missing: 'failed' }, now - 2 * MIN);
  await actWithPicture(ANIKA, 'resume', s, both(), now - MIN);
  arrive();
  eq([(await late).picture, timers[0].segments.at(-1).end], [undefined, null], 'still running');
  slow.files = 2;
  late = actWithPicture(ANIKA, 'stop', s, both(), now);
  await onItsWay();
  eq(saves(await actWithoutPicture(ANIKA, 'stop', { ...s, missing: 'failed' }, now)), 8 * 60);
  arrive();
  eq([(await late).timer, logs.length, pictures.length, files.size], [null, 1, 2, 4], 'and its files are gone');
});

test('a long silence is asked about before the last picture', async () => {
  reset();
  const now = Date.now();
  const { timer } = await actWithPicture(ANIKA, 'start', startFields, both(), now - 60 * MIN);
  const res = await actWithPicture(ANIKA, 'stop', { sessionId: timer!.sessionId }, both(), now);
  eq([res.result!.status, pictures.length, timers.length], ['question', 1, 1]);
});

test('the pictures of start and stop can be deleted, and take their time along', async () => {
  reset();
  const t0 = Date.now() - 20 * MIN;
  const { timer, picture } = await actWithPicture(ANIKA, 'start', startFields, both(), t0);
  await savePicture(ANIKA, timer!.sessionId, webp(), webp(), t0 + 5 * MIN);
  await timerEvent(ANIKA, timer!.sessionId, { type: 'touch' }, t0 + 6 * MIN);
  const done = await actWithPicture(ANIKA, 'stop', { sessionId: timer!.sessionId }, both(), t0 + 9 * MIN);
  eq(saves(done), 540);
  eq((await listPictures(ANIKA, pictures[0].day)).slice(0, 1).map((x) => [x.kind, x.seconds]), [['start', 300]], 'says what it would cost');
  eq(await deletePicture(picture!.id, ANIKA), { removedSeconds: 300 }, 'start: until the next one');
  eq(await deletePicture(done.picture!.id, ANIKA), { removedSeconds: 240 }, 'stop: since the one before');
  eq(logs.length, 0, 'nothing is left to save');
});

test('under a minute nothing is saved, pictures neither', async () => {
  reset();
  const now = Date.now();
  const { timer } = await actWithPicture(ANIKA, 'start', startFields, both(), now - 30_000);
  const done = await actWithPicture(ANIKA, 'stop', { sessionId: timer!.sessionId }, both(), now);
  eq([done.result!.status, done.picture, logs.length, pictures.length, files.size], ['too-short', undefined, 0, 0, 0]);
});

test('the owner sees per day how many there are and how many were deleted', async () => {
  reset();
  const now = Date.now();
  await session(ANIKA, now - 16 * MIN, 16, [5, 10, 15]);
  await deletePicture(pictures[0]._id, ANIKA, now);
  const team = await teamTime({ timeZone: DHAKA }, now);
  const m = team.members.find((x) => x.id === ANIKA)!;
  const sum = Object.values(m.pictures).reduce((n, d) => ({ count: n.count + d.count, deleted: n.deleted + d.deleted }), { count: 0, deleted: 0 });
  eq([team.pictures, m.now!.pictures, sum], [true, true, { count: 2, deleted: 1 }]);
});

test('without storage the timer works and takes nothing', async () => {
  reset();
  useStore(false);
  Object.keys(process.env).filter((k) => k.startsWith('SCREENSHOT_')).forEach((k) => delete process.env[k]);
  eq(pictureStore(), null);
  const t = await startTimer(ANIKA, { project: 'Bakery', task: 'Menu', timeZone: DHAKA, pictures: true });
  eq(t.pictures, false);
  await fails(savePicture(ANIKA, t.sessionId, webp(), webp()), /not set up/);
  eq((await call(BOSS, 'GET', '', OPEN, 'aaaaaaaaaaaaaaaaaaaaaa99')).status, 404);
  eq((await teamTime({ timeZone: DHAKA })).pictures, false);
  for (const action of ['pause', 'resume', 'stop'] as const) await actWithoutPicture(ANIKA, action, { sessionId: t.sessionId });
  eq((await actWithoutPicture(ANIKA, 'start', startFields)).timer!.pictures, false, 'start, pause, resume and stop as before');
});

test('storage requests: signature as in the AWS documentation, region from the address', () => {
  // "GET Object" example of the Signature Version 4 documentation, with its published example keys.
  const { headers } = signRequest(
    { keyId: 'AKIAIOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1' },
    { method: 'GET', host: 'examplebucket.s3.amazonaws.com', path: '/test.txt', headers: { range: 'bytes=0-9' } },
    new Date('2013-05-24T00:00:00Z')
  );
  ok(headers.authorization.endsWith('Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41'), headers.authorization);
  eq(
    ['https://s3.us-west-004.backblazeb2.com', 'https://abc.r2.cloudflarestorage.com', 'https://s3.eu-central-1.amazonaws.com', 'http://127.0.0.1:9000'].map(regionOf),
    ['us-west-004', 'auto', 'eu-central-1', 'us-east-1']
  );
});

void (async () => {
  console.log('\nPhase 07B: Screenshots\n');
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`  ✅ PASS: ${name}`);
    } catch (error: any) {
      failed++;
      console.error(`  ❌ FAIL: ${name}\n     Error: ${error.message}\n`);
    }
  }
  console.log(`\nResults: ${tests.length - failed} passed, ${failed} failed out of ${tests.length} tests.\n`);
  process.exit(failed > 0 ? 1 : 0);
})();
