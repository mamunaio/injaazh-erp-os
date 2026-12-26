import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';

/**
 * File storage backed by MongoDB GridFS.
 *
 * Uploaded files live in the database (bucket "uploads") instead of the local
 * `public/uploads` folder, so they survive redeploys and work on any host
 * (Hostinger, Vercel, Docker) without a writable or persistent disk.
 * Files are served only through the authenticated /api/files/[id] route.
 *
 * Bucket "receipts" holds the owner's expense receipts. /api/files never looks there, so a
 * signed-in team member cannot open one, not even with its id: app/api/expenses/[id]/receipt.
 */

export type FileBucket = 'uploads' | 'receipts';

export interface StoredFileMeta {
  id: string;
  filename: string;
  contentType: string;
  size: number;
}

async function getBucket(bucketName: FileBucket) {
  // Test seam: the security test suite runs without a database and provides an in-memory bucket.
  const testBucket = (globalThis as { __TEST_GRIDFS_BUCKET__?: unknown }).__TEST_GRIDFS_BUCKET__;
  if (process.env.NODE_ENV === 'test' && testBucket) {
    return testBucket as InstanceType<typeof mongoose.mongo.GridFSBucket>;
  }

  await connectToDatabase();
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB connection is not ready');
  return new mongoose.mongo.GridFSBucket(db, { bucketName });
}

export async function saveFile(
  buffer: Buffer,
  filename: string,
  contentType: string,
  metadata: Record<string, unknown> = {},
  bucketName: FileBucket = 'uploads'
): Promise<StoredFileMeta> {
  const bucket = await getBucket(bucketName);
  const uploadStream = bucket.openUploadStream(filename, {
    metadata: { ...metadata, contentType },
  });

  await new Promise<void>((resolve, reject) => {
    uploadStream.once('finish', () => resolve());
    uploadStream.once('error', reject);
    uploadStream.end(buffer);
  });

  return {
    id: uploadStream.id.toString(),
    filename,
    contentType,
    size: buffer.length,
  };
}

export async function readFile(
  id: string,
  bucketName: FileBucket = 'uploads'
): Promise<{ buffer: Buffer; filename: string; contentType: string } | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  const bucket = await getBucket(bucketName);
  const objectId = new mongoose.Types.ObjectId(id);

  const [file] = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (!file) return null;

  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    bucket
      .openDownloadStream(objectId)
      .on('data', (chunk: Buffer) => chunks.push(chunk))
      .once('end', () => resolve())
      .once('error', reject);
  });

  return {
    buffer: Buffer.concat(chunks),
    filename: file.filename,
    contentType: (file.metadata?.contentType as string) || 'application/octet-stream',
  };
}

/** A file that is already gone, or that cannot be removed now, never stops what the person was doing. */
export async function deleteFile(id: string, bucketName: FileBucket): Promise<void> {
  if (!mongoose.isValidObjectId(id)) return;
  try {
    const bucket = await getBucket(bucketName);
    await bucket.delete(new mongoose.Types.ObjectId(id));
  } catch (error) {
    console.error(`Could not delete a file from "${bucketName}":`, error);
  }
}
