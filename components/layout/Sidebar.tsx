'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { useAppearance } from './AppearanceContext';
import { useUser } from './UserContext';
import { isActivePath, navGroupsFor, type NavGroup } from './navigation';

/**
 * Main menu.
 * - Rail (default): five groups, a group with several pages opens them in a small panel.
 * - Wide: every page listed under its group.
 * - Phone: the same five groups in a bar at the bottom.
 * The "dock" layout replaces the desktop menu with AppleDock.
 *
 * Links in view fetch the skeleton of their page ahead (never its data), so it shows at once.
 */
export default function Sidebar() {
  const pathname = usePathname();
  const { sidebarLayout, mounted } = useAppearance();
  const { user } = useUser();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const railRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLElement>(null);

  const groups = navGroupsFor(user?.role);
  const layout = mounted ? sidebarLayout : 'collapsed';

  useEffect(() => {
    if (!openGroup) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!railRef.current?.contains(target) && !barRef.current?.contains(target)) setOpenGroup(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenGroup(null);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [openGroup]);

  const close = () => setOpenGroup(null);
  const groupActive = (g: NavGroup) => g.items.some((i) => isActivePath(i.href, pathname));

  const groupButton = (g: NavGroup, className: string) => {
    const Icon = g.icon;
    const active = groupActive(g);
    const look = `${className} ${active ? 'bg-white text-[#0c3b40]' : 'text-[#d9eeec] hover:bg-white/10'}`;
    if (g.items.length === 1) {
      return (
        <Link href={g.items[0].href} onClick={close} aria-current={active ? 'page' : undefined} className={look}>
          <Icon className="h-5 w-5" />
          {g.name}
        </Link>
      );
    }
    return (
      <button
        type="button"
        aria-expanded={openGroup === g.name}
        aria-haspopup="true"
        onClick={() => setOpenGroup(openGroup === g.name ? null : g.name)}
        className={look}
      >
        <Icon className="h-5 w-5" />
        {g.name}
      </button>
    );
  };

  const pageLinks = (g: NavGroup) =>
    g.items.map((item) => {
      const Icon = item.icon;
      const active = isActivePath(item.href, pathname);
      return (
        <Link
          key={item.href}
          href={item.href}
         
          onClick={close}
          aria-current={active ? 'page' : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-xs font-semibold ${
            active ? 'bg-brand text-white' : 'text-primary hover:bg-surface-raised'
          }`}
        >
          <Icon className="h-4 w-4 shrink-0" />
          {item.name}
        </Link>
      );
    });

  return (
    <>
      {layout === 'collapsed' && (
        <nav ref={railRef} aria-label="Main" className="fixed inset-y-0 left-0 z-50 hidden w-[84px] flex-col items-center gap-1 bg-rail py-3.5 lg:flex print:hidden">
          <Link href="/dashboard" aria-label="Injaazh home" className="mb-3 block h-9 w-[30px] overflow-hidden">
            <Image src="/assets/logo.webp" alt="" width={112} height={36} unoptimized priority className="h-9 w-auto max-w-none object-cover object-left brightness-0 invert" />
          </Link>
          {groups.map((g) => (
            <div key={g.name} className={`relative ${g.name === 'Settings' ? 'mt-auto' : ''}`}>
              {groupButton(g, 'flex w-[72px] flex-col items-center gap-1 rounded-xl py-2.5 text-[13px] font-semibold')}
              {openGroup === g.name && (
                <div className="absolute left-[80px] top-0 w-60 rounded-2xl border border-line bg-surface p-2 shadow-xl">{pageLinks(g)}</div>
              )}
            </div>
          ))}
          <RailThemeButton />
        </nav>
      )}

      {layout === 'expanded' && (
        <nav aria-label="Main" className="custom-scrollbar fixed inset-y-0 left-0 z-50 hidden w-[240px] flex-col overflow-y-auto bg-rail px-3 py-4 lg:flex print:hidden">
          <Link href="/dashboard" aria-label="Injaazh home" className="mb-4 ml-3 block">
            <Image src="/assets/logo.webp" alt="" width={112} height={30} unoptimized priority className="h-7 w-auto brightness-0 invert" />
          </Link>
          {groups.map((g) => (
            <div key={g.name} className={g.name === 'Settings' ? 'mt-auto pt-3' : 'mb-2'}>
              {g.items.length > 1 && <p className="px-3 pb-1 pt-2 text-[13px] text-[#a9cccb]">{g.name}</p>}
              {g.items.map((item) => {
                const Icon = item.icon;
                const active = isActivePath(item.href, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                   
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-xl px-3 text-xs font-semibold ${
                      active ? 'bg-white text-[#0c3b40]' : 'text-[#d9eeec] hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.name}
                  </Link>
                );
              })}
            </div>
          ))}
          <RailThemeButton wide />
        </nav>
      )}

      <nav
        ref={barRef}
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-50 flex justify-around gap-1 bg-rail px-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] pt-1.5 lg:hidden print:hidden"
      >
        {groups.map((g) => (
          <div key={g.name} className="flex-1">
            {groupButton(g, 'flex w-full flex-col items-center gap-0.5 rounded-xl py-2 text-[13px] font-semibold')}
            {openGroup === g.name && (
              <div className="absolute inset-x-2 bottom-full mb-2 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface p-2 shadow-xl">{pageLinks(g)}</div>
            )}
          </div>
        ))}
      </nav>
    </>
  );
}

function RailThemeButton({ wide = false }: { wide?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const { mounted } = useAppearance();
  const dark = mounted && resolvedTheme === 'dark';
  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      className={`rounded-xl text-[#d9eeec] hover:bg-white/10 ${
        wide
          ? 'mt-1 flex min-h-10 items-center gap-3 px-3 text-xs font-semibold'
          : 'flex w-[72px] flex-col items-center gap-1 py-2.5 text-[13px] font-semibold'
      }`}
    >
      <Icon className={wide ? 'h-4 w-4' : 'h-5 w-5'} />
      {dark ? 'Light' : 'Dark'}
    </button>
  );
}
