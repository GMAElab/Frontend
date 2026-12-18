import * as React from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Menu, Search } from 'lucide-react';
import { apiJson } from '@/lib/api';
import type { PainelResumo } from '@/types/api';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/components/ui';
import { CommandPalette } from './CommandPalette';
import { NotificationBell } from './NotificationBell';
import { Sidebar } from './Sidebar';
import { NAV_GROUPS, resolveCrumb } from './navigation';
import { cn } from '@/lib/cn';

const COLLAPSE_KEY = 'sgci-sidebar-collapsed';

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, isGuest, isAdmin, logout, openSetup2FA } = useAuth();
  const { theme, toggleTheme, isBancada, toggleDensity } = useTheme();

  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState<boolean>(readInitialCollapsed);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [paletteInit, setPaletteInit] = React.useState('');

  const toggleSidebarCollapse = React.useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const { data: resumo, dataUpdatedAt, refetch, isFetching } = useQuery({
    queryKey: ['painel-resumo'],
    queryFn: () => apiJson<PainelResumo>('/painel/resumo'),
    enabled: Boolean(user && !isGuest),
    staleTime: 60_000,
    refetchInterval: 5 * 60 * 1000,
  });

  const navCounts = React.useMemo(() => {
    if (!resumo) return { tarefas: 0, pta: 0 };
    if (resumo.gestor && resumo.equipe) {
      return {
        tarefas: resumo.equipe.tarefas.atrasadas || 0,
        pta: resumo.equipe.relatos.aguardando_avaliacao || 0,
      };
    }
    return {
      tarefas: resumo.eu.atrasadas || 0,
      pta:
        (resumo.eu.relata_no_mes && !resumo.eu.relato_do_mes_enviado ? 1 : 0) +
        (resumo.eu.relatos_devolvidos || 0),
    };
  }, [resumo]);

  const crumb = resolveCrumb(location.pathname);

  React.useEffect(() => {
    document.title = `${crumb.title} · SGCI`;
    setDrawerOpen(false);
  }, [crumb.title, location.pathname]);

  // Aviso de queda de conexão
  React.useEffect(() => {
    const onOffline = () =>
      toast.warning('Sem conexão. O que você salvar agora não chega ao servidor.');
    window.addEventListener('offline', onOffline);
    return () => window.removeEventListener('offline', onOffline);
  }, [toast]);

  // Atalhos globais de teclado (Ctrl+K, /, C, [, G+letra)
  React.useEffect(() => {
    let gTimestamp = 0;
    const isTyping = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteInit('');
        setPaletteOpen((v) => !v);
        return;
      }
      if (paletteOpen || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === '[') {
        e.preventDefault();
        toggleSidebarCollapse();
        return;
      }

      if (e.key === '/') {
        const search = document.querySelector<HTMLInputElement>(
          'main [data-busca], main input[type="search"]'
        );
        if (search) {
          e.preventDefault();
          search.focus();
          search.select();
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'c' && !gTimestamp && !isGuest) {
        e.preventDefault();
        setPaletteInit('Criar');
        setPaletteOpen(true);
        return;
      }
      if (key === 'g' && !gTimestamp) {
        gTimestamp = Date.now();
        return;
      }
      if (gTimestamp && Date.now() - gTimestamp < 1000) {
        gTimestamp = 0;
        const shortcutMap: Record<string, string> = isGuest
          ? { e: '/equipamentos', g: '/agenda', a: '/agenda' }
          : {
              i: '/',
              t: '/tarefas',
              m: '/pta',
              g: '/agenda',
              e: '/equipamentos',
              n: '/insumos',
              o: '/pops',
              p: '/processos',
              l: '/licoes',
              a: '/artigos',
              r: '/rspace',
              ...(isAdmin ? { d: '/admin' } : {}),
            };
        if (shortcutMap[key]) {
          e.preventDefault();
          navigate(shortcutMap[key]);
        }
      } else {
        gTimestamp = 0;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, isGuest, isAdmin, navigate, toggleSidebarCollapse]);

  const visibleGroups = React.useMemo(() => {
    if (isGuest) {
      return [
        {
          title: 'Acesso convidado',
          items: NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.guestAllowed),
        },
      ];
    }
    return NAV_GROUPS.filter((g) => !g.adminOnly || isAdmin);
  }, [isGuest, isAdmin]);

  const modKey = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';

  const handleToggleDensity = React.useCallback(() => {
    toggleDensity();
    toast.info(
      isBancada
        ? 'Modo compacto ativado.'
        : 'Modo Bancada ativado: letras e botões maiores para tablet e luvas.'
    );
  }, [toggleDensity, toast, isBancada]);

  return (
    <div className="min-h-dvh w-full bg-canvas text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:rounded-lg focus:bg-primary focus:text-primary-fg focus:px-3 focus:py-2 focus:font-semibold"
      >
        Pular para o conteúdo
      </a>

      {/* Barra única mobile (<1024px) */}
      <header className="lg:hidden sticky top-0 z-40 flex h-13 items-center justify-between gap-2 bg-canvas border-b border-border px-3 no-print">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menu"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg hover:bg-hover cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-semibold text-[0.9375rem] text-fg truncate">{crumb.title}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPaletteInit('');
              setPaletteOpen(true);
            }}
            aria-label="Abrir paleta de comandos"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-secondary hover:bg-hover hover:text-fg cursor-pointer"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
          {!isGuest && (
            <NotificationBell
              resumo={resumo}
              updatedAt={dataUpdatedAt}
              onRefresh={() => refetch()}
              isFetching={isFetching}
            />
          )}
        </div>
      </header>

      {/* Nova barra lateral (Console de Bancada) */}
      <Sidebar
        groups={visibleGroups}
        navCounts={navCounts}
        user={user}
        isGuest={isGuest}
        theme={theme}
        isBancada={isBancada}
        modKey={modKey}
        drawerOpen={drawerOpen}
        collapsed={sidebarCollapsed}
        onCloseDrawer={() => setDrawerOpen(false)}
        onToggleCollapse={toggleSidebarCollapse}
        onOpenPalette={() => {
          setDrawerOpen(false);
          setPaletteInit('');
          setPaletteOpen(true);
        }}
        onToggleTheme={toggleTheme}
        onToggleDensity={handleToggleDensity}
        onOpenSetup2FA={openSetup2FA}
        onLogout={logout}
      />

      {/* Folha de conteúdo (Bancada 2.0) */}
      <div
        className={cn(
          'lg:p-2 min-h-[calc(100dvh-3.25rem)] lg:min-h-dvh flex flex-col transition-[margin-left] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]',
          sidebarCollapsed ? 'lg:ml-[var(--sidebar-collapsed-w)]' : 'lg:ml-[var(--sidebar-w)]'
        )}
      >
        <div className="flex-1 flex flex-col bg-surface lg:border lg:border-border lg:rounded-2xl min-w-0">
          {/* Topbar desktop */}
          <header className="hidden lg:flex sticky top-0 z-30 items-center justify-between gap-4 h-14 px-6 bg-surface/95 backdrop-blur-xs border-b border-border-soft rounded-t-2xl no-print">
            <nav aria-label="Você está em" className="flex items-center gap-2 text-[0.84375rem] min-w-0">
              {crumb.group && (
                <>
                  <span className="text-fg-muted">{crumb.group}</span>
                  <span className="text-border-control" aria-hidden="true">/</span>
                </>
              )}
              <span className="font-medium text-fg truncate" aria-current="page">
                {crumb.title}
              </span>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPaletteInit('');
                  setPaletteOpen(true);
                }}
                className="inline-flex items-center gap-2.5 h-8 px-3 rounded-lg border border-border bg-inset text-[0.8125rem] text-fg-muted hover:border-border-control hover:text-fg cursor-pointer transition-colors"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Ir para ou criar…</span>
                <span className="flex items-center gap-0.5 ml-2">
                  <kbd className="kbd">{modKey}</kbd>
                  <kbd className="kbd">K</kbd>
                </span>
              </button>

              {!isGuest && (
                <NotificationBell
                  resumo={resumo}
                  updatedAt={dataUpdatedAt}
                  onRefresh={() => refetch()}
                  isFetching={isFetching}
                />
              )}
            </div>
          </header>

          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 pb-14 outline-none"
          >
            <Outlet />
          </main>
        </div>
      </div>

      <CommandPalette open={paletteOpen} initialQuery={paletteInit} onOpenChange={setPaletteOpen} />
    </div>
  );
}
