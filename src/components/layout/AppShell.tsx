import * as React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Menu,
  X,
  Home,
  CheckSquare,
  Calendar,
  CalendarClock,
  Microscope,
  Package,
  FileText,
  FlaskConical,
  Lightbulb,
  BookOpen,
  Layers,
  Shield,
  Moon,
  Sun,
  Type,
  Lock,
  LogOut,
  Search,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import type { PainelResumo } from '@/types/api';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Avatar, useToast } from '@/components/ui';
import { CommandPalette } from './CommandPalette';
import { NotificationBell } from './NotificationBell';
import { cn } from '@/lib/cn';

interface NavEntry {
  to: string;
  label: string;
  keyHint?: string;
  icon: React.ComponentType<{ className?: string }>;
  countKey?: 'tarefas' | 'pta';
  tag?: string;
  guestAllowed?: boolean;
}

interface NavGroup {
  title: string;
  adminOnly?: boolean;
  items: NavEntry[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Rotina & Equipe',
    items: [
      { to: '/tarefas', label: 'Tarefas', keyHint: 't', icon: CheckSquare, countKey: 'tarefas' },
      { to: '/pta', label: 'Planejamento mensal', keyHint: 'm', icon: Calendar, countKey: 'pta' },
      { to: '/agenda', label: 'Agenda do Lab', keyHint: 'g', icon: CalendarClock, guestAllowed: true },
    ],
  },
  {
    title: 'Laboratório',
    items: [
      { to: '/equipamentos', label: 'Equipamentos', keyHint: 'e', icon: Microscope, guestAllowed: true },
      { to: '/insumos', label: 'Insumos', keyHint: 'n', icon: Package },
      { to: '/pops', label: 'POPs', keyHint: 'o', icon: FileText },
    ],
  },
  {
    title: 'Ciência & Pesquisa',
    items: [
      { to: '/processos', label: 'Processos de P&D', keyHint: 'p', icon: FlaskConical },
      { to: '/licoes', label: 'Lições aprendidas', keyHint: 'l', icon: Lightbulb },
      { to: '/artigos', label: 'Artigos', keyHint: 'a', icon: BookOpen },
      { to: '/rspace', label: 'RSpace ELN', keyHint: 'r', icon: Layers, tag: 'Beta' },
    ],
  },
  {
    title: 'Sistema',
    adminOnly: true,
    items: [{ to: '/admin', label: 'Administração', keyHint: 'd', icon: Shield }],
  },
];

