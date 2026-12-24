import mongoose from 'mongoose';

/**
 * The timer a person has running right now. The person's own id is the document id, so nobody can
 * ever have two. When it stops, it becomes TimeLog entries and this document is removed.
 */
const workTimerSchema = new mongoose.Schema(
  {
    _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    /** Stays on the saved time entries. Anything recorded during the session can be tied to it. */
    sessionId: { type: String, required: true },
    project: { type: String, required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    task: { type: String, required: true },
    hourlyRate: { type: Number, default: 25 },
    billable: { type: Boolean, default: true },
    timeZone: { type: String, required: true },
    segments: [{ _id: false, start: Date, end: { type: Date, default: null } }],
    away: [{ _id: false, from: Date, to: Date, kind: { type: String, enum: ['idle', 'closed'] }, answer: { type: String, default: null } }],
    idleSince: { type: Date, default: null },
    lastSeenAt: { type: Date, required: true },
    pictures: { type: Boolean, default: false },
    /** Why the last pause has no picture */
    missingPicture: String,
    lastPictureAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    /** Goes up with every change, so two open tabs cannot overwrite each other. */
    rev: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const WorkTimer = mongoose.models.WorkTimer || mongoose.model('WorkTimer', workTimerSchema);

export default WorkTimer;
