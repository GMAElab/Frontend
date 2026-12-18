import * as React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import * as Tooltip from '@radix-ui/react-tooltip';
import * as Popover from '@radix-ui/react-popover';
import {
  ChevronDown,
  ChevronRight,
  Home,
  Lock,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Type,
  X,
} from 'lucide-react';
import type { AuthUser } from '@/types/api';
import type { Theme } from '@/contexts/ThemeContext';
import { initials } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { NavEntry, NavGroup } from './navigation';

export interface SidebarProps {
  groups: NavGroup[];
  navCounts: { tarefas: number; pta: number };
  user: AuthUser | null;
  isGuest: boolean;
  theme: Theme;
  isBancada: boolean;
  modKey: string;
  drawerOpen: boolean;
  collapsed: boolean;
  onCloseDrawer: () => void;
  onToggleCollapse: () => void;
  onOpenPalette: () => void;
  onToggleTheme: () => void;
  onToggleDensity: () => void;
  onOpenSetup2FA: () => void;
  onLogout: () => void;
}

/** Emblema geométrico autoral do console SGCI · GMAE */
function BrandEmblem() {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-white/[0.13] to-white/[0.04] ring-1 ring-inset ring-white/[0.16] shadow-[0_2px_10px_rgba(0,0,0,0.35)]"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
        <path
          d="M12 2.75L19.75 7.25V16.75L12 21.25L4.25 16.75V7.25L12 2.75Z"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-[var(--dock-fg)]/85"
        />
        <path
          d="M12 2.75V9.25M19.75 7.25L14.2 10.6M4.25 7.25L9.8 10.6M12 21.25V14.75"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
          className="text-[var(--dock-fg-muted)]"
        />
        <circle cx="12" cy="12" r="2.75" fill="var(--dock-accent)" />
      </svg>
    </span>
  );
}

function DockTooltip({
  enabled,
  label,
  shortcut,
  tag,
  count,
  children,
}: {
  enabled: boolean;
  label: string;
  shortcut?: string[];
  tag?: string;
  count?: number;
  children: React.ReactNode;
}) {
  if (!enabled) return <>{children}</>;

  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="right"
          sideOffset={12}
          className="z-[90] flex items-center gap-2 rounded-lg bg-[var(--dock-bg-elevated)] px-2.5 py-1.5 text-[0.8125rem] font-medium text-[var(--dock-fg)] ring-1 ring-[var(--dock-border-strong)] shadow-[0_10px_28px_-6px_rgba(0,0,0,0.6)] animate-fade-in select-none"
        >
          <span>{label}</span>
          {tag && (
            <span className="rounded px-1.5 py-0.5 font-mono text-[0.65rem] text-[var(--dock-fg-muted)] bg-white/[0.07] ring-1 ring-white/[0.1]">
              {tag}
            </span>
          )}
          {typeof count === 'number' && count > 0 && (
            <span className="rounded-full bg-[var(--dock-accent)] px-1.5 py-0.5 font-mono text-[0.6875rem] font-semibold leading-none text-white">
              {count > 99 ? '99+' : count}
            </span>
          )}
          {shortcut && shortcut.length > 0 && (
            <span className="ml-0.5 inline-flex items-center gap-0.5">
              {shortcut.map((k) => (
                <kbd key={k} className="dock-kbd">
                  {k}
                </kbd>
              ))}
            </span>
          )}
          <Tooltip.Arrow className="fill-[var(--dock-bg-elevated)]" width={8} height={4} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = React.useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  React.useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

function DockMonogram({ name, size = 'md' }: { name?: string | null; size?: 'sm' | 'md' }) {
  const clean = String(name || 'Usuário').trim();
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--dock-accent-soft)] via-white/[0.08] to-white/[0.03] font-mono font-semibold uppercase tracking-wide text-[var(--dock-fg)] ring-1 ring-inset ring-[var(--dock-border-strong)] select-none',
        size === 'sm' ? 'h-8 w-8 text-[0.7rem]' : 'h-9 w-9 text-[0.75rem]'
      )}
    >
      {initials(clean)}
      <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-[var(--dock-ok)] ring-2 ring-[var(--dock-bg)]" />
    </span>
  );
}

