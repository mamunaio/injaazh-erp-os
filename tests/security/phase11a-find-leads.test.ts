/**
 * Phase 11A: Find leads
 *
 * A wrong name or a wrong claim about a website would end up in a mail, so the rules are pinned here
 * with made-up pages (tests/helpers/madeUpSites.ts).
 *
 * Verifies:
 * 1. Owner names count as sure only when the page says that this person owns or runs this business.
 * 2. Problems are only proven when the page proves them, and known false alarms stay quiet.
 * 3. A site that does not open is only called down when nobody can open it.
 * 4. Chains, repeats, closed businesses and websites of somebody else are left out.
 * 5. The page reader never reaches private or local addresses, and respects robots.txt.
 *
 * Run via: npx tsx tests/security/phase11a-find-leads.test.ts
 */

import { isActivePath, NAV_GROUPS } from '../../components/layout/navigation';
import { canSee } from '../../lib/access';
import { boxAround, cityByName, findCities, milesBetween } from '../../lib/leadGen/finder/cities';
import { emailsOnPages, listedEmail } from '../../lib/leadGen/finder/emails';
import { blocksEveryone, fetchPage, isPublicAddress, PageError } from '../../lib/leadGen/finder/fetchPage';
import { readHtml } from '../../lib/leadGen/finder/html';
import { judge, sortOut } from '../../lib/leadGen/finder/judge';
import { findOwner } from '../../lib/leadGen/finder/owner';
import { ownHost, toPlace } from '../../lib/leadGen/finder/overture';
import { problemsOnPages } from '../../lib/leadGen/finder/problems';
import { nationalBrand } from '../../lib/leadGen/finder/trades';
import { visitSite } from '../../lib/leadGen/finder/visit';
import { openMadeUp, PLACES } from '../helpers/madeUpSites';

let passed = 0;
let failed = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`  ✅ PASS: ${name}`);
  } catch (error) {
    failed++;
    console.error(`  ❌ FAIL: ${name}\n     ${(error as Error).message}`);
  }
}
function equal(actual: unknown, expected: unknown, what: string) {
  const [a, e] = [actual, expected].map((v) => JSON.stringify(v));
  if (a !== e) throw new Error(`${what}\n       expected: ${e}\n       actual:   ${a}`);
}

const owner = (html: string, business = 'Oakline Painting', path = 'about') => {
  const found = findOwner([readHtml(html, `https://oakline.example/${path}`)], business).owner;
  return found && `${found.name}, ${found.role}, ${found.sure ? 'sure' : 'perhaps'}`;
};
const problems = (html: string, { phone = '(919) 555-0142', forPhones = true } = {}) =>
  problemsOnPages([readHtml(html, 'https://oakline.example/')], phone, forPhones, 2026).map((p) => `${p.code}:${p.sure ? 'sure' : 'perhaps'}`);

const online = async () => true;
const gone = async () => true;
const visit = (place: (typeof PLACES)[number], open = openMadeUp as typeof fetchPage) =>
  visitSite(place.website, { company: place.name, phone: place.phone, gapMs: 0, open, online, gone });

