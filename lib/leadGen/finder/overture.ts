import zlib from 'node:zlib';
import { parquetMetadataAsync, parquetRead } from 'hyparquet';
import type { FileMetaData } from 'hyparquet';
import type { Box } from './cities';

/**
 * Reads businesses from Overture Maps places, a free and open list that is published once a month.
 * The files hold the whole world (about 13 GB), sorted by place, so one town needs only a few pieces.
 * An index of where each piece lies is made once per month (about 55 MB of reading, some 6 seconds);
 * after that one town takes about 25 MB and a few seconds.
 */

const BUCKET = 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/';
const COLUMNS = [
  'id', 'bbox', 'names', 'confidence', 'websites', 'emails', 'socials', 'phones', 'addresses', 'sources', 'operating_status', 'taxonomy', 'basic_category',
];
/** The United States with Alaska, Hawaii and Puerto Rico: only these pieces are kept in the index. */
const USA: Box = { west: -180, south: 17, east: -64, north: 72 };

export interface PlaceIndex {
  release: string;
  /** One entry per file that holds places in the USA; `pieces` are [row group, west, south, east, north]. */
  files: { key: string; size: number; pieces: [number, number, number, number, number][] }[];
}

export interface Place {
  id: string;
  name: string;
  category: string;
  basicCategory: string;
  phone: string;
  website: string;
  /** The website is only guessed from the email address. */
  guessed?: boolean;
  email: string;
  facebook: string;
  address: string;
  city: string;
  state: string;
  lat: number;
  lon: number;
  closed: boolean;
  /** Where the listing comes from and how old it is, "meta, 2026-05-12". */
  source: string;
  sourceDate: string;
}

const overlaps = (a: Box, [west, south, east, north]: number[]) => west <= a.east && east >= a.west && south <= a.north && north >= a.south;

async function get(url: string, range?: [number, number]): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: range ? { Range: `bytes=${range[0]}-${range[1] - 1}` } : {},
        signal: AbortSignal.timeout(60_000),
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`The list of businesses answered ${res.status}.`);
      return res;
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise((done) => setTimeout(done, attempt * 1000));
    }
  }
}

const fileAt = (key: string, size: number) => ({
  byteLength: size,
  slice: async (start: number, end = size) => (await get(BUCKET + key, [start, end])).arrayBuffer(),
});

/** Keys and sizes under a folder of the bucket. */
async function list(prefix: string): Promise<{ key: string; size: number }[]> {
  const xml = await (await get(`${BUCKET}?list-type=2&prefix=${encodeURIComponent(prefix)}`)).text();
  return [...xml.matchAll(/<Key>([^<]+)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>/g)].map((m) => ({ key: m[1], size: Number(m[2]) }));
}

export async function newestRelease(): Promise<string> {
  const xml = await (await get(`${BUCKET}?list-type=2&prefix=release/&delimiter=/`)).text();
  const releases = [...xml.matchAll(/<Prefix>release\/([^<]+)\/<\/Prefix>/g)].map((m) => m[1]).sort();
  if (!releases.length) throw new Error('The list of businesses could not be found.');
  return releases[releases.length - 1];
}

type Stats = { min_value?: number; max_value?: number } | undefined;
function pieceBox(group: FileMetaData['row_groups'][number]): [number, number, number, number] | null {
  const of = (path: string) =>
    group.columns.find((c) => c.meta_data?.path_in_schema.join('.') === path)?.meta_data?.statistics as Stats;
  const x = of('bbox.xmin');
  const y = of('bbox.ymin');
  return x && y ? [x.min_value ?? -180, y.min_value ?? -90, x.max_value ?? 180, y.max_value ?? 90] : null;
}

const readFooter = (file: ReturnType<typeof fileAt>) => parquetMetadataAsync(file, { initialFetchSize: 3_600_000 });

export async function buildIndex(release: string): Promise<PlaceIndex> {
  const files: PlaceIndex['files'] = [];
  // One file after the other: each table of contents is large, and only a few numbers of it are kept.
  for (const { key, size } of await list(`release/${release}/theme=places/type=place/`)) {
    const { row_groups } = await readFooter(fileAt(key, size));
    const pieces = row_groups.flatMap((group, i) => {
      const box = pieceBox(group) || [-180, -90, 180, 90];
      return overlaps(USA, box) ? [[i, ...box] as [number, number, number, number, number]] : [];
    });
    if (pieces.length) files.push({ key, size, pieces });
  }
  if (!files.length) throw new Error('The list of businesses is empty.');
  return { release, files };
}

