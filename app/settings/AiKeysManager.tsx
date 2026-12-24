'use client';

import React, { useState, useEffect } from 'react';
import { Key, Plus, Trash2, CheckCircle, Activity, Save, AlertTriangle, Zap } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { getAiKeys, addAiKey, changeAiKeyModel, deleteAiKey, testAiKey, toggleAiKeyStatus } from '@/app/actions/aiKeyActions';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import { DEFAULT_MODELS, PROVIDER_NAMES, type AiProvider } from '@/lib/ai/models';
import type { FailureKind } from '@/lib/ai/chat';

const WHY: Record<FailureKind, string> = {
  credit: 'No credit left at the provider.',
  key: 'The provider does not accept this key.',
  model: 'The provider has no model of that name. Choose another one below.',
  limit: 'The limit of the provider is reached for now.',
  busy: 'The provider is overloaded.',
  slow: 'The provider did not answer in time.',
  offline: 'The ERP could not reach the provider. Check the internet connection.',
  tools: 'This model cannot work with the ERP.',
  empty: 'The answer was empty.',
  other: 'It did not work. Check the model.',
};

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const QUIET = 'inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] font-bold text-primary transition-colors hover:border-brand-ink disabled:opacity-50';

function State({ on, paused }: { on: boolean; paused: boolean }) {
  const [word, look] = !on
    ? ['Off', 'text-secondary bg-surface-raised border-line']
    : paused
      ? ['Paused', 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30']
      : ['On', 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30'];
  return <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[13px] font-bold ${look}`}>{word}</span>;
}

type Result = Awaited<ReturnType<typeof testAiKey>>;

function TestResult({ result }: { result?: Result }) {
  if (!result) return null;
  return (
    <p role="status" className="mt-3 flex items-start gap-1.5 text-[13px] font-semibold leading-snug text-primary">
      {result.success ? <CheckCircle size={15} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-300" /> : <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" />}
      <span className="min-w-0 break-words">
        {result.success ? `It works. ${result.model} answered in ${result.seconds} s.${result.ownModelGone ? ' The saved model does not exist.' : ''}` : `${result.error || WHY[result.problem || 'other']}${result.code ? ` (${result.code})` : ''}`}
      </span>
    </p>
  );
}

const OTHER = '-';

/** Automatic, the models the ERP knows, or a name typed by hand. An empty value means automatic. */
function ModelPicker({ provider, value, onChange, className }: { provider: AiProvider; value: string; onChange(model: string): void; className: string }) {
  const known = DEFAULT_MODELS[provider] || [];
  const [byHand, setByHand] = useState(!!value && !known.includes(value));
  return (
    <>
      <select value={byHand ? OTHER : value} onChange={(e) => (setByHand(e.target.value === OTHER), onChange(e.target.value === OTHER ? '' : e.target.value))} className={`${className} cursor-pointer`}>
        <option value="">Automatic (recommended)</option>
        {known.map((m) => <option key={m} value={m}>{m}</option>)}
        <option value={OTHER}>Another one…</option>
      </select>
      {byHand && <input aria-label="Name of the model" value={value} onChange={(e) => onChange(e.target.value)} maxLength={120} placeholder={provider === 'openrouter' ? 'maker/model' : known[0]} className={`${className} mt-1.5 font-mono`} />}
    </>
  );
}

/** The model a key asks for, and a way to change it without typing the key again. */
function ModelLine({ provider, model, save }: { provider: AiProvider; model: string; save(model: string): Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const usual = DEFAULT_MODELS[provider]?.[0] || '';
  if (draft === null) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-x-2 text-[13px] leading-snug">
        <span className="text-secondary">Model:</span>
        <span className="min-w-0 break-all font-mono text-primary">{model || usual}</span>
        {!model && <span className="text-secondary">(automatic)</span>}
        <button type="button" onClick={() => setDraft(model)} className="inline-flex min-h-9 items-center font-bold text-brand-ink hover:underline">Change</button>
      </div>
    );
  }
  return (
    <form
      className="mt-2 space-y-1.5"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        if (await save(draft)) setDraft(null);
        setSaving(false);
      }}
    >
      <label className="block text-[13px] font-bold text-secondary">
        Model
        <ModelPicker provider={provider} value={draft} onChange={setDraft} className="mt-1 w-full rounded-xl border border-line bg-surface-raised px-3 py-2 text-[13px] font-normal text-primary placeholder:text-secondary focus:border-brand focus:outline-none" />
      </label>
      <div className="flex gap-1.5">
        <button type="submit" disabled={saving} className="inline-flex min-h-9 items-center rounded-xl bg-brand px-3 text-[13px] font-bold text-white hover:brightness-110 disabled:opacity-50">Save model</button>
        <button type="button" onClick={() => setDraft(null)} className={QUIET}>Cancel</button>
      </div>
    </form>
  );
}

const TestButton = ({ busy, disabled, onClick }: { busy: boolean; disabled: boolean; onClick(): void }) => (
  <button type="button" disabled={disabled} onClick={onClick} className={QUIET}>
    {busy ? <Activity size={14} className="animate-spin" /> : <Zap size={14} />} {busy ? 'Testing' : 'Test'}
  </button>
);

export default function AiKeysManager() {
  const { confirm } = useConfirm();
  const [keys, setKeys] = useState<any[]>([]);
  const [serverKey, setServerKey] = useState(false);
  /** Id of the key being tested. The key of the server has an empty one. */
  const [testing, setTesting] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  
  const [provider, setProvider] = useState<'gemini' | 'openai' | 'anthropic' | 'groq' | 'deepseek' | 'openrouter'>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [name, setName] = useState('');
  const [modelId, setModelId] = useState('');
  /** Goes up with every saved key, so the form starts afresh. */
  const [added, setAdded] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(50);

  const fetchKeys = async () => {
    setIsLoading(true);
    const res = await getAiKeys();
    if (res.success && res.data) {
      setKeys(res.data);
      setServerKey(!!res.serverKey);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchKeys();
  }, []);

  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey) {
      toast.error('API Key is required');
      return;
    }

    setIsAdding(true);
    toast.loading('Adding AI Key...', { id: 'add-key' });

    const res = await addAiKey({ 
      provider, 
      apiKey, 
      name,
      modelId,
      dailyLimit
    });
    
    if (res.success) {
      toast.success(res.message || 'Key added', { id: 'add-key' });
      setApiKey('');
      setName('');
      setModelId('');
      setAdded((n) => n + 1);
      fetchKeys();
    } else {
      toast.error(res.error || 'Failed to add key', { id: 'add-key' });
    }
    setIsAdding(false);
  };

  const handleDelete = async (id: string) => {
    if (await confirm({ message: 'Are you sure you want to delete this API key?', danger: true })) {
      toast.loading('Deleting...', { id: 'del-key' });
      const res = await deleteAiKey(id);
      if (res.success) {
        toast.success('Deleted successfully', { id: 'del-key' });
        fetchKeys();
      } else {
        toast.error(res.error || 'Failed to delete', { id: 'del-key' });
      }
    }
  };

  const handleToggle = async (id: string, currentStatus: boolean) => {
    const res = await toggleAiKeyStatus(id, currentStatus);
    if (res.success) {
      toast.success(currentStatus ? 'Key is off' : 'Key is on');
      setResults(({ [id]: _old, ...rest }) => rest);
      fetchKeys();
    } else {
      toast.error(res.error || 'Failed to update status');
    }
  };

  const handleTest = async (id: string) => {
    setTesting(id);
    const result = await testAiKey(id).catch((): Result => ({ success: false, error: 'No connection. Please try again.' }));
    setResults((r) => ({ ...r, [id]: result }));
    setTesting(null);
    const res = await getAiKeys();
    if (res.success && res.data) setKeys(res.data);
  };

  const handleModel = async (id: string, model: string) => {
    const res = await changeAiKeyModel(id, model);
    if (!res.success) {
      toast.error(res.error || 'Failed to change the model');
      return false;
    }
    toast.success('Model saved');
    setResults(({ [id]: _old, ...rest }) => rest);
    const next = await getAiKeys();
    if (next.success && next.data) setKeys(next.data);
    return true;
  };

  const on = keys.filter((k) => k.isActive).length;

  const getProviderColor = (p: string) => {
    switch(p) {
      case 'openai': return 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/20';
      case 'gemini': return 'text-brand-ink bg-brand-ink/10 border-brand-ink/20';
      case 'anthropic': return 'text-brand-ink bg-brand/10 border-brand/20';
      case 'groq': return 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/20';
      case 'openrouter': return 'text-teal-700 dark:text-teal-300 bg-teal-500/10 border-teal-500/20';
      default: return 'text-secondary bg-slate-500/10 border-black/10';
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-surface border border-line p-5 sm:p-6 rounded-3xl shadow-sm">
        <h3 className="text-xs font-heading font-extrabold text-primary flex items-center gap-2 mb-5">
          <Plus size={15} className="text-brand-ink" /> Add New AI Key
        </h3>
        <form onSubmit={handleAddKey} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Provider</label>
            <select
              value={provider}
              onChange={(e: any) => (setProvider(e.target.value), setModelId(''))}
              className="w-full px-3.5 py-2.5 bg-surface-raised border border-line rounded-xl focus:outline-none focus:border-brand text-primary text-xs font-heading font-bold appearance-none cursor-pointer"
            >
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI (ChatGPT)</option>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="groq">Groq</option>
              <option value="deepseek">DeepSeek</option>
              <option value="openrouter">OpenRouter</option>
            </select>
          </div>
          <div>
            <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">API Key</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-surface-raised border border-line rounded-xl focus:outline-none focus:border-brand text-primary text-xs font-mono transition-all placeholder:text-secondary"
              placeholder="sk-..."
              required
            />
          </div>
          <div>
            <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Alias / Name (Optional)</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-surface-raised border border-line rounded-xl focus:outline-none focus:border-brand text-primary text-xs transition-all placeholder:text-secondary"
              placeholder="e.g. Primary Groq Key"
            />
          </div>
          <div>
            <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Model</label>
            <ModelPicker
              key={`${provider}-${added}`}
              provider={provider}
              value={modelId}
              onChange={setModelId}
              className="w-full px-3.5 py-2.5 bg-surface-raised border border-line rounded-xl focus:outline-none focus:border-brand text-primary text-xs transition-all placeholder:text-secondary"
            />
            <p className="mt-1.5 text-[13px] leading-snug text-secondary">Automatic takes the best one that answers.</p>
          </div>
          <div>
            <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Daily Request Limit</label>
            <input
              type="number"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 bg-surface-raised border border-line rounded-xl focus:outline-none focus:border-brand text-primary text-xs font-mono transition-all"
              min="1"
            />
          </div>
          <div className="md:col-span-2 flex justify-end pt-2">
            <button
              type="submit"
              disabled={isAdding}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-brand hover:brightness-110 text-white font-heading font-bold rounded-xl transition-all disabled:opacity-50 text-xs"
            >
              {isAdding ? <Activity className="animate-spin" size={14} /> : <Save size={14} />}
              Save API Key
            </button>
          </div>
        </form>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-xs font-heading font-extrabold text-primary flex items-center gap-2">
            <Key size={15} className="text-brand-ink" /> AI Keys
            {keys.length > 0 && <span className="font-bold text-secondary">{on} on, {keys.length - on} off</span>}
          </h3>
          <p className="mt-1 text-[13px] leading-snug text-secondary">
            The ERP goes from one key to the next when one is refused, busy or used up. It only uses keys that are on.
          </p>
        </div>

        {!isLoading && keys.length > 0 && on === 0 && (
          <p role="status" className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[13px] leading-snug text-primary">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" />
            {serverKey ? 'All keys below are off, so only the Gemini key of the server is used. When that one is busy, there is nothing to change to.' : 'All keys below are off, so the AI cannot answer.'} Test a key, then turn it on.
          </p>
        )}

        {isLoading ? (
          <div className="p-8 text-center text-secondary flex flex-col items-center justify-center">
            <Activity className="animate-spin mb-2 text-brand-ink" size={20} />
            <span className="text-xs">Loading AI Keys...</span>
          </div>
        ) : keys.length === 0 && !serverKey ? (
          <div className="bg-surface border border-line p-8 text-center rounded-3xl">
            <div className="w-12 h-12 rounded-2xl bg-surface-raised border border-line flex items-center justify-center mx-auto mb-3">
              <Key className="text-secondary" size={20} />
            </div>
            <h4 className="text-primary font-heading font-bold text-sm mb-1">No AI Keys Found</h4>
            <p className="text-secondary text-xs">Add your first API key above to start using AI features.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {keys.map((k) => (
              <div key={k._id} className="bg-surface border border-line p-4 rounded-2xl flex flex-col hover:border-brand/50 transition-all shadow-sm">
                <div className="flex justify-between items-start gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`p-2 rounded-xl border ${getProviderColor(k.provider)}`}>
                      <Activity size={16} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-heading font-bold text-primary text-xs break-words">
                        {PROVIDER_NAMES[k.provider as AiProvider] || k.provider} {k.name ? `- ${k.name}` : ''}
                      </h4>
                      <p className="text-[13px] text-secondary mt-0.5 break-all">{k.apiKey.substring(0, 8)}•••••••••••</p>
                    </div>
                  </div>
                  <State on={k.isActive} paused={!!k.pausedUntil} />
                </div>

                {k.problem && (
                  <p className="mt-3 text-[13px] leading-snug text-primary">
                    {WHY[k.problem as FailureKind] || WHY.other} <span className="text-secondary">Last tried {when(k.problemAt)}.{k.isActive && k.pausedUntil ? ` Next try after ${when(k.pausedUntil)}.` : ''}</span>
                  </p>
                )}
                <ModelLine provider={k.provider} model={k.modelId} save={(model) => handleModel(k._id, model)} />
                <TestResult result={results[k._id]} />

                <div className="mt-auto pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line">
                    <div className="text-[13px] font-bold text-secondary">
                      <span className="text-brand-ink">{k.sentToday}</span> / {k.dailyLimit} req today
                    </div>
                    <div className="flex items-center gap-1.5">
                      <TestButton busy={testing === k._id} disabled={testing !== null} onClick={() => handleTest(k._id)} />
                      <button type="button" onClick={() => handleToggle(k._id, k.isActive)} className={k.isActive ? QUIET : 'inline-flex min-h-9 items-center rounded-xl bg-brand px-3 text-[13px] font-bold text-white transition-all hover:brightness-110'}>
                        {k.isActive ? 'Turn off' : 'Turn on'}
                      </button>
                      <button
                        type="button"
                        aria-label="Delete key"
                        onClick={() => handleDelete(k._id)}
                        className="inline-flex h-9 w-9 items-center justify-center text-secondary hover:text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {serverKey && (
              <div className="bg-surface border border-line p-4 rounded-2xl flex flex-col shadow-sm">
                <div className="flex justify-between items-start gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={`p-2 rounded-xl border ${getProviderColor('gemini')}`}>
                      <Activity size={16} />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-heading font-bold text-primary text-xs">Gemini - key of the server</h4>
                      <p className="text-[13px] text-secondary mt-0.5">GEMINI_API_KEY in the server settings</p>
                    </div>
                  </div>
                  <State on paused={false} />
                </div>
                <TestResult result={results['']} />
                <div className="mt-auto pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line">
                    <div className="text-[13px] font-bold text-secondary">Used when no key above can answer</div>
                    <TestButton busy={testing === ''} disabled={testing !== null} onClick={() => handleTest('')} />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
