import mongoose, { Schema, type Model } from 'mongoose';
import type { PlaceIndex } from '@/lib/leadGen/finder/overture';
import type { FoundLeadRecord, LeadSearchRecord } from '@/lib/leadGen/finder/types';

/** One search for businesses, and what came of it. See docs/architecture/FIND_LEADS.md. */
const LeadSearchSchema = new Schema<LeadSearchRecord>(
  {
    city: { type: String, required: true },
    state: { type: String, required: true },
    trade: { type: String, required: true },
    miles: { type: Number, required: true },
    status: { type: String, enum: ['queued', 'listing', 'checking', 'done', 'stopped', 'failed'], default: 'queued' },
    error: { type: String, default: '' },
    startedBy: { type: String, default: '' },
    release: { type: String, default: '' },
    found: { type: Number, default: 0 },
    beyond: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    checked: { type: Number, default: 0 },
    finishedAt: { type: Date, default: null },
    /** The server that works on it, and until when it may be believed. */
    worker: { type: String, default: '' },
    leaseUntil: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);
LeadSearchSchema.index({ createdAt: -1 });

const FoundLeadSchema = new Schema<FoundLeadRecord>(
  {
    searchId: { type: String, required: true },
    order: { type: Number, required: true },
    waiting: { type: Boolean, default: true },
    place: { type: Schema.Types.Mixed, required: true },
    site: { type: Schema.Types.Mixed, default: null },
    judgement: { type: Schema.Types.Mixed, default: null },
    known: { type: String, default: '' },
    prospectId: { type: String, default: '' },
    setAside: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false, minimize: false }
);
FoundLeadSchema.index({ searchId: 1, order: 1 }, { unique: true });

/** Where the pieces of this month's business list lie. One record per month. */
const PlaceIndexSchema = new Schema<PlaceIndex>(
  { release: { type: String, required: true, unique: true }, files: { type: Schema.Types.Mixed, required: true } },
  { timestamps: true, versionKey: false }
);

export const LeadSearchModel: Model<LeadSearchRecord> =
  mongoose.models.LeadSearch || mongoose.model<LeadSearchRecord>('LeadSearch', LeadSearchSchema, 'leadgen_searches');
export const FoundLeadModel: Model<FoundLeadRecord> =
  mongoose.models.FoundLead || mongoose.model<FoundLeadRecord>('FoundLead', FoundLeadSchema, 'leadgen_found_leads');
export const PlaceIndexModel: Model<PlaceIndex> =
  mongoose.models.LeadPlaceIndex || mongoose.model<PlaceIndex>('LeadPlaceIndex', PlaceIndexSchema, 'leadgen_place_index');