function NavRow({
  item,
  count,
  isCompact,
}: {
  item: NavEntry;
  count: number;
  isCompact: boolean;
}) {
  const Icon = item.icon;
  const shortcut = item.keyHint ? ['G', item.keyHint.toUpperCase()] : undefined;

  return (
    <DockTooltip
      enabled={isCompact}
      label={item.label}
      tag={item.tag}
      count={count}
      shortcut={shortcut}
    >
      <NavLink
        to={item.to}
        className={({ isActive }) =>
          cn(
            'group relative flex items-center rounded-xl text-[0.84375rem] no-underline transition-all duration-150 outline-none',
            isCompact
              ? 'mx-auto h-11 w-11 justify-center'
              : 'h-[calc(var(--ctrl-sm)+0.375rem)] gap-2.5 pl-2 pr-2.5',
            isActive
              ? 'bg-[var(--dock-surface-active)] text-[var(--dock-fg)] font-medium ring-1 ring-inset ring-[var(--dock-border-strong)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
              : 'text-[var(--dock-fg-secondary)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-fg)]'
          )
        }
      >
        {({ isActive }) => (
          <>
            {/* Barra lateral de telemetria ativa */}
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-r-full transition-all duration-200',
                isActive
                  ? 'h-5 bg-[var(--dock-accent)] shadow-[0_0_10px_var(--dock-accent)] opacity-100'
                  : 'h-0 bg-white/40 opacity-0 group-hover:h-3 group-hover:opacity-60'
              )}
            />

            {/* Poço dedicado do ícone */}
            <span
              className={cn(
                'inline-flex shrink-0 items-center justify-center rounded-lg transition-colors duration-150',
                isCompact ? 'h-8 w-8' : 'h-7 w-7',
                isActive
                  ? 'bg-[var(--dock-accent-soft)] text-[var(--dock-accent-fg)] ring-1 ring-inset ring-[var(--dock-accent-border)]'
                  : 'bg-white/[0.04] text-[var(--dock-fg-muted)] group-hover:bg-white/[0.08] group-hover:text-[var(--dock-fg)]'
              )}
            >
              <Icon className="h-[15px] w-[15px]" />
            </span>

            {!isCompact && (
              <>
                <span className="min-w-0 flex-1 truncate leading-none tracking-[-0.005em]">
                  {item.label}
                </span>

                {item.tag && (
                  <span
                    className={cn(
                      'shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[0.65rem] font-medium leading-none ring-1 ring-inset',
                      isActive
                        ? 'bg-white/[0.10] text-[var(--dock-fg)] ring-white/[0.16]'
                        : 'bg-white/[0.04] text-[var(--dock-fg-muted)] ring-white/[0.08]'
                    )}
                  >
                    {item.tag}
                  </span>
                )}

                {count > 0 ? (
                  <span className="inline-flex shrink-0 items-center justify-center min-w-[1.375rem] h-5 px-1.5 rounded-md bg-[var(--dock-accent-soft)] text-[var(--dock-accent-fg)] ring-1 ring-inset ring-[var(--dock-accent-border)] font-mono text-[0.72rem] font-semibold leading-none tabular">
                    {count > 99 ? '99+' : count}
                  </span>
                ) : (
                  shortcut && (
                    <span className="hidden xl:inline-flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150">
                      <kbd className="dock-kbd">{shortcut[0]}</kbd>
                      <kbd className="dock-kbd">{shortcut[1]}</kbd>
                    </span>
                  )
                )}
              </>
            )}

            {isCompact && count > 0 && (
              <span
                aria-label={`${count} pendente${count > 1 ? 's' : ''}`}
                className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 inline-flex items-center justify-center rounded-full bg-[var(--dock-accent)] text-white font-mono text-[0.6rem] font-semibold leading-none ring-2 ring-[var(--dock-bg)]"
              >
                {count > 9 ? '9+' : count}
              </span>
            )}
          </>
        )}
      </NavLink>
    </DockTooltip>
  );
}

