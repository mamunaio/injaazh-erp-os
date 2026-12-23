'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, Check, ExternalLink, Loader2, Plus, Send, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import CustomSelect, { type CustomSelectOption } from '@/components/ui/CustomSelect';
import { PageHeader, Panel, Tabs, fieldClass, primaryButton, quietButton } from '@/components/ui/page';
import { createRequirement, updateRequirement } from '@/app/actions/requirementActions';
import RequirementDocument from './RequirementDocument';
import {
  findBlockingIssues,
  findGaps,
  scopeSentence,
  type DocFeature,
  type DocModule,
  type DocPrerequisite,
  type FormIssue,
  type RequirementDoc,
} from '@/lib/requirements/document';
import { STARTER_EXCLUSIONS, STARTER_MODULES, STARTER_NEEDS, findOldSampleText } from '@/lib/requirements/starters';

const PRIORITY_OPTIONS: CustomSelectOption[] = [
  { value: 'Must Have', label: 'Must have', color: '#D2478A' },
  { value: 'Should Have', label: 'Should have', color: '#BF7A10' },
  { value: 'Nice to Have', label: 'Nice to have', color: '#1A9A6C' },
];

const STATUS_OPTIONS: CustomSelectOption[] = [
  { value: 'Included', label: 'Included', color: '#1A9A6C' },
  { value: 'Future Scope', label: 'Later phase', color: '#8E6BD0' },
  { value: 'Optional Add-on', label: 'Optional extra', color: '#3B7DD8' },
];

const EMPTY_FEATURE: DocFeature = { title: '', description: '', priority: 'Must Have', status: 'Included' };
const emptyModule = (): DocModule => ({ name: '', description: '', features: [{ ...EMPTY_FEATURE }] });

const areaClass = `${fieldClass} resize-y py-2.5 leading-relaxed`;
const labelClass = 'mb-1.5 block text-xs font-semibold text-primary';
const iconButton =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-secondary transition-colors hover:bg-surface-elevated hover:text-primary disabled:opacity-35';
const addChip =
  'inline-flex min-h-10 items-center gap-1.5 rounded-full border border-dashed border-line bg-surface px-3.5 text-xs font-medium text-secondary transition-colors hover:border-brand-ink hover:text-primary';

/** Puts `item` in place of the entry at `index`, without touching the original list. */
const replaceAt = <T,>(items: T[], index: number, item: T) => items.map((x, i) => (i === index ? item : x));
const removeAt = <T,>(items: T[], index: number) => items.filter((_, i) => i !== index);

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-[13px] leading-snug text-secondary">{hint}</p>}
    </div>
  );
}

function toForm(data?: any) {
  return {
    title: data?.title || '',
    docNumber: data?.docNumber || '',
    version: data?.version || 'v1.0',
    executiveSummary: data?.executiveSummary || '',
    targetAudience: data?.targetAudience || '',
    timelineEstimate: data?.timelineEstimate || '',
    clientName: data?.clientName || '',
    clientCompany: data?.clientCompany || '',
    clientEmail: data?.clientEmail || '',
    clientPhone: data?.clientPhone || '',
    techStack: (data?.techStack || []) as string[],
    modules: (data?.modules || []) as DocModule[],
    clientPrerequisites: (data?.clientPrerequisites || []) as DocPrerequisite[],
    outOfScope: (data?.outOfScope || []) as string[],
  };
}

type FormState = ReturnType<typeof toForm>;

