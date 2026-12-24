'use client';

import React from 'react';
import DeliveryCalendarView from '@/components/leadGen/DeliveryCalendarView';
import { useLeadGen } from '../LeadGenContext';
import { LeadGenSkeleton } from '@/components/skeletons/PageSkeleton';

export default function DeliverySopsSubPage() {
  const { data, handleAddDeliveryItem, handleUpdateDeliveryItem, handleDeleteDeliveryItem } = useLeadGen();

  if (!data) {
    return <LeadGenSkeleton />;
  }

  return (
    <DeliveryCalendarView
      items={data.deliveryCalendar || []}
      clients={data.clients || []}
      onAddItem={handleAddDeliveryItem}
      onUpdateItem={handleUpdateDeliveryItem}
      onDeleteItem={handleDeleteDeliveryItem}
    />
  );
}
