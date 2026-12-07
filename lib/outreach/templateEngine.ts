import { isSafeUrl } from '@/lib/emailService';

/**
 * Extracts {{variable}} names from subject + body strings.
 */
export function extractTemplateVariables(text: string): string[] {
  if (!text) return [];
  const matches = text.matchAll(/\{\{\s*([a-zA-Z0-9_]+)(?:\|[^}]*)?\s*\}\}/g);
  const vars = new Set<string>();
  for (const m of matches) {
    if (m[1]) vars.add(m[1]);
  }
  return Array.from(vars);
}

/**
 * Interpolates {{variable}} and {{variable|fallback}} placeholders safely.
 */
export function renderTemplateString(
  template: string,
  variables: Record<string, string | number | undefined | null>
): string {
  if (!template) return '';
  return template.replace(
    /\{\{\s*([a-zA-Z0-9_]+)(?:\|([^}]*))?\s*\}\}/g,
    (_match, key: string, fallback?: string) => {
      const val = variables[key];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
      return fallback !== undefined ? fallback.trim() : '';
    }
  );
}

/**
 * Converts HTML into a clean plain-text fallback for better deliverability.
 */
export function htmlToPlainText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Builds the final email HTML with optional click tracking, open tracking pixel,
 * and unsubscribe footer.
 */
export function prepareTrackedEmail(options: {
  html: string;
  baseUrl: string;
  trackingToken: string;
  stepNumber: number;
  trackOpens: boolean;
  trackClicks: boolean;
  includeUnsubscribe: boolean;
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

  // 2. Append subtle unsubscribe footer if enabled
  if (options.includeUnsubscribe && cleanBase) {
    finalHtml += `<div style="margin-top:28px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:11px;color:#6b7280;font-family:Arial,sans-serif;">If you'd prefer not to receive further emails, you can <a href="${unsubscribeUrl}" style="color:#6b7280;text-decoration:underline;">unsubscribe here</a>.</div>`;
  }

  // 3. Inject 1x1 open tracking pixel
  if (options.trackOpens && cleanBase) {
    const pixelUrl = `${cleanBase}/api/outreach/track/open/${encodeURIComponent(
      options.trackingToken
    )}?step=${options.stepNumber}`;
    finalHtml += `<img src="${pixelUrl}" width="1" height="1" alt="" style="display:none;width:1px;height:1px;border:0;" />`;
  }

  const text = htmlToPlainText(options.html) +
    (options.includeUnsubscribe ? `\n\n---\nUnsubscribe: ${unsubscribeUrl}` : '');

  return { html: finalHtml, text, unsubscribeUrl };
}
