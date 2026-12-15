import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  FileText,
  History,
  MoreHorizontal,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiDownload, apiJson, apiJsonWithTotal, requestStepUpToken } from '@/lib/api';
import type { Equipamento, PopItem } from '@/types/api';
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
import { compressImage, formatDate } from '@/lib/format';

interface PopParsedDesc {
  versao?: string;
  responsavel?: string;
  data_emissao?: string;
  objetivo?: string;
  escopo?: string;
  responsabilidades?: string;
  materiais?: string;
  procedimento?: string;
  qualidade?: string;
  seguranca?: string;
  manutencao?: string;
  referencias?: string;
  anexo_url?: string;
  anexo_nome?: string;
}

type PopSectionKey =
  | 'objetivo'
  | 'escopo'
  | 'responsabilidades'
  | 'materiais'
  | 'procedimento'
  | 'qualidade'
  | 'seguranca'
  | 'manutencao'
  | 'referencias';

const SECTIONS: Array<{ key: PopSectionKey; num: string; label: string }> = [
  { key: 'objetivo', num: '1', label: 'Objetivo' },
  { key: 'escopo', num: '2', label: 'Escopo / Aplicação' },
  { key: 'responsabilidades', num: '3', label: 'Responsabilidades' },
  { key: 'materiais', num: '4', label: 'Materiais e Equipamentos' },
  { key: 'procedimento', num: '5', label: 'Procedimento Operacional' },
  { key: 'qualidade', num: '6', label: 'Controle de Qualidade' },
  { key: 'seguranca', num: '7', label: 'Segurança e EPIs' },
  { key: 'manutencao', num: '8', label: 'Manutenção e Limpeza' },
  { key: 'referencias', num: '9', label: 'Referências' },
];

function parsePopDesc(raw?: string | null): PopParsedDesc {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : { procedimento: raw };
  } catch {
    return { procedimento: raw };
  }
}

