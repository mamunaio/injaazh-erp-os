import nodemailer from 'nodemailer';
import crypto from 'crypto';
import { decrypt } from '@/lib/encryption';
import { IOutreachSender } from '@/models/outreach';
import { isBadAddress, isTransientHttpStatus, isTransientSmtpError, senderProblemOf } from './retryPolicy';

export interface DispatchEmailPayload {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
  inReplyTo?: string;
  references?: string[];
  unsubscribeUrl?: string;
}

export interface DispatchEmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
  isBounce?: boolean;
  /** Temporary failure that is worth retrying later. */
  isTransient?: boolean;
  /** The account can't send, whoever the mail is for: over its limit, or refused by its mail server. */
  senderProblem?: 'limit' | 'account';
}

/** Lets a mail program unsubscribe with its own button. Without the second line it only opens the page. */
const unsubscribeHeaders = (url?: string): Record<string, string> =>
  url ? { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {};

const keyRefused = (status: number) => (status === 401 || status === 403 ? ('account' as const) : undefined);

function generateMessageId(senderEmail: string): string {
  const domain = senderEmail.split('@')[1] || 'injaazh.local';
  const rand = crypto.randomBytes(10).toString('hex');
  return `<${Date.now().toString(36)}.${rand}@${domain}>`;
}

/**
 * Dispatches an email using either SMTP (Nodemailer) or HTTP API
 * (Resend / Brevo / SendGrid) based on the OutreachSender configuration.
 */
export async function dispatchOutreachEmail(
  sender: IOutreachSender,
  payload: DispatchEmailPayload
): Promise<DispatchEmailResult> {
  const fromFormatted = sender.fromName
    ? `"${sender.fromName.replace(/"/g, '')}" <${sender.email}>`
    : sender.email;
  const customMessageId = generateMessageId(sender.email);

  try {
    if (sender.providerType === 'smtp') {
      const smtpPass = decrypt(sender.smtpPass || '');
      const smtpUser = sender.smtpUser || sender.email;
      const port = Number(sender.smtpPort || 587);
      const secure = sender.smtpSecure ?? port === 465;

      if (!sender.smtpHost || !smtpUser || !smtpPass) {
        return { success: false, error: 'Incomplete SMTP credentials on sender.', senderProblem: 'account' };
      }

      const transporter = nodemailer.createTransport({
        host: sender.smtpHost,
        port,
        secure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 20000,
      });

      const info = await transporter.sendMail({
        from: fromFormatted,
        to: payload.toName ? `"${payload.toName.replace(/"/g, '')}" <${payload.to}>` : payload.to,
        // Only when it says something new, as in an ordinary mail program.
        replyTo: sender.replyTo && sender.replyTo !== sender.email ? sender.replyTo : undefined,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        messageId: customMessageId,
        inReplyTo: payload.inReplyTo,
        references: payload.references,
        headers: unsubscribeHeaders(payload.unsubscribeUrl),
      });

      return {
        success: true,
        messageId: info.messageId || customMessageId,
      };
    }

    // ---- HTTP API PROVIDERS ----
    const apiKey = decrypt(sender.apiKey || '');
    if (!apiKey) {
      return { success: false, error: `Missing API key for ${sender.providerType} sender.`, senderProblem: 'account' };
    }

    if (sender.providerType === 'resend') {
      const headers = unsubscribeHeaders(payload.unsubscribeUrl);
      if (payload.inReplyTo) headers['In-Reply-To'] = payload.inReplyTo;
      if (payload.references?.length) headers['References'] = payload.references.join(' ');

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromFormatted,
          to: [payload.to],
          reply_to: sender.replyTo || sender.email,
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
          headers,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          error: data?.message || data?.error || `Resend API error (${res.status})`,
          isTransient: isTransientHttpStatus(res.status),
          senderProblem: keyRefused(res.status),
        };
      }
      return { success: true, messageId: data?.id || customMessageId };
    }

    if (sender.providerType === 'brevo') {
      const headers = unsubscribeHeaders(payload.unsubscribeUrl);
      if (payload.inReplyTo) headers['In-Reply-To'] = payload.inReplyTo;
      if (payload.references?.length) headers['References'] = payload.references.join(' ');

      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: sender.fromName || sender.name, email: sender.email },
          to: [{ email: payload.to, ...(payload.toName ? { name: payload.toName } : {}) }],
          replyTo: { email: sender.replyTo || sender.email },
          subject: payload.subject,
          htmlContent: payload.html,
          textContent: payload.text,
          ...(Object.keys(headers).length ? { headers } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          error: data?.message || `Brevo API error (${res.status})`,
          isTransient: isTransientHttpStatus(res.status),
          senderProblem: keyRefused(res.status),
        };
      }
      return { success: true, messageId: data?.messageId || customMessageId };
    }

    if (sender.providerType === 'sendgrid') {
      const headers = unsubscribeHeaders(payload.unsubscribeUrl);
      if (payload.inReplyTo) headers['In-Reply-To'] = payload.inReplyTo;
      if (payload.references?.length) headers['References'] = payload.references.join(' ');

      const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [
            {
              to: [{ email: payload.to, ...(payload.toName ? { name: payload.toName } : {}) }],
            },
          ],
          from: { email: sender.email, name: sender.fromName || sender.name },
          reply_to: { email: sender.replyTo || sender.email },
          subject: payload.subject,
          content: [
            { type: 'text/plain', value: payload.text },
            { type: 'text/html', value: payload.html },
          ],
          ...(Object.keys(headers).length ? { headers } : {}),
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          success: false,
          error: errText || `SendGrid API error (${res.status})`,
          isTransient: isTransientHttpStatus(res.status),
          senderProblem: keyRefused(res.status),
        };
      }
      const sgMessageId = res.headers.get('x-message-id') || customMessageId;
      return { success: true, messageId: sgMessageId };
    }

    return { success: false, error: `Unsupported provider type: ${sender.providerType}` };
  } catch (err: any) {
    const msg = err?.message || 'Unknown email dispatch error';
    const isBounce = isBadAddress(err);
    const senderProblem = senderProblemOf(err);
    return { success: false, error: msg, isBounce, senderProblem, isTransient: !isBounce && isTransientSmtpError(err) };
  }
}

/**
 * Verifies SMTP handshake connectivity without sending an email.
 */
export async function verifySmtpConnection(sender: IOutreachSender): Promise<{
  success: boolean;
  error?: string;
}> {
  if (sender.providerType !== 'smtp') {
    const apiKey = decrypt(sender.apiKey || '');
    if (!apiKey) return { success: false, error: 'API key is missing.' };
    return { success: true };
  }

  try {
    const smtpPass = decrypt(sender.smtpPass || '');
    const smtpUser = sender.smtpUser || sender.email;
    const port = Number(sender.smtpPort || 587);
    const secure = sender.smtpSecure ?? port === 465;

    const transporter = nodemailer.createTransport({
      host: sender.smtpHost,
      port,
      secure,
      auth: { user: smtpUser, pass: smtpPass },
      connectionTimeout: 12000,
      greetingTimeout: 12000,
    });

    await transporter.verify();
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'SMTP connection failed' };
  }
}
