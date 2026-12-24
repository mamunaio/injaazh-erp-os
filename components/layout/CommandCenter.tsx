'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Users, Briefcase, DollarSign, Settings, Mail, ArrowRight, Command, Wallet, Clock, Map, Activity, Layers, Bot, Globe, Flame, FileText, ClipboardList, TrendingUp } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useScrollLock } from '@/lib/useScrollLock';
import { useUser } from './UserContext';

interface CommandItem {
  id: string;
  name: string;
  category: 'Actions' | 'Navigation' | 'AI & Tools';
  icon: any;
  path?: string;
  action?: () => void;
  color: string;
}

export default function CommandCenter() {
  const { user } = useUser();
  const [isOpen, setIsOpen] = useState(false);
  useScrollLock(isOpen);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const allCommands: CommandItem[] = [
    // Quick Actions
    { id: 'act-project', name: 'Start New Project', category: 'Actions', icon: Briefcase, path: '/projects?action=new', color: 'text-blue-700 dark:text-blue-300 bg-blue-500/10' },
    { id: 'act-expense', name: 'Log Daily Expense', category: 'Actions', icon: Wallet, path: '/daily-expenses?action=new', color: 'text-rose-700 dark:text-rose-300 bg-rose-500/10' },

    // Navigation
    { id: 'nav-dashboard', name: 'Go to Dashboard & Insights', category: 'Navigation', icon: Layers, path: '/dashboard', color: 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/10' },
    { id: 'nav-lead-gen', name: 'Lead Gen', category: 'Navigation', icon: Flame, path: '/lead-gen/dashboard', color: 'text-amber-700 dark:text-amber-300 bg-amber-500/10' },
    { id: 'nav-outreach', name: 'Outreach', category: 'Navigation', icon: Mail, path: '/outreach', color: 'text-violet-700 dark:text-violet-300 bg-violet-500/10' },
    { id: 'nav-lead-gen-prospects', name: 'Lead Gen: HVAC Prospects Pipeline', category: 'Navigation', icon: Users, path: '/lead-gen/prospects', color: 'text-amber-700 dark:text-amber-300 bg-amber-500/10' },
    { id: 'nav-lead-gen-daily', name: 'Lead Gen: Daily Outreach Logs', category: 'Navigation', icon: Mail, path: '/lead-gen/daily-outreach', color: 'text-brand-ink bg-brand/10' },
    { id: 'nav-lead-gen-clients', name: 'Lead Gen: Retainer Clients & MRR', category: 'Navigation', icon: Briefcase, path: '/lead-gen/clients', color: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10' },
    { id: 'nav-lead-gen-time', name: 'Lead Gen: Time Tracking & Hours', category: 'Navigation', icon: Clock, path: '/lead-gen/time-tracking', color: 'text-blue-700 dark:text-blue-300 bg-blue-500/10' },
    { id: 'nav-lead-gen-tasks', name: 'Lead Gen: Team Tasks & Delegation', category: 'Navigation', icon: Activity, path: '/lead-gen/team-tasks', color: 'text-purple-700 dark:text-purple-300 bg-purple-500/10' },
    { id: 'nav-lead-gen-sops', name: 'Lead Gen: Delivery SOPs & Cadence', category: 'Navigation', icon: Map, path: '/lead-gen/delivery-sops', color: 'text-teal-700 dark:text-teal-300 bg-teal-500/10' },
    { id: 'nav-lead-gen-finance', name: 'Lead Gen: Financials, Invoices & PnL', category: 'Navigation', icon: DollarSign, path: '/lead-gen/financials', color: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10' },
    { id: 'nav-lead-gen-settings', name: 'Lead Gen: Settings & SOP Guide', category: 'Navigation', icon: Settings, path: '/lead-gen/settings', color: 'text-secondary bg-slate-500/10' },
    { id: 'nav-marketplace', name: 'Marketplace', category: 'Navigation', icon: Globe, path: '/marketplace', color: 'text-brand-ink bg-brand/10' },
    { id: 'nav-clients', name: 'Marketplace Clients', category: 'Navigation', icon: Users, path: '/marketplace/clients', color: 'text-purple-700 dark:text-purple-300 bg-purple-500/10' },
    { id: 'nav-projects', name: 'Projects Kanban Board', category: 'Navigation', icon: Briefcase, path: '/projects', color: 'text-blue-700 dark:text-blue-300 bg-blue-500/10' },
    { id: 'nav-proposals', name: 'Proposals', category: 'Navigation', icon: FileText, path: '/proposals', color: 'text-violet-700 dark:text-violet-300 bg-violet-500/10' },
    { id: 'nav-requirements', name: 'Requirements', category: 'Navigation', icon: ClipboardList, path: '/requirements', color: 'text-sky-700 dark:text-sky-300 bg-sky-500/10' },
    { id: 'nav-seo', name: 'SEO Workspace', category: 'Navigation', icon: TrendingUp, path: '/seo', color: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10' },
    { id: 'nav-roadmap', name: 'Milestone Roadmap', category: 'Navigation', icon: Map, path: '/roadmap', color: 'text-amber-700 dark:text-amber-300 bg-amber-500/10' },
    { id: 'nav-team-time', name: 'Team Time', category: 'Navigation', icon: Users, path: '/timesheets/team', color: 'text-orange-700 dark:text-orange-300 bg-orange-500/10' },
    { id: 'nav-timesheets', name: 'Timesheets & Work Logs', category: 'Navigation', icon: Clock, path: '/timesheets', color: 'text-orange-700 dark:text-orange-300 bg-orange-500/10' },
    { id: 'nav-finance', name: 'Finance', category: 'Navigation', icon: DollarSign, path: '/finance', color: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10' },
    { id: 'nav-expenses', name: 'Daily Expenses & Debts', category: 'Navigation', icon: Wallet, path: '/daily-expenses', color: 'text-rose-700 dark:text-rose-300 bg-rose-500/10' },
    { id: 'nav-settings', name: 'System Settings & AI Keys', category: 'Navigation', icon: Settings, path: '/settings', color: 'text-secondary bg-slate-500/10' },

    // AI & Tools
    { id: 'ai-chat', name: 'Open AI Business Copilot', category: 'AI & Tools', icon: Bot, action: () => {
      window.dispatchEvent(new CustomEvent('open-ai-chat'));
    }, color: 'text-primary-500 bg-primary-500/10' },
  ];

  const isCommandAllowed = (item: CommandItem) => {
    if (!user) return false;
    if (user.role === 'owner') return true;

    const path = item.path ? item.path.split('?')[0] : '';
    if (path === '/timesheets/team') return false;

    if (user.role === 'admin') {
      if (path === '/daily-expenses') return false;
      return true;
    }

    if (user.role === 'editor') {
      if (item.action) return true;
      const allowed = [
        '/dashboard',
        '/lead-gen',
        '/outreach',
        '/marketplace',
        '/projects',
        '/proposals',
        '/requirements',
        '/seo',
        '/tasks',
        '/roadmap',
        '/timesheets'
      ];
      return allowed.some(prefix => path === prefix || path.startsWith(prefix + '/'));
    }

    if (user.role === 'marketplace_team') {
      if (item.action) return true;
      const allowed = [
        '/dashboard',
        '/lead-gen',
        '/outreach',
        '/marketplace',
        '/proposals',
        '/requirements',
        '/seo',
        '/tasks',
        '/timesheets'
      ];
      return allowed.some(prefix => path === prefix || path.startsWith(prefix + '/'));
    }

    return false;
  };

  const availableCommands = allCommands.filter(isCommandAllowed);

  const filtered = availableCommands.filter(c =>
    c.name.toLowerCase().includes(query.toLowerCase()) ||
    c.category.toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    const handleCustomOpen = () => setIsOpen(true);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-command-center', handleCustomOpen);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-command-center', handleCustomOpen);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 80);
      setQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const handleSelect = (item: CommandItem) => {
    setIsOpen(false);
    if (item.action) {
      item.action();
    } else if (item.path) {
      router.push(item.path);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % (filtered.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + filtered.length) % (filtered.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        handleSelect(filtered[selectedIndex]);
      }
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[99999] flex items-start justify-center pt-[12vh] px-4 bg-black/75 backdrop-blur-xl overscroll-contain"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0"
            onClick={() => setIsOpen(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -10 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="relative w-full max-w-2xl bg-surface border border-line rounded-2xl shadow-[0_20px_50px_-10px_rgba(15,23,42,0.15),0_0_30px_rgba(12,107,111,0.1)] dark:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8),0_0_30px_rgba(12,107,111,0.15)] overflow-hidden backdrop-blur-2xl overscroll-contain"
          >
            {/* Search Input */}
            <div className="flex items-center px-5 py-3.5 border-b border-line bg-surface-raised">
              <Search size={18} className="text-brand-ink mr-3 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                placeholder="Type a command or search (e.g. 'Marketplace', 'Projects', 'Finance')..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                className="w-full bg-transparent text-sm font-sans text-black dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
              <span className="hidden sm:inline-flex items-center gap-1 text-[13px] font-bold text-secondary bg-surface-raised border border-line px-2 py-0.5 rounded-md">
                ESC
              </span>
            </div>

            {/* Results List */}
            <div className="max-h-[50vh] overflow-y-auto p-2 space-y-1 custom-scrollbar">
              {filtered.length > 0 ? (
                filtered.map((item, index) => {
                  const Icon = item.icon;
                  const isSelected = index === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelect(item)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 group text-left ${
                        isSelected
                          ? 'bg-brand/15 text-brand-ink dark:text-white font-bold border border-brand/40 '
                          : 'text-primary hover:bg-surface-raised border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${item.color}`}>
                          <Icon size={16} />
                        </div>
                        <div className="flex flex-col truncate">
                          <span className="text-xs font-heading font-bold truncate text-black dark:text-white">
                            {item.name}
                          </span>
                          <span className="text-[13px] text-secondary">
                            {item.category}
                          </span>
                        </div>
                      </div>
                      <ArrowRight
                        size={14}
                        className={`text-brand-ink transition-transform duration-200 ${
                          isSelected ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'
                        }`}
                      />
                    </button>
                  );
                })
              ) : (
                <div className="py-12 text-center text-secondary">
                  <Command size={32} className="mx-auto mb-3 opacity-30" />
                  <p className="text-xs font-sans">No results found for "{query}"</p>
                </div>
              )}
            </div>

            {/* Footer hints */}
            <div className="px-5 py-2.5 bg-surface-raised border-t border-line flex items-center justify-between text-[13px] text-secondary">
              <div className="flex items-center gap-3">
                <span>Use <kbd className="font-bold text-black dark:text-white px-1 rounded bg-surface-raised">↑↓</kbd> to navigate</span>
                <span><kbd className="font-bold text-black dark:text-white px-1 rounded bg-surface-raised">↵</kbd> to select</span>
              </div>
              <span className="font-bold text-brand-ink">Search and actions</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
