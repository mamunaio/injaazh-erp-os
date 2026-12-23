'use client';

import React, { useState, useEffect } from 'react';
import { Key, Plus, Trash2, CheckCircle, XCircle, Activity, Save } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { getAiKeys, addAiKey, deleteAiKey, toggleAiKeyStatus } from '@/app/actions/aiKeyActions';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';

export default function AiKeysManager() {
  const { confirm } = useConfirm();
  const [keys, setKeys] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  
  const [provider, setProvider] = useState<'gemini' | 'openai' | 'anthropic' | 'groq' | 'deepseek' | 'openrouter'>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [name, setName] = useState('');
  const [modelId, setModelId] = useState('');
  const [dailyLimit, setDailyLimit] = useState(50);

  const fetchKeys = async () => {
    setIsLoading(true);
    const res = await getAiKeys();
    if (res.success && res.data) {
      setKeys(res.data);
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
      toast.success('Status updated');
      fetchKeys();
    } else {
      toast.error(res.error || 'Failed to update status');
    }
  };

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
              onChange={(e: any) => setProvider(e.target.value)}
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
            <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Model ID (Optional)</label>
            <input
              type="text"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-surface-raised border border-line rounded-xl focus:outline-none focus:border-brand text-primary text-xs font-mono transition-all placeholder:text-secondary"
              placeholder="e.g. gemini-1.5-pro"
            />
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
        <h3 className="text-xs font-heading font-extrabold text-primary flex items-center gap-2">
          <Key size={15} className="text-brand-ink" /> Active AI Keys
        </h3>
        
        {isLoading ? (
          <div className="p-8 text-center text-secondary flex flex-col items-center justify-center">
            <Activity className="animate-spin mb-2 text-brand-ink" size={20} />
            <span className="text-xs">Loading AI Keys...</span>
          </div>
        ) : keys.length === 0 ? (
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
              <div key={k._id} className="bg-surface border border-line p-4 rounded-2xl flex flex-col justify-between hover:border-brand/50 transition-all shadow-sm">
                <div className="flex justify-between items-start mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-xl border ${getProviderColor(k.provider)}`}>
                      <Activity size={16} />
                    </div>
                    <div>
                      <h4 className="font-heading font-bold text-primary capitalize text-xs">
                        {k.provider} {k.name ? `- ${k.name}` : ''}
                      </h4>
                      <p className="text-[13px] text-secondary mt-0.5">
                        {k.modelId ? k.modelId : (k.apiKey.substring(0, 8) + '•••••••••••')}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => handleToggle(k._id, k.isActive)}
                    className={`${k.isActive ? 'text-emerald-700 dark:text-emerald-300' : 'text-secondary'} transition-transform`}
                    title={k.isActive ? "Active (Click to disable)" : "Disabled (Click to activate)"}
                  >
                    {k.isActive ? <CheckCircle size={18} /> : <XCircle size={18} />}
                  </button>
                </div>
                
                <div className="flex items-center justify-between mt-auto pt-3 border-t border-line">
                  <div className="text-[13px] font-bold text-secondary">
                    <span className="text-brand-ink">{k.sentToday}</span> / {k.dailyLimit} req today
                  </div>
                  <button 
                    onClick={() => handleDelete(k._id)}
                    className="p-1.5 text-secondary hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
