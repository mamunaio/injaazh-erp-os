'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import FindLeadsView from '@/components/leadGen/finder/FindLeadsView';
import { useUser } from '@/components/layout/UserContext';
import { LeadGenSkeleton } from '@/components/skeletons/PageSkeleton';
import { useLeadGen } from '../LeadGenContext';

function FindLeads() {
  const { user } = useUser();
  const { fetchState } = useLeadGen();
  const wanted = useSearchParams().get('search') || '';
  return <FindLeadsView key={wanted} wanted={wanted} readOnly={user?.role === 'viewer'} onAdded={() => void fetchState(true)} />;
}

export default function FindLeadsPage() {
  return (
    <Suspense fallback={<LeadGenSkeleton />}>
      <FindLeads />
    </Suspense>
  );
}
