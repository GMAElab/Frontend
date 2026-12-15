import * as React from 'react';

export type Theme = 'light' | 'dark';
export type Density = 'padrao' | 'bancada';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  density: Density;
  isBancada: boolean;
  setDensity: (density: Density) => void;
  toggleDensity: () => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

function readInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem('sgci-theme-v3');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function readInitialDensity(): Density {
  try {
    if (localStorage.getItem('sgci-densidade') === 'bancada') return 'bancada';
  } catch {
    // ignore
  }
  return document.documentElement.dataset.densidade === 'bancada' ? 'bancada' : 'padrao';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<Theme>(readInitialTheme);
  const [density, setDensityState] = React.useState<Density>(readInitialDensity);

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('sgci-theme-v3', theme);
    } catch {
      // ignore
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0D0F0E' : '#F1F2EF');
    }
  }, [theme]);

  React.useEffect(() => {
    if (density === 'bancada') {
      document.documentElement.dataset.densidade = 'bancada';
    } else {
      delete document.documentElement.dataset.densidade;
    }
    try {
      localStorage.setItem('sgci-densidade', density);
    } catch {
      // ignore
    }
  }, [density]);

  const setTheme = React.useCallback((next: Theme) => setThemeState(next), []);
  const toggleTheme = React.useCallback(
    () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark')),
    []
  );
  const setDensity = React.useCallback((next: Density) => setDensityState(next), []);
  const toggleDensity = React.useCallback(
    () => setDensityState((prev) => (prev === 'bancada' ? 'padrao' : 'bancada')),
    []
  );

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      density,
      isBancada: density === 'bancada',
      setDensity,
      toggleDensity,
    }),
    [theme, setTheme, toggleTheme, density, setDensity, toggleDensity]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme deve ser usado dentro de ThemeProvider.');
  }
  return ctx;
}
