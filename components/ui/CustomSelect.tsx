'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { useLabelText, usePopup } from './usePopup';

export interface CustomSelectOption {
  value: string;
  label: string;
  color?: string;
  badge?: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
}

export interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  /** Shown before the choice, "Status: Open". */
  labelPrefix?: string;
  placeholder?: string;
  size?: 'sm' | 'md';
  className?: string;
  triggerClassName?: string;
  minWidth?: number;
  disabled?: boolean;
  align?: 'left' | 'right' | 'auto';
  id?: string;
  'aria-label'?: string;
}

const Dot = ({ color }: { color: string }) => <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />;

/**
 * Dropdown for choices with a colour, an icon or a badge. For plain words a `<select className="control">`
 * does the same with less; both look alike, see app/controls.css.
 */
export default function CustomSelect({
  value,
  onChange,
  options,
  labelPrefix,
  placeholder = 'Select option',
  size = 'md',
  className = '',
  triggerClassName = '',
  minWidth = 160,
  disabled = false,
  align = 'auto',
  id,
  'aria-label': ariaLabel,
}: CustomSelectProps) {
  const { open, setOpen, triggerRef, popupRef, style } = usePopup({ width: minWidth, align });
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const label = useLabelText(boxRef, ariaLabel || labelPrefix);
  const listId = useId();
  const typed = useRef({ text: '', at: 0 });

  const chosenAt = options.findIndex((o) => o.value === value);
  const chosen = options[chosenAt];
  const Icon = chosen?.icon;

  const show = () => {
    setActive(Math.max(chosenAt, 0));
    setOpen(true);
  };
  const pick = (at: number) => {
    setOpen(false);
    if (options[at]) onChange(options[at].value);
  };

  useEffect(() => {
    if (open) popupRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active, popupRef]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    const to = { ArrowDown: Math.min(active + 1, last), ArrowUp: Math.max(active - 1, 0), Home: 0, End: last }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      if (open) setActive(to);
      else show();
    } else if (e.key === 'Enter' || (e.key === ' ' && Date.now() - typed.current.at > 700)) {
      e.preventDefault();
      if (open) pick(active);
      else show();
    } else if (e.key === 'Tab') {
      setOpen(false);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Typing the first letters goes to that choice.
      const now = Date.now();
      typed.current = { text: (now - typed.current.at > 700 ? '' : typed.current.text) + e.key.toLowerCase(), at: now };
      const found = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (!open) show();
      if (found >= 0) setActive(found);
    }
  };

  return (
    <div ref={boxRef} className={`relative inline-block ${className}`} id={id}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-label={label ? `${label}: ${chosen?.label ?? placeholder}` : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={(e) => {
          e.stopPropagation();
          if (open) setOpen(false);
          else show();
        }}
        onKeyDown={onKeyDown}
        className={`control ${size === 'sm' ? 'control-sm' : ''} flex items-center gap-2 text-left select-none ${triggerClassName}`}
      >
        {chosen?.color && <Dot color={chosen.color} />}
        {Icon && <Icon size={16} className="shrink-0 text-secondary" />}
        {labelPrefix && <span className="shrink-0 text-secondary">{labelPrefix}:</span>}
        <span className={`min-w-0 flex-1 truncate ${chosen ? '' : 'text-muted'}`}>{chosen ? chosen.label : placeholder}</span>
        {chosen?.badge && <span className="shrink-0 rounded-md bg-surface-raised px-1.5 text-[13px] text-secondary">{chosen.badge}</span>}
        <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        createPortal(
          <div ref={popupRef} style={style} onClick={(e) => e.stopPropagation()} className="menu flex flex-col overflow-hidden">
            <div id={listId} role="listbox" aria-label={label} className="custom-scrollbar max-h-80 overflow-y-auto overscroll-contain p-1.5">
              {options.map((o, i) => (
                <div
                  key={o.value}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === chosenAt}
                  data-active={i === active}
                  // The button keeps the focus.
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setActive(i)}
                  onClick={() => pick(i)}
                  className="menu-option"
                >
                  {o.color && <Dot color={o.color} />}
                  {o.icon && <o.icon size={16} className="shrink-0 opacity-70" />}
                  <span className="min-w-0 flex-1">{o.label}</span>
                  {o.badge && <span className="shrink-0 rounded-md bg-surface-raised px-1.5 text-[13px] text-secondary">{o.badge}</span>}
                  {i === chosenAt && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

/** Dropdown in a row of filters. The first option means "everything"; any other one shows that the list is filtered. */
export function FilterSelect({ label, value, onChange, options, minWidth = 190, bare }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  minWidth?: number;
  /** Without the name in front, where the first option already says it ("Any status"). */
  bare?: boolean;
}) {
  const filtered = value !== options[0]?.value;
  // "All" is no state of its own, so it gets no colour.
  const choices = options.map((o, i) => (i === 0 ? { ...o, color: undefined } : o));
  return (
    <CustomSelect
      value={value}
      onChange={onChange}
      options={choices}
      minWidth={minWidth}
      labelPrefix={bare ? undefined : label}
      aria-label={label}
      className="max-w-full"
      triggerClassName={filtered ? 'border-brand-ink bg-brand/10' : ''}
    />
  );
}

/** A state inside a table row or card that can be changed on the spot. `tone` gives it its colours. */
export function BadgeSelect({ label, tone, className = '', ...select }: Omit<CustomSelectProps, 'size' | 'labelPrefix' | 'triggerClassName'> & { label: string; tone: string }) {
  return <CustomSelect {...select} size="sm" aria-label={label} className={className} triggerClassName={`font-bold ${tone}`} />;
}

export function PageSizeDropdown({ pageSize, onSelect, sizes = [10, 25, 50] }: { pageSize: number; onSelect: (size: number) => void; sizes?: number[] }) {
  return (
    <CustomSelect
      value={String(pageSize)}
      onChange={(v) => onSelect(Number(v))}
      options={sizes.map((s) => ({ value: String(s), label: String(s) }))}
      size="sm"
      minWidth={96}
      aria-label="Rows per page"
    />
  );
}