async function main() {
  console.log('\nPhase 11A: Find leads\n');

  await test('finds an owner in the ways people write it', () => {
    for (const [html, expected] of [
      ['<p>Rosa Delgado<br>Owner &amp; CEO</p>', 'Rosa Delgado, Owner & CEO, sure'],
      ['<h3>MARTIN OAKES</h3><p>OWNER</p>', 'Martin Oakes, Owner, sure'],
      ['<p>The company was founded in 1998 by Martin Oakes.</p>', 'Martin Oakes, Founder, sure'],
      ['<p>Hi, my name is Dana Whitlock and I have owned this business for 20 years.</p>', 'Dana Whitlock, Owner, sure'],
      ['<p>Meet the Owner</p><h2>Rosa Delgado</h2>', 'Rosa Delgado, Owner, sure'],
      ['<p>Owned and operated by Raul Mendez-Ortiz.</p>', 'Raul Mendez-Ortiz, Owner, sure'],
      ['<p>Contact Martin Oakes, President, for a price</p>', 'Martin Oakes, President, sure'],
      ['<script type="application/ld+json">{"@type":"LocalBusiness","founder":{"@type":"Person","name":"Rosa Delgado"}}</script><p>x</p>', 'Rosa Delgado, Founder, sure'],
    ]) equal(owner(html), expected, html);
  });

  await test('does not take customers, other companies or lesser jobs for the owner', () => {
    for (const html of [
      '<p>"Great job!" Sarah Miller, Homeowner</p>',
      '<p>Lee Parker, Owner of Parker Bakery</p>',
      '<p>The home owner Lisa Brown was happy</p>',
      '<p>Byron Lake, Vice President People and Culture</p>',
      '<p>Site created by Susan Webb</p>',
      '<p>Quality Painting Owner Satisfaction</p>',
      '<p>Owner Operated Business Since 1999. Free Estimates</p>',
    ]) equal(owner(html), null, html);
  });

  await test('marks a name it is not certain of', () => {
    equal(owner('<p>Welcome</p>', 'Martin Oakes Painting'), 'Martin Oakes, Name of the business, perhaps', 'the name of the business');
    equal(owner('<p>Welcome</p>', 'Cape Fear Painting'), null, 'a place is no person');
    equal(owner('<p>Rosa Delgado, Owner</p>', 'Oakline Painting', 'reviews'), 'Rosa Delgado, Owner, perhaps', 'a page of reviews');
  });

  await test('proves broken mail and phone links', () => {
    equal(problems('<a href="mailto:info@mysite.com">rosa@oakline.example</a>'), ['mail_link:sure'], 'address of the template');
    equal(problems('<a href="mailto:paint@oakline">paint@oakline</a>'), ['mail_link:sure'], 'half an address');
    equal(problems('<a href="tel:">Call now</a>'), ['phone_link:sure'], 'no number behind the button');
    equal(problems('<a href="tel:9195550199">(919) 555-0142</a>'), ['phone_link:perhaps'], 'another number may be theirs too');
    equal(problems('<a href="tel:9195550199">(919) 555-0</a><span>142</span>'), ['phone_link:perhaps'], 'a number the editor cut in two');
  });

  await test('stays quiet about what is fine', () => {
    for (const html of [
      '<a href="tel:+1-919-555-0142">(919) 555-0142</a><a href="mailto:rosa@oakline.example?subject=Hi">Email us</a>',
      '<a href="tel:1800PAINTING">Call us</a>',
      '<a href="mailto:?subject=Look">Share</a>',
      '<a href="tel:"><i class="icon">\ue090</i></a>',
      '<a href="https://www.facebook.com/oaklinepainting">Facebook</a><p>© 2026 Oakline</p>',
      '<div style="display:none">Lorem ipsum dolor sit amet</div><p>Painters</p>',
      '<p>Winner of the best of 2019 award, special thanks to all</p>',
    ]) equal(problems(html), [], html);
  });

  await test('reads addresses that Cloudflare hides instead of calling them template text', () => {
    // "rosa@oakline.example" mixed with the key 0x2a.
    const code = '2a' + [...'rosa@oakline.example'].map((c) => (c.charCodeAt(0) ^ 0x2a).toString(16).padStart(2, '0')).join('');
    const html = `<p>Write to <a href="/cdn-cgi/l/email-protection" class="__cf_email__" data-cfemail="${code}">[email&#160;protected]</a></p>`;
    const read = readHtml(html, 'https://oakline.example/');
    equal(read.lines, ['Write to rosa@oakline.example'], 'the words');
    equal(emailsOnPages([read], 'oakline.example').map((e) => e.email), ['rosa@oakline.example'], 'the address');
    equal(problems(html), [], 'no problem');
  });

  await test('finds words left over from the template, old offers and dead social buttons', () => {
    equal(problems('<p>Insert a light contact form here: Name, Email, Message</p>'), ['template_text:sure'], 'note to the builder');
    equal(problems('<p>END OF 2016 special: 10% off</p>'), ['old_offer:perhaps'], 'old offer');
    equal(problems('<a href="https://www.facebook.com/wix"><img alt="Facebook"></a>'), ['social_link:sure'], "the builder's own page");
    equal(problems(`<p>${'We paint houses in Raleigh. '.repeat(12)}</p>`, { forPhones: false }), ['not_for_phones:sure'], 'no layout for phones');
  });

  await test('leaves out strangers\' and useless email addresses', () => {
    const read = readHtml('<p>designer@webstudio.example jobs@oakline.example info@oakline.example rosa@oakline.example oakline.paint@gmail.com jsmith@gmail.com</p>', 'https://oakline.example/');
    equal(emailsOnPages([read], 'oakline.example').map((e) => e.email), ['rosa@oakline.example', 'info@oakline.example', 'oakline.paint@gmail.com'], 'best first');
    equal(listedEmail('someone@otherfirm.example', 'oakline.example', 'list'), null, 'an address of another firm');
  });

  await test('sorts out chains, repeats and closed businesses before any visit', () => {
    const { leads, left } = sortOut([...PLACES, { ...PLACES[4], id: 'x', name: 'Closed Coats', website: '', phone: '', closed: true }], 'NC');
    equal(leads.map((l) => l.id).sort(), ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'], 'kept');
    equal(left.map((l) => l.reason).sort(), ['A national brand or franchise.', 'The list says it is closed.', 'The same business as Oakline Painting.'], 'reasons');
    equal([nationalBrand('Discoitalia', ''), nationalBrand('COIT Cleaning', '')], ['', 'coit'], 'short brand names');
  });

  await test('judges the made-up businesses', async () => {
    const result: Record<string, string> = {};
    for (const place of sortOut(PLACES, 'NC').leads.sort((a, b) => a.id.localeCompare(b.id))) {
      const seen = await visit(place);
      const j = judge(place, seen);
      result[place.id] = [j.verdict, seen.state, j.problem?.code || '-', j.owner ? `${j.owner.name}${j.owner.sure ? '' : '?'}` : '-', j.email?.email || '-'].join(' | ');
    }
    equal(result, {
      m1: 'ready | read | mail_link | Rosa Delgado | rosa@oakline-painting.example',
      m2: 'ready | read | broken_page | Martin Oakes | office@pinecrest-walls.example',
      m3: 'close | read | phone_link | - | hello@brightporch.example',
      m4: 'close | down | site_down | - | tom@harborview-painters.example',
      m5: 'fine | read | - | Dana Whitlock | dana@cedarandcoat.example',
      m6: 'close | empty | no_site | - | maplebrush.painting@gmail.com',
      m7: 'out | read | - | - | -',
      m8: 'look | none | no_website | - | -',
    }, 'verdicts');
  });

  await test('calls a site down only when it is certain', async () => {
    const answer = (kind: 'dead' | 'unclear', code: string) => (async () => { throw new PageError(kind, 'No.', code); }) as unknown as typeof fetchPage;
    const place = PLACES[3];
    equal((await visit(place, answer('unclear', 'ETIMEDOUT'))).state, 'unread', 'a timeout proves nothing');
    equal((await visitSite(place.website, { company: '', phone: '', gapMs: 0, open: answer('dead', 'ENOTFOUND'), online: async () => false, gone })).state, 'unread', 'our own network is down');
    equal((await visitSite(place.website, { company: '', phone: '', gapMs: 0, open: answer('dead', 'ENOTFOUND'), online, gone: async () => false })).state, 'unread', 'another name server knows it');
    const wall = (async (url: string) => ({ url, status: 403, html: '<title>Just a moment...</title>', refused: true })) as unknown as typeof fetchPage;
    equal((await visit(place, wall)).state, 'unread', 'a bot check');
    equal((await visitSite('https://guess.example', { company: '', phone: '', gapMs: 0, open: answer('dead', 'ENOTFOUND'), online, gone, guessed: true })).state, 'none', 'a guessed address');
  });

  await test('never reaches private servers and respects robots.txt', async () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '2002:7f00:1::', '224.0.0.1']) equal(isPublicAddress(ip), false, ip);
    equal([isPublicAddress('8.8.8.8'), isPublicAddress('2606:4700::1111')], [true, true], 'public ones');
    for (const url of ['http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'https://oakline.example:8443/', 'ftp://oakline.example/']) {
      const kind = await fetchPage(url).then(() => 'opened', (e: PageError) => e.kind);
      equal(kind, 'unclear', url);
    }
    equal([blocksEveryone('User-agent: *\nDisallow: /'), blocksEveryone('User-agent: *\nDisallow: /wp-admin/'), blocksEveryone('User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nDisallow:')], [true, false, false], 'robots.txt');
  });

  await test('finds towns and measures distance', () => {
    equal(findCities('raleigh, nc', 1).map((c) => `${c.name} ${c.state}`), ['Raleigh NC'], 'town with state');
    equal(findCities('winston salem', 1).map((c) => c.name), ['Winston-Salem'], 'without the hyphen');
    const raleigh = cityByName('Raleigh', 'NC')!;
    const durham = cityByName('Durham', 'NC')!;
    const miles = milesBetween(raleigh, durham);
    if (miles < 18 || miles > 26) throw new Error(`Raleigh to Durham is ${miles} miles`);
    const box = boxAround(raleigh, 10);
    equal([box.west < raleigh.lon, box.north > raleigh.lat, box.north < durham.lat + 0.2], [true, true, true], 'box');
  });

  await test('has its own place in the menu, for whoever sees Lead Gen', () => {
    const sales = NAV_GROUPS.find((g) => g.name === 'Sales')!.items.map((i) => i.href);
    equal(sales.indexOf('/find-leads'), sales.indexOf('/lead-gen/dashboard') + 1, 'right under Lead Gen');
    const marked = (path: string) => NAV_GROUPS.flatMap((g) => g.items).filter((i) => isActivePath(i.href, path)).map((i) => i.name);
    equal([marked('/find-leads'), marked('/lead-gen/prospects')], [['Find leads'], ['Lead Gen']], 'only the open page is marked');
    const roles = ['owner', 'admin', 'editor', 'marketplace_team', 'viewer', 'team_member', undefined];
    equal(roles.map((r) => canSee(r, '/find-leads')), roles.map((r) => canSee(r, '/lead-gen/dashboard')), 'same roles');
  });

  await test('reads an entry of the business list', () => {
    const read = toPlace({ id: '1', names: { primary: ' Oakline Painting ' }, websites: ['https://facebook.com/oakline', 'https://www.oakline.example/home'], phones: ['+19195550142'], emails: ['Rosa@Oakline.example'], addresses: [{ locality: 'Raleigh', region: 'NC' }], sources: [{ property: '', dataset: 'meta', update_time: '2026-11-02T00:00:00Z' }], bbox: { xmin: -78.6, ymin: 35.7 }, taxonomy: { primary: 'painting' }, operating_status: 'permanently_closed' });
    equal([read.name, read.website, read.phone, read.email, read.closed, read.sourceDate], ['Oakline Painting', 'https://www.oakline.example/home', '(919) 555-0142', 'rosa@oakline.example', true, '2026-11-02'], 'entry');
    equal([ownHost('https://www.facebook.com/x'), ownHost('www.oakline.example'), ownHost('javascript:alert(1)')], ['', 'oakline.example', ''], 'own website');
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed.\n`);
  process.exit(failed ? 1 : 0);
}

void main();
