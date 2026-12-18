import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Layers,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import { apiDownload, apiJson } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  AdaptiveTable,
  Badge,
  Button,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  Input,
  KpiStrip,
  Modal,
  NoteBox,
  PageHeader,
  ProgressBar,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useToast,
} from '@/components/ui';
import { formatDate, MONTHS_PT, MONTHS_SHORT_PT } from '@/lib/format';
import { cn } from '@/lib/cn';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRec = Record<string, any>;

function ptaBadge(st: string) {
  if (st === 'consolidado' || st === 'concluido') return <Badge tone="success">Terminado</Badge>;
  if (st === 'aguardando_aprovacao') return <Badge tone="review">Aguardando</Badge>;
  if (st === 'devolvido') return <Badge tone="danger">Devolvido</Badge>;
  if (st === 'rascunho') return <Badge tone="warning">Rascunho</Badge>;
  if (st === 'fora') return <Badge tone="neutral">Fora do período</Badge>;
  return <Badge tone="neutral">Pendente</Badge>;
}

export function PtaPage() {
  const { isCoordinator, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();

  const now = new Date();
  const [ano, setAno] = React.useState(now.getFullYear());
  const [mes, setMes] = React.useState(now.getMonth() + 1);
  const [coordTab, setCoordTab] = React.useState('fila');

  // Pesquisador: Drawer lateral Split-View (adeus editor gigante dentro de <td>!)
  const [openTopicId, setOpenTopicId] = React.useState<number | null>(null);
  const [relatoText, setRelatoText] = React.useState('');
  const [relatoPct, setRelatoPct] = React.useState(0);
  const [notaText, setNotaText] = React.useState('');
  const [historyId, setHistoryId] = React.useState<number | null>(null);

  // Coordenação: devolução, tópico, seleção em lote, síntese
  const [selectedIds, setSelectedIds] = React.useState<number[]>([]);
  const [returnTarget, setReturnTarget] = React.useState<AnyRec | null>(null);
  const [returnMotivo, setReturnMotivo] = React.useState('');
  const [sinteseDrafts, setSinteseDrafts] = React.useState<Record<number, string>>({});
  const [topicModalOpen, setTopicModalOpen] = React.useState(false);
  const [topicForm, setTopicForm] = React.useState({ id: 0, titulo: '', ano: now.getFullYear(), mes_inicio: 1, mes_fim: 12 });

  // Queries Pesquisador
  const meuMesQuery = useQuery({
    queryKey: ['pta-meu-mes', ano, mes],
    queryFn: () => apiJson<AnyRec>(`/pta/meu-mes?mes=${mes}&ano=${ano}`),
    enabled: !isCoordinator,
  });

  // Queries Coordenação
  const chefiaMesQuery = useQuery({
    queryKey: ['pta-chefia-mes', ano, mes],
    queryFn: () => apiJson<AnyRec>(`/pta/chefia/mes?mes=${mes}&ano=${ano}`),
    enabled: isCoordinator,
  });

  const resumoAnoQuery = useQuery({
    queryKey: ['pta-resumo-ano', ano],
    queryFn: () => apiJson<AnyRec[]>(`/pta/chefia/resumo-ano?ano=${ano}`),
    enabled: isCoordinator && coordTab === 'ano',
  });

  const topicosPainelQuery = useQuery({
    queryKey: ['pta-topicos-painel'],
    queryFn: () => apiJson<AnyRec[]>('/pta/topicos/painel'),
    enabled: isCoordinator && coordTab === 'topicos',
  });

  const historyQuery = useQuery({
    queryKey: ['pta-historico', historyId],
    queryFn: () => apiJson<AnyRec[]>(`/pta/relatorios/${historyId}/historico`),
    enabled: Boolean(historyId),
  });

  const activeTopic = React.useMemo(
    () => (openTopicId ? (meuMesQuery.data?.topicos || []).find((t: AnyRec) => t.id === openTopicId) || null : null),
    [openTopicId, meuMesQuery.data]
  );

  React.useEffect(() => {
    if (activeTopic) {
      setRelatoText(activeTopic.meu?.descricao_atividades || '');
      setRelatoPct(activeTopic.meu?.percentual_avanco ?? activeTopic.ultimo_avanco ?? 0);
      setNotaText('');
    }
  }, [activeTopic?.id]);

  const saveRelato = useMutation({
    mutationFn: async (status: 'rascunho' | 'aguardando_aprovacao') => {
      if (!activeTopic) return;
      return apiJson('/pta/salvar', {
        method: 'POST',
        body: {
          topico_id: activeTopic.id,
          mes_referencia: mes,
          ano_referencia: ano,
          percentual_avanco: relatoPct,
          descricao_atividades: relatoText.trim(),
          status,
        },
      });
    },
    onSuccess: (_data, status) => {
      toast.success(status === 'rascunho' ? 'Rascunho salvo.' : 'PTA enviado para aprovação!');
      queryClient.invalidateQueries({ queryKey: ['pta-meu-mes'] });
      queryClient.invalidateQueries({ queryKey: ['painel-resumo'] });
      if (status === 'aguardando_aprovacao') setOpenTopicId(null);
    },
    onError: (err) => toast.error(err),
  });

  const postNota = useMutation({
    mutationFn: async () => {
      if (!activeTopic?.meu?.id || !notaText.trim()) return;
      return apiJson(`/pta/relatorios/${activeTopic.meu.id}/notas`, {
        method: 'POST',
        body: { texto: notaText.trim() },
      });
    },
    onSuccess: () => {
      setNotaText('');
      toast.success('Nota registrada.');
      queryClient.invalidateQueries({ queryKey: ['pta-meu-mes'] });
    },
    onError: (err) => toast.error(err),
  });

  const importFromRSpace = async () => {
    try {
      const res = await apiJson<{ documents: Array<{ id: number; titulo: string }> }>(
        `/rspace/documents?mes=${mes}&ano=${ano}&limit=15`
      );
      if (!res.documents?.length) {
        toast.info('Nenhum documento encontrado no RSpace neste mês.');
        return;
      }
      const bullets = res.documents.map((d) => `• ${d.titulo}`).join('\n');
      setRelatoText((prev) => (prev ? `${prev}\n\nExperimentos RSpace:\n${bullets}` : `Experimentos RSpace:\n${bullets}`));
      toast.success(`${res.documents.length} documento(s) importado(s) do RSpace.`);
    } catch (err) {
      toast.error(err);
    }
  };

  // Ações da Coordenação
  const avaliarRelato = useMutation({
    mutationFn: async ({ id, aprovado, motivo }: { id: number; aprovado: boolean; motivo?: string }) =>
      apiJson(`/pta/chefia/avaliar/${id}`, { method: 'PUT', body: { aprovado, motivo } }),
    onSuccess: (_d, vars) => {
      toast.success(vars.aprovado ? 'Relato aprovado.' : 'Relato devolvido para ajuste.');
      setReturnTarget(null);
      setReturnMotivo('');
      queryClient.invalidateQueries({ queryKey: ['pta-chefia-mes'] });
      queryClient.invalidateQueries({ queryKey: ['painel-resumo'] });
    },
    onError: (err) => toast.error(err),
  });

  const aprovarLote = useMutation({
    mutationFn: () => apiJson('/pta/chefia/aprovar-lote', { method: 'POST', body: { ids: selectedIds } }),
    onSuccess: () => {
      toast.success(`${selectedIds.length} relato(s) aprovado(s) em lote!`);
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['pta-chefia-mes'] });
      queryClient.invalidateQueries({ queryKey: ['painel-resumo'] });
    },
    onError: (err) => toast.error(err),
  });

  const desfazerAvaliacao = useMutation({
    mutationFn: (id: number) => apiJson(`/pta/chefia/desfazer/${id}`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Avaliação desfeita.');
      queryClient.invalidateQueries({ queryKey: ['pta-chefia-mes'] });
    },
    onError: (err) => toast.error(err),
  });

  const cobrarPendentes = useMutation({
    mutationFn: () => apiJson<{ enviados: string[]; ja_cobrados_hoje: string[] }>('/pta/chefia/cobrar', { method: 'POST', body: { mes, ano } }),
    onSuccess: (res) => {
      toast.success(
        res.enviados?.length
          ? `Lembrete enviado para ${res.enviados.length} pessoa(s).`
          : 'Todos os pendentes já receberam cobrança hoje.'
      );
    },
    onError: (err) => toast.error(err),
  });

  const gerarSinteseIA = useMutation({
    mutationFn: (topicoId: number) =>
      apiJson<{ sintese: string }>(`/pta/chefia/sintetizar?topico_id=${topicoId}&mes=${mes}&ano=${ano}`, { method: 'POST' }),
    onSuccess: (res, topicoId) => {
      setSinteseDrafts((prev) => ({ ...prev, [topicoId]: res.sintese }));
      toast.success('Síntese gerada por IA! Revise e salve quando estiver pronta.');
    },
    onError: (err) => toast.error(err),
  });

  const salvarSintese = useMutation({
    mutationFn: ({ topicoId, texto, final }: { topicoId: number; texto: string; final: boolean }) =>
      apiJson('/pta/chefia/sinteses', {
        method: 'PUT',
        body: { topico_id: topicoId, mes, ano, texto, final },
      }),
    onSuccess: () => {
      toast.success('Síntese salva.');
      queryClient.invalidateQueries({ queryKey: ['pta-chefia-mes'] });
    },
    onError: (err) => toast.error(err),
  });

  const salvarTopico = useMutation({
    mutationFn: async () => {
      if (!topicForm.titulo.trim()) throw new Error('Informe o título do tópico.');
      const body = {
        titulo: topicForm.titulo.trim(),
        ano: Number(topicForm.ano),
        mes_inicio: Number(topicForm.mes_inicio),
        mes_fim: Number(topicForm.mes_fim),
      };
      if (topicForm.id) return apiJson(`/pta/topicos/${topicForm.id}`, { method: 'PUT', body });
      return apiJson('/pta/topicos', { method: 'POST', body });
    },
    onSuccess: () => {
      toast.success(topicForm.id ? 'Tópico atualizado.' : 'Tópico criado.');
      setTopicModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['pta-topicos-painel'] });
      queryClient.invalidateQueries({ queryKey: ['pta-chefia-mes'] });
    },
    onError: (err) => toast.error(err),
  });

  // Régua de meses (reutilizada nos dois perfis)
  const monthRuler = (
    <div className="mb-6 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1">
          <Button variant="secondary" size="icon" aria-label="Ano anterior" onClick={() => setAno((a) => a - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="font-mono text-[0.9375rem] font-semibold text-fg min-w-[4.5rem] text-center">{ano}</span>
          <Button variant="secondary" size="icon" aria-label="Próximo ano" onClick={() => setAno((a) => a + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <span className="font-mono text-[0.8125rem] text-fg-muted">
          {MONTHS_PT[mes - 1]} de {ano}
        </span>
      </div>

      <div className="grid grid-cols-6 sm:grid-cols-12 gap-1 rounded-xl border border-border bg-surface p-1">
        {MONTHS_SHORT_PT.map((label, i) => {
          const mNum = i + 1;
          const active = mNum === mes;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setMes(mNum)}
              className={cn(
                'h-9 rounded-lg text-[0.8125rem] font-medium cursor-pointer transition-colors',
                active ? 'bg-primary text-primary-fg' : 'text-fg-secondary hover:bg-subtle hover:text-fg'
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );

  // ========================================================
  // VISÃO DO PESQUISADOR
  // ========================================================
  if (!isCoordinator) {
    const d = meuMesQuery.data;
    const topicos: AnyRec[] = d?.topicos || [];
    const devolvidos: AnyRec[] = d?.devolvidos || [];
    const ativos = topicos.filter((t) => t.no_periodo && !(t.concluido && !t.meu));
    const enviados = ativos.filter((t) => t.meu && ['aguardando_aprovacao', 'consolidado'].includes(t.meu.status)).length;
    const aprovados = ativos.filter((t) => t.meu?.status === 'consolidado').length;
    const pctMes = ativos.length ? Math.round((enviados / ativos.length) * 100) : 0;

    return (
      <div>
        <PageHeader
          eyebrow="Rotina & Equipe"
          title="Planejamento mensal (PTA)"
          description="Registre o avanço de cada tópico de pesquisa no mês e acompanhe a aprovação da coordenação."
        />

        {monthRuler}

        {devolvidos.length > 0 && (
          <NoteBox tone="danger" className="mb-5 space-y-2">
            <p className="font-semibold">
              {devolvidos.length} {devolvidos.length === 1 ? 'relato devolvido' : 'relatos devolvidos'} para ajuste:
            </p>
            {devolvidos.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]">
                <span>
                  <strong>{r.topico_titulo}</strong> ({MONTHS_SHORT_PT[(r.mes || 1) - 1]}/{r.ano})
                  {r.motivo ? ` — “${r.motivo}”` : ''}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAno(r.ano);
                    setMes(r.mes);
                    setOpenTopicId(r.topico_id);
                  }}
                >
                  Corrigir
                </Button>
              </div>
            ))}
          </NoteBox>
        )}

        {/* Barra de progresso mensal restaurada (antes estava vazia!) */}
        {ativos.length > 0 && (
          <div className="mb-5 rounded-xl border border-border bg-inset/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[0.875rem] font-semibold text-fg">
                Progresso em {MONTHS_PT[mes - 1]}: {enviados} de {ativos.length} tópico(s) enviado(s)
              </p>
              <p className="text-[0.78125rem] text-fg-muted">{aprovados} aprovado(s) pela coordenação.</p>
            </div>
            <ProgressBar value={pctMes} />
          </div>
        )}

        <AdaptiveTable
          data={topicos}
          rowKey={(t) => t.id}
          loading={meuMesQuery.isLoading}
          error={meuMesQuery.error}
          onRetry={() => meuMesQuery.refetch()}
          onRowClick={(t) => setOpenTopicId(t.id)}
          columns={[
            {
              key: 'topico',
              header: 'Tópico de pesquisa',
              render: (t) => (
                <div className="min-w-0">
                  <p className="font-semibold text-fg">{t.titulo}</p>
                  <p className="font-mono text-[0.75rem] text-fg-muted">
                    {MONTHS_SHORT_PT[(t.mes_inicio || 1) - 1]} → {MONTHS_SHORT_PT[(t.mes_fim || 12) - 1]}/{t.ano}
                    {t.prazo_vencido ? ' · prazo vencido' : ''}
                  </p>
                </div>
              ),
            },
            {
              key: 'ultimo',
              header: 'Último',
              render: (t) => <span className="font-mono">{t.ultimo_avanco ?? 0}%</span>,
            },
            {
              key: 'atual',
              header: 'Este mês',
              render: (t) =>
                t.meu ? (
                  <strong className="font-mono text-fg">{t.meu.percentual_avanco}%</strong>
                ) : (
                  <span className="text-fg-muted">—</span>
                ),
            },
            {
              key: 'situacao',
              header: 'Situação',
              render: (t) => ptaBadge(t.meu?.status || (t.concluido ? 'concluido' : !t.no_periodo ? 'fora' : 'pendente')),
            },
            {
              key: 'acao',
              header: '',
              align: 'right',
              render: (t) => (
                <Button variant="secondary" size="sm" onClick={(e) => { e.stopPropagation(); setOpenTopicId(t.id); }}>
                  {t.meu?.status === 'consolidado' ? 'Ver' : t.meu ? 'Editar' : 'Preencher'}
                </Button>
              ),
            },
          ]}
          renderMobileCard={(t) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-fg">{t.titulo}</p>
                {ptaBadge(t.meu?.status || (t.concluido ? 'concluido' : 'pendente'))}
              </div>
              <div className="flex items-center justify-between font-mono text-[0.78125rem] text-fg-muted">
                <span>Último: {t.ultimo_avanco ?? 0}%</span>
                <span>Este mês: <strong className="text-fg">{t.meu ? `${t.meu.percentual_avanco}%` : '—'}</strong></span>
              </div>
            </div>
          )}
          empty={
            <EmptyState
              title="Nenhum tópico neste mês"
              description="Não há tópicos cadastrados para este ano em que você participe."
            />
          }
        />

        {/* Drawer Split-View para preenchimento do PTA (nunca mais dentro de <td>!) */}
        <Drawer
          open={Boolean(activeTopic)}
          onOpenChange={(o) => !o && setOpenTopicId(null)}
          eyebrow={`${MONTHS_PT[mes - 1]} ${ano}`}
          title={activeTopic?.titulo || ''}
          size="xl"
          footer={
            activeTopic && activeTopic.meu?.status !== 'consolidado' ? (
              <>
                <Button variant="secondary" loading={saveRelato.isPending} onClick={() => saveRelato.mutate('rascunho')}>
                  Salvar rascunho
                </Button>
                <Button variant="primary" loading={saveRelato.isPending} onClick={() => saveRelato.mutate('aguardando_aprovacao')}>
                  <Send className="h-4 w-4" />
                  Enviar para aprovação
                </Button>
              </>
            ) : undefined
          }
        >
          {activeTopic && (
            <div className="space-y-6">
              {/* Referência do mês anterior */}
              {activeTopic.mes_anterior?.relatos?.length > 0 && (
                <NoteBox tone="neutral" className="space-y-1.5">
                  <p className="text-[0.78125rem] font-semibold text-fg">
                    Referência do mês anterior ({MONTHS_PT[(activeTopic.mes_anterior.mes || 1) - 1]})
                  </p>
                  {activeTopic.mes_anterior.relatos.slice(0, 3).map((r: AnyRec) => (
                    <p key={r.id} className="text-[0.8125rem] text-fg-secondary whitespace-pre-wrap">
                      <strong>{r.autor} ({r.percentual_avanco}%):</strong> {r.descricao}
                    </p>
                  ))}
                </NoteBox>
              )}

              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Field label={`Avanço acumulado (${relatoPct}%)`} className="flex-1 min-w-[200px]">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={activeTopic.meu?.status === 'consolidado'}
                      value={relatoPct}
                      onChange={(e) => setRelatoPct(Number(e.target.value))}
                      className="w-full accent-primary cursor-pointer"
                    />
                  </Field>
                  {activeTopic.meu?.status !== 'consolidado' && (
                    <Button variant="secondary" size="sm" onClick={importFromRSpace}>
                      <Layers className="h-3.5 w-3.5" />
                      Importar do RSpace
                    </Button>
                  )}
                </div>

                <Field label="Atividades realizadas, resultados e próximos passos">
                  <Textarea
                    rows={8}
                    disabled={activeTopic.meu?.status === 'consolidado'}
                    value={relatoText}
                    onChange={(e) => setRelatoText(e.target.value)}
                    placeholder="Descreva os avanços do mês neste tópico…"
                  />
                </Field>

                {activeTopic.meu?.id && (
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setHistoryId(activeTopic.meu.id)}>
                      <History className="h-3.5 w-3.5" />
                      Histórico de versões
                    </Button>
                  </div>
                )}

                {/* Notas do relato */}
                {activeTopic.meu?.id && (
                  <div className="pt-4 border-t border-border-soft space-y-2.5">
                    <h4 className="text-[0.875rem] font-semibold text-fg">Notas e orientações</h4>
                    {(activeTopic.meu.notas || []).map((n: AnyRec) => (
                      <div key={n.id} className="rounded-lg border border-border-soft bg-inset px-3 py-2 text-[0.8125rem]">
                        <p className="font-medium text-fg">
                          {n.autor_nome} {n.da_chefia && <Badge tone="info" className="ml-1">Coordenação</Badge>}
                        </p>
                        <p className="text-fg-secondary mt-0.5">{n.texto}</p>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <Input
                        value={notaText}
                        onChange={(e) => setNotaText(e.target.value)}
                        placeholder="Adicionar nota ao relato…"
                      />
                      <Button variant="secondary" loading={postNota.isPending} onClick={() => postNota.mutate()}>
                        Enviar
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </Drawer>

        <Modal open={Boolean(historyId)} onOpenChange={(o) => !o && setHistoryId(null)} title="Histórico de versões" size="md">
          <div className="divide-y divide-border-soft">
            {(historyQuery.data || []).map((h, i) => (
              <div key={i} className="py-2.5 text-[0.84375rem]">
                <p className="font-medium text-fg">{h.rotulo} · <span className="font-normal text-fg-muted">{h.autor}</span></p>
                <p className="font-mono text-[0.72rem] text-fg-muted">{formatDate(h.quando, true)}</p>
                {h.detalhe && <p className="text-fg-secondary mt-1">{h.detalhe}</p>}
              </div>
            ))}
          </div>
        </Modal>
      </div>
    );
  }

  // ========================================================
  // VISÃO DA COORDENAÇÃO (Modular — sem sobrecarga!)
  // ========================================================
  const cm = chefiaMesQuery.data;
  const relatos: AnyRec[] = cm?.relatos || [];
  const aguardando = relatos.filter((r) => r.status === 'aguardando_aprovacao');
  const aprovados = relatos.filter((r) => r.status === 'consolidado');
  const devolvidos = relatos.filter((r) => r.status === 'devolvido');
  const topicosMes: AnyRec[] = cm?.topicos || [];
  const pessoasMes: AnyRec[] = cm?.pessoas || [];

  return (
    <div>
      <PageHeader
        eyebrow="Coordenação · PTA"
        title="Planejamento mensal"
        description="Avalie relatos, acompanhe a matriz da equipe, gere sínteses por IA e gerencie os tópicos do ano."
        actions={
          <>
            <Button variant="secondary" loading={cobrarPendentes.isPending} onClick={() => cobrarPendentes.mutate()}>
              <Bell className="h-4 w-4" />
              Cobrar pendentes
            </Button>
            <Button
              variant="secondary"
              onClick={() => apiDownload(`/pta/export?ano=${ano}`, `PTA_${ano}.xlsx`).catch(toast.error)}
            >
              <Download className="h-4 w-4" />
              Exportar {ano}
            </Button>
          </>
        }
      />

      {monthRuler}

      {cm && (
        <KpiStrip
          className="mb-6"
          items={[
            { label: 'Aguardando avaliação', value: aguardando.length, tone: aguardando.length > 0 ? 'review' : 'default', onClick: () => setCoordTab('fila') },
            { label: 'Aprovados no mês', value: aprovados.length, tone: 'success', onClick: () => setCoordTab('sintese') },
            { label: 'Devolvidos', value: devolvidos.length, tone: devolvidos.length > 0 ? 'danger' : 'default' },
            { label: 'Tópicos ativos', value: topicosMes.length, onClick: () => setCoordTab('topicos') },
          ]}
        />
      )}

      <Tabs value={coordTab} onValueChange={setCoordTab} className="space-y-5">
        <TabsList>
          <TabsTrigger value="fila" count={aguardando.length}>Fila de avaliação</TabsTrigger>
          <TabsTrigger value="matriz">Matriz da equipe</TabsTrigger>
          <TabsTrigger value="sintese" count={aprovados.length}>Síntese IA</TabsTrigger>
          <TabsTrigger value="ano">Visão do ano</TabsTrigger>
          <TabsTrigger value="topicos">Tópicos</TabsTrigger>
          {isAdmin && <TabsTrigger value="importar">Importar Excel</TabsTrigger>}
        </TabsList>

        {/* 1. Fila de avaliação focada */}
        <TabsContent value="fila" className="space-y-4">
          {selectedIds.length > 0 && (
            <div className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-primary text-primary-fg px-4 py-2.5 shadow-[var(--shadow-pop)]">
              <span className="text-[0.84375rem] font-medium">{selectedIds.length} selecionado(s)</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setSelectedIds([])}>Limpar</Button>
                <Button variant="success" size="sm" loading={aprovarLote.isPending} onClick={() => aprovarLote.mutate()}>
                  <CheckCheck className="h-3.5 w-3.5" /> Aprovar selecionados
                </Button>
              </div>
            </div>
          )}

          {chefiaMesQuery.isLoading ? (
            <p className="text-fg-muted py-6">Carregando relatos…</p>
          ) : chefiaMesQuery.error ? (
            <ErrorState onRetry={() => chefiaMesQuery.refetch()} />
          ) : aguardando.length === 0 ? (
            <EmptyState
              title="Fila de avaliação zerada"
              description={`Nenhum relato aguardando avaliação em ${MONTHS_PT[mes - 1]} de ${ano}.`}
            />
          ) : (
            <div className="space-y-3">
              {aguardando.map((r) => {
                const top = topicosMes.find((t) => t.id === r.topico_id);
                const checked = selectedIds.includes(r.id);
                return (
                  <div key={r.id} className="rounded-xl border border-border bg-surface p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedIds((prev) => (e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)))
                          }
                          className="h-4 w-4 mt-1 accent-primary"
                        />
                        <div>
                          <p className="font-semibold text-fg">{r.usuario_nome}</p>
                          <p className="text-[0.8125rem] text-fg-muted">{top?.titulo || `Tópico #${r.topico_id}`}</p>
                        </div>
                      </label>
                      <ProgressBar value={r.percentual_avanco} />
                    </div>
                    <p className="text-[0.875rem] text-fg-secondary whitespace-pre-wrap leading-relaxed">
                      {r.descricao_atividades}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-border-soft">
                      <Button
                        variant="success"
                        size="sm"
                        loading={avaliarRelato.isPending}
                        onClick={() => avaliarRelato.mutate({ id: r.id, aprovado: true })}
                      >
                        <Check className="h-3.5 w-3.5" /> Aprovar
                      </Button>
                      <Button variant="warning" size="sm" onClick={() => setReturnTarget(r)}>
                        <RotateCcw className="h-3.5 w-3.5" /> Devolver
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* 2. Matriz Pessoas x Tópicos com primeira coluna sticky */}
        <TabsContent value="matriz">
          <div className="rounded-xl border border-border bg-surface overflow-x-auto">
            <table className="w-full border-collapse text-[0.8125rem] tabular">
              <thead>
                <tr className="bg-inset border-b border-border">
                  <th className="sticky left-0 z-10 bg-inset px-4 py-2.5 text-left font-medium text-fg-muted border-r border-border-soft">
                    Pesquisador
                  </th>
                  {topicosMes.map((t) => (
                    <th key={t.id} className="px-3 py-2.5 text-center font-medium text-fg-muted max-w-[140px] truncate" title={t.titulo}>
                      {t.titulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {pessoasMes.map((p) => (
                  <tr key={p.id}>
                    <td className="sticky left-0 z-10 bg-surface px-4 py-2.5 font-medium text-fg border-r border-border-soft whitespace-nowrap">
                      {p.nome}
                    </td>
                    {topicosMes.map((t) => {
                      const rel = relatos.find((r) => r.usuario_id === p.id && r.topico_id === t.id);
                      return (
                        <td key={t.id} className="px-3 py-2.5 text-center">
                          {rel ? (
                            <span
                              className={cn(
                                'inline-flex items-center justify-center min-w-[2.5rem] h-7 px-1.5 rounded font-mono text-[0.75rem] font-semibold',
                                rel.status === 'consolidado'
                                  ? 'bg-success-bg text-success'
                                  : rel.status === 'aguardando_aprovacao'
                                  ? 'bg-review-bg text-review'
                                  : 'bg-danger-bg text-danger'
                              )}
                            >
                              {rel.percentual_avanco}%
                            </span>
                          ) : (
                            <span className="text-fg-muted">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        {/* 3. Síntese por IA */}
        <TabsContent value="sintese" className="space-y-4">
          {topicosMes.map((t) => {
            const existing = (cm?.sinteses || []).find((s: AnyRec) => s.topico_id === t.id);
            const val = sinteseDrafts[t.id] ?? existing?.texto ?? '';
            const countApproved = aprovados.filter((r) => r.topico_id === t.id).length;
            return (
              <div key={t.id} className="rounded-xl border border-border bg-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-fg">{t.titulo}</h4>
                    <p className="font-mono text-[0.75rem] text-fg-muted">{countApproved} relato(s) aprovado(s)</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={countApproved === 0}
                    loading={gerarSinteseIA.isPending}
                    onClick={() => gerarSinteseIA.mutate(t.id)}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Gerar síntese IA
                  </Button>
                </div>
                <Textarea
                  rows={4}
                  value={val}
                  onChange={(e) => setSinteseDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                  placeholder="Clique em Gerar síntese IA ou redija a consolidação deste tópico…"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!val.trim()}
                    onClick={() => salvarSintese.mutate({ topicoId: t.id, texto: val, final: false })}
                  >
                    Salvar rascunho
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!val.trim()}
                    onClick={() => salvarSintese.mutate({ topicoId: t.id, texto: val, final: true })}
                  >
                    Consolidar síntese final
                  </Button>
                </div>
              </div>
            );
          })}
          {aprovados.length > 0 && (
            <div className="pt-2">
              <p className="text-[0.8125rem] font-semibold text-fg mb-2">Aprovados recentemente (desfazer em até 30 min)</p>
              <div className="flex flex-wrap gap-2">
                {aprovados.map((r) => (
                  <Button key={r.id} variant="ghost" size="sm" onClick={() => desfazerAvaliacao.mutate(r.id)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Desfazer: {r.usuario_nome}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        {/* 4. Visão do Ano */}
        <TabsContent value="ano">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {(resumoAnoQuery.data || []).map((m) => (
              <button
                key={m.mes}
                type="button"
                onClick={() => {
                  setMes(m.mes);
                  setCoordTab('fila');
                }}
                className="rounded-xl border border-border bg-surface p-4 text-left hover:border-border-control cursor-pointer space-y-1.5"
              >
                <p className="font-semibold text-fg">{MONTHS_PT[m.mes - 1]}</p>
                <p className="font-mono text-[0.78125rem] text-fg-muted">
                  Aprovados: <strong className="text-success">{m.aprovados}</strong> · Aguard.:{' '}
                  <strong className="text-review">{m.aguardando}</strong>
                </p>
                <p className="font-mono text-[0.75rem] text-fg-muted">
                  Relataram {m.relataram}/{m.esperados}
                </p>
              </button>
            ))}
          </div>
        </TabsContent>

        {/* 5. Tópicos */}
        <TabsContent value="topicos" className="space-y-4">
          <div className="flex justify-end">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setTopicForm({ id: 0, titulo: '', ano, mes_inicio: 1, mes_fim: 12 });
                setTopicModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Novo tópico
            </Button>
          </div>
          <AdaptiveTable
            data={topicosPainelQuery.data || []}
            rowKey={(t) => t.id}
            loading={topicosPainelQuery.isLoading}
            columns={[
              { key: 'titulo', header: 'Tópico', render: (t) => <strong className="text-fg">{t.titulo}</strong> },
              {
                key: 'periodo',
                header: 'Vigência',
                render: (t) => (
                  <span className="font-mono text-[0.8125rem] text-fg-muted">
                    {MONTHS_SHORT_PT[(t.mes_inicio || 1) - 1]}–{MONTHS_SHORT_PT[(t.mes_fim || 12) - 1]}/{t.ano}
                  </span>
                ),
              },
              { key: 'avanco', header: 'Avanço', render: (t) => <ProgressBar value={t.avanco} /> },
              {
                key: 'acoes',
                header: '',
                align: 'right',
                render: (t) => (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setTopicForm({ id: t.id, titulo: t.titulo, ano: t.ano, mes_inicio: t.mes_inicio || 1, mes_fim: t.mes_fim || 12 });
                      setTopicModalOpen(true);
                    }}
                  >
                    Editar
                  </Button>
                ),
              },
            ]}
          />
        </TabsContent>

        {/* 6. Importar Excel (Admin) */}
        {isAdmin && (
          <TabsContent value="importar" className="space-y-4">
            <NoteBox>
              Importe histórico de PTA em Excel no mesmo formato da exportação anual.
            </NoteBox>
            <label className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-border-strong bg-surface text-[0.875rem] font-medium cursor-pointer hover:bg-hover">
              <Upload className="h-4 w-4" />
              Selecionar planilha Excel (.xlsx) para {ano}
              <input
                type="file"
                accept=".xlsx"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const fd = new FormData();
                  fd.append('file', f);
                  fd.append('ano', String(ano));
                  fd.append('simular', 'false');
                  try {
                    const res = await apiJson<{ mensagem?: string }>('/pta/import-history', { method: 'POST', body: fd });
                    toast.success(res.mensagem || 'Histórico importado com sucesso!');
                    queryClient.invalidateQueries({ queryKey: ['pta-chefia-mes'] });
                  } catch (err) {
                    toast.error(err);
                  }
                }}
              />
            </label>
          </TabsContent>
        )}
      </Tabs>

      {/* Modal Devolver Relato */}
      <Modal
        open={Boolean(returnTarget)}
        onOpenChange={(o) => !o && setReturnTarget(null)}
        title={`Devolver PTA · ${returnTarget?.usuario_nome || ''}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReturnTarget(null)}>Cancelar</Button>
            <Button
              variant="warning"
              loading={avaliarRelato.isPending}
              onClick={() => {
                if (!returnTarget || !returnMotivo.trim()) return;
                avaliarRelato.mutate({ id: returnTarget.id, aprovado: false, motivo: returnMotivo.trim() });
              }}
            >
              Devolver para ajuste
            </Button>
          </>
        }
      >
        <Field label="Motivo da devolução" required>
          <Textarea rows={3} value={returnMotivo} onChange={(e) => setReturnMotivo(e.target.value)} placeholder="Explique o que precisa ser complementado…" />
        </Field>
      </Modal>

      {/* Modal Criar / Editar Tópico (Enter-submittable!) */}
      <Modal
        open={topicModalOpen}
        onOpenChange={setTopicModalOpen}
        title={topicForm.id ? 'Editar tópico' : 'Novo tópico do PTA'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTopicModalOpen(false)}>Cancelar</Button>
            <Button variant="primary" loading={salvarTopico.isPending} onClick={() => salvarTopico.mutate()}>
              Salvar tópico
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            salvarTopico.mutate();
          }}
          className="space-y-4"
        >
          <Field label="Título do tópico" required>
            <Input value={topicForm.titulo} onChange={(e) => setTopicForm((f) => ({ ...f, titulo: e.target.value }))} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Ano">
              <Input type="number" value={topicForm.ano} onChange={(e) => setTopicForm((f) => ({ ...f, ano: Number(e.target.value) }))} />
            </Field>
            <Field label="Mês início">
              <Input type="number" min={1} max={12} value={topicForm.mes_inicio} onChange={(e) => setTopicForm((f) => ({ ...f, mes_inicio: Number(e.target.value) }))} />
            </Field>
            <Field label="Mês fim">
              <Input type="number" min={1} max={12} value={topicForm.mes_fim} onChange={(e) => setTopicForm((f) => ({ ...f, mes_fim: Number(e.target.value) }))} />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
