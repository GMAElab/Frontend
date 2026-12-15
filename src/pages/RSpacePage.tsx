import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  ExternalLink,
  FolderPlus,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiDownload, apiJson } from '@/lib/api';
import type { PopItem, ProcessoItem } from '@/types/api';
import {
  AdaptiveTable,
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
import { formatDate } from '@/lib/format';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRec = Record<string, any>;

const TIPO_PT: Record<string, string> = {
  FOLDER: 'Pasta',
  NOTEBOOK: 'Caderno',
  DOCUMENT: 'Documento',
  PUBLISHED: 'Publicado',
  NEW: 'Rascunho',
  UNPUBLISHED: 'Despublicado',
  READ: 'Somente leitura',
  EDIT: 'Edição',
};

export function RSpacePage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();

  const [tab, setTab] = React.useState('caderno');
  const [docSearch, setDocSearch] = React.useState('');
  const [docPage, setDocPage] = React.useState(1);
  const [folderId, setFolderId] = React.useState<number | null>(null);
  const [invKind, setInvKind] = React.useState<'samples' | 'subsamples' | 'containers' | 'templates'>('samples');
  const [invPage, setInvPage] = React.useState(1);
  const [invSearch, setInvSearch] = React.useState('');
  const [fileMedia, setFileMedia] = React.useState<'image' | 'document' | 'av' | 'other'>('image');
  const [filesPage, setFilesPage] = React.useState(1);

  // Credenciais
  const [credOpen, setCredOpen] = React.useState(false);
  const [credForm, setCredForm] = React.useState({ api_key: '', base_url: '' });

  // Documento: visualizar / editar TODOS os campos (corrigido: não edita só fields[0]!)
  const [openDocId, setOpenDocId] = React.useState<number | null>(null);
  const [editingDoc, setEditingDoc] = React.useState(false);
  const [editDocTitle, setEditDocTitle] = React.useState('');
  const [editDocFields, setEditDocFields] = React.useState<Array<{ id?: number; nome: string; content: string }>>([]);

  // Novo documento (com Combobox de pasta — sem digitar ID numérico!)
  const [newDocOpen, setNewDocOpen] = React.useState(false);
  const [newDocForm, setNewDocForm] = React.useState({ name: '', tags: '', parent_folder_id: '', content: '' });

  // Nova pasta / caderno
  const [newFolderOpen, setNewFolderOpen] = React.useState(false);
  const [newFolderForm, setNewFolderForm] = React.useState({ name: '', notebook: false });

  // Enviar Processo ou POP do SGCI para o RSpace
  const [sendSgciOpen, setSendSgciOpen] = React.useState(false);
  const [sendKind, setSendKind] = React.useState<'processo' | 'pop'>('processo');
  const [sendItemId, setSendItemId] = React.useState('');
  const [sendFolderId, setSendFolderId] = React.useState('');

  // Novo modelo de formulário (linhas visuais — sem sintaxe pipe `|`!)
  const [newFormOpen, setNewFormOpen] = React.useState(false);
  const [newFormTitle, setNewFormTitle] = React.useState('');
  const [newFormFields, setNewFormFields] = React.useState<Array<{ name: string; type: string }>>([
    { name: 'Objetivo', type: 'Text' },
    { name: 'Observações', type: 'Text' },
  ]);

  // Nova amostra
  const [newSampleOpen, setNewSampleOpen] = React.useState(false);
  const [newSampleForm, setNewSampleForm] = React.useState({ name: '', description: '', tags: '' });

  // Compartilhar (com Combobox de item e grupo!)
  const [shareItemId, setShareItemId] = React.useState('');
  const [shareGroupId, setShareGroupId] = React.useState('');
  const [sharePerm, setSharePerm] = React.useState<'READ' | 'EDIT'>('READ');

  const configQuery = useQuery({
    queryKey: ['rspace-config'],
    queryFn: () => apiJson<AnyRec>('/rspace/config'),
  });

  const configured = Boolean(configQuery.data?.configured);

  const docsQuery = useQuery({
    queryKey: ['rspace-docs', docSearch, docPage],
    queryFn: () => {
      const p = new URLSearchParams({ page: String(docPage), limit: '20' });
      if (docSearch.trim()) p.set('q', docSearch.trim());
      return apiJson<{ total: number; documents: AnyRec[] }>(`/rspace/documents?${p.toString()}`);
    },
    enabled: configured,
  });

  const treeQuery = useQuery({
    queryKey: ['rspace-tree', folderId],
    queryFn: () => apiJson<{ records: AnyRec[] }>(`/rspace/folders/tree?limit=50${folderId ? `&folder_id=${folderId}` : ''}`),
    enabled: configured,
  });

  const docDetailQuery = useQuery({
    queryKey: ['rspace-doc-detail', openDocId],
    queryFn: () => apiJson<AnyRec>(`/rspace/documents/${openDocId}`),
    enabled: Boolean(openDocId && configured),
  });

  const filesQuery = useQuery({
    queryKey: ['rspace-files', fileMedia, filesPage],
    queryFn: () => apiJson<{ total: number; files: AnyRec[] }>(`/rspace/files?media_type=${fileMedia}&page=${filesPage}&limit=20`),
    enabled: configured && tab === 'galeria',
  });

  const formsQuery = useQuery({
    queryKey: ['rspace-forms'],
    queryFn: () => apiJson<{ total: number; forms: AnyRec[] }>('/rspace/forms?page=1&limit=30'),
    enabled: configured && tab === 'galeria',
  });

  const invQuery = useQuery({
    queryKey: ['rspace-inv', invKind, invSearch, invPage],
    queryFn: () => {
      const p = new URLSearchParams({ page: String(invPage), limit: '25' });
      if (invSearch.trim()) p.set('q', invSearch.trim());
      return apiJson<{ total: number; items: AnyRec[] }>(`/rspace/inventory/${invKind}?${p.toString()}`);
    },
    enabled: configured && tab === 'amostras',
  });

  const groupsQuery = useQuery({
    queryKey: ['rspace-groups'],
    queryFn: () => apiJson<AnyRec[]>('/rspace/groups'),
    enabled: configured && tab === 'compartilhar',
  });

  const sharesQuery = useQuery({
    queryKey: ['rspace-shares'],
    queryFn: () => apiJson<{ shares: AnyRec[] }>('/rspace/share?page=1&limit=25'),
    enabled: configured && tab === 'compartilhar',
  });

  const activityQuery = useQuery({
    queryKey: ['rspace-activity'],
    queryFn: () => apiJson<{ activities: AnyRec[] }>('/rspace/activity?page=1&limit=25'),
    enabled: configured && tab === 'compartilhar',
  });

  const sgciProcs = useQuery({
    queryKey: ['sgci-procs-rspace'],
    queryFn: () => apiJson<ProcessoItem[]>('/processes/?limit=200'),
    enabled: sendSgciOpen && sendKind === 'processo',
  });

  const sgciPops = useQuery({
    queryKey: ['sgci-pops-rspace'],
    queryFn: () => apiJson<PopItem[]>('/pops/?limit=200'),
    enabled: sendSgciOpen && sendKind === 'pop',
  });

  const folderOptions = React.useMemo(() => {
    const folders = (treeQuery.data?.records || []).filter((r) => r.tipo === 'FOLDER' || r.tipo === 'NOTEBOOK');
    return folders.map((f) => ({ value: String(f.id), label: f.nome, hint: TIPO_PT[f.tipo] || f.tipo }));
  }, [treeQuery.data]);

  const docOptions = React.useMemo(
    () => (docsQuery.data?.documents || []).map((d) => ({ value: String(d.id), label: d.titulo, hint: d.global_id })),
    [docsQuery.data]
  );

  const saveCreds = useMutation({
    mutationFn: () =>
      apiJson('/rspace/config', {
        method: 'PUT',
        body: { api_key: credForm.api_key.trim(), base_url: credForm.base_url.trim() || undefined },
      }),
    onSuccess: () => {
      toast.success('Conexão com o RSpace ativada!');
      setCredOpen(false);
      setCredForm({ api_key: '', base_url: '' });
      queryClient.invalidateQueries({ queryKey: ['rspace-config'] });
    },
    onError: (err) => toast.error(err),
  });

  const createDoc = useMutation({
    mutationFn: () =>
      apiJson('/rspace/documents', {
        method: 'POST',
        body: {
          name: newDocForm.name.trim(),
          tags: newDocForm.tags.split(',').map((s) => s.trim()).filter(Boolean),
          parent_folder_id: newDocForm.parent_folder_id ? Number(newDocForm.parent_folder_id) : undefined,
          fields: [{ content: newDocForm.content }],
        },
      }),
    onSuccess: () => {
      toast.success('Documento criado no RSpace.');
      setNewDocOpen(false);
      setNewDocForm({ name: '', tags: '', parent_folder_id: '', content: '' });
      queryClient.invalidateQueries({ queryKey: ['rspace-docs'] });
    },
    onError: (err) => toast.error(err),
  });

  const updateDoc = useMutation({
    mutationFn: () =>
      apiJson(`/rspace/documents/${openDocId}`, {
        method: 'PUT',
        body: {
          name: editDocTitle.trim(),
          fields: editDocFields.map((f) => ({ id: f.id, content: f.content })),
        },
      }),
    onSuccess: () => {
      toast.success('Documento atualizado.');
      setEditingDoc(false);
      queryClient.invalidateQueries({ queryKey: ['rspace-doc-detail', openDocId] });
      queryClient.invalidateQueries({ queryKey: ['rspace-docs'] });
    },
    onError: (err) => toast.error(err),
  });

  const sendToRSpace = useMutation({
    mutationFn: () => {
      if (!sendItemId) throw new Error('Selecione o registro a enviar.');
      const q = sendFolderId ? `?parent_folder_id=${sendFolderId}` : '';
      const path =
        sendKind === 'processo'
          ? `/rspace/documents/from-process/${sendItemId}${q}`
          : `/rspace/documents/from-pop/${encodeURIComponent(sendItemId)}${q}`;
      return apiJson(path, { method: 'POST' });
    },
    onSuccess: () => {
      toast.success('Enviado ao caderno eletrônico RSpace!');
      setSendSgciOpen(false);
      queryClient.invalidateQueries({ queryKey: ['rspace-docs'] });
    },
    onError: (err) => toast.error(err),
  });

  return (
    <div>
      <PageHeader
        eyebrow="Ciência & Pesquisa · Integração"
        title="RSpace ELN"
        description="Caderno eletrônico de laboratório, modelos de experimento, galeria de arquivos e inventário de amostras."
        actions={
          <>
            <Button variant="secondary" onClick={() => setCredOpen(true)}>
              <KeyRound className="h-4 w-4" />
              {configured ? 'Conexão ativa' : 'Conectar conta'}
            </Button>
            {configured && (
              <>
                <Button variant="secondary" onClick={() => setSendSgciOpen(true)}>
                  Enviar do SGCI
                </Button>
                <Button variant="primary" onClick={() => setNewDocOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Novo documento
                </Button>
              </>
            )}
          </>
        }
      />

      {configQuery.isLoading ? (
        <p className="text-fg-muted py-8">Verificando conexão com o RSpace…</p>
      ) : !configured ? (
        <EmptyState
          title="Conecte sua conta do RSpace"
          description="Informe sua chave de acesso pessoal do RSpace para ler, criar e sincronizar experimentos diretamente pelo portal."
          action={
            <Button variant="primary" onClick={() => setCredOpen(true)}>
              <KeyRound className="h-4 w-4" />
              Configurar chave do RSpace
            </Button>
          }
        />
      ) : (
        <Tabs value={tab} onValueChange={setTab} className="space-y-5">
          <TabsList>
            <TabsTrigger value="caderno" count={docsQuery.data?.total}>Caderno &amp; Pastas</TabsTrigger>
            <TabsTrigger value="galeria">Galeria &amp; Modelos</TabsTrigger>
            <TabsTrigger value="amostras">Amostras</TabsTrigger>
            <TabsTrigger value="compartilhar">Compartilhar &amp; Exportar</TabsTrigger>
          </TabsList>

          {/* 1. Caderno & Pastas */}
          <TabsContent value="caderno" className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <SearchInput
                value={docSearch}
                onChange={(e) => {
                  setDocSearch(e.target.value);
                  setDocPage(1);
                }}
                onClear={() => setDocSearch('')}
                placeholder="Buscar documento no caderno…"
                className="sm:w-80"
              />
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => setNewFolderOpen(true)}>
                  <FolderPlus className="h-3.5 w-3.5" />
                  Nova pasta / caderno
                </Button>
                <Button variant="ghost" size="sm" onClick={() => { docsQuery.refetch(); treeQuery.refetch(); }}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Atualizar
                </Button>
              </div>
            </div>

            {/* Navegação de pastas */}
            {(treeQuery.data?.records || []).filter((r) => r.tipo === 'FOLDER' || r.tipo === 'NOTEBOOK').length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[0.8125rem] font-semibold text-fg-muted">Pastas e cadernos</p>
                  {folderId && (
                    <button type="button" onClick={() => setFolderId(null)} className="text-[0.8125rem] underline cursor-pointer">
                      Voltar à raiz
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(treeQuery.data?.records || [])
                    .filter((r) => r.tipo === 'FOLDER' || r.tipo === 'NOTEBOOK')
                    .map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFolderId(f.id)}
                        className="inline-flex items-center gap-2 rounded-lg border border-border bg-inset px-3 py-2 text-[0.8125rem] font-medium text-fg hover:border-border-control cursor-pointer"
                      >
                        <span>{f.nome}</span>
                        <span className="font-mono text-[0.72rem] text-fg-muted">{TIPO_PT[f.tipo] || f.tipo}</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            <AdaptiveTable
              data={docsQuery.data?.documents || []}
              rowKey={(d) => d.id}
              loading={docsQuery.isLoading}
              error={docsQuery.error}
              onRetry={() => docsQuery.refetch()}
              onRowClick={(d) => {
                setEditingDoc(false);
                setOpenDocId(d.id);
              }}
              columns={[
                {
                  key: 'titulo',
                  header: 'Documento',
                  render: (d) => (
                    <div className="min-w-0 max-w-[38ch]">
                      <p className="font-semibold text-fg truncate">{d.titulo}</p>
                      <p className="font-mono text-[0.75rem] text-fg-muted">{d.global_id} · {d.formulario || 'Documento livre'}</p>
                    </div>
                  ),
                },
                { key: 'autor', header: 'Autor', render: (d) => <span className="text-fg-secondary">{d.autor || '—'}</span> },
                {
                  key: 'mod',
                  header: 'Atualizado em',
                  render: (d) => <span className="font-mono text-[0.8125rem] text-fg-muted">{formatDate(d.modificado_em, true)}</span>,
                },
                {
                  key: 'acoes',
                  header: '',
                  align: 'right',
                  render: (d) => (
                    <div className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
                      {d.url_rspace && (
                        <a
                          href={d.url_rspace}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted hover:bg-subtle hover:text-fg"
                          title="Abrir no RSpace"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Excluir ${d.titulo}`}
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Excluir documento no RSpace?',
                            message: `Remover "${d.titulo}"?`,
                            confirmText: 'Excluir',
                            danger: true,
                          });
                          if (!ok) return;
                          await apiJson(`/rspace/documents/${d.id}`, { method: 'DELETE' });
                          toast.success('Documento excluído.');
                          queryClient.invalidateQueries({ queryKey: ['rspace-docs'] });
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-danger" />
                      </Button>
                    </div>
                  ),
                },
              ]}
              renderMobileCard={(d) => (
                <div className="space-y-1">
                  <p className="font-semibold text-fg">{d.titulo}</p>
                  <p className="font-mono text-[0.75rem] text-fg-muted">
                    {d.global_id} · {formatDate(d.modificado_em)}
                  </p>
                </div>
              )}
              empty={<EmptyState title="Nenhum documento encontrado" description="Crie um documento ou envie um processo/POP do SGCI." />}
            />

            {(docsQuery.data?.total || 0) > 20 && (
              <div className="flex items-center justify-between font-mono text-[0.78125rem] text-fg-muted">
                <span>Página {docPage} · {docsQuery.data?.total} documento(s)</span>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" disabled={docPage <= 1} onClick={() => setDocPage((p) => p - 1)}>Anterior</Button>
                  <Button variant="secondary" size="sm" disabled={docPage * 20 >= (docsQuery.data?.total || 0)} onClick={() => setDocPage((p) => p + 1)}>Próxima</Button>
                </div>
              </div>
            )}
          </TabsContent>

          {/* 2. Galeria & Modelos */}
          <TabsContent value="galeria" className="space-y-8">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-[0.9375rem] font-semibold text-fg">Galeria de arquivos</h3>
                  <Select value={fileMedia} onChange={(e) => { setFileMedia(e.target.value as typeof fileMedia); setFilesPage(1); }} className="w-36">
                    <option value="image">Imagens</option>
                    <option value="document">Documentos</option>
                    <option value="av">Áudio/Vídeo</option>
                    <option value="other">Outros</option>
                  </Select>
                </div>
                <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-border-strong bg-surface text-[0.8125rem] font-medium cursor-pointer hover:bg-hover">
                  <Upload className="h-3.5 w-3.5" />
                  Enviar arquivo
                  <input
                    type="file"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const fd = new FormData();
                      fd.append('file', f);
                      try {
                        await apiJson('/rspace/files', { method: 'POST', body: fd });
                        toast.success('Arquivo enviado para a galeria do RSpace.');
                        queryClient.invalidateQueries({ queryKey: ['rspace-files'] });
                      } catch (err) {
                        toast.error(err);
                      }
                    }}
                  />
                </label>
              </div>
              <AdaptiveTable
                data={filesQuery.data?.files || []}
                rowKey={(f) => f.id}
                loading={filesQuery.isLoading}
                columns={[
                  { key: 'nome', header: 'Arquivo', render: (f) => <strong className="text-fg">{f.nome}</strong> },
                  { key: 'criado', header: 'Enviado em', render: (f) => <span className="font-mono text-[0.78125rem] text-fg-muted">{formatDate(f.criado_em)}</span> },
                  {
                    key: 'baixar',
                    header: '',
                    align: 'right',
                    render: (f) => (
                      <Button variant="secondary" size="sm" onClick={() => apiDownload(`/rspace/files/${f.id}/download`, f.nome).catch(toast.error)}>
                        <Download className="h-3.5 w-3.5" /> Baixar
                      </Button>
                    ),
                  },
                ]}
                empty={<EmptyState title="Galeria vazia nesta categoria" />}
              />
            </div>

            <div className="pt-6 border-t border-border-soft space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[0.9375rem] font-semibold text-fg">Modelos de formulário</h3>
                <Button variant="secondary" size="sm" onClick={() => setNewFormOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Novo modelo
                </Button>
              </div>
              <AdaptiveTable
                data={formsQuery.data?.forms || []}
                rowKey={(f) => f.id}
                loading={formsQuery.isLoading}
                columns={[
                  { key: 'nome', header: 'Modelo', render: (f) => <strong className="text-fg">{f.nome}</strong> },
                  { key: 'estado', header: 'Situação', render: (f) => <Badge tone={f.estado === 'PUBLISHED' ? 'success' : 'warning'}>{TIPO_PT[f.estado] || f.estado}</Badge> },
                  {
                    key: 'acoes',
                    header: '',
                    align: 'right',
                    render: (f) => (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          const acao = f.estado === 'PUBLISHED' ? 'unpublish' : 'publish';
                          await apiJson(`/rspace/forms/${f.id}/${acao}`, { method: 'POST' });
                          toast.success(acao === 'publish' ? 'Modelo publicado.' : 'Modelo despublicado.');
                          queryClient.invalidateQueries({ queryKey: ['rspace-forms'] });
                        }}
                      >
                        {f.estado === 'PUBLISHED' ? 'Despublicar' : 'Publicar'}
                      </Button>
                    ),
                  },
                ]}
                empty={<EmptyState title="Nenhum modelo encontrado" />}
              />
            </div>
          </TabsContent>

          {/* 3. Amostras (Inventário) */}
          <TabsContent value="amostras" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <Select value={invKind} onChange={(e) => { setInvKind(e.target.value as typeof invKind); setInvPage(1); }} className="w-44">
                  <option value="samples">Amostras</option>
                  <option value="subsamples">Subamostras</option>
                  <option value="containers">Recipientes</option>
                  <option value="templates">Modelos de amostra</option>
                </Select>
                <SearchInput
                  value={invSearch}
                  onChange={(e) => { setInvSearch(e.target.value); setInvPage(1); }}
                  onClear={() => setInvSearch('')}
                  placeholder="Buscar amostra ou código de barras…"
                  className="sm:w-64"
                />
              </div>
              <Button variant="primary" size="sm" onClick={() => setNewSampleOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Nova amostra
              </Button>
            </div>

            <AdaptiveTable
              data={invQuery.data?.items || []}
              rowKey={(i) => i.id}
              loading={invQuery.isLoading}
              error={invQuery.error}
              onRetry={() => invQuery.refetch()}
              columns={[
                {
                  key: 'nome',
                  header: 'Item',
                  render: (i) => (
                    <div>
                      <p className="font-semibold text-fg">{i.nome}</p>
                      <p className="font-mono text-[0.75rem] text-fg-muted">{i.global_id}{i.barcode ? ` · Barras: ${i.barcode}` : ''}</p>
                    </div>
                  ),
                },
                { key: 'desc', header: 'Descrição', render: (i) => <span className="text-fg-secondary">{i.descricao || '—'}</span> },
                { key: 'criado', header: 'Registrado em', render: (i) => <span className="font-mono text-[0.78125rem] text-fg-muted">{formatDate(i.criado_em)}</span> },
              ]}
              empty={<EmptyState title="Nenhum item no inventário" />}
            />
          </TabsContent>

          {/* 4. Compartilhar & Exportar (com Combobox em vez de ID numérico!) */}
          <TabsContent value="compartilhar" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-border bg-surface p-5 space-y-4">
                <h3 className="text-[0.9375rem] font-semibold text-fg inline-flex items-center gap-2">
                  <Share2 className="h-4 w-4 text-fg-muted" />
                  Compartilhar com grupo da equipe
                </h3>
                <Field label="Documento">
                  <Combobox options={docOptions} value={shareItemId} onChange={setShareItemId} placeholder="Selecionar documento…" />
                </Field>
                <Field label="Grupo do laboratório">
                  <Combobox
                    options={(groupsQuery.data || []).map((g) => ({ value: String(g.id), label: g.nome }))}
                    value={shareGroupId}
                    onChange={setShareGroupId}
                    placeholder="Selecionar grupo…"
                  />
                </Field>
                <Field label="Permissão">
                  <Select value={sharePerm} onChange={(e) => setSharePerm(e.target.value as 'READ' | 'EDIT')}>
                    <option value="READ">Somente leitura</option>
                    <option value="EDIT">Permitir edição</option>
                  </Select>
                </Field>
                <Button
                  variant="primary"
                  disabled={!shareItemId || !shareGroupId}
                  onClick={async () => {
                    try {
                      await apiJson('/rspace/share', {
                        method: 'POST',
                        body: {
                          item_ids: [Number(shareItemId)],
                          group_ids: [Number(shareGroupId)],
                          group_permission: sharePerm,
                        },
                      });
                      toast.success('Item compartilhado!');
                      queryClient.invalidateQueries({ queryKey: ['rspace-shares'] });
                    } catch (err) {
                      toast.error(err);
                    }
                  }}
                >
                  Compartilhar
                </Button>
              </div>

              <div className="rounded-xl border border-border bg-surface p-5 space-y-4">
                <h3 className="text-[0.9375rem] font-semibold text-fg">Importar documento Word (.docx)</h3>
                <p className="text-[0.84375rem] text-fg-muted">
                  Converta um relatório em Word diretamente em um experimento estruturado no RSpace.
                </p>
                <label className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-border-strong bg-inset text-[0.84375rem] font-medium cursor-pointer hover:border-fg">
                  <Upload className="h-4 w-4" />
                  Selecionar arquivo .docx
                  <input
                    type="file"
                    accept=".doc,.docx"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const fd = new FormData();
                      fd.append('file', f);
                      try {
                        await apiJson('/rspace/import/word', { method: 'POST', body: fd });
                        toast.success('Documento Word importado para o RSpace!');
                        queryClient.invalidateQueries({ queryKey: ['rspace-docs'] });
                      } catch (err) {
                        toast.error(err);
                      }
                    }}
                  />
                </label>

                <div className="pt-4 border-t border-border-soft space-y-2">
                  <h4 className="text-[0.875rem] font-semibold text-fg">Atividades recentes</h4>
                  <div className="max-h-48 overflow-y-auto divide-y divide-border-soft text-[0.8125rem]">
                    {(activityQuery.data?.activities || []).slice(0, 10).map((a, i) => (
                      <div key={i} className="py-2">
                        <p className="text-fg">{a.description || `${a.action} em ${a.domain}`}</p>
                        <p className="font-mono text-[0.72rem] text-fg-muted">
                          {a.full_name || a.username} · {formatDate(a.timestamp, true)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* Drawer Leitura / Edição Multi-Campo de Documento RSpace */}
      <Drawer
        open={Boolean(openDocId)}
        onOpenChange={(o) => !o && setOpenDocId(null)}
        eyebrow={docDetailQuery.data?.global_id || 'documento'}
        title={docDetailQuery.data?.titulo || 'Carregando documento…'}
        size="xl"
        headerActions={
          docDetailQuery.data && !editingDoc && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditDocTitle(docDetailQuery.data!.titulo || '');
                setEditDocFields(
                  (docDetailQuery.data!.fields || []).map((f: AnyRec) => ({
                    id: f.id,
                    nome: f.nome || 'Conteúdo',
                    content: f.texto || f.conteudo_original || '',
                  }))
                );
                setEditingDoc(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" /> Editar
            </Button>
          )
        }
        footer={
          editingDoc && (
            <>
              <Button variant="secondary" onClick={() => setEditingDoc(false)}>Cancelar</Button>
              <Button variant="primary" loading={updateDoc.isPending} onClick={() => updateDoc.mutate()}>
                Salvar alterações
              </Button>
            </>
          )
        }
      >
        {docDetailQuery.isLoading || !docDetailQuery.data ? (
          <p className="text-fg-muted py-6">Carregando conteúdo…</p>
        ) : editingDoc ? (
          <div className="space-y-4">
            <Field label="Título do documento">
              <Input value={editDocTitle} onChange={(e) => setEditDocTitle(e.target.value)} />
            </Field>
            {editDocFields.map((f, idx) => (
              <Field key={f.id ?? idx} label={f.nome}>
                <Textarea
                  rows={6}
                  value={f.content}
                  onChange={(e) =>
                    setEditDocFields((prev) => prev.map((x, i) => (i === idx ? { ...x, content: e.target.value } : x)))
                  }
                />
              </Field>
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {(docDetailQuery.data.fields || []).map((f: AnyRec, idx: number) => (
              <div key={f.id ?? idx} className="space-y-1.5 border-t border-border-soft pt-4 first:border-t-0 first:pt-0">
                <h4 className="text-[0.875rem] font-semibold text-fg">{f.nome || `Seção ${idx + 1}`}</h4>
                {f.html_seguro ? (
                  <div
                    className="prose prose-sm max-w-none text-fg-secondary overflow-x-auto"
                    dangerouslySetInnerHTML={{ __html: f.html_seguro }}
                  />
                ) : (
                  <p className="text-[0.875rem] text-fg-secondary whitespace-pre-wrap">{f.texto || '—'}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Drawer>

      {/* Modal Credenciais RSpace (linguagem clara, sem jargão técnico!) */}
      <Modal
        open={credOpen}
        onOpenChange={setCredOpen}
        title="Conexão com o RSpace"
        description="Sua chave pessoal é armazenada de forma cifrada e usada apenas para suas ações no caderno eletrônico."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCredOpen(false)}>Cancelar</Button>
            <Button variant="primary" loading={saveCreds.isPending} onClick={() => saveCreds.mutate()}>
              Salvar e testar conexão
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {configQuery.data?.masked_key && (
            <NoteBox tone="ok">Chave ativa: <span className="font-mono">{configQuery.data.masked_key}</span></NoteBox>
          )}
          <Field label="Chave de API pessoal do RSpace" required help="Encontrada em Meu Perfil → API Key dentro do RSpace.">
            <Input type="password" value={credForm.api_key} onChange={(e) => setCredForm((c) => ({ ...c, api_key: e.target.value }))} />
          </Field>
          <Field label="Endereço do servidor (opcional)" help="Deixe vazio para usar o servidor padrão do laboratório.">
            <Input type="url" value={credForm.base_url} onChange={(e) => setCredForm((c) => ({ ...c, base_url: e.target.value }))} placeholder="https://community.researchspace.com" />
          </Field>
        </div>
      </Modal>

      {/* Modal Novo Documento (com Combobox de pasta!) */}
      <Modal
        open={newDocOpen}
        onOpenChange={setNewDocOpen}
        title="Novo documento no RSpace"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewDocOpen(false)}>Cancelar</Button>
            <Button variant="primary" loading={createDoc.isPending} onClick={() => createDoc.mutate()}>Criar documento</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Título" required>
            <Input value={newDocForm.name} onChange={(e) => setNewDocForm((f) => ({ ...f, name: e.target.value }))} />
          </Field>
          <Field label="Pasta ou caderno de destino (opcional)">
            <Combobox options={folderOptions} value={newDocForm.parent_folder_id} onChange={(v) => setNewDocForm((f) => ({ ...f, parent_folder_id: v }))} placeholder="Raiz do workspace" />
          </Field>
          <Field label="Tags (separadas por vírgula)">
            <Input value={newDocForm.tags} onChange={(e) => setNewDocForm((f) => ({ ...f, tags: e.target.value }))} />
          </Field>
          <Field label="Conteúdo inicial">
            <Textarea rows={5} value={newDocForm.content} onChange={(e) => setNewDocForm((f) => ({ ...f, content: e.target.value }))} />
          </Field>
        </div>
      </Modal>

      {/* Modal Nova Pasta/Caderno */}
      <Modal
        open={newFolderOpen}
        onOpenChange={setNewFolderOpen}
        title="Nova pasta ou caderno"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewFolderOpen(false)}>Cancelar</Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!newFolderForm.name.trim()) return;
                try {
                  await apiJson('/rspace/folders', {
                    method: 'POST',
                    body: { name: newFolderForm.name.trim(), notebook: newFolderForm.notebook, parent_folder_id: folderId || undefined },
                  });
                  toast.success(newFolderForm.notebook ? 'Caderno criado.' : 'Pasta criada.');
                  setNewFolderOpen(false);
                  setNewFolderForm({ name: '', notebook: false });
                  queryClient.invalidateQueries({ queryKey: ['rspace-tree'] });
                } catch (err) {
                  toast.error(err);
                }
              }}
            >
              Criar
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Nome" required>
            <Input value={newFolderForm.name} onChange={(e) => setNewFolderForm((f) => ({ ...f, name: e.target.value }))} />
          </Field>
          <label className="inline-flex items-center gap-2 text-[0.875rem] cursor-pointer">
            <input type="checkbox" checked={newFolderForm.notebook} onChange={(e) => setNewFolderForm((f) => ({ ...f, notebook: e.target.checked }))} className="accent-primary" />
            Criar como Caderno de experimentos (em vez de pasta)
          </label>
        </div>
      </Modal>

      {/* Modal Enviar Processo / POP do SGCI para RSpace */}
      <Modal
        open={sendSgciOpen}
        onOpenChange={setSendSgciOpen}
        title="Enviar registro do SGCI para o RSpace"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSendSgciOpen(false)}>Cancelar</Button>
            <Button variant="primary" loading={sendToRSpace.isPending} onClick={() => sendToRSpace.mutate()}>Enviar ao RSpace</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Tipo de registro">
            <Select value={sendKind} onChange={(e) => { setSendKind(e.target.value as typeof sendKind); setSendItemId(''); }}>
              <option value="processo">Processo de P&amp;D</option>
              <option value="pop">POP (Procedimento Operacional)</option>
            </Select>
          </Field>
          <Field label={sendKind === 'processo' ? 'Selecione o processo' : 'Selecione o POP'} required>
            <Combobox
              options={
                sendKind === 'processo'
                  ? (sgciProcs.data || []).map((p) => ({ value: String(p.id), label: p.nome_processo }))
                  : (sgciPops.data || []).map((p) => ({ value: p.codigo, label: `${p.codigo} · ${p.titulo}` }))
              }
              value={sendItemId}
              onChange={setSendItemId}
              clearable={false}
            />
          </Field>
          <Field label="Pasta de destino (opcional)">
            <Combobox options={folderOptions} value={sendFolderId} onChange={setSendFolderId} placeholder="Raiz do workspace" />
          </Field>
        </div>
      </Modal>

      {/* Modal Novo Modelo de Formulário (linhas visuais sem pipe `|`!) */}
      <Modal
        open={newFormOpen}
        onOpenChange={setNewFormOpen}
        title="Novo modelo de formulário"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewFormOpen(false)}>Cancelar</Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!newFormTitle.trim()) return;
                try {
                  await apiJson('/rspace/forms', {
                    method: 'POST',
                    body: { name: newFormTitle.trim(), fields: newFormFields.filter((f) => f.name.trim()) },
                  });
                  toast.success('Modelo criado!');
                  setNewFormOpen(false);
                  setNewFormTitle('');
                  queryClient.invalidateQueries({ queryKey: ['rspace-forms'] });
                } catch (err) {
                  toast.error(err);
                }
              }}
            >
              Criar modelo
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Nome do modelo" required>
            <Input value={newFormTitle} onChange={(e) => setNewFormTitle(e.target.value)} />
          </Field>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[0.8125rem] font-semibold text-fg">Campos do modelo</span>
              <Button variant="secondary" size="sm" onClick={() => setNewFormFields((f) => [...f, { name: '', type: 'Text' }])}>
                + Campo
              </Button>
            </div>
            {newFormFields.map((fld, idx) => (
              <div key={idx} className="flex gap-2">
                <Input
                  placeholder="Nome do campo"
                  value={fld.name}
                  onChange={(e) => setNewFormFields((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                />
                <Select
                  value={fld.type}
                  onChange={(e) => setNewFormFields((prev) => prev.map((x, i) => (i === idx ? { ...x, type: e.target.value } : x)))}
                  className="w-32"
                >
                  <option value="Text">Texto longo</option>
                  <option value="String">Texto curto</option>
                  <option value="Number">Número</option>
                  <option value="Date">Data</option>
                </Select>
                <Button variant="ghost" size="icon" onClick={() => setNewFormFields((prev) => prev.filter((_, i) => i !== idx))}>
                  <Trash2 className="h-4 w-4 text-danger" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Modal Nova Amostra */}
      <Modal
        open={newSampleOpen}
        onOpenChange={setNewSampleOpen}
        title="Nova amostra no inventário"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewSampleOpen(false)}>Cancelar</Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (!newSampleForm.name.trim()) return;
                try {
                  await apiJson('/rspace/inventory/samples', {
                    method: 'POST',
                    body: {
                      name: newSampleForm.name.trim(),
                      description: newSampleForm.description.trim() || undefined,
                      tags: newSampleForm.tags.split(',').map((s) => s.trim()).filter(Boolean),
                    },
                  });
                  toast.success('Amostra registrada.');
                  setNewSampleOpen(false);
                  setNewSampleForm({ name: '', description: '', tags: '' });
                  queryClient.invalidateQueries({ queryKey: ['rspace-inv'] });
                } catch (err) {
                  toast.error(err);
                }
              }}
            >
              Salvar amostra
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Nome da amostra" required>
            <Input value={newSampleForm.name} onChange={(e) => setNewSampleForm((f) => ({ ...f, name: e.target.value }))} />
          </Field>
          <Field label="Descrição">
            <Textarea rows={2} value={newSampleForm.description} onChange={(e) => setNewSampleForm((f) => ({ ...f, description: e.target.value }))} />
          </Field>
          <Field label="Tags">
            <Input value={newSampleForm.tags} onChange={(e) => setNewSampleForm((f) => ({ ...f, tags: e.target.value }))} placeholder="lote-04, filme-fino" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
