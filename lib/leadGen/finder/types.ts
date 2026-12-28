import type { Judgement, Verdict } from './judge';
import type { Place } from './overture';
import type { SiteVisit } from './visit';

export type SearchStatus = 'queued' | 'listing' | 'checking' | 'done' | 'stopped' | 'failed';
export const ACTIVE: SearchStatus[] = ['queued', 'listing', 'checking'];

export interface LeadSearchRecord {
  city: string;
  state: string;
  trade: string;
  miles: number;
  status: SearchStatus;
  error: string;
  startedBy: string;
  release: string;
  /** Entries of the business list that fit. */
  found: number;
  /** Fitting businesses further out that were not taken, because one search has a limit. */
  beyond: number;
  total: number;
  checked: number;
  finishedAt: Date | null;
  worker: string;
  leaseUntil: Date | null;
  createdAt?: Date;
}

/** What is kept of a visit; the words of the pages are not. */
export type SavedVisit = Omit<SiteVisit, 'words' | 'franchise' | 'noTransfer'>;

export interface FoundLeadRecord {
  searchId: string;
  order: number;
  waiting: boolean;
  place: Place & { miles: number };
  site: SavedVisit | null;
  judgement: Judgement | null;
  /** Why the ERP must not write to them for the first time, or ''. */
  known: string;
  prospectId: string;
  setAside: boolean;
}

/** As the page gets them. */
export interface SearchSummary {
  id: string;
  city: string;
  state: string;
  trade: string;
  miles: number;
  status: SearchStatus;
  error: string;
  startedBy: string;
  createdAt: string;
  release: string;
  found: number;
  beyond: number;
  total: number;
  checked: number;
  counts: Record<Verdict, number>;
  added: number;
}

export interface FoundLeadView {
  id: string;
  place: FoundLeadRecord['place'];
  site: SavedVisit | null;
  judgement: Judgement;
  known: string;
  prospectId: string;
  setAside: boolean;
}
