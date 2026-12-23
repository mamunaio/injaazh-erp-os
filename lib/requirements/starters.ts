import type { DocModule, DocPrerequisite, RequirementDoc } from './document';

/**
 * Ready-made lines the author can add with a click. A new document starts empty, so nothing
 * here reaches a client unless someone chose it.
 */

export const STARTER_MODULES: DocModule[] = [
  {
    name: 'Accounts and login',
    description: 'Who can sign in and what each person is allowed to see.',
    features: [
      { title: 'Sign in with email and password', description: 'Includes a link to reset a forgotten password.', priority: 'Must Have', status: 'Included' },
      { title: 'User roles', description: 'Admins manage everything. Staff see only what their role allows.', priority: 'Must Have', status: 'Included' },
      { title: 'Two-step sign-in', description: 'A code from an authenticator app when signing in.', priority: 'Should Have', status: 'Included' },
    ],
  },
  {
    name: 'Website pages',
    description: 'The public pages your visitors see.',
    features: [
      { title: 'Home, About, Services and Contact pages', description: 'Designed to work on phones, tablets and computers.', priority: 'Must Have', status: 'Included' },
      { title: 'Edit text and pictures yourself', description: 'Change page content without a developer.', priority: 'Should Have', status: 'Included' },
    ],
  },
  {
    name: 'Admin dashboard',
    description: 'One place to see how the business is doing.',
    features: [
      { title: 'Overview of key numbers', description: 'Totals for the period you choose, with simple charts.', priority: 'Must Have', status: 'Included' },
      { title: 'Download reports', description: 'Export any list to Excel or CSV.', priority: 'Should Have', status: 'Included' },
    ],
  },
  {
    name: 'Online payments',
    description: 'Take payments and keep a record of each one.',
    features: [
      { title: 'Card payments at checkout', description: 'Through the payment provider you choose.', priority: 'Must Have', status: 'Included' },
      { title: 'Receipt by email', description: 'Sent to the customer after each payment.', priority: 'Must Have', status: 'Included' },
    ],
  },
  {
    name: 'Enquiries and leads',
    description: 'Collect enquiries and follow them up.',
    features: [
      { title: 'Contact form with email alert', description: 'You get an email each time someone fills in the form.', priority: 'Must Have', status: 'Included' },
      { title: 'List of enquiries', description: 'See who wrote, when, and whether someone has replied.', priority: 'Should Have', status: 'Included' },
    ],
  },
];

export const STARTER_NEEDS: DocPrerequisite[] = [
  { title: 'Logo and brand colours', notes: 'SVG or a large PNG', provided: false },
  { title: 'Text and pictures for the pages', notes: '', provided: false },
  { title: 'Access to the domain settings', notes: 'An invite is enough. Please do not send passwords.', provided: false },
  { title: 'Payment provider account', notes: 'Opened in your company name', provided: false },
];

export const STARTER_EXCLUSIONS: string[] = [
  'Mobile apps for iPhone and Android',
  'Hosting, domain and paid licence fees',
  'Writing text and taking photos',
  'Moving data from an older system',
];

/**
 * Text that the old form filled in by itself. Older documents may still carry it,
 * so the form points it out before the document goes to a client again.
 */
const OLD_SAMPLE_TEXT = [
  '6 Sprints • 8 Weeks Total',
  'User Authentication & Role-Based Access Control',
  'Email & Password Login with Encrypted Sessions',
  'Two-Factor Authentication (2FA / TOTP)',
  'Core Application & Business Logic Engine',
  'High-Level Telemetry Dashboard & Interactive Charts',
  'Initial Feature Specification',
  'Corporate Logo & Brand Assets (SVG / High-Res PNG)',
  'Custom Domain DNS Provider Credentials (Cloudflare / Namecheap)',
  'Payment Gateway API Keys (Stripe / PayPal)',
  'Native iOS & Android mobile application builds (PWA only for this phase)',
  'Legacy database schema migrations older than 5 years',
  'Third-party paid software license fees and hosting server costs',
];

export function findOldSampleText(doc: Partial<RequirementDoc>): string[] {
  const used = new Set(
    [
      doc.timelineEstimate,
      ...(doc.modules || []).flatMap((m) => [m.name, ...(m.features || []).map((f) => f.title)]),
      ...(doc.clientPrerequisites || []).map((p) => p.title),
      ...(doc.outOfScope || []),
    ].map((t) => (t || '').trim())
  );
  return OLD_SAMPLE_TEXT.filter((t) => used.has(t));
}
