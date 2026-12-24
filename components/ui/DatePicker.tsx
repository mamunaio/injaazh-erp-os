'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { keepTabInside, useLabelText, usePopup } from './usePopup';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const two = (n: number) => String(n).padStart(2, '0');

/** A day as the calendar on the wall has it, without a time zone: 2026-12-24. */
const toText = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

function toDay(value: string): Date | null {
  if (!value) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Gives a field that is drawn with a button what a form expects of an input: a name with its value,
 * and the browser's own "Please fill out this field" when it is required and empty.
 */
function FormValue({ name, value, required, onAsked }: { name?: string; value: string; required?: boolean; onAsked: () => void }) {
  if (!required) return name ? <input type="hidden" name={name} value={value} /> : null;
  return (
    <input
      name={name}
      value={value}
      required
      onChange={() => {}}
      onFocus={onAsked}
      tabIndex={-1}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
    />
  );
}

const Step = ({ label, onClick, icon: Icon }: { label: string; onClick: () => void; icon: typeof ChevronLeft }) => (
  <button type="button" aria-label={label} onClick={onClick} className="icon-btn"><Icon className="h-4 w-4" /></button>
);

export interface DatePickerProps {
  /** YYYY-MM-DD, or an ISO time of which the local day is shown. */
  value: string;
  /** Gets YYYY-MM-DD, or an empty text when the date is cleared. */
  onChange: (value: string) => void;
  className?: string;
  /** Classes of the field itself, for example `control-sm`. */
  fieldClassName?: string;
  placeholder?: string;
  name?: string;
  icon?: 'calendar' | 'clock';
  align?: 'left' | 'right' | 'auto';
  direction?: 'up' | 'down' | 'auto';
  disabled?: boolean;
  required?: boolean;
  /** First and last day that may be chosen, YYYY-MM-DD. */
  min?: string;
  max?: string;
  'aria-label'?: string;
}

export default function DatePicker({
  value,
  onChange,
  className = '',
  fieldClassName = '',
  placeholder = 'Select date',
  name,
  icon = 'calendar',
  align = 'auto',
  direction = 'auto',
  disabled = false,
  required = false,
  min,
  max,
  'aria-label': ariaLabel,
}: DatePickerProps) {
  const { open, setOpen, triggerRef, popupRef, style } = usePopup({ width: 316, align, direction });
  const boxRef = useRef<HTMLDivElement>(null);
  const label = useLabelText(boxRef, ariaLabel);
  const chosen = toDay(value);
  /** The day the keyboard stands on; its month is the one shown. */
  const [at, setAt] = useState(() => chosen ?? new Date());
  const moveFocus = useRef(false);

  const today = new Date();
  const year = at.getFullYear();
  const month = at.getMonth();
  const allowed = (day: string) => (!min || day >= min) && (!max || day <= max);

  const show = () => {
    setAt(chosen ?? new Date());
    moveFocus.current = true;
    setOpen(true);
  };

  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    popupRef.current?.querySelector<HTMLElement>('[data-day][tabindex="0"]')?.focus();
  }, [open, at, popupRef]);

  const pick = (day: string) => {
    onChange(day);
    setOpen(false);
    triggerRef.current?.focus();
  };

  /** Same day in another month, or the last one there is. */
  const toMonth = (y: number, m: number) => setAt(new Date(y, m, Math.min(at.getDate(), new Date(y, m + 1, 0).getDate())));

  const onDayKey = (e: React.KeyboardEvent) => {
    const from = toDay((e.target as HTMLElement).dataset.day ?? '') ?? at;
    const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -from.getDay(), End: 6 - from.getDay() }[e.key];
    if (days !== undefined) setAt(new Date(year, month, from.getDate() + days));
    else if (e.key === 'PageUp') toMonth(year, month - 1);
    else if (e.key === 'PageDown') toMonth(year, month + 1);
    else return;
    e.preventDefault();
    moveFocus.current = true;
  };

  const Icon = icon === 'clock' ? Clock : Calendar;
  const shown = chosen?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const firstYear = Math.min(year, today.getFullYear() - 15);
  const years = Array.from({ length: Math.max(year, today.getFullYear() + 14) - firstYear + 1 }, (_, i) => firstYear + i);

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <FormValue name={name} value={value || ''} required={required} onAsked={() => triggerRef.current?.focus()} />
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label || 'Date'}: ${shown || 'not set'}`}
        onClick={() => (open ? setOpen(false) : show())}
        className={`control relative flex items-center gap-2 text-left max-sm:gap-1 max-sm:px-2.5 max-sm:tracking-tight ${fieldClassName}`}
      >
        <span className={`min-w-0 flex-1 truncate tabular-nums ${shown ? '' : 'text-muted'}`}>{shown || placeholder}</span>
        <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-secondary" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popupRef}
            role="dialog"
            aria-label={label || 'Choose a date'}
            style={{ ...style, width: 316, maxWidth: 'calc(100vw - 24px)' }}
            onKeyDown={keepTabInside}
            onClick={(e) => e.stopPropagation()}
            className="menu overflow-y-auto p-3 select-none"
          >
            <div className="mb-2 flex items-center gap-1">
              <Step label="Previous month" icon={ChevronLeft} onClick={() => toMonth(year, month - 1)} />
              <select aria-label="Month" value={month} onChange={(e) => toMonth(year, Number(e.target.value))} className="control control-sm min-w-0 flex-[3] font-bold">
                {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
              </select>
              <select aria-label="Year" value={year} onChange={(e) => toMonth(Number(e.target.value), month)} className="control control-sm min-w-0 flex-[2] font-bold tabular-nums">
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <Step label="Next month" icon={ChevronRight} onClick={() => toMonth(year, month + 1)} />
            </div>

            <div aria-hidden="true" className="grid grid-cols-7 text-center text-[13px] font-semibold text-secondary">
              {WEEKDAYS.map((d) => <span key={d} className="py-1">{d}</span>)}
            </div>
            <div onKeyDown={onDayKey} className="grid grid-cols-7 gap-0.5">
              {Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => {
                const day = new Date(year, month, i + 1);
                const text = toText(day);
                return (
                  <button
                    key={text}
                    type="button"
                    data-day={text}
                    tabIndex={i + 1 === at.getDate() ? 0 : -1}
                    disabled={!allowed(text)}
                    aria-label={day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                    aria-pressed={!!chosen && toText(chosen) === text}
                    aria-current={toText(today) === text ? 'date' : undefined}
                    onClick={() => pick(text)}
                    style={i === 0 ? { gridColumnStart: day.getDay() + 1 } : undefined}
                    className="day"
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex gap-2 border-t border-line pt-2">
              <button type="button" disabled={!allowed(toText(today))} onClick={() => pick(toText(today))} className="btn btn-soft btn-sm flex-1">Today</button>
              {!required && value && <button type="button" onClick={() => pick('')} className="btn btn-plain btn-sm flex-1">Clear</button>}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

/** A month of a year. Value and result are YYYY-MM. */
export function MonthPicker({ value, onChange, className = '', 'aria-label': ariaLabel }: { value: string; onChange: (value: string) => void; className?: string; 'aria-label'?: string }) {
  const { open, setOpen, triggerRef, popupRef, style } = usePopup({ width: 288 });
  const boxRef = useRef<HTMLDivElement>(null);
  const label = useLabelText(boxRef, ariaLabel);
  const [y, m] = (/^\d{4}-\d{2}$/.test(value) ? value : '').split('-').map(Number);
  const [year, setYear] = useState(y || new Date().getFullYear());
  const now = new Date();

  useEffect(() => {
    if (open) (popupRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? popupRef.current?.querySelector<HTMLElement>('.day'))?.focus();
  }, [open, popupRef]);

  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label || 'Month'}: ${m ? `${MONTHS[m - 1]} ${y}` : 'not set'}`}
        onClick={() => {
          setYear(y || now.getFullYear());
          setOpen(!open);
        }}
        className="control flex items-center gap-2 text-left"
      >
        <span className={`flex-1 truncate ${m ? '' : 'text-muted'}`}>{m ? `${MONTHS[m - 1]} ${y}` : 'Select month'}</span>
        <Calendar aria-hidden="true" className="h-4 w-4 shrink-0 text-secondary" />
      </button>
      {open &&
        createPortal(
          <div ref={popupRef} role="dialog" aria-label={label || 'Choose a month'} style={{ ...style, width: 288 }} onKeyDown={keepTabInside} className="menu p-3 select-none">
            <div className="mb-2 flex items-center justify-between">
              <Step label="Previous year" icon={ChevronLeft} onClick={() => setYear(year - 1)} />
              <span aria-live="polite" className="text-sm font-bold tabular-nums">{year}</span>
              <Step label="Next year" icon={ChevronRight} onClick={() => setYear(year + 1)} />
            </div>
            <div className="grid grid-cols-3 gap-1">
              {MONTHS.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  aria-label={`${name} ${year}`}
                  aria-pressed={year === y && i + 1 === m}
                  aria-current={year === now.getFullYear() && i === now.getMonth() ? 'date' : undefined}
                  onClick={() => {
                    onChange(`${year}-${two(i + 1)}`);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className="day"
                >
                  {name.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

const HOURS = Array.from({ length: 12 }, (_, i) => i || 12);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

/** A time of day, typed into the field or chosen from the lists. Value and result are HH:mm, 24 hours. */
export function TimeField({ value, onChange, required, 'aria-label': ariaLabel }: { value: string; onChange: (value: string) => void; required?: boolean; 'aria-label': string }) {
  const { open, setOpen, triggerRef, popupRef, style } = usePopup({ width: 228, align: 'right' });
  const id = useId();
  const [h, min] = (/^\d{2}:\d{2}/.test(value) ? value : '09:00').split(':').map(Number);
  const set = (hour: number, minute: number) => onChange(`${two(hour)}:${two(minute)}`);

  useEffect(() => {
    if (!open) return;
    popupRef.current?.querySelectorAll('[aria-pressed="true"]').forEach((el) => el.scrollIntoView({ block: 'center' }));
    popupRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }, [open, popupRef]);

  const column = (label: string, items: { key: number | string; text: string; on: boolean; pick: () => void }[]) => (
    <div role="group" aria-label={label} className="custom-scrollbar flex max-h-56 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain">
      {items.map((i) => <button key={i.key} type="button" aria-pressed={i.on} onClick={i.pick} className="day shrink-0">{i.text}</button>)}
    </div>
  );

  return (
    <div className="relative">
      <input id={id} type="time" step={60} aria-label={ariaLabel} required={required} value={value} onChange={(e) => onChange(e.target.value)} className="control pr-11 tabular-nums" />
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${ariaLabel}, choose from a list`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-xl text-secondary hover:text-primary"
      >
        <Clock className="h-4 w-4" />
      </button>
      {open &&
        createPortal(
          <div ref={popupRef} role="dialog" aria-label={ariaLabel} style={{ ...style, width: 228 }} onKeyDown={keepTabInside} className="menu p-2 select-none">
            <div className="flex gap-1">
              {column('Hour', HOURS.map((n) => ({ key: n, text: String(n), on: (h % 12 || 12) === n, pick: () => set((n % 12) + (h >= 12 ? 12 : 0), min) })))}
              {column('Minute', MINUTES.map((n) => ({ key: n, text: two(n), on: min === n, pick: () => set(h, n) })))}
              {column('AM or PM', ['AM', 'PM'].map((t) => ({ key: t, text: t, on: h >= 12 === (t === 'PM'), pick: () => set((h % 12) + (t === 'PM' ? 12 : 0), min) })))}
            </div>
            <button type="button" onClick={() => { setOpen(false); triggerRef.current?.focus(); }} className="btn btn-soft btn-sm mt-2 w-full">Done</button>
          </div>,
          document.body
        )}
    </div>
  );
}
