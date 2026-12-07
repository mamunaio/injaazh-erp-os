import React from 'react';
import { getOutreachWorkspaceData } from '@/app/actions/outreachActions';
import OutreachHubClient from './OutreachHubClient';

export const dynamic = 'force-dynamic';

export default async function OutreachPage() {
  const initialRes = await getOutreachWorkspaceData();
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
          opened: 0,
          clicked: 0,
          replied: 0,
          bounced: 0,
          unsubscribed: 0,
        },
      };

  return <OutreachHubClient initialData={initialData} />;
}