export default function RequirementBuilderClient({ initialData }: { initialData?: any }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => toForm(initialData));
  const [saved] = useState(() => JSON.stringify(toForm(initialData)));
  const [view, setView] = useState<'write' | 'preview'>('write');
  const [techInput, setTechInput] = useState('');
  const [saveTried, setSaveTried] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const leavingRef = useRef(false);
  const uid = useId();

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key: 'title' | 'docNumber' | 'version' | 'executiveSummary' | 'targetAudience' | 'timelineEstimate' | 'clientName' | 'clientCompany' | 'clientEmail' | 'clientPhone') => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value),
  });

  const status: string = initialData?.status || 'Draft';
  const isDirty = JSON.stringify(form) !== saved || techInput.trim() !== '';

  useEffect(() => {
    if (!isDirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!leavingRef.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  // --- Technology: what is typed counts even if "Add" was never pressed
  const withTypedTech = (tags: string[]) => {
    const typed = techInput.split(',').map((t) => t.trim()).filter(Boolean);
    return [...tags, ...typed.filter((t, i) => !tags.includes(t) && typed.indexOf(t) === i)];
  };
  const commitTech = () => {
    if (!techInput.trim()) return;
    set('techStack', withTypedTech(form.techStack));
    setTechInput('');
  };

  // --- Modules and features
  const setModule = (i: number, change: Partial<DocModule>) =>
    setForm((f) => ({ ...f, modules: replaceAt(f.modules, i, { ...f.modules[i], ...change }) }));
  const setFeature = (i: number, j: number, change: Partial<DocFeature>) =>
    setModule(i, { features: replaceAt(form.modules[i].features, j, { ...form.modules[i].features[j], ...change }) });
  const moveModule = (i: number, by: -1 | 1) => {
    const next = [...form.modules];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    set('modules', next);
  };
  const setNeed = (i: number, change: Partial<DocPrerequisite>) =>
    set('clientPrerequisites', replaceAt(form.clientPrerequisites, i, { ...form.clientPrerequisites[i], ...change }));

  /** The document as it will be saved: no empty rows. */
  const cleanDoc = useMemo<RequirementDoc>(() => {
    const has = (v?: string) => !!v?.trim();
    return {
      ...form,
      techStack: withTypedTech(form.techStack),
      modules: form.modules.filter((m) => has(m.name)).map((m) => ({ ...m, features: (m.features || []).filter((f) => has(f.title)) })),
      clientPrerequisites: form.clientPrerequisites.filter((p) => has(p.title)),
      outOfScope: form.outOfScope.filter(has),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, techInput]);

  // Shown after the first try to save, and gone as soon as each one is fixed.
  const issues = useMemo<FormIssue[]>(() => (saveTried ? findBlockingIssues(form) : []), [form, saveTried]);
  const gaps = useMemo(() => findGaps(form), [form]);
  const oldSamples = useMemo(() => findOldSampleText(form), [form]);
  const unusedModules = STARTER_MODULES.filter((s) => !form.modules.some((m) => m.name === s.name));
  const unusedNeeds = STARTER_NEEDS.filter((s) => !form.clientPrerequisites.some((p) => p.title === s.title));
  const unusedExclusions = STARTER_EXCLUSIONS.filter((s) => !form.outOfScope.includes(s));

  const goTo = (field: string) => {
    setView('write');
    // The form may just have come back from the preview.
    setTimeout(() => {
      const el = document.getElementById(field);
      el?.scrollIntoView({ block: 'center' });
      el?.focus({ preventScroll: true });
    }, 60);
  };

  const save = async (nextStatus: string) => {
    const found = findBlockingIssues(form);
    setSaveTried(true);
    if (found.length > 0) {
      toast.error(found.length === 1 ? found[0].message : `${found[0].message}, and ${found.length - 1} more to fix`);
      goTo(found[0].field);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = { ...cleanDoc, status: nextStatus };
      const res = initialData?._id ? await updateRequirement(initialData._id, payload) : await createRequirement(payload);
      if (res.success) {
        leavingRef.current = true;
        toast.success(initialData?._id ? 'Changes saved' : 'Document created');
        router.push('/requirements');
      } else {
        toast.error(res.error || 'The document was not saved. Please try again.');
      }
    } catch (err: any) {
      toast.error(err.message || 'The document was not saved. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const issueFor = (field: string) => issues.some((i) => i.field === field) || undefined;
  const badge = (field: string) => (issueFor(field) ? 'border-rose-600 dark:border-rose-400' : '');
  const sent = status !== 'Draft';
  const saveButtons = !initialData ? (
    <>
      <button type="button" onClick={() => save('Draft')} disabled={isSubmitting} className={quietButton}>
        Save draft
      </button>
      <button type="button" onClick={() => save('Sent')} disabled={isSubmitting} className={primaryButton}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save and mark as sent
      </button>
    </>
  ) : (
    <>
      {(status === 'Draft' || status === 'Changes Requested' || status === 'Approved') && (
        <button type="button" onClick={() => save('Sent')} disabled={isSubmitting} className={quietButton}>
          <Send className="h-4 w-4" /> {status === 'Draft' ? 'Save and mark as sent' : 'Save, ask for approval again'}
        </button>
      )}
      <button type="button" onClick={() => save(status)} disabled={isSubmitting} className={primaryButton}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} {status === 'Draft' ? 'Save draft' : 'Save changes'}
      </button>
    </>
  );

  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-5 text-primary">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <Link href="/requirements" aria-label="Back to requirements" className={iconButton}>
              <ArrowLeft className="h-5 w-5" />
            </Link>
            {initialData ? 'Edit requirements' : 'New requirements document'}
          </span>
        }
      >
        <Tabs
          label="Form or preview"
          items={[
            { id: 'write', label: 'Write' },
            { id: 'preview', label: 'Preview' },
          ]}
          value={view}
          onChange={setView}
        />
        {initialData?.slug && (
          <Link href={`/requirements/${initialData.slug}`} target="_blank" className={quietButton}>
            <ExternalLink className="h-4 w-4" /> Client page
          </Link>
        )}
        {saveButtons}
      </PageHeader>

      {status === 'Approved' && (
        <p className="rounded-2xl border border-line bg-surface p-4 text-xs leading-relaxed">
          <span className="font-semibold">{initialData?.clientSignoff?.approvedBy || 'The client'} has approved this document.</span> If you change what was
          agreed, save it and ask for approval again.
        </p>
      )}

      {oldSamples.length > 0 && (
        <div className="flex gap-3 rounded-2xl border border-amber-600/40 bg-surface p-4 text-xs leading-relaxed">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
          <div className="min-w-0">
            <p className="font-semibold">Check this text before the client reads it</p>
            <p className="text-secondary">The old form filled in these lines by itself. Keep them only if they are true for this project.</p>
            <ul className="mt-1 list-disc pl-5 text-secondary">
              {oldSamples.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {view === 'preview' ? (
        <div className="mx-auto max-w-[794px] overflow-hidden rounded-sm shadow-[0_1px_4px_rgba(13,38,41,0.2)]">
          <RequirementDocument
            doc={{ ...cleanDoc, status, createdAt: initialData?.createdAt, companyName: initialData?.companyName, companyEmail: initialData?.companyEmail, companyWebsite: initialData?.companyWebsite, clientSignoff: initialData?.clientSignoff }}
            idPrefix="preview-"
          />
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-5">
            {/* Project */}
            <Panel title="Project">
              <div className="space-y-4">
                <Field id="req-title" label="Project title">
                  <input id="req-title" type="text" placeholder="For example: Online store for Green Leaf" aria-invalid={issueFor('req-title')} className={`${fieldClass} ${badge('req-title')}`} {...text('title')} />
                </Field>
                <Field id="req-summary" label="What the project is about" hint="In plain words: what the client wants and why. Leave an empty line to start a new paragraph.">
                  <textarea id="req-summary" rows={5} className={areaClass} {...text('executiveSummary')} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="req-audience" label="Who will use it (optional)">
                    <input id="req-audience" type="text" placeholder="For example: customers and shop staff" className={fieldClass} {...text('targetAudience')} />
                  </Field>
                  <Field id="req-timeline" label="Timeline">
                    <input id="req-timeline" type="text" placeholder="For example: 8 weeks from approval" className={fieldClass} {...text('timelineEstimate')} />
                  </Field>
                  <Field id="req-number" label="Document number">
                    <input id="req-number" type="text" placeholder="Set when saved" className={fieldClass} {...text('docNumber')} />
                  </Field>
                  <Field id="req-version" label="Version">
                    <input id="req-version" type="text" className={fieldClass} {...text('version')} />
                  </Field>
                </div>
              </div>
            </Panel>

            {/* Client */}
            <Panel title="Client">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="req-client-name" label="Name">
                  <input id="req-client-name" type="text" autoComplete="off" aria-invalid={issueFor('req-client-name')} className={`${fieldClass} ${badge('req-client-name')}`} {...text('clientName')} />
                </Field>
                <Field id="req-client-company" label="Company (optional)">
                  <input id="req-client-company" type="text" autoComplete="off" className={fieldClass} {...text('clientCompany')} />
                </Field>
                <Field id="req-client-email" label="Email">
                  <input id="req-client-email" type="email" autoComplete="off" aria-invalid={issueFor('req-client-email')} className={`${fieldClass} ${badge('req-client-email')}`} {...text('clientEmail')} />
                </Field>
                <Field id="req-client-phone" label="Phone (optional)">
                  <input id="req-client-phone" type="tel" autoComplete="off" className={fieldClass} {...text('clientPhone')} />
                </Field>
              </div>
            </Panel>

            {/* Modules */}
            <Panel title="What you will build">
              <p className="-mt-2 mb-4 text-xs text-secondary">
                {form.modules.length ? scopeSentence(cleanDoc.modules) || 'Name the module to count it.' : 'Group the features into modules, such as "Online payments".'}
              </p>
              <div className="space-y-5">
                {form.modules.map((m, i) => (
                  <section key={i} aria-label={`Module ${i + 1}`} className="rounded-2xl border border-line bg-surface-raised p-3 sm:p-4">
                    <div className="flex items-end gap-1">
                      <div className="min-w-0 flex-1">
                        <label htmlFor={`req-module-${i}`} className={labelClass}>
                          Module {i + 1}
                        </label>
                        <input
                          id={`req-module-${i}`}
                          type="text"
                          placeholder="Name of the module"
                          aria-invalid={issueFor(`req-module-${i}`)}
                          className={`${fieldClass} font-semibold ${badge(`req-module-${i}`)}`}
                          value={m.name}
                          onChange={(e) => setModule(i, { name: e.target.value })}
                        />
                      </div>
                      <button type="button" onClick={() => moveModule(i, -1)} disabled={i === 0} aria-label={`Move module ${i + 1} up`} title="Move up" className={`${iconButton} max-sm:hidden`}>
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => moveModule(i, 1)} disabled={i === form.modules.length - 1} aria-label={`Move module ${i + 1} down`} title="Move down" className={`${iconButton} max-sm:hidden`}>
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => set('modules', removeAt(form.modules, i))} aria-label={`Delete module ${i + 1}`} title="Delete" className={iconButton}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      aria-label={`What module ${i + 1} is for`}
                      placeholder="What it is for, in one line (optional)"
                      className={`${fieldClass} mt-2`}
                      value={m.description || ''}
                      onChange={(e) => setModule(i, { description: e.target.value })}
                    />

                    <ul className="mt-4 divide-y divide-line border-y border-line">
                      {(m.features || []).map((f, j) => (
                        <li key={j} className="grid gap-2 py-3 md:grid-cols-[minmax(0,1fr)_auto]">
                          <div className="min-w-0 space-y-2">
                            <input
                              id={`req-feature-${i}-${j}`}
                              type="text"
                              aria-label={`Feature ${j + 1} in module ${i + 1}`}
                              placeholder={`Feature ${j + 1}`}
                              aria-invalid={issueFor(`req-feature-${i}-${j}`)}
                              className={`${fieldClass} ${badge(`req-feature-${i}-${j}`)}`}
                              value={f.title}
                              onChange={(e) => setFeature(i, j, { title: e.target.value })}
                            />
                            <textarea
                              rows={2}
                              aria-label={`Details of feature ${j + 1} in module ${i + 1}`}
                              placeholder="What the client gets (optional)"
                              className={areaClass}
                              value={f.description || ''}
                              onChange={(e) => setFeature(i, j, { description: e.target.value })}
                            />
                          </div>
                          <div className="flex flex-wrap items-start gap-2 md:w-[172px] md:flex-col">
                            <CustomSelect value={f.priority || 'Must Have'} onChange={(v) => setFeature(i, j, { priority: v as DocFeature['priority'] })} options={PRIORITY_OPTIONS} size="sm" minWidth={172} className="min-w-[140px] flex-1 md:w-full md:flex-none" triggerClassName="min-h-11 w-full" />
                            <CustomSelect value={f.status || 'Included'} onChange={(v) => setFeature(i, j, { status: v as DocFeature['status'] })} options={STATUS_OPTIONS} size="sm" minWidth={172} className="min-w-[140px] flex-1 md:w-full md:flex-none" triggerClassName="min-h-11 w-full" />
                            <button
                              type="button"
                              onClick={() => setModule(i, { features: removeAt(m.features, j) })}
                              aria-label={`Delete feature ${j + 1} in module ${i + 1}`}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs text-secondary hover:text-rose-700 dark:hover:text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" /> Delete
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <button type="button" onClick={() => setModule(i, { features: [...(m.features || []), { ...EMPTY_FEATURE }] })} className={`${quietButton} mt-3`}>
                      <Plus className="h-4 w-4" /> Add feature
                    </button>
                  </section>
                ))}

                <div id="req-modules" tabIndex={-1} className="outline-none">
                  <button type="button" onClick={() => set('modules', [...form.modules, emptyModule()])} className={form.modules.length ? quietButton : primaryButton}>
                    <Plus className="h-4 w-4" /> Add module
                  </button>
                  {unusedModules.length > 0 && (
                    <div className="mt-4">
                      <p className="mb-2 text-xs text-secondary">Or start from a common one and change the wording:</p>
                      <div className="flex flex-wrap gap-2">
                        {unusedModules.map((s) => (
                          <button key={s.name} type="button" onClick={() => set('modules', [...form.modules, structuredClone(s)])} className={addChip}>
                            <Plus className="h-3.5 w-3.5" /> {s.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Panel>

            {/* Needs */}
            <Panel title="What you need from the client">
              <ul className="space-y-3">
                {form.clientPrerequisites.map((p, i) => (
                  <li key={i} className="grid gap-2 rounded-2xl border border-line bg-surface-raised p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] sm:items-center">
                    <input
                      id={`req-need-${i}`}
                      type="text"
                      aria-label={`Item ${i + 1}`}
                      placeholder="For example: logo files"
                      aria-invalid={issueFor(`req-need-${i}`)}
                      className={`${fieldClass} ${badge(`req-need-${i}`)}`}
                      value={p.title}
                      onChange={(e) => setNeed(i, { title: e.target.value })}
                    />
                    <input type="text" aria-label={`Note for item ${i + 1}`} placeholder="Note (optional)" className={fieldClass} value={p.notes || ''} onChange={(e) => setNeed(i, { notes: e.target.value })} />
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 px-1 text-xs">
                      <input type="checkbox" checked={!!p.provided} onChange={(e) => setNeed(i, { provided: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" />
                      Received
                    </label>
                    <button type="button" onClick={() => set('clientPrerequisites', removeAt(form.clientPrerequisites, i))} aria-label={`Delete item ${i + 1}`} className={iconButton}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className={`flex flex-wrap gap-2 ${form.clientPrerequisites.length ? 'mt-4' : ''}`}>
                <button type="button" onClick={() => set('clientPrerequisites', [...form.clientPrerequisites, { title: '', notes: '', provided: false }])} className={quietButton}>
                  <Plus className="h-4 w-4" /> Add item
                </button>
                {unusedNeeds.map((s) => (
                  <button key={s.title} type="button" onClick={() => set('clientPrerequisites', [...form.clientPrerequisites, { ...s }])} className={addChip}>
                    <Plus className="h-3.5 w-3.5" /> {s.title}
                  </button>
                ))}
              </div>
            </Panel>

            {/* Exclusions */}
            <Panel title="Not included">
              <p className="-mt-2 mb-3 text-xs text-secondary">Write down what this project leaves out, so nobody is surprised later.</p>
              <ul className="space-y-2">
                {form.outOfScope.map((item, i) => (
                  <li key={i} className="flex gap-1">
                    <input type="text" aria-label={`Not included, line ${i + 1}`} className={fieldClass} value={item} onChange={(e) => set('outOfScope', replaceAt(form.outOfScope, i, e.target.value))} />
                    <button type="button" onClick={() => set('outOfScope', removeAt(form.outOfScope, i))} aria-label={`Delete line ${i + 1}`} className={iconButton}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className={`flex flex-wrap gap-2 ${form.outOfScope.length ? 'mt-4' : ''}`}>
                <button id="req-exclusions" type="button" onClick={() => set('outOfScope', [...form.outOfScope, ''])} className={quietButton}>
                  <Plus className="h-4 w-4" /> Add line
                </button>
                {unusedExclusions.map((s) => (
                  <button key={s} type="button" onClick={() => set('outOfScope', [...form.outOfScope, s])} className={addChip}>
                    <Plus className="h-3.5 w-3.5" /> {s}
                  </button>
                ))}
              </div>
            </Panel>

            {/* Technology */}
            <Panel title="Technology (optional)">
              <div className="flex flex-wrap items-center gap-2">
                {form.techStack.map((t) => (
                  <span key={t} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-surface-raised pl-3.5 pr-1 text-xs font-medium">
                    {t}
                    <button type="button" onClick={() => set('techStack', form.techStack.filter((x) => x !== t))} aria-label={`Remove ${t}`} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-secondary hover:bg-surface-elevated hover:text-primary">
                      <X className="h-4 w-4" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  id={`${uid}-tech`}
                  aria-label="Add technology"
                  placeholder="For example: Next.js, Stripe"
                  className={`${fieldClass} max-w-[280px]`}
                  value={techInput}
                  onChange={(e) => setTechInput(e.target.value)}
                  onBlur={commitTech}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTech();
                    }
                  }}
                />
              </div>
            </Panel>
          </div>

          {/* Beside the form: what is still open */}
          <aside className="space-y-3 xl:sticky xl:top-[88px]">
            <Panel title="Before you share it">
              {issues.length > 0 || gaps.length > 0 ? (
                <ul className="-mx-2">
                  {[...issues, ...gaps].map((g) => (
                    <li key={g.field + g.message}>
                      <button type="button" onClick={() => goTo(g.field)} className="flex min-h-10 w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-xs leading-snug hover:bg-surface-raised">
                        <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${issues.includes(g) ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}`} />
                        {g.message}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-start gap-2 text-xs">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" /> Every section is filled in.
                </p>
              )}
              <p className="mt-3 border-t border-line pt-3 text-[13px] leading-relaxed text-secondary">
                {sent
                  ? 'The client sees your changes as soon as you save.'
                  : 'Saving never sends an email. Send the link or the email from the Requirements list when you are ready.'}
              </p>
            </Panel>
            <div className="flex flex-wrap gap-2 xl:hidden">{saveButtons}</div>
          </aside>
        </div>
      )}
    </div>
  );
}
