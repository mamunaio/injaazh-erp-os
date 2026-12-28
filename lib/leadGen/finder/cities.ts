import cities from '@/data/usCities.json';

/** US towns with more than about 1,000 people, biggest first. From GeoNames (CC BY 4.0). */
type Row = [name: string, state: string, lat: number, lon: number, people: number];
const ROWS = cities as unknown as Row[];

export interface City {
  name: string;
  state: string;
  lat: number;
  lon: number;
}

export interface Box {
  west: number;
  south: number;
  east: number;
  north: number;
}

const toCity = ([name, state, lat, lon]: Row): City => ({ name, state, lat, lon });
const plain = (s: string) => s.toLowerCase().replace(/-/g, ' ').replace(/^(?:st|saint)\.?\s/, 'st ').replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();

/** Towns that fit what is typed so far: "ral", "Raleigh", "raleigh nc", "Raleigh, NC". */
export function findCities(typed: string, limit = 8): City[] {
  const [, before, code] = /^(.*?)[,\s]+([a-z]{2})\s*$/i.exec(typed.trim()) || [];
  const all = plain(typed);
  if (all.length < 2) return [];
  const state = (code || '').toUpperCase();
  const named = before && ROWS.some((r) => r[1] === state) ? plain(before) : '';
  const hits: Row[] = [];
  // The list is sorted by size, so the first hits are the towns most likely meant.
  for (const r of ROWS) {
    const name = plain(r[0]);
    if (name.startsWith(all) || (named && r[1] === state && name.startsWith(named))) hits.push(r);
  }
  const exact = (r: Row) => (plain(r[0]) === all || (named && r[1] === state && plain(r[0]) === named) ? 0 : 1);
  return hits.sort((a, b) => exact(a) - exact(b)).slice(0, limit).map(toCity);
}

export const cityByName = (name: string, state: string): City | undefined => {
  const row = ROWS.find((r) => r[0] === name && r[1] === state);
  return row && toCity(row);
};

const MILES_PER_DEGREE = 69.05;

export function boxAround({ lat, lon }: City, miles: number): Box {
  const up = miles / MILES_PER_DEGREE;
  const side = up / Math.cos((lat * Math.PI) / 180);
  return { west: lon - side, south: lat - up, east: lon + side, north: lat + up };
}

export function milesBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const x = (a.lon - b.lon) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot(x, a.lat - b.lat) * MILES_PER_DEGREE;
}
