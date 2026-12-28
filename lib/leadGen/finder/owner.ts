import type { PageContent } from './html';

/**
 * Finds who owns the business on the business's own pages. A wrong name is worse than none, so a name
 * counts as sure only when the page itself says that this person owns, founded or runs the business.
 * Everything else is a hint for a person to look at. Each finding keeps the words it was read in.
 */

export interface OwnerFinding {
  name: string;
  /** "Owner", "Founder", "President" and so on, as the page says it. */
  role: string;
  sure: boolean;
  /** The words on the page. */
  quote: string;
  url: string;
}

/** First names common in the United States, to tell "Martin Oakes Painting" from "Cape Fear Painting". */
const FIRST_NAMES = new Set(
  ('aaron abel abraham adam adan adolfo adrian adriana aidan alan alana albert alberto alejandra alejandro alex alexa alexander alexandra alexis alfonso alfred alfredo ali alice alicia alison ' +
    'allen allison alma alvaro alvin alyssa amanda amber amelia amy ana andre andrea andres andrew andy angel angela angelica angelina angelo angie anita ann anna anne annette annie anthony antoine ' +
    'antonio april ariel armando art arthur arturo ashley audrey austin barbara barry beatriz becky ben benito benjamin bernard bernardo beth betty beverly bill billy blake bob bobby bonnie brad ' +
    'bradley brady brandi brandon brandy brenda brendan brent brett brian briana brittany brooke bruce bruno bryan bryant bryce byron caleb calvin cameron camila candace carl carla carlos carmen carol ' +
    'carolina caroline carolyn carrie cary casey cassandra catherine cathy cecilia cedric cesar chad charlene charles charlie chase chelsea cheryl chester chris christian christie christina ' +
    'christine christopher christy cindy claire clara clarence claudia clayton cliff clifford clint clinton clyde cody colin colleen connie connor conor corey cory courtney craig cristian cristina ' +
    'crystal curt curtis cynthia daisy dale dallas dalton damian damon dan dana daniel daniela danielle danny darius darlene darrell darren darryl daryl dave david dawn dean deanna debbie deborah ' +
    'debra denis denise dennis derek derrick desiree devin devon diana diane diego dillon dina domingo dominic dominick don donald donna donnie dora doris dorothy doug douglas drew duane dustin dwayne ' +
    'dwight dylan earl ed eddie edgar eduardo edward edwin efrain eileen elaine eleanor elena eli elias elijah elisa elizabeth ellen elliott elmer elvis emanuel emily emma emmanuel enrique eric erica ' +
    'erick ericka erik erika erin ernest ernesto esmeralda esteban esther ethan eugene eva evan evelyn everett ezequiel fabian fabio faith felicia felipe felix fernanda fernando filemon florence floyd ' +
    'frances francesca francis francisco frank frankie franklin fred freddie freddy frederick gabriel gabriela gabrielle garrett garry gary gavin gene genesis geoffrey george gerald gerard gerardo ' +
    'gilbert gilberto gina giovanni gladys glen glenda glenn gloria gonzalo gordon grace graham grant greg gregg gregorio gregory gretchen griffin guadalupe guillermo gus gustavo guy gwen hailey hannah ' +
    'harold harriet harry harvey hayden heather hector heidi helen henry herbert heriberto herman hope horacio howard hugh hugo humberto ian ignacio ingrid irene irma isaac isabel isaiah ismael israel ' +
    'ivan jack jackie jackson jaclyn jacob jacqueline jaime jake jamal james jamie jan jane janet janice jared jasmine jason javier jay jean jeanette jeff jefferson jeffery jeffrey jen jenna jennifer ' +
    'jenny jeremiah jeremy jermaine jerome jerry jesse jessica jessie jesus jill jim jimmy jo joan joann joanna joanne joaquin jodi jody joe joel joey john johnathan johnnie johnny jon jonah jonathan ' +
    'jonathon jordan jorge jose joseph josh joshua josue joy joyce juan juana juanita judith judy julia julian juliana julie julio june justin karen karina karl karla kate katelyn katherine kathleen ' +
    'kathryn kathy katie katrina kay kayla keith kelley kelli kelly kelvin ken kendall kendra kenneth kenny kent kerry kevin kim kimberly kirk kirsten kristen kristi kristin kristina kristine kristy ' +
    'krystal kurt kurtis kyle lance larry latoya laura lauren laurie lawrence leah lee leigh leo leon leonard leonardo leonel leroy leslie lester leticia levi lewis liam lillian lilly linda lindsay ' +
    'lindsey lisa liz lloyd logan lois lonnie lorena lorenzo loretta lori lorraine louis louise lucas lucia lucy luis luke luz lydia lynda lynn mackenzie madison malcolm mandy manuel marc marcel ' +
    'marcia marco marcos marcus margaret margarita maria mariana marie marilyn mario marion marisol marissa mark marlene marlon marsha marshall martha martin marty marvin mary mason mateo mathew matt ' +
    'matthew maureen maurice mauricio max maxwell megan melanie melinda melissa melody melvin mercedes meredith micah michael micheal michele michelle miguel mike milton mindy miranda miriam misty ' +
    'mitch mitchell moises molly monica monique morgan moses myra myron nadia nancy naomi natalie natasha nate nathan nathaniel neal neil nelson nicholas nick nicolas nicole nina noah noe noel nora norma ' +
    'norman octavio oliver olivia omar orlando oscar osvaldo otto owen pablo paige pam pamela pat patrice patricia patrick patty paul paula pauline pedro peggy penny perry pete peter phil philip phillip ' +
    'phyllis preston priscilla rachel rafael ralph ramiro ramon randal randall randy raquel raul ray raymond rebecca reggie reginald rene renee rex reynaldo rhonda ricardo richard rick rickey ricky rigoberto ' +
    'riley rita rob robbie robert roberta roberto robin rocio rocky rod roderick rodney rodolfo rodrigo rogelio roger roland rolando roman ron ronald ronnie rosa rosario rose rosemary ross roy ruben ' +
    'rudy rufus russ russell ruth ryan sabrina sal sally salvador salvatore sam samantha samuel sandra sandy santiago santos sara sarah saul scott sean sebastian sergio seth shane shannon shari sharon shaun ' +
    'shawn sheila shelby shelley shelly sherri sherry shirley sidney silvia simon sofia sonia sonya sophia spencer stacey stacy stan stanley stella stephanie stephen steve steven stewart stuart sue ' +
    'summer susan suzanne sylvia tamara tammy tanner tanya tara taylor ted teresa terrance terrence terri terry thelma theodore theresa thomas tiffany tim timothy tina toby todd tom tomas tommy toni ' +
    'tony tonya tracey traci tracy travis trent trevor trey tricia tristan troy tyler tyrone ulises valerie vanessa vera vernon veronica vicki vickie victor victoria vince vincent virginia vivian wade ' +
    'wallace walter wanda warren wayne wendell wendy wesley whitney wilfredo will willard william willie wilson xavier yesenia yolanda yvette yvonne zachary zach zack').split(' ')
);