export function Sidebar({
  groups,
  navCounts,
  user,
  isGuest,
  theme,
  isBancada,
  modKey,
  drawerOpen,
  collapsed,
  onCloseDrawer,
  onToggleCollapse,
  onOpenPalette,
  onToggleTheme,
  onToggleDensity,
  onOpenSetup2FA,
  onLogout,
}: SidebarProps) {
  const location = useLocation();
  const isDesktop = useIsDesktop();
  const isCompact = isDesktop && collapsed;

  const [closedGroups, setClosedGroups] = React.useState<Record<string, boolean>>({});
  const [accountOpen, setAccountOpen] = React.useState(false);

  const totalPending = navCounts.tarefas + navCounts.pta;
  const needs2FA = Boolean(!isGuest && user && !user.is_2fa_enabled);
  const roleLabel = isGuest ? 'Convidado' : user?.role || '';

  const toggleGroup = (title: string) => {
    setClosedGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  return (
    <Tooltip.Provider delayDuration={160} skipDelayDuration={60}>
      {/* Backdrop mobile */}
      {drawerOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-[var(--overlay)] backdrop-blur-[2px] lg:hidden animate-fade-in"
          onClick={onCloseDrawer}
        />
      )}

      {/* Contêiner externo posicionado (docado no desktop / gaveta elevada no mobile) */}
      <aside
        aria-label="Navegação principal"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col select-none no-print',
          'w-[min(308px,88vw)] lg:p-2 lg:pr-0',
          isCompact ? 'lg:w-[var(--sidebar-collapsed-w)]' : 'lg:w-[var(--sidebar-w)]',
          'transition-[transform,width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]',
          drawerOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Console Obsidian interno */}
        <div
          className={cn(
            'dock-shell relative flex h-full w-full flex-col overflow-hidden',
            'rounded-r-2xl lg:rounded-2xl border-r lg:border border-[var(--dock-border)]'
          )}
        >
          {/* Fio óptico superior */}
          <div aria-hidden="true" className="dock-top-rule h-[2px] w-full shrink-0" />

          {/* 1. CABEÇALHO DA MARCA + CONTRATOR DE TRILHO */}
          <div
            className={cn(
              'shrink-0 flex items-center border-b border-[var(--dock-border)]',
              isCompact ? 'flex-col gap-2 px-2 py-3' : 'justify-between gap-2 px-3.5 py-3.5'
            )}
          >
            <div className={cn('flex items-center min-w-0', isCompact ? 'justify-center' : 'gap-3')} translate="no">
              <BrandEmblem />
              {!isCompact && (
                <div className="min-w-0 leading-none">
                  <div className="flex items-center gap-2">
                    <span className="text-[1rem] font-bold tracking-[-0.025em] text-[var(--dock-fg)]">
                      SGCI
                    </span>
                    <span className="inline-flex items-center rounded-md bg-[var(--dock-accent-soft)] px-1.5 py-0.5 font-mono text-[0.65rem] font-semibold tracking-wider text-[var(--dock-accent-fg)] ring-1 ring-inset ring-[var(--dock-accent-border)]">
                      GMAE
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Botão fechar no mobile */}
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Fechar menu"
              className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--dock-surface)] text-[var(--dock-fg-secondary)] ring-1 ring-inset ring-[var(--dock-border)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-fg)] cursor-pointer transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Botão recolher/expandir trilho no desktop */}
            <DockTooltip
              enabled={isCompact}
              label="Expandir menu"
              shortcut={['[']}
            >
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={isCompact ? 'Expandir menu' : 'Recolher menu'}
                title={isCompact ? 'Expandir menu ([)' : 'Recolher menu ([)'}
                className={cn(
                  'hidden lg:inline-flex shrink-0 items-center justify-center rounded-lg text-[var(--dock-fg-muted)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-fg)] cursor-pointer transition-colors',
                  isCompact
                    ? 'h-8 w-10 bg-[var(--dock-surface)] ring-1 ring-inset ring-[var(--dock-border)]'
                    : 'h-8 w-8'
                )}
              >
                {isCompact ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            </DockTooltip>
          </div>

          {/* 2. LANÇADOR RÁPIDO (PALETA DE COMANDOS) */}
          <div className={cn('shrink-0', isCompact ? 'px-2 pt-3 pb-2' : 'px-3 pt-3 pb-2')}>
            <DockTooltip
              enabled={isCompact}
              label="Ir para ou criar…"
              shortcut={[modKey, 'K']}
            >
              <button
                type="button"
                onClick={onOpenPalette}
                aria-label="Ir para ou criar…"
                className={cn(
                  'group flex items-center rounded-xl bg-[var(--dock-surface)] ring-1 ring-inset ring-[var(--dock-border)] text-[var(--dock-fg-muted)] hover:bg-[var(--dock-surface-hover)] hover:ring-[var(--dock-border-strong)] hover:text-[var(--dock-fg)] cursor-pointer transition-all',
                  isCompact
                    ? 'mx-auto h-10 w-10 justify-center'
                    : 'w-full h-[var(--ctrl-sm)] gap-2 px-2.5 text-[0.8125rem]'
                )}
              >
                <Search className="h-3.5 w-3.5 shrink-0 text-[var(--dock-fg-muted)] group-hover:text-[var(--dock-accent-fg)] transition-colors" />
                {!isCompact && (
                  <>
                    <span className="flex-1 truncate text-left">Ir para ou criar…</span>
                    <span className="inline-flex items-center gap-0.5 shrink-0">
                      <kbd className="dock-kbd">{modKey}</kbd>
                      <kbd className="dock-kbd">K</kbd>
                    </span>
                  </>
                )}
              </button>
            </DockTooltip>
          </div>

          {/* 3. ÁREA DE NAVEGAÇÃO PRINCIPAL */}
          <nav
            aria-label="Seções"
            className={cn(
              'dock-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden pb-3',
              isCompact ? 'px-1.5 space-y-2.5' : 'px-3 space-y-4'
            )}
          >
            {/* Cartão-âncora Início */}
            {!isGuest && (
              <div className="pt-1">
                <DockTooltip
                  enabled={isCompact}
                  label="Início"
                  shortcut={['G', 'I']}
                >
                  <NavLink
                    to="/"
                    end
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center rounded-xl no-underline transition-all duration-150 outline-none',
                        isCompact
                          ? 'mx-auto h-11 w-11 justify-center'
                          : 'h-[calc(var(--ctrl-sm)+0.5rem)] gap-2.5 pl-2 pr-2.5',
                        isActive
                          ? 'bg-[var(--dock-surface-active)] text-[var(--dock-fg)] font-semibold ring-1 ring-inset ring-[var(--dock-border-strong)]'
                          : 'bg-[var(--dock-surface)] text-[var(--dock-fg-secondary)] ring-1 ring-inset ring-[var(--dock-border)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-fg)]'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          aria-hidden="true"
                          className={cn(
                            'pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-r-full transition-all duration-200',
                            isActive
                              ? 'h-5 bg-[var(--dock-accent)] shadow-[0_0_10px_var(--dock-accent)] opacity-100'
                              : 'h-0 opacity-0'
                          )}
                        />
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center justify-center rounded-lg transition-colors',
                            isCompact ? 'h-8 w-8' : 'h-7 w-7',
                            isActive
                              ? 'bg-[var(--dock-accent-soft)] text-[var(--dock-accent-fg)] ring-1 ring-inset ring-[var(--dock-accent-border)]'
                              : 'bg-white/[0.06] text-[var(--dock-fg-secondary)] group-hover:text-[var(--dock-fg)]'
                          )}
                        >
                          <Home className="h-[15px] w-[15px]" />
                        </span>
                        {!isCompact && (
                          <>
                            <span className="flex-1 truncate text-[0.875rem] leading-none">
                              Início
                            </span>
                            <span
                              aria-hidden="true"
                              className={cn(
                                'h-2 w-2 rounded-full shrink-0',
                                totalPending > 0
                                  ? 'bg-[var(--dock-accent)] shadow-[0_0_8px_var(--dock-accent)]'
                                  : 'bg-[var(--dock-ok)]/80'
                              )}
                            />
                          </>
                        )}
                      </>
                    )}
                  </NavLink>
                </DockTooltip>
              </div>
            )}

            {/* Grupos editoriais recolhíveis */}
            {groups.map((group) => {
              const isGroupClosed = !isCompact && Boolean(closedGroups[group.title]);
              const groupPending = group.items.reduce(
                (acc, item) => acc + (item.countKey ? navCounts[item.countKey] : 0),
                0
              );
              const groupHasActive = group.items.some(
                (item) =>
                  location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
              );

              return (
                <section key={group.title} aria-label={group.title}>
                  {isCompact ? (
                    <div
                      aria-hidden="true"
                      className="mx-auto mb-2 h-px w-6 bg-[var(--dock-border-strong)]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.title)}
                      aria-expanded={!isGroupClosed}
                      className="group/sec mb-1.5 flex w-full items-center gap-2 px-1.5 py-1 text-left cursor-pointer rounded-md hover:bg-white/[0.03] transition-colors"
                    >
                      <span className="text-[0.71875rem] font-medium text-[var(--dock-fg-muted)] group-hover/sec:text-[var(--dock-fg-secondary)] transition-colors truncate">
                        {group.title}
                      </span>
                      {isGroupClosed && groupHasActive && (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--dock-accent)]"
                        />
                      )}
                      {isGroupClosed && groupPending > 0 && (
                        <span className="rounded px-1.5 py-0.5 font-mono text-[0.65rem] font-semibold leading-none bg-[var(--dock-accent-soft)] text-[var(--dock-accent-fg)]">
                          {groupPending > 99 ? '99+' : groupPending}
                        </span>
                      )}
                      <span
                        aria-hidden="true"
                        className="h-px flex-1 bg-[var(--dock-border)] group-hover/sec:bg-[var(--dock-border-strong)] transition-colors"
                      />
                      <ChevronDown
                        className={cn(
                          'h-3 w-3 shrink-0 text-[var(--dock-fg-muted)] transition-transform duration-150',
                          isGroupClosed && '-rotate-90'
                        )}
                      />
                    </button>
                  )}

                  {!isGroupClosed && (
                    <ul className={cn(isCompact ? 'space-y-1.5' : 'space-y-1')}>
                      {group.items.map((item) => {
                        const count = item.countKey ? navCounts[item.countKey] : 0;
                        return (
                          <li key={item.to}>
                            <NavRow item={item} count={count} isCompact={isCompact} />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </nav>

          {/* 4. RODAPÉ: ALERTA 2FA, DECK DE PREFERÊNCIAS E IDENTIDADE */}
          <div
            className={cn(
              'shrink-0 border-t border-[var(--dock-border)] bg-black/20 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
              isCompact ? 'px-2 pt-2.5 space-y-2' : 'px-3 pt-2.5 space-y-2'
            )}
          >
            {/* Faixa de segurança 2FA (quando pendente) */}
            {needs2FA && (
              <DockTooltip
                enabled={isCompact}
                label="Ativar verificação em duas etapas (2FA)"
              >
                <button
                  type="button"
                  onClick={onOpenSetup2FA}
                  aria-label="Ativar verificação em duas etapas"
                  className={cn(
                    'group relative flex items-center rounded-xl bg-[var(--dock-accent-soft)] text-[var(--dock-accent-fg)] ring-1 ring-inset ring-[var(--dock-accent-border)] hover:brightness-110 cursor-pointer transition-all',
                    isCompact
                      ? 'mx-auto h-10 w-10 justify-center'
                      : 'w-full gap-2 px-2.5 py-2 text-left'
                  )}
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  {!isCompact && (
                    <>
                      <span className="flex-1 text-[0.75rem] font-medium leading-snug">
                        Ativar verificação em duas etapas (2FA)
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-75 group-hover:translate-x-0.5 transition-transform" />
                    </>
                  )}
                  {isCompact && (
                    <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[var(--dock-accent)]" />
                  )}
                </button>
              </DockTooltip>
            )}

            {/* Deck tátil de controles (Tema + Modo Bancada) */}
            {isCompact ? (
              <div className="flex flex-col items-center gap-1.5">
                <DockTooltip
                  enabled
                  label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
                >
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    aria-label="Alternar tema"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--dock-surface)] text-[var(--dock-fg-secondary)] ring-1 ring-inset ring-[var(--dock-border)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-fg)] cursor-pointer transition-colors"
                  >
                    {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  </button>
                </DockTooltip>

                <DockTooltip
                  enabled
                  label="Modo Bancada: letras e botões maiores"
                >
                  <button
                    type="button"
                    onClick={onToggleDensity}
                    aria-pressed={isBancada}
                    aria-label="Modo Bancada: letras e botões maiores"
                    className={cn(
                      'inline-flex h-10 w-10 items-center justify-center rounded-xl ring-1 ring-inset cursor-pointer transition-colors',
                      isBancada
                        ? 'bg-[var(--dock-accent-soft)] text-[var(--dock-accent-fg)] ring-[var(--dock-accent-border)]'
                        : 'bg-[var(--dock-surface)] text-[var(--dock-fg-secondary)] ring-[var(--dock-border)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-fg)]'
                    )}
                  >
                    <Type className="h-4 w-4" />
                  </button>
                </DockTooltip>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--dock-surface)] p-1 ring-1 ring-inset ring-[var(--dock-border)]">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
                  title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
                  className="flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-[0.78125rem] font-medium text-[var(--dock-fg-secondary)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-fg)] cursor-pointer transition-colors"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-3.5 w-3.5 shrink-0 text-[var(--dock-accent-fg)]" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{theme === 'dark' ? 'Claro' : 'Escuro'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleDensity}
                  aria-pressed={isBancada}
                  aria-label="Modo Bancada: letras e botões maiores"
                  title="Modo Bancada: letras e botões maiores"
                  className={cn(
                    'flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-[0.78125rem] font-medium cursor-pointer transition-all',
                    isBancada
                      ? 'bg-[var(--dock-accent-soft)] text-[var(--dock-accent-fg)] ring-1 ring-inset ring-[var(--dock-accent-border)]'
                      : 'text-[var(--dock-fg-secondary)] hover:bg-[var(--dock-surface-hover)] hover:text-[var(--dock-fg)]'
                  )}
                >
                  <Type className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Bancada</span>
                </button>
              </div>
            )}

            {/* Cartão do usuário + Sair */}
            {isCompact ? (
              <Popover.Root open={accountOpen} onOpenChange={setAccountOpen}>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    aria-label={user?.nome || 'Usuário'}
                    className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl hover:bg-[var(--dock-surface-hover)] cursor-pointer transition-colors"
                  >
                    <DockMonogram name={user?.nome} />
                  </button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content
                    side="right"
                    align="end"
                    sideOffset={14}
                    className="z-[90] w-60 rounded-2xl bg-[var(--dock-bg-elevated)] p-3 text-[var(--dock-fg)] ring-1 ring-[var(--dock-border-strong)] shadow-[0_18px_42px_-10px_rgba(0,0,0,0.72)] animate-fade-in"
                  >
                    <div className="flex items-center gap-2.5 pb-2.5 border-b border-[var(--dock-border)]">
                      <DockMonogram name={user?.nome} />
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="text-[0.84375rem] font-semibold text-[var(--dock-fg)] truncate">
                          {user?.nome || 'Usuário'}
                        </p>
                        <p className="mt-0.5 font-mono text-[0.72rem] text-[var(--dock-fg-muted)] truncate capitalize">
                          {roleLabel}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        onLogout();
                      }}
                      className="mt-2 flex w-full items-center justify-center gap-2 h-9 rounded-xl bg-[var(--dock-danger-bg)] text-[0.8125rem] font-medium text-[var(--dock-danger-fg)] hover:brightness-110 cursor-pointer transition-all"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sair</span>
                    </button>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-[var(--dock-surface)] p-2 ring-1 ring-inset ring-[var(--dock-border)]">
                <DockMonogram name={user?.nome} size="sm" />
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="text-[0.8125rem] font-medium text-[var(--dock-fg)] truncate">
                    {user?.nome || 'Usuário'}
                  </p>
                  <p className="mt-0.5 font-mono text-[0.7rem] text-[var(--dock-fg-muted)] truncate capitalize">
                    {roleLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Sair"
                  title="Sair"
                  className="inline-flex shrink-0 items-center gap-1 h-8 px-2 rounded-lg text-[0.78125rem] font-medium text-[var(--dock-fg-secondary)] hover:bg-[var(--dock-danger-bg)] hover:text-[var(--dock-danger-fg)] cursor-pointer transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sair</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </Tooltip.Provider>
  );
}
