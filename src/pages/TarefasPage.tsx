import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  LayoutGrid,
  List,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { apiJson } from '@/lib/api';
import type { ProcessoItem, TarefaComentario, TarefaItem, TeamMember } from '@/types/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  AdaptiveTable,
  Avatar,
  AvatarStack,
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
  Modal,
  NoteBox,
  PageHeader,
  ProgressBar,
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
import { compressImage, formatDate, formatShortDateTime, normalizeText } from '@/lib/format';
import { cn } from '@/lib/cn';

function statusBadge(t: TarefaItem) {
  // Corrigido: em_revisao não é mais engolido por atrasada!
  if (t.status === 'concluida') return <Badge tone="success">Concluída</Badge>;
  if (t.status === 'em_revisao') {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <Badge tone="review">Em revisão</Badge>
        {t.atrasada && <Badge tone="danger">Atrasada</Badge>}
      </span>
    );
  }
  if (t.atrasada) return <Badge tone="danger">Atrasada</Badge>;
  if (t.status === 'em_andamento') return <Badge tone="live">Em andamento</Badge>;
  return <Badge tone="neutral">Pendente</Badge>;
}

function priorityBadge(p: TarefaItem['prioridade']) {
  if (p === 'alta') return <Badge tone="danger">Alta</Badge>;
  if (p === 'media') return <Badge tone="warning">Média</Badge>;
  return <Badge tone="neutral">Baixa</Badge>;
}

const DESFECHOS = [
  { value: 'atingido', label: 'Atingido', tone: 'success' as const },
  { value: 'parcial', label: 'Parcial', tone: 'warning' as const },
  { value: 'nao_atingido', label: 'Não atingido', tone: 'danger' as const },
  { value: 'inconclusivo', label: 'Inconclusivo', tone: 'neutral' as const },
];

