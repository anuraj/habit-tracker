import { useEffect, useState } from 'react';

type ThemePreference = 'system' | 'light' | 'dark';
const isPreference = (value: string | null | undefined): value is ThemePreference =>
  value === 'system' || value === 'light' || value === 'dark';
const reason = (error: unknown) => error instanceof Error ? error.message : 'Storage is unavailable.';

export default function useTheme(reportError: (message: string) => void) {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    const initial = document.documentElement.dataset.themePreference;
    return isPreference(initial) ? initial : 'system';
  });
  const [resolved, setResolved] = useState<'light' | 'dark'>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  );
  useEffect(() => {
    try {
      const saved = localStorage.getItem('daymark-theme');
      setPreference(isPreference(saved) ? saved : 'system');
      if (saved !== null && !isPreference(saved)) reportError('The saved appearance setting is invalid. Using the system theme.');
    } catch (error) { reportError(`Could not read appearance settings: ${reason(error)}`); }
    const synchronize = (event: StorageEvent) => {
      if (event.key === 'daymark-theme' || event.key === null) setPreference(isPreference(event.newValue) ? event.newValue : 'system');
    };
    window.addEventListener('storage', synchronize);
    return () => window.removeEventListener('storage', synchronize);
  }, [reportError]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const theme = preference === 'system' ? media.matches ? 'dark' : 'light' : preference;
      setResolved(theme);
      document.documentElement.dataset.theme = theme;
      document.documentElement.dataset.themePreference = preference;
      document.documentElement.style.colorScheme = theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121b16' : '#245c45');
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [preference]);
  function choose(value: ThemePreference) {
    setPreference(value);
    try { localStorage.setItem('daymark-theme', value); }
    catch (error) { reportError(`Appearance changed for this session, but could not be saved: ${reason(error)}`); }
  }
  return { resolved, toggle: () => choose(resolved === 'dark' ? 'light' : 'dark') };
}
