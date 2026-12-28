'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';

export interface Town {
  name: string;
  state: string;
}

/** A town of the United States, picked from the towns that fit what is typed. */
export default function CityField({ value, onChange, disabled }: { value: Town | null; onChange: (town: Town | null) => void; disabled?: boolean }) {
  const [text, setText] = useState(value ? `${value.name}, ${value.state}` : '');
  const [towns, setTowns] = useState<Town[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const asked = useRef('');

  useEffect(() => {
    if (value) setText(`${value.name}, ${value.state}`);
  }, [value]);

  useEffect(() => {
    if (value || text.trim().length < 2) return;
    asked.current = text;
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/lead-gen/find-leads/cities?q=${encodeURIComponent(text)}`).catch(() => null);
      if (!res?.ok || asked.current !== text) return;
      setTowns((await res.json()).cities);
      setActive(0);
      setOpen(true);
    }, 150);
    return () => clearTimeout(timer);
  }, [text, value]);

  const pick = (town: Town | undefined) => {
    if (!town) return;
    onChange(town);
    setText(`${town.name}, ${town.state}`);
    setOpen(false);
  };
  const showing = open && !value && text.trim().length >= 2;

  return (
    <div className="relative">
      <MapPin aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
      <input
        id="find-leads-city"
        role="combobox"
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showing && towns[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        className="control pl-9"
        placeholder="Raleigh, NC"
        value={text}
        disabled={disabled}
        onChange={(e) => {
          setText(e.target.value);
          if (value) onChange(null);
        }}
        onFocus={(e) => e.target.select()}
        onBlur={() => {
          // Leaving the field with one clear match picks it.
          if (showing && towns.length) pick(towns[active]);
          setOpen(false);
        }}
        onKeyDown={(e) => {
          if (!showing) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((at) => Math.min(Math.max(at + (e.key === 'ArrowDown' ? 1 : -1), 0), towns.length - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            pick(towns[active]);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {showing && (
        <div id={listId} role="listbox" aria-label="Towns" className="menu absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto p-1.5">
          {towns.map((t, i) => (
            <div
              key={`${t.name}-${t.state}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              data-active={i === active}
              className="menu-option"
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => setActive(i)}
              onClick={() => pick(t)}
            >
              {t.name}, {t.state}
            </div>
          ))}
          {!towns.length && <p className="px-3 py-2 text-xs text-secondary">No town in the United States fits. Check the spelling.</p>}
        </div>
      )}
    </div>
  );
}
