import { isSafeUrl } from '@/lib/emailService';
import { htmlToPlainText, mailFooter, renderTemplateString } from './text';

export { htmlToPlainText, renderTemplateString };

/**
 * Extracts {{variable}} names from subject + body strings.
 */
export function extractTemplateVariables(text: string): string[] {
  if (!text) return [];
  const matches = text.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*(?:\|[^}]*)?\}\}/g);
  const vars = new Set<string>();
  for (const m of matches) {
    if (m[1]) vars.add(m[1]);
  }
  return Array.from(vars);
}

/**
 * Builds the final email HTML with optional click tracking, open tracking pixel,
 * and the small print (postal address, unsubscribe link).
 */
export function prepareTrackedEmail(options: {
  html: string;
  baseUrl: string;
  trackingToken: string;
  stepNumber: number;
  trackOpens: boolean;
  trackClicks: boolean;
  includeUnsubscribe: boolean;
  /** Who writes and from where, for cold mail. */
  postalLine?: string;
}): { html: string; text: string; unsubscribeUrl: string } {
  const cleanBase = options.baseUrl.replace(/\/+$/, '');
  const unsubscribeUrl = `${cleanBase}/api/outreach/unsubscribe/${encodeURIComponent(options.trackingToken)}`;
  let finalHtml = options.html || '';

  // 1. Wrap http/https links for click tracking
  if (options.trackClicks && cleanBase) {
    finalHtml = finalHtml.replace(
      /<a([^>]*?)href=["'](https?:\/\/[^"']+)["']([^>]*?)>/gi,
      (fullMatch, before: string, url: string, after: string) => {
        if (!isSafeUrl(url) || url.includes('/api/outreach/unsubscribe/')) {
          return fullMatch;
        }
        const trackedUrl = `${cleanBase}/api/outreach/track/click/${encodeURIComponent(
          options.trackingToken
        )}?step=${options.stepNumber}&url=${encodeURIComponent(url)}`;
        return `<a${before}href="${trackedUrl}"${after}>`;
      }
    );
  }

  // 2. Add the small print
  finalHtml += mailFooter({ postalLine: options.postalLine, unsubscribeUrl: options.includeUnsubscribe && cleanBase ? unsubscribeUrl : undefined });

  // 3. Inject 1x1 open tracking pixel
  if (options.trackOpens && cleanBase) {
    const pixelUrl = `${cleanBase}/api/outreach/track/open/${encodeURIComponent(
      options.trackingToken
    )}?step=${options.stepNumber}`;
    finalHtml += `<img src="${pixelUrl}" width="1" height="1" alt="" style="display:none;width:1px;height:1px;border:0;" />`;
  }

  const smallPrint = [options.postalLine, options.includeUnsubscribe && `Unsubscribe: ${unsubscribeUrl}`].filter(Boolean);
  const text = htmlToPlainText(options.html) + (smallPrint.length ? `\n\n---\n${smallPrint.join('\n')}` : '');

  return { html: finalHtml, text, unsubscribeUrl };
}
