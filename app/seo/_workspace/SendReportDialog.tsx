'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Mail, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Tabs } from '@/components/ui/page';
import { emailSeoReport, getReportSender, noteWhatsappDelivery } from '@/app/actions/seoReportActions';
import { clientPath, emailDraft, whatsappDraft } from '@/lib/seo/report';
import ReportDialog from './ReportDialog';

const labelClass = 'mb-1 block text-xs font-bold text-primary';

/** The person reads and changes the words, then sends. Nothing goes out when this opens. */
export default function SendReportDialog({ project, report, onClose, onSent }: { project: any; report: any; onClose: () => void; onSent: (project: any) => void }) {
  const [way, setWay] = useState<'email' | 'whatsapp'>(project.clientEmail ? 'email' : 'whatsapp');
  const [sender, setSender] = useState<{ from: string; name: string } | null>(null);
  const link = `${window.location.origin}${clientPath(project.slug, project.shareKey, report.reportId)}`;
  const [mail, setMail] = useState(() => ({ to: project.clientEmail || '', ...emailDraft(project.clientName, report.sprintTitle, report.content, '') }));
  const [chat, setChat] = useState(() => whatsappDraft(project.clientName, report.content, link));
  const [copied, setCopied] = useState(false);
  const [taken, setTaken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    getReportSender()
      .catch(() => ({ from: '', name: '' }))
      .then((s) => {
        if (gone) return;
        setSender(s);
        // The name goes under the letter, unless the person has started to write.
        const unsigned = emailDraft(project.clientName, report.sprintTitle, report.content, '').message;
        setMail((m) => (m.message === unsigned ? { ...m, message: emailDraft(project.clientName, report.sprintTitle, report.content, `${s.name || 'The team'}\nInjaazh Global`).message } : m));
      });
    return () => {
      gone = true;
    };
  }, [project.clientName, report.sprintTitle, report.content]);

  const finish = async (work: () => ReturnType<typeof noteWhatsappDelivery>) => {
    setBusy(true);
    setError('');
    try {
      const res = await work();
      if (!res.success) return setError(res.error);
      toast.success(res.message);
      onSent(res.project);
    } catch {
      setError('No answer from the ERP. Look at the report in the list before you send again: it may have gone out.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(chat);
      setCopied(true);
      setTaken(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('The message could not be copied. Select the text and copy it yourself.');
    }
  };

  return (
    <ReportDialog title={`Send to ${project.clientName}`} onClose={() => !busy && onClose()}>
      <Tabs label="How to send" value={way} onChange={(v) => { setWay(v); setError(''); }} items={[{ id: 'email', label: 'Email' }, { id: 'whatsapp', label: 'WhatsApp' }]} />

      {way === 'email' ? (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void finish(() => emailSeoReport(project._id, report._id, mail));
          }}
        >
          {sender && !sender.from && (
            <p role="status" className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">Email is not set up in the ERP yet. Fill in the mail account under Settings, or send it on WhatsApp.</p>
          )}
          <div>
            <label htmlFor="send-to" className={labelClass}>To</label>
            <input id="send-to" type="email" required value={mail.to} onChange={(e) => setMail({ ...mail, to: e.target.value })} className="control" />
          </div>
          <div>
            <label htmlFor="send-subject" className={labelClass}>Subject</label>
            <input id="send-subject" required maxLength={200} value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value })} className="control" />
          </div>
          <div>
            <label htmlFor="send-message" className={labelClass}>Message</label>
            <textarea id="send-message" required rows={10} maxLength={5000} value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} className="control" />
            <p className="mt-1.5 text-xs text-secondary">The button &quot;Open the report&quot; is added above the last lines.{sender?.from ? ` It goes out from ${sender.from}, and the answer comes back there.` : ''}</p>
          </div>
          {error && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
          <button type="submit" disabled={busy || !sender?.from} className="btn btn-primary w-full">
            {busy ? <Loader2 className="animate-spin" /> : <Mail />} {busy ? 'Sending' : 'Send email'}
          </button>
        </form>
      ) : (
        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="send-chat" className={labelClass}>Message</label>
            <textarea id="send-chat" rows={7} value={chat} onChange={(e) => setChat(e.target.value)} className="control" />
          </div>
          {error && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={copy} className="btn btn-quiet">{copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy message'}</button>
            <a href={`https://wa.me/?text=${encodeURIComponent(chat)}`} target="_blank" rel="noopener noreferrer" onClick={() => setTaken(true)} className="btn btn-primary"><MessageCircle /> Open WhatsApp</a>
          </div>
          <p className="text-xs text-secondary">WhatsApp asks who it is for. You press Send there.</p>
          {taken && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <span className="mr-auto text-xs text-primary">Did it go out?</span>
              <button type="button" disabled={busy} onClick={() => finish(() => noteWhatsappDelivery(project._id, report._id))} className="btn btn-soft btn-sm">{busy ? <Loader2 className="animate-spin" /> : <Check />} Yes, I sent it</button>
            </div>
          )}
        </div>
      )}
    </ReportDialog>
  );
}
