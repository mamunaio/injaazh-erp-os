'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import FindLeadsView from '@/components/leadGen/finder/FindLeadsView';
import { useUser } from '@/components/layout/UserContext';
import PageSkeleton from '@/components/skeletons/PageSkeleton';

function FindLeads() {
  const { user } = useUser();
  const wanted = useSearchParams().get('search') || '';
  return <FindLeadsView key={wanted} wanted={wanted} readOnly={user?.role === 'viewer'} />;
}

export default function FindLeadsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FindLeads />
    </Suspense>
  );
}
