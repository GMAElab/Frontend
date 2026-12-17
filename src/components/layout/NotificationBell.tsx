import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import * as Popover from '@radix-ui/react-popover';
import { Bell, RefreshCw } from 'lucide-react';
import type { PainelResumo } from '@/types/api';
import { pluralize } from '@/lib/format';
import { cn } from '@/lib/cn';

export interface AlertItem {
  key: string;
  tag: string;
  tone: 'warning' | 'danger' | 'info' | 'ok';
  title: string;
  text: string;
  to: string;
  action: string;
}

export function buildAlerts(resumo?: PainelResumo | null): AlertItem[] {
  if (!resumo) return [];
  const list: AlertItem[] = [];

  if (resumo.gestor && resumo.equipe) {
    const { relatos, pta_anual, tarefas } = resumo.equipe;
    if ((resumo.cadastros_pendentes || 0) > 0) {
      const n = resumo.cadastros_pendentes!;
      list.push({
        key: `cad|${n}`,
        tag: 'Cadastro',
        tone: 'warning',
        title: `${pluralize(n, 'pedido', 'pedidos')} de cadastro aguardando aprovação`,
        text: 'Revise os pedidos para liberar o acesso de novos membros.',
        to: '/admin/usuarios',
        action: 'Revisar pedidos',
      });
    }
    if ((relatos.aguardando_avaliacao || 0) > 0) {
      const n = relatos.aguardando_avaliacao!;
      list.push({
        key: `pta-av|${n}|${relatos.mes_nome}`,
        tag: 'PTAs',
        tone: 'info',
        title: `${pluralize(n, 'PTA aguarda', 'PTAs aguardam')} sua avaliação`,
        text: `Relatos de ${relatos.mes_nome} enviados pela equipe.`,
        to: '/pta',
        action: 'Avaliar PTAs',
      });
    }
    if (pta_anual && pta_anual.atrasados_qtd > 0) {
      const n = pta_anual.atrasados_qtd;
      list.push({
        key: `pta-at|${n}`,
        tag: 'PTA anual',
        tone: 'danger',
        title: `${pluralize(n, 'tópico', 'tópicos')} do planejamento anual com prazo vencido`,
        text: 'Tópicos com previsão encerrada e avanço abaixo de 100%.',
        to: '/pta',
        action: 'Ver planejamento',
      });
    }
    if (tarefas.atrasadas > 0) {
      const n = tarefas.atrasadas;
      list.push({
        key: `tar-eq|${n}`,
        tag: 'Tarefas',
        tone: 'danger',
        title: `${pluralize(n, 'tarefa atrasada', 'tarefas atrasadas')} na equipe`,
        text: 'Abra a lista filtrada para redistribuir ou ajustar prazos.',
        to: '/tarefas?filtro=atrasadas',
        action: 'Ver atrasadas',
      });
    }
  } else {
    const eu = resumo.eu;
    if (eu.relata_no_mes && !eu.relato_do_mes_enviado) {
      list.push({
        key: `pta-eu|${eu.mes_nome}`,
        tag: 'Relato mensal',
        tone: 'warning',
        title: `Registre seu PTA de ${eu.mes_nome}`,
        text: 'Informe o avanço de cada tópico de pesquisa deste mês.',
        to: '/pta',
        action: 'Registrar PTA',
      });
    }
    if (eu.relatos_devolvidos > 0) {
      list.push({
        key: `pta-dev|${eu.relatos_devolvidos}`,
        tag: 'PTA mensal',
        tone: 'danger',
        title: `${pluralize(eu.relatos_devolvidos, 'PTA devolvido', 'PTAs devolvidos')} para ajuste`,
        text: 'A coordenação pediu ajustes no seu relato mensal.',
        to: '/pta',
        action: 'Corrigir PTA',
      });
    }
    if (eu.atrasadas > 0) {
      list.push({
        key: `tar-eu|${eu.atrasadas}`,
        tag: 'Tarefas',
        tone: 'danger',
        title: `Você tem ${pluralize(eu.atrasadas, 'tarefa atrasada', 'tarefas atrasadas')}`,
        text: 'Atualize o andamento ou combine um novo prazo.',
        to: '/tarefas?filtro=atrasadas',
        action: 'Abrir tarefas',
      });
    }
  }

  return list;
}

