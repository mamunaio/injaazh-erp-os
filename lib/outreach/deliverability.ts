import dns from 'dns/promises';
import { isValidEmail } from '@/lib/emailService';

export interface DomainDeliverabilityReport {
  domain: string;
  score: number;
  mx: { valid: boolean; records: string[] };
  spf: { valid: boolean; record: string | null };
  dmarc: { valid: boolean; record: string | null; policy: string | null };
  dkim: { valid: boolean; matchedSelector: string | null };
  recommendations: string[];
  checkedAt: string;
}

const COMMON_DKIM_SELECTORS = [
  'default',
  'google',
  'selector1',
  'selector2',
  'resend',
  'hostingermail-a',
  'hostingermail-b',
  'mail',
  'dkim',
  'k1',
  's1',
  'brevo',
];

/**
 * Performs live DNS checks (MX, SPF, DMARC, DKIM) for a sender domain
 * and returns a 0-100 deliverability health score + Cloudflare-friendly tips.
 */
export async function checkDomainDeliverability(domainOrEmail: string): Promise<DomainDeliverabilityReport> {
  const domain = domainOrEmail.includes('@')
    ? domainOrEmail.split('@')[1].trim().toLowerCase()
    : domainOrEmail.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');

  const recommendations: string[] = [];
  let score = 0;

  // 1. MX Records
  let mxRecords: string[] = [];
  try {
    const mx = await dns.resolveMx(domain);
    mxRecords = mx
      .sort((a, b) => a.priority - b.priority)
      .map((r) => `${r.exchange} (prio ${r.priority})`);
  } catch {
    mxRecords = [];
  }
  const mxValid = mxRecords.length > 0;
  if (mxValid) {
    score += 25;
  } else {
    recommendations.push(`No MX records found for ${domain}. Add MX records in Cloudflare DNS so replies and bounces work.`);
  }

  // 2. SPF Record
  let spfRecord: string | null = null;
  try {
    const txtRecords = await dns.resolveTxt(domain);
    const flat = txtRecords.map((chunks) => chunks.join(''));
    spfRecord = flat.find((r) => r.toLowerCase().startsWith('v=spf1')) || null;
  } catch {
    spfRecord = null;
  }
  const spfValid = Boolean(spfRecord);
  if (spfValid) {
    score += 25;
  } else {
    recommendations.push(
      `Missing SPF TXT record on ${domain}. Add a TXT record (e.g. v=spf1 include:_spf.mail.hostinger.com ~all) in Cloudflare.`
    );
  }

  // 3. DMARC Record
  let dmarcRecord: string | null = null;
  let dmarcPolicy: string | null = null;
  try {
    const dmarcTxt = await dns.resolveTxt(`_dmarc.${domain}`);
    const flat = dmarcTxt.map((chunks) => chunks.join(''));
    dmarcRecord = flat.find((r) => r.toLowerCase().startsWith('v=dmarc1')) || null;
    if (dmarcRecord) {
      const pMatch = dmarcRecord.match(/p=([a-zA-Z]+)/i);
      dmarcPolicy = pMatch ? pMatch[1].toLowerCase() : null;
    }
  } catch {
    dmarcRecord = null;
  }
  const dmarcValid = Boolean(dmarcRecord);
  if (dmarcValid) {
    score += 25;
    if (dmarcPolicy === 'none') {
      recommendations.push(
        `DMARC policy is currently p=none (monitoring only). Consider upgrading to p=quarantine once SPF & DKIM pass consistently.`
      );
    }
  } else {
    recommendations.push(
      `Missing DMARC record at _dmarc.${domain}. Add TXT record: v=DMARC1; p=quarantine; rua=mailto:dmarc@${domain}`
    );
  }

  // 4. DKIM Record (probe common selectors in parallel)
  let matchedSelector: string | null = null;
  const dkimChecks = await Promise.all(
    COMMON_DKIM_SELECTORS.map(async (selector) => {
      try {
        const res = await dns.resolveTxt(`${selector}._domainkey.${domain}`);
        const flat = res.map((chunks) => chunks.join(''));
        if (flat.some((r) => r.toLowerCase().includes('v=dkim1') || r.toLowerCase().includes('p='))) {
          return selector;
        }
      } catch {
        // selector not found
      }
      return null;
    })
  );
  matchedSelector = dkimChecks.find((s) => s !== null) || null;
  const dkimValid = Boolean(matchedSelector);
  if (dkimValid) {
    score += 25;
  } else {
    recommendations.push(
      `Could not detect a standard DKIM selector on ${domain}. Enable DKIM in your email provider (Hostinger / Google Workspace / Resend) and publish the CNAME/TXT key in Cloudflare.`
    );
  }

  return {
    domain,
    score,
    mx: { valid: mxValid, records: mxRecords },
    spf: { valid: spfValid, record: spfRecord },
    dmarc: { valid: dmarcValid, record: dmarcRecord, policy: dmarcPolicy },
    dkim: { valid: dkimValid, matchedSelector },
    recommendations,
    checkedAt: new Date().toISOString(),
  };
}

export interface EmailVerificationResult {
  email: string;
  validSyntax: boolean;
  hasMx: boolean;
  status: 'valid' | 'invalid_syntax' | 'no_mx';
}

/**
 * Verifies a batch of emails via syntax validation + cached domain MX lookup.
 */
export async function verifyEmailsBatch(emails: string[]): Promise<EmailVerificationResult[]> {
  const domainMxCache = new Map<string, boolean>();
  const results: EmailVerificationResult[] = [];

  for (const raw of emails) {
    const email = raw.trim().toLowerCase();
    if (!isValidEmail(email)) {
      results.push({ email, validSyntax: false, hasMx: false, status: 'invalid_syntax' });
      continue;
    }

    const domain = email.split('@')[1];
    let hasMx = domainMxCache.get(domain);
    if (hasMx === undefined) {
      try {
        const mx = await dns.resolveMx(domain);
        hasMx = mx.length > 0;
      } catch {
        hasMx = false;
      }
      domainMxCache.set(domain, hasMx);
    }

    results.push({
      email,
      validSyntax: true,
      hasMx,
      status: hasMx ? 'valid' : 'no_mx',
    });
  }

  return results;
}
