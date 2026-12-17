import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  GitBranch,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { apiJson, requestStepUpToken } from '@/lib/api';
import type { Equipamento, ProcessoItem, ProtocolData, ProtocolStep } from '@/types/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  AdaptiveTable,
  Badge,
  Button,
  Drawer,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  Input,
  KpiStrip,
  Modal,
  NoteBox,
  PageHeader,
  SearchInput,
  Select,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useConfirm,
  useToast,
} from '@/components/ui';
import { formatDate, normalizeText } from '@/lib/format';
import { cn } from '@/lib/cn';

const MATURITY_STATUS = ['Padronizado (POP)', 'Em Otimização', 'Gargalo'] as const;
const STAGES = ['Preparação', 'Síntese', 'Processamento', 'Caracterização', 'Análise', 'Outro'];

function maturityTone(s?: string) {
  if (s === 'Padronizado (POP)') return 'success' as const;
  if (s === 'Gargalo') return 'danger' as const;
  return 'warning' as const;
}

function getProtocol(p: ProcessoItem): ProtocolData {
  return (p.protocolo && typeof p.protocolo === 'object' ? p.protocolo : {}) as ProtocolData;
}

function generateLightFlowchartSvg(processo: ProcessoItem, decisions: Array<{ afterStep: number; question: string; yesTo: string; noTo: string }>): string {
  const proto = getProtocol(processo);
  const steps = proto.tarefas || [];
  const boxW = 360;
  const boxH = 54;
  const gap = 36;
  const padX = 80;
  const padY = 64;
  const height = Math.max(240, padY * 2 + (steps.length + decisions.length + 1) * (boxH + gap));
  const width = boxW + padX * 2 + 120;
  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  let y = padY;
  const nodes: string[] = [];
  const cx = padX + boxW / 2;

  nodes.push(
    `<text x="${padX}" y="30" font-family="Geist, Arial, sans-serif" font-size="16" font-weight="700" fill="#111412">${esc(
      `${proto.codigo || `PRC-${processo.id}`} · ${processo.nome_processo}`
    )}</text>`
  );
  nodes.push(
    `<text x="${padX}" y="48" font-family="Geist, Arial, sans-serif" font-size="11" fill="#5F6661">${esc(
      `${proto.etapa || 'Processo'} · ${proto.status_maturidade || processo.status} · Responsável: ${proto.responsavel || processo.responsavel || '—'}`
    )}</text>`
  );

  steps.forEach((st, idx) => {
    nodes.push(
      `<rect x="${padX}" y="${y}" width="${boxW}" height="${boxH}" rx="10" fill="#FFFFFF" stroke="#111412" stroke-width="1.4"/>`
    );
    nodes.push(
      `<text x="${padX + 14}" y="${y + 22}" font-family="Geist, Arial, sans-serif" font-size="12.5" font-weight="600" fill="#111412">${idx + 1}. ${esc(
        st.titulo.slice(0, 44)
      )}</text>`
    );
    nodes.push(
      `<text x="${padX + 14}" y="${y + 40}" font-family="Geist Mono, monospace" font-size="10.5" fill="#5F6661">${esc(
        st.duracao_estimada || 'Sem duração'
      )}</text>`
    );
    const nextY = y + boxH + gap;
    nodes.push(`<line x1="${cx}" y1="${y + boxH}" x2="${cx}" y2="${nextY - 6}" stroke="#5F6661" stroke-width="1.4"/>`);
    nodes.push(`<polygon points="${cx - 5},${nextY - 8} ${cx + 5},${nextY - 8} ${cx},${nextY}" fill="#5F6661"/>`);
    y = nextY;

    const dec = decisions.find((d) => d.afterStep === idx + 1);
    if (dec) {
      nodes.push(
        `<rect x="${padX + 24}" y="${y}" width="${boxW - 48}" height="${boxH}" rx="20" fill="#FDF1EA" stroke="#E8590C" stroke-width="1.4"/>`
      );
      nodes.push(
        `<text x="${cx}" y="${y + 23}" text-anchor="middle" font-family="Geist, Arial, sans-serif" font-size="11.5" font-weight="600" fill="#B93F0A">${esc(
          dec.question.slice(0, 36)
        )}</text>`
      );
      nodes.push(
        `<text x="${cx}" y="${y + 40}" text-anchor="middle" font-family="Geist Mono, monospace" font-size="10" fill="#5F6661">Sim → ${esc(
          dec.yesTo
        )}  |  Não → ${esc(dec.noTo)}</text>`
      );
      const afterDecY = y + boxH + gap;
      nodes.push(`<line x1="${cx}" y1="${y + boxH}" x2="${cx}" y2="${afterDecY - 6}" stroke="#E8590C" stroke-width="1.4"/>`);
      y = afterDecY;
    }
  });

  nodes.push(`<rect x="${cx - 60}" y="${y}" width="120" height="34" rx="17" fill="#18794E"/>`);
  nodes.push(
    `<text x="${cx}" y="${y + 21}" text-anchor="middle" font-family="Geist, Arial, sans-serif" font-size="12" font-weight="600" fill="#FFFFFF">Fim do processo</text>`
  );

  return `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#FAFAF9"/>${nodes.join('')}</svg>`;
}

