import mongoose from 'mongoose';

/**
 * What the ERP knows about a picture of someone's screen. The picture itself is in the picture
 * store (lib/workTimer/pictureStore.ts), never in this database.
 */
const storedFile = { _id: false, key: String, version: String };

const workPictureSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sessionId: { type: String, required: true },
    project: { type: String, required: true },
    task: { type: String, required: true },
    takenAt: { type: Date, required: true },
    /** YYYY-MM-DD where the person was */
    day: { type: String, required: true },
    /** The stretch of work it stands for. Deleting the picture takes it out of the time. */
    from: { type: Date, required: true },
    to: { type: Date, required: true },
    /** Taken because work began or ended */
    kind: { type: String, enum: ['start', 'stop'] },
    bytes: Number,
    full: storedFile,
    thumb: storedFile,
    /** Set when the person deleted it. The files are gone then, the time of it stays visible. */
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

workPictureSchema.index({ userId: 1, day: 1, takenAt: 1 });
workPictureSchema.index({ sessionId: 1 });
// Clean-up after 30 days
workPictureSchema.index({ takenAt: 1 });

const WorkPicture = mongoose.models.WorkPicture || mongoose.model('WorkPicture', workPictureSchema);

export default WorkPicture;