/** Words that show that a pair of capitalised words is no person. */
const NOT_A_NAME = new Set(
  ('a about above accredited achievement address advantage affordable after air all also america american an and any appointment approved area areas art as asheville associate associates association at atlanta ' +
    'austin award awards back bbb been before best better black blog blue book boston brand brothers brush building business but by cabinet cabinets call capital care carolina cary certified charlotte check ' +
    'chicago choice christmas city class clean cleaning clear click client clients coatings color colors commercial community company complete concrete conditioning construction consultation contact contractor contractors ' +
    'coordinator corporate corporation cost county coverage crew custom customer customers dallas deck decks deep denver design detail director discover drywall durham east electric electrical emergency energy ' +
    'english epoxy estimate estimates estimator every excellence excellent experience expert experts exterior exteriors facebook family faq fence fine finish finishes first floor flooring follow for foreman free friendly from ' +
    'full gallery general get give good google great green group guarantee guaranteed happy hello help her here hi high his home homeowner homes hour hours house houston how i improvement improvements in inc independent industry ' +
    'info inspection installation instagram insurance insured interior interiors is it january february march july august september october november december job join just kitchen lake landscape landscaping latest lead learn ' +
    'leave let licensed life living llc local locally location locations love lowes made maintenance make manager master mechanical meet member menu mesa miami military mission monday more most mr mrs ms my name national ' +
    'nc need new news next no north northwest not now of office on online only open operated operator operations our outdoor outside over own owned owner paint painted painter painters painting paints partner partners ' +
    'payment phone phoenix photos plumbing plus policy portfolio power pressure price prices pricing pride principal privacy pro process products professional professionals project projects proud proudly quality ' +
    'questions quick quote quotes raleigh ready real remodeling renovation renovations repair repairs request residential resources restoration reviews right river roof roofing rooms safety sales san santa satisfaction ' +
    'saturday saving say schedule seattle see senior service services serving she sherwin shop siding since site small smith-built solutions south southeast southwest special specialist specialists specials staining stain start state ' +
    'store story sunday supervisor support team technician term terms testimonials texas thank thanks that the their there these they this time to today top total touch town trades triangle trim true trust ' +
    'trusted under united university up us use valley value vice view virginia vision visit wake wall wallpaper walls warranty was washing water we website welcome west what when white who why wilmington window windows with ' +
    'wood work workmanship world year years yelp york you your zone').split(' ')
);
// Towns and trades that are first names too stay allowed as such: "Cary", "Dallas", "Austin".
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');