const SEEN_KEY = 'sgci-notificacoes-vistas';

function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]') as string[]);
  } catch {
    return new Set();
  }
}

export function NotificationBell({
  resumo,
  updatedAt,
  onRefresh,
  isFetching,
}: {
  resumo?: PainelResumo;
  updatedAt?: number;
  onRefresh: () => void;
  isFetching: boolean;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = React.useState(false);
  const [seen, setSeen] = React.useState<Set<string>>(() => readSeen());

  const alerts = React.useMemo(() => buildAlerts(resumo), [resumo]);
  const unread = alerts.filter((a) => !seen.has(a.key)).length;

  const markAllSeen = () => {
    const next = new Set(seen);
    alerts.forEach((a) => next.add(a.key));
    setSeen(next);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(next)));
    } catch {
      // ignore
    }
  };

  const dotTone = {
    warning: 'bg-warning-solid',
    danger: 'bg-danger-solid',
    info: 'bg-info-solid',
    ok: 'bg-success-solid',
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) markAllSeen();
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={unread ? `Notificações: ${unread} nova${unread > 1 ? 's' : ''}` : 'Notificações'}
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-secondary hover:bg-subtle hover:text-fg cursor-pointer transition-colors"
        >
          <Bell className="h-[18px] w-[18px]" />
          {unread > 0 && (
            <span className="absolute top-1 right-0.5 min-w-4 h-4 px-1 inline-flex items-center justify-center rounded-full bg-signal text-on-signal font-mono text-[0.625rem] font-semibold ring-2 ring-surface">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-[80] w-[min(390px,calc(100vw-1.5rem))] max-h-[min(500px,72dvh)] flex flex-col rounded-xl border border-border bg-surface shadow-[var(--shadow-pop)] overflow-hidden animate-fade-in"
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border-soft">
            <h2 className="text-[0.9375rem] font-semibold text-fg">Notificações</h2>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 text-[0.8125rem] text-fg-muted hover:text-fg cursor-pointer"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
              Atualizar
            </button>
          </div>

          <ul className="flex-1 overflow-y-auto divide-y divide-border-soft">
            {alerts.length === 0 ? (
              <li className="px-6 py-8 text-center">
                <p className="text-[0.875rem] font-semibold text-fg">Nada novo por aqui.</p>
                <p className="mt-1 text-[0.8125rem] text-fg-muted">
                  Quando algo precisar de você, aparece neste sino.
                </p>
              </li>
            ) : (
              alerts.map((a) => (
                <li key={a.key} className="grid grid-cols-[8px_minmax(0,1fr)] gap-x-3 gap-y-1 px-4 py-3.5">
                  <span className={cn('h-2 w-2 rounded-full mt-1.5', dotTone[a.tone])} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[0.875rem] font-semibold text-fg leading-snug">{a.title}</p>
                    <p className="text-[0.8125rem] text-fg-muted mt-0.5 leading-snug">{a.text}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="font-mono text-[0.72rem] text-fg-muted">{a.tag}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate(a.to);
                        }}
                        className="text-[0.8125rem] font-medium text-fg underline underline-offset-3 hover:text-signal-text cursor-pointer"
                      >
                        {a.action}
                      </button>
                    </div>
                  </div>
                </li>
              ))
            )}
          </ul>

          {updatedAt && (
            <p className="px-4 py-2 border-t border-border-soft bg-inset font-mono text-[0.72rem] text-fg-muted">
              Atualizado às {new Date(updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </p>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
