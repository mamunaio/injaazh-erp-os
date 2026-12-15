import mongoose, { Schema, models } from 'mongoose';

/** One user's Daily SOP checklist for one local calendar day. */
export interface ILeadGenSopLog {
  userId: string;
  date: string; // YYYY-MM-DD in the user's local time zone
  completed: number[]; // completed step ids
}

const LeadGenSopLogSchema = new Schema<ILeadGenSopLog>(
  {
    userId: { type: String, required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    completed: { type: [Number], default: [] },
  },
  { timestamps: true, versionKey: false }
);

LeadGenSopLogSchema.index({ userId: 1, date: 1 }, { unique: true });

export const LeadGenSopLogModel =
  models.LeadGenSopLog || mongoose.model<ILeadGenSopLog>('LeadGenSopLog', LeadGenSopLogSchema);
