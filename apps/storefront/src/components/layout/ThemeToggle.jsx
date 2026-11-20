'use client';

import { useEffect, useSyncExternalStore } from 'react';

export const STOREFRONT_COLOR_MODE_KEY = 'storefront.colorMode';
const COLOR_MODE_EVENT = 'storefront-color-mode';
let memoryMode = 'light';

const applyMode = (mode) => {
  document.documentElement.classList.toggle('dark', mode === 'dark');
  document.documentElement.style.colorScheme = mode;
};

const readMode = () => {
  try {
    const stored = localStorage.getItem(STOREFRONT_COLOR_MODE_KEY);
    memoryMode = stored === 'dark' ? 'dark' : 'light';
  } catch {
    // Fall back to the in-memory choice when persistence is unavailable.
  }
  return memoryMode;
};

const subscribe = (notify) => {
  window.addEventListener(COLOR_MODE_EVENT, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(COLOR_MODE_EVENT, notify);
    window.removeEventListener('storage', notify);
  };
};

/** Visitor colour preference; labels arrive translated from the server-rendered header. */
export function ThemeToggle({ useDarkLabel, useLightLabel }) {
  const mode = useSyncExternalStore(subscribe, readMode, () => 'light');
  const dark = mode === 'dark';
  const label = dark ? useLightLabel : useDarkLabel;

  useEffect(() => {
    applyMode(mode);
  }, [mode]);

  const toggle = () => {
    const next = dark ? 'light' : 'dark';
    memoryMode = next;
    applyMode(next);
    try {
      localStorage.setItem(STOREFRONT_COLOR_MODE_KEY, next);
    } catch {
      // Keep the in-memory choice when persistence is unavailable.
    }
    window.dispatchEvent(new Event(COLOR_MODE_EVENT));
  };

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={toggle}
      className="inline-flex size-9 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {dark ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="size-4"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="size-4"
          aria-hidden="true"
        >
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
        </svg>
      )}
    </button>
  );
}