const WORD = "(?:[A-ZÀ-ÖØ-Þ][a-zß-öø-ÿ]+(?:['’\\-][A-ZÀ-ÖØ-Þ]?[a-zß-öø-ÿ]+)?|(?:Mc|Mac|De|Di|La|Le|O['’])[A-Z][a-z]+|[A-ZÀ-ÖØ-Þ]{2,}(?:['’\\-][A-ZÀ-ÖØ-Þ]+)?)";
const MIDDLE = `(?:\\s+(?:[A-Z]\\.?|["“”'‘’(][A-Za-z]+["“”'‘’)]|(?:de|del|la|van|von|der|da|dos)))?`;
const NAME = `(${WORD}${MIDDLE}(?:\\s+${WORD}){1,2}(?:,?\\s+(?:Jr|Sr|II|III)\\b\\.?)?)`;
const ROLE =
  '(?:(?:co-?\\s?)?owners?(?:\\s*(?:/|&|and|,|-|\\|)\\s*(?:operator|founder|president|ceo|manager|general manager|estimator|painter|contractor|principal))?|(?:co-?\\s?)?founders?(?:\\s*(?:/|&|and|,|-|\\|)\\s*(?:owner|ceo|president|principal))?|' +
  '(?:president|ceo|c\\.e\\.o\\.|chief executive officer|proprietor|principal|managing member)(?:\\s*(?:/|&|and|,|-|\\|)\\s*(?:owner|founder|ceo|president|operator|general manager))?)';

const capitals = (s: string) => s === s.toUpperCase() && /[A-Z]/.test(s);
const nice = (word: string) => (capitals(word) && word.length > 3 ? word[0] + word.slice(1).toLowerCase() : word);

/** The person's name when the words are a believable one, or ''. Needs a known first name unless `anyFirst`. */
export function personName(raw: string, business: string, anyFirst = false): string {
  const words = raw.replace(/["“”‘(][A-Za-z]+["“”’)]/g, ' ').replace(/[,]/g, ' ').split(/\s+/).filter(Boolean);
  const bare = words.map(fold);
  if (words.length < 2 || words.length > 4) return '';
  if (bare.some((w, i) => NOT_A_NAME.has(w) && !(i === 0 && FIRST_NAMES.has(w)))) return '';
  if (!FIRST_NAMES.has(bare[0]) && !anyFirst) return '';
  if (bare[0].length < 2 || bare[bare.length - 1].length < 2) return '';
  const name = (words.every(capitals) ? words.map((w) => (/^(II|III)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())) : words.map(nice)).join(' ');
  return fold(name) === fold(business) ? '' : name;
}

