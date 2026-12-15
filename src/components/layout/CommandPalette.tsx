import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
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
  Plus,
  Moon,
  Sun,
  Type,
  Lock,
  LogOut,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { normalizeText } from '@/lib/format';
import { cn } from '@/lib/cn';

interface CommandItem {
  id: string;
  group: 'Ir para' | 'Criar' | 'Sistema';
  label: string;
  terms?: string;
  keys?: string[];
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export function CommandPalette({
  open,
  initialQuery = '',
  onOpenChange,
}: {
  open: boolean;
  initialQuery?: string;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { user, isGuest, isManager, isAdmin, logout, openSetup2FA } = useAuth();
  const { theme, toggleTheme, isBancada, toggleDensity } = useTheme();
  const [query, setQuery] = React.useState(initialQuery);
  const [activeIdx, setActiveIdx] = React.useState(0);

  React.useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setActiveIdx(0);
    }
  }, [open, initialQuery]);

  const commands = React.useMemo<CommandItem[]>(() => {
    const go = (path: string) => {
      onOpenChange(false);
      navigate(path);
    };

    const nav: CommandItem[] = isGuest
      ? [
          { id: 'go-eq', group: 'Ir para', label: 'Equipamentos', keys: ['G', 'E'], icon: Microscope, run: () => go('/equipamentos') },
          { id: 'go-ag', group: 'Ir para', label: 'Agenda do Lab', keys: ['G', 'A'], icon: CalendarClock, run: () => go('/agenda') },
        ]
      : [
          { id: 'go-home', group: 'Ir para', label: 'Início', keys: ['G', 'I'], icon: Home, run: () => go('/') },
          { id: 'go-tasks', group: 'Ir para', label: 'Tarefas', keys: ['G', 'T'], icon: CheckSquare, run: () => go('/tarefas') },
          { id: 'go-pta', group: 'Ir para', label: 'Planejamento mensal (PTA)', keys: ['G', 'M'], icon: Calendar, run: () => go('/pta') },
          { id: 'go-agenda', group: 'Ir para', label: 'Agenda do Lab', keys: ['G', 'G'], icon: CalendarClock, run: () => go('/agenda') },
          { id: 'go-eq', group: 'Ir para', label: 'Equipamentos', keys: ['G', 'E'], icon: Microscope, run: () => go('/equipamentos') },
          { id: 'go-ins', group: 'Ir para', label: 'Insumos', keys: ['G', 'N'], icon: Package, run: () => go('/insumos') },
          { id: 'go-pops', group: 'Ir para', label: 'POPs', keys: ['G', 'O'], icon: FileText, run: () => go('/pops') },
          { id: 'go-proc', group: 'Ir para', label: 'Processos de P&D', keys: ['G', 'P'], icon: FlaskConical, run: () => go('/processos') },
          { id: 'go-les', group: 'Ir para', label: 'Lições aprendidas', keys: ['G', 'L'], icon: Lightbulb, run: () => go('/licoes') },
          { id: 'go-art', group: 'Ir para', label: 'Artigos', keys: ['G', 'A'], icon: BookOpen, run: () => go('/artigos') },
          { id: 'go-rs', group: 'Ir para', label: 'RSpace ELN', keys: ['G', 'R'], icon: Layers, run: () => go('/rspace') },
          ...(isAdmin
            ? [{ id: 'go-adm', group: 'Ir para' as const, label: 'Administração', keys: ['G', 'D'], icon: Shield, run: () => go('/admin') }]
            : []),
        ];

    const create: CommandItem[] = isGuest
      ? []
      : [
          ...(isManager
            ? [{ id: 'new-task', group: 'Criar' as const, label: 'Nova tarefa', terms: 'atribuir equipe', icon: Plus, run: () => go('/tarefas?novo=1') }]
            : []),
          { id: 'new-eq', group: 'Criar', label: 'Novo equipamento', terms: 'ativo laboratorio', icon: Plus, run: () => go('/equipamentos?novo=1') },
          { id: 'new-ins', group: 'Criar', label: 'Novo insumo', terms: 'reagente estoque epi vidraria', icon: Plus, run: () => go('/insumos?novo=1') },
          { id: 'new-pop', group: 'Criar', label: 'Novo POP', terms: 'procedimento operacional', icon: Plus, run: () => go('/pops?novo=1') },
          { id: 'new-proc', group: 'Criar', label: 'Novo processo de P&D', terms: 'protocolo rota pesquisa', icon: Plus, run: () => go('/processos?novo=1') },
          { id: 'new-les', group: 'Criar', label: 'Nova lição aprendida', terms: 'aprendizado registro', icon: Plus, run: () => go('/licoes?novo=1') },
          { id: 'new-ag', group: 'Criar', label: 'Novo agendamento de equipamento', terms: 'reservar calendario', icon: Plus, run: () => go('/agenda?novo=1') },
        ];

    const system: CommandItem[] = [
      {
        id: 'sys-theme',
        group: 'Sistema',
        label: theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro',
        terms: 'aparencia dark light modo',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          toggleTheme();
          onOpenChange(false);
        },
      },
      {
        id: 'sys-density',
        group: 'Sistema',
        label: isBancada ? 'Voltar ao modo compacto' : 'Ativar Modo Bancada (letras e botões maiores)',
        terms: 'luvas tablet acessibilidade zoom densidade',
        icon: Type,
        run: () => {
          toggleDensity();
          onOpenChange(false);
        },
      },
      ...(!isGuest && user && !user.is_2fa_enabled
        ? [
            {
              id: 'sys-2fa',
              group: 'Sistema' as const,
              label: 'Ativar verificação em duas etapas (2FA)',
              terms: 'seguranca autenticador',
              icon: Lock,
              run: () => {
                onOpenChange(false);
                openSetup2FA();
              },
            },
          ]
        : []),
      {
        id: 'sys-logout',
        group: 'Sistema',
        label: 'Sair da conta',
        terms: 'logout encerrar sessao',
        icon: LogOut,
        run: () => {
          onOpenChange(false);
          logout();
        },
      },
    ];

    return [...nav, ...create, ...system];
  }, [isGuest, isManager, isAdmin, user, theme, isBancada, navigate, onOpenChange, toggleTheme, toggleDensity, openSetup2FA, logout]);

  const filtered = React.useMemo(() => {
    const terms = normalizeText(query).split(/\s+/).filter(Boolean);
    if (!terms.length) return commands;
    return commands.filter((c) => {
      const target = normalizeText(`${c.label} ${c.terms || ''} ${c.group}`);
      return terms.every((t) => target.includes(t));
    });
  }, [commands, query]);

  React.useEffect(() => {
    setActiveIdx((i) => Math.min(i, Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  if (!open) return null;

  let lastGroup: string | null = null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-[var(--overlay)] p-4 pt-[10vh] animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de comandos"
        className="w-full max-w-[580px] flex flex-col max-h-[min(500px,74dvh)] rounded-xl bg-surface border border-border shadow-[var(--shadow-pop)] overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 border-b border-border-soft text-fg-muted">
          <Search className="h-4 w-4 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
              } else if (e.key === 'Enter' && filtered[activeIdx]) {
                e.preventDefault();
                filtered[activeIdx].run();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onOpenChange(false);
              }
            }}
            placeholder="Ir para uma seção ou executar uma ação…"
            aria-label="Comando"
            className="flex-1 h-[3.25rem] bg-transparent text-[0.9375rem] text-fg placeholder:text-fg-muted outline-none"
          />
          <kbd className="kbd">Esc</kbd>
        </div>

        <div className="flex-1 overflow-y-auto p-1.5" role="listbox">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-[0.84375rem] text-fg-muted">Nenhum comando encontrado.</p>
          ) : (
            filtered.map((cmd, idx) => {
              const Icon = cmd.icon;
              const showGroup = cmd.group !== lastGroup;
              lastGroup = cmd.group;
              const selected = idx === activeIdx;
              return (
                <React.Fragment key={cmd.id}>
                  {showGroup && (
                    <p className="px-2.5 pt-2.5 pb-1 text-[0.75rem] font-medium text-fg-muted">{cmd.group}</p>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseMove={() => setActiveIdx(idx)}
                    onClick={() => cmd.run()}
                    className={cn(
                      'w-full flex items-center gap-2.5 h-10 px-2.5 rounded-lg text-left text-[0.875rem] cursor-pointer transition-colors',
                      selected ? 'bg-subtle text-fg font-medium' : 'text-fg-secondary hover:bg-hover'
                    )}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', selected ? 'text-fg' : 'text-fg-muted')} />
                    <span className="flex-1 truncate">{cmd.label}</span>
                    {cmd.keys && (
                      <span className="flex items-center gap-1">
                        {cmd.keys.map((k) => (
                          <kbd key={k} className="kbd">
                            {k}
                          </kbd>
                        ))}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 px-4 py-2.5 border-t border-border-soft bg-inset text-[0.75rem] text-fg-muted">
          <span className="inline-flex items-center gap-1"><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> navegar</span>
          <span className="inline-flex items-center gap-1"><kbd className="kbd">↵</kbd> abrir</span>
          <span className="inline-flex items-center gap-1"><kbd className="kbd">/</kbd> buscar na lista</span>
        </div>
      </div>
    </div>
  );
}
