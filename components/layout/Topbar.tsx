'use client';

import { tellOtherTabs } from '@/lib/workTimer/client';
import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Search, Bell, ChevronDown, Settings, LogOut, CheckCircle2, DollarSign, Users, Sparkles, ArrowUpRight, Mail, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';

import { useRouter } from 'next/navigation';
import { getRecentNotifications, markNotificationAsRead, markAllNotificationsAsRead, clearReadNotifications } from '@/app/actions/notificationActions';
import { logoutUser } from '@/app/actions/authActions';
import { notify } from '@/lib/notify';
import { sounds } from '@/lib/sound';
import { useUser } from './UserContext';
import { useAppearance } from './AppearanceContext';
import { mailToast } from './mailToast';

/** Someone who has the conversation open has read a new mail within a second. It rings all the same. */
const JUST_NOW_MS = 2 * 60_000;

// Helper to format relative time (e.g., "2m ago")
const getRelativeTime = (dateString: string) => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays}d ago`;
};

export default function Topbar() {
  const { user } = useUser();
  const router = useRouter();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const { sidebarLayout } = useAppearance();
  
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const prevUnreadCountRef = useRef(-1);
  const seenNotificationIds = useRef<Set<string>>(new Set());
  /** When the newest notification was made that this page knows of. Null until the first list is here. */
  const newestKnownRef = useRef<string | null>(null);

  useEffect(() => {
    // Fetch notifications from server with deterministic deduplication
    const fetchNotifs = async () => {
      try {
        const res = await getRecentNotifications();
        if ('failed' in res) return;
        const list = res.notifications || [];
        const count = typeof res.unreadCount === 'number' ? res.unreadCount : list.filter((n: any) => !n.isRead).length;
        
        setNotifications(list);
        setUnreadCount(count);
        
        if (prevUnreadCountRef.current === -1) {
          // Initial mount: record existing notification IDs so page refresh never replays popups
          list.forEach((n: any) => {
            if (n._id) seenNotificationIds.current.add(n._id);
          });
        } else if (count > prevUnreadCountRef.current) {
          // Identify unread notifications that arrived from external sources and have not been alerted
          const incomingUnread = list.filter((n: any) => n.type !== 'mail' && !n.isRead && !seenNotificationIds.current.has(n._id));

          incomingUnread.forEach((n: any) => {
            seenNotificationIds.current.add(n._id);
            // Suppress alert if already triggered locally by mutation response or instant notification
            const isEmittedLocally = notify.isRecentlyEmitted(n._id) || notify.isRecentlyEmitted(n.message);
            if (!isEmittedLocally) {
              notify.notification(`New: ${n.message}`);
            }
          });
        }

        // Mail has a sound of its own. Older ones can move up into this list, so only later ones count.
        const known = newestKnownRef.current;
        const mails = list.filter((n: any) =>
          n.type === 'mail' && known !== null && n.createdAt > known && !seenNotificationIds.current.has(n._id) &&
          (!n.isRead || Date.now() - new Date(n.createdAt).getTime() < JUST_NOW_MS)
        );
        if (mails.length) {
          void notify.mailArrived(mails.map((n: any) => n._id));
          // Oldest first, so the newest is on top.
          [...mails].reverse().forEach((n: any) => mailToast(n._id, n.message, () => {
            void markNotificationAsRead(n._id);
            router.push(n.link);
          }));
          window.dispatchEvent(new CustomEvent('outreach-mail-arrived'));
        }
        newestKnownRef.current = [known || '', ...list.map((n: any) => n.createdAt as string)].sort().at(-1)!;

        // Keep seenNotificationIds populated
        list.forEach((n: any) => {
          if (n._id) seenNotificationIds.current.add(n._id);
        });

        prevUnreadCountRef.current = count;
      } catch (err) {
        console.error('Failed to fetch notifications:', err);
      }
    };
    
    fetchNotifs();
    
    const handleInstantFetch = () => fetchNotifs();
    window.addEventListener('fetch-notifications', handleInstantFetch);

    // 🚀 Instant 0ms Optimistic Notification Dispatcher
    const handleInstantNotification = (e: Event) => {
      const customEvent = e as CustomEvent<any>;
      const detail = customEvent.detail;
      if (!detail || !detail.message) return;

      const optimisticItem = {
        _id: detail.id || 'opt-' + Date.now(),
        type: detail.type || 'system',
        message: detail.message,
        link: detail.link || '',
        isRead: false,
        createdAt: new Date().toISOString()
      };

      seenNotificationIds.current.add(optimisticItem._id);
      notify.markEmitted(optimisticItem._id);
      notify.markEmitted(optimisticItem.message);

      setNotifications(prev => [optimisticItem, ...prev]);
      setUnreadCount(prev => prev + 1);
      prevUnreadCountRef.current = prevUnreadCountRef.current + 1;
    };
    window.addEventListener('instant-notification', handleInstantNotification);
    
    // Snappy 15s background sync for external updates
    const interval = setInterval(fetchNotifs, 15000);
    return () => {
      clearInterval(interval);
      window.removeEventListener('fetch-notifications', handleInstantFetch);
      window.removeEventListener('instant-notification', handleInstantNotification);
    };
  }, [router]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfile(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAsRead = async (id: string) => {
    sounds.pop();
    setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));
    await markNotificationAsRead(id);
  };

  const handleMarkAllRead = async () => {
    sounds.pop();
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await markAllNotificationsAsRead();
  };

  const handleClearRead = async () => {
    sounds.delete();
    setNotifications(prev => prev.filter(n => !n.isRead));
    await clearReadNotifications();
  };

  const handleNotificationClick = (notif: any) => {
    sounds.click();
    if (!notif.isRead) {
      handleMarkAsRead(notif._id);
    }
    if (notif.link) {
      setShowNotifications(false);
      router.push(notif.link);
    }
  };

  const handleSignOut = async () => {
    setShowProfile(false);
    const result = await logoutUser();
    if (result.success) {
      tellOtherTabs();
      notify.success('Signed out successfully');
      router.push('/login');
    } else {
      notify.error('Failed to sign out');
    }
  };

  const handleOpenCommandCenter = () => {
    window.dispatchEvent(new CustomEvent('open-command-center'));
  };

  const handleOpenAiChat = () => {
    window.dispatchEvent(new CustomEvent('open-ai-chat'));
  };

  return (
    <header className={`fixed left-0 right-0 top-0 z-40 flex h-[72px] items-center justify-between gap-4 border-b border-line bg-background/90 px-4 backdrop-blur-xl sm:px-6 ${
      sidebarLayout === 'expanded' ? 'lg:left-[240px]' : sidebarLayout === 'dock' ? '' : 'lg:left-[84px]'
    }`}>
      <Link href="/dashboard" aria-label="Injaazh home" className={sidebarLayout === 'dock' ? '' : 'lg:hidden'}>
        <span aria-hidden="true" className="block h-7 w-28 bg-brand dark:bg-white" style={{ mask: 'url(/assets/logo.webp) left center / contain no-repeat' }} />
      </Link>

      {/* Search / command trigger */}
      <button
        type="button"
        onClick={handleOpenCommandCenter}
        className="hidden h-11 max-w-xl flex-1 items-center gap-3 rounded-xl border border-line bg-surface px-4 text-left text-xs text-secondary transition-colors hover:border-brand-ink md:flex"
      >
        <Search className="h-4 w-4" />
        <span className="flex-1 truncate">Search pages and actions</span>
        <kbd className="rounded-md border border-line px-2 font-sans text-[13px]">Ctrl K</kbd>
      </button>

      {/* Right Controls */}
      <div className="flex items-center gap-2.5 sm:gap-3.5">
        
        {/* Demo Mode Badge */}
        {user?.role === 'viewer' && (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 whitespace-nowrap text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="hidden xl:inline">Demo Mode (Read-Only)</span>
            <span className="xl:hidden">Demo</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleOpenCommandCenter}
          aria-label="Search pages and actions"
          className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-surface text-secondary md:hidden"
        >
          <Search className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={handleOpenAiChat}
          title="Open AI Business Copilot"
          className="hidden h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-primary transition-colors hover:border-brand-ink sm:flex"
        >
          <Sparkles className="h-4 w-4 text-brand-ink" /> AI Copilot
        </button>

        {/* Notifications. On a phone the panel hangs from the header, not the bell, so it stays inside the screen. */}
        <div 
          className="sm:relative" 
          ref={notifRef}
        >
          <button 
            onClick={() => { setShowNotifications(!showNotifications); setShowProfile(false); }}
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            className={`relative grid h-11 w-11 place-items-center rounded-xl border transition-colors ${
              showNotifications 
                ? 'bg-brand/10 border-brand/40 text-brand-ink ' 
                : 'bg-surface border-line text-secondary hover:text-primary hover:border-black/15 dark:hover:border-white/20'
            }`}
          >
            <Bell size={15} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-ink" />
              </span>
            )}
          </button>

          <AnimatePresence>
            {showNotifications && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.15 }}
                className="absolute inset-x-4 top-full mt-2 sm:left-auto sm:right-0 sm:mt-3 sm:w-96 bg-surface border border-line rounded-2xl shadow-[var(--shadow-menu)] overflow-hidden z-50"
              >
                <div className="px-5 py-3.5 border-b border-line flex justify-between items-center bg-surface-raised">
                  <div className="flex items-center gap-2">
                    <h3 className="font-heading font-extrabold text-xs text-primary">Notifications</h3>
                    {unreadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[13px] font-bold bg-brand/15 text-brand-ink border border-brand/30">
                        {unreadCount} NEW
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button onClick={handleMarkAllRead} className="text-xs font-heading font-bold text-brand-ink hover:underline transition-colors">
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-[clamp(120px,calc(100dvh-335px),380px)] overflow-y-auto divide-y divide-black/5 dark:divide-white/5 custom-scrollbar">
                  {notifications.length === 0 ? (
                    <div className="p-8 text-center text-secondary">
                      <Bell className="mx-auto mb-2 opacity-30 text-secondary" size={24} />
                      <p className="text-xs">No notifications found</p>
                    </div>
                  ) : (
                    notifications.map(notif => (
                      <div 
                        key={notif._id} 
                        onClick={() => handleNotificationClick(notif)}
                        className={`p-3.5 hover:bg-surface-raised transition-colors flex items-start gap-3 cursor-pointer group ${!notif.isRead ? 'bg-brand/[0.06] dark:bg-brand/[0.08]' : ''}`}
                      >
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border mt-0.5 ${
                          notif.type === 'payment' ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' :
                          notif.type === 'lead' || notif.type === 'mail' ? 'border-brand/30 bg-brand/10 text-brand-ink' :
                          'border-line bg-surface-raised text-secondary'
                        }`}>
                          {notif.type === 'payment' ? <DollarSign size={14} /> : notif.type === 'lead' ? <Users size={14} /> : notif.type === 'mail' ? <Mail size={14} /> : <CheckCircle2 size={14} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-xs leading-snug [overflow-wrap:anywhere] ${!notif.isRead ? 'font-bold text-primary' : 'font-medium text-secondary'}`}>
                            {notif.message}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <span className="text-[13px] text-secondary">
                              {getRelativeTime(notif.createdAt)}
                            </span>
                            {notif.link && (
                              <span className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-brand-ink group-hover:underline">
                                <span>View</span>
                                <ArrowUpRight size={10} />
                              </span>
                            )}
                          </div>
                        </div>
                        {!notif.isRead && (
                          <span className="w-2 h-2 rounded-full bg-brand dark:bg-brand-ink shrink-0 mt-1.5" />
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Footer Controls */}
                {notifications.some(n => n.isRead) && (
                  <div className="px-4 py-2.5 border-t border-line flex justify-between items-center bg-surface-raised">
                    <span className="text-[13px] text-secondary">
                      Showing recent {notifications.length}
                    </span>
                    <button
                      onClick={handleClearRead}
                      className="inline-flex items-center gap-1 text-[13px] font-semibold text-rose-700 dark:text-rose-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    >
                      <Trash2 size={12} />
                      <span>Clear read</span>
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* User Profile */}
        <div className="relative pl-1" ref={profileRef}>
          <button 
            onClick={() => { setShowProfile(!showProfile); setShowNotifications(false); }}
            className="flex items-center gap-2.5 p-1 rounded-xl hover:bg-surface-raised transition-colors"
          >
            <div className="w-9 h-9 shrink-0 rounded-xl bg-brand/10 border border-brand/40 p-[2px] shadow-sm relative">
              <div className="w-full h-full rounded-[8px] bg-background flex items-center justify-center overflow-hidden">
                <Image 
                  src={user?.image || `/assets/mamun.ceo.webp`} 
                  alt="User Avatar" 
                  width={36}
                  height={36}
                  className="w-full h-full object-cover" 
                  unoptimized
                />
              </div>
            </div>
            <div className="hidden whitespace-nowrap text-left lg:block">
              <p className="text-xs font-heading font-extrabold text-primary leading-tight">{user?.name || 'Mamun'}</p>
              <p className="text-[13px] font-bold text-brand-ink">
                {user?.role === 'owner' ? 'Founder / CEO' : user?.role === 'admin' ? 'Admin' : user?.role === 'editor' ? 'Editor' : 'Team Member'}
              </p>
            </div>
            <ChevronDown size={14} className={`text-secondary transition-transform duration-200 ${showProfile ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence>
            {showProfile && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 mt-3 w-64 bg-surface border border-line rounded-2xl shadow-[var(--shadow-menu)] overflow-hidden z-50 p-2"
              >
                <div className="px-3 py-2.5 mb-1 border-b border-line flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand/10 border border-brand/40 p-[1.5px] shrink-0">
                    <div className="w-full h-full rounded-[8px] bg-background flex items-center justify-center overflow-hidden">
                      <Image 
                        src={user?.image || `/assets/mamun.ceo.webp`} 
                        alt="User Avatar" 
                        width={40}
                        height={40}
                        className="w-full h-full object-cover" 
                        unoptimized
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-heading font-extrabold text-primary truncate">{user?.name || 'Mamun'}</p>
                    <p className="text-[13px] text-secondary truncate">{user?.email || ''}</p>
                  </div>
                </div>

                <div className="space-y-1">
                  <button onClick={() => { setShowProfile(false); router.push('/settings'); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-primary hover:bg-surface-raised transition-colors text-xs font-heading font-semibold">
                    <Settings size={14} className="text-secondary" />
                    System Settings
                  </button>
                </div>

                <div className="mt-1 pt-1 border-t border-line">
                  <button onClick={handleSignOut} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors text-xs font-heading font-semibold">
                    <LogOut size={14} />
                    Sign Out
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
