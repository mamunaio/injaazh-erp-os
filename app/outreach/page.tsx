import React from 'react';
import { getOutreachWorkspaceData } from '@/app/actions/outreachActions';
import { canSee } from '@/lib/access';
import { getAuthUser } from '@/lib/auth';
import { listMailbox } from '@/lib/outreach/mailbox';
import OutreachHubClient from './OutreachHubClient';

export const dynamic = 'force-dynamic';

export default async function OutreachPage() {
  const [initialRes, user] = await Promise.all([getOutreachWorkspaceData(), getAuthUser()]);
  // The mails themselves are only for those who have Outreach in their menu.
  const firstMail =
    initialRes.success && user && canSee(user.role, '/outreach')
      ? await listMailbox(user.id).catch((err) => {
          console.error('[Outreach mailbox] First list failed:', err);
          return null;
        })
      : null;
  const initialData = initialRes.success && initialRes.data
    ? initialRes.data
    : {
        senders: [],
        templates: [],
        campaigns: [],
        recentEvents: [],
        chartData: [],
        totals: {
          totalRecipients: 0,
          sent: 0,
          watched: 0,
          opened: 0,
          clicked: 0,
          replied: 0,
          bounced: 0,
          unsubscribed: 0,
        },
      };

  return <OutreachHubClient initialData={initialData} firstMail={firstMail} />;
}
