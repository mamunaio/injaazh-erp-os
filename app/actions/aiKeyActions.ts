'use server';

import connectDB from '@/lib/mongodb';
import { AiKey } from '@/models/AiKey';
import { AiError, chatStep, type FailureKind } from '@/lib/ai/chat';
import { countUse, keyFailed, keyWorked, usableKey, type UsableKey } from '@/lib/ai/keys';
import { hitRateLimit } from '@/lib/rateLimit';
import { revalidatePath } from 'next/cache';
import { getAuthUser, requireWriteAuth } from '@/lib/auth';
import { cleanModel, looksLikeModel } from '@/lib/ai/models';

const NO_SUCH_NAME = 'This is not a model name of that provider. Choose Automatic when you are not sure.';

function maskApiKey(key?: string): string {
  if (!key || typeof key !== 'string') return '••••••••••••••••';
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••••••••••••';
  return `${trimmed.substring(0, 4)}••••••••${trimmed.substring(trimmed.length - 4)}`;
}

export async function getAiKeys() {
  try {
    const authUser = await getAuthUser();
    if (!authUser) {
      return { success: false, error: 'Unauthorized: Authentication required.', data: [] };
    }

    if (authUser.role === 'viewer') {
      return { success: false, error: 'Demo / View-Only Mode: AI keys are restricted.', data: [] };
    }

    await connectDB();
    const keys = await AiKey.find({}).sort({ createdAt: -1 }).lean();

    const isPrivileged = authUser.role === 'admin' || authUser.role === 'owner';
    const serialized = keys.map((k: any) => ({
      _id: k._id.toString(),
      provider: k.provider,
      name: k.name || '',
      modelId: k.modelId || '',
      dailyLimit: k.dailyLimit || 50,
      sentToday: k.sentToday || 0,
      isActive: Boolean(k.isActive),
      pausedUntil: k.pausedUntil && new Date(k.pausedUntil).getTime() > Date.now() ? new Date(k.pausedUntil).toISOString() : '',
      problem: (k.lastProblem || '') as FailureKind | '',
      problemAt: k.lastProblemAt ? new Date(k.lastProblemAt).toISOString() : '',
      apiKey: isPrivileged ? k.apiKey : maskApiKey(k.apiKey),
      createdAt: k.createdAt ? new Date(k.createdAt).toISOString() : new Date().toISOString(),
    }));

    // The key from the server's own settings answers when none of these can.
    return { success: true, data: serialized, serverKey: Boolean(process.env.GEMINI_API_KEY) };
  } catch (error: any) {
    console.error('Failed to get AI keys:', error?.message || 'Unknown error');
    return { success: false, error: 'Failed to retrieve AI keys', data: [] };
  }
}

export async function addAiKey(data: { provider: string; apiKey: string; name?: string; modelId?: string; dailyLimit?: number }) {
  try {
    const authUser = await requireWriteAuth();
    if (authUser.role !== 'admin' && authUser.role !== 'owner') {
      throw new Error('Unauthorized: Admin or owner role required to configure AI keys.');
    }

    if (!data.provider || !data.apiKey) {
      return { success: false, error: 'Provider and API Key are required.' };
    }
    const modelId = cleanModel(data.modelId);
    if (modelId && !looksLikeModel(data.provider, modelId)) return { success: false, error: NO_SUCH_NAME };

    await connectDB();
    const newKey = new AiKey({
      provider: data.provider,
      apiKey: data.apiKey.trim(),
      name: data.name,
      modelId,
      dailyLimit: data.dailyLimit || 50,
    });
    await newKey.save();
    revalidatePath('/settings');
    return { success: true, message: 'AI Key added successfully' };
  } catch (error: any) {
    console.error('Failed to add AI key:', error?.message || 'Unknown error');
    return { success: false, error: error?.message || 'Failed to add AI key' };
  }
}