const short = (s: string, around = '') => {
  if (s.length <= 160) return s;
  const at = Math.max(0, s.indexOf(around) - 50);
  return `${at ? '…' : ''}${s.slice(at, at + 150).trim()}…`;
};
const roleName = (role: string) => {
  const r = role.replace(/\s+/g, ' ').trim().toLowerCase();
  return r === 'ceo' || r === 'c.e.o.' ? 'CEO' : r.replace(/\bceo\b/g, 'CEO').replace(/^./, (c) => c.toUpperCase());
};

/** "Vice president" and people who left run nothing. */
const LESSER = /\b(?:vice|assistant|associate|former|past|previous|late|regional|senior|executive|deputy|acting)[\s,-]*$/i;

/** Someone else's owner: customers, landlords, and the head of another company in a review. */
const OTHER_OWNER = /\b(?:home|house|business|property|pet|dog|cat|car|store|restaurant|boat|building|proud|previous|former|shop|salon|new|condo|vehicle)[\s-]*$/i;
const OTHER_COMPANY = /^\s*(?:of|at|@|,|\||-|–|for)\s+(?:the\s+)?([A-Z][\w&'’.]+(?:\s+[A-Z&][\w&'’.]*){0,4})/;

/** Whether the words after a role name another company than this one. */
function namesOtherCompany(after: string, business: string): boolean {
  const [, company] = OTHER_COMPANY.exec(after) || [];
  if (!company) return false;
  if (/^(?:Owner|Founder|President|CEO|Operator|Estimator|Manager|General|Office|Project)\b/.test(company)) return false;
  const mine = new Set(business.split(/\s+/).map(fold).filter((w) => w.length > 2));
  return !company.split(/\s+/).map(fold).some((w) => mine.has(w));
}

