'use client';

import React from 'react';
import { format } from 'date-fns';
import { Check } from 'lucide-react';
import { COMPANY } from '@/lib/companyInfo';
import { INJAAZH_LOGO_BASE64 } from '@/lib/brandLogo';
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  paragraphs,
  scopeSentence,
  type DocFeature,
  type RequirementDoc,
} from '@/lib/requirements/document';

/**
 * The requirements document itself: one sheet, used by the client page, the form preview,
 * print and the PDF. It lays itself out by its own width (container queries), so the PDF
 * copy looks the same whatever screen it is made on.
 *
 * `data-block` marks what must not be cut across two pages, `data-keep` a heading that
 * stays with the block after it.
 */

/** Bangla letters come from the reader's own device, after the page font. */
const FONT =
  'var(--font-public), "Nirmala UI", "Noto Sans Bengali", "Bangla Sangam MN", "Kohinoor Bangla", system-ui, sans-serif';

const sheetStyle = {
  '--font-sans': FONT,
  '--font-heading': FONT,
  fontFamily: FONT,
  colorScheme: 'light',
} as React.CSSProperties;

const longDate = (value?: string | Date) => format(new Date(value || new Date()), 'd MMMM yyyy');

function SectionTitle({ children, note }: { children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div data-block data-keep className="break-after-avoid pb-4 pt-10">
      <h2 className="text-[21px] font-bold leading-snug text-slate-900">{children}</h2>
      {note && <p className="mt-1 max-w-[62ch] text-[14px] leading-relaxed text-slate-600">{note}</p>}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] leading-snug text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function FeatureRow({ feature }: { feature: DocFeature }) {
  const exception = feature.status && STATUS_LABEL[feature.status];
  return (
    <li
      data-block
      className="grid break-inside-avoid gap-x-8 gap-y-1 border-t border-slate-200 py-3 @xl:grid-cols-[minmax(0,1fr)_9.5rem]"
    >
      <div className="min-w-0">
        <p className="text-[15px] font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere]">{feature.title}</p>
        {feature.description && (
          <p className="mt-0.5 max-w-[62ch] whitespace-pre-line text-[14px] leading-relaxed text-slate-600 [overflow-wrap:anywhere]">
            {feature.description}
          </p>
        )}
      </div>
      <p className="text-[14px] leading-snug text-slate-600 @xl:pt-px @xl:text-right">
        {PRIORITY_LABEL[feature.priority || 'Must Have']}
        {exception && (
          <>
            <span className="@xl:hidden">, </span>
            <span className="font-semibold text-amber-800 @xl:block">{exception}</span>
          </>
        )}
      </p>
    </li>
  );
}

export interface RequirementDocumentProps {
  doc: RequirementDoc;
  /** What the client can do in the approval box, on the web page only. */
  signAction?: React.ReactNode;
  /** Keeps link targets unique when the document is on the page twice (the hidden PDF copy). */
  idPrefix?: string;
}

export default function RequirementDocument({ doc, signAction, idPrefix = '' }: RequirementDocumentProps) {
  const modules = Array.isArray(doc.modules) ? doc.modules : [];
  const needs = Array.isArray(doc.clientPrerequisites) ? doc.clientPrerequisites : [];
  const exclusions = Array.isArray(doc.outOfScope) ? doc.outOfScope : [];
  const tech = Array.isArray(doc.techStack) ? doc.techStack : [];
  const summary = paragraphs(doc.executiveSummary);
  const received = needs.filter((n) => n.provided).length;
  const hasExceptions = modules.some((m) => (m.features || []).some((f) => f.status && STATUS_LABEL[f.status]));

  const companyName = doc.companyName || COMPANY.name;
  const isApproved = doc.status === 'Approved';
  const wantsChanges = doc.status === 'Changes Requested';
  const signoff = doc.clientSignoff;

  return (
    <article style={sheetStyle} className="requirement-sheet @container bg-white tracking-normal text-slate-900">
      <div className="px-5 pb-10 pt-7 @xl:px-14 @xl:pt-12 print:p-0!">
        {/* Who it is from */}
        <div data-block className="flex flex-col gap-5 @xl:flex-row @xl:items-start @xl:justify-between">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={INJAAZH_LOGO_BASE64} alt={companyName} className="h-11 w-auto self-start object-contain" />
          <address className="text-[13px] not-italic leading-relaxed text-slate-600 @xl:max-w-[19rem] @xl:text-right">
            <span className="block font-semibold text-slate-900">{companyName}</span>
            {COMPANY.address && (
              <span className="block text-balance">
                {/* Breaks after a comma, never inside "Pabna Sadar" */}
                {COMPANY.address.split(', ').map((part, i, all) => (
                  <React.Fragment key={part}>
                    <span className="whitespace-nowrap">{part}{i < all.length - 1 ? ',' : ''}</span>{' '}
                  </React.Fragment>
                ))}
              </span>
            )}
            <span className="block">{doc.companyEmail || COMPANY.email}</span>
            <span className="block">{doc.companyWebsite || COMPANY.website}</span>
          </address>
        </div>

        {/* What it is */}
        <div data-block className="pt-10 @xl:pt-14">
          <p className="text-[15px] font-semibold text-[#6324FC]">Project requirements</p>
          <h1 className="mt-1 max-w-[24ch] text-balance text-[28px] font-bold leading-[1.18] text-slate-900 [overflow-wrap:anywhere] @xl:text-[36px]">
            {doc.title || 'Project title'}
          </h1>
          <p className="mt-3 text-[16px] leading-relaxed text-slate-600">
            Prepared for{' '}
            <span className="font-semibold text-slate-900">
              {doc.clientName || 'client name'}
              {doc.clientCompany ? `, ${doc.clientCompany}` : ''}
            </span>
          </p>
          <p className="text-[14px] leading-relaxed text-slate-600 [overflow-wrap:anywhere]">
            {[doc.clientEmail, doc.clientPhone].filter(Boolean).join(', ')}
          </p>
        </div>

        <dl
          data-block
          className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-slate-300 py-4 @xl:grid-cols-[1.2fr_0.6fr_1.4fr_1.6fr]"
        >
          <Fact label="Document">{doc.docNumber || 'Set when saved'}</Fact>
          <Fact label="Version">{doc.version || 'v1.0'}</Fact>
          <Fact label="Date">{longDate(doc.createdAt)}</Fact>
          {doc.timelineEstimate && <Fact label="Timeline">{doc.timelineEstimate}</Fact>}
        </dl>

        {/* About */}
        {(summary.length > 0 || doc.targetAudience) && (
          <section>
            <SectionTitle>About this project</SectionTitle>
            <div className="max-w-[68ch] space-y-3 text-[15px] leading-relaxed text-slate-700">
              {summary.map((p, i) => (
                <p key={i} data-block className="whitespace-pre-line [overflow-wrap:anywhere]">
                  {p}
                </p>
              ))}
              {doc.targetAudience && (
                <p data-block>
                  <span className="font-semibold text-slate-900">Who will use it:</span> {doc.targetAudience}
                </p>
              )}
            </div>
          </section>
        )}

        {/* Scope */}
        {modules.length > 0 && (
          <section>
            <SectionTitle
              note={
                <>
                  {scopeSentence(modules)}
                  {hasExceptions && ' A feature is included unless it says otherwise beside it.'}
                </>
              }
            >
              What we will build
            </SectionTitle>

            {modules.length > 3 && (
              <ol data-block className="mb-2 grid gap-x-10 border-b border-slate-200 pb-5 text-[15px] @xl:grid-cols-2">
                {modules.map((m, i) => (
                  <li key={i} className="flex gap-3 py-1 leading-snug">
                    <span className="w-5 shrink-0 tabular-nums text-slate-500">{i + 1}</span>
                    <a href={`#${idPrefix}module-${i + 1}`} className="min-w-0 text-slate-900 underline-offset-4 hover:underline [overflow-wrap:anywhere]">
                      {m.name}
                    </a>
                  </li>
                ))}
              </ol>
            )}

            {modules.map((m, i) => (
              <section key={i} id={`${idPrefix}module-${i + 1}`} className="scroll-mt-20 pt-6 first-of-type:pt-0">
                <div data-block data-keep={(m.features || []).length > 0 || undefined} className="flex gap-3 break-after-avoid pb-3">
                  <span className="w-5 shrink-0 text-[17px] font-bold tabular-nums leading-snug text-[#6324FC]">{i + 1}</span>
                  <div className="min-w-0">
                    <h3 className="text-[17px] font-bold leading-snug text-slate-900 [overflow-wrap:anywhere]">{m.name}</h3>
                    {m.description && (
                      <p className="mt-0.5 max-w-[62ch] whitespace-pre-line text-[14px] leading-relaxed text-slate-600 [overflow-wrap:anywhere]">
                        {m.description}
                      </p>
                    )}
                  </div>
                </div>
                {(m.features || []).length > 0 && (
                  <ul className="@xl:pl-8">
                    {m.features.map((f, j) => (
                      <FeatureRow key={j} feature={f} />
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </section>
        )}

        {/* Needs */}
        {needs.length > 0 && (
          <section>
            <SectionTitle
              note={
                received === needs.length
                  ? 'We have received everything on this list. Thank you.'
                  : received > 0
                    ? `We have ${received} of ${needs.length}. Work on some parts can only start once we have the rest.`
                    : 'Work on some parts can only start once we have these.'
              }
            >
              What we need from you
            </SectionTitle>
            <ul>
              {needs.map((n, i) => (
                <li key={i} data-block className="flex break-inside-avoid gap-3 border-t border-slate-200 py-3">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] ${
                      n.provided ? 'bg-emerald-700 text-white' : 'border-[1.5px] border-slate-400'
                    }`}
                  >
                    {n.provided && <Check size={13} strokeWidth={3} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere]">{n.title}</p>
                    {n.notes && <p className="mt-0.5 text-[14px] leading-relaxed text-slate-600 [overflow-wrap:anywhere]">{n.notes}</p>}
                  </div>
                  <span className={`shrink-0 text-[14px] leading-snug ${n.provided ? 'text-emerald-800' : 'text-slate-600'}`}>
                    {n.provided ? 'Received' : 'Needed'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Exclusions */}
        {exclusions.length > 0 && (
          <section>
            <SectionTitle note="These are outside this project. We can plan them separately if you need them.">Not included</SectionTitle>
            <ul className="max-w-[68ch] list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-slate-700 marker:text-slate-400">
              {exclusions.map((item, i) => (
                <li key={i} data-block className="break-inside-avoid [overflow-wrap:anywhere]">
                  {item}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Technology */}
        {tech.length > 0 && (
          <section>
            <SectionTitle>Technology</SectionTitle>
            <p data-block className="max-w-[68ch] text-[15px] leading-relaxed text-slate-700">
              We will build it with {tech.length > 1 ? `${tech.slice(0, -1).join(', ')} and ${tech[tech.length - 1]}` : tech[0]}.
            </p>
          </section>
        )}

        {/* Approval */}
        <section>
          <SectionTitle>Approval</SectionTitle>
          <div data-block className="grid break-inside-avoid gap-x-10 gap-y-8 @xl:grid-cols-2">
            <div className="flex flex-col">
              <p className="text-[14px] text-slate-600">Prepared by</p>
              <p className="mt-1 text-[16px] font-bold text-slate-900">{companyName}</p>
              <p className="mt-auto border-t border-slate-300 pt-2 text-[14px] text-slate-600 @xl:mt-auto">{longDate(doc.createdAt)}</p>
            </div>

            <div className="flex flex-col">
              <p className="text-[14px] text-slate-600">{isApproved ? 'Approved by' : 'Approval by'}</p>
              {isApproved ? (
                <>
                  <p className="mt-1 text-[16px] font-bold text-slate-900 [overflow-wrap:anywhere]">{signoff?.approvedBy || doc.clientName}</p>
                  {signoff?.feedbackNotes && (
                    <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-slate-700 [overflow-wrap:anywhere]">{signoff.feedbackNotes}</p>
                  )}
                  <p className="mt-4 flex items-center gap-1.5 border-t border-slate-300 pt-2 text-[14px] font-semibold text-emerald-800">
                    <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                    {signoff?.approvedAt ? `Approved online on ${longDate(signoff.approvedAt)}` : 'Approved online'}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1 text-[16px] font-bold text-slate-900 [overflow-wrap:anywhere]">
                    {doc.clientName || 'Client name'}
                    {doc.clientCompany ? `, ${doc.clientCompany}` : ''}
                  </p>
                  {wantsChanges && (
                    <div className="mt-2 text-[14px] leading-relaxed text-slate-700">
                      <p className="font-semibold text-amber-800">
                        Changes requested{signoff?.approvedBy ? ` by ${signoff.approvedBy}` : ''}
                      </p>
                      {signoff?.feedbackNotes && <p className="whitespace-pre-line [overflow-wrap:anywhere]">{signoff.feedbackNotes}</p>}
                    </div>
                  )}
                  {signAction && <div className="mt-3 print:hidden">{signAction}</div>}
                  <div className={`mt-14 grid grid-cols-[2fr_1fr] gap-4 text-[14px] text-slate-600 ${signAction ? 'hidden print:grid' : ''}`}>
                    <span className="border-t border-slate-400 pt-2">Signature</span>
                    <span className="border-t border-slate-400 pt-2">Date</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </article>
  );
}