export async function deleteAiKey(id: string) {
  try {
    const authUser = await requireWriteAuth();
    if (authUser.role !== 'admin' && authUser.role !== 'owner') {
      throw new Error('Unauthorized: Admin or owner role required to manage AI keys.');
    }

    await connectDB();
    await AiKey.findByIdAndDelete(id);
    revalidatePath('/settings');
    return { success: true, message: 'AI Key deleted successfully' };
  } catch (error: any) {
    console.error('Failed to delete AI key:', error?.message || 'Unknown error');
    return { success: false, error: error?.message || 'Failed to delete AI key' };
  }
}

export async function toggleAiKeyStatus(id: string, currentStatus: boolean) {
  try {
    const authUser = await requireWriteAuth();
    if (authUser.role !== 'admin' && authUser.role !== 'owner') {
      throw new Error('Unauthorized: Admin or owner role required to manage AI keys.');
    }

    await connectDB();
    // A person's word starts it afresh: whatever went wrong before is forgotten.
    await AiKey.findByIdAndUpdate(id, { $set: { isActive: !currentStatus }, $unset: { pausedUntil: 1, lastProblem: 1, lastProblemAt: 1 } });
    revalidatePath('/settings');
    return { success: true, message: 'AI Key status updated' };
  } catch (error: any) {
    console.error('Failed to toggle AI key status:', error?.message || 'Unknown error');
    return { success: false, error: error?.message || 'Failed to update AI key status' };
  }
}

/** An empty model means the usual ones of the provider. The key itself stays as it is. */
export async function changeAiKeyModel(id: string, modelId: string) {
  try {
    const authUser = await requireWriteAuth();
    if (authUser.role !== 'admin' && authUser.role !== 'owner') {
      throw new Error('Unauthorized: Admin or owner role required to manage AI keys.');
    }

    await connectDB();
    const saved = await AiKey.findById(String(id));
    if (!saved) return { success: false, error: 'This key is no longer there.' };
    const model = cleanModel(modelId);
    if (model && !looksLikeModel(saved.provider, model)) return { success: false, error: NO_SUCH_NAME };
    await AiKey.findByIdAndUpdate(saved._id, { $set: { modelId: model }, $unset: { pausedUntil: 1, lastProblem: 1, lastProblemAt: 1 } });
    revalidatePath('/settings');
    return { success: true };
  } catch (error: any) {
    console.error('Failed to change the model of an AI key:', error?.message || 'Unknown error');
    return { success: false, error: error?.message || 'Failed to change the model' };
  }
}

/** Asks the AI for one word with this key. An empty id means the key from the server's own settings. */
export async function testAiKey(id: string): Promise<{ success: boolean; model?: string; ownModelGone?: boolean; seconds?: number; problem?: FailureKind; code?: string; error?: string }> {
  try {
    const authUser = await requireWriteAuth();
    if (authUser.role !== 'admin' && authUser.role !== 'owner') {
      throw new Error('Unauthorized: Admin or owner role required to manage AI keys.');
    }
    const limit = await hitRateLimit(`ai-key-test:${authUser._id}`, 20, 600);
    if (!limit.allowed) return { success: false, error: 'That was a lot of tests. Please wait a few minutes.' };

    await connectDB();
    const saved = id ? await AiKey.findById(String(id)) : null;
    const key: UsableKey | null = saved ? usableKey(saved) : !id && process.env.GEMINI_API_KEY ? { id: '', provider: 'gemini', apiKey: process.env.GEMINI_API_KEY } : null;
    if (!key) return { success: false, error: 'This key is no longer there.' };

    const began = Date.now();
    await countUse(key.id);
    try {
      const reply = await chatStep(key, { system: 'You check a connection.', turns: [{ role: 'user', text: 'Answer with the word OK.' }] });
      await keyWorked(key, reply.ownModelGone);
      return { success: true, model: reply.model, ownModelGone: reply.ownModelGone, seconds: Math.round((Date.now() - began) / 100) / 10 };
    } catch (err) {
      const e = err instanceof AiError ? err : new AiError('', 0, 'other');
      await keyFailed(key.id, e.kind);
      return { success: false, problem: e.kind, code: e.status && e.status !== 200 ? String(e.status) : e.code };
    }
  } catch (error: any) {
    console.error('Failed to test AI key:', error?.message || 'Unknown error');
    return { success: false, error: error?.message || 'Failed to test the AI key' };
  }
}