/** Pages where names belong to customers, not to the business. */
const REVIEW_PAGE = /review|testimonial|blog|news|project|portfolio|gallery|article|post\b/i;
const REVIEW_LINE = /["“”]|★|⭐|\bstars?\b|\breview\b|verified|posted on|months? ago|years? ago|\b(?:hired|recommend(?:ed)?|used (?:them|him|her))\b/i;

/** The same words in any case, for patterns where names need their capitals: "owner" becomes "[oO][wW]…". */
const anyCase = (pattern: string) => pattern.replace(/\\?[a-z]/g, (c) => (c.length === 1 ? `[${c}${c.toUpperCase()}]` : c));
const ROLES = anyCase(ROLE);
const PATTERNS = {
  // "Owner: Ann Lee", "owner and operator, Ann Lee", "our founder Ann Lee"
  roleThenName: new RegExp(`\\b(${ROLES})\\s*(?::|,|-|–|—|\\||\\bis\\b|\\bnamed\\b)?\\s+${NAME}`, 'g'),
  // "Ann Lee, Owner", "Ann Lee is the owner", "Ann Lee (Founder & CEO)"
  nameThenRole: new RegExp(
    `${NAME}\\s*(?:,|-|–|—|\\||:|\\()?\\s*(?:(?:is|as|has been|became)\\s+)?(?:(?:the|our|a|your)\\s+)?(?:(?:proud|sole|current)\\s+)?\\b(${ROLES})\\b`, 'g'
  ),
  // "owned and operated by Ann Lee", "founded in 1998 by Ann Lee"
  byName: new RegExp(
    '\\b(?:[Oo]wned|[Oo]perated|[Ff]ounded|[Ss]tarted|[Ee]stablished)\\s+(?:and\\s+(?:operated|run|managed)\\s+)?(?:(?:back\\s+)?in\\s+\\d{4},?\\s+)?by\\s+' +
      `(?:(?:its\\s+)?(?:owner|president|founder|husband and wife|brothers|master painter|local(?:\\s+[a-z]+)?),?\\s+)?${NAME}`, 'g'
  ),
  // "Ann Lee founded the company", "Ann Lee started Lee Painting in 1998"
  nameFounded: new RegExp(`${NAME}\\s+(?:first\\s+|originally\\s+)?(founded|started|established|opened|owns|launched)\\s+([^.!?]{0,80})`, 'g'),
  // "My name is Ann Lee", "I'm Ann Lee, the owner"
  myName: new RegExp(`\\b(?:[Mm]y name is|I am|I['’]m)\\s+${NAME}([^.!?]{0,80})`, 'g'),
  // A line of its own: "Owner", "Meet the owner", "Founder & CEO"
  roleAlone: new RegExp(`^(?:[Mm]eet\\s+)?(?:(?:[Tt]he|[Oo]ur|[Yy]our)\\s+)?(${ROLES})(?:\\s*(?:of|at)\\s+([^,.]{2,50}))?[:.]?$`),
  nameAlone: new RegExp(`^${NAME}$`),
  owns: new RegExp(`\\b${ROLES}\\b|\\b(?:own|owned|founded|started)\\b`),
};

/** The name in the words, also when a heading or the next word was caught with it: "Contact Ann Lee". */
function nameWithin(raw: string, business: string): string {
  const words = raw.split(/\s+/);
  const whole = personName(raw, business, true);
  if (whole || words.length < 3) return whole;
  return personName(words.slice(1).join(' '), business) || personName(words.slice(0, -1).join(' '), business);
}

function fromLines(page: PageContent, business: string): OwnerFinding[] {
  const found: OwnerFinding[] = [];
  const inReviews = REVIEW_PAGE.test(new URL(page.url).pathname);
  const mine = business.split(/\s+/).map(fold).filter((w) => w.length > 3);
  const add = (raw: string, role: string, line: string, doubt = false) => {
    const name = nameWithin(raw, business);
    if (!name) return;
    const known = FIRST_NAMES.has(fold(name.split(' ')[0]));
    found.push({ name, role: roleName(role), sure: !doubt && !inReviews && known, quote: short(line, raw), url: page.url });
  };

  page.lines.forEach((line, i) => {
    if (line.length > 3000) return;
    const review = REVIEW_LINE.test(line);
    for (const m of line.matchAll(PATTERNS.roleThenName)) {
      const before = line.slice(0, m.index);
      if (!OTHER_OWNER.test(before) && !LESSER.test(before)) add(m[2], m[1], line, review);
    }
    for (const m of line.matchAll(PATTERNS.nameThenRole)) {
      const between = m[0].slice(0, m[0].length - m[2].length);
      if (!LESSER.test(between) && !namesOtherCompany(line.slice(m.index + m[0].length), business)) add(m[1], m[2], line, review);
    }
    for (const m of line.matchAll(PATTERNS.byName)) add(m[1], /own|operat/i.test(m[0]) ? 'Owner' : 'Founder', line);
    for (const m of line.matchAll(PATTERNS.nameFounded)) {
      const own = /\b(?:company|business|firm|this|his own|her own|our|us)\b/i.test(m[3]) || mine.some((w) => fold(m[3]).includes(w));
      if (own) add(m[1], m[2] === 'owns' ? 'Owner' : 'Founder', line, review);
    }
    for (const m of line.matchAll(PATTERNS.myName)) {
      const owns = PATTERNS.owns.test(m[2]);
      add(m[1], owns ? (/found|start/i.test(m[2]) ? 'Founder' : 'Owner') : 'Speaks on the site', line, !owns || review);
    }
    const alone = PATTERNS.roleAlone.exec(line);
    if (!alone || (alone[2] && namesOtherCompany(` of ${alone[2]}`, business))) return;
    const above = /^meet/i.test(line) ? null : PATTERNS.nameAlone.exec(page.lines[i - 1] || '');
    const below = PATTERNS.nameAlone.exec(page.lines[i + 1] || '');
    // Under a review stands a name too, often with "Owner" of something else.
    const near = REVIEW_LINE.test(`${page.lines[i - 2] || ''} ${page.lines[i - 3] || ''}`);
    if (above && nameWithin(above[1], business)) add(above[1], alone[1], `${page.lines[i - 1]}, ${line}`, near);
    else if (below) add(below[1], alone[1], `${line} ${page.lines[i + 1]}`, near);
  });
  return found;
}

/** schema.org: a founder, or a person with the job title. */
function fromData(page: PageContent, business: string): OwnerFinding[] {
  const found: OwnerFinding[] = [];
  const role = new RegExp(`\\b${ROLE}\\b`, 'i');
  const add = (raw: unknown, said: string) => {
    const name = typeof raw === 'string' ? personName(raw, business, true) : '';
    if (name) found.push({ name, role: roleName(said), sure: FIRST_NAMES.has(fold(name.split(' ')[0])), quote: `${said}: ${raw} (in the page's data)`, url: page.url });
  };
  const nameOf = (v: any): unknown => (typeof v === 'string' ? v : v?.name);
  const walk = (node: any, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 8) return;
    if (Array.isArray(node)) return node.forEach((n) => walk(n, depth + 1));
    // The author of a review and what belongs to it are customers.
    if (/review/i.test(String(node['@type'] || ''))) return;
    for (const key of ['founder', 'founders', 'owner']) for (const one of [node[key]].flat()) if (one) add(nameOf(one), key === 'owner' ? 'Owner' : 'Founder');
    if (node['@type'] === 'Person' && role.test(String(node.jobTitle || ''))) add(node.name, String(node.jobTitle));
    for (const [key, value] of Object.entries(node)) if (!/^(review|author|founder|owner)/i.test(key)) walk(value, depth + 1);
  };
  page.data.forEach((d) => walk(d));
  return found;
}