export function TarefasPage() {
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { user, isManager, isAdmin } = useAuth();

  const [tab, setTab] = React.useState<'ativas' | 'acervo'>('ativas');
  const [viewMode, setViewMode] = React.useState<'lista' | 'quadro'>('lista');
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState(() => searchParams.get('filtro') || 'todas');
  const [prioFilter, setPrioFilter] = React.useState('todas');
  const [onlyMine, setOnlyMine] = React.useState(false);

  // Acervo filters
  const [acervoSearch, setAcervoSearch] = React.useState('');
  const [desfechoFilter, setDesfechoFilter] = React.useState('todos');
  const [tagFilter, setTagFilter] = React.useState('');

  // Create/Edit modal
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TarefaItem | null>(null);
  const [form, setForm] = React.useState({
    titulo: '',
    descricao: '',
    prazo: '',
    prioridade: 'media' as TarefaItem['prioridade'],
    processo_id: '',
    topico_id: '',
    atribuidos: [] as number[],
  });

  // Inline action sub-panels inside Drawer (zero stacked modals!)
  const [drawerAction, setDrawerAction] = React.useState<'none' | 'concluir' | 'devolver'>('none');
  const [concluirForm, setConcluirForm] = React.useState({
    resultado: '',
    desfecho: 'atingido',
    licoes: '',
    tags: '',
  });
  const [devolverMotivo, setDevolverMotivo] = React.useState('');

  // Progress editor (for assignee)
  const [progPct, setProgPct] = React.useState(0);
  const [progStatus, setProgStatus] = React.useState<'pendente' | 'em_andamento' | 'em_revisao'>('em_andamento');

  // Comments
  const [commentText, setCommentText] = React.useState('');
  const [commentFile, setCommentFile] = React.useState<File | null>(null);

  const selectedId = routeId ? Number(routeId) : null;

  React.useEffect(() => {
    if (searchParams.get('novo') === '1' && isManager) {
      openCreate();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, isManager, setSearchParams]);

  const activeQuery = useQuery({
    queryKey: ['tarefas-ativas', isManager],
    queryFn: () => apiJson<TarefaItem[]>(isManager ? '/tarefas/equipe' : '/tarefas/minhas'),
  });

  const acervoQuery = useQuery({
    queryKey: ['tarefas-acervo'],
    queryFn: () => apiJson<TarefaItem[]>('/tarefas/acervo'),
    enabled: tab === 'acervo' || Boolean(selectedId),
  });

  const equipeQuery = useQuery({
    queryKey: ['usuarios-equipe'],
    queryFn: () => apiJson<TeamMember[]>('/usuarios/equipe'),
    enabled: formOpen,
  });

  const processosQuery = useQuery({
    queryKey: ['processos-select'],
    queryFn: () => apiJson<ProcessoItem[]>('/processes/?limit=200'),
    enabled: formOpen,
  });

  const selectedTask = React.useMemo(() => {
    if (!selectedId) return null;
    return (
      activeQuery.data?.find((t) => t.id === selectedId) ||
      acervoQuery.data?.find((t) => t.id === selectedId) ||
      null
    );
  }, [selectedId, activeQuery.data, acervoQuery.data]);

  React.useEffect(() => {
    if (selectedTask) {
      setProgPct(selectedTask.percentual_conclusao || 0);
      setProgStatus(
        selectedTask.status === 'em_revisao'
          ? 'em_revisao'
          : selectedTask.status === 'pendente'
          ? 'pendente'
          : 'em_andamento'
      );
      setDrawerAction('none');
      setDevolverMotivo('');
      setConcluirForm({ resultado: '', desfecho: 'atingido', licoes: '', tags: (selectedTask.tags || []).join(', ') });
    }
  }, [selectedTask?.id]);

  const commentsQuery = useQuery({
    queryKey: ['tarefa-comentarios', selectedId],
    queryFn: () => apiJson<TarefaComentario[]>(`/tarefas/${selectedId}/comentarios`),
    enabled: Boolean(selectedId),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['tarefas-ativas'] });
    queryClient.invalidateQueries({ queryKey: ['tarefas-acervo'] });
    queryClient.invalidateQueries({ queryKey: ['painel-resumo'] });
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ titulo: '', descricao: '', prazo: '', prioridade: 'media', processo_id: '', topico_id: '', atribuidos: [] });
    setFormOpen(true);
  };

  const openEdit = (t: TarefaItem) => {
    setEditing(t);
    setForm({
      titulo: t.titulo,
      descricao: t.descricao || '',
      prazo: t.prazo ? t.prazo.slice(0, 16) : '',
      prioridade: t.prioridade || 'media',
      processo_id: t.processo_id ? String(t.processo_id) : '',
      topico_id: t.topico_id ? String(t.topico_id) : '',
      atribuidos: (t.atribuidos || []).map((a) => a.id),
    });
    setFormOpen(true);
  };

  const saveTask = useMutation({
    mutationFn: async () => {
      if (!form.titulo.trim()) throw new Error('Informe o título da tarefa.');
      if (!form.atribuidos.length) throw new Error('Selecione pelo menos um responsável.');
      const payload = {
        titulo: form.titulo.trim(),
        descricao: form.descricao.trim() || null,
        prazo: form.prazo ? new Date(form.prazo).toISOString() : null,
        prioridade: form.prioridade,
        processo_id: form.processo_id ? Number(form.processo_id) : null,
        topico_id: form.topico_id ? Number(form.topico_id) : null,
        atribuidos: form.atribuidos,
      };
      if (editing) {
        return apiJson(`/tarefas/${editing.id}`, { method: 'PUT', body: payload });
      }
      return apiJson('/tarefas', { method: 'POST', body: payload });
    },
    onSuccess: () => {
      toast.success(editing ? 'Tarefa atualizada.' : 'Tarefa criada e equipe notificada.');
      setFormOpen(false);
      invalidateAll();
    },
    onError: (err) => toast.error(err),
  });

  const updateProgress = useMutation({
    mutationFn: async () => {
      if (!selectedId) return;
      return apiJson(`/tarefas/${selectedId}/progresso`, {
        method: 'PUT',
        body: { status: progStatus, percentual_conclusao: progPct },
      });
    },
    onSuccess: () => {
      toast.success(progStatus === 'em_revisao' ? 'Tarefa enviada para revisão!' : 'Andamento atualizado.');
      invalidateAll();
    },
    onError: (err) => toast.error(err),
  });

  // Corrigido: limpa texto + arquivo e sempre destrava o botão ao finalizar!
  const postComment = useMutation({
    mutationFn: async () => {
      if (!selectedId || !commentText.trim()) return;
      let anexoUrl: string | null = null;
      if (commentFile) {
        const fd = new FormData();
        fd.append('file', await compressImage(commentFile));
        const up = await apiJson<{ url: string }>('/upload-midia', { method: 'POST', body: fd });
        anexoUrl = up.url;
      }
      return apiJson(`/tarefas/${selectedId}/comentarios`, {
        method: 'POST',
        body: { texto: commentText.trim(), anexo_url: anexoUrl },
      });
    },
    onSuccess: () => {
      setCommentText('');
      setCommentFile(null);
      queryClient.invalidateQueries({ queryKey: ['tarefa-comentarios', selectedId] });
      toast.success('Comentário publicado.');
    },
    onError: (err) => toast.error(err),
  });

  const concludeTask = useMutation({
    mutationFn: async () => {
      if (!selectedId) return;
      if (concluirForm.resultado.trim().length < 10) {
        throw new Error('Descreva o resultado com pelo menos 10 caracteres.');
      }
      const tags = concluirForm.tags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return apiJson(`/tarefas/${selectedId}/concluir`, {
        method: 'POST',
        body: {
          resultado: concluirForm.resultado.trim(),
          desfecho: concluirForm.desfecho,
          licoes: concluirForm.licoes.trim() || null,
          tags,
        },
      });
    },
    onSuccess: () => {
      toast.success('Tarefa concluída e movida ao acervo.');
      setDrawerAction('none');
      invalidateAll();
    },
    onError: (err) => toast.error(err),
  });

  const returnTask = useMutation({
    mutationFn: async () => {
      if (!selectedId) return;
      if (devolverMotivo.trim().length < 3) throw new Error('Informe o motivo da devolução.');
      return apiJson(`/tarefas/${selectedId}/devolver`, {
        method: 'POST',
        body: { motivo: devolverMotivo.trim() },
      });
    },
    onSuccess: () => {
      toast.success('Tarefa devolvida para ajustes.');
      setDrawerAction('none');
      invalidateAll();
    },
    onError: (err) => toast.error(err),
  });

  const reopenTask = useMutation({
    mutationFn: async (id: number) => apiJson(`/tarefas/${id}/reabrir`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Tarefa reaberta.');
      invalidateAll();
    },
    onError: (err) => toast.error(err),
  });

  const deleteTask = useMutation({
    mutationFn: async (id: number) => apiJson(`/tarefas/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Tarefa excluída.');
      navigate('/tarefas');
      invalidateAll();
    },
    onError: (err) => toast.error(err),
  });

  const filteredActive = React.useMemo(() => {
    const q = normalizeText(search);
    return (activeQuery.data || []).filter((t) => {
      if (onlyMine && user && !t.atribuidos.some((a) => a.id === user.id)) return false;
      if (statusFilter === 'atrasadas' && !t.atrasada) return false;
      if (statusFilter === 'em_revisao' && t.status !== 'em_revisao') return false;
      if (statusFilter === 'em_andamento' && t.status !== 'em_andamento') return false;
      if (statusFilter === 'pendente' && t.status !== 'pendente') return false;
      if (prioFilter !== 'todas' && t.prioridade !== prioFilter) return false;
      if (q) {
        const hay = normalizeText(
          `${t.titulo} ${t.descricao || ''} ${t.processo_nome || ''} ${t.atribuidos.map((a) => a.nome).join(' ')}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeQuery.data, search, statusFilter, prioFilter, onlyMine, user]);

  const filteredAcervo = React.useMemo(() => {
    const q = normalizeText(acervoSearch);
    return (acervoQuery.data || []).filter((t) => {
      if (desfechoFilter !== 'todos' && t.desfecho !== desfechoFilter) return false;
      if (tagFilter && !(t.tags || []).includes(tagFilter)) return false;
      if (q) {
        const hay = normalizeText(`${t.titulo} ${t.resultado || ''} ${t.licoes || ''} ${(t.tags || []).join(' ')}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [acervoQuery.data, acervoSearch, desfechoFilter, tagFilter]);

  const allAcervoTags = React.useMemo(() => {
    const set = new Set<string>();
    (acervoQuery.data || []).forEach((t) => (t.tags || []).forEach((tg) => set.add(tg)));
    return Array.from(set).sort();
  }, [acervoQuery.data]);

  const isAssignee = Boolean(selectedTask && user && selectedTask.atribuidos.some((a) => a.id === user.id));

  return (
    <div>
      <PageHeader
        eyebrow="Rotina & Equipe"
        title="Tarefas"
        description="Acompanhe entregas da equipe, envie atualizações para revisão e consulte o acervo concluído."
        actions={
          isManager ? (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nova tarefa
            </Button>
          ) : undefined
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="mb-6">
          <TabsTrigger value="ativas" count={activeQuery.data?.length}>
            Em andamento
          </TabsTrigger>
          <TabsTrigger value="acervo" count={acervoQuery.data?.length}>
            Acervo concluído
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ativas" className="space-y-4">
          {/* Nova barra de busca + filtros + toggle Lista/Quadro */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClear={() => setSearch('')}
                placeholder="Buscar tarefa, responsável, processo…"
                className="w-full sm:w-72"
              />
              <Select
                aria-label="Filtrar por situação"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-40"
              >
                <option value="todas">Todas situações</option>
                <option value="atrasadas">Atrasadas</option>
                <option value="em_revisao">Em revisão</option>
                <option value="em_andamento">Em andamento</option>
                <option value="pendente">Pendentes</option>
              </Select>
              <Select
                aria-label="Filtrar por prioridade"
                value={prioFilter}
                onChange={(e) => setPrioFilter(e.target.value)}
                className="w-36"
              >
                <option value="todas">Prioridade</option>
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </Select>
              {isManager && (
                <Button
                  variant={onlyMine ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setOnlyMine((v) => !v)}
                >
                  Somente minhas
                </Button>
              )}
            </div>

            <div className="inline-flex rounded-lg border border-border bg-inset p-0.5 self-start lg:self-auto">
              <button
                type="button"
                onClick={() => setViewMode('lista')}
                className={cn(
                  'inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[0.8125rem] font-medium cursor-pointer transition-colors',
                  viewMode === 'lista' ? 'bg-surface text-fg shadow-xs' : 'text-fg-muted hover:text-fg'
                )}
              >
                <List className="h-3.5 w-3.5" />
                Lista
              </button>
              <button
                type="button"
                onClick={() => setViewMode('quadro')}
                className={cn(
                  'inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[0.8125rem] font-medium cursor-pointer transition-colors',
                  viewMode === 'quadro' ? 'bg-surface text-fg shadow-xs' : 'text-fg-muted hover:text-fg'
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Quadro
              </button>
            </div>
          </div>

          {viewMode === 'lista' ? (
            <AdaptiveTable
              data={filteredActive}
              rowKey={(t) => t.id}
              loading={activeQuery.isLoading}
              error={activeQuery.error}
              onRetry={() => activeQuery.refetch()}
              onRowClick={(t) => navigate(`/tarefas/${t.id}`)}
              columns={[
                {
                  key: 'titulo',
                  header: 'Tarefa',
                  render: (t) => (
                    <div className="min-w-0 max-w-[38ch]">
                      <p className="font-semibold text-fg">{t.titulo}</p>
                      {t.processo_nome && (
                        <p className="text-[0.75rem] text-fg-muted truncate mt-0.5">{t.processo_nome}</p>
                      )}
                    </div>
                  ),
                },
                { key: 'status', header: 'Situação', render: (t) => statusBadge(t) },
                {
                  key: 'atribuidos',
                  header: 'Responsáveis',
                  render: (t) => <AvatarStack names={t.atribuidos.map((a) => a.nome)} max={3} />,
                },
                {
                  key: 'prazo',
                  header: 'Prazo',
                  render: (t) => (
                    <span className={cn('font-mono text-[0.8125rem]', t.atrasada ? 'text-danger font-medium' : 'text-fg-secondary')}>
                      {formatShortDateTime(t.prazo)}
                    </span>
                  ),
                },
                { key: 'progresso', header: 'Avanço', render: (t) => <ProgressBar value={t.percentual_conclusao} /> },
                {
                  key: 'acoes',
                  header: '',
                  align: 'right',
                  render: (t) => (
                    <div onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Ações para ${t.titulo}`}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                          <DropdownMenuItem onSelect={() => navigate(`/tarefas/${t.id}`)}>
                            Abrir detalhes
                          </DropdownMenuItem>
                          {isManager && (
                            <>
                              <DropdownMenuItem onSelect={() => openEdit(t)}>
                                <Pencil className="h-4 w-4" />
                                Editar
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                danger
                                onSelect={async () => {
                                  const ok = await confirm({
                                    title: 'Excluir tarefa?',
                                    message: `Excluir "${t.titulo}" permanentemente?`,
                                    confirmText: 'Excluir',
                                    danger: true,
                                  });
                                  if (ok) deleteTask.mutate(t.id);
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
              renderMobileCard={(t) => (
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-fg leading-snug">{t.titulo}</p>
                    {priorityBadge(t.prioridade)}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    {statusBadge(t)}
                    <span className={cn('inline-flex items-center gap-1 font-mono text-[0.75rem]', t.atrasada ? 'text-danger' : 'text-fg-muted')}>
                      <Clock className="h-3 w-3" />
                      {formatShortDateTime(t.prazo)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <AvatarStack names={t.atribuidos.map((a) => a.nome)} max={3} />
                    <ProgressBar value={t.percentual_conclusao} />
                  </div>
                </div>
              )}
              empty={
                <EmptyState
                  title="Nenhuma tarefa nesta visão"
                  description="Ajuste os filtros ou crie uma nova tarefa para a equipe."
                />
              }
            />
          ) : (
            /* Quadro Kanban leve */
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  { id: 'pendente', title: 'Pendentes', items: filteredActive.filter((t) => t.status === 'pendente') },
                  { id: 'em_andamento', title: 'Em andamento', items: filteredActive.filter((t) => t.status === 'em_andamento') },
                  { id: 'em_revisao', title: 'Em revisão', items: filteredActive.filter((t) => t.status === 'em_revisao') },
                ] as const
              ).map((col) => (
                <div key={col.id} className="rounded-xl border border-border bg-inset/60 p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[0.875rem] font-semibold text-fg">{col.title}</h3>
                    <span className="font-mono text-[0.75rem] text-fg-muted">{col.items.length}</span>
                  </div>
                  <div className="space-y-2.5">
                    {col.items.length === 0 ? (
                      <p className="py-6 text-center text-[0.8125rem] text-fg-muted">Sem tarefas.</p>
                    ) : (
                      col.items.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => navigate(`/tarefas/${t.id}`)}
                          className="w-full text-left rounded-lg border border-border bg-surface p-3.5 hover:border-border-control transition-colors cursor-pointer space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-[0.875rem] text-fg leading-snug">{t.titulo}</span>
                            {t.atrasada && <Badge tone="danger">Atrasada</Badge>}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[0.75rem] text-fg-muted">{formatShortDateTime(t.prazo)}</span>
                            <ProgressBar value={t.percentual_conclusao} />
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-border-soft">
                            <AvatarStack names={t.atribuidos.map((a) => a.nome)} max={2} />
                            {priorityBadge(t.prioridade)}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="acervo" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={acervoSearch}
              onChange={(e) => setAcervoSearch(e.target.value)}
              onClear={() => setAcervoSearch('')}
              placeholder="Buscar no acervo concluído…"
              className="w-full sm:w-72"
            />
            <Select
              aria-label="Filtrar por desfecho"
              value={desfechoFilter}
              onChange={(e) => setDesfechoFilter(e.target.value)}
              className="w-44"
            >
              <option value="todos">Todos desfechos</option>
              {DESFECHOS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </Select>
            {allAcervoTags.length > 0 && (
              <Select
                aria-label="Filtrar por tag"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="w-40"
              >
                <option value="">Todas as tags</option>
                {allAcervoTags.map((tg) => (
                  <option key={tg} value={tg}>
                    #{tg}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {acervoQuery.isLoading ? (
            <p className="text-[0.875rem] text-fg-muted py-8">Carregando acervo…</p>
          ) : filteredAcervo.length === 0 ? (
            <EmptyState
              title="Nenhuma tarefa concluída encontrada"
              description="As tarefas finalizadas pela equipe ficam arquivadas aqui para consulta."
            />
          ) : (
            <div className="divide-y divide-border-soft border-y border-border-soft">
              {filteredAcervo.map((t) => {
                const desf = DESFECHOS.find((d) => d.value === t.desfecho);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => navigate(`/tarefas/${t.id}`)}
                    className="w-full text-left py-4 px-2 hover:bg-hover transition-colors cursor-pointer block space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-fg">{t.titulo}</span>
                      {desf && <Badge tone={desf.tone}>{desf.label}</Badge>}
                    </div>
                    {t.resultado && (
                      <p className="text-[0.84375rem] text-fg-secondary line-clamp-2">{t.resultado}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <span className="font-mono text-[0.75rem] text-fg-muted">
                        Concluída em {formatDate(t.concluida_em)}
                      </span>
                      {(t.tags || []).map((tg) => (
                        <Badge key={tg} tone="tag">
                          {tg}
                        </Badge>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Slide-Over Drawer: Detalhes da Tarefa + Comentários + Ações (zero modais empilhados!) */}
      <Drawer
        open={Boolean(selectedId)}
        onOpenChange={(open) => {
          if (!open) navigate('/tarefas');
        }}
        eyebrow={selectedTask ? `tarefa #${selectedTask.id}` : 'tarefa'}
        title={selectedTask?.titulo || 'Carregando…'}
        headerActions={
          selectedTask && isManager && selectedTask.status !== 'concluida' ? (
            <Button variant="secondary" size="sm" onClick={() => openEdit(selectedTask)}>
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </Button>
          ) : undefined
        }
      >
        {!selectedTask ? (
          <p className="text-[0.875rem] text-fg-muted py-6">Carregando tarefa…</p>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              {statusBadge(selectedTask)}
              {priorityBadge(selectedTask.prioridade)}
              <span className="font-mono text-[0.78125rem] text-fg-muted">
                Prazo: {formatShortDateTime(selectedTask.prazo)}
              </span>
            </div>

            {selectedTask.descricao && (
              <p className="text-[0.875rem] text-fg-secondary whitespace-pre-wrap leading-relaxed">
                {selectedTask.descricao}
              </p>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border-soft bg-inset p-4 text-[0.84375rem]">
              <div>
                <dt className="text-[0.75rem] font-medium text-fg-muted mb-1">Responsáveis</dt>
                <dd className="flex flex-wrap gap-2">
                  {selectedTask.atribuidos.map((a) => (
                    <Avatar key={a.id} name={a.nome} showName />
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-[0.75rem] font-medium text-fg-muted mb-1">Vínculos</dt>
                <dd className="space-y-1">
                  {selectedTask.processo_id ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/processos/${selectedTask.processo_id}`)}
                      className="text-fg underline underline-offset-3 cursor-pointer"
                    >
                      Processo: {selectedTask.processo_nome}
                    </button>
                  ) : (
                    <span className="text-fg-muted">Nenhum processo vinculado</span>
                  )}
                </dd>
              </div>
            </dl>

            {/* Resultado final (se concluída) */}
            {selectedTask.status === 'concluida' && (
              <NoteBox tone="ok" className="space-y-2">
                <p className="font-semibold text-fg">
                  Resultado ({DESFECHOS.find((d) => d.value === selectedTask.desfecho)?.label || 'Concluída'})
                </p>
                <p className="whitespace-pre-wrap">{selectedTask.resultado}</p>
                {selectedTask.licoes && (
                  <p className="text-[0.8125rem] text-fg-secondary border-t border-success-border pt-2">
                    <strong>Lições:</strong> {selectedTask.licoes}
                  </p>
                )}
              </NoteBox>
            )}

            {/* Controle de progresso (para responsável em tarefa ativa) */}
            {selectedTask.status !== 'concluida' && isAssignee && (
              <div className="rounded-xl border border-border p-4 space-y-3">
                <h3 className="text-[0.875rem] font-semibold text-fg">Atualizar andamento</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Situação" htmlFor="prog-status">
                    <Select
                      id="prog-status"
                      value={progStatus}
                      onChange={(e) => setProgStatus(e.target.value as typeof progStatus)}
                    >
                      <option value="pendente">Pendente</option>
                      <option value="em_andamento">Em andamento</option>
                      <option value="em_revisao">Enviar para revisão</option>
                    </Select>
                  </Field>
                  <Field label={`Progresso (${progPct}%)`} htmlFor="prog-pct">
                    <input
                      id="prog-pct"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={progPct}
                      onChange={(e) => setProgPct(Number(e.target.value))}
                      className="w-full mt-2 accent-primary cursor-pointer"
                    />
                  </Field>
                </div>
                <Button variant="primary" size="sm" loading={updateProgress.isPending} onClick={() => updateProgress.mutate()}>
                  Salvar andamento
                </Button>
              </div>
            )}

            {/* Ações de gestão (inline — zero modais empilhados!) */}
            {isManager && (
              <div className="space-y-3 pt-2 border-t border-border-soft">
                <div className="flex flex-wrap gap-2">
                  {selectedTask.status !== 'concluida' ? (
                    <>
                      <Button
                        variant={drawerAction === 'concluir' ? 'primary' : 'success'}
                        size="sm"
                        onClick={() => setDrawerAction(drawerAction === 'concluir' ? 'none' : 'concluir')}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Concluir tarefa
                      </Button>
                      <Button
                        variant={drawerAction === 'devolver' ? 'primary' : 'warning'}
                        size="sm"
                        onClick={() => setDrawerAction(drawerAction === 'devolver' ? 'none' : 'devolver')}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Devolver
                      </Button>
                    </>
                  ) : (
                    isAdmin && (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={reopenTask.isPending}
                        onClick={() => reopenTask.mutate(selectedTask.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reabrir tarefa
                      </Button>
                    )
                  )}

                  {(selectedTask.status !== 'concluida' || isAdmin) && (
                    <Button
                      variant="danger-outline"
                      size="sm"
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Excluir tarefa?',
                          message: `Excluir "${selectedTask.titulo}" permanentemente?`,
                          confirmText: 'Excluir',
                          danger: true,
                        });
                        if (ok) deleteTask.mutate(selectedTask.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir
                    </Button>
                  )}
                </div>

                {drawerAction === 'concluir' && (
                  <div className="rounded-xl border border-success-border bg-success-bg/50 p-4 space-y-3">
                    <h4 className="font-semibold text-fg text-[0.875rem]">Registrar conclusão</h4>
                    <Field label="Desfecho" htmlFor="conc-desf">
                      <Select
                        id="conc-desf"
                        value={concluirForm.desfecho}
                        onChange={(e) => setConcluirForm((f) => ({ ...f, desfecho: e.target.value }))}
                      >
                        {DESFECHOS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Resultado obtido" htmlFor="conc-res" required>
                      <Textarea
                        id="conc-res"
                        value={concluirForm.resultado}
                        onChange={(e) => setConcluirForm((f) => ({ ...f, resultado: e.target.value }))}
                        placeholder="Descreva o que foi entregue (mínimo 10 caracteres)…"
                      />
                    </Field>
                    <Field label="Lições aprendidas (opcional)" htmlFor="conc-lic">
                      <Textarea
                        id="conc-lic"
                        rows={2}
                        value={concluirForm.licoes}
                        onChange={(e) => setConcluirForm((f) => ({ ...f, licoes: e.target.value }))}
                      />
                    </Field>
                    <Field label="Tags (separadas por vírgula)" htmlFor="conc-tags">
                      <Input
                        id="conc-tags"
                        value={concluirForm.tags}
                        onChange={(e) => setConcluirForm((f) => ({ ...f, tags: e.target.value }))}
                        placeholder="sintese, caracterizacao, drx"
                      />
                    </Field>
                    <div className="flex gap-2">
                      <Button variant="primary" size="sm" loading={concludeTask.isPending} onClick={() => concludeTask.mutate()}>
                        Confirmar conclusão
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDrawerAction('none')}>
                        Cancelar
                      </Button>
                    </div>
                  </div>
                )}

                {drawerAction === 'devolver' && (
                  <div className="rounded-xl border border-warning-border bg-warning-bg/50 p-4 space-y-3">
                    <h4 className="font-semibold text-fg text-[0.875rem]">Devolver para ajustes</h4>
                    <Field label="Motivo da devolução" htmlFor="dev-motivo" required>
                      <Textarea
                        id="dev-motivo"
                        rows={2}
                        value={devolverMotivo}
                        onChange={(e) => setDevolverMotivo(e.target.value)}
                        placeholder="Explique o que precisa ser ajustado…"
                      />
                    </Field>
                    <div className="flex gap-2">
                      <Button variant="warning" size="sm" loading={returnTask.isPending} onClick={() => returnTask.mutate()}>
                        Devolver tarefa
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDrawerAction('none')}>
                        Cancelar
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Comentários e evidências */}
            <div className="pt-4 border-t border-border-soft space-y-3">
              <h3 className="inline-flex items-center gap-2 text-[0.9375rem] font-semibold text-fg">
                <MessageSquare className="h-4 w-4 text-fg-muted" />
                Comentários ({commentsQuery.data?.length || 0})
              </h3>

              <div className="space-y-2.5">
                {(commentsQuery.data || []).length === 0 ? (
                  <p className="text-[0.84375rem] text-fg-muted">Nenhum comentário ainda.</p>
                ) : (
                  (commentsQuery.data || []).map((c) => (
                    <div key={c.id} className="rounded-lg border border-border-soft bg-inset p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Avatar name={c.autor_nome} showName strong size="xs" />
                        <span className="font-mono text-[0.72rem] text-fg-muted">{formatDate(c.criado_em, true)}</span>
                      </div>
                      <p className="text-[0.84375rem] text-fg whitespace-pre-wrap">{c.texto}</p>
                      {c.anexo_url &&
                        (/\.(mp4|webm|mov)$/i.test(c.anexo_url) ? (
                          <video src={c.anexo_url} controls className="max-h-56 rounded-lg border border-border mt-2" />
                        ) : (
                          <a href={c.anexo_url} target="_blank" rel="noopener noreferrer" className="block mt-2">
                            <img
                              src={c.anexo_url}
                              alt={`Anexo de ${c.autor_nome}`}
                              className="max-h-56 rounded-lg border border-border"
                            />
                          </a>
                        ))}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (commentText.trim()) postComment.mutate();
                }}
                className="space-y-2 pt-2"
              >
                <Textarea
                  rows={2}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Escreva uma atualização ou observação…"
                  aria-label="Novo comentário"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[0.8125rem] text-fg-muted hover:text-fg cursor-pointer">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{commentFile ? commentFile.name : 'Anexar foto ou vídeo'}</span>
                    <input
                      type="file"
                      accept="image/*,video/*"
                      className="sr-only"
                      onChange={(e) => setCommentFile(e.target.files?.[0] || null)}
                    />
                  </label>
                  <Button type="submit" variant="primary" size="sm" loading={postComment.isPending} disabled={!commentText.trim()}>
                    <Send className="h-3.5 w-3.5" />
                    Enviar
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </Drawer>

      {/* Modal Criar / Editar Tarefa */}
      <Modal
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? 'Editar tarefa' : 'Nova tarefa'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={saveTask.isPending} onClick={() => saveTask.mutate()}>
              {editing ? 'Salvar alterações' : 'Criar tarefa'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Título" htmlFor="t-titulo" required>
            <Input
              id="t-titulo"
              value={form.titulo}
              onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
              placeholder="Ex.: Realizar análise de DRX nas amostras Lote 04"
            />
          </Field>
          <Field label="Descrição" htmlFor="t-desc">
            <Textarea
              id="t-desc"
              value={form.descricao}
              onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
              placeholder="Contexto, parâmetros esperados, observações…"
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Prazo" htmlFor="t-prazo">
              <Input
                id="t-prazo"
                type="datetime-local"
                value={form.prazo}
                onChange={(e) => setForm((f) => ({ ...f, prazo: e.target.value }))}
              />
            </Field>
            <Field label="Prioridade" htmlFor="t-prio">
              <Select
                id="t-prio"
                value={form.prioridade}
                onChange={(e) => setForm((f) => ({ ...f, prioridade: e.target.value as TarefaItem['prioridade'] }))}
              >
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
              </Select>
            </Field>
          </div>
          <Field label="Processo de P&D vinculado (opcional)" htmlFor="t-proc">
            <Select
              id="t-proc"
              value={form.processo_id}
              onChange={(e) => setForm((f) => ({ ...f, processo_id: e.target.value }))}
            >
              <option value="">Nenhum</option>
              {(processosQuery.data || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome_processo}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Responsáveis" required>
            <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto rounded-lg border border-border p-2 bg-inset/40">
              {(equipeQuery.data || []).map((m) => {
                const checked = form.atribuidos.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        atribuidos: checked ? f.atribuidos.filter((id) => id !== m.id) : [...f.atribuidos, m.id],
                      }))
                    }
                    className={cn(
                      'inline-flex items-center h-8 px-2.5 rounded-lg border text-[0.8125rem] font-medium cursor-pointer transition-colors',
                      checked
                        ? 'bg-primary text-primary-fg border-primary'
                        : 'bg-surface text-fg-secondary border-border-strong hover:border-border-control'
                    )}
                  >
                    {m.nome}
                  </button>
                );
              })}
            </div>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
