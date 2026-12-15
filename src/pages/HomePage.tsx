import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckSquare,
  Clock,
  FileText,
  FlaskConical,
  Layers,
  Lightbulb,
  Microscope,
  Package,
  BookOpen,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import type { Agendamento, PainelResumo, PainelTaskSummary } from '@/types/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  AdaptiveTable,
  Avatar,
  AvatarStack,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  KpiStrip,
  PageHeader,
  ProgressBar,
  Section,
  TableSkeleton,
} from '@/components/ui';
import { buildAlerts } from '@/components/layout/NotificationBell';
import { formatShortDateTime, MONTHS_PT, MONTHS_SHORT_PT } from '@/lib/format';
import { cn } from '@/lib/cn';

const MODULES = [
  { to: '/tarefas', icon: CheckSquare, label: 'Tarefas', desc: 'Atribuições em andamento, revisões e acervo concluído.' },
  { to: '/pta', icon: Calendar, label: 'Planejamento mensal', desc: 'Avanço mensal por tópico de pesquisa e síntese.' },
  { to: '/agenda', icon: CalendarClock, label: 'Agenda do Lab', desc: 'Reservas de equipamentos, horários e relatos de uso.' },
  { to: '/equipamentos', icon: Microscope, label: 'Equipamentos', desc: 'Inventário de ativos, vídeos de treinamento e POPs.' },
  { to: '/insumos', icon: Package, label: 'Insumos', desc: 'Reagentes, EPIs, lotes, FDS, GHS, NR-20 e controlados.' },
  { to: '/pops', icon: FileText, label: 'POPs', desc: 'Procedimentos operacionais padrão com revisões e Word.' },
  { to: '/processos', icon: FlaskConical, label: 'Processos de P&D', desc: 'Protocolos, etapas, execuções guiadas e fluxogramas.' },
  { to: '/licoes', icon: Lightbulb, label: 'Lições aprendidas', desc: 'Registros práticos e recomendações da equipe.' },
  { to: '/artigos', icon: BookOpen, label: 'Artigos', desc: 'Busca unificada Scopus + OpenAlex e lista pessoal.' },
  { to: '/rspace', icon: Layers, label: 'RSpace ELN', desc: 'Caderno eletrônico, formulários e amostras.' },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

function taskBadge(t: PainelTaskSummary) {
  if (t.status === 'em_revisao') return <Badge tone="review">Em revisão</Badge>;
  if (t.atrasada) return <Badge tone="danger">Atrasada</Badge>;
  return <Badge tone="live">Em andamento</Badge>;
}

function dateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const { data: resumo, isLoading, error, refetch } = useQuery({
    queryKey: ['painel-resumo'],
    queryFn: () => apiJson<PainelResumo>('/painel/resumo'),
  });

  const { data: minhasReservas } = useQuery({
    queryKey: ['agendamentos-minhas-home'],
    queryFn: () => apiJson<Agendamento[]>('/agendamentos/minhas?incluir_cancelados=false'),
    staleTime: 60_000,
  });

  const today = React.useMemo(() => new Date(), []);
  const [calMonth, setCalMonth] = React.useState(today.getMonth());
  const [calYear, setCalYear] = React.useState(today.getFullYear());
  const [selectedDay, setSelectedDay] = React.useState<string | null>(null);

  const firstName = String(user?.nome || '').trim().split(/\s+/)[0] || '';
  const todayLabel = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(today);

  const alerts = React.useMemo(() => buildAlerts(resumo), [resumo]);

  // Agenda unificada: entregas de tarefas + minhas reservas de equipamentos!
  const agendaItems = React.useMemo(() => {
    const tasks = resumo
      ? resumo.gestor && resumo.equipe
        ? [...(resumo.equipe.atencao || []), ...(resumo.eu.proximas || [])]
        : resumo.eu.proximas || []
      : [];
    const seen = new Set<string>();
    const list: Array<{
      id: string;
      kind: 'tarefa' | 'reserva';
      title: string;
      date: Date;
      late?: boolean;
      meta: string;
      to: string;
    }> = [];

    tasks.forEach((t) => {
      if (!t.prazo) return;
      const d = new Date(t.prazo);
      if (Number.isNaN(d.getTime())) return;
      const k = `t-${t.id}`;
      if (seen.has(k)) return;
      seen.add(k);
      list.push({
        id: k,
        kind: 'tarefa',
        title: t.titulo,
        date: d,
        late: t.atrasada || d < new Date(),
        meta: 'Tarefa',
        to: `/tarefas/${t.id}`,
      });
    });

    (minhasReservas || []).forEach((r) => {
      if (r.status === 'cancelado') return;
      const d = new Date(r.inicio);
      if (Number.isNaN(d.getTime())) return;
      if (d < new Date(Date.now() - 24 * 3600 * 1000)) return;
      list.push({
        id: `r-${r.id}`,
        kind: 'reserva',
        title: r.equipamento_nome,
        date: d,
        meta: 'Reserva',
        to: `/agenda/${r.equipamento_id}`,
      });
    });

    return list.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [resumo, minhasReservas]);

  const byDay = React.useMemo(() => {
    const map = new Map<string, typeof agendaItems>();
    agendaItems.forEach((item) => {
      const k = dateKey(item.date);
      const arr = map.get(k) || [];
      arr.push(item);
      map.set(k, arr);
    });
    return map;
  }, [agendaItems]);

  const calendarCells = React.useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const start = new Date(calYear, calMonth, 1 - first.getDay());
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const total = Math.ceil((first.getDay() + daysInMonth) / 7) * 7;
    return Array.from({ length: total }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [calYear, calMonth]);

  const visibleAgenda = React.useMemo(() => {
    if (selectedDay) return byDay.get(selectedDay) || [];
    return agendaItems.slice(0, 7);
  }, [selectedDay, byDay, agendaItems]);

  const todayKey = dateKey(today);

  return (
    <div>
      <PageHeader
        eyebrow={todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1)}
        title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        description={
          isLoading
            ? 'Carregando o resumo do laboratório…'
            : alerts.length
            ? `${alerts.length} ${alerts.length === 1 ? 'item precisa' : 'itens precisam'} da sua atenção hoje.`
            : 'Nenhuma pendência crítica no momento. Bom trabalho!'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate('/agenda')}>
              <CalendarClock className="h-3.5 w-3.5" />
              Agenda do Lab
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate('/tarefas')}>
              <CheckSquare className="h-3.5 w-3.5" />
              Ver tarefas
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : error || !resumo ? (
        <ErrorState title="Não foi possível carregar o painel." onRetry={() => refetch()} />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.62fr)_minmax(310px,1fr)] gap-10 items-start">
          {/* Coluna principal */}
          <div className="min-w-0 space-y-9">
            {/* Precisa de você — agora visível para TODOS os perfis, inclusive Admin! */}
            <Section
              title={alerts.length ? 'Precisa de você' : 'Tudo em dia'}
              meta={alerts.length ? String(alerts.length) : undefined}
            >
              {alerts.length === 0 ? (
                <EmptyState
                  title="Nenhuma pendência imediata"
                  description="Sem relatos devolvidos, tarefas atrasadas ou cadastros pendentes."
                  action={
                    <Button variant="secondary" size="sm" onClick={() => navigate('/equipamentos')}>
                      Consultar equipamentos
                    </Button>
                  }
                />
              ) : (
                <ul className="divide-y divide-border-soft border-y border-border-soft">
                  {alerts.map((a) => (
                    <li
                      key={a.key}
                      className="grid grid-cols-[8px_minmax(0,1fr)] sm:grid-cols-[8px_minmax(0,1fr)_auto] items-start gap-x-3.5 gap-y-2 py-4"
                    >
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full mt-2',
                          a.tone === 'danger'
                            ? 'bg-danger-solid'
                            : a.tone === 'info'
                            ? 'bg-info-solid'
                            : 'bg-warning-solid'
                        )}
                      />
                      <div className="min-w-0">
                        <p className="text-[0.9375rem] font-semibold text-fg leading-snug">{a.title}</p>
                        <p className="text-[0.84375rem] text-fg-muted mt-0.5">{a.text}</p>
                        <span className="font-mono text-[0.75rem] text-fg-muted mt-1 inline-block">{a.tag}</span>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(a.to)}
                        className="col-start-2 sm:col-start-3 justify-self-start sm:self-center"
                      >
                        {a.action}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            {/* KPIs clicáveis (Gestor + Admin) */}
            {resumo.gestor && resumo.equipe && (
              <KpiStrip
                items={[
                  {
                    label: 'Tarefas atrasadas',
                    value: resumo.equipe.tarefas.atrasadas,
                    tone: resumo.equipe.tarefas.atrasadas > 0 ? 'danger' : 'default',
                    onClick: () => navigate('/tarefas?filtro=atrasadas'),
                  },
                  {
                    label: 'Aguardando revisão',
                    value: resumo.equipe.tarefas.em_revisao,
                    tone: resumo.equipe.tarefas.em_revisao > 0 ? 'review' : 'default',
                    onClick: () => navigate('/tarefas?filtro=em_revisao'),
                  },
                  {
                    label: 'Vencem em 7 dias',
                    value: resumo.equipe.tarefas.vencem_em_breve,
                    tone: resumo.equipe.tarefas.vencem_em_breve > 0 ? 'warning' : 'default',
                    onClick: () => navigate('/tarefas'),
                  },
                  {
                    label: `PTAs de ${resumo.equipe.relatos.mes_nome}`,
                    value: `${resumo.equipe.relatos.enviaram}/${resumo.equipe.relatos.esperados}`,
                    tone: 'info',
                    onClick: () => navigate('/pta'),
                  },
                ]}
              />
            )}

            {/* Tarefas que precisam de atenção / Minhas tarefas */}
            <Section
              title={resumo.gestor ? 'Tarefas em destaque da equipe' : 'Minhas tarefas em aberto'}
              meta={
                resumo.gestor && resumo.equipe && resumo.equipe.atencao_total > 5
                  ? `mostrando 5 de ${resumo.equipe.atencao_total}`
                  : undefined
              }
              actions={
                <Button variant="link" size="sm" onClick={() => navigate('/tarefas')}>
                  Ver todas
                </Button>
              }
            >
              {(() => {
                const list = resumo.gestor && resumo.equipe ? resumo.equipe.atencao.slice(0, 5) : resumo.eu.proximas;
                if (!list.length) {
                  return (
                    <EmptyState
                      title="Nenhuma tarefa pendente"
                      description="Quando uma tarefa estiver em aberto ou aguardando revisão, ela aparece aqui."
                    />
                  );
                }
                return (
                  <div className="divide-y divide-border-soft border-y border-border-soft">
                    {list.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => navigate(`/tarefas/${t.id}`)}
                        className="w-full text-left py-3.5 px-1.5 hover:bg-hover transition-colors cursor-pointer block"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[0.90625rem] font-semibold text-fg">{t.titulo}</span>
                          {taskBadge(t)}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[0.78125rem] text-fg-muted">
                            <Clock className="h-3.5 w-3.5" />
                            prazo: {formatShortDateTime(t.prazo)}
                          </span>
                          {resumo.gestor && t.atribuidos?.length > 0 && <AvatarStack names={t.atribuidos} max={3} />}
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </Section>

            {/* Desempenho da Equipe (Gestor) */}
            {resumo.gestor && resumo.equipe && (
              <Section
                title="Equipe"
                meta={`Pontualidade dos últimos ${resumo.equipe.janela_dias} dias`}
              >
                <AdaptiveTable
                  data={resumo.equipe.pessoas.filter((p) => p.abertas > 0 || p.concluidas > 0 || p.relata_no_mes)}
                  rowKey={(p) => p.id}
                  columns={[
                    {
                      key: 'nome',
                      header: 'Pesquisador',
                      render: (p) => <Avatar name={p.nome} showName strong />,
                    },
                    { key: 'abertas', header: 'Abertas', render: (p) => <span className="font-mono">{p.abertas}</span> },
                    {
                      key: 'atrasadas',
                      header: 'Atrasadas',
                      render: (p) => (
                        <span className={cn('font-mono', p.atrasadas > 0 && 'text-danger font-semibold')}>
                          {p.atrasadas}
                        </span>
                      ),
                    },
                    { key: 'prazo', header: 'No prazo', render: (p) => <ProgressBar value={p.no_prazo_pct} /> },
                    {
                      key: 'pta',
                      header: 'PTA',
                      render: (p) =>
                        !p.relata_no_mes ? (
                          <span className="text-fg-muted">—</span>
                        ) : p.relato_do_mes_enviado ? (
                          <Badge tone="success">Enviado</Badge>
                        ) : (
                          <Badge tone="warning">Pendente</Badge>
                        ),
                    },
                  ]}
                  renderMobileCard={(p) => (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Avatar name={p.nome} showName strong />
                        {p.relata_no_mes && (
                          <Badge tone={p.relato_do_mes_enviado ? 'success' : 'warning'}>
                            PTA {p.relato_do_mes_enviado ? 'enviado' : 'pendente'}
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-[0.8125rem] text-fg-muted font-mono">
                        <span>Abertas: <strong className="text-fg">{p.abertas}</strong></span>
                        <span>Atrasadas: <strong className={p.atrasadas > 0 ? 'text-danger' : 'text-fg'}>{p.atrasadas}</strong></span>
                        <ProgressBar value={p.no_prazo_pct} />
                      </div>
                    </div>
                  )}
                  empty={
                    <EmptyState
                      title="Ninguém com tarefas ou PTAs"
                      description="Atribua uma tarefa para acompanhar a carga da equipe."
                    />
                  }
                />
              </Section>
            )}

            {/* Tópicos do PTA em alerta (todos os gestores, não apenas admin) */}
            {resumo.gestor &&
              resumo.equipe?.pta_anual &&
              (resumo.equipe.pta_anual.atrasados_qtd > 0 || resumo.equipe.pta_anual.vencem_neste_mes_qtd > 0) && (
                <Section
                  title="Tópicos do PTA com prazo vencido ou no limite"
                  meta={`${resumo.equipe.pta_anual.atrasados_qtd} atrasado(s) · ${resumo.equipe.pta_anual.concluidos}/${resumo.equipe.pta_anual.total} concluído(s)`}
                >
                  <div className="divide-y divide-border-soft border-y border-border-soft">
                    {[
                      ...(resumo.equipe.pta_anual.atrasados || []).map((t) => ({ ...t, late: true })),
                      ...(resumo.equipe.pta_anual.vencem_neste_mes || []).map((t) => ({ ...t, late: false })),
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => navigate('/pta')}
                        className="w-full text-left py-3.5 px-1.5 hover:bg-hover transition-colors cursor-pointer block space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-fg">{t.titulo}</span>
                          <Badge tone={t.late ? 'danger' : 'warning'}>
                            {t.late ? `Atrasado · ${t.meses_atraso} mês(es)` : 'Vence neste mês'}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="font-mono text-[0.78125rem] text-fg-muted">
                            {String(t.mes_inicio).padStart(2, '0')}/{String(t.ano).slice(-2)} →{' '}
                            {String(t.mes_fim).padStart(2, '0')}/{String(t.ano).slice(-2)}
                          </span>
                          <ProgressBar value={t.avanco} />
                        </div>
                      </button>
                    ))}
                  </div>
                </Section>
              )}

            {/* Diretório completo de módulos (para colaboradores e acesso rápido) */}
            {!resumo.gestor && (
              <Section title="Módulos do laboratório">
                <ul className="divide-y divide-border-soft border-y border-border-soft">
                  {MODULES.map((m) => {
                    const Icon = m.icon;
                    return (
                      <li key={m.to}>
                        <button
                          type="button"
                          onClick={() => navigate(m.to)}
                          className="w-full grid grid-cols-[32px_minmax(0,1fr)_auto] sm:grid-cols-[32px_180px_minmax(0,1fr)_auto] items-center gap-3 py-3 px-1.5 text-left hover:bg-hover transition-colors cursor-pointer"
                        >
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-fg-secondary">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="font-medium text-fg text-[0.875rem]">{m.label}</span>
                          <span className="hidden sm:block text-[0.8125rem] text-fg-muted truncate">{m.desc}</span>
                          <ArrowRight className="h-4 w-4 text-fg-muted" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Section>
            )}
          </div>

          {/* Coluna lateral: Agenda Unificada (Entregas + Reservas) */}
          <aside className="xl:sticky xl:top-20 space-y-5 rounded-xl border border-border bg-inset/50 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[0.9375rem] font-semibold text-fg">Agenda de entregas e reservas</h2>
              <Button
                variant="link"
                size="sm"
                onClick={() => {
                  setCalMonth(today.getMonth());
                  setCalYear(today.getFullYear());
                  setSelectedDay(null);
                }}
              >
                Hoje
              </Button>
            </div>

            <div className="grid grid-cols-[1.4fr_1fr] gap-2">
              <select
                aria-label="Mês"
                value={calMonth}
                onChange={(e) => {
                  setCalMonth(Number(e.target.value));
                  setSelectedDay(null);
                }}
                className="h-[var(--ctrl-sm)] rounded-lg border border-border-strong bg-surface px-2.5 text-[0.84375rem] font-medium text-fg cursor-pointer"
              >
                {MONTHS_PT.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                aria-label="Ano"
                value={calYear}
                onChange={(e) => {
                  setCalYear(Number(e.target.value));
                  setSelectedDay(null);
                }}
                className="h-[var(--ctrl-sm)] rounded-lg border border-border-strong bg-surface px-2.5 text-[0.84375rem] font-medium text-fg font-mono cursor-pointer"
              >
                {[today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="grid grid-cols-7 text-center text-[0.75rem] font-medium text-fg-muted mb-1">
                {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-1 text-center">
                {calendarCells.map((d) => {
                  const k = dateKey(d);
                  const outside = d.getMonth() !== calMonth;
                  const items = byDay.get(k) || [];
                  const hasLate = items.some((x) => x.late);
                  const isSelected = selectedDay === k;
                  const isToday = k === todayKey;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSelectedDay(isSelected ? null : k)}
                      aria-pressed={isSelected}
                      className={cn(
                        'relative mx-auto h-9 w-9 sm:h-10 sm:w-10 rounded-lg font-mono text-[0.8125rem] inline-flex items-center justify-center cursor-pointer transition-colors',
                        outside ? 'text-fg-muted/50' : 'text-fg',
                        isToday && !isSelected && 'ring-1 ring-border-control font-semibold',
                        isSelected ? 'bg-primary text-primary-fg font-semibold' : 'hover:bg-subtle'
                      )}
                    >
                      {d.getDate()}
                      {items.length > 0 && (
                        <span
                          className={cn(
                            'absolute bottom-1 h-1 w-1 rounded-full',
                            isSelected ? 'bg-primary-fg' : hasLate ? 'bg-danger-solid' : 'bg-signal'
                          )}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-border-soft space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[0.84375rem] font-semibold text-fg">
                  {selectedDay ? `Compromissos em ${selectedDay.split('-').reverse().join('/')}` : 'Próximos compromissos'}
                </h3>
                {selectedDay && (
                  <button
                    type="button"
                    onClick={() => setSelectedDay(null)}
                    className="text-[0.78125rem] text-fg-muted hover:text-fg underline cursor-pointer"
                  >
                    Ver todos
                  </button>
                )}
              </div>

              {visibleAgenda.length === 0 ? (
                <p className="text-[0.8125rem] text-fg-muted py-4 text-center">
                  Nenhum compromisso nesta data.
                </p>
              ) : (
                <ul className="divide-y divide-border-soft border-t border-border-soft">
                  {visibleAgenda.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => navigate(item.to)}
                        className="w-full grid grid-cols-[44px_minmax(0,1fr)] items-center gap-3 py-2.5 px-1 text-left hover:bg-hover transition-colors cursor-pointer"
                      >
                        <div className="flex flex-col leading-none">
                          <span className={cn('font-mono text-[1.0625rem] font-semibold', item.late ? 'text-danger' : 'text-fg')}>
                            {String(item.date.getDate()).padStart(2, '0')}
                          </span>
                          <span className="text-[0.72rem] text-fg-muted mt-1">{MONTHS_SHORT_PT[item.date.getMonth()]}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[0.84375rem] font-medium text-fg truncate">{item.title}</p>
                          <div className="mt-1 flex items-center gap-2 font-mono text-[0.72rem] text-fg-muted">
                            <span>{item.date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                            <span>·</span>
                            <span>{item.meta}</span>
                            {item.late && <span className="text-danger font-semibold">atrasada</span>}
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
