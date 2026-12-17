import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  ExternalLink,
  FileText,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiJson, apiJsonWithTotal, requestStepUpToken } from '@/lib/api';
import type { Equipamento } from '@/types/api';
import { useAuth } from '@/contexts/AuthContext';
import { useDraft } from '@/hooks/useDraft';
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
  Modal,
  NoteBox,
  PageHeader,
  SearchInput,
  Select,
  Textarea,
  useConfirm,
  useToast,
} from '@/components/ui';
import { isSafeHttpUrl, normalizeText, youtubeEmbedUrl, youtubeThumbUrl } from '@/lib/format';

function isEquipActive(eq: Equipamento): boolean {
  const s = normalizeText(eq.status || 'ativo');
  return !['inativ', 'manutenc', 'indispon', 'quebrad', 'desativ', 'bloquead', 'offline'].some((k) => s.includes(k));
}

const STATUS_OPTIONS = [
  { value: 'ativo', label: 'Ativo' },
  { value: 'manutencao', label: 'Em manutenção' },
  { value: 'inativo', label: 'Inativo' },
  { value: 'quebrado', label: 'Indisponível / Quebrado' },
];

export function EquipamentosPage() {
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { isGuest, isAdmin } = useAuth();

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'todos' | 'ativo' | 'indisponivel'>('todos');
  const [page, setPage] = React.useState(0);
  const pageSize = 20;

  // Modal criar/editar unificado (adeus openDeepView!)
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Equipamento | null>(null);
  const [form, setForm] = React.useState({
    nome: '',
    description: '',
    video_url: '',
    manual_url: '',
    status: 'ativo',
  });
  const [formDirty, setFormDirty] = React.useState(false);

  const selectedId = routeId ? Number(routeId) : null;

  React.useEffect(() => {
    if (searchParams.get('novo') === '1' && !isGuest) {
      openCreate();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, isGuest, setSearchParams]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['equipments', search, page],
    queryFn: () => {
      const p = new URLSearchParams({ skip: String(page * pageSize), limit: String(pageSize) });
      if (search.trim()) p.set('q', search.trim());
      return apiJsonWithTotal<Equipamento[]>(`/equipments/?${p.toString()}`);
    },
  });

  // Dossiê do equipamento selecionado (com loading state adequado!)
  const dossierQuery = useQuery({
    queryKey: ['equipment-dossier', selectedId],
    queryFn: async () => {
      const [eq, vinculos] = await Promise.all([
        apiJson<Equipamento>(`/equipments/${selectedId}`),
        apiJson<{
          pops: Array<{ codigo: string; titulo: string; status: string }>;
          processos: Array<{ id: number; nome_processo: string; status: string }>;
        }>(`/equipments/${selectedId}/vinculos`).catch(() => ({ pops: [], processos: [] })),
      ]);
      return { eq, vinculos };
    },
    enabled: Boolean(selectedId),
  });

  // Verificação de nomes semelhantes ao cadastrar
  const similarQuery = useQuery({
    queryKey: ['equipment-similar', form.nome.trim()],
    queryFn: () => apiJson<Equipamento[]>(`/equipments/?q=${encodeURIComponent(form.nome.trim())}&limit=5`),
    enabled: formOpen && !editing && form.nome.trim().length >= 3,
    staleTime: 10_000,
  });

  const draft = useDraft('equipamento-novo', form, formOpen && !editing && formDirty);

  const openCreate = () => {
    setEditing(null);
    setForm({ nome: '', description: '', video_url: '', manual_url: '', status: 'ativo' });
    setFormDirty(false);
    setFormOpen(true);
  };

  const openEdit = (eq: Equipamento) => {
    setEditing(eq);
    setForm({
      nome: eq.nome || '',
      description: eq.description || '',
      video_url: eq.video_url || '',
      manual_url: eq.manual_url || '',
      status: eq.status || 'ativo',
    });
    setFormDirty(false);
    setFormOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        nome: form.nome.trim(),
        description: form.description.trim() || null,
        video_url: form.video_url.trim() || null,
        manual_url: form.manual_url.trim() || null,
        status: form.status || 'ativo',
      };
      if (editing) {
        return apiJson<Equipamento>(`/equipments/${editing.id}`, { method: 'PUT', body: payload });
      }
      return apiJson<Equipamento>('/equipments', { method: 'POST', body: payload });
    },
    onSuccess: () => {
      toast.success(editing ? 'Equipamento atualizado.' : 'Equipamento registrado.');
      draft.clearDraft();
      setFormDirty(false);
      setFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ['equipments'] });
      if (selectedId) queryClient.invalidateQueries({ queryKey: ['equipment-dossier', selectedId] });
    },
    onError: (err) => toast.error(err),
  });

  const deleteMutation = useMutation({
    mutationFn: async (eq: Equipamento) => {
      const token = await requestStepUpToken({
        title: `Excluir ${eq.nome}`,
        message: 'Esta ação remove o equipamento do inventário. Confirme sua identidade.',
      });
      if (!token) throw new Error('Ação cancelada.');
      return apiJson(`/equipments/admin/${eq.id}`, { method: 'DELETE', stepUpToken: token });
    },
    onSuccess: () => {
      toast.success('Equipamento removido.');
      queryClient.invalidateQueries({ queryKey: ['equipments'] });
      navigate('/equipamentos');
    },
    onError: (err) => {
      if (err instanceof Error && err.message === 'Ação cancelada.') return;
      toast.error(err);
    },
  });

  const items = React.useMemo(() => {
    const raw = data?.items || [];
    if (statusFilter === 'todos') return raw;
    return raw.filter((eq) => (statusFilter === 'ativo' ? isEquipActive(eq) : !isEquipActive(eq)));
  }, [data?.items, statusFilter]);

  const total = data?.total || 0;
  const thumb = youtubeThumbUrl(form.video_url);

  return (
    <div>
      <PageHeader
        eyebrow="Laboratório"
        title="Equipamentos"
        description={
          isGuest
            ? 'Consulte os equipamentos, POPs vinculados e agende horários de uso.'
            : 'Inventário de ativos, vídeos de treinamento, POPs, processos vinculados e agenda.'
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/agenda?aba=minhas')}>
              <Calendar className="h-4 w-4" />
              Minhas reservas
            </Button>
            {!isGuest && (
              <Button variant="primary" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Novo equipamento
              </Button>
            )}
          </>
        }
      />

      {/* Toolbar de busca + filtro de status (novo!) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <p className="text-[0.84375rem] font-medium text-fg-secondary tabular">
          {total} {total === 1 ? 'equipamento encontrado' : 'equipamentos encontrados'}
        </p>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <SearchInput
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            onClear={() => {
              setSearch('');
              setPage(0);
            }}
            placeholder="Buscar equipamento…"
            className="sm:w-72"
          />
          <Select
            aria-label="Filtrar por status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="sm:w-44"
          >
            <option value="todos">Todos os status</option>
            <option value="ativo">Apenas ativos</option>
            <option value="indisponivel">Manutenção / Inativos</option>
          </Select>
        </div>
      </div>

      {/* Tabela 100% alinhada (5 colunas reais + fallback mobile!) */}
      <AdaptiveTable
        data={items}
        rowKey={(eq) => eq.id}
        loading={isLoading}
        error={error}
        onRetry={() => refetch()}
        onRowClick={(eq) => navigate(`/equipamentos/${eq.id}`)}
        columns={[
          {
            key: 'nome',
            header: 'Equipamento',
            render: (eq) => (
              <div className="min-w-0 max-w-[36ch]">
                <p className="font-semibold text-fg truncate">{eq.nome}</p>
                {eq.description && (
                  <p className="text-[0.78125rem] text-fg-muted truncate mt-0.5">{eq.description}</p>
                )}
              </div>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (eq) => (
              <Badge tone={isEquipActive(eq) ? 'success' : 'warning'}>{eq.status || 'ativo'}</Badge>
            ),
          },
          {
            key: 'video',
            header: 'Treinamento',
            className: 'hidden lg:table-cell',
            render: (eq) =>
              isSafeHttpUrl(eq.video_url) ? (
                <a
                  href={eq.video_url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-fg underline underline-offset-3"
                >
                  <Play className="h-3.5 w-3.5" />
                  Vídeo
                </a>
              ) : (
                <span className="text-[0.8125rem] text-fg-muted">Sem vídeo</span>
              ),
          },
          {
            key: 'manual',
            header: 'POP',
            className: 'hidden lg:table-cell',
            render: (eq) =>
              isSafeHttpUrl(eq.manual_url) ? (
                <a
                  href={eq.manual_url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-fg underline underline-offset-3"
                >
                  <FileText className="h-3.5 w-3.5" />
                  POP externo
                </a>
              ) : (
                <span className="text-[0.8125rem] text-fg-muted">Nos vínculos</span>
              ),
          },
          {
            key: 'acoes',
            header: 'Ações',
            align: 'right',
            render: (eq) => (
              <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!isEquipActive(eq)}
                  onClick={() => navigate(`/agenda/${eq.id}`)}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Agendar
                </Button>
                {!isGuest && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Mais ações para ${eq.nome}`}>
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => navigate(`/equipamentos/${eq.id}`)}>
                        <FileText className="h-4 w-4" />
                        Ver dossiê
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => openEdit(eq)}>
                        <Pencil className="h-4 w-4" />
                        Editar equipamento
                      </DropdownMenuItem>
                      {isAdmin && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            danger
                            onSelect={async () => {
                              const ok = await confirm({
                                title: 'Excluir equipamento?',
                                message: `Remover "${eq.nome}" do inventário do laboratório?`,
                                confirmText: 'Excluir',
                                danger: true,
                              });
                              if (ok) deleteMutation.mutate(eq);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                            Excluir
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            ),
          },
        ]}
        renderMobileCard={(eq) => (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-fg">{eq.nome}</p>
                {eq.description && (
                  <p className="text-[0.8125rem] text-fg-muted line-clamp-2 mt-0.5">{eq.description}</p>
                )}
              </div>
              <Badge tone={isEquipActive(eq) ? 'success' : 'warning'}>{eq.status || 'ativo'}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
              <Button
                variant="primary"
                size="sm"
                disabled={!isEquipActive(eq)}
                onClick={() => navigate(`/agenda/${eq.id}`)}
              >
                <Calendar className="h-3.5 w-3.5" />
                Agendar
              </Button>
              <Button variant="secondary" size="sm" onClick={() => navigate(`/equipamentos/${eq.id}`)}>
                Detalhes
              </Button>
              {!isGuest && (
                <Button variant="ghost" size="sm" onClick={() => openEdit(eq)}>
                  Editar
                </Button>
              )}
            </div>
          </div>
        )}
        empty={
          <EmptyState
            title="Nenhum equipamento encontrado"
            description={
              search
                ? 'Tente outro termo ou limpe o filtro de status.'
                : 'Cadastre o primeiro equipamento do laboratório.'
            }
            action={
              !isGuest && !search ? (
                <Button variant="primary" size="sm" onClick={openCreate}>
                  Novo equipamento
                </Button>
              ) : undefined
            }
          />
        }
      />

      {/* Paginação */}
      {total > pageSize && (
        <div className="mt-4 flex items-center justify-between font-mono text-[0.78125rem] text-fg-muted">
          <span>
            {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} de {total}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              Anterior
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={(page + 1) * pageSize >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </Button>
          </div>
        </div>
      )}

      {/* Slide-Over Drawer: Dossiê do Equipamento */}
      <Drawer
        open={Boolean(selectedId)}
        onOpenChange={(open) => {
          if (!open) navigate('/equipamentos');
        }}
        eyebrow="equipamento"
        title={dossierQuery.data?.eq.nome || 'Carregando…'}
        headerActions={
          dossierQuery.data?.eq && !isGuest ? (
            <Button variant="secondary" size="sm" onClick={() => openEdit(dossierQuery.data.eq)}>
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </Button>
          ) : undefined
        }
        footer={
          dossierQuery.data?.eq && (
            <>
              <Button variant="secondary" onClick={() => navigate('/equipamentos')}>
                Fechar
              </Button>
              <Button
                variant="primary"
                disabled={!isEquipActive(dossierQuery.data.eq)}
                onClick={() => navigate(`/agenda/${dossierQuery.data.eq.id}`)}
              >
                <Calendar className="h-4 w-4" />
                Agendar uso
              </Button>
            </>
          )
        }
      >
        {dossierQuery.isLoading ? (
          <p className="text-[0.875rem] text-fg-muted py-6">Carregando detalhes e vínculos…</p>
        ) : dossierQuery.error || !dossierQuery.data ? (
          <NoteBox tone="danger">Não foi possível carregar o dossiê deste equipamento.</NoteBox>
        ) : (
          (() => {
            const { eq, vinculos } = dossierQuery.data;
            const embed = youtubeEmbedUrl(eq.video_url);
            return (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <Badge tone={isEquipActive(eq) ? 'success' : 'warning'}>{eq.status || 'ativo'}</Badge>
                </div>

                {embed && (
                  <iframe
                    src={embed}
                    title={`Vídeo de treinamento: ${eq.nome}`}
                    allowFullScreen
                    className="w-full aspect-video rounded-xl border border-border bg-subtle"
                  />
                )}

                <dl className="divide-y divide-border-soft border-y border-border-soft text-[0.875rem]">
                  <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 py-3">
                    <dt className="font-medium text-fg-muted">Descrição</dt>
                    <dd className="text-fg whitespace-pre-wrap">
                      {eq.description || <span className="text-fg-muted">Sem descrição registrada.</span>}
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 py-3">
                    <dt className="font-medium text-fg-muted">Treinamento</dt>
                    <dd>
                      {embed ? (
                        <span className="text-fg-secondary">Vídeo incorporado acima.</span>
                      ) : isSafeHttpUrl(eq.video_url) ? (
                        <a
                          href={eq.video_url!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-fg underline underline-offset-3"
                        >
                          Abrir vídeo externo <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <span className="text-fg-muted">Nenhum vídeo cadastrado.</span>
                      )}
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 py-3">
                    <dt className="font-medium text-fg-muted">POPs vinculados</dt>
                    <dd className="space-y-1.5">
                      {vinculos.pops.map((p) => (
                        <button
                          key={p.codigo}
                          type="button"
                          onClick={() => navigate(`/pops/${encodeURIComponent(p.codigo)}`)}
                          className="block text-left font-medium text-fg underline underline-offset-3 hover:text-signal-text cursor-pointer"
                        >
                          <span className="font-mono text-[0.8125rem]">{p.codigo}</span> · {p.titulo}
                        </button>
                      ))}
                      {isSafeHttpUrl(eq.manual_url) && (
                        <a
                          href={eq.manual_url!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-fg underline underline-offset-3"
                        >
                          Abrir link externo do POP <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {vinculos.pops.length === 0 && !isSafeHttpUrl(eq.manual_url) && (
                        <span className="text-fg-muted">Nenhum POP vinculado.</span>
                      )}
                    </dd>
                  </div>
                  {!isGuest && (
                    <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 py-3">
                      <dt className="font-medium text-fg-muted">Processos P&amp;D</dt>
                      <dd className="space-y-1.5">
                        {vinculos.processos.length === 0 ? (
                          <span className="text-fg-muted">Nenhum processo usa este equipamento.</span>
                        ) : (
                          vinculos.processos.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => navigate(`/processos/${p.id}`)}
                              className="block text-left font-medium text-fg underline underline-offset-3 hover:text-signal-text cursor-pointer"
                            >
                              {p.nome_processo}{' '}
                              <span className="font-normal text-fg-muted">· {(p.status || 'rascunho').replace('_', ' ')}</span>
                            </button>
                          ))
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            );
          })()
        )}
      </Drawer>

      {/* Modal Criar / Editar Equipamento (unificado com preview YouTube e detecção de duplicidade) */}
      <Modal
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? `Editar: ${editing.nome}` : 'Novo equipamento'}
        size="md"
        dirty={formDirty}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={saveMutation.isPending}
              onClick={() => {
                if (!form.nome.trim()) {
                  toast.warning('Informe o nome do equipamento.');
                  return;
                }
                saveMutation.mutate();
              }}
            >
              {editing ? 'Salvar alterações' : 'Salvar equipamento'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {!editing && draft.savedDraft && (
            <NoteBox tone="info" className="flex flex-wrap items-center justify-between gap-2">
              <span>Há um rascunho não enviado deste formulário.</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setForm(draft.savedDraft!.data);
                    setFormDirty(true);
                    draft.dismissOffer();
                  }}
                >
                  Restaurar
                </Button>
                <Button size="sm" variant="ghost" onClick={draft.clearDraft}>
                  Descartar
                </Button>
              </div>
            </NoteBox>
          )}

          <Field label="Nome do equipamento" htmlFor="eq-nome" required>
            <Input
              id="eq-nome"
              value={form.nome}
              onChange={(e) => {
                setForm((f) => ({ ...f, nome: e.target.value }));
                setFormDirty(true);
              }}
              placeholder="Ex.: Microscópio Eletrônico de Varredura"
              required
            />
            {!editing && similarQuery.data && similarQuery.data.length > 0 && (
              <NoteBox tone="warn" className="mt-1">
                Parecidos já cadastrados:{' '}
                <strong>{similarQuery.data.map((e) => e.nome).join(', ')}</strong>. Confira se não é o mesmo.
              </NoteBox>
            )}
          </Field>

          <Field label="Status" htmlFor="eq-status">
            <Select
              id="eq-status"
              value={form.status}
              onChange={(e) => {
                setForm((f) => ({ ...f, status: e.target.value }));
                setFormDirty(true);
              }}
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Descrição" htmlFor="eq-desc">
            <Textarea
              id="eq-desc"
              value={form.description}
              onChange={(e) => {
                setForm((f) => ({ ...f, description: e.target.value }));
                setFormDirty(true);
              }}
              placeholder="Especificações, localização, observações de uso…"
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label="Vídeo de treinamento (YouTube)"
              htmlFor="eq-video"
              help={
                !form.video_url.trim()
                  ? 'Cole qualquer link do YouTube.'
                  : thumb
                  ? (
                      <span className="inline-flex items-center gap-2 text-success">
                        <img src={thumb} alt="" width={40} height={30} className="rounded border border-border" />
                        YouTube reconhecido
                      </span>
                    )
                  : 'Não parece um link do YouTube (será aberto como link externo).'
              }
            >
              <Input
                id="eq-video"
                type="url"
                value={form.video_url}
                onChange={(e) => {
                  setForm((f) => ({ ...f, video_url: e.target.value }));
                  setFormDirty(true);
                }}
                placeholder="https://youtube.com/…"
              />
            </Field>

            <Field label="POP do equipamento (URL)" htmlFor="eq-manual">
              <Input
                id="eq-manual"
                type="url"
                value={form.manual_url}
                onChange={(e) => {
                  setForm((f) => ({ ...f, manual_url: e.target.value }));
                  setFormDirty(true);
                }}
                placeholder="https://…"
              />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
