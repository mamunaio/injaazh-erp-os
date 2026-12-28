import { TRADE_LABELS } from './choices';

/** The kinds of business the lead finder knows, and the names that are never a lead. */

export interface Trade {
  id: string;
  label: string;
  /** Words that show the trade in a category, a business name or a page title. */
  words: RegExp;
}

const trade = (id: string, words: string): Trade => ({ id, label: TRADE_LABELS[id], words: new RegExp(`\\b(?:${words})\\b`, 'i') });

export const TRADES: Trade[] = [
  trade('painting', 'paint(?:er|ers|ing)?'),
  trade('hvac', 'hvac|heating|cooling|air[\\s-]?condition\\w*|furnace|a/?c repair'),
  trade('plumbing', 'plumb(?:er|ers|ing)|drain|sewer|septic'),
  trade('roofing', 'roof(?:er|ers|ing|s)?|gutters?'),
  trade('restoration', 'restoration|water damage|fire damage|flood|mitigation|mold'),
  trade('flooring', 'floor(?:s|ing)?|hardwood|carpet|tile'),
  trade('electrical', 'electric(?:al|ian|ians)?'),
  trade('landscaping', 'landscap\\w+|lawn|tree service'),
  trade('remodeling', 'remodel\\w*|general contractor|home builder|renovation'),
  trade('cleaning', 'cleaning|maid|janitorial'),
];

export const tradeById = (id: string): Trade | undefined => TRADES.find((t) => t.id === id);

/** Listings that name the trade but sell goods, fix cars or teach. */
export const NOT_A_CONTRACTOR =
  /store|supply|shop|automotive|auto_|school|art|paintball|museum|salon|event|shopping|amusement|psycholog|nursing|health/i;

/**
 * National brands and franchise systems. Their local pages are run by a head office, so nobody there
 * can buy website work. Names are compared without spaces or punctuation.
 */
const BRANDS = [
  // Restoration and cleaning
  'servpro', 'servicemaster', 'pauldavis', 'puroclean', 'belfor', 'rainbowrestoration', 'rainbowinternational', '911restoration',
  'restoration1', 'restopros', 'steamatic', 'advantaclean', 'firstonsite', 'blusky', 'stanleysteemer', 'chemdry', 'coitcleaning',
  'vodacleaning', 'myvoda', 'groundworks', 'myalldry', 'alldryservices', 'unitedwaterrestoration', 'gotruenorth',
  'truenorthrestoration', 'thegroutmedic', 'stratusbuilding', 'stratusclean', 'bluekangaroo', 'enviromaster', 'puremaintenance',
  '1800boardup', '1800waterdamage', '1800packouts', 'mollymaid', 'merrymaids', 'themaids', 'jankingcommercial', 'janipro',
  // Plumbing, heating, electrical
  'rotorooter', 'mrrooter', 'onehourheating', 'onehourair', 'aireserv', 'benjaminfranklinplumbing', 'arsrescuerooter', 'rescuerooter',
  'serviceexperts', 'mistersparky', 'mrelectric', 'searsheating', 'zoomdrain', 'bluefrogplumbing', 'bumblebeeheating',
  // Painting
  'certapro', 'fivestarpainting', 'freshcoatpainters', 'wow1daypainting', '360painting', 'collegepropainters', 'studentpainters',
  'that1painter', 'protectpainters', 'groovyhues', 'spraynet', 'painter1', 'painterbros', 'collegeworks', 'sherwinwilliams', 'benjaminmoore',
  // Roofing, gardens and home improvement
  'centimark', 'tectaamerica', 'flynngroup', 'flynncompanies', 'leaffilter', 'leafhome', 'powerhomeremodeling', 'mrhandyman',
  'acehandyman', 'handymanconnection', 'homedepot', 'trugreen', 'lawndoctor', 'weedman', 'thegroundsguys', 'brightview', 'flooringamerica',
  'empiretoday', 'dreammakerbath', 'rebath', 'bathfitter',
];
/** Short names that also sit inside ordinary words count only as a whole name, first word or domain. */
const EXACT_BRANDS = ['coit', 'crdn'];

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The brand a listing belongs to, or ''. "servpro.com" and "omaha.servpro.com" both name it. */
export function nationalBrand(name: string, host: string): string {
  const plain = squash(name);
  const labels = host.split('.').slice(0, -1).map(squash);
  const exact = EXACT_BRANDS.find((b) => plain === b || labels.includes(b) || squash(name.split(' ')[0] || '') === b);
  return exact || BRANDS.find((b) => plain.includes(b) || labels.some((l) => l.includes(b))) || '';
}
