'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

const GAP = 6;
const EDGE = 12;

/** The text of the label above or around a field that is drawn with a button. */
export function useLabelText(ref: RefObject<HTMLElement | null>, given?: string): string | undefined {
  const [text, setText] = useState(given);
  useEffect(() => {
    if (given) return setText(given);
    const field = ref.current;
    if (!field) return;
    const around = field.closest('label');
    const before = field.previousElementSibling;
    const label = around ?? (before?.tagName === 'LABEL' ? before : null);
    if (!label) return;
    // Of a label around the field only its own words, not what the field shows.
    const own = around ? [...around.childNodes].filter((n) => !n.contains(field)).map((n) => n.textContent).join(' ') : label.textContent;
    setText(own?.replace(/\*/g, '').trim() || undefined);
  }, [ref, given]);
  return text;
}

/**
 * Something that opens next to a button and lies over the page: a list, a calendar.
 * It is placed under the button, or above it where there is more room, and never leaves the screen.
 * Closes on a press elsewhere and on Escape, which then does not close the dialog behind it.
 */
export function usePopup({ width, align = 'auto', direction = 'auto' }: { width: number; align?: 'left' | 'right' | 'auto'; direction?: 'up' | 'down' | 'auto' }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ position: 'fixed', visibility: 'hidden' });

  const place = useCallback(() => {
    const button = triggerRef.current?.getBoundingClientRect();
    const popup = popupRef.current;
    if (!button || !popup) return;
    const screenWidth = document.documentElement.clientWidth;
    const wide = Math.min(Math.max(width, button.width), screenWidth - 2 * EDGE);
    const below = window.innerHeight - button.bottom - GAP - EDGE;
    const above = button.top - GAP - EDGE;
    const up = direction === 'up' || (direction === 'auto' && popup.scrollHeight > below && above > below);
    const toRight = align === 'right' || (align === 'auto' && button.left + wide > screenWidth - EDGE);
    const left = Math.max(EDGE, Math.min(toRight ? button.right - wide : button.left, screenWidth - wide - EDGE));
    setStyle({
      position: 'fixed',
      zIndex: 999999,
      left,
      width: wide,
      maxHeight: Math.max(up ? above : below, 160),
      ...(up ? { bottom: window.innerHeight - button.top + GAP } : { top: button.bottom + GAP }),
    });
  }, [width, align, direction]);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPress = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!triggerRef.current?.contains(target) && !popupRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      // A list that is open inside the popup answers first.
      if (e.key !== 'Escape' || popupRef.current?.querySelector('select:is(:open)')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('pointerdown', onPress, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('pointerdown', onPress, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, place]);

  return { open, setOpen, triggerRef, popupRef, style };
}

/** Keeps Tab inside a popup that holds buttons, so the dialog behind it does not pull the focus back. */
export function keepTabInside(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== 'Tab') return;
  const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"]), select, input')];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  e.preventDefault();
  e.nativeEvent.stopImmediatePropagation();
  stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
}
