'use client';

import * as React from 'react';
import { useTheme } from 'next-themes';
import { Monitor, Moon, Sun } from 'lucide-react';

const CHOICES = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'system', label: 'Same as this device', icon: Monitor },
  { id: 'dark', label: 'Dark', icon: Moon },
];

/** Light, device or dark, for the pages without the menu. */
export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div role="group" aria-label="Colours" className="flex rounded-xl border border-line bg-surface p-1">
      {CHOICES.map(({ id, label, icon: Icon }) => {
        // The saved choice is only known in the browser.
        const active = mounted && theme === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setTheme(id)}
            aria-label={label}
            aria-pressed={active}
            title={label}
            className={`grid h-9 w-9 place-items-center rounded-lg ${active ? 'bg-brand text-white' : 'text-secondary hover:text-primary'}`}
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
}