/** "Martin Oakes Painting": the owner often gives the business their own name. A hint, nothing more. */
export function fromBusinessName(business: string): OwnerFinding | null {
  const [first, last] = business.replace(/['’]s\b/g, '').split(/\s+/);
  if (!first || !last || !/^[A-Z][a-z]+$/.test(first) || !/^[A-Z][A-Za-z'’-]+$/.test(last)) return null;
  const name = personName(`${first} ${last}`, business);
  return name ? { name, role: 'Name of the business', sure: false, quote: business, url: '' } : null;
}

const same = (a: string, b: string) => {
  const [x, y] = [a, b].map((n) => n.split(' ').map(fold).filter((w) => w.length > 1 && !/^(jr|sr|ii|iii)$/.test(w)));
  return x[0] === y[0] && x[x.length - 1] === y[y.length - 1];
};

/** The best supported person, and the others worth a look. */
export function findOwner(pages: PageContent[], business: string): { owner: OwnerFinding | null; others: OwnerFinding[] } {
  const all = [...pages.flatMap((p) => [...fromData(p, business), ...fromLines(p, business)])];
  const hint = fromBusinessName(business);
  if (hint) all.push(hint);
  const people: { best: OwnerFinding; score: number }[] = [];
  for (const f of all) {
    const score = (f.sure ? 10 : 0) + (/owner/i.test(f.role) ? 4 : /founder|president|ceo|principal|propriet/i.test(f.role) ? 3 : 0) + 1;
    const known = people.find((p) => same(p.best.name, f.name));
    if (!known) people.push({ best: f, score });
    else {
      if (score > (known.best.sure ? 10 : 0) + 4) known.best = f;
      known.score = Math.max(known.score, score) + 0.5;
    }
  }
  people.sort((a, b) => b.score - a.score);
  const sure = people.filter((p) => p.best.sure && /owner|propriet/i.test(p.best.role));
  const owner = people[0]?.best || null;
  // Two different people called the owner: a person has to say which one to write to.
  if (owner && sure.length > 2) return { owner: { ...owner, sure: false }, others: people.slice(1, 4).map((p) => p.best) };
  return { owner, others: people.slice(1, 4).map((p) => p.best) };
}

/** "ben@oakline.example" hints at the first name of the person who reads the mail. */
export function firstNameInEmail(email: string): string {
  const [first] = email.split('@')[0].split(/[._-]/);
  return FIRST_NAMES.has(first) ? first[0].toUpperCase() + first.slice(1) : '';
}
