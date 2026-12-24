'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { Briefcase, DollarSign, Flame } from 'lucide-react';
import ThemeToggle from '@/components/layout/ThemeToggle';
// Imported, not linked: files under /assets are only served after sign-in.
import logo from '@/public/assets/logo.webp';

/** What waits behind the sign-in, named and drawn as in the main menu. */
const AREAS = [
  { name: 'Sales', icon: Flame, what: 'Leads, outreach, clients and proposals' },
  { name: 'Work', icon: Briefcase, what: 'Projects, tasks and timesheets' },
  { name: 'Money', icon: DollarSign, what: 'Finance and expenses' },
];

/** The visitor's own clock, so it is only known in the browser. */
function useGreeting() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  if (!now) return { greeting: 'Welcome', day: '' };
  const hour = now.getHours();
  return {
    greeting: hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening',
    day: now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
  };
}

/** Frame of the pages before sign-in: the menu's green on one side, one form on the other. */
export default function AuthShell({ title, note, children, footer }: {
  title: string;
  note?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { greeting, day } = useGreeting();

  return (
    <div className="relative flex min-h-dvh flex-col bg-background lg:flex-row">
      <section aria-label="Injaazh ERP" className="relative flex flex-col overflow-hidden bg-rail px-5 pb-20 pt-5 text-white lg:w-[44%] lg:max-w-[680px] lg:justify-between lg:p-12">
        {/* The emblem of the logo, cut off by the edge. */}
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-28 hidden h-[460px] w-[383px] overflow-hidden opacity-[0.07] lg:block">
          <Image src={logo} alt="" unoptimized className="h-full w-auto max-w-none brightness-0 invert" />
        </span>

        <Image src={logo} alt="Injaazh" unoptimized priority className="relative h-8 w-auto self-start brightness-0 invert lg:h-9" />

        <div className="relative mt-7 lg:mt-0">
          <p className="min-h-[1.6em] text-xs font-semibold text-[#a9cccb]">{day}</p>
          <p className="text-xl font-extrabold leading-tight tracking-tight lg:text-4xl">{greeting}</p>
        </div>

        <ul className="relative hidden space-y-4 lg:block">
          {AREAS.map(({ name, icon: Icon, what }) => (
            <li key={name} className="flex items-center gap-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/10"><Icon className="h-5 w-5" /></span>
              <span className="text-xs leading-snug">
                <span className="block font-bold">{name}</span>
                <span className="text-[#a9cccb]">{what}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="absolute right-4 top-4 z-10 lg:right-6 lg:top-6"><ThemeToggle /></div>

      <div className="relative -mt-12 flex flex-1 flex-col items-center px-4 pb-8 lg:mt-0 lg:justify-center lg:px-8 lg:py-20">
        <div className="w-full max-w-[440px]">
          <div className="rounded-2xl border border-line bg-surface p-5 sm:p-8">
            <h1 className="text-lg font-extrabold leading-tight text-primary sm:text-xl">{title}</h1>
            {note && <p className="mt-1 text-xs text-secondary">{note}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <div className="mt-5 px-2 text-center text-xs text-secondary">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
