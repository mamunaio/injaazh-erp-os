import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'fs';
import mongoose from 'mongoose';
import { STORAGE } from '../fixtures';
const OUT = process.env.SHOTS_OUT || 'test-results/shots';
const LATENCY = Number(process.env.SHOTS_LATENCY || 700);
const slow = (ms: number) => fetch(`http://127.0.0.1:27099/${ms}`);
const only = process.env.SHOTS_ONLY?.split(',');
const SIZES = { pc: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } } as const;

/** Tops and heights of the sections, on the skeleton and on the real page. */
const measure = (page: Page) => page.evaluate(() => {
  const main = document.querySelector('main')!;
  let box: Element = main;
  // Go down while there is a single visible child, then one level into the stack of sections.
  const kids = (e: Element) => [...e.children].filter((c) => { const r = c.getBoundingClientRect(); return r.height > 1 && getComputedStyle(c).position !== 'fixed' && !c.classList.contains('sr-only'); });
  while (kids(box).length === 1) box = kids(box)[0];
  const y = window.scrollY;
  return kids(box).flatMap((c) => (/space-y/.test(c.className) && kids(c).length > 1 ? kids(c) : [c])).map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.top + y), Math.round(r.height)]; });
});

test('pictures', async ({ browser }) => {
  test.setTimeout(20 * 60_000);
  mkdirSync(OUT, { recursive: true });
  await mongoose.connect('mongodb://127.0.0.1:27017/' + process.env.MONGODB_URI!.split('/').pop());
  const id = async (c: string, q = {}) => String((await mongoose.connection.db!.collection(c).findOne(q))?._id);
  const seo = await mongoose.connection.db!.collection('seoprojects').findOne({});
  const pages: Record<string, string> = {
    dashboard: '/dashboard', expenses: '/daily-expenses', archive: '/daily-expenses/archive', finance: '/finance', invoices: '/finance/invoices', invoiceForm: '/finance/invoices/create',
    projects: '/projects', tasks: '/tasks', timesheets: '/timesheets', teamTime: '/timesheets/team', teamLogs: '/team-logs', roadmap: '/roadmap', seo: '/seo', seoWorkspace: `/seo/${seo?.slug}/manage`,
    requirements: '/requirements', requirementForm: '/requirements/create', proposals: '/proposals', proposalForm: '/proposals/create',
    marketplace: '/marketplace', platform: '/marketplace/freelancer', projectDetails: `/marketplace/freelancer/${await id('marketplaceprojects', { platform: 'Freelancer' })}`, clients: '/marketplace/clients', outreach: '/outreach', settings: '/settings',
    lgDashboard: '/lead-gen/dashboard', lgProspects: '/lead-gen/prospects', lgDaily: '/lead-gen/daily-outreach', lgClients: '/lead-gen/clients', lgTime: '/lead-gen/time-tracking', lgTasks: '/lead-gen/team-tasks', lgDelivery: '/lead-gen/delivery-sops', lgFinancials: '/lead-gen/financials', lgSettings: '/lead-gen/settings',
  };
  const report: Record<string, unknown> = {};
  for (const [size, viewport] of Object.entries(SIZES)) {
    if (process.env.SHOTS_SIZE && process.env.SHOTS_SIZE !== size) continue;
    const context = await browser.newContext({ storageState: STORAGE.owner, viewport, colorScheme: 'light' });
    await context.addInitScript(() => localStorage.setItem('theme', 'light'));
    const page = await context.newPage();
    for (const [name, url] of Object.entries(pages)) {
      if (only && !only.includes(name)) continue;
      try {
        await slow(0); await page.goto(url === '/settings' ? '/roadmap' : '/settings'); await page.waitForTimeout(300);
        // A real client-side navigation, as from the menu.
        await slow(LATENCY);
        await page.evaluate((u) => { (window as any).next.router.push(u); }, url);
        await page.locator('[data-skeleton]').first().waitFor({ timeout: 8000 });
        await page.waitForTimeout(350);
        const skeleton = await measure(page);
        await page.screenshot({ path: `${OUT}/${name}-${size}-1.png` });
        await slow(0);
        await page.locator('[data-skeleton]').first().waitFor({ state: 'detached', timeout: 20000 });
        await page.waitForTimeout(1200);
        const real = await measure(page);
        await page.screenshot({ path: `${OUT}/${name}-${size}-2.png` });
        report[`${name}-${size}`] = { skeleton, real };
        console.log(`${name} ${size}\n  skeleton ${JSON.stringify(skeleton.slice(0, 8))}\n  real     ${JSON.stringify(real.slice(0, 8))}`);
      } catch (e: any) { console.log(`${name} ${size} FAILED ${e.message.split('\n')[0]}`); }
    }
    await context.close();
  }
  await slow(0); await mongoose.disconnect();
  writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
});
