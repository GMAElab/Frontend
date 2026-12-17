import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiJson, apiJsonWithTotal } from '@/lib/api';
import type { Equipamento, LicaoItem, ProcessoItem } from '@/types/api';
import { useAuth } from '@/contexts/AuthContext';
import { useDraft } from '@/hooks/useDraft';
import {
  Avatar,
  Badge,
  Button,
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
  Textarea,
  useConfirm,
  useToast,
} from '@/components/ui';
import { compressImage, formatDate } from '@/lib/format';
import { cn } from '@/lib/cn';

const CATEGORIES = [
  { value: 'processo', label: 'Processo' },
  { value: 'equipamento', label: 'Equipamento' },
  { value: 'seguranca', label: 'Segurança' },
  { value: 'qualidade', label: 'Qualidade' },
  { value: 'comunicacao', label: 'Comunicação' },
  { value: 'organizacao', label: 'Organização' },
  { value: 'outro', label: 'Outro' },
];

interface AnexoLicao {
  id: number;
  nome_arquivo: string;
  tipo: 'imagem' | 'video' | 'arquivo';
  url: string;
  tamanho_bytes: number;
}

export function LicoesPage() {
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { user, isCoordinator } = useAuth();

  const [search, setSearch] = React.useState('');
  const [categoria, setCategoria] = React.useState('');
  const [includeArchived, setIncludeArchived] = React.useState(false);

  // Modal 3 etapas com proteção contra perda de dados e rascunho
  const [formOpen, setFormOpen] = React.useState(false);
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [editing, setEditing] = React.useState<LicaoItem | null>(null);
  const [formDirty, setFormDirty] = React.useState(false);
  const [newFiles, setNewFiles] = React.useState<File[]>([]);
  const [form, setForm] = React.useState({
    titulo: '',
    categoria: 'processo',
    data_ocorrencia: new Date().toISOString().slice(0, 10),
    processo_id: '',
    equipamento_id: '',
    contexto: '',
    aprendizado: '',
    acao_recomendada: '',
    tags: '',
  });

  const selectedId = routeId ? Number(routeId) : null;

  React.useEffect(() => {
    if (searchParams.get('novo') === '1') {
      openCreate();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const licoesQuery = useQuery({
    queryKey: ['licoes', search, categoria, includeArchived],
    queryFn: () => {
      const p = new URLSearchParams({ skip: '0', limit: '50' });
      if (search.trim()) p.set('q', search.trim());
      if (categoria) p.set('categoria', categoria);
      if (includeArchived && isCoordinator) p.set('inclui_arquivadas', 'true');
      return apiJsonWithTotal<LicaoItem[]>(`/lessons/?${p.toString()}`);
    },
  });

  const processosQuery = useQuery({
    queryKey: ['processos-select-licoes'],
    queryFn: () => apiJson<ProcessoItem[]>('/processes/?limit=200'),
    enabled: formOpen,
  });

  const equipsQuery = useQuery({
    queryKey: ['equipments-select-licoes'],
    queryFn: () => apiJson<Equipamento[]>('/equipments/?limit=200'),
    enabled: formOpen,
  });

  const selectedLesson = React.useMemo(
    () => (selectedId ? licoesQuery.data?.items.find((l) => l.id === selectedId) || null : null),
    [selectedId, licoesQuery.data?.items]
  );

  const anexosQuery = useQuery({
    queryKey: ['licao-anexos', selectedId || editing?.id],
    queryFn: () => apiJson<AnexoLicao[]>(`/lessons/${selectedId || editing?.id}/attachments`),
    enabled: Boolean(selectedId || editing?.id),
  });

  const draft = useDraft('licao-nova', form, formOpen && !editing && formDirty);

  const openCreate = () => {
    setEditing(null);
    setStep(1);
    setNewFiles([]);
    setFormDirty(false);
    setForm({
      titulo: '',
      categoria: 'processo',
      data_ocorrencia: new Date().toISOString().slice(0, 10),
      processo_id: '',
      equipamento_id: '',
      contexto: '',
      aprendizado: '',
      acao_recomendada: '',
      tags: '',
    });
    setFormOpen(true);
  };

  const openEdit = (l: LicaoItem) => {
    setEditing(l);
    setStep(1);
    setNewFiles([]);
    setFormDirty(false);
    setForm({
      titulo: l.titulo,
      categoria: l.categoria || 'processo',
      data_ocorrencia: l.data_ocorrencia || '',
      processo_id: l.processo_id ? String(l.processo_id) : '',
      equipamento_id: l.equipamento_id ? String(l.equipamento_id) : '',
      contexto: l.contexto || '',
      aprendizado: l.aprendizado || '',
      acao_recomendada: l.acao_recomendada || '',
      tags: (l.tags || []).join(', '),
    });
    setFormOpen(true);
  };

  const saveLesson = useMutation({
    mutationFn: async () => {
      if (form.titulo.trim().length < 4) throw new Error('O título precisa ter ao menos 4 caracteres.');
      if (form.contexto.trim().length < 10) throw new Error('Descreva o contexto com ao menos 10 caracteres.');
      if (form.aprendizado.trim().length < 10) throw new Error('Descreva o aprendizado com ao menos 10 caracteres.');
      const payload = {
        titulo: form.titulo.trim(),
        categoria: form.categoria,
        data_ocorrencia: form.data_ocorrencia || null,
        processo_id: form.processo_id ? Number(form.processo_id) : null,
        equipamento_id: form.equipamento_id ? Number(form.equipamento_id) : null,
        contexto: form.contexto.trim(),
        aprendizado: form.aprendizado.trim(),
        acao_recomendada: form.acao_recomendada.trim() || null,
        tags: form.tags
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8),
      };
      // POST /lessons/ exige barra final no FastAPI!
      const saved = editing
        ? await apiJson<LicaoItem>(`/lessons/${editing.id}`, { method: 'PUT', body: payload })
        : await apiJson<LicaoItem>('/lessons/', { method: 'POST', body: payload });

      for (const file of newFiles.slice(0, 8)) {
        const fd = new FormData();
        fd.append('file', await compressImage(file));
        await apiJson(`/lessons/${saved.id}/attachments`, { method: 'POST', body: fd });
      }
      return saved;
    },
    onSuccess: () => {
      toast.success(editing ? 'Lição atualizada.' : 'Lição publicada!');
      draft.clearDraft();
      setFormDirty(false);
      setFormOpen(false);
      queryClient.invalidateQueries({ queryKey: ['licoes'] });
      queryClient.invalidateQueries({ queryKey: ['licao-anexos'] });
    },
    onError: (err) => toast.error(err),
  });

  const archiveLesson = useMutation({
    mutationFn: (id: number) => apiJson(`/lessons/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Lição arquivada.');
      navigate('/licoes');
      queryClient.invalidateQueries({ queryKey: ['licoes'] });
    },
    onError: (err) => toast.error(err),
  });

  const restoreLesson = useMutation({
    mutationFn: (id: number) => apiJson(`/lessons/${id}/restaurar`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Lição restaurada.');
      queryClient.invalidateQueries({ queryKey: ['licoes'] });
    },
    onError: (err) => toast.error(err),
  });

  const deleteAttachment = async (lessonId: number, anexoId: number) => {
    try {
      await apiJson(`/lessons/${lessonId}/attachments/${anexoId}`, { method: 'DELETE' });
      toast.success('Anexo removido.');
      queryClient.invalidateQueries({ queryKey: ['licao-anexos'] });
      queryClient.invalidateQueries({ queryKey: ['licoes'] });
    } catch (err) {
      toast.error(err);
    }
  };

  // Exportação em PDF/Impressão alinhada ao Design System Bancada 2.0 (sem teal legado #246a60!)
  const printLessonBancada = (l: LicaoItem, anexos: AnexoLicao[]) => {
    const win = window.open('', '_blank', 'width=820,height=700');
    if (!win) {
      toast.warning('Permita pop-ups para imprimir/exportar PDF.');
      return;
    }
    const imgs = anexos
      .filter((a) => a.tipo === 'imagem')
      .map((a) => `<img src="${a.url}" style="max-width:46%;max-height:240px;border:1px solid #E1E3DE;border-radius:8px;margin:4px;" />`)
      .join('');
    win.document.write(`<!doctype html><html><head><title>${l.titulo} · SGCI</title></head>
      <body style="font-family:Geist,system-ui,Arial,sans-serif;color:#111412;background:#fff;padding:32px;max-width:740px;margin:0 auto;">
        <div style="font-family:monospace;font-size:12px;color:#B93F0A;margin-bottom:6px;">SGCI LEQM · LIÇÃO APRENDIDA · ${l.categoria.toUpperCase()}</div>
        <h1 style="font-size:24px;margin:0 0 8px;">${l.titulo}</h1>
        <div style="font-size:13px;color:#5F6661;padding-bottom:14px;border-bottom:1px solid #E1E3DE;margin-bottom:20px;">
          Autor: ${l.autor_nome} · Registrado em ${formatDate(l.criado_em)}
          ${l.processo_nome ? ` · Processo: ${l.processo_nome}` : ''}
          ${l.equipamento_nome ? ` · Equipamento: ${l.equipamento_nome}` : ''}
        </div>
        <h2 style="font-size:14px;color:#111412;margin:16px 0 6px;">Contexto</h2>
        <p style="font-size:14px;line-height:1.6;color:#3F4541;white-space:pre-wrap;">${l.contexto}</p>
        <h2 style="font-size:14px;color:#111412;margin:16px 0 6px;">Aprendizado</h2>
        <p style="font-size:14px;line-height:1.6;color:#3F4541;white-space:pre-wrap;">${l.aprendizado}</p>
        ${l.acao_recomendada ? `<h2 style="font-size:14px;color:#111412;margin:16px 0 6px;">Recomendação</h2><p style="font-size:14px;line-height:1.6;color:#3F4541;white-space:pre-wrap;">${l.acao_recomendada}</p>` : ''}
        ${imgs ? `<div style="margin-top:20px;">${imgs}</div>` : ''}
        <script>setTimeout(()=>window.print(),300);</script>
      </body></html>`);
    win.document.close();
  };

  const canModify = (l: LicaoItem) => Boolean(user && (l.autor_id === user.id || isCoordinator));

  return (
    <div>
      <PageHeader
        eyebrow="Ciência & Pesquisa"
        title="Lições aprendidas"
        description="Registro rápido e compartilhado de aprendizados de bancada, recomendações e evidências."
        actions={
          <Button variant="primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nova lição
          </Button>
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder="Buscar lição, tag ou contexto…"
            className="w-full sm:w-72"
          />
          <Select aria-label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} className="w-44">
            <option value="">Todas categorias</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </Select>
          {isCoordinator && (
            <Button
              variant={includeArchived ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setIncludeArchived((v) => !v)}
            >
              {includeArchived ? 'Mostrando arquivadas' : 'Ver arquivadas'}
            </Button>
          )}
        </div>
        <span className="font-mono text-[0.8125rem] text-fg-muted">
          {licoesQuery.data?.total ?? 0} registro(s)
        </span>
      </div>

      {licoesQuery.isLoading ? (
        <p className="text-fg-muted py-8">Carregando lições…</p>
      ) : licoesQuery.error ? (
        <ErrorState onRetry={() => licoesQuery.refetch()} />
      ) : (licoesQuery.data?.items || []).length === 0 ? (
        <EmptyState
          title="Nenhuma lição registrada"
          description="Compartilhe uma observação prática para evitar retrabalho na equipe."
          action={
            <Button variant="primary" size="sm" onClick={openCreate}>
              Registrar primeira lição
            </Button>
          }
        />
      ) : (
        /* Feed escaneável (resumo em 3 linhas — fim das muralhas de 7.500 chars!) */
        <div className="divide-y divide-border-soft border-y border-border-soft">
          {(licoesQuery.data?.items || []).map((l) => (
            <article
              key={l.id}
              onClick={() => navigate(`/licoes/${l.id}`)}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate(`/licoes/${l.id}`);
                }
              }}
              className={cn(
                'py-4 px-2 hover:bg-hover transition-colors cursor-pointer space-y-2',
                l.arquivada_em && 'opacity-65'
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <h3 className="text-[1rem] font-semibold text-fg leading-snug">{l.titulo}</h3>
                  <div className="flex flex-wrap items-center gap-2 text-[0.78125rem] text-fg-muted">
                    <Badge tone="info">{CATEGORIES.find((c) => c.value === l.categoria)?.label || l.categoria}</Badge>
                    {l.arquivada_em && <Badge tone="warning">Arquivada</Badge>}
                    {l.processo_nome && <span>· {l.processo_nome}</span>}
                    {l.equipamento_nome && <span>· {l.equipamento_nome}</span>}
                  </div>
                </div>
                <span className="font-mono text-[0.75rem] text-fg-muted shrink-0">
                  {formatDate(l.data_ocorrencia || l.criado_em)}
                </span>
              </div>

              <p className="text-[0.875rem] text-fg-secondary line-clamp-3 leading-relaxed">
                <strong className="text-fg">Aprendizado:</strong> {l.aprendizado}
              </p>
              {l.acao_recomendada && (
                <p className="text-[0.84375rem] text-fg-muted line-clamp-2">
                  <strong className="text-fg-secondary">Recomendação:</strong> {l.acao_recomendada}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Avatar name={l.autor_nome} showName size="xs" />
                <div className="flex flex-wrap items-center gap-2">
                  {l.anexos_count > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono text-[0.75rem] text-fg-muted">
                      <Paperclip className="h-3.5 w-3.5" />
                      {l.anexos_count}
                    </span>
                  )}
                  {(l.tags || []).slice(0, 4).map((t) => (
                    <Badge key={t} tone="tag">{t}</Badge>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Drawer de Detalhe completo */}
      <Drawer
        open={Boolean(selectedId)}
        onOpenChange={(o) => !o && navigate('/licoes')}
        eyebrow={selectedLesson ? `${selectedLesson.categoria} · ${formatDate(selectedLesson.data_ocorrencia || selectedLesson.criado_em)}` : 'lição'}
        title={selectedLesson?.titulo || 'Carregando…'}
        size="lg"
        headerActions={
          selectedLesson && (
            <div className="flex items-center gap-1.5">
              <Button variant="secondary" size="sm" onClick={() => printLessonBancada(selectedLesson, anexosQuery.data || [])}>
                <Printer className="h-3.5 w-3.5" />
                PDF
              </Button>
              {canModify(selectedLesson) && (
                <Button variant="secondary" size="sm" onClick={() => openEdit(selectedLesson)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </Button>
              )}
            </div>
          )
        }
      >
        {selectedLesson && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[0.84375rem]">
              <Avatar name={selectedLesson.autor_nome} showName strong />
              <div className="flex flex-wrap gap-1.5">
                {selectedLesson.tags.map((t) => (
                  <Badge key={t} tone="tag">{t}</Badge>
                ))}
              </div>
            </div>

            <div className="space-y-4 text-[0.875rem] leading-relaxed">
              <div>
                <h4 className="text-[0.8125rem] font-semibold text-fg-muted mb-1">Contexto</h4>
                <p className="text-fg whitespace-pre-wrap">{selectedLesson.contexto}</p>
              </div>
              <div className="border-t border-border-soft pt-4">
                <h4 className="text-[0.8125rem] font-semibold text-fg-muted mb-1">Aprendizado</h4>
                <p className="text-fg whitespace-pre-wrap">{selectedLesson.aprendizado}</p>
              </div>
              {selectedLesson.acao_recomendada && (
                <div className="border-t border-border-soft pt-4">
                  <h4 className="text-[0.8125rem] font-semibold text-fg-muted mb-1">Recomendação</h4>
                  <p className="text-fg whitespace-pre-wrap">{selectedLesson.acao_recomendada}</p>
                </div>
              )}
            </div>

            {/* Evidências / Anexos */}
            {(anexosQuery.data || []).length > 0 && (
              <div className="border-t border-border-soft pt-4 space-y-2.5">
                <h4 className="text-[0.875rem] font-semibold text-fg">Evidências ({anexosQuery.data?.length})</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(anexosQuery.data || []).map((a) => (
                    <div key={a.id} className="rounded-xl border border-border overflow-hidden bg-inset">
                      {a.tipo === 'imagem' ? (
                        <a href={a.url} target="_blank" rel="noopener noreferrer">
                          <img src={a.url} alt={a.nome_arquivo} className="w-full h-44 object-cover" />
                        </a>
                      ) : a.tipo === 'video' ? (
                        <video src={a.url} controls className="w-full h-44 bg-black" />
                      ) : (
                        <div className="p-4">
                          <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-fg underline text-[0.84375rem]">
                            {a.nome_arquivo}
                          </a>
                        </div>
                      )}
                      <div className="px-3 py-2 flex items-center justify-between gap-2 text-[0.75rem] text-fg-muted border-t border-border-soft">
                        <span className="truncate">{a.nome_arquivo}</span>
                        {canModify(selectedLesson) && (
                          <button
                            type="button"
                            onClick={() => deleteAttachment(selectedLesson.id, a.id)}
                            className="text-danger hover:underline cursor-pointer shrink-0"
                          >
                            Remover
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {canModify(selectedLesson) && (
              <div className="pt-4 border-t border-border-soft flex flex-wrap gap-2">
                {selectedLesson.arquivada_em ? (
                  isCoordinator && (
                    <Button variant="secondary" size="sm" onClick={() => restoreLesson.mutate(selectedLesson.id)}>
                      <RotateCcw className="h-3.5 w-3.5" /> Restaurar lição
                    </Button>
                  )
                ) : (
                  <Button
                    variant="danger-outline"
                    size="sm"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Arquivar lição?',
                        message: 'Ela sairá da lista principal, mas o histórico continuará preservado.',
                        confirmText: 'Arquivar',
                        danger: true,
                      });
                      if (ok) archiveLesson.mutate(selectedLesson.id);
                    }}
                  >
                    <Archive className="h-3.5 w-3.5" /> Arquivar
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Modal 3 etapas com proteção contra descarte acidental e gestão de anexos */}
      <Modal
        open={formOpen}
        onOpenChange={setFormOpen}
        eyebrow={`etapa ${step} de 3`}
        title={editing ? 'Editar lição aprendida' : 'Nova lição aprendida'}
        size="lg"
        dirty={formDirty}
        footer={
          <div className="flex w-full justify-between gap-2">
            <Button variant="secondary" disabled={step === 1} onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3)}>
              Anterior
            </Button>
            {step < 3 ? (
              <Button variant="primary" onClick={() => setStep((s) => Math.min(3, s + 1) as 1 | 2 | 3)}>
                Continuar
              </Button>
            ) : (
              <Button variant="primary" loading={saveLesson.isPending} onClick={() => saveLesson.mutate()}>
                {editing ? 'Salvar alterações' : 'Publicar lição'}
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          {!editing && draft.savedDraft && (
            <NoteBox tone="info" className="flex flex-wrap items-center justify-between gap-2">
              <span>Há um rascunho não enviado.</span>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => { setForm(draft.savedDraft!.data); setFormDirty(true); draft.dismissOffer(); }}>
                  Restaurar
                </Button>
                <Button size="sm" variant="ghost" onClick={draft.clearDraft}>Descartar</Button>
              </div>
            </NoteBox>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <Field label="Título resumido" required>
                <Input value={form.titulo} onChange={(e) => { setForm((f) => ({ ...f, titulo: e.target.value })); setFormDirty(true); }} />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Categoria">
                  <Select value={form.categoria} onChange={(e) => { setForm((f) => ({ ...f, categoria: e.target.value })); setFormDirty(true); }}>
                    {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </Select>
                </Field>
                <Field label="Data da ocorrência">
                  <Input type="date" value={form.data_ocorrencia} onChange={(e) => { setForm((f) => ({ ...f, data_ocorrencia: e.target.value })); setFormDirty(true); }} />
                </Field>
              </div>
              <Field label="Contexto (o que estava sendo feito?)" required>
                <Textarea rows={4} value={form.contexto} onChange={(e) => { setForm((f) => ({ ...f, contexto: e.target.value })); setFormDirty(true); }} />
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <Field label="Aprendizado (o que deu certo ou errado?)" required>
                <Textarea rows={5} value={form.aprendizado} onChange={(e) => { setForm((f) => ({ ...f, aprendizado: e.target.value })); setFormDirty(true); }} />
              </Field>
              <Field label="Ação recomendada (como fazer da próxima vez?)">
                <Textarea rows={4} value={form.acao_recomendada} onChange={(e) => { setForm((f) => ({ ...f, acao_recomendada: e.target.value })); setFormDirty(true); }} />
              </Field>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Processo vinculado (opcional)">
                  <Select value={form.processo_id} onChange={(e) => setForm((f) => ({ ...f, processo_id: e.target.value }))}>
                    <option value="">Nenhum</option>
                    {(processosQuery.data || []).map((p) => <option key={p.id} value={p.id}>{p.nome_processo}</option>)}
                  </Select>
                </Field>
                <Field label="Equipamento vinculado (opcional)">
                  <Select value={form.equipamento_id} onChange={(e) => setForm((f) => ({ ...f, equipamento_id: e.target.value }))}>
                    <option value="">Nenhum</option>
                    {(equipsQuery.data || []).map((eq) => <option key={eq.id} value={eq.id}>{eq.nome}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Palavras-chave (separadas por vírgula)">
                <Input value={form.tags} onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))} placeholder="calibracao, filme, temperatura" />
              </Field>

              {/* Anexos já existentes ao editar! */}
              {editing && (anexosQuery.data || []).length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[0.8125rem] font-medium text-fg">Anexos já salvos</p>
                  {(anexosQuery.data || []).map((a) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border border-border-soft bg-inset px-3 py-2 text-[0.8125rem]">
                      <span className="truncate">{a.nome_arquivo}</span>
                      <Button variant="ghost" size="icon" onClick={() => deleteAttachment(editing.id, a.id)} aria-label="Remover anexo">
                        <Trash2 className="h-3.5 w-3.5 text-danger" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <Field label="Adicionar evidências (até 8 fotos, vídeos ou arquivos)">
                <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong bg-inset py-4 px-3 text-[0.84375rem] text-fg-secondary hover:border-fg cursor-pointer">
                  <Upload className="h-4 w-4" />
                  <span>{newFiles.length ? `${newFiles.length} arquivo(s) selecionado(s)` : 'Selecionar arquivos'}</span>
                  <input
                    type="file"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      setNewFiles(Array.from(e.target.files || []));
                      setFormDirty(true);
                    }}
                  />
                </label>
              </Field>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
