'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Sidebar from '@/components/layout/Sidebar';
import Topbar from '@/components/layout/Topbar';
import AppleDock from '@/components/layout/AppleDock';
import { AppearanceProvider, useAppearance } from '@/components/layout/AppearanceContext';
import { UserProvider } from '@/components/layout/UserContext';
import { ConfirmDialogProvider } from '@/components/layout/ConfirmDialogProvider';
import { getCurrentUser, logoutUser } from '@/app/actions/authActions';
import GlobalModalScrollLock from '@/components/layout/GlobalModalScrollLock';

import { SCREEN_WINDOW } from '@/lib/workTimer/screen';
import { motion } from 'framer-motion';

const isSignInPage = (pathname: string) =>
  ['/', '/login', '/register', '/forgot-password'].includes(pathname) || pathname.startsWith('/reset-password');

export default function AppLayoutWrapper({ children, initialUser }: { children: React.ReactNode, initialUser?: any }) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage = 
    pathname === '/' ||
    pathname === '/login' || 
    pathname === '/register' || 
    pathname === '/forgot-password' || 
    pathname.startsWith('/reset-password') ||
    pathname === '/proposal' ||
    pathname.startsWith('/proposal/') ||
    (pathname.startsWith('/requirements/') && !pathname.startsWith('/requirements/create') && !pathname.includes('/edit')) ||
    pathname.startsWith('/requirement/') ||
    (pathname.startsWith('/seo/') && !pathname.startsWith('/seo/create') && !pathname.includes('/manage') && !pathname.includes('/edit'));

  React.useEffect(() => {
    // If not auth page and initialUser is null (session invalid in DB),
    // force clear the cookie so middleware catches it properly.
    // Right after signing in, though, the layout can still be the one of the login page, which
    // has no user. So ask the server first, otherwise a fresh session is ended at once.
    if (isAuthPage || initialUser) return;
    void getCurrentUser().then(async (res) => {
      if (res.success) return router.refresh();
      await logoutUser();
      // Full page load on purpose, so no stale client state survives the logout.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = '/login';
    });
  }, [isAuthPage, initialUser, router]);

  // Before sign-in the ERP already looks like itself, only without the menu.
  if (isSignInPage(pathname)) {
    return (
      <UserProvider initialUser={initialUser}>
        <main>{children}</main>
      </UserProvider>
    );
  }

  if (isAuthPage) {
    return (
      <UserProvider initialUser={initialUser}>
        <GlobalModalScrollLock />
        {/* Ambient light behind client-facing pages */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <div className="absolute left-1/2 top-[-15%] h-[55vw] max-w-[1200px] w-[90vw] -translate-x-1/2 rounded-full bg-gradient-to-b from-[#6324FC]/15 via-[#8B5CF6]/5 to-transparent blur-[160px]" />
          <div className="absolute right-[-5%] top-[-5%] h-[40vw] max-w-[600px] w-[45vw] rounded-full bg-[#00E5FF]/[0.035] blur-[140px]" />
          <div className="absolute bottom-[-10%] left-[-10%] h-[40vw] max-w-[500px] w-[40vw] rounded-full bg-[#10B981]/[0.025] blur-[150px]" />
        </div>
        <main className="public-page min-h-screen bg-slate-50 dark:bg-[#0A0A0B]">{children}</main>
      </UserProvider>
    );
  }

  return (
    <AppearanceProvider>
      <UserProvider initialUser={initialUser}>
        <ConfirmDialogProvider>
            <GlobalModalScrollLock />
            {pathname === SCREEN_WINDOW ? <main>{children}</main> : <AppContent initialUser={initialUser}>{children}</AppContent>}
        </ConfirmDialogProvider>
      </UserProvider>
    </AppearanceProvider>
  );
}

function AppContent({ children }: { children: React.ReactNode, initialUser?: any }) {
  const { sidebarLayout, mounted } = useAppearance();
  const isDock = mounted && sidebarLayout === 'dock';
  const isWide = mounted && sidebarLayout === 'expanded';
  const pathname = usePathname();
  
  // Keep lead-gen as a unified layout boundary so sub-tab route changes don't re-trigger full page entrance animation
  const routeAnimationKey = pathname.startsWith('/lead-gen') ? '/lead-gen' : pathname;
  
  return (
    <>
      <Sidebar />
      <Topbar />
      <main className={`relative pt-[88px] pb-44 px-3 sm:px-5 lg:pb-24 ${
        isDock ? 'lg:px-6' : isWide ? 'lg:pl-[260px]' : 'lg:pl-[104px]'
      }`}>
        <motion.div
          key={routeAnimationKey}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="w-full"
        >
          {children}
        </motion.div>
      </main>
      {isDock && <div className="hidden lg:block"><AppleDock /></div>}
    </>
  );
}
