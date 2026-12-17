import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageSquarePlus,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import type { Agendamento, BloqueioCalendario, Equipamento } from '@/types/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  Badge,
  Button,
  Combobox,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  NoteBox,
  PageHeader,
  Select,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useConfirm,
  useToast,
} from '@/components/ui';
import { formatDate, MONTHS_PT } from '@/lib/format';
import { cn } from '@/lib/cn';

function isoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function startOfWeek(d: Date) {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay(); // 0=Dom, 1=Seg
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

const HOURS = Array.from({ length: 10 }, (_, i) => 8 + i); // 08:00..17:00

export function AgendaPage() {
  const navigate = useNavigate();
  const { equipmentId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { user, isManager } = useAuth();

  const [activeTab, setActiveTab] = React.useState<'calendario' | 'minhas'>(() =>
    searchParams.get('aba') === 'minhas' ? 'minhas' : 'calendario'
  );
  const [selectedEqId, setSelectedEqId] = React.useState<string>(equipmentId || '');
  const [cursorDate, setCursorDate] = React.useState(() => new Date());
  const [mobileDayIdx, setMobileDayIdx] = React.useState(() => {
    const g = new Date().getDay();
    return g >= 1 && g <= 5 ? g - 1 : 0;
  });

  // Modais
  const [bookOpen, setBookOpen] = React.useState(false);
  const [editingRes, setEditingRes] = React.useState<Agendamento | null>(null);
  const [bookForm, setBookForm] = React.useState({
    equipamento_id: equipmentId || '',
    solicitante_nome: user?.nome || '',
    insumos: '',
    inicio: '',
    fim: '',
  });

  const [detailRes, setDetailRes] = React.useState<Agendamento | null>(null);
  const [feedbackOpen, setFeedbackOpen] = React.useState<Agendamento | null>(null);
  const [fbForm, setFbForm] = React.useState({
    atividades: '',
    resultado: '',
    observacoes: '',
    condicao_equipamento: 'normal' as 'normal' | 'atencao' | 'problema',
  });

  const [blocksOpen, setBlocksOpen] = React.useState(false);
  const [blockForm, setBlockForm] = React.useState({
    data: isoDate(new Date()),
    data_fim: '',
    equipamento_id: '',
    motivo: '',
  });

  React.useEffect(() => {
    if (equipmentId) setSelectedEqId(equipmentId);
  }, [equipmentId]);

  React.useEffect(() => {
    if (searchParams.get('novo') === '1') {
      openBooking();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const weekStart = React.useMemo(() => startOfWeek(cursorDate), [cursorDate]);
  const weekDays = React.useMemo(
    () => Array.from({ length: 5 }, (_, i) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i)),
    [weekStart]
  );
  const rangeStart = isoDate(weekDays[0]);
  const rangeEnd = isoDate(weekDays[4]);

  const equipmentsQuery = useQuery({
    queryKey: ['equipments-all-agenda'],
    queryFn: () => apiJson<Equipamento[]>('/equipments/?limit=500'),
    staleTime: 60_000,
  });

  const eventsQuery = useQuery({
    queryKey: ['agendamentos', selectedEqId, rangeStart, rangeEnd],
    queryFn: () => {
      const p = new URLSearchParams({ inicio: rangeStart, fim: rangeEnd });
      if (selectedEqId) p.set('equipamento_id', selectedEqId);
      return apiJson<Agendamento[]>(`/agendamentos?${p.toString()}`);
    },
  });

  const blocksQuery = useQuery({
    queryKey: ['agendamentos-bloqueios', selectedEqId, rangeStart, rangeEnd],
    queryFn: () => {
      const p = new URLSearchParams({ inicio: rangeStart, fim: rangeEnd });
      if (selectedEqId) p.set('equipamento_id', selectedEqId);
      return apiJson<BloqueioCalendario[]>(`/agendamentos/bloqueios?${p.toString()}`);
    },
  });

  const myQuery = useQuery({
    queryKey: ['agendamentos-minhas'],
    queryFn: () => apiJson<Agendamento[]>('/agendamentos/minhas?incluir_cancelados=true'),
  });

  const invalidateAgenda = () => {
    queryClient.invalidateQueries({ queryKey: ['agendamentos'] });
    queryClient.invalidateQueries({ queryKey: ['agendamentos-minhas'] });
    queryClient.invalidateQueries({ queryKey: ['agendamentos-bloqueios'] });
  };

  const openBooking = (presetDate?: Date, presetHour?: number, existing?: Agendamento) => {
    if (existing) {
      setEditingRes(existing);
      setBookForm({
        equipamento_id: String(existing.equipamento_id),
        solicitante_nome: existing.solicitante_nome,
        insumos: existing.insumos || '',
        inicio: existing.inicio.slice(0, 16),
        fim: existing.fim.slice(0, 16),
      });
    } else {
      setEditingRes(null);
      const base = presetDate || new Date();
      const dStr = isoDate(base);
      const h = presetHour ?? 9;
      setBookForm({
        equipamento_id: selectedEqId || String(equipmentsQuery.data?.[0]?.id || ''),
        solicitante_nome: user?.nome || '',
        insumos: '',
        inicio: `${dStr}T${String(h).padStart(2, '0')}:00`,
        fim: `${dStr}T${String(Math.min(h + 1, 17)).padStart(2, '0')}:00`,
      });
    }
    setBookOpen(true);
  };

  const saveBooking = useMutation({
    mutationFn: async () => {
      if (!bookForm.equipamento_id) throw new Error('Selecione o equipamento.');
      if (!bookForm.inicio || !bookForm.fim) throw new Error('Informe início e término.');
      if (editingRes) {
        return apiJson<Agendamento>(`/agendamentos/${editingRes.id}`, {
          method: 'PUT',
          body: {
            solicitante_nome: bookForm.solicitante_nome.trim(),
            insumos: bookForm.insumos.trim() || 'Nenhum insumo adicional',
            inicio: bookForm.inicio,
            fim: bookForm.fim,
          },
        });
      }
      return apiJson<Agendamento>('/agendamentos', {
        method: 'POST',
        body: {
          equipamento_id: Number(bookForm.equipamento_id),
          solicitante_nome: bookForm.solicitante_nome.trim() || user?.nome || 'Usuário',
          insumos: bookForm.insumos.trim() || 'Nenhum insumo adicional',
          inicio: bookForm.inicio,
          fim: bookForm.fim,
        },
      });
    },
    onSuccess: () => {
      toast.success(editingRes ? 'Reserva remarcada!' : 'Agendamento confirmado!');
      setBookOpen(false);
      invalidateAgenda();
    },
    onError: (err) => toast.error(err),
  });

  const cancelBooking = useMutation({
    mutationFn: async (ag: Agendamento) =>
      apiJson(`/agendamentos/${ag.id}`, { method: 'DELETE', body: { motivo: 'Cancelado pelo usuário' } }),
    onSuccess: () => {
      toast.success('Reserva cancelada.');
      setDetailRes(null);
      invalidateAgenda();
    },
    onError: (err) => toast.error(err),
  });

  const submitFeedback = useMutation({
    mutationFn: async () => {
      if (!feedbackOpen) return;
      return apiJson(`/agendamentos/${feedbackOpen.id}/feedback`, {
        method: 'POST',
        body: fbForm,
      });
    },
    onSuccess: () => {
      toast.success('Relato de uso registrado. Obrigado!');
      setFeedbackOpen(null);
      setDetailRes(null);
      invalidateAgenda();
    },
    onError: (err) => toast.error(err),
  });

  const createBlock = useMutation({
    mutationFn: async () => {
      if (!blockForm.data || !blockForm.motivo.trim()) throw new Error('Informe data e motivo.');
      return apiJson('/agendamentos/bloqueios', {
        method: 'POST',
        body: {
          data: blockForm.data,
          data_fim: blockForm.data_fim || null,
          equipamento_id: blockForm.equipamento_id ? Number(blockForm.equipamento_id) : null,
          motivo: blockForm.motivo.trim(),
        },
      });
    },
    onSuccess: () => {
      toast.success('Bloqueio criado.');
      setBlockForm((f) => ({ ...f, motivo: '' }));
      invalidateAgenda();
    },
    onError: (err) => toast.error(err),
  });

  const removeBlock = useMutation({
    mutationFn: async (id: number) => apiJson(`/agendamentos/bloqueios/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Bloqueio removido.');
      invalidateAgenda();
    },
    onError: (err) => toast.error(err),
  });

  const pendingFeedbackCount = (myQuery.data || []).filter((r) => r.feedback_pendente).length;
  const eqOptions = React.useMemo(
    () => [
      { value: '', label: 'Todos os equipamentos' },
      ...(equipmentsQuery.data || []).map((e) => ({ value: String(e.id), label: e.nome, hint: e.status })),
    ],
    [equipmentsQuery.data]
  );

  const shiftWeek = (delta: number) => {
    setCursorDate((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta * 7));
  };

  const eventsOnDay = (day: Date) => {
    const k = isoDate(day);
    return (eventsQuery.data || []).filter((e) => e.inicio.slice(0, 10) <= k && e.fim.slice(0, 10) >= k);
  };

  const blockOnDay = (day: Date) => {
    const k = isoDate(day);
    return (blocksQuery.data || []).find((b) => b.data === k);
  };

  const activeMobileDay = weekDays[mobileDayIdx] || weekDays[0];

  return (
    <div>
      <PageHeader
        eyebrow="Rotina & Equipe"
        title="Agenda do Laboratório"
        description="Segunda a quinta (09h–17h) e sexta (08h–12h). Reservas sem sobreposição e relato pós-uso."
        actions={
          <>
            {isManager && (
              <Button variant="secondary" onClick={() => setBlocksOpen(true)}>
                <Ban className="h-4 w-4" />
                Bloqueios
              </Button>
            )}
            <Button variant="primary" onClick={() => openBooking()}>
              <Plus className="h-4 w-4" />
              Nova reserva
            </Button>
          </>
        }
      />

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
        <TabsList className="mb-6">
          <TabsTrigger value="calendario">Calendário</TabsTrigger>
          <TabsTrigger value="minhas" count={pendingFeedbackCount > 0 ? `${pendingFeedbackCount} relato(s)` : myQuery.data?.length}>
            Minhas reservas
          </TabsTrigger>
        </TabsList>

        <TabsContent value="calendario" className="space-y-4">
          {/* Toolbar limpa */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="icon" aria-label="Semana anterior" onClick={() => shiftWeek(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setCursorDate(new Date())}>
                Hoje
              </Button>
              <Button variant="secondary" size="icon" aria-label="Próxima semana" onClick={() => shiftWeek(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <span className="ml-2 font-mono text-[0.875rem] font-medium text-fg">
                {MONTHS_PT[weekDays[0].getMonth()]} {weekDays[0].getFullYear()}
              </span>
            </div>

            <div className="w-full md:w-80">
              <Combobox
                options={eqOptions}
                value={selectedEqId}
                onChange={(val) => {
                  setSelectedEqId(val);
                  navigate(val ? `/agenda/${val}` : '/agenda', { replace: true });
                }}
                placeholder="Filtrar por equipamento…"
              />
            </div>
          </div>

          {eventsQuery.error ? (
            <ErrorState onRetry={() => eventsQuery.refetch()} />
          ) : (
            <>
              {/* DESKTOP: Grade semanal acessível (Seg–Sex) */}
              <div className="hidden md:block rounded-xl border border-border bg-surface overflow-x-auto">
                <div className="min-w-[760px]">
                  {/* Cabeçalho dos dias */}
                  <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-border bg-inset">
                    <div className="p-2" />
                    {weekDays.map((d) => {
                      const isToday = isoDate(d) === isoDate(new Date());
                      const blk = blockOnDay(d);
                      return (
                        <div key={isoDate(d)} className="px-3 py-2.5 border-l border-border-soft text-center">
                          <p className="text-[0.75rem] text-fg-muted capitalize">
                            {d.toLocaleDateString('pt-BR', { weekday: 'short' })}
                          </p>
                          <p className={cn('font-mono text-[1rem] font-semibold', isToday ? 'text-signal-text' : 'text-fg')}>
                            {String(d.getDate()).padStart(2, '0')}/{String(d.getMonth() + 1).padStart(2, '0')}
                          </p>
                          {blk && <Badge tone="danger" className="mt-1">Bloqueado</Badge>}
                        </div>
                      );
                    })}
                  </div>

                  {/* Grade de horas com slots acessíveis por teclado */}
                  {HOURS.map((hour) => (
                    <div key={hour} className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-border-soft last:border-b-0">
                      <div className="px-2 py-3 text-right font-mono text-[0.75rem] text-fg-muted bg-inset/40">
                        {String(hour).padStart(2, '0')}:00
                      </div>
                      {weekDays.map((d) => {
                        const isFriday = d.getDay() === 5;
                        const isOpenHour = isFriday ? hour >= 8 && hour < 12 : hour >= 9 && hour < 17;
                        const blk = blockOnDay(d);
                        const dayStr = isoDate(d);
                        const slotEvents = (eventsQuery.data || []).filter((ev) => {
                          if (ev.inicio.slice(0, 10) !== dayStr) return false;
                          const startH = new Date(ev.inicio).getHours();
                          return startH === hour;
                        });

                        return (
                          <div
                            key={`${dayStr}-${hour}`}
                            className={cn(
                              'min-h-[54px] p-1 border-l border-border-soft space-y-1 transition-colors',
                              !isOpenHour || blk ? 'bg-subtle/60' : 'hover:bg-hover'
                            )}
                          >
                            {slotEvents.map((ev) => (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => setDetailRes(ev)}
                                className={cn(
                                  'w-full text-left rounded-md px-2 py-1.5 text-[0.75rem] leading-tight cursor-pointer transition-opacity hover:opacity-90',
                                  ev.eh_meu
                                    ? 'bg-primary text-primary-fg'
                                    : 'bg-info-bg text-fg border border-info-border'
                                )}
                              >
                                <p className="font-mono text-[0.6875rem] opacity-85">
                                  {ev.inicio.slice(11, 16)}–{ev.fim.slice(11, 16)}
                                </p>
                                <p className="font-semibold truncate">{ev.equipamento_nome}</p>
                                <p className="truncate opacity-80">{ev.solicitante_nome}</p>
                              </button>
                            ))}

                            {isOpenHour && !blk && (
                              <button
                                type="button"
                                onClick={() => openBooking(d, hour)}
                                aria-label={`Agendar ${dayStr} às ${hour}h`}
                                className="w-full h-6 rounded text-[0.72rem] text-fg-muted/0 hover:text-fg-muted focus-visible:text-fg-muted hover:bg-subtle transition-colors cursor-pointer"
                              >
                                + Agendar
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* MOBILE (<768px): Visão Dia / Agenda cronológica automática com alvos >= 44px */}
              <div className="md:hidden space-y-3">
                <div className="grid grid-cols-5 gap-1.5 rounded-xl border border-border bg-inset p-1.5">
                  {weekDays.map((d, idx) => {
                    const active = idx === mobileDayIdx;
                    const count = eventsOnDay(d).length;
                    return (
                      <button
                        key={isoDate(d)}
                        type="button"
                        onClick={() => setMobileDayIdx(idx)}
                        className={cn(
                          'flex flex-col items-center justify-center min-h-[52px] rounded-lg cursor-pointer transition-colors',
                          active ? 'bg-primary text-primary-fg' : 'text-fg hover:bg-surface'
                        )}
                      >
                        <span className="text-[0.6875rem] opacity-80 capitalize">
                          {d.toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3)}
                        </span>
                        <span className="font-mono text-[0.9375rem] font-semibold">{d.getDate()}</span>
                        {count > 0 && (
                          <span className={cn('h-1.5 w-1.5 rounded-full mt-0.5', active ? 'bg-primary-fg' : 'bg-signal')} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {blockOnDay(activeMobileDay) ? (
                  <NoteBox tone="danger">
                    <strong>Dia bloqueado:</strong> {blockOnDay(activeMobileDay)?.motivo}
                  </NoteBox>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[0.875rem] font-semibold text-fg capitalize">
                        {activeMobileDay.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
                      </p>
                      <Button variant="secondary" size="sm" onClick={() => openBooking(activeMobileDay, 9)}>
                        <Plus className="h-3.5 w-3.5" />
                        Reservar dia
                      </Button>
                    </div>

                    {eventsOnDay(activeMobileDay).length === 0 ? (
                      <EmptyState
                        title="Horários livres"
                        description="Nenhuma reserva registrada neste dia."
                        action={
                          <Button variant="primary" size="sm" onClick={() => openBooking(activeMobileDay, 9)}>
                            Agendar horário
                          </Button>
                        }
                      />
                    ) : (
                      <div className="divide-y divide-border-soft rounded-xl border border-border bg-surface overflow-hidden">
                        {eventsOnDay(activeMobileDay).map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => setDetailRes(ev)}
                            className="w-full text-left p-4 hover:bg-hover transition-colors cursor-pointer space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-fg">{ev.equipamento_nome}</span>
                              {ev.eh_meu && <Badge tone="info">Minha</Badge>}
                            </div>
                            <p className="font-mono text-[0.8125rem] text-fg-secondary inline-flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5" />
                              {ev.inicio.slice(11, 16)} – {ev.fim.slice(11, 16)}
                            </p>
                            <p className="text-[0.8125rem] text-fg-muted">{ev.solicitante_nome}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="minhas" className="space-y-4">
          {myQuery.isLoading ? (
            <p className="text-[0.875rem] text-fg-muted py-6">Carregando suas reservas…</p>
          ) : (myQuery.data || []).length === 0 ? (
            <EmptyState
              title="Você ainda não tem reservas"
              description="Escolha um equipamento no calendário para reservar seu horário."
              action={
                <Button variant="primary" size="sm" onClick={() => setActiveTab('calendario')}>
                  Ir ao calendário
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-border-soft rounded-xl border border-border bg-surface overflow-hidden">
              {(myQuery.data || []).map((r) => (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-fg">{r.equipamento_nome}</span>
                      <Badge tone={r.status === 'cancelado' ? 'danger' : r.feedback_pendente ? 'warning' : 'success'}>
                        {r.status === 'cancelado' ? 'Cancelada' : r.feedback_pendente ? 'Relato pendente' : 'Confirmada'}
                      </Badge>
                    </div>
                    <p className="font-mono text-[0.8125rem] text-fg-secondary">
                      {formatDate(r.inicio, true)} → {formatDate(r.fim, true)}
                    </p>
                    {r.insumos && <p className="text-[0.8125rem] text-fg-muted">Insumos: {r.insumos}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {r.pode_dar_feedback && (
                      <Button
                        variant="warning"
                        size="sm"
                        onClick={() => {
                          setFbForm({ atividades: '', resultado: '', observacoes: '', condicao_equipamento: 'normal' });
                          setFeedbackOpen(r);
                        }}
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                        Relatar uso
                      </Button>
                    )}
                    {r.pode_gerenciar && r.status !== 'cancelado' && (
                      <>
                        <Button variant="secondary" size="sm" onClick={() => openBooking(undefined, undefined, r)}>
                          Remarcar
                        </Button>
                        <Button
                          variant="danger-outline"
                          size="sm"
                          onClick={async () => {
                            const ok = await confirm({
                              title: 'Cancelar reserva?',
                              message: `Desmarcar o uso de ${r.equipamento_nome}?`,
                              confirmText: 'Cancelar reserva',
                              danger: true,
                            });
                            if (ok) cancelBooking.mutate(r);
                          }}
                        >
                          Cancelar
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Drawer de Detalhe da Reserva */}
      <Drawer
        open={Boolean(detailRes)}
        onOpenChange={(open) => {
          if (!open) setDetailRes(null);
        }}
        eyebrow="reserva"
        title={detailRes?.equipamento_nome || ''}
        footer={
          detailRes && (
            <>
              {detailRes.pode_dar_feedback && (
                <Button
                  variant="warning"
                  onClick={() => {
                    setFbForm({ atividades: '', resultado: '', observacoes: '', condicao_equipamento: 'normal' });
                    setFeedbackOpen(detailRes);
                  }}
                >
                  Registrar relato de uso
                </Button>
              )}
              {detailRes.pode_gerenciar && detailRes.status !== 'cancelado' && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const target = detailRes;
                      setDetailRes(null);
                      openBooking(undefined, undefined, target);
                    }}
                  >
                    Remarcar
                  </Button>
                  <Button
                    variant="danger"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Cancelar reserva?',
                        message: `Desmarcar ${detailRes.equipamento_nome}?`,
                        confirmText: 'Confirmar cancelamento',
                        danger: true,
                      });
                      if (ok) cancelBooking.mutate(detailRes);
                    }}
                  >
                    Cancelar reserva
                  </Button>
                </>
              )}
            </>
          )
        }
      >
        {detailRes && (
          <dl className="divide-y divide-border-soft border-y border-border-soft text-[0.875rem]">
            <div className="py-3 grid grid-cols-1 sm:grid-cols-[130px_1fr] gap-1">
              <dt className="font-medium text-fg-muted">Solicitante</dt>
              <dd className="text-fg">
                {detailRes.solicitante_nome}{' '}
                <span className="text-fg-muted">({detailRes.tipo_solicitante})</span>
              </dd>
            </div>
            <div className="py-3 grid grid-cols-1 sm:grid-cols-[130px_1fr] gap-1">
              <dt className="font-medium text-fg-muted">Período</dt>
              <dd className="font-mono text-fg">
                {formatDate(detailRes.inicio, true)} → {formatDate(detailRes.fim, true)}
              </dd>
            </div>
            <div className="py-3 grid grid-cols-1 sm:grid-cols-[130px_1fr] gap-1">
              <dt className="font-medium text-fg-muted">Insumos / Uso</dt>
              <dd className="text-fg whitespace-pre-wrap">{detailRes.insumos || '—'}</dd>
            </div>
            {detailRes.feedback_enviado_em && (
              <div className="py-3 grid grid-cols-1 sm:grid-cols-[130px_1fr] gap-1">
                <dt className="font-medium text-fg-muted">Relato de uso</dt>
                <dd className="space-y-1">
                  <Badge tone={detailRes.feedback_condicao === 'problema' ? 'danger' : detailRes.feedback_condicao === 'atencao' ? 'warning' : 'success'}>
                    Condição: {detailRes.feedback_condicao}
                  </Badge>
                  <p className="text-fg">{detailRes.feedback_atividades}</p>
                  <p className="text-fg-secondary text-[0.8125rem]">{detailRes.feedback_resultado}</p>
                </dd>
              </div>
            )}
          </dl>
        )}
      </Drawer>

      {/* Modal Criar / Remarcar Reserva */}
      <Modal
        open={bookOpen}
        onOpenChange={setBookOpen}
        title={editingRes ? 'Remarcar reserva' : 'Nova reserva de equipamento'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBookOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={saveBooking.isPending} onClick={() => saveBooking.mutate()}>
              <CalendarIcon className="h-4 w-4" />
              {editingRes ? 'Salvar remarcação' : 'Confirmar reserva'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {!editingRes && (
            <Field label="Equipamento" required>
              <Combobox
                options={(equipmentsQuery.data || []).map((e) => ({
                  value: String(e.id),
                  label: e.nome,
                  hint: e.status,
                }))}
                value={bookForm.equipamento_id}
                onChange={(val) => setBookForm((f) => ({ ...f, equipamento_id: val }))}
                clearable={false}
              />
            </Field>
          )}
          <Field label="Responsável pelo uso" htmlFor="ag-sol" required>
            <Input
              id="ag-sol"
              value={bookForm.solicitante_nome}
              onChange={(e) => setBookForm((f) => ({ ...f, solicitante_nome: e.target.value }))}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Início" htmlFor="ag-ini" required>
              <Input
                id="ag-ini"
                type="datetime-local"
                value={bookForm.inicio}
                onChange={(e) => setBookForm((f) => ({ ...f, inicio: e.target.value }))}
              />
            </Field>
            <Field label="Término" htmlFor="ag-fim" required>
              <Input
                id="ag-fim"
                type="datetime-local"
                value={bookForm.fim}
                onChange={(e) => setBookForm((f) => ({ ...f, fim: e.target.value }))}
              />
            </Field>
          </div>
          <Field
            label="Insumos e atividade prevista"
            htmlFor="ag-ins"
            help="Informe amostras, reagentes ou acessórios que serão utilizados."
          >
            <Textarea
              id="ag-ins"
              rows={2}
              value={bookForm.insumos}
              onChange={(e) => setBookForm((f) => ({ ...f, insumos: e.target.value }))}
              placeholder="Ex.: Amostras de filme fino, substrato de vidro, nitrogênio…"
            />
          </Field>
        </div>
      </Modal>

      {/* Modal Relato de Uso */}
      <Modal
        open={Boolean(feedbackOpen)}
        onOpenChange={(o) => !o && setFeedbackOpen(null)}
        title={`Relato de uso · ${feedbackOpen?.equipamento_nome || ''}`}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFeedbackOpen(null)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={submitFeedback.isPending} onClick={() => submitFeedback.mutate()}>
              Enviar relato
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Condição do equipamento após o uso" htmlFor="fb-cond">
            <Select
              id="fb-cond"
              value={fbForm.condicao_equipamento}
              onChange={(e) => setFbForm((f) => ({ ...f, condicao_equipamento: e.target.value as typeof f.condicao_equipamento }))}
            >
              <option value="normal">Normal (pronto para o próximo uso)</option>
              <option value="atencao">Atenção (requer verificação preventiva)</option>
              <option value="problema">Problema / Falha detectada</option>
            </Select>
          </Field>
          <Field label="Atividades realizadas" htmlFor="fb-ativ" required>
            <Textarea
              id="fb-ativ"
              value={fbForm.atividades}
              onChange={(e) => setFbForm((f) => ({ ...f, atividades: e.target.value }))}
            />
          </Field>
          <Field label="Resultado / Observações" htmlFor="fb-res" required>
            <Textarea
              id="fb-res"
              value={fbForm.resultado}
              onChange={(e) => setFbForm((f) => ({ ...f, resultado: e.target.value }))}
            />
          </Field>
        </div>
      </Modal>

      {/* Modal Bloqueios (Gestores) */}
      <Modal
        open={blocksOpen}
        onOpenChange={setBlocksOpen}
        title="Bloqueios de calendário"
        description="Bloqueie datas por feriado ou manutenção para um equipamento específico ou para todo o laboratório."
        size="md"
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Data inicial" htmlFor="blk-ini" required>
              <Input
                id="blk-ini"
                type="date"
                value={blockForm.data}
                onChange={(e) => setBlockForm((f) => ({ ...f, data: e.target.value }))}
              />
            </Field>
            <Field label="Data final (opcional)" htmlFor="blk-fim">
              <Input
                id="blk-fim"
                type="date"
                value={blockForm.data_fim}
                onChange={(e) => setBlockForm((f) => ({ ...f, data_fim: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="Equipamento (vazio = todos)">
            <Select
              value={blockForm.equipamento_id}
              onChange={(e) => setBlockForm((f) => ({ ...f, equipamento_id: e.target.value }))}
            >
              <option value="">Todos os equipamentos</option>
              {(equipmentsQuery.data || []).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Motivo" htmlFor="blk-mot" required>
            <Input
              id="blk-mot"
              value={blockForm.motivo}
              onChange={(e) => setBlockForm((f) => ({ ...f, motivo: e.target.value }))}
              placeholder="Ex.: Feriado nacional ou manutenção preventiva"
            />
          </Field>
          <Button variant="primary" loading={createBlock.isPending} onClick={() => createBlock.mutate()}>
            Criar bloqueio
          </Button>

          {(blocksQuery.data || []).length > 0 && (
            <div className="pt-4 border-t border-border-soft space-y-2">
              <p className="text-[0.8125rem] font-semibold text-fg">Bloqueios nesta semana</p>
              {(blocksQuery.data || []).map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-2 rounded-lg border border-border-soft px-3 py-2 text-[0.84375rem]">
                  <div>
                    <span className="font-mono font-medium text-fg">{b.data}</span> ·{' '}
                    <span className="text-fg-secondary">{b.equipamento_nome || 'Todos'}</span>
                    <p className="text-[0.78125rem] text-fg-muted">{b.motivo}</p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => removeBlock.mutate(b.id)} aria-label="Remover bloqueio">
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