function resolveCrumb(pathname: string): { group?: string; title: string } {
  if (pathname === '/' || pathname === '') return { title: 'Início' };
  for (const g of NAV_GROUPS) {
    for (const item of g.items) {
      if (pathname === item.to || pathname.startsWith(`${item.to}/`)) {
        return { group: g.title, title: item.label };
      }
    }
  }
  return { title: 'SGCI' };
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, isGuest, isAdmin, logout, openSetup2FA } = useAuth();
  const { theme, toggleTheme, isBancada, toggleDensity } = useTheme();

  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [paletteInit, setPaletteInit] = React.useState('');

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
      pta: (resumo.eu.relata_no_mes && !resumo.eu.relato_do_mes_enviado ? 1 : 0) + (resumo.eu.relatos_devolvidos || 0),
    };
  }, [resumo]);

  const crumb = resolveCrumb(location.pathname);

  React.useEffect(() => {
    document.title = `${crumb.title} · SGCI`;
    setDrawerOpen(false);
  }, [crumb.title, location.pathname]);

  // Aviso de queda de conexão
  React.useEffect(() => {
    const onOffline = () => toast.warning('Sem conexão. O que você salvar agora não chega ao servidor.');
    window.addEventListener('offline', onOffline);
    return () => window.removeEventListener('offline', onOffline);
  }, [toast]);

  // Atalhos globais de teclado (Ctrl+K, /, C, G+letra)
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

      if (e.key === '/') {
        const search = document.querySelector<HTMLInputElement>('main [data-busca], main input[type="search"]');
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
  }, [paletteOpen, isGuest, isAdmin, navigate]);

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

  return (
    <div className="min-h-dvh w-full bg-canvas text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:rounded-lg focus:bg-primary focus:text-primary-fg focus:px-3 focus:py-2 focus:font-semibold"
      >
        Pular para o conteúdo
      </a>

      {/* Barra única mobile (<1024px) — elimina a barra dupla do portal legado */}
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

      {/* Backdrop mobile */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-[var(--overlay)] lg:hidden animate-fade-in"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* Sidebar fixa no desktop / gaveta no tablet e celular */}
      <aside
        aria-label="Navegação principal"
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-[min(288px,86vw)] lg:w-[var(--sidebar-w)] flex flex-col gap-4 bg-canvas px-3 py-4 select-none transition-transform duration-200 no-print',
          drawerOpen ? 'translate-x-0 shadow-[var(--shadow-pop)]' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="flex items-center justify-between px-2 h-8 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0" translate="no">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-fg">
              <FlaskConical className="h-3.5 w-3.5" />
            </span>
            <span className="font-bold text-[0.9375rem] tracking-tight text-fg">SGCI</span>
            <span className="text-[0.78125rem] font-medium text-fg-muted">GMAE</span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Fechar menu"
            className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted hover:bg-hover hover:text-fg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-0.5" aria-label="Seções">
          {!isGuest && (
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 h-[var(--ctrl-sm)] px-2.5 rounded-lg text-[0.84375rem] font-medium no-underline transition-colors',
                  isActive
                    ? 'bg-primary text-primary-fg'
                    : 'text-fg-secondary hover:bg-hover hover:text-fg'
                )
              }
            >
              <Home className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate">Início</span>
            </NavLink>
          )}

          {visibleGroups.map((group) => (
            <div key={group.title}>
              <p className="px-2.5 pb-1.5 text-[0.75rem] font-medium text-fg-muted">{group.title}</p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const count = item.countKey ? navCounts[item.countKey] : 0;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 h-[var(--ctrl-sm)] px-2.5 rounded-lg text-[0.84375rem] font-medium no-underline transition-colors',
                            isActive
                              ? 'bg-primary text-primary-fg'
                              : 'text-fg-secondary hover:bg-hover hover:text-fg'
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="flex-1 truncate">{item.label}</span>
                            {item.tag && (
                              <span className={cn('text-[0.7rem] font-medium', isActive ? 'opacity-80' : 'text-fg-muted')}>
                                {item.tag}
                              </span>
                            )}
                            {count > 0 && (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1.5 font-mono text-[0.75rem] font-medium',
                                  isActive ? 'text-primary-fg' : 'text-signal-text'
                                )}
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden="true" />
                                {count > 99 ? '99+' : count}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Rodapé do usuário */}
        <div className="shrink-0 pt-3 border-t border-border space-y-2">
          <div className="flex items-center gap-2.5 px-2 min-w-0">
            <Avatar name={user?.nome} size="md" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-[0.84375rem] font-medium text-fg truncate">{user?.nome || 'Usuário'}</p>
              <p className="text-[0.75rem] text-fg-muted truncate capitalize">
                {isGuest ? 'Convidado' : user?.role}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 px-1">
            {!isGuest && user && !user.is_2fa_enabled && (
              <button
                type="button"
                onClick={openSetup2FA}
                aria-label="Ativar verificação em duas etapas"
                title="Ativar verificação em duas etapas (2FA)"
                className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-secondary hover:bg-hover hover:text-fg cursor-pointer"
              >
                <Lock className="h-4 w-4" />
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-signal ring-2 ring-canvas" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar tema"
              title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-secondary hover:bg-hover hover:text-fg cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                toggleDensity();
                toast.info(
                  isBancada
                    ? 'Modo compacto ativado.'
                    : 'Modo Bancada ativado: letras e botões maiores para tablet e luvas.'
                );
              }}
              aria-pressed={isBancada}
              aria-label="Modo Bancada: letras e botões maiores"
              title="Modo Bancada: letras e botões maiores"
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors',
                isBancada
                  ? 'bg-primary text-primary-fg'
                  : 'text-fg-secondary hover:bg-hover hover:text-fg'
              )}
            >
              <Type className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={logout}
              className="ml-auto inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[0.8125rem] font-medium text-fg-secondary hover:bg-danger-bg hover:text-danger cursor-pointer transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Folha de conteúdo (Bancada 2.0) */}
      <div className="lg:ml-[var(--sidebar-w)] lg:p-2 min-h-[calc(100dvh-3.25rem)] lg:min-h-dvh flex flex-col">
        <div className="flex-1 flex flex-col bg-surface lg:border lg:border-border lg:rounded-xl min-w-0">
          {/* Topbar desktop */}
          <header className="hidden lg:flex sticky top-0 z-30 items-center justify-between gap-4 h-14 px-6 bg-surface/95 backdrop-blur-xs border-b border-border-soft rounded-t-xl no-print">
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
