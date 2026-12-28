/**
 * Made-up businesses with made-up websites for the lead finder. No real company, person, number or address:
 * names are invented, web addresses end in .example and phone numbers use 555-01xx.
 */
import { PageError, type PageAnswer } from '../../lib/leadGen/finder/fetchPage';
import type { Place } from '../../lib/leadGen/finder/overture';

const page = (title: string, body: string, viewport = true) =>
  `<!doctype html><html><head><title>${title}</title>${viewport ? '<meta name="viewport" content="width=device-width, initial-scale=1">' : ''}</head><body>${body}</body></html>`;
const about = 'We paint houses inside and out in Raleigh, North Carolina. Every room gets two coats, clean edges and a walk round with you at the end. '.repeat(3);
const nav = '<nav><a href="/">Home</a> <a href="/about">About us</a> <a href="/contact">Contact</a></nav>';

/** Address to page. A page that is not here answers "not found"; a site that is not here has no server. */
export const SITES: Record<string, string> = {
  // Owner on the About page, and a footer link that still writes to the template's address.
  'oakline-painting.example/': page('Oakline Painting', `${nav}<h1>House painters in Raleigh, NC</h1><p>${about}</p><footer><a href="tel:9195550142">(919) 555-0142</a> <a href="mailto:info@mysite.com">rosa@oakline-painting.example</a></footer>`),
  'oakline-painting.example/about': page('About', `${nav}<h2>Meet the owner</h2><h3>Rosa Delgado</h3><p>${about}</p>`),
  'oakline-painting.example/contact': page('Contact', `${nav}<p>Write to rosa@oakline-painting.example or call (919) 555-0142.</p>`),
  // The contact page is gone.
  'pinecrest-walls.example/': page('Pinecrest Walls', `${nav}<h1>Pinecrest Walls</h1><p>${about}</p><p>Founded in 2011 by Martin Oakes. Call (919) 555-0117 or write to office@pinecrest-walls.example</p>`),
  'pinecrest-walls.example/about': page('About', `${nav}<p>${about}</p>`),
  // Shows one number and dials another.
  'brightporch.example/': page('Bright Porch Painting', `<h1>Bright Porch Painting, Cary, NC</h1><p>${about}</p><a href="tel:9195550199">(919) 555-0133</a><p>hello@brightporch.example</p>`),
  // Nothing wrong.
  'cedarandcoat.example/': page('Cedar and Coat', `${nav}<h1>Cedar and Coat</h1><p>${about}</p><p>Dana Whitlock, Owner</p><a href="tel:9195550160">(919) 555-0160</a> <a href="mailto:dana@cedarandcoat.example">dana@cedarandcoat.example</a>`),
  'cedarandcoat.example/about': page('About', `${nav}<p>${about}</p>`),
  'cedarandcoat.example/contact': page('Contact', `${nav}<p>${about}</p>`),
  // Somebody else has the address now.
  'maplebrush.example/': page('Slot Gacor', '<p>Situs judi online, slot gacor maxwin, casino terbaik, togel dan sbobet hari ini. Bandar jackpot.</p>'),
  // Belongs to a business in another state.
  'northstarcoats.example/': page('North Star Coats', '<h1>North Star Coats, Austin, Texas</h1><p>We paint homes in Austin, Texas and Round Rock, Texas. Lee Parker, Owner. Call (512) 555-0188 for a free visit and a written price before any work starts.</p>'),
};

const base = { category: 'painting', basicCategory: 'home_service', facebook: '', closed: false, source: 'made up', sourceDate: '2026-11-02', lat: 35.78, lon: -78.64, state: 'NC' };
const place = (id: string, name: string, rest: Partial<Place>): Place => ({ ...base, id, name, phone: '', website: '', email: '', address: '', city: 'Raleigh', ...rest });

export const PLACES: Place[] = [
  place('m1', 'Oakline Painting', { website: 'https://www.oakline-painting.example', phone: '(919) 555-0142', address: '12 Sample Street' }),
  place('m2', 'Pinecrest Walls', { website: 'https://pinecrest-walls.example', phone: '(919) 555-0117', city: 'Garner' }),
  place('m3', 'Bright Porch Painting', { website: 'https://brightporch.example', phone: '(919) 555-0133', city: 'Cary' }),
  place('m4', 'Harborview Painters', { website: 'https://harborview-painters.example', phone: '(919) 555-0171', email: 'tom@harborview-painters.example', city: 'Durham' }),
  place('m5', 'Cedar and Coat', { website: 'https://cedarandcoat.example', phone: '(919) 555-0160' }),
  place('m6', 'Maple Brush Painting', { website: 'https://maplebrush.example', phone: '(919) 555-0125', email: 'maplebrush.painting@gmail.com', city: 'Apex' }),
  place('m7', 'North Star Coats', { website: 'https://northstarcoats.example', phone: '(919) 555-0108' }),
  place('m8', 'Willow Lane Painting', { phone: '(919) 555-0155', city: 'Wake Forest', facebook: 'https://www.facebook.com/' }),
  place('m9', 'CertaPro Painters of Sampletown', { website: 'https://certapro.com/sampletown', phone: '(919) 555-0190' }),
  place('m10', 'Oakline Painting LLC', { website: 'http://oakline-painting.example', phone: '(919) 555-0142' }),
];

/** Opens the made-up pages the way fetchPage opens real ones. Both spellings, with and without www, work. */
export const openMadeUp = async (address: string): Promise<PageAnswer> => {
  const url = new URL(address);
  const host = url.hostname.replace(/^www\./, '');
  if (!Object.keys(SITES).some((key) => key.startsWith(`${host}/`))) throw new PageError('dead', 'The web address leads nowhere.', 'ENOTFOUND');
  const html = SITES[`${host}${url.pathname}`];
  return { url: `https://${host}${url.pathname}`, status: html ? 200 : 404, html: html || '<h1>Not found</h1>', refused: false };
};
