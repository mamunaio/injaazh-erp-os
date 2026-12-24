import mongoose from 'mongoose';

export interface ITimeLog {
  _id?: string;
  userId: mongoose.Types.ObjectId;
  project: string;
  task: string;
  date: Date;
  startTime: string; // e.g. "09:00 AM" or "09:00"
  endTime: string;   // e.g. "01:30 PM" or "17:00"
  durationSeconds: number;
  hourlyRate: number; // e.g. 25, 50, etc.
  billable: boolean;
  // The fields below exist only on entries saved since the shared work timer.
  day?: string; // YYYY-MM-DD where the person was
  source?: 'timer' | 'manual';
  projectId?: mongoose.Types.ObjectId;
  sessionId?: string; // one timer session, several entries when it ran past midnight
  segments?: { start: Date; end: Date }[];
  trackedSeconds?: number; // what the timer measured, stays when the entry is edited
  keptAwaySeconds?: number; // time away from the computer that the person chose to count
  missingPicture?: string; // why there is no screenshot of a pause or of the stop
  createdAt?: Date;
  updatedAt?: Date;
}

const timeLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  project: {
    type: String,
    required: true,
  },
  task: {
    type: String,
    required: true,
  },
  date: {
    type: Date,
    required: true,
  },
  startTime: {
    type: String,
    required: true,
  },
  endTime: {
    type: String,
    required: true,
  },
  durationSeconds: {
    type: Number,
    required: true,
  },
  hourlyRate: {
    type: Number,
    default: 25,
  },
  billable: {
    type: Boolean,
    default: true,
  },
  day: String,
  source: { type: String, enum: ['timer', 'manual'] },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  sessionId: String,
  segments: { type: [{ _id: false, start: Date, end: Date }], default: undefined },
  trackedSeconds: Number,
  keptAwaySeconds: Number,
  missingPicture: String,
}, { timestamps: true });

// Timesheet list and totals are always loaded per user, newest first.
timeLogSchema.index({ userId: 1, date: -1, createdAt: -1 });
// The team page reads one week of everyone.
timeLogSchema.index({ date: -1 });

const TimeLog = mongoose.models.TimeLog || mongoose.model('TimeLog', timeLogSchema);

export default TimeLog;
