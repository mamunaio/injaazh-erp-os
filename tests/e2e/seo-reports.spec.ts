import { mkdirSync, readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { E2E_MAIL, E2E_SEO, STORAGE } from './fixtures';
import { SAMPLE_TRACKER } from './xlsx-file';

const MANAGE = `/seo/${E2E_SEO.slug}/manage?tab=reports`;
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const sent = async (): Promise<{ to: string; raw: string }[]> => (await fetch(`${E2E_MAIL.web}/sent`)).json();
const card = (page: Page, title: string) => page.getByRole('listitem').filter({ hasText: title });

/** Pictures for a person to look at: PICTURES=folder npm run test:e2e -- seo-reports */
const picture = async (page: Page, name: string, fullPage = true) => {
  if (!process.env.PICTURES) return;
  mkdirSync(process.env.PICTURES, { recursive: true });
  await page.screenshot({ path: `${process.env.PICTURES}/${name}.png`, fullPage });
};

test.describe('SEO reports (editor)', () => {
  // One story: each test goes on with the report of the one before.
  test.describe.configure({ mode: 'serial' });
  test.use({ storageState: STORAGE.editor });
  let clientLink = '';

  test('a tracker file becomes a draft that only the ERP can see', async ({ page, browser }) => {
    await page.goto(MANAGE);
    await expect(card(page, 'Sprint 01')).toContainText('not shown to the client');
    await page.getByRole('button', { name: 'New report' }).first().click();
    const window = page.getByRole('dialog', { name: 'New report' });

    await window.getByLabel('Tracker or finished report').setInputFiles({ name: 'notes.xlsx', mimeType: XLSX, buffer: Buffer.from('no spreadsheet') });
    await window.getByRole('button', { name: /Make a draft/ }).click();
    await expect(window.getByRole('alert')).toContainText('could not be read as an Excel file');

    await window.getByLabel('Tracker or finished report').setInputFiles({ name: 'tracker.xlsx', mimeType: XLSX, buffer: SAMPLE_TRACKER });
    await window.getByRole('button', { name: /Make a draft/ }).click();
    await expect(page.getByText('Read 3 finished items, 1 in progress, 1 coming next and 2 questions.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish', exact: true }).last()).toBeDisabled();

    await page.getByLabel('Title').fill('December report');
    await page.getByLabel(/^Summary/).fill('Your website loads much faster on phones. Orders from Google have not grown yet.');
    const now: [number, string][] = [[0, '88'], [1, '2.1'], [2, '31']];
    for (const [i, value] of now) {
      await page.locator(`#n${i}-now`).fill(value);
      await page.locator(`#n${i}-nowWhen`).fill('Dec 25, 2025');
    }
    await page.getByLabel(/^Anything that makes them fair/).fill('- **Small numbers:** a few clicks either way change the result.');
    await picture(page, '1-editor', false);

    // A look at it before it goes out.
    const [preview] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Preview' }).first().click()]);
    await expect(preview.getByText('Preview. The client cannot see this draft.')).toBeVisible();
    await expect(preview.getByRole('heading', { name: 'December report' })).toBeVisible();

    // The same address tells a stranger nothing.
    const stranger = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const outside = await stranger.newPage();
    await outside.goto(preview.url());
    await expect(outside.getByRole('heading', { name: 'This link does not open a report' })).toBeVisible();
    await expect(outside.locator('body')).not.toContainText(/December report|Ana|Sample Bakery/);
    await stranger.close();
    await preview.close();
  });

  test('published, it goes out by email in the words of the sender', async ({ page }) => {
    await fetch(`${E2E_MAIL.web}/reset`, { method: 'POST' });
    await page.goto(MANAGE);
    await card(page, 'December report').getByRole('button', { name: 'Check and publish' }).click();
    await page.getByRole('button', { name: 'Publish', exact: true }).last().click();

    const window = page.getByRole('dialog', { name: 'Send to Ana Sample' });
    await expect(window.getByLabel('To', { exact: true })).toHaveValue(E2E_SEO.clientEmail);
    await expect(window.getByLabel('Message')).toHaveValue(/^Hi Ana,[\s\S]*2 questions[\s\S]*E2E Editor\nInjaazh Global$/);
    await expect(window.getByText('It goes out from reports@e2e-studio.test')).toBeVisible();
    await picture(page, '3-send-email', false);
    expect(await sent()).toHaveLength(0);

    await window.getByRole('button', { name: 'Send email' }).click();
    await expect(window).toBeHidden();
    await expect(card(page, 'December report')).toContainText(`Emailed to ${E2E_SEO.clientEmail}`);
    await expect(card(page, 'December report')).toContainText('Not opened yet');

    const mails = await sent();
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toContain(E2E_SEO.clientEmail);
    const words = mails[0].raw.replace(/=\r?\n/g, '').replace(/=3D/g, '=');
    clientLink = words.match(/Open the report: (\S+)/)![1];
    expect(new URL(clientLink).pathname).toMatch(/^\/seo\/sample-bakery\/[a-f0-9]{32}$/);
  });

  test('the client reads only this report, answers, and nobody signed for them', async ({ browser }) => {
    const client = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 1200, height: 900 } });
    const page = await client.newPage();
    const { pathname, search } = new URL(clientLink);
    await page.goto(pathname + search);

    await expect(page.getByRole('heading', { level: 1, name: 'December report' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What has improved' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What has not improved yet' })).toBeVisible();
    await expect(page.getByRole('row', { name: /Clicks from Google search/ })).toContainText('Not better yet');
    await expect(page.getByRole('link', { name: 'See the page' })).toHaveAttribute('href', 'https://bakery.example.test/');
    await expect(page.locator('body')).not.toContainText(/Internal|Sprint|Accepted|Sign-off|Verified|ana@/i);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await picture(page, '2-client-page');

    const box = page.getByRole('listitem').filter({ hasText: 'Opening hours' });
    await box.getByLabel('Your answer').fill('Yes, from 9 to 2.\nNot in July.');
    await box.getByRole('button', { name: 'Send answer' }).click();
    await expect(box.getByText('Your answer is with us')).toBeVisible();
    await page.reload();
    await expect(box.getByText('Yes, from 9 to 2.')).toBeVisible();

    const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
    expect(pdf.suggestedFilename()).toMatch(/^Ana_Sample_REP-\d{4}-\d{2}\.pdf$/);
    if (process.env.PICTURES) await pdf.saveAs(`${process.env.PICTURES}/client-page.pdf`);
    // Real text on US Letter pages, with addresses to press, broken into the same pages as Print.
    const saved = readFileSync(await pdf.path()).toString('latin1');
    expect(saved).toContain('/URI (https://bakery.example.test/)');
    expect(saved).toMatch(/\/MediaBox \[0 0 612\.? 792\.?\]/);
    expect(saved.length).toBeLessThan(300_000);
    const pagesIn = (file: string) => file.match(/\/Type\s*\/Page\b/g)?.length;
    expect(pagesIn((await page.pdf({ preferCSSPageSize: true })).toString('latin1'))).toBe(pagesIn(saved));

    // On paper nothing can be pressed: the address is written out, and the open question says how to answer.
    await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
    await expect(page.locator('article').first()).toBeHidden();
    const paper = page.locator('article:visible');
    await expect(paper).toHaveCount(1);
    await expect(paper.getByRole('link', { name: 'bakery.example.test' })).toBeVisible();
    await expect(paper).toContainText('To answer, reply to the message this report came with.');
    await expect(paper).toContainText('Yes, from 9 to 2.');
    await expect(paper.getByRole('button')).toHaveCount(0);
    await expect(paper).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await page.emulateMedia({ media: 'screen', colorScheme: 'light' });

    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await picture(page, '4-client-phone');
    await client.close();
  });

  test('the ERP shows the visit and the answer, and an edit keeps the answer', async ({ page }) => {
    await page.goto(MANAGE);
    const report = card(page, 'December report').first();
    await expect(report).toContainText('Opened once');
    await expect(report).toContainText('1 of 2 questions answered');
    await expect(report).toContainText('Yes, from 9 to 2.');
    await picture(page, '6-report-list', false);

    await report.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Title').fill('December report for the bakery');
    await page.getByRole('button', { name: 'Update client page' }).last().click();
    await expect(page.getByText("Saved. The client's page shows it now.")).toBeVisible();
    await page.goto(new URL(clientLink).pathname);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('December report for the bakery');
    await expect(page.locator('article').first().getByText('Yes, from 9 to 2.')).toBeVisible();
  });

  test('WhatsApp gets a ready message with the same link, and the ERP notes it only when told', async ({ page }) => {
    await page.goto(MANAGE);
    await card(page, 'December report').first().getByRole('button', { name: 'Send again' }).click();
    const window = page.getByRole('dialog', { name: 'Send to Ana Sample' });
    await window.getByRole('button', { name: 'WhatsApp' }).click();
    const message = await window.getByLabel('Message').inputValue();
    expect(message).toContain(new URL(clientLink).pathname);
    expect(message).toContain('one question');
    await expect(window.getByRole('link', { name: 'Open WhatsApp' })).toHaveAttribute('href', `https://wa.me/?text=${encodeURIComponent(message)}`);
    await picture(page, '5-send-whatsapp', false);
    await expect(window.getByText('Did it go out?')).toBeHidden();
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await window.getByRole('button', { name: 'Copy message' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(message);
    await window.getByRole('button', { name: 'Yes, I sent it' }).click();
    await expect(card(page, 'December report').first()).toContainText('Sent on WhatsApp');
  });

  test('a new link closes the old one, and a report taken down is gone for the client', async ({ page, browser }) => {
    await page.goto(MANAGE);
    await page.getByRole('button', { name: 'New link' }).click();
    await page.getByRole('button', { name: 'Make a new link' }).click();
    await expect(page.getByText('New link made.')).toBeVisible();
    const client = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const outside = await client.newPage();
    await outside.goto(new URL(clientLink).pathname);
    await expect(outside.getByRole('heading', { name: 'This link does not open a report' })).toBeVisible();

    const fresh = (await page.getByRole('link', { name: 'Client page' }).getAttribute('href'))!;
    await outside.goto(fresh);
    await expect(outside.getByRole('heading', { level: 1 })).toHaveText('December report for the bakery');
    await card(page, 'December report').first().getByRole('button', { name: /^Take .* off the client page$/ }).click();
    await page.getByRole('button', { name: 'Take it off', exact: true }).click();
    await expect(page.getByText('Taken off the client page.')).toBeVisible();
    await outside.reload();
    await expect(outside.getByRole('heading', { name: 'This link does not open a report' })).toBeVisible();
    await client.close();
  });
});

test.describe('SEO reports (viewer)', () => {
  test.use({ storageState: STORAGE.viewer });
  test('reads and previews, but cannot change or send', async ({ page }) => {
    await page.goto(MANAGE);
    await expect(card(page, 'December report').first().getByRole('link', { name: 'Preview' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Send|Edit|Check and publish|Delete .*)$/ })).toHaveCount(0);
  });
});
