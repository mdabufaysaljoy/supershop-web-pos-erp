import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export const ADMIN_COLOR_MODE_KEY = 'admin.colorMode';

const storedMode = () => {
  try {
    return localStorage.getItem(ADMIN_COLOR_MODE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
};

const applyMode = (mode) => {
  document.documentElement.classList.toggle('dark', mode === 'dark');
  document.documentElement.style.colorScheme = mode;
};

/** Per-terminal colour preference for the signed-in admin shell. */
export function ThemeToggle() {
  const { t } = useTranslation();
  const [mode, setMode] = useState(storedMode);
  const dark = mode === 'dark';
  const label = t(dark ? 'nav.useLightMode' : 'nav.useDarkMode');

  useEffect(() => {
    applyMode(mode);
    try {
      localStorage.setItem(ADMIN_COLOR_MODE_KEY, mode);
    } catch {
      // Storage can be unavailable; the control still works for this visit.
    }
  }, [mode]);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={() => setMode(dark ? 'light' : 'dark')}
    >
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}
