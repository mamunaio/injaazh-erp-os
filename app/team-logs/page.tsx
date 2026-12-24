import { PageHeader } from '@/components/ui/page';
import React from 'react';
import TeamLogsClient from './TeamLogsClient';
import { getCurrentUser } from '@/app/actions/authActions';
import { redirect } from 'next/navigation';

export default async function TeamLogsPage() {
  const authRes = await getCurrentUser();
  if (!authRes.success || !authRes.data) {
    redirect('/login');
  }
  const user = authRes.data;
  if (user.role !== 'owner') redirect('/timesheets');

  // Pass user info (role, etc.) to the client component so we know if they can edit
  const serializedUser = JSON.parse(JSON.stringify(user));

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5">
      <PageHeader title="Team logs" note="Who worked, when, and for how long" />
      <TeamLogsClient currentUser={serializedUser} />
    </div>
  );
}
