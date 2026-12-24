import mongoose, { Schema } from 'mongoose';

/** Chats and offered actions go after this long without use. */
const KEEP_SECONDS = 90 * 24 * 3600;

/** One conversation of one person with the Copilot. Nobody else can open it. */
const chatSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    /** Role at the time. After a change of role the old answers are no longer shown. */
    role: { type: String, required: true },
    title: { type: String, default: '' },
    messages: { type: [Schema.Types.Mixed], default: [] },
  },
  { timestamps: true, minimize: false }
);
chatSchema.index({ userId: 1, updatedAt: -1 });
chatSchema.index({ updatedAt: 1 }, { expireAfterSeconds: KEEP_SECONDS });

/**
 * A change that the Copilot has offered. The server writes down exactly what it would do, and only
 * the person's own press on the card carries it out, once.
 */
const actionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, required: true },
    args: { type: Schema.Types.Mixed, required: true },
    /** What it was based on. When that has changed since, the press does nothing. */
    before: { type: String, default: '' },
    card: { type: Schema.Types.Mixed, required: true },
    state: { type: String, enum: ['waiting', 'running', 'done', 'undone', 'cancelled', 'failed', 'expired'], default: 'waiting' },
    result: String,
    href: String,
    undo: Schema.Types.Mixed,
  },
  { timestamps: true, minimize: false }
);
actionSchema.index({ createdAt: 1 }, { expireAfterSeconds: KEEP_SECONDS });

export const CopilotChat = mongoose.models.CopilotChat || mongoose.model('CopilotChat', chatSchema);
export const CopilotAction = mongoose.models.CopilotAction || mongoose.model('CopilotAction', actionSchema);