export function ProcessosPage() {
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { user, isAdmin } = useAuth();

  const [search, setSearch] = React.useState('');
  const [maturityFilter, setMaturityFilter] = React.useState('');
  const [lineFilter, setLineFilter] = React.useState('');

  // Modal Criar / Editar processo (CRUD completo — antes era impossível editar/excluir no catálogo!)
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProcessoItem | null>(null);
  const [formDirty, setFormDirty] = React.useState(false);
  const [form, setForm] = React.useState({
    nome_processo: '',
    resumo_resultado: '',
    etapa: 'Síntese',
    status_maturidade: 'Em Otimização',
    responsavel: '',
    tempo_estimado: '',
    todas_linhas: false,
    materiais: [] as string[],
    novaLinha: '',
    equipamento_ids: [] as number[],
    tarefas: [] as ProtocolStep[],
  });

  // Execução guiada (instância real separada do protocolo!)
  const [runOpen, setRunOpen] = React.useState<ProcessoItem | null>(null);
  const [runSteps, setRunSteps] = React.useState<Array<{ id: string; titulo: string; ok: boolean; nota: string; desvio: string }>>([]);
  const [runObs, setRunObs] = React.useState('');

  // Fluxograma SVG com selects (sem digitar número na mão!)
  const [flowOpen, setFlowOpen] = React.useState<ProcessoItem | null>(null);
  const [decisions, setDecisions] = React.useState<Array<{ afterStep: number; question: string; yesTo: string; noTo: string }>>([]);

  // Atividade / linha do tempo
  const [actTitle, setActTitle] = React.useState('');
  const [actNote, setActNote] = React.useState('');

  const selectedId = routeId ? Number(routeId) : null;

  React.useEffect(() => {
    if (searchParams.get('novo') === '1') {
      openCreate();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const processosQuery = useQuery({
    queryKey: ['processos'],
    queryFn: () => apiJson<ProcessoItem[]>('/processes/?limit=500'),
  });

  const linesQuery = useQuery({
    queryKey: ['process-lines'],
    queryFn: () => apiJson<Array<{ id: number; nome: string }>>('/process-lines/?limit=200'),
  });

  const equipmentsQuery = useQuery({
    queryKey: ['equipments-processos'],
    queryFn: () => apiJson<Equipamento[]>('/equipments/?limit=500'),
    staleTime: 60_000,
  });

  const selectedProc = React.useMemo(
    () => (selectedId ? processosQuery.data?.find((p) => p.id === selectedId) || null : null),
    [selectedId, processosQuery.data]
  );

  const activitiesQuery = useQuery({
    queryKey: ['process-activities', selectedId],
    queryFn: () =>
      apiJson<Array<{ id: number; title: string; note: string; entry_date: string; imagem_url?: string }>>(
        `/processes/${selectedId}/activities`
      ),
    enabled: Boolean(selectedId),
  });

  const openCreate = () => {
    setEditing(null);
    setFormDirty(false);
    setForm({
      nome_processo: '',
      resumo_resultado: '',
      etapa: 'Síntese',
      status_maturidade: 'Em Otimização',
      responsavel: user?.nome || '',
      tempo_estimado: '',
      todas_linhas: false,
      materiais: [],
      novaLinha: '',
      equipamento_ids: [],
      tarefas: [],
    });
    setFormOpen(true);
  };

  const openEdit = (p: ProcessoItem) => {
    const proto = getProtocol(p);
    setEditing(p);
    setFormDirty(false);
    setForm({
      nome_processo: p.nome_processo,
      resumo_resultado: proto.resumo_resultado || p.objetivo_fase || '',
      etapa: proto.etapa || 'Síntese',
      status_maturidade: proto.status_maturidade || 'Em Otimização',
      responsavel: proto.responsavel || p.responsavel || '',
      tempo_estimado: proto.tempo_estimado || '',
      todas_linhas: Boolean(proto.todas_linhas),
      materiais: Array.isArray(proto.materiais) ? proto.materiais : [],
      novaLinha: '',
      equipamento_ids: (p.equipamentos || []).map((e) => e.id),
      tarefas: Array.isArray(proto.tarefas) ? proto.tarefas : [],
    });
    setFormOpen(true);
  };

  const saveProcess = useMutation({
    mutationFn: async () => {
      if (!form.nome_processo.trim()) throw new Error('Informe o título do processo.');
      // Cadastra linhas novas se necessário
      for (const line of form.materiais) {
        if (!linesQuery.data?.some((l) => l.nome.toLowerCase() === line.toLowerCase())) {
          await apiJson('/process-lines', { method: 'POST', body: { nome: line } }).catch(() => {});
        }
      }
      const prevProto = editing ? getProtocol(editing) : {};
      const protocolo: ProtocolData = {
        ...prevProto,
        version: 1,
        schema_version: 2,
        etapa: form.etapa,
        status_maturidade: form.status_maturidade,
        todas_linhas: form.todas_linhas,
        materiais: form.todas_linhas ? [] : form.materiais,
        resumo_resultado: form.resumo_resultado.trim(),
        tempo_estimado: form.tempo_estimado.trim(),
        responsavel: form.responsavel.trim(),
        equipamento_ids: form.equipamento_ids,
        tarefas: form.tarefas.map((t, idx) => ({ ...t, ordem: idx + 1 })),
        execucoes: prevProto.execucoes || [],
      };
      const statusMap: Record<string, string> = {
        'Padronizado (POP)': 'concluido',
        'Em Otimização': 'em_andamento',
        Gargalo: 'rascunho',
      };
      const payload = {
        nome_processo: form.nome_processo.trim(),
        responsavel: form.responsavel.trim() || null,
        objetivo_fase: form.resumo_resultado.trim() || null,
        status: statusMap[form.status_maturidade] || 'em_andamento',
        equipamento_ids: form.equipamento_ids,
        protocolo,
      };
      if (editing) {
        return apiJson<ProcessoItem>(`/processes/${editing.id}`, { method: 'PUT', body: payload });
      }
      return apiJson<ProcessoItem>('/processes', { method: 'POST', body: payload });
    },
    onSuccess: () => {
      toast.success(editing ? 'Processo atualizado.' : 'Processo criado.');
      setFormDirty(false);
      setFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ['processos'] });
      queryClient.invalidateQueries({ queryKey: ['process-lines'] });
    },
    onError: (err) => toast.error(err),
  });

  const deleteProcess = useMutation({
    mutationFn: async (p: ProcessoItem) => {
      const token = await requestStepUpToken({
        title: `Excluir processo`,
        message: `Confirme sua identidade para excluir "${p.nome_processo}".`,
      });
      if (!token) throw new Error('Ação cancelada.');
      return apiJson(`/processes/admin/${p.id}`, { method: 'DELETE', stepUpToken: token });
    },
    onSuccess: () => {
      toast.success('Processo removido.');
      navigate('/processos');
      queryClient.invalidateQueries({ queryKey: ['processos'] });
    },
    onError: (err) => {
      if (err instanceof Error && err.message === 'Ação cancelada.') return;
      toast.error(err);
    },
  });

  const saveExecution = useMutation({
    mutationFn: async () => {
      if (!runOpen) return;
      const proto = getProtocol(runOpen);
      const nextExec = {
        id: `exec-${Date.now()}`,
        iniciado_em: new Date().toISOString(),
        concluido_em: new Date().toISOString(),
        operador: user?.nome || 'Pesquisador',
        observacoes: runObs.trim(),
        status: runSteps.every((s) => s.ok) ? 'concluida' : 'parcial',
        passos: runSteps,
      };
      const nextProto: ProtocolData = {
        ...proto,
        execucoes: [nextExec, ...(proto.execucoes || [])],
      };
      return apiJson(`/processes/${runOpen.id}`, { method: 'PUT', body: { protocolo: nextProto } });
    },
    onSuccess: () => {
      toast.success('Execução registrada no histórico do protocolo.');
      setRunOpen(null);
      queryClient.invalidateQueries({ queryKey: ['processos'] });
    },
    onError: (err) => toast.error(err),
  });

  const addActivity = useMutation({
    mutationFn: async () => {
      if (!selectedId || !actTitle.trim()) return;
      return apiJson(`/processes/${selectedId}/activities`, {
        method: 'POST',
        body: { title: actTitle.trim(), note: actNote.trim() },
      });
    },
    onSuccess: () => {
      setActTitle('');
      setActNote('');
      queryClient.invalidateQueries({ queryKey: ['process-activities', selectedId] });
      toast.success('Registro adicionado à linha do tempo.');
    },
    onError: (err) => toast.error(err),
  });

  const exportCsv = (list: ProcessoItem[]) => {
    const header = ['Codigo', 'Processo', 'Etapa', 'Maturidade', 'Responsavel', 'Passos', 'Execucoes'];
    const rows = list.map((p) => {
      const pr = getProtocol(p);
      return [
        pr.codigo || `PRC-${p.id}`,
        p.nome_processo,
        pr.etapa || '',
        pr.status_maturidade || p.status,
        pr.responsavel || p.responsavel || '',
        String((pr.tarefas || []).length),
        String((pr.execucoes || []).length),
      ]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(';');
    });
    const blob = new Blob(['\uFEFF' + [header.join(';'), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'processos_leqm.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = React.useMemo(() => {
    const q = normalizeText(search);
    return (processosQuery.data || []).filter((p) => {
      const pr = getProtocol(p);
      if (maturityFilter && (pr.status_maturidade || 'Em Otimização') !== maturityFilter) return false;
      if (lineFilter && !pr.todas_linhas && !(pr.materiais || []).includes(lineFilter)) return false;
      if (q) {
        const hay = normalizeText(
          `${pr.codigo || ''} ${p.nome_processo} ${pr.etapa || ''} ${pr.responsavel || p.responsavel || ''} ${(pr.tarefas || []).map((t) => t.titulo).join(' ')}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [processosQuery.data, search, maturityFilter, lineFilter]);

  const stats = React.useMemo(() => {
    const all = processosQuery.data || [];
    return {
      total: all.length,
      pop: all.filter((p) => getProtocol(p).status_maturidade === 'Padronizado (POP)').length,
      otim: all.filter((p) => (getProtocol(p).status_maturidade || 'Em Otimização') === 'Em Otimização').length,
      gargalo: all.filter((p) => getProtocol(p).status_maturidade === 'Gargalo').length,
    };
  }, [processosQuery.data]);

  const startGuidedRun = (p: ProcessoItem) => {
    const steps = getProtocol(p).tarefas || [];
    setRunSteps(steps.map((s) => ({ id: s.id, titulo: s.titulo, ok: false, nota: '', desvio: '' })));
    setRunObs('');
    setRunOpen(p);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Ciência & Pesquisa"
        title="Processos de P&D"
        description="Catálogo unificado de protocolos laboratoriais, etapas ordenáveis, execuções guiadas e fluxogramas SVG."
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary">
                  <Download className="h-4 w-4" />
                  Exportar
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => exportCsv(filtered)}>Planilha CSV (visão atual)</DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    const blob = new Blob([JSON.stringify(processosQuery.data || [], null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'backup_processos_leqm.json';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  Backup completo JSON
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Novo processo
            </Button>
          </>
        }
      />

      <KpiStrip
        className="mb-6"
        items={[
          { label: 'Total de processos', value: stats.total, onClick: () => setMaturityFilter('') },
          { label: 'Padronizados (POP)', value: stats.pop, tone: 'success', onClick: () => setMaturityFilter('Padronizado (POP)') },
          { label: 'Em otimização', value: stats.otim, tone: 'warning', onClick: () => setMaturityFilter('Em Otimização') },
          { label: 'Gargalos', value: stats.gargalo, tone: stats.gargalo > 0 ? 'danger' : 'default', onClick: () => setMaturityFilter('Gargalo') },
        ]}
      />

      {/* Filtros visíveis e funcionais (antes estavam órfãos fora do HTML!) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <p className="text-[0.84375rem] font-medium text-fg-secondary tabular">
          {filtered.length} {filtered.length === 1 ? 'processo encontrado' : 'processos encontrados'}
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder="Buscar código, processo, etapa…"
            className="sm:w-64"
          />
          <Select aria-label="Maturidade" value={maturityFilter} onChange={(e) => setMaturityFilter(e.target.value)} className="sm:w-48">
            <option value="">Todas maturidades</option>
            {MATURITY_STATUS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select aria-label="Linha de pesquisa" value={lineFilter} onChange={(e) => setLineFilter(e.target.value)} className="sm:w-48">
            <option value="">Todas as linhas</option>
            {(linesQuery.data || []).map((l) => (
              <option key={l.id} value={l.nome}>{l.nome}</option>
            ))}
          </Select>
        </div>
      </div>

      <AdaptiveTable
        data={filtered}
        rowKey={(p) => p.id}
        loading={processosQuery.isLoading}
        error={processosQuery.error}
        onRetry={() => processosQuery.refetch()}
        onRowClick={(p) => navigate(`/processos/${p.id}`)}
        columns={[
          {
            key: 'nome',
            header: 'Processo',
            render: (p) => {
              const pr = getProtocol(p);
              return (
                <div className="min-w-0 max-w-[36ch]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[0.75rem] text-fg-muted">{pr.codigo || `PRC-${p.id}`}</span>
                    <span className="font-semibold text-fg truncate">{p.nome_processo}</span>
                  </div>
                  {(pr.resumo_resultado || p.objetivo_fase) && (
                    <p className="text-[0.78125rem] text-fg-muted truncate mt-0.5">
                      {pr.resumo_resultado || p.objetivo_fase}
                    </p>
                  )}
                </div>
              );
            },
          },
          {
            key: 'etapa',
            header: 'Etapa',
            className: 'hidden lg:table-cell',
            render: (p) => <span className="text-fg-secondary">{getProtocol(p).etapa || '—'}</span>,
          },
          {
            key: 'maturidade',
            header: 'Maturidade',
            render: (p) => {
              const m = getProtocol(p).status_maturidade || 'Em Otimização';
              return <Badge tone={maturityTone(m)}>{m}</Badge>;
            },
          },
          {
            key: 'passos',
            header: 'Passos / Execuções',
            render: (p) => {
              const pr = getProtocol(p);
              return (
                <span className="font-mono text-[0.8125rem] text-fg-secondary">
                  {(pr.tarefas || []).length} passos · {(pr.execucoes || []).length} exec.
                </span>
              );
            },
          },
          {
            key: 'acoes',
            header: 'Ações',
            align: 'right',
            render: (p) => (
              <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <Button variant="secondary" size="sm" onClick={() => startGuidedRun(p)}>
                  <Play className="h-3.5 w-3.5" />
                  Executar
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`Ações para ${p.nome_processo}`}>
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onSelect={() => openEdit(p)}>
                      <Pencil className="h-4 w-4" />
                      Editar processo
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        setDecisions([]);
                        setFlowOpen(p);
                      }}
                    >
                      <GitBranch className="h-4 w-4" />
                      Exportar fluxograma SVG
                    </DropdownMenuItem>
                    {isAdmin && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          danger
                          onSelect={async () => {
                            const ok = await confirm({
                              title: 'Excluir processo?',
                              message: `Remover "${p.nome_processo}" permanentemente?`,
                              confirmText: 'Excluir',
                              danger: true,
                            });
                            if (ok) deleteProcess.mutate(p);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                          Excluir
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ),
          },
        ]}
        renderMobileCard={(p) => {
          const pr = getProtocol(p);
          const m = pr.status_maturidade || 'Em Otimização';
          return (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[0.75rem] text-fg-muted">{pr.codigo || `PRC-${p.id}`}</span>
                  <p className="font-semibold text-fg">{p.nome_processo}</p>
                </div>
                <Badge tone={maturityTone(m)}>{m}</Badge>
              </div>
              <p className="font-mono text-[0.75rem] text-fg-muted">
                {pr.etapa || 'Processo'} · {(pr.tarefas || []).length} passos · {(pr.execucoes || []).length} execuções
              </p>
            </div>
          );
        }}
        empty={
          <EmptyState
            title="Nenhum processo cadastrado"
            description="Mapeie o primeiro protocolo de P&D com etapas, equipamentos e linhas de pesquisa."
          />
        }
      />

      {/* Drawer de Detalhe em 4 Abas limpas (substitui o drawer de 8 blocos repetidos!) */}
      <Drawer
        open={Boolean(selectedId)}
        onOpenChange={(o) => !o && navigate('/processos')}
        eyebrow={selectedProc ? `${getProtocol(selectedProc).codigo || `PRC-${selectedProc.id}`} · ${getProtocol(selectedProc).etapa || 'P&D'}` : 'processo'}
        title={selectedProc?.nome_processo || 'Carregando…'}
        size="xl"
        headerActions={
          selectedProc && (
            <div className="flex items-center gap-1.5">
              <Button variant="secondary" size="sm" onClick={() => openEdit(selectedProc)}>
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </Button>
              <Button variant="primary" size="sm" onClick={() => startGuidedRun(selectedProc)}>
                <Play className="h-3.5 w-3.5" />
                Executar
              </Button>
            </div>
          )
        }
      >
        {!selectedProc ? (
          <p className="text-fg-muted py-6">Carregando processo…</p>
        ) : (
          (() => {
            const proto = getProtocol(selectedProc);
            const steps = proto.tarefas || [];
            const execs = proto.execucoes || [];
            return (
              <Tabs defaultValue="resumo" className="space-y-5">
                <TabsList>
                  <TabsTrigger value="resumo">Resumo</TabsTrigger>
                  <TabsTrigger value="etapas" count={steps.length}>Etapas</TabsTrigger>
                  <TabsTrigger value="execucoes" count={execs.length}>Execuções</TabsTrigger>
                  <TabsTrigger value="atividades" count={activitiesQuery.data?.length}>Linha do tempo</TabsTrigger>
                </TabsList>

                <TabsContent value="resumo" className="space-y-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge tone={maturityTone(proto.status_maturidade)}>{proto.status_maturidade || 'Em Otimização'}</Badge>
                    {proto.tempo_estimado && (
                      <span className="font-mono text-[0.78125rem] text-fg-muted">Tempo estimado: {proto.tempo_estimado}</span>
                    )}
                  </div>
                  {(proto.resumo_resultado || selectedProc.objetivo_fase) && (
                    <NoteBox>
                      <strong className="block text-fg mb-1">Resultado esperado</strong>
                      {proto.resumo_resultado || selectedProc.objetivo_fase}
                    </NoteBox>
                  )}
                  <dl className="divide-y divide-border-soft border-y border-border-soft text-[0.84375rem]">
                    <div className="py-3 grid grid-cols-[140px_1fr] gap-2">
                      <dt className="text-fg-muted">Responsável</dt>
                      <dd className="text-fg">{proto.responsavel || selectedProc.responsavel || '—'}</dd>
                    </div>
                    <div className="py-3 grid grid-cols-[140px_1fr] gap-2">
                      <dt className="text-fg-muted">Linhas de pesquisa</dt>
                      <dd className="flex flex-wrap gap-1.5">
                        {proto.todas_linhas ? (
                          <Badge tone="info">Todas as linhas</Badge>
                        ) : (proto.materiais || []).length ? (
                          (proto.materiais || []).map((m) => (
                            <Badge key={m} tone="tag">{m}</Badge>
                          ))
                        ) : (
                          <span className="text-fg-muted">—</span>
                        )}
                      </dd>
                    </div>
                    <div className="py-3 grid grid-cols-[140px_1fr] gap-2">
                      <dt className="text-fg-muted">Equipamentos</dt>
                      <dd className="flex flex-wrap gap-2">
                        {(selectedProc.equipamentos || []).length === 0 ? (
                          <span className="text-fg-muted">Nenhum vinculado</span>
                        ) : (
                          selectedProc.equipamentos.map((eq) => (
                            <button
                              key={eq.id}
                              type="button"
                              onClick={() => navigate(`/equipamentos/${eq.id}`)}
                              className="text-fg underline underline-offset-3 cursor-pointer"
                            >
                              {eq.nome}
                            </button>
                          ))
                        )}
                      </dd>
                    </div>
                  </dl>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setDecisions([]);
                        setFlowOpen(selectedProc);
                      }}
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      Gerar fluxograma SVG
                    </Button>
                  </div>
                </TabsContent>

                <TabsContent value="etapas" className="space-y-3">
                  {steps.length === 0 ? (
                    <EmptyState
                      title="Nenhuma etapa estruturada"
                      description="Edite o processo para adicionar os passos do protocolo."
                      action={
                        <Button variant="secondary" size="sm" onClick={() => openEdit(selectedProc)}>
                          Adicionar etapas
                        </Button>
                      }
                    />
                  ) : (
                    <ol className="space-y-2.5">
                      {steps.map((st, i) => (
                        <li key={st.id} className="rounded-xl border border-border bg-inset/40 p-4 space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <h4 className="font-semibold text-fg text-[0.90625rem]">
                              <span className="font-mono text-fg-muted mr-2">{String(i + 1).padStart(2, '0')}</span>
                              {st.titulo}
                            </h4>
                            {st.duracao_estimada && (
                              <span className="font-mono text-[0.75rem] text-fg-muted shrink-0">{st.duracao_estimada}</span>
                            )}
                          </div>
                          {st.instrucao_tecnica && (
                            <p className="text-[0.84375rem] text-fg-secondary whitespace-pre-wrap">{st.instrucao_tecnica}</p>
                          )}
                          {st.parametros_criticos?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {st.parametros_criticos.map((pc, idx) => (
                                <Badge key={idx} tone="tag">{pc}</Badge>
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </TabsContent>

                <TabsContent value="execucoes" className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[0.84375rem] text-fg-muted">
                      Histórico imutável de execuções reais em bancada.
                    </p>
                    <Button variant="primary" size="sm" onClick={() => startGuidedRun(selectedProc)}>
                      <Play className="h-3.5 w-3.5" />
                      Nova execução
                    </Button>
                  </div>
                  {execs.length === 0 ? (
                    <EmptyState title="Sem execuções registradas" description="Inicie uma execução guiada para registrar resultados e desvios." />
                  ) : (
                    <div className="space-y-2.5">
                      {execs.map((ex) => (
                        <div key={ex.id} className="rounded-xl border border-border p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-fg text-[0.875rem]">{ex.operador || 'Operador'}</span>
                            <Badge tone={ex.status === 'concluida' ? 'success' : 'warning'}>{ex.status || 'registrada'}</Badge>
                          </div>
                          <p className="font-mono text-[0.75rem] text-fg-muted">{formatDate(ex.iniciado_em, true)}</p>
                          {ex.observacoes && <p className="text-[0.84375rem] text-fg-secondary">{ex.observacoes}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="atividades" className="space-y-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (actTitle.trim()) addActivity.mutate();
                    }}
                    className="rounded-xl border border-border bg-inset/40 p-4 space-y-2.5"
                  >
                    <Input
                      value={actTitle}
                      onChange={(e) => setActTitle(e.target.value)}
                      placeholder="Título da atualização / experimento…"
                    />
                    <Textarea
                      rows={2}
                      value={actNote}
                      onChange={(e) => setActNote(e.target.value)}
                      placeholder="Observações, parâmetros ou link para resultado…"
                    />
                    <Button type="submit" variant="primary" size="sm" loading={addActivity.isPending} disabled={!actTitle.trim()}>
                      <Send className="h-3.5 w-3.5" />
                      Registrar na linha do tempo
                    </Button>
                  </form>

                  <div className="divide-y divide-border-soft border-y border-border-soft">
                    {(activitiesQuery.data || []).length === 0 ? (
                      <p className="py-6 text-center text-[0.84375rem] text-fg-muted">Nenhuma atividade registrada.</p>
                    ) : (
                      (activitiesQuery.data || []).map((a) => (
                        <div key={a.id} className="py-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[0.875rem] text-fg">{a.title}</strong>
                            <span className="font-mono text-[0.72rem] text-fg-muted">{formatDate(a.entry_date, true)}</span>
                          </div>
                          {a.note && <p className="text-[0.84375rem] text-fg-secondary whitespace-pre-wrap">{a.note}</p>}
                        </div>
                      ))
                    )}
                  </div>
                </TabsContent>
              </Tabs>
            );
          })()
        )}
      </Drawer>

      {/* Modal Criar / Editar Processo (com editor de passos reordenáveis!) */}
      <Modal
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? `Editar: ${editing.nome_processo}` : 'Novo processo de P&D'}
        size="lg"
        dirty={formDirty}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button variant="primary" loading={saveProcess.isPending} onClick={() => saveProcess.mutate()}>
              {editing ? 'Salvar alterações' : 'Criar processo'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Título do processo" required>
            <Input
              value={form.nome_processo}
              onChange={(e) => {
                setForm((f) => ({ ...f, nome_processo: e.target.value }));
                setFormDirty(true);
              }}
              placeholder="Ex.: Deposição de filme fino por spin coating"
            />
          </Field>
          <Field label="Resultado esperado">
            <Textarea
              rows={2}
              value={form.resumo_resultado}
              onChange={(e) => {
                setForm((f) => ({ ...f, resumo_resultado: e.target.value }));
                setFormDirty(true);
              }}
              placeholder="O que este processo entrega e com qual critério de qualidade…"
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Etapa">
              <Select value={form.etapa} onChange={(e) => setForm((f) => ({ ...f, etapa: e.target.value }))}>
                {STAGES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="Maturidade">
              <Select value={form.status_maturidade} onChange={(e) => setForm((f) => ({ ...f, status_maturidade: e.target.value }))}>
                {MATURITY_STATUS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="Responsável">
              <Input value={form.responsavel} onChange={(e) => setForm((f) => ({ ...f, responsavel: e.target.value }))} />
            </Field>
            <Field label="Tempo estimado">
              <Input value={form.tempo_estimado} onChange={(e) => setForm((f) => ({ ...f, tempo_estimado: e.target.value }))} placeholder="Ex.: 2h 30min" className="font-mono" />
            </Field>
          </div>

          {/* Linhas de pesquisa */}
          <Field
            label="Linhas de pesquisa"
            labelRight={
              <label className="inline-flex items-center gap-1.5 text-[0.8125rem] text-fg-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.todas_linhas}
                  onChange={(e) => setForm((f) => ({ ...f, todas_linhas: e.target.checked }))}
                  className="accent-primary"
                />
                Todas as linhas
              </label>
            }
          >
            {!form.todas_linhas && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {(linesQuery.data || []).map((l) => {
                    const active = form.materiais.includes(l.nome);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            materiais: active ? f.materiais.filter((x) => x !== l.nome) : [...f.materiais, l.nome],
                          }))
                        }
                        className={cn(
                          'h-8 px-2.5 rounded-lg border text-[0.8125rem] font-medium cursor-pointer',
                          active ? 'bg-primary text-primary-fg border-primary' : 'bg-surface text-fg-secondary border-border-strong'
                        )}
                      >
                        {l.nome}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={form.novaLinha}
                    onChange={(e) => setForm((f) => ({ ...f, novaLinha: e.target.value }))}
                    placeholder="Adicionar nova linha de pesquisa…"
                  />
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const val = form.novaLinha.trim();
                      if (!val) return;
                      if (!form.materiais.includes(val)) {
                        setForm((f) => ({ ...f, materiais: [...f.materiais, val], novaLinha: '' }));
                      }
                    }}
                  >
                    Incluir
                  </Button>
                </div>
              </div>
            )}
          </Field>

          {/* Equipamentos vinculados */}
          <Field label="Equipamentos vinculados">
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto rounded-lg border border-border p-2 bg-inset/40">
              {(equipmentsQuery.data || []).map((eq) => {
                const active = form.equipamento_ids.includes(eq.id);
                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        equipamento_ids: active
                          ? f.equipamento_ids.filter((id) => id !== eq.id)
                          : [...f.equipamento_ids, eq.id],
                      }))
                    }
                    className={cn(
                      'h-8 px-2.5 rounded-lg border text-[0.8125rem] font-medium cursor-pointer',
                      active ? 'bg-primary text-primary-fg border-primary' : 'bg-surface text-fg-secondary border-border-strong'
                    )}
                  >
                    {eq.nome}
                  </button>
                );
              })}
            </div>
          </Field>

          {/* Editor de passos ordenáveis */}
          <div className="space-y-2.5 pt-2 border-t border-border-soft">
            <div className="flex items-center justify-between">
              <span className="text-[0.84375rem] font-semibold text-fg">Etapas do protocolo ({form.tarefas.length})</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    tarefas: [
                      ...f.tarefas,
                      {
                        id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        ordem: f.tarefas.length + 1,
                        titulo: '',
                        instrucao_tecnica: '',
                        parametros_criticos: [],
                        duracao_estimada: '',
                        equipamento_ids: [],
                        sem_equipamento: false,
                        concluida_exemplo: false,
                      },
                    ],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar passo
              </Button>
            </div>
            {form.tarefas.map((st, idx) => (
              <div key={st.id} className="rounded-xl border border-border bg-inset/50 p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[0.78125rem] text-fg-muted w-6">{idx + 1}.</span>
                  <Input
                    value={st.titulo}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        tarefas: f.tarefas.map((x, i) => (i === idx ? { ...x, titulo: e.target.value } : x)),
                      }))
                    }
                    placeholder="Título do passo"
                  />
                  <Input
                    value={st.duracao_estimada}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        tarefas: f.tarefas.map((x, i) => (i === idx ? { ...x, duracao_estimada: e.target.value } : x)),
                      }))
                    }
                    placeholder="30 min"
                    className="w-28 font-mono"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={idx === 0}
                    onClick={() =>
                      setForm((f) => {
                        const arr = [...f.tarefas];
                        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                        return { ...f, tarefas: arr };
                      })
                    }
                    aria-label="Mover para cima"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={idx === form.tarefas.length - 1}
                    onClick={() =>
                      setForm((f) => {
                        const arr = [...f.tarefas];
                        [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
                        return { ...f, tarefas: arr };
                      })
                    }
                    aria-label="Mover para baixo"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setForm((f) => ({ ...f, tarefas: f.tarefas.filter((_, i) => i !== idx) }))}
                    aria-label="Remover passo"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
                <Textarea
                  rows={2}
                  value={st.instrucao_tecnica}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      tarefas: f.tarefas.map((x, i) => (i === idx ? { ...x, instrucao_tecnica: e.target.value } : x)),
                    }))
                  }
                  placeholder="Instrução técnica e parâmetros críticos…"
                />
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Modal Execução Guiada */}
      <Modal
        open={Boolean(runOpen)}
        onOpenChange={(o) => !o && setRunOpen(null)}
        eyebrow="execução guiada em bancada"
        title={runOpen?.nome_processo || ''}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRunOpen(null)}>Cancelar</Button>
            <Button variant="primary" loading={saveExecution.isPending} onClick={() => saveExecution.mutate()}>
              <CheckCircle2 className="h-4 w-4" />
              Finalizar e salvar execução
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {runSteps.length === 0 ? (
            <NoteBox tone="warn">Este processo ainda não possui etapas definidas. Registre as observações gerais abaixo.</NoteBox>
          ) : (
            <div className="space-y-2.5">
              {runSteps.map((s, idx) => (
                <div key={s.id} className="rounded-xl border border-border p-3.5 space-y-2">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={s.ok}
                      onChange={(e) =>
                        setRunSteps((prev) => prev.map((x, i) => (i === idx ? { ...x, ok: e.target.checked } : x)))
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    <span className={cn('font-semibold text-[0.875rem]', s.ok && 'line-through text-fg-muted')}>
                      {idx + 1}. {s.titulo}
                    </span>
                  </label>
                  <Input
                    value={s.nota}
                    onChange={(e) =>
                      setRunSteps((prev) => prev.map((x, i) => (i === idx ? { ...x, nota: e.target.value } : x)))
                    }
                    placeholder="Nota ou desvio observado neste passo (opcional)…"
                  />
                </div>
              ))}
            </div>
          )}
          <Field label="Observações gerais da execução">
            <Textarea rows={2} value={runObs} onChange={(e) => setRunObs(e.target.value)} />
          </Field>
        </div>
      </Modal>

      {/* Modal Exportar Fluxograma SVG (com selects em vez de digitar números + sempre claro!) */}
      <Modal
        open={Boolean(flowOpen)}
        onOpenChange={(o) => !o && setFlowOpen(null)}
        eyebrow="fluxograma svg (paleta clara para relatório)"
        title={flowOpen?.nome_processo || ''}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFlowOpen(null)}>Cancelar</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!flowOpen) return;
                const svg = generateLightFlowchartSvg(flowOpen, decisions);
                const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `fluxograma_${getProtocol(flowOpen).codigo || flowOpen.id}.svg`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success('Fluxograma SVG exportado.');
                setFlowOpen(null);
              }}
            >
              <Download className="h-4 w-4" />
              Baixar SVG
            </Button>
          </>
        }
      >
        {flowOpen && (
          <div className="space-y-4">
            <p className="text-[0.84375rem] text-fg-muted">
              Adicione decisões opcionais ao fluxograma. As saídas são escolhidas por seletor, sem alterar o processo salvo.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setDecisions((d) => [...d, { afterStep: 1, question: 'Amostra dentro do padrão?', yesTo: 'Próximo passo', noTo: 'Passo 1' }])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar decisão
            </Button>
            {decisions.map((dec, idx) => {
              const steps = getProtocol(flowOpen).tarefas || [];
              return (
                <div key={idx} className="rounded-xl border border-border p-3 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Field label="Após qual passo">
                      <Select
                        value={String(dec.afterStep)}
                        onChange={(e) =>
                          setDecisions((prev) => prev.map((x, i) => (i === idx ? { ...x, afterStep: Number(e.target.value) } : x)))
                        }
                      >
                        {steps.map((s, si) => (
                          <option key={s.id} value={si + 1}>
                            Passo {si + 1}: {s.titulo.slice(0, 24)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Critério / Pergunta">
                      <Input
                        value={dec.question}
                        onChange={(e) =>
                          setDecisions((prev) => prev.map((x, i) => (i === idx ? { ...x, question: e.target.value } : x)))
                        }
                      />
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Se Sim →">
                      <Select
                        value={dec.yesTo}
                        onChange={(e) =>
                          setDecisions((prev) => prev.map((x, i) => (i === idx ? { ...x, yesTo: e.target.value } : x)))
                        }
                      >
                        <option value="Próximo passo">Próximo passo</option>
                        <option value="Fim">Fim</option>
                        {steps.map((s, si) => (
                          <option key={s.id} value={`Passo ${si + 1}`}>Passo {si + 1}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Se Não →">
                      <Select
                        value={dec.noTo}
                        onChange={(e) =>
                          setDecisions((prev) => prev.map((x, i) => (i === idx ? { ...x, noTo: e.target.value } : x)))
                        }
                      >
                        <option value="Fim">Fim</option>
                        {steps.map((s, si) => (
                          <option key={s.id} value={`Passo ${si + 1}`}>Passo {si + 1}</option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </div>
  );
}
