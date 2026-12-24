'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { SCREEN_WINDOW } from '@/lib/workTimer/screen';

/** The small screenshot window shows nothing but itself. */
export default function NotInScreenWindow({ children }: { children: React.ReactNode }) {
  return usePathname() === SCREEN_WINDOW ? null : <>{children}</>;
}
