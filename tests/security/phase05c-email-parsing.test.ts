/**
 * Phase 05C: Incoming email parsing with the patched domutils
 *
 * package.json forces domutils 4.1.2+ under htmlparser2, because the 3.x line that
 * mailparser's dependencies ask for has high severity advisories and no patched release.
 * mailparser does not officially support that combination, so these tests pin down the
 * parts of its output that lib/outreach/imapSync.ts relies on.
 *
 * Verifies:
 * 1. Reply headers: sender, subject, In-Reply-To and References.
 * 2. HTML-only mail is converted to text, including tables, lists, links and entities.
 * 3. The failed address in an HTML-only bounce can still be found in the text.
 * 4. Multipart, encoded and malformed HTML mail still parses.
 * 5. Every installed copy of domutils is a patched version.
 *
 * Run via: npx tsx tests/security/phase05c-email-parsing.test.ts
 */

import fs from 'fs';
import path from 'path';
import { simpleParser } from 'mailparser';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\nPhase 05C: Incoming Email Parsing\n');
    for (const t of this.tests) {
      try {
        await t.fn();
        console.log(`  ✅ PASS: ${t.name}`);
        this.passed++;
      } catch (error: any) {
        console.error(`  ❌ FAIL: ${t.name}`);
        console.error(`     Error: ${error.message}\n`);
        this.failed++;
      }
    }
    console.log(`\nResults: ${this.passed} passed, ${this.failed} failed out of ${this.tests.length} tests.\n`);
    if (this.failed > 0) process.exit(1);
  }
}

function assertEqual(actual: unknown, expected: unknown, message: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${message}\n       expected: ${e}\n       actual:   ${a}`);
}

function mail(headers: string[], body: string) {
  return [...headers, 'MIME-Version: 1.0', ...body.split('\n')].join('\r\n');
}

const HTML = 'Content-Type: text/html; charset=utf-8';
// Same pattern imapSync.ts uses to pull the failed address out of a bounce.
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const runner = new TestRunner();

runner.test('1.1: reply headers are read from an HTML reply', async () => {
  const parsed = await simpleParser(
    mail(
      [
        'From: "Client Person" <Client@Example.test>',
        'To: sales@example.test',
        'Subject: Re: =?UTF-8?B?4Kaq4KeN4Kaw4Ka44KeN4Kak4Ka+4Kas?=',
        'Message-ID: <reply-1@example.test>',
        'In-Reply-To: <sent-2@example.test>',
        'References: <sent-1@example.test> <sent-2@example.test>',
        HTML,
      ],
      '\n<div>Sounds good</div>'
    )
  );
  assertEqual(parsed.from?.value?.[0]?.address?.toLowerCase(), 'client@example.test', 'sender');
  assertEqual(parsed.subject, 'Re: প্রস্তাব', 'subject');
  assertEqual(parsed.inReplyTo, '<sent-2@example.test>', 'In-Reply-To');
  assertEqual(parsed.references, ['<sent-1@example.test>', '<sent-2@example.test>'], 'References');
  assertEqual(parsed.text?.trim(), 'Sounds good', 'text');
});

runner.test('2.1: HTML structure is converted to text', async () => {
  const parsed = await simpleParser(
    mail(
      ['From: a@example.test', 'Subject: s', HTML],
      '\n<html><head><style>p{color:red}</style></head><body><p>Tom &amp; Jerry &lt;3</p>' +
        '<ul><li>one</li><li>two</li></ul><a href="https://example.test/x">open</a></body></html>'
    )
  );
  const text = parsed.text || '';
  for (const part of ['Tom & Jerry <3', '* one', '* two', 'open [https://example.test/x]']) {
    if (!text.includes(part)) throw new Error(`text is missing ${JSON.stringify(part)}: ${JSON.stringify(text)}`);
  }
  if (text.includes('color:red')) throw new Error('style content leaked into the text');
});

runner.test('3.1: the failed address is found in an HTML-only bounce', async () => {
  const parsed = await simpleParser(
    mail(
      ['From: MAILER-DAEMON@mx.example.test', 'Subject: Undelivered Mail Returned to Sender', HTML],
      '\n<table><tr><td><b>Delivery failed</b></td></tr><tr><td>Recipient: ' +
        '<a href="mailto:lost@client.test">lost@client.test</a></td></tr></table>'
    )
  );
  const found: string[] = (parsed.text || '').match(EMAIL_REGEX) || [];
  if (!found.includes('lost@client.test')) throw new Error(`address not found in ${JSON.stringify(parsed.text)}`);
});

runner.test('4.1: multipart mail keeps its plain text part', async () => {
  const parsed = await simpleParser(
    mail(
      ['From: a@example.test', 'Subject: s', 'Content-Type: multipart/alternative; boundary="b1"'],
      '\n--b1\nContent-Type: text/plain; charset=utf-8\n\nplain version\n--b1\n' +
        `${HTML}\nContent-Transfer-Encoding: quoted-printable\n\n<p>html=20version</p>\n--b1--\n`
    )
  );
  assertEqual(parsed.text?.trim(), 'plain version', 'text');
  if (!String(parsed.html).includes('html version')) throw new Error('html part was not decoded');
});

runner.test('4.2: malformed HTML does not throw', async () => {
  const parsed = await simpleParser(
    mail(['From: a@example.test', 'Subject: s', HTML], '\n<div><p>first<div>second</p><b>third</div></table>&bogus;')
  );
  for (const part of ['first', 'second', 'third']) {
    if (!parsed.text?.includes(part)) throw new Error(`text is missing "${part}"`);
  }
});

runner.test('5.1: every installed domutils is 4.1.0 or later', () => {
  const lock = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../package-lock.json'), 'utf8'));
  const versions = Object.entries<any>(lock.packages)
    .filter(([name]) => name.endsWith('node_modules/domutils'))
    .map(([, pkg]) => String(pkg.version));
  if (versions.length === 0) throw new Error('domutils is no longer installed: remove the override and this check');
  for (const v of versions) {
    const [major, minor] = v.split('.').map(Number);
    if (major < 4 || (major === 4 && minor < 1)) throw new Error(`vulnerable domutils ${v} in package-lock.json`);
  }
});

runner.run();