export function PopsPage() {
  const navigate = useNavigate();
  const { codigo: routeCodigo } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { isAdmin } = useAuth();

  const [search, setSearch] = React.useState('');
  const [equipFilter, setEquipFilter] = React.useState('');
  const [page, setPage] = React.useState(0);
  const pageSize = 20;

  // Editor 3-abas
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PopItem | null>(null);
  const [editorTab, setEditorTab] = React.useState('cabecalho');
  const [aiBusy, setAiBusy] = React.useState(false);
  const [formDirty, setFormDirty] = React.useState(false);
  const [form, setForm] = React.useState({
    codigo: '',
    titulo: '',
    equipamento_id: '',
    status: 'ativo',
    responsavel: '',
    versao: '1.0',
    imagem_url: '',
    anexo_url: '',
    anexo_nome: '',
    mudancas: '',
    tipo_revisao: 'menor' as 'menor' | 'maior',
    objetivo: '',
    escopo: '',
    responsabilidades: '',
    materiais: '',
    procedimento: '',
    qualidade: '',
    seguranca: '',
    manutencao: '',
    referencias: '',
  });

  // Visualizar revisão anterior
  const [selectedRevision, setSelectedRevision] = React.useState<{
    versao: string;
    mudancas: string;
    autor_nome: string;
    criado_em: string;
    titulo: string;
    descricao: string;
  } | null>(null);

  React.useEffect(() => {
    if (searchParams.get('novo') === '1') {
      openCreate();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const popsQuery = useQuery({
    queryKey: ['pops', search, equipFilter, page],
    queryFn: () => {
      const p = new URLSearchParams({ skip: String(page * pageSize), limit: String(pageSize) });
      if (search.trim()) p.set('q', search.trim());
      if (equipFilter) p.set('equipamento_id', equipFilter);
      return apiJsonWithTotal<PopItem[]>(`/pops/?${p.toString()}`);
    },
  });

  const equipmentsQuery = useQuery({
    queryKey: ['equipments-select-pops'],
    queryFn: () => apiJson<Equipamento[]>('/equipments/?limit=500'),
    staleTime: 60_000,
  });

  const detailQuery = useQuery({
    queryKey: ['pop-detail', routeCodigo],
    queryFn: async () => {
      const [pop, revisoes] = await Promise.all([
        apiJson<PopItem>(`/pops/${encodeURIComponent(routeCodigo!)}`),
        apiJson<Array<{ id: number; versao: string; mudancas: string; autor_nome: string; criado_em: string }>>(
          `/pops/${encodeURIComponent(routeCodigo!)}/revisoes`
        ).catch(() => []),
      ]);
      return { pop, revisoes };
    },
    enabled: Boolean(routeCodigo),
  });

  const openCreate = () => {
    setEditing(null);
    setEditorTab('cabecalho');
    setFormDirty(false);
    setForm({
      codigo: '',
      titulo: '',
      equipamento_id: '',
      status: 'ativo',
      responsavel: '',
      versao: '1.0',
      imagem_url: '',
      anexo_url: '',
      anexo_nome: '',
      mudancas: '',
      tipo_revisao: 'menor',
      objetivo: '',
      escopo: '',
      responsabilidades: '',
      materiais: '',
      procedimento: '',
      qualidade: '',
      seguranca: '',
      manutencao: '',
      referencias: '',
    });
    setEditorOpen(true);
  };

  const openEdit = (pop: PopItem) => {
    const d = parsePopDesc(pop.descricao);
    setEditing(pop);
    setEditorTab('cabecalho');
    setFormDirty(false);
    setForm({
      codigo: pop.codigo,
      titulo: pop.titulo,
      equipamento_id: pop.equipamento_id ? String(pop.equipamento_id) : '',
      status: pop.status || 'ativo',
      responsavel: d.responsavel || '',
      versao: d.versao || '1.0',
      imagem_url: pop.imagem_url || '',
      anexo_url: d.anexo_url || '',
      anexo_nome: d.anexo_nome || '',
      mudancas: '',
      tipo_revisao: 'menor',
      objetivo: d.objetivo || '',
      escopo: d.escopo || '',
      responsabilidades: d.responsabilidades || '',
      materiais: d.materiais || '',
      procedimento: d.procedimento || '',
      qualidade: d.qualidade || '',
      seguranca: d.seguranca || '',
      manutencao: d.manutencao || '',
      referencias: d.referencias || '',
    });
    setEditorOpen(true);
  };

  const savePop = useMutation({
    mutationFn: async () => {
      if (!form.codigo.trim() || !form.titulo.trim()) throw new Error('Informe o código e o título do POP.');
      if (editing && !form.mudancas.trim()) throw new Error('Descreva o que foi alterado nesta revisão (aba 3).');
      const descObj: PopParsedDesc = {
        versao: form.versao,
        responsavel: form.responsavel,
        objetivo: form.objetivo,
        escopo: form.escopo,
        responsabilidades: form.responsabilidades,
        materiais: form.materiais,
        procedimento: form.procedimento,
        qualidade: form.qualidade,
        seguranca: form.seguranca,
        manutencao: form.manutencao,
        referencias: form.referencias,
        anexo_url: form.anexo_url || undefined,
        anexo_nome: form.anexo_nome || undefined,
      };
      const basePayload = {
        titulo: form.titulo.trim(),
        descricao: JSON.stringify(descObj),
        status: form.status,
        imagem_url: form.imagem_url || null,
        equipamento_id: form.equipamento_id ? Number(form.equipamento_id) : null,
      };
      if (editing) {
        return apiJson<PopItem>(`/pops/${encodeURIComponent(editing.codigo)}`, {
          method: 'PUT',
          body: {
            ...basePayload,
            mudancas: form.mudancas.trim(),
            tipo_revisao: form.tipo_revisao,
          },
        });
      }
      return apiJson<PopItem>('/pops', {
        method: 'POST',
        body: { codigo: form.codigo.trim(), ...basePayload },
      });
    },
    onSuccess: (saved) => {
      toast.success(editing ? 'Nova revisão do POP publicada.' : 'POP criado com sucesso.');
      setFormDirty(false);
      setEditorOpen(false);
      queryClient.invalidateQueries({ queryKey: ['pops'] });
      if (routeCodigo) queryClient.invalidateQueries({ queryKey: ['pop-detail', saved.codigo] });
    },
    onError: (err) => toast.error(err),
  });

  const deletePop = useMutation({
    mutationFn: async (pop: PopItem) => {
      const token = await requestStepUpToken({
        title: `Excluir ${pop.codigo}`,
        message: 'Confirme sua identidade para remover este POP.',
      });
      if (!token) throw new Error('Ação cancelada.');
      return apiJson(`/pops/admin/${encodeURIComponent(pop.codigo)}`, { method: 'DELETE', stepUpToken: token });
    },
    onSuccess: () => {
      toast.success('POP removido.');
      navigate('/pops');
      queryClient.invalidateQueries({ queryKey: ['pops'] });
    },
    onError: (err) => {
      if (err instanceof Error && err.message === 'Ação cancelada.') return;
      toast.error(err);
    },
  });

  const generateWithAI = async (file: File) => {
    setAiBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiJson<Partial<PopParsedDesc>>('/pops/ai/gerar-pop', { method: 'POST', body: fd });
      setForm((f) => ({
        ...f,
        objetivo: res.objetivo || f.objetivo,
        escopo: res.escopo || f.escopo,
        responsabilidades: res.responsabilidades || f.responsabilidades,
        materiais: res.materiais || f.materiais,
        procedimento: res.procedimento || f.procedimento,
        qualidade: res.qualidade || f.qualidade,
        seguranca: res.seguranca || f.seguranca,
        manutencao: res.manutencao || f.manutencao,
        referencias: res.referencias || f.referencias,
      }));
      setFormDirty(true);
      setEditorTab('procedimento');
      toast.success('Rascunho gerado por IA a partir do manual PDF! Revise antes de salvar.');
    } catch (err) {
      toast.error(err);
    } finally {
      setAiBusy(false);
    }
  };

  const total = popsQuery.data?.total || 0;
  const items = popsQuery.data?.items || [];

  const activeDoc = selectedRevision
    ? {
        codigo: routeCodigo || '',
        titulo: selectedRevision.titulo,
        parsed: parsePopDesc(selectedRevision.descricao),
        versao: selectedRevision.versao,
        imagem_url: detailQuery.data?.pop.imagem_url,
        equipamento_nome: detailQuery.data?.pop.equipamento_nome,
        isOld: true,
      }
    : detailQuery.data?.pop
    ? {
        codigo: detailQuery.data.pop.codigo,
        titulo: detailQuery.data.pop.titulo,
        parsed: parsePopDesc(detailQuery.data.pop.descricao),
        versao: parsePopDesc(detailQuery.data.pop.descricao).versao || '1.0',
        imagem_url: detailQuery.data.pop.imagem_url,
        equipamento_nome: detailQuery.data.pop.equipamento_nome,
        isOld: false,
      }
    : null;

  return (
    <div>
      <PageHeader
        eyebrow="Laboratório"
        title="POPs"
        description="Procedimentos Operacionais Padrão com histórico de revisões, exportação em Word e geração assistida por IA."
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Novo POP
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <p className="text-[0.84375rem] font-medium text-fg-secondary tabular">
          {total} {total === 1 ? 'POP encontrado' : 'POPs encontrados'}
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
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
            placeholder="Buscar código ou título…"
            className="sm:w-64"
          />
          <Select
            aria-label="Filtrar por equipamento"
            value={equipFilter}
            onChange={(e) => {
              setEquipFilter(e.target.value);
              setPage(0);
            }}
            className="sm:w-52"
          >
            <option value="">Todos equipamentos</option>
            {(equipmentsQuery.data || []).map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.nome}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* CORRIGIDO: 6 <th> exatamente alinhados com 6 <td> (incluindo Versão!) */}
      <AdaptiveTable
        data={items}
        rowKey={(p) => p.codigo}
        loading={popsQuery.isLoading}
        error={popsQuery.error}
        onRetry={() => popsQuery.refetch()}
        onRowClick={(p) => {
          setSelectedRevision(null);
          navigate(`/pops/${encodeURIComponent(p.codigo)}`);
        }}
        columns={[
          {
            key: 'codigo',
            header: 'Código',
            render: (p) => <span className="font-mono font-semibold text-fg">{p.codigo}</span>,
          },
          {
            key: 'titulo',
            header: 'Título',
            render: (p) => <span className="font-medium text-fg">{p.titulo}</span>,
          },
          {
            key: 'equip',
            header: 'Equipamento',
            className: 'hidden lg:table-cell',
            render: (p) => <span className="text-fg-secondary">{p.equipamento_nome || 'Geral'}</span>,
          },
          {
            key: 'versao',
            header: 'Versão',
            render: (p) => <span className="font-mono text-[0.8125rem] text-fg-muted">v{parsePopDesc(p.descricao).versao || '1.0'}</span>,
          },
          {
            key: 'status',
            header: 'Status',
            render: (p) => <Badge tone={p.status === 'ativo' ? 'success' : 'warning'}>{p.status}</Badge>,
          },
          {
            key: 'acoes',
            header: 'Ações',
            align: 'right',
            render: (p) => (
              <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => apiDownload(`/pops/${encodeURIComponent(p.codigo)}/export-docx`, `${p.codigo}.docx`).catch(toast.error)}
                >
                  <Download className="h-3.5 w-3.5" />
                  .docx
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`Ações para ${p.codigo}`}>
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onSelect={() => navigate(`/pops/${encodeURIComponent(p.codigo)}`)}>
                      <FileText className="h-4 w-4" />
                      Ler documento
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => openEdit(p)}>
                      <Pencil className="h-4 w-4" />
                      Editar / Nova revisão
                    </DropdownMenuItem>
                    {isAdmin && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          danger
                          onSelect={async () => {
                            const ok = await confirm({
                              title: `Excluir ${p.codigo}?`,
                              message: `Remover "${p.titulo}" permanentemente?`,
                              confirmText: 'Excluir',
                              danger: true,
                            });
                            if (ok) deletePop.mutate(p);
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
        renderMobileCard={(p) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[0.78125rem] text-fg-muted">
                  {p.codigo} · v{parsePopDesc(p.descricao).versao || '1.0'}
                </span>
                <p className="font-semibold text-fg">{p.titulo}</p>
              </div>
              <Badge tone={p.status === 'ativo' ? 'success' : 'warning'}>{p.status}</Badge>
            </div>
            <p className="text-[0.8125rem] text-fg-muted">{p.equipamento_nome || 'Geral'}</p>
          </div>
        )}
        empty={
          <EmptyState
            title="Nenhum POP cadastrado"
            description="Crie um procedimento manualmente ou gere o primeiro rascunho a partir de um manual PDF com IA."
          />
        }
      />

      {total > pageSize && (
        <div className="mt-4 flex items-center justify-between font-mono text-[0.78125rem] text-fg-muted">
          <span>
            {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} de {total}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              Anterior
            </Button>
            <Button variant="secondary" size="sm" disabled={(page + 1) * pageSize >= total} onClick={() => setPage((p) => p + 1)}>
              Próxima
            </Button>
          </div>
        </div>
      )}

      {/* Leitor Editorial de POP (Bancada 2.0 em Geist, sem Arial 11pt justify + botão Editar direto!) */}
      <Drawer
        open={Boolean(routeCodigo)}
        onOpenChange={(o) => {
          if (!o) {
            setSelectedRevision(null);
            navigate('/pops');
          }
        }}
        eyebrow={activeDoc ? `${activeDoc.codigo} · v${activeDoc.versao}` : 'POP'}
        title={activeDoc?.titulo || 'Carregando POP…'}
        size="xl"
        headerActions={
          detailQuery.data?.pop && (
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  apiDownload(`/pops/${encodeURIComponent(detailQuery.data.pop.codigo)}/export-docx`, `${detailQuery.data.pop.codigo}.docx`).catch(
                    toast.error
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                .docx
              </Button>
              <Button variant="primary" size="sm" onClick={() => openEdit(detailQuery.data.pop)}>
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </Button>
            </div>
          )
        }
      >
        {detailQuery.isLoading || !activeDoc ? (
          <p className="text-fg-muted py-6">Carregando documento…</p>
        ) : (
          <Tabs defaultValue="documento" className="space-y-5">
            <TabsList>
              <TabsTrigger value="documento">Documento</TabsTrigger>
              <TabsTrigger value="revisoes" count={detailQuery.data?.revisoes.length}>
                <History className="h-3.5 w-3.5" />
                Histórico de revisões
              </TabsTrigger>
            </TabsList>

            <TabsContent value="documento" className="space-y-6">
              {activeDoc.isOld && (
                <NoteBox tone="warn" className="flex items-center justify-between gap-2">
                  <span>Visualizando versão histórica <strong>v{activeDoc.versao}</strong>.</span>
                  <Button variant="secondary" size="sm" onClick={() => setSelectedRevision(null)}>
                    Voltar à versão atual
                  </Button>
                </NoteBox>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border border-border-soft bg-inset p-4 text-[0.84375rem]">
                <div>
                  <span className="text-[0.75rem] text-fg-muted block">Equipamento</span>
                  <strong className="text-fg">{activeDoc.equipamento_nome || 'Geral'}</strong>
                </div>
                <div>
                  <span className="text-[0.75rem] text-fg-muted block">Versão</span>
                  <strong className="font-mono text-fg">v{activeDoc.versao}</strong>
                </div>
                <div>
                  <span className="text-[0.75rem] text-fg-muted block">Responsável</span>
                  <strong className="text-fg">{activeDoc.parsed.responsavel || '—'}</strong>
                </div>
              </div>

              {activeDoc.imagem_url && (
                <img
                  src={activeDoc.imagem_url}
                  alt={`Ilustração do ${activeDoc.codigo}`}
                  className="max-h-72 rounded-xl border border-border object-contain bg-inset mx-auto"
                />
              )}

              <article className="space-y-5 leading-relaxed text-[0.90625rem]">
                {SECTIONS.map((sec) => {
                  const val = activeDoc.parsed[sec.key];
                  if (!val) return null;
                  return (
                    <section key={sec.key} className="space-y-1.5 border-t border-border-soft pt-4 first:border-t-0 first:pt-0">
                      <h3 className="text-[0.9375rem] font-semibold text-fg">
                        <span className="font-mono text-fg-muted mr-2">{sec.num}.</span>
                        {sec.label}
                      </h3>
                      <p className="text-fg-secondary whitespace-pre-wrap text-left">{String(val)}</p>
                    </section>
                  );
                })}
              </article>

              {activeDoc.parsed.anexo_url && (
                <NoteBox tone="info">
                  Anexo vinculado:{' '}
                  <a href={activeDoc.parsed.anexo_url} target="_blank" rel="noopener noreferrer" className="font-medium underline">
                    {activeDoc.parsed.anexo_nome || 'Abrir anexo'}
                  </a>
                </NoteBox>
              )}
            </TabsContent>

            <TabsContent value="revisoes" className="space-y-2.5">
              {(detailQuery.data?.revisoes || []).length === 0 ? (
                <EmptyState title="Primeira versão" description="Nenhuma revisão anterior registrada." />
              ) : (
                <div className="divide-y divide-border-soft border-y border-border-soft">
                  {(detailQuery.data?.revisoes || []).map((rev) => (
                    <div key={rev.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="font-mono text-[0.84375rem] font-semibold text-fg">v{rev.versao}</p>
                        <p className="text-[0.84375rem] text-fg-secondary">{rev.mudancas}</p>
                        <p className="text-[0.75rem] text-fg-muted">
                          {rev.autor_nome} · {formatDate(rev.criado_em, true)}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          try {
                            const full = await apiJson<NonNullable<typeof selectedRevision>>(
                              `/pops/${encodeURIComponent(routeCodigo!)}/revisoes/${rev.id}`
                            );
                            setSelectedRevision(full);
                          } catch (err) {
                            toast.error(err);
                          }
                        }}
                      >
                        Abrir versão
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </Drawer>

      {/* Modal Editor 3-Abas (substitui o modal monolítico de 17 campos!) */}
      <Modal
        open={editorOpen}
        onOpenChange={setEditorOpen}
        title={editing ? `Editar ${editing.codigo}` : 'Novo POP'}
        size="xl"
        dirty={formDirty}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditorOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={savePop.isPending} onClick={() => savePop.mutate()}>
              {editing ? 'Publicar revisão' : 'Salvar POP'}
            </Button>
          </>
        }
      >
        <Tabs value={editorTab} onValueChange={setEditorTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="cabecalho">1. Cabeçalho &amp; IA</TabsTrigger>
            <TabsTrigger value="procedimento">2. Conteúdo (9 seções)</TabsTrigger>
            <TabsTrigger value="anexos">3. Anexos &amp; Revisão</TabsTrigger>
          </TabsList>

          <TabsContent value="cabecalho" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Código do POP" required>
                <Input
                  value={form.codigo}
                  disabled={Boolean(editing)}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, codigo: e.target.value }));
                    setFormDirty(true);
                  }}
                  placeholder="POP-EQ-001"
                  className="font-mono"
                />
              </Field>
              <Field label="Equipamento vinculado">
                <Select
                  value={form.equipamento_id}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, equipamento_id: e.target.value }));
                    setFormDirty(true);
                  }}
                >
                  <option value="">Geral (sem equipamento específico)</option>
                  {(equipmentsQuery.data || []).map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.nome}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Título do procedimento" required className="sm:col-span-2">
                <Input
                  value={form.titulo}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, titulo: e.target.value }));
                    setFormDirty(true);
                  }}
                  placeholder="Operação e limpeza do aplicador de filme"
                />
              </Field>
              <Field label="Responsável técnico">
                <Input
                  value={form.responsavel}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, responsavel: e.target.value }));
                    setFormDirty(true);
                  }}
                />
              </Field>
              <Field label="Status">
                <Select
                  value={form.status}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, status: e.target.value }));
                    setFormDirty(true);
                  }}
                >
                  <option value="ativo">Ativo</option>
                  <option value="rascunho">Rascunho</option>
                  <option value="obsoleto">Obsoleto</option>
                </Select>
              </Field>
            </div>

            <NoteBox tone="info" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-fg inline-flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-info" />
                  Gerar rascunho a partir do manual PDF (IA)
                </p>
                <p className="text-[0.8125rem] text-fg-secondary">
                  Envie um PDF até 15 MB para preencher automaticamente as 9 seções do POP.
                </p>
              </div>
              <label className="inline-flex items-center justify-center gap-2 h-9 px-3 rounded-lg border border-border-strong bg-surface text-[0.8125rem] font-medium text-fg hover:bg-hover cursor-pointer shrink-0">
                {aiBusy ? 'Gerando com IA…' : 'Selecionar manual PDF'}
                <input
                  type="file"
                  accept="application/pdf"
                  disabled={aiBusy}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) generateWithAI(f);
                  }}
                />
              </label>
            </NoteBox>
          </TabsContent>

          <TabsContent value="procedimento" className="space-y-4">
            {SECTIONS.map((sec) => (
              <Field key={sec.key} label={`${sec.num}. ${sec.label}`}>
                <Textarea
                  rows={sec.key === 'procedimento' ? 6 : 3}
                  value={String(form[sec.key] || '')}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, [sec.key]: e.target.value }));
                    setFormDirty(true);
                  }}
                />
              </Field>
            ))}
          </TabsContent>

          <TabsContent value="anexos" className="space-y-4">
            {editing && (
              <div className="rounded-xl border border-warning-border bg-warning-bg/50 p-4 space-y-3">
                <h4 className="font-semibold text-fg text-[0.875rem]">Controle de revisão (obrigatório ao editar)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Tipo de revisão">
                    <Select
                      value={form.tipo_revisao}
                      onChange={(e) => setForm((f) => ({ ...f, tipo_revisao: e.target.value as 'menor' | 'maior' }))}
                    >
                      <option value="menor">Menor (ex.: 1.0 → 1.1)</option>
                      <option value="maior">Maior (ex.: 1.0 → 2.0)</option>
                    </Select>
                  </Field>
                  <Field label="O que mudou?" required>
                    <Input
                      value={form.mudancas}
                      onChange={(e) => {
                        setForm((f) => ({ ...f, mudancas: e.target.value }));
                        setFormDirty(true);
                      }}
                      placeholder="Ex.: Atualização dos EPIs obrigatórios na seção 7"
                    />
                  </Field>
                </div>
              </div>
            )}

            <Field label="Imagem ilustrativa" help="PNG ou JPG até 10 MB.">
              {form.imagem_url && (
                <div className="flex items-center gap-3 mb-2">
                  <img src={form.imagem_url} alt="Prévia atual" className="h-16 w-16 rounded-lg object-cover border border-border" />
                  <Button variant="ghost" size="sm" onClick={() => setForm((f) => ({ ...f, imagem_url: '' }))}>
                    Remover imagem
                  </Button>
                </div>
              )}
              <Input
                type="file"
                accept="image/png,image/jpeg"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const fd = new FormData();
                  fd.append('file', await compressImage(f));
                  try {
                    const up = await apiJson<{ url: string }>('/upload-imagem', { method: 'POST', body: fd });
                    setForm((prev) => ({ ...prev, imagem_url: up.url }));
                    setFormDirty(true);
                    toast.success('Imagem enviada.');
                  } catch (err) {
                    toast.error(err);
                  }
                }}
              />
            </Field>

            <Field label="Documento anexo (opcional)">
              {form.anexo_url && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border-soft bg-inset px-3 py-2 text-[0.8125rem] mb-2">
                  <span className="truncate">{form.anexo_nome || form.anexo_url}</span>
                  <Button variant="ghost" size="sm" onClick={() => setForm((f) => ({ ...f, anexo_url: '', anexo_nome: '' }))}>
                    Remover
                  </Button>
                </div>
              )}
              <Input
                type="file"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const fd = new FormData();
                  fd.append('file', f);
                  try {
                    const up = await apiJson<{ url_arquivo: string; nome_original: string }>('/upload-anexo', {
                      method: 'POST',
                      body: fd,
                    });
                    setForm((prev) => ({ ...prev, anexo_url: up.url_arquivo, anexo_nome: up.nome_original }));
                    setFormDirty(true);
                    toast.success('Anexo enviado.');
                  } catch (err) {
                    toast.error(err);
                  }
                }}
              />
            </Field>
          </TabsContent>
        </Tabs>
      </Modal>
    </div>
  );
}