function zstd(input: Uint8Array): Uint8Array {
  // In Node since 22.15; the types installed here are older.
  const unpack = (zlib as unknown as { zstdDecompressSync?: (b: Uint8Array) => Buffer }).zstdDecompressSync;
  if (!unpack) throw new Error('Finding leads needs Node.js 22.15 or newer.');
  return unpack(input);
}

type Raw = Record<string, any>;
const PROFILE_HOSTS =
  /(^|\.)(facebook\.com|instagram\.com|linkedin\.com|yelp\.com|linktr\.ee|nextdoor\.com|angi\.com|homeadvisor\.com|thumbtack\.com|google\.com|business\.site|youtube\.com|tiktok\.com|x\.com|twitter\.com)$/;

/** Host of a website of the business's own without www, or '' for none and for profile pages. */
export function ownHost(url: string | undefined): string {
  const text = (url || '').trim();
  if (!text) return '';
  try {
    const host = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).hostname.toLowerCase().replace(/^www\./, '');
    return host.includes('.') && !PROFILE_HOSTS.test(host) ? host : '';
  } catch {
    return '';
  }
}

export const tenDigits = (phone: string): string => {
  const digits = phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return digits.length === 10 ? digits : '';
};
export const formatPhone = (phone: string): string => {
  const d = tenDigits(phone);
  return d ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : '';
};

export function toPlace(raw: Raw): Place {
  const address = raw.addresses?.[0] || {};
  const sources = (raw.sources || []).filter((s: Raw) => !s.property);
  const websites: string[] = raw.websites || [];
  return {
    id: String(raw.id || ''),
    name: String(raw.names?.primary || '').trim(),
    category: String(raw.taxonomy?.primary || ''),
    basicCategory: String(raw.basic_category || ''),
    phone: formatPhone(raw.phones?.[0] || ''),
    // A Facebook or directory link is a profile, so the business's own site counts when there is one.
    website: websites.find((w) => ownHost(w)) || '',
    email: String(raw.emails?.[0] || '').trim().toLowerCase(),
    facebook: (raw.socials || []).find((s: string) => s.includes('facebook.com')) || '',
    address: String(address.freeform || ''),
    city: String(address.locality || ''),
    state: String(address.region || '').replace(/^US-/, ''),
    lat: Number(raw.bbox?.ymin),
    lon: Number(raw.bbox?.xmin),
    closed: /closed/.test(String(raw.operating_status || '')),
    source: [...new Set<string>(sources.map((s: Raw) => String(s.dataset || '')))].filter(Boolean).join(', '),
    sourceDate: sources.map((s: Raw) => dayOf(s.update_time)).sort().pop() || '',
  };
}
const dayOf = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value || '')).slice(0, 10);

/** All places in the box that `wanted` lets through. */
export async function readPlaces(index: PlaceIndex, box: Box, wanted: (place: Place) => boolean): Promise<Place[]> {
  const found: Place[] = [];
  for (const { key, size, pieces } of index.files) {
    const inside = pieces.filter(([, ...piece]) => overlaps(box, piece));
    if (!inside.length) continue;
    const file = fileAt(key, size);
    const contents = await readFooter(file);
    for (const [at] of inside) {
      const group = contents.row_groups[at];
      await parquetRead({
        file,
        metadata: { ...contents, row_groups: [group], num_rows: group.num_rows },
        columns: COLUMNS,
        rowFormat: 'object',
        compressors: { ZSTD: zstd },
        onComplete: (rows) => {
          for (const raw of rows as Raw[]) {
            const { xmin, ymin } = raw.bbox || {};
            if (xmin < box.west || xmin > box.east || ymin < box.south || ymin > box.north) continue;
            const place = toPlace(raw);
            if (place.name && wanted(place)) found.push(place);
          }
        },
      });
      // Lets the rest of the ERP answer in between.
      await new Promise((done) => setImmediate(done));
    }
  }
  return found;
}
