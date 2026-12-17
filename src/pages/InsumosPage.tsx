import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Download,
  FileText,
  FolderOpen,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiDownload, apiJson, ApiError } from '@/lib/api';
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Insumo = Record<string, any>;

const CATEGORIES = ['Reagentes', 'EPIs', 'Vidrarias', 'Utilidades'];
const GHS_CODES = ['GHS01', 'GHS02', 'GHS03', 'GHS04', 'GHS05', 'GHS06', 'GHS07', 'GHS08', 'GHS09'];

function ghsBadge(code: string) {
  return (
    <span
      key={code}
      title={code}
      className="inline-flex h-8 w-8 items-center justify-center rounded border-2 border-danger-solid bg-surface font-mono text-[0.6875rem] font-semibold text-fg"
    >
      {code.replace('GHS', '')}
    </span>
  );
}

export function InsumosPage() {
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const { isManager, isAdmin } = useAuth();

  const [search, setSearch] = React.useState('');
  const [categoria, setCategoria] = React.useState('');
  const [alerta, setAlerta] = React.useState(() => searchParams.get('alerta') || '');

  // Wizard Criar / Editar (4 etapas, com autosave!)
  const [wizardOpen, setWizardOpen] = React.useState(false);
  const [wizardStep, setWizardStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [editing, setEditing] = React.useState<Insumo | null>(null);
  const [formDirty, setFormDirty] = React.useState(false);
  const [form, setForm] = React.useState<Record<string, string | boolean | string[]>>({
    nome: '',
    categoria: 'Reagentes',
    unidade: 'mL',
    localizacao: '',
    estoque_minimo: '1',
    quantidade_atual: '0',
    validade: '',
    lote: '',
    fornecedor: '',
    codigo_interno: '',
    fabricante: '',
    grau: '',
    concentracao_pct: '',
    estado_fisico: '',
    cas_numero: '',
    palavra_advertencia: '',
    pictogramas_ghs: [],
    frases_h: '',
    frases_p: '',
    fds_revisao: '',
    fds_data: '',
    ca_numero: '',
    ca_validade: '',
    ponto_fulgor_c: '',
    classe_nr20: '',
    temperatura_armazenagem: '',
    proteger_luz: false,
    proteger_umidade: false,
    atmosfera_inerte: false,
    formador_peroxido: false,
    intervalo_teste_peroxido_dias: '',
    controlado_anvisa: '',
    controlado_exercito: false,
    revisado: false,
    justificativa: '',
  });
  const [warningPrompt, setWarningPrompt] = React.useState<{ mensagem: string; avisos: Array<{ tipo: string; mensagem: string }> } | null>(null);

  // Modal Movimentação rápida
  const [movOpen, setMovOpen] = React.useState<{ item: Insumo; tipo: 'ENTRADA' | 'SAIDA' | 'DESCARTE' | 'REPORTE' } | null>(null);
  const [movForm, setMovForm] = React.useState({
    quantidade: '1',
    observacao: '',
    lote: '',
    validade: '',
    localizacao: '',
    destino_residuo: '',
    justificativa: '',
  });
  const [movWarnings, setMovWarnings] = React.useState<Array<{ tipo: string; mensagem: string }> | null>(null);

  // Modais de gestão: Locais, Relatórios/PF, Importar
  const [locaisOpen, setLocaisOpen] = React.useState(false);
  const [novoLocal, setNovoLocal] = React.useState({ nome: '', tipo: 'armario', capacidade_inflamaveis_l: '' });
  const [relatoriosOpen, setRelatoriosOpen] = React.useState(false);
  const [relMes, setRelMes] = React.useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [novoSinonimo, setNovoSinonimo] = React.useState({ nome: '', codigo: '' });
  const [importOpen, setImportOpen] = React.useState(false);
  const [importPreview, setImportPreview] = React.useState<{
    linhas: Array<{ linha: number; nome: string; status: string; mensagem: string; dados: Insumo }>;
    resumo: { novo: number; duplicado: number; repetido: number; erro: number };
  } | null>(null);

  const selectedId = routeId ? Number(routeId) : null;

  React.useEffect(() => {
    if (searchParams.get('novo') === '1') {
      openCreate();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const insumosQuery = useQuery({
    queryKey: ['insumos'],
    queryFn: () =>
      apiJson<{
        resumo: {
          total: number;
          abaixo_minimo: number;
          vencendo_30d: number;
          vencidos: number;
          pendentes_revisao: number;
          fds_pendentes: number;
          controlados: number;
          nr20: number;
          peroxido_alerta: number;
          ca_alerta: number;
        };
        itens: Insumo[];
      }>('/insumos'),
  });

  const locaisQuery = useQuery({
    queryKey: ['insumos-locais'],
    queryFn: () =>
      apiJson<
        Array<{
          id: number;
          nome: string;
          tipo: string;
          capacidade_inflamaveis_l: number | null;
          itens: number;
          volume_inflamaveis_l: number;
          acima_capacidade: boolean;
        }>
      >('/insumos/locais'),
    enabled: locaisOpen || wizardOpen || Boolean(movOpen),
  });

  const sinonimosQuery = useQuery({
    queryKey: ['insumos-sinonimos'],
    queryFn: () => apiJson<Array<{ id: number; nome: string; codigo: string; produto: string; lista: string }>>('/insumos/pf/sinonimos'),
    enabled: relatoriosOpen && isManager,
  });

  const selectedItem = React.useMemo(
    () => (selectedId ? insumosQuery.data?.itens.find((i) => i.id === selectedId) || null : null),
    [selectedId, insumosQuery.data?.itens]
  );

  const lotesQuery = useQuery({
    queryKey: ['insumo-lotes', selectedId],
    queryFn: () => apiJson<Insumo[]>(`/insumos/${selectedId}/lotes`),
    enabled: Boolean(selectedId),
  });

  const movsQuery = useQuery({
    queryKey: ['insumo-movs', selectedId],
    queryFn: () => apiJson<Insumo[]>(`/insumos/movimentacoes?insumo_id=${selectedId}&limite=60`),
    enabled: Boolean(selectedId),
  });

  const anexosQuery = useQuery({
    queryKey: ['insumo-anexos', selectedId],
    queryFn: () => apiJson<Insumo[]>(`/insumos/${selectedId}/anexos`),
    enabled: Boolean(selectedId),
  });

  const draft = useDraft('insumo-wizard', form, wizardOpen && !editing && formDirty);

  const invalidateInsumos = () => {
    queryClient.invalidateQueries({ queryKey: ['insumos'] });
    if (selectedId) {
      queryClient.invalidateQueries({ queryKey: ['insumo-lotes', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['insumo-movs', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['insumo-anexos', selectedId] });
    }
  };

  const openCreate = () => {
    setEditing(null);
    setWizardStep(1);
    setWarningPrompt(null);
    setFormDirty(false);
    setForm({
      nome: '',
      categoria: 'Reagentes',
      unidade: 'mL',
      localizacao: '',
      estoque_minimo: '1',
      quantidade_atual: '0',
      validade: '',
      lote: '',
      fornecedor: '',
      codigo_interno: '',
      fabricante: '',
      grau: '',
      concentracao_pct: '',
      estado_fisico: '',
      cas_numero: '',
      palavra_advertencia: '',
      pictogramas_ghs: [],
      frases_h: '',
      frases_p: '',
      fds_revisao: '',
      fds_data: '',
      ca_numero: '',
      ca_validade: '',
      ponto_fulgor_c: '',
      classe_nr20: '',
      temperatura_armazenagem: '',
      proteger_luz: false,
      proteger_umidade: false,
      atmosfera_inerte: false,
      formador_peroxido: false,
      intervalo_teste_peroxido_dias: '',
      controlado_anvisa: '',
      controlado_exercito: false,
      revisado: false,
      justificativa: '',
    });
    setWizardOpen(true);
  };

  const openEdit = (item: Insumo) => {
    setEditing(item);
    setWizardStep(1);
    setWarningPrompt(null);
    setFormDirty(false);
    setForm({
      nome: item.nome || '',
      categoria: item.categoria || 'Reagentes',
      unidade: item.unidade || 'mL',
      localizacao: item.localizacao || '',
      estoque_minimo: String(item.estoque_minimo ?? 0),
      quantidade_atual: String(item.quantidade_atual ?? 0),
      validade: item.validade ? String(item.validade).slice(0, 10) : '',
      lote: '',
      fornecedor: '',
      codigo_interno: item.codigo_interno || '',
      fabricante: item.fabricante || '',
      grau: item.grau || '',
      concentracao_pct: item.concentracao_pct != null ? String(item.concentracao_pct) : '',
      estado_fisico: item.estado_fisico || '',
      cas_numero: item.cas_numero || '',
      palavra_advertencia: item.palavra_advertencia || '',
      pictogramas_ghs: Array.isArray(item.pictogramas_ghs) ? item.pictogramas_ghs : [],
      frases_h: Array.isArray(item.frases_h) ? item.frases_h.join(', ') : '',
      frases_p: Array.isArray(item.frases_p) ? item.frases_p.join(', ') : '',
      fds_revisao: item.fds_revisao || '',
      fds_data: item.fds_data ? String(item.fds_data).slice(0, 10) : '',
      ca_numero: item.ca_numero || '',
      ca_validade: item.ca_validade ? String(item.ca_validade).slice(0, 10) : '',
      ponto_fulgor_c: item.ponto_fulgor_c != null ? String(item.ponto_fulgor_c) : '',
      classe_nr20: item.classe_nr20 || '',
      temperatura_armazenagem: item.temperatura_armazenagem || '',
      proteger_luz: Boolean(item.proteger_luz),
      proteger_umidade: Boolean(item.proteger_umidade),
      atmosfera_inerte: Boolean(item.atmosfera_inerte),
      formador_peroxido: Boolean(item.formador_peroxido),
      intervalo_teste_peroxido_dias: item.intervalo_teste_peroxido_dias != null ? String(item.intervalo_teste_peroxido_dias) : '',
      controlado_anvisa: item.controlado_anvisa || '',
      controlado_exercito: Boolean(item.controlado_exercito),
      revisado: item.status_revisao === 'revisado',
      justificativa: '',
    });
    setWizardOpen(true);
  };

  const setField = (k: string, v: string | boolean | string[]) => {
    setForm((prev) => ({ ...prev, [k]: v }));
    setFormDirty(true);
  };

  const saveInsumo = useMutation({
    mutationFn: async () => {
      if (!String(form.nome).trim()) throw new Error('Informe o nome do insumo.');
      const parseList = (s: string) =>
        s
          .split(/[,\n]+/)
          .map((x) => x.trim())
          .filter(Boolean);
      const payload: Record<string, unknown> = {
        nome: String(form.nome).trim(),
        categoria: form.categoria,
        unidade: String(form.unidade).trim() || 'un',
        localizacao: String(form.localizacao).trim() || null,
        estoque_minimo: Number(form.estoque_minimo) || 0,
        validade: form.validade ? String(form.validade) : null,
        codigo_interno: String(form.codigo_interno).trim() || null,
        fabricante: String(form.fabricante).trim() || null,
        grau: String(form.grau).trim() || null,
        concentracao_pct: form.concentracao_pct ? Number(form.concentracao_pct) : null,
        estado_fisico: String(form.estado_fisico).trim() || null,
      };
      if (!editing) {
        payload.quantidade_atual = Number(form.quantidade_atual) || 0;
        if (String(form.lote).trim()) payload.lote = String(form.lote).trim();
        if (String(form.fornecedor).trim()) payload.fornecedor = String(form.fornecedor).trim();
      }
      if (isManager) {
        payload.cas_numero = String(form.cas_numero).trim() || null;
        payload.palavra_advertencia = String(form.palavra_advertencia).trim() || null;
        payload.pictogramas_ghs = form.pictogramas_ghs;
        payload.frases_h = parseList(String(form.frases_h || ''));
        payload.frases_p = parseList(String(form.frases_p || ''));
        payload.fds_revisao = String(form.fds_revisao).trim() || null;
        payload.fds_data = form.fds_data ? String(form.fds_data) : null;
        payload.ca_numero = String(form.ca_numero).trim() || null;
        payload.ca_validade = form.ca_validade ? String(form.ca_validade) : null;
        payload.ponto_fulgor_c = form.ponto_fulgor_c !== '' ? Number(form.ponto_fulgor_c) : null;
        payload.classe_nr20 = String(form.classe_nr20).trim() || null;
        payload.temperatura_armazenagem = String(form.temperatura_armazenagem).trim() || null;
        payload.proteger_luz = Boolean(form.proteger_luz);
        payload.proteger_umidade = Boolean(form.proteger_umidade);
        payload.atmosfera_inerte = Boolean(form.atmosfera_inerte);
        payload.formador_peroxido = Boolean(form.formador_peroxido);
        payload.intervalo_teste_peroxido_dias = form.intervalo_teste_peroxido_dias ? Number(form.intervalo_teste_peroxido_dias) : null;
        payload.controlado_anvisa = String(form.controlado_anvisa).trim() || null;
        payload.controlado_exercito = Boolean(form.controlado_exercito);
        payload.revisado = Boolean(form.revisado);
      }
      if (String(form.justificativa).trim()) payload.justificativa = String(form.justificativa).trim();

      if (editing) {
        return apiJson<Insumo>(`/insumos/${editing.id}`, { method: 'PUT', body: payload });
      }
      return apiJson<Insumo>('/insumos', { method: 'POST', body: payload });
    },
    onSuccess: () => {
      toast.success(editing ? 'Insumo atualizado.' : 'Insumo cadastrado.');
      draft.clearDraft();
      setFormDirty(false);
      setWarningPrompt(null);
      setWizardOpen(false);
      invalidateInsumos();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409 && typeof err.detail === 'object' && err.detail !== null) {
        const d = err.detail as { mensagem?: string; avisos?: Array<{ tipo: string; mensagem: string }> };
        if (d.avisos?.length) {
          setWarningPrompt({ mensagem: d.mensagem || 'Avisos de segurança detectados.', avisos: d.avisos });
          return;
        }
      }
      toast.error(err);
    },
  });

  const submitMov = useMutation({
    mutationFn: async () => {
      if (!movOpen) return;
      const body: Record<string, unknown> = {
        tipo: movOpen.tipo,
        quantidade: Number(movForm.quantidade) || 0,
        observacao: movForm.observacao.trim() || null,
      };
      if (movOpen.tipo === 'ENTRADA') {
        if (movForm.lote.trim()) body.lote = movForm.lote.trim();
        if (movForm.validade) body.validade = movForm.validade;
        if (movForm.localizacao.trim()) body.localizacao = movForm.localizacao.trim();
      }
      if (movOpen.tipo === 'DESCARTE' && movForm.destino_residuo.trim()) {
        body.destino_residuo = movForm.destino_residuo.trim();
      }
      if (movForm.justificativa.trim()) body.justificativa = movForm.justificativa.trim();
      return apiJson(`/insumos/${movOpen.item.id}/movimentar`, { method: 'POST', body });
    },
    onSuccess: () => {
      toast.success('Movimentação registrada.');
      setMovOpen(null);
      setMovWarnings(null);
      invalidateInsumos();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409 && typeof err.detail === 'object' && err.detail !== null) {
        const d = err.detail as { avisos?: Array<{ tipo: string; mensagem: string }> };
        if (d.avisos?.length) {
          setMovWarnings(d.avisos);
          return;
        }
      }
      toast.error(err);
    },
  });

  const deleteInsumo = useMutation({
    mutationFn: (id: number) => apiJson(`/insumos/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Insumo excluído.');
      navigate('/insumos');
      invalidateInsumos();
    },
    onError: (err) => toast.error(err),
  });

  const uploadAnexo = async (tipo: 'fds' | 'certificado', file: File, loteId?: number) => {
    if (!selectedId) return;
    const fd = new FormData();
    fd.append('tipo', tipo);
    if (loteId) fd.append('lote_id', String(loteId));
    fd.append('file', file);
    try {
      await apiJson(`/insumos/${selectedId}/anexos`, { method: 'POST', body: fd });
      toast.success(tipo === 'fds' ? 'FDS anexada com sucesso.' : 'Certificado anexado.');
      invalidateInsumos();
    } catch (err) {
      toast.error(err);
    }
  };

  const openSignedAnexo = async (anexoId: number) => {
    try {
      const data = await apiJson<{ url: string }>(`/insumos/anexos/${anexoId}/link`);
      window.open(data.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err);
    }
  };

  const printGhsLabel = (item: Insumo) => {
    const win = window.open('', '_blank', 'width=540,height=440');
    if (!win) {
      toast.warning('Permita pop-ups para imprimir o rótulo.');
      return;
    }
    const pictos = (item.pictogramas_ghs || [])
      .map((c: string) => `<span style="display:inline-block;border:2px solid #e30613;padding:4px 7px;margin-right:4px;font-family:monospace;font-weight:700;">${c}</span>`)
      .join('');
    win.document.write(`<!doctype html><html><head><title>Rótulo GHS · ${item.nome}</title></head>
      <body style="font-family:Arial,sans-serif;padding:20px;color:#000;background:#fff;">
        <div style="border:2px solid #000;padding:16px;max-width:460px;">
          <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;">LEQM · Frasco Fracionado (NR-26 / NBR 14725)</div>
          <h1 style="margin:6px 0 4px;font-size:20px;">${String(item.nome)}</h1>
          <div style="font-size:12px;margin-bottom:10px;">CAS: ${item.cas_numero || '—'} · Concentração: ${item.concentracao_pct ?? '—'}% · Validade: ${formatDate(item.validade)}</div>
          ${item.palavra_advertencia ? `<div style="font-size:16px;font-weight:700;color:#e30613;margin-bottom:8px;">${String(item.palavra_advertencia).toUpperCase()}</div>` : ''}
          <div style="margin-bottom:10px;">${pictos || 'Sem pictogramas GHS registrados'}</div>
          ${(item.frases_h || []).length ? `<p style="font-size:11px;margin:4px 0;"><strong>Frases H:</strong> ${item.frases_h.join('; ')}</p>` : ''}
          ${(item.frases_p || []).length ? `<p style="font-size:11px;margin:4px 0;"><strong>Frases P:</strong> ${item.frases_p.join('; ')}</p>` : ''}
        </div>
        <script>window.print();</script>
      </body></html>`);
    win.document.close();
  };

  const filteredItems = React.useMemo(() => {
    const q = normalizeText(search);
    return (insumosQuery.data?.itens || []).filter((item) => {
      if (categoria && item.categoria !== categoria) return false;
      if (alerta === 'baixo' && !item.abaixo_minimo) return false;
      if (alerta === 'validade' && !item.vencendo && !item.vencido) return false;
      if (alerta === 'pendente' && !item.pendente_revisao) return false;
      if (alerta === 'fds' && !item.fds_pendente) return false;
      if (alerta === 'ca' && !['vencido', 'vencendo'].includes(item.ca_situacao)) return false;
      if (alerta === 'controlados' && !item.controlado) return false;
      if (alerta === 'nr20' && !item.nr20) return false;
      if (alerta === 'peroxido' && !item.peroxido_alerta) return false;
      if (q) {
        const hay = normalizeText(`${item.nome} ${item.cas_numero || ''} ${item.localizacao || ''} ${item.codigo_interno || ''}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [insumosQuery.data?.itens, search, categoria, alerta]);

  const r = insumosQuery.data?.resumo;

  return (
    <div>
      <PageHeader
        eyebrow="Laboratório & Segurança"
        title="Insumos"
        description="Controle de reagentes, EPIs e vidrarias por lote com conformidade NR-26, NR-06, NR-20 e Polícia Federal."
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary">
                  <MoreHorizontal className="h-4 w-4" />
                  Gestão e planilhas
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {isManager && (
                  <>
                    <DropdownMenuItem onSelect={() => setRelatoriosOpen(true)}>
                      <FileText className="h-4 w-4" />
                      Relatórios PGR / NR-20 / PF
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setLocaisOpen(true)}>
                      <FolderOpen className="h-4 w-4" />
                      Locais de armazenagem
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem onSelect={() => setImportOpen(true)}>
                  <Upload className="h-4 w-4" />
                  Importar planilha (.xlsx/.csv)
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => apiDownload('/insumos/exportar', 'insumos_leqm.xlsx').catch(toast.error)}>
                  <Download className="h-4 w-4" />
                  Exportar estoque (Excel)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Novo insumo
            </Button>
          </>
        }
      />

      {/* Faixa completa de KPIs clicáveis (corrigido: agora mostra Validade, Revisão e FDS!) */}
      {r && (
        <KpiStrip
          className="mb-6"
          items={[
            {
              label: 'Total de itens',
              value: r.total,
              onClick: () => setAlerta(''),
            },
            {
              label: 'Abaixo do mínimo',
              value: r.abaixo_minimo,
              tone: r.abaixo_minimo > 0 ? 'danger' : 'default',
              onClick: () => setAlerta(alerta === 'baixo' ? '' : 'baixo'),
            },
            {
              label: 'Vencendo ou vencidos',
              value: (r.vencendo_30d || 0) + (r.vencidos || 0),
              tone: (r.vencendo_30d || 0) + (r.vencidos || 0) > 0 ? 'warning' : 'default',
              onClick: () => setAlerta(alerta === 'validade' ? '' : 'validade'),
            },
            {
              label: 'Revisão / FDS pendentes',
              value: (r.pendentes_revisao || 0) + (r.fds_pendentes || 0),
              tone: (r.pendentes_revisao || 0) + (r.fds_pendentes || 0) > 0 ? 'review' : 'default',
              onClick: () => setAlerta(alerta === 'pendente' ? '' : 'pendente'),
            },
          ]}
        />
      )}

      {/* Barra de busca (CORRIGIDO: input funcional com id="ins-busca"!) e filtros */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <p className="text-[0.84375rem] font-medium text-fg-secondary tabular">
          {filteredItems.length} {filteredItems.length === 1 ? 'item exibido' : 'itens exibidos'}
        </p>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <SearchInput
            id="ins-busca"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder="Buscar nome, CAS, local…"
            className="sm:w-64"
          />
          <Select aria-label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)} className="sm:w-40">
            <option value="">Todas categorias</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Select aria-label="Alerta" value={alerta} onChange={(e) => setAlerta(e.target.value)} className="sm:w-52">
            <option value="">Todos os alertas</option>
            <option value="baixo">Abaixo do mínimo</option>
            <option value="validade">Vencendo ou vencidos</option>
            <option value="pendente">Pendentes de revisão</option>
            <option value="fds">FDS pendente</option>
            <option value="ca">CA vencido ou vencendo</option>
            <option value="controlados">Controlados (PF/Anvisa/Exército)</option>
            <option value="nr20">Inflamáveis (NR-20)</option>
            <option value="peroxido">Teste de peróxido vencido</option>
          </Select>
        </div>
      </div>

      {/* Tabela enxuta + mobile Card List */}
      <AdaptiveTable
        data={filteredItems}
        rowKey={(i) => i.id}
        loading={insumosQuery.isLoading}
        error={insumosQuery.error}
        onRetry={() => insumosQuery.refetch()}
        onRowClick={(i) => navigate(`/insumos/${i.id}`)}
        columns={[
          {
            key: 'nome',
            header: 'Insumo',
            render: (item) => {
              const flags: Array<{ label: string; tone: 'danger' | 'warning' | 'review' }> = [];
              if (item.controlado) flags.push({ label: 'Controlado', tone: 'danger' });
              if (item.pendente_revisao) flags.push({ label: 'Pendente revisão', tone: 'review' });
              if (item.nr20) flags.push({ label: 'NR-20', tone: 'warning' });
              if (item.fds_pendente) flags.push({ label: 'Sem FDS', tone: 'warning' });
              return (
                <div className="min-w-0 max-w-[34ch] space-y-1">
                  <p className="font-semibold text-fg truncate">{item.nome}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[0.75rem] text-fg-muted">{item.categoria}</span>
                    {item.cas_numero && <span className="font-mono text-[0.75rem] text-fg-muted">CAS {item.cas_numero}</span>}
                    {flags.slice(0, 2).map((fl) => (
                      <Badge key={fl.label} tone={fl.tone}>
                        {fl.label}
                      </Badge>
                    ))}
                    {flags.length > 2 && <span className="font-mono text-[0.72rem] text-fg-muted">+{flags.length - 2}</span>}
                  </div>
                </div>
              );
            },
          },
          {
            key: 'local',
            header: 'Localização',
            className: 'hidden lg:table-cell',
            render: (item) => <span className="text-fg-secondary">{item.localizacao || '—'}</span>,
          },
          {
            key: 'saldo',
            header: 'Saldo / mínimo',
            render: (item) => {
              const cur = Number(item.quantidade_atual || 0);
              const min = Number(item.estoque_minimo || 0);
              const pct = min > 0 ? Math.min(100, Math.round((cur / (min * 2)) * 100)) : cur > 0 ? 100 : 0;
              return (
                <div className="min-w-[130px] space-y-1">
                  <div className="flex items-baseline justify-between gap-2 font-mono text-[0.8125rem]">
                    <strong className={item.abaixo_minimo ? 'text-danger' : 'text-fg'}>
                      {cur} {item.unidade}
                    </strong>
                    <span className="text-[0.72rem] text-fg-muted">mín {min}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-border-soft overflow-hidden">
                    <div
                      className={cn('h-full rounded-full', item.abaixo_minimo ? 'bg-danger-solid' : 'bg-success-solid')}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            },
          },
          {
            key: 'validade',
            header: 'Validade',
            render: (item) =>
              item.validade ? (
                <Badge tone={item.vencido ? 'danger' : item.vencendo ? 'warning' : 'neutral'}>
                  {formatDate(item.validade)}
                </Badge>
              ) : (
                <span className="text-fg-muted">—</span>
              ),
          },
          {
            key: 'acoes',
            header: 'Ações',
            align: 'right',
            render: (item) => (
              <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={item.exige_revisao_para_saida}
                  title={item.exige_revisao_para_saida ? 'Controlado aguardando revisão técnica' : 'Registrar retirada'}
                  onClick={() => {
                    setMovWarnings(null);
                    setMovForm({ quantidade: '1', observacao: '', lote: '', validade: '', localizacao: item.localizacao || '', destino_residuo: '', justificativa: '' });
                    setMovOpen({ item, tipo: 'SAIDA' });
                  }}
                >
                  <Minus className="h-3.5 w-3.5" />
                  Uso
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`Mais ações para ${item.nome}`}>
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem
                      onSelect={() => {
                        setMovWarnings(null);
                        setMovForm({ quantidade: '1', observacao: '', lote: '', validade: '', localizacao: item.localizacao || '', destino_residuo: '', justificativa: '' });
                        setMovOpen({ item, tipo: 'ENTRADA' });
                      }}
                    >
                      <Plus className="h-4 w-4" />
                      Registrar entrada
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        setMovWarnings(null);
                        setMovForm({ quantidade: '1', observacao: '', lote: '', validade: '', localizacao: '', destino_residuo: '', justificativa: '' });
                        setMovOpen({ item, tipo: 'DESCARTE' });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                      Registrar descarte
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        setMovWarnings(null);
                        setMovForm({ quantidade: '0', observacao: '', lote: '', validade: '', localizacao: '', destino_residuo: '', justificativa: '' });
                        setMovOpen({ item, tipo: 'REPORTE' });
                      }}
                    >
                      <AlertTriangle className="h-4 w-4" />
                      Reportar problema
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => navigate(`/insumos/${item.id}`)}>
                      <FileText className="h-4 w-4" />
                      Lotes, GHS e histórico
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => printGhsLabel(item)}>
                      <Printer className="h-4 w-4" />
                      Imprimir rótulo GHS
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => openEdit(item)}>
                      <Pencil className="h-4 w-4" />
                      Editar cadastro
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ),
          },
        ]}
        renderMobileCard={(item) => (
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-fg">{item.nome}</p>
                <p className="text-[0.78125rem] text-fg-muted">
                  {item.categoria} {item.localizacao ? `· ${item.localizacao}` : ''}
                </p>
              </div>
              <span className={cn('font-mono text-[0.875rem] font-semibold shrink-0', item.abaixo_minimo ? 'text-danger' : 'text-fg')}>
                {item.quantidade_atual} {item.unidade}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {item.controlado && <Badge tone="danger">Controlado</Badge>}
              {item.pendente_revisao && <Badge tone="review">Revisão pendente</Badge>}
              {item.validade && (
                <Badge tone={item.vencido ? 'danger' : item.vencendo ? 'warning' : 'neutral'}>
                  Val. {formatDate(item.validade)}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
              <Button
                variant="primary"
                size="sm"
                disabled={item.exige_revisao_para_saida}
                onClick={() => {
                  setMovWarnings(null);
                  setMovForm({ quantidade: '1', observacao: '', lote: '', validade: '', localizacao: item.localizacao || '', destino_residuo: '', justificativa: '' });
                  setMovOpen({ item, tipo: 'SAIDA' });
                }}
              >
                − Uso
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMovWarnings(null);
                  setMovForm({ quantidade: '1', observacao: '', lote: '', validade: '', localizacao: item.localizacao || '', destino_residuo: '', justificativa: '' });
                  setMovOpen({ item, tipo: 'ENTRADA' });
                }}
              >
                + Entrada
              </Button>
              <Button variant="ghost" size="sm" onClick={() => navigate(`/insumos/${item.id}`)}>
                Detalhes
              </Button>
            </div>
          </div>
        )}
        empty={
          <EmptyState
            title="Nenhum insumo encontrado"
            description="Ajuste a busca ou filtros, ou cadastre o primeiro item do laboratório."
          />
        }
      />

      {/* Slide-Over Drawer: Detalhe completo do Insumo (4 abas limpas!) */}
      <Drawer
        open={Boolean(selectedId)}
        onOpenChange={(o) => !o && navigate('/insumos')}
        eyebrow={selectedItem ? `${selectedItem.categoria}${selectedItem.cas_numero ? ` · CAS ${selectedItem.cas_numero}` : ''}` : 'insumo'}
        title={selectedItem?.nome || 'Carregando…'}
        size="xl"
        headerActions={
          selectedItem && (
            <div className="flex items-center gap-1.5">
              <Button variant="secondary" size="sm" onClick={() => printGhsLabel(selectedItem)}>
                <Printer className="h-3.5 w-3.5" />
                Rótulo
              </Button>
              <Button variant="secondary" size="sm" onClick={() => openEdit(selectedItem)}>
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </Button>
            </div>
          )
        }
      >
        {!selectedItem ? (
          <p className="text-fg-muted py-6">Carregando insumo…</p>
        ) : (
          <Tabs defaultValue="resumo" className="space-y-4">
            <TabsList>
              <TabsTrigger value="resumo">Resumo &amp; GHS</TabsTrigger>
              <TabsTrigger value="lotes" count={lotesQuery.data?.length}>Lotes</TabsTrigger>
              <TabsTrigger value="movs" count={movsQuery.data?.length}>Histórico</TabsTrigger>
              <TabsTrigger value="fds" count={anexosQuery.data?.length}>FDS &amp; Anexos</TabsTrigger>
            </TabsList>

            <TabsContent value="resumo" className="space-y-5">
              {selectedItem.exige_revisao_para_saida && (
                <NoteBox tone="danger">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="h-4 w-4 text-danger shrink-0 mt-0.5" />
                    <span>
                      <strong>Produto controlado pendente de revisão técnica.</strong> Saídas ficam bloqueadas até a revisão de um gestor.
                    </span>
                  </div>
                </NoteBox>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border border-border-soft bg-inset p-4">
                <div>
                  <p className="text-[0.75rem] text-fg-muted">Saldo atual</p>
                  <p className="font-mono text-[1.125rem] font-semibold text-fg">
                    {selectedItem.quantidade_atual} {selectedItem.unidade}
                  </p>
                </div>
                <div>
                  <p className="text-[0.75rem] text-fg-muted">Estoque mínimo</p>
                  <p className="font-mono text-[1.125rem] font-semibold text-fg">
                    {selectedItem.estoque_minimo} {selectedItem.unidade}
                  </p>
                </div>
                <div>
                  <p className="text-[0.75rem] text-fg-muted">Localização</p>
                  <p className="text-[0.9375rem] font-medium text-fg">{selectedItem.localizacao || '—'}</p>
                </div>
              </div>

              {(selectedItem.pictogramas_ghs?.length > 0 || selectedItem.palavra_advertencia) && (
                <div className="space-y-2.5">
                  <h3 className="text-[0.875rem] font-semibold text-fg">Segurança Química (GHS / NR-26)</h3>
                  {selectedItem.palavra_advertencia && (
                    <Badge tone="danger">{selectedItem.palavra_advertencia}</Badge>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {(selectedItem.pictogramas_ghs || []).map((c: string) => ghsBadge(c))}
                  </div>
                  {selectedItem.frases_h?.length > 0 && (
                    <p className="text-[0.8125rem] text-fg-secondary">
                      <strong>Frases H:</strong> {selectedItem.frases_h.join(' · ')}
                    </p>
                  )}
                  {selectedItem.frases_p?.length > 0 && (
                    <p className="text-[0.8125rem] text-fg-secondary">
                      <strong>Frases P:</strong> {selectedItem.frases_p.join(' · ')}
                    </p>
                  )}
                </div>
              )}

              <dl className="divide-y divide-border-soft border-y border-border-soft text-[0.84375rem]">
                <div className="py-2.5 grid grid-cols-[150px_1fr] gap-2">
                  <dt className="text-fg-muted">Revisão técnica</dt>
                  <dd>
                    <Badge tone={selectedItem.pendente_revisao ? 'review' : 'success'}>
                      {selectedItem.pendente_revisao ? 'Pendente' : `Revisado${selectedItem.revisado_por_nome ? ` por ${selectedItem.revisado_por_nome}` : ''}`}
                    </Badge>
                  </dd>
                </div>
                <div className="py-2.5 grid grid-cols-[150px_1fr] gap-2">
                  <dt className="text-fg-muted">Polícia Federal</dt>
                  <dd className="text-fg">{selectedItem.pf?.nome ? `${selectedItem.pf.nome} (${selectedItem.pf.lista})` : 'Não controlado PF'}</dd>
                </div>
                <div className="py-2.5 grid grid-cols-[150px_1fr] gap-2">
                  <dt className="text-fg-muted">NR-20 / Inflamável</dt>
                  <dd className="text-fg">{selectedItem.nr20 ? selectedItem.classe_nr20 || 'Enquadrado NR-20' : 'Não inflamável'}</dd>
                </div>
                <div className="py-2.5 grid grid-cols-[150px_1fr] gap-2">
                  <dt className="text-fg-muted">Fabricante / Grau</dt>
                  <dd className="text-fg">{[selectedItem.fabricante, selectedItem.grau].filter(Boolean).join(' · ') || '—'}</dd>
                </div>
              </dl>

              {isAdmin && (
                <div className="pt-2">
                  <Button
                    variant="danger-outline"
                    size="sm"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Excluir insumo?',
                        message: `Remover "${selectedItem.nome}" e seus registros?`,
                        confirmText: 'Excluir',
                        danger: true,
                      });
                      if (ok) deleteInsumo.mutate(selectedItem.id);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir insumo
                  </Button>
                </div>
              )}
            </TabsContent>

            <TabsContent value="lotes" className="space-y-3">
              {(lotesQuery.data || []).length === 0 ? (
                <EmptyState title="Sem lotes cadastrados" description="Registre uma entrada para criar o primeiro lote." />
              ) : (
                <div className="divide-y divide-border-soft rounded-xl border border-border overflow-hidden">
                  {(lotesQuery.data || []).map((l) => (
                    <div key={l.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-surface">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-fg font-mono text-[0.84375rem]">
                          Lote {l.lote || `#${l.id}`} · {l.quantidade} {selectedItem.unidade}
                        </p>
                        <p className="text-[0.8125rem] text-fg-muted">
                          Validade: {formatDate(l.validade_efetiva || l.validade)} · Local: {l.local_nome || '—'}
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-fg underline cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        Anexar certificado (PDF)
                        <input
                          type="file"
                          accept="application/pdf"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) uploadAnexo('certificado', f, l.id);
                          }}
                        />
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="movs" className="space-y-2">
              {(movsQuery.data || []).length === 0 ? (
                <EmptyState title="Sem movimentações" description="Entradas, saídas e descartes aparecem aqui." />
              ) : (
                <div className="divide-y divide-border-soft border-y border-border-soft">
                  {(movsQuery.data || []).map((m) => (
                    <div key={m.id} className="py-3 flex items-start justify-between gap-3 text-[0.84375rem]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge tone={m.tipo === 'ENTRADA' ? 'success' : m.tipo === 'REPORTE' ? 'warning' : 'info'}>
                            {m.tipo}
                          </Badge>
                          <span className="font-mono font-semibold text-fg">
                            {m.quantidade} {m.unidade}
                          </span>
                          <span className="font-mono text-[0.75rem] text-fg-muted">→ saldo {m.saldo_apos}</span>
                        </div>
                        {m.observacao && <p className="text-fg-secondary mt-1">{m.observacao}</p>}
                        <p className="text-[0.75rem] text-fg-muted mt-0.5">
                          {m.usuario_nome} · {formatDate(m.criado_em, true)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="fds" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[0.84375rem] text-fg-muted">
                  Arquivos privados abertos por link assinado temporário.
                </p>
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border-strong bg-surface text-[0.8125rem] font-medium text-fg hover:bg-hover cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Enviar FDS (PDF)
                  <input
                    type="file"
                    accept="application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadAnexo('fds', f);
                    }}
                  />
                </label>
              </div>
              {(anexosQuery.data || []).length === 0 ? (
                <EmptyState title="Nenhum anexo enviado" description="Envie a FDS (NBR 14725) ou certificados de análise em PDF." />
              ) : (
                <div className="divide-y divide-border-soft rounded-xl border border-border overflow-hidden">
                  {(anexosQuery.data || []).map((a) => (
                    <div key={a.id} className="p-3.5 flex items-center justify-between gap-3 bg-surface">
                      <div className="min-w-0">
                        <p className="font-medium text-fg truncate">{a.nome_arquivo}</p>
                        <p className="font-mono text-[0.75rem] text-fg-muted uppercase">
                          {a.tipo} · {formatDate(a.criado_em)}
                        </p>
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => openSignedAnexo(a.id)}>
                        Abrir PDF
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </Drawer>

      {/* Wizard em 4 etapas para Cadastro / Edição (resolve sobrecarga de 45 campos + autosave!) */}
      <Modal
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        eyebrow={`etapa ${wizardStep} de ${isManager ? 4 : 2}`}
        title={editing ? `Editar: ${editing.nome}` : 'Novo insumo'}
        size="lg"
        dirty={formDirty}
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button
              variant="secondary"
              disabled={wizardStep === 1}
              onClick={() => setWizardStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
            >
              Anterior
            </Button>
            <div className="flex items-center gap-2">
              {wizardStep < (isManager ? 4 : 2) ? (
                <Button
                  variant="primary"
                  onClick={() => setWizardStep((s) => Math.min(isManager ? 4 : 2, s + 1) as 1 | 2 | 3 | 4)}
                >
                  Próxima etapa
                </Button>
              ) : (
                <Button variant="primary" loading={saveInsumo.isPending} onClick={() => saveInsumo.mutate()}>
                  {editing ? 'Salvar alterações' : 'Cadastrar insumo'}
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Indicador clicável das etapas */}
          <div className="flex flex-wrap gap-1.5 border-b border-border-soft pb-3">
            {[
              { n: 1 as const, label: '1. Identificação' },
              { n: 2 as const, label: '2. Estoque & Local' },
              ...(isManager
                ? [
                    { n: 3 as const, label: '3. FDS & GHS' },
                    { n: 4 as const, label: '4. NR-20 & Controlados' },
                  ]
                : []),
            ].map((st) => (
              <button
                key={st.n}
                type="button"
                onClick={() => setWizardStep(st.n)}
                className={cn(
                  'h-8 px-3 rounded-lg text-[0.8125rem] font-medium cursor-pointer transition-colors',
                  wizardStep === st.n ? 'bg-primary text-primary-fg' : 'bg-subtle text-fg-secondary hover:text-fg'
                )}
              >
                {st.label}
              </button>
            ))}
          </div>

          {!editing && draft.savedDraft && (
            <NoteBox tone="info" className="flex flex-wrap items-center justify-between gap-2">
              <span>Há um rascunho salvo deste cadastro.</span>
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

          {warningPrompt && (
            <NoteBox tone="warn" className="space-y-2">
              <p className="font-semibold">{warningPrompt.mensagem}</p>
              <ul className="list-disc pl-5 text-[0.8125rem]">
                {warningPrompt.avisos.map((a, i) => (
                  <li key={i}>{a.mensagem}</li>
                ))}
              </ul>
              <Field label="Justificativa para prosseguir" required>
                <Input
                  value={String(form.justificativa)}
                  onChange={(e) => setField('justificativa', e.target.value)}
                  placeholder="Explique o motivo ou medida de mitigação…"
                />
              </Field>
            </NoteBox>
          )}

          {wizardStep === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Nome do insumo" required className="sm:col-span-2">
                <Input value={String(form.nome)} onChange={(e) => setField('nome', e.target.value)} placeholder="Ex.: Acetona P.A." />
              </Field>
              <Field label="Categoria">
                <Select value={String(form.categoria)} onChange={(e) => setField('categoria', e.target.value)}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Unidade">
                <Input value={String(form.unidade)} onChange={(e) => setField('unidade', e.target.value)} placeholder="mL, g, un, par" />
              </Field>
              <Field label="Fabricante">
                <Input value={String(form.fabricante)} onChange={(e) => setField('fabricante', e.target.value)} />
              </Field>
              <Field label="Grau / Pureza">
                <Input value={String(form.grau)} onChange={(e) => setField('grau', e.target.value)} placeholder="P.A., HPLC, técnico" />
              </Field>
              <Field label="Código interno">
                <Input value={String(form.codigo_interno)} onChange={(e) => setField('codigo_interno', e.target.value)} className="font-mono" />
              </Field>
              <Field label="Concentração (%)">
                <Input type="number" step="0.01" value={String(form.concentracao_pct)} onChange={(e) => setField('concentracao_pct', e.target.value)} />
              </Field>
            </div>
          )}

          {wizardStep === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Local de armazenagem">
                <Input
                  list="ins-locais-list"
                  value={String(form.localizacao)}
                  onChange={(e) => setField('localizacao', e.target.value)}
                  placeholder="Armário de solventes, Prateleira B2…"
                />
                <datalist id="ins-locais-list">
                  {(locaisQuery.data || []).map((l) => (
                    <option key={l.id} value={l.nome} />
                  ))}
                </datalist>
              </Field>
              <Field label="Estoque mínimo">
                <Input type="number" step="any" value={String(form.estoque_minimo)} onChange={(e) => setField('estoque_minimo', e.target.value)} />
              </Field>
              {!editing && (
                <>
                  <Field label="Quantidade inicial">
                    <Input type="number" step="any" value={String(form.quantidade_atual)} onChange={(e) => setField('quantidade_atual', e.target.value)} />
                  </Field>
                  <Field label="Lote inicial">
                    <Input value={String(form.lote)} onChange={(e) => setField('lote', e.target.value)} />
                  </Field>
                </>
              )}
              <Field label="Validade">
                <Input type="date" value={String(form.validade)} onChange={(e) => setField('validade', e.target.value)} />
              </Field>
              {form.categoria === 'EPIs' && (
                <>
                  <Field label="Número CA (NR-06)">
                    <Input value={String(form.ca_numero)} onChange={(e) => setField('ca_numero', e.target.value)} className="font-mono" />
                  </Field>
                  <Field label="Validade do CA">
                    <Input type="date" value={String(form.ca_validade)} onChange={(e) => setField('ca_validade', e.target.value)} />
                  </Field>
                </>
              )}
            </div>
          )}

          {wizardStep === 3 && isManager && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Field label="Número CAS">
                  <Input value={String(form.cas_numero)} onChange={(e) => setField('cas_numero', e.target.value)} placeholder="67-64-1" className="font-mono" />
                </Field>
                <Field label="Palavra de advertência">
                  <Select value={String(form.palavra_advertencia)} onChange={(e) => setField('palavra_advertencia', e.target.value)}>
                    <option value="">Nenhuma</option>
                    <option value="Perigo">Perigo</option>
                    <option value="Atenção">Atenção</option>
                  </Select>
                </Field>
                <Field label="Data da FDS">
                  <Input type="date" value={String(form.fds_data)} onChange={(e) => setField('fds_data', e.target.value)} />
                </Field>
              </div>
              <Field label="Pictogramas GHS">
                <div className="flex flex-wrap gap-2">
                  {GHS_CODES.map((code) => {
                    const active = (form.pictogramas_ghs as string[]).includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          const list = form.pictogramas_ghs as string[];
                          setField('pictogramas_ghs', active ? list.filter((c) => c !== code) : [...list, code]);
                        }}
                        className={cn(
                          'h-9 px-3 rounded-lg border font-mono text-[0.78125rem] font-medium cursor-pointer transition-colors',
                          active ? 'bg-primary text-primary-fg border-primary' : 'bg-surface text-fg-secondary border-border-strong'
                        )}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <Field label="Frases H (separadas por vírgula)">
                <Textarea rows={2} value={String(form.frases_h)} onChange={(e) => setField('frases_h', e.target.value)} placeholder="H225, H319, H336" />
              </Field>
              <Field label="Frases P (separadas por vírgula)">
                <Textarea rows={2} value={String(form.frases_p)} onChange={(e) => setField('frases_p', e.target.value)} placeholder="P210, P280, P305+P351+P338" />
              </Field>
            </div>
          )}

          {wizardStep === 4 && isManager && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Ponto de fulgor (°C)">
                  <Input type="number" step="0.1" value={String(form.ponto_fulgor_c)} onChange={(e) => setField('ponto_fulgor_c', e.target.value)} />
                </Field>
                <Field label="Temperatura de armazenagem">
                  <Input value={String(form.temperatura_armazenagem)} onChange={(e) => setField('temperatura_armazenagem', e.target.value)} placeholder="Ambiente, 2–8°C, -20°C" />
                </Field>
                <Field label="Lista Anvisa (se aplicável)">
                  <Input value={String(form.controlado_anvisa)} onChange={(e) => setField('controlado_anvisa', e.target.value)} placeholder="A1, B1, C1…" />
                </Field>
                <Field label="Intervalo teste de peróxido (dias)">
                  <Input type="number" value={String(form.intervalo_teste_peroxido_dias)} onChange={(e) => setField('intervalo_teste_peroxido_dias', e.target.value)} />
                </Field>
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                {[
                  { k: 'proteger_luz', label: 'Proteger da luz' },
                  { k: 'proteger_umidade', label: 'Proteger da umidade' },
                  { k: 'atmosfera_inerte', label: 'Atmosfera inerte' },
                  { k: 'formador_peroxido', label: 'Formador de peróxido' },
                  { k: 'controlado_exercito', label: 'Controlado Exército' },
                  { k: 'revisado', label: 'Marcar como tecnicamente revisado' },
                ].map((ck) => (
                  <label key={ck.k} className="inline-flex items-center gap-2 text-[0.84375rem] text-fg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(form[ck.k])}
                      onChange={(e) => setField(ck.k, e.target.checked)}
                      className="h-4 w-4 accent-primary"
                    />
                    {ck.label}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Movimentação rápida */}
      <Modal
        open={Boolean(movOpen)}
        onOpenChange={(o) => !o && setMovOpen(null)}
        eyebrow={movOpen?.tipo}
        title={movOpen?.item.nome || ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setMovOpen(null)}>
              Cancelar
            </Button>
            <Button variant="primary" loading={submitMov.isPending} onClick={() => submitMov.mutate()}>
              Confirmar
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {movWarnings && (
            <NoteBox tone="warn" className="space-y-2">
              <ul className="list-disc pl-4 text-[0.8125rem]">
                {movWarnings.map((w, i) => (
                  <li key={i}>{w.mensagem}</li>
                ))}
              </ul>
              <Field label="Justificativa" required>
                <Input value={movForm.justificativa} onChange={(e) => setMovForm((f) => ({ ...f, justificativa: e.target.value }))} />
              </Field>
            </NoteBox>
          )}
          {movOpen?.tipo !== 'REPORTE' && (
            <Field label={`Quantidade (${movOpen?.item.unidade || ''})`} required>
              <Input
                type="number"
                step="any"
                min="0"
                value={movForm.quantidade}
                onChange={(e) => setMovForm((f) => ({ ...f, quantidade: e.target.value }))}
              />
            </Field>
          )}
          {movOpen?.tipo === 'ENTRADA' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Lote">
                <Input value={movForm.lote} onChange={(e) => setMovForm((f) => ({ ...f, lote: e.target.value }))} />
              </Field>
              <Field label="Validade">
                <Input type="date" value={movForm.validade} onChange={(e) => setMovForm((f) => ({ ...f, validade: e.target.value }))} />
              </Field>
            </div>
          )}
          {movOpen?.tipo === 'DESCARTE' && (
            <Field label="Destino do resíduo">
              <Input value={movForm.destino_residuo} onChange={(e) => setMovForm((f) => ({ ...f, destino_residuo: e.target.value }))} placeholder="Bombona orgânicos halogenados…" />
            </Field>
          )}
          <Field label="Observação">
            <Textarea rows={2} value={movForm.observacao} onChange={(e) => setMovForm((f) => ({ ...f, observacao: e.target.value }))} />
          </Field>
        </div>
      </Modal>

      {/* Modal Locais de armazenagem */}
      <Modal open={locaisOpen} onOpenChange={setLocaisOpen} title="Locais de armazenagem" size="md">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Input
              placeholder="Nome do local"
              value={novoLocal.nome}
              onChange={(e) => setNovoLocal((l) => ({ ...l, nome: e.target.value }))}
            />
            <Input
              type="number"
              placeholder="Cap. inflamáveis (L)"
              value={novoLocal.capacidade_inflamaveis_l}
              onChange={(e) => setNovoLocal((l) => ({ ...l, capacidade_inflamaveis_l: e.target.value }))}
            />
            <Button
              variant="primary"
              onClick={async () => {
                if (!novoLocal.nome.trim()) return;
                try {
                  await apiJson('/insumos/locais', {
                    method: 'POST',
                    body: {
                      nome: novoLocal.nome.trim(),
                      tipo: novoLocal.tipo,
                      capacidade_inflamaveis_l: novoLocal.capacidade_inflamaveis_l ? Number(novoLocal.capacidade_inflamaveis_l) : null,
                    },
                  });
                  setNovoLocal({ nome: '', tipo: 'armario', capacidade_inflamaveis_l: '' });
                  queryClient.invalidateQueries({ queryKey: ['insumos-locais'] });
                  toast.success('Local cadastrado.');
                } catch (err) {
                  toast.error(err);
                }
              }}
            >
              Adicionar
            </Button>
          </div>
          <div className="divide-y divide-border-soft border-y border-border-soft">
            {(locaisQuery.data || []).map((l) => (
              <div key={l.id} className="py-2.5 flex items-center justify-between gap-2 text-[0.84375rem]">
                <div>
                  <p className="font-medium text-fg">{l.nome}</p>
                  <p className="font-mono text-[0.75rem] text-fg-muted">
                    {l.itens} itens · Inflamáveis: {l.volume_inflamaveis_l}L
                    {l.capacidade_inflamaveis_l ? ` / ${l.capacidade_inflamaveis_l}L` : ''}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Excluir ${l.nome}`}
                  onClick={async () => {
                    try {
                      await apiJson(`/insumos/locais/${l.id}`, { method: 'DELETE' });
                      queryClient.invalidateQueries({ queryKey: ['insumos-locais'] });
                      toast.success('Local removido.');
                    } catch (err) {
                      toast.error(err);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4 text-danger" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Modal Relatórios de Conformidade & Sinônimos PF */}
      <Modal open={relatoriosOpen} onOpenChange={setRelatoriosOpen} title="Relatórios de conformidade e Polícia Federal" size="md">
        <div className="space-y-5">
          <div className="space-y-2.5">
            <h4 className="text-[0.875rem] font-semibold text-fg">Exportações regulatórias (.xlsx)</h4>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => apiDownload('/insumos/relatorios/pgr', 'inventario_pgr.xlsx').catch(toast.error)}>
                <Download className="h-3.5 w-3.5" /> Inventário PGR
              </Button>
              <Button variant="secondary" size="sm" onClick={() => apiDownload('/insumos/relatorios/nr20', 'inventario_nr20.xlsx').catch(toast.error)}>
                <Download className="h-3.5 w-3.5" /> Inventário NR-20
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Input type="month" value={relMes} onChange={(e) => setRelMes(e.target.value)} className="w-44" />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const [ano, mes] = relMes.split('-');
                  apiDownload(`/insumos/relatorios/controlados?ano=${ano}&mes=${Number(mes)}`, `controlados_${relMes}.xlsx`).catch(toast.error);
                }}
              >
                <Download className="h-3.5 w-3.5" /> Movimentação Controlados (SIPROQUIM)
              </Button>
            </div>
          </div>

          <div className="pt-4 border-t border-border-soft space-y-3">
            <h4 className="text-[0.875rem] font-semibold text-fg">Sinônimos Polícia Federal</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Input placeholder="Nome/Sinônimo" value={novoSinonimo.nome} onChange={(e) => setNovoSinonimo((s) => ({ ...s, nome: e.target.value }))} />
              <Input placeholder="Código PF" value={novoSinonimo.codigo} onChange={(e) => setNovoSinonimo((s) => ({ ...s, codigo: e.target.value }))} className="font-mono" />
              <Button
                variant="primary"
                onClick={async () => {
                  if (!novoSinonimo.nome.trim() || !novoSinonimo.codigo.trim()) return;
                  try {
                    await apiJson('/insumos/pf/sinonimos', { method: 'POST', body: novoSinonimo });
                    setNovoSinonimo({ nome: '', codigo: '' });
                    queryClient.invalidateQueries({ queryKey: ['insumos-sinonimos'] });
                    toast.success('Sinônimo adicionado.');
                  } catch (err) {
                    toast.error(err);
                  }
                }}
              >
                Salvar sinônimo
              </Button>
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-border-soft">
              {(sinonimosQuery.data || []).map((s) => (
                <div key={s.id} className="py-2 flex items-center justify-between text-[0.8125rem]">
                  <span>
                    <strong>{s.nome}</strong> → <span className="font-mono">{s.codigo}</span> ({s.produto})
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={async () => {
                      await apiJson(`/insumos/pf/sinonimos/${s.id}`, { method: 'DELETE' });
                      queryClient.invalidateQueries({ queryKey: ['insumos-sinonimos'] });
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal Importação com prévia */}
      <Modal
        open={importOpen}
        onOpenChange={(o) => {
          setImportOpen(o);
          if (!o) setImportPreview(null);
        }}
        title="Importar planilha de insumos"
        size="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" size="sm" onClick={() => apiDownload('/insumos/importar/modelo', 'modelo_insumos.xlsx').catch(toast.error)}>
              <Download className="h-3.5 w-3.5" /> Baixar modelo (.xlsx)
            </Button>
            <label className="inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-border-strong bg-surface text-[0.84375rem] font-medium cursor-pointer hover:bg-hover">
              <Upload className="h-4 w-4" />
              Selecionar .xlsx ou .csv
              <input
                type="file"
                accept=".xlsx,.csv"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const fd = new FormData();
                  fd.append('file', file);
                  try {
                    const prev = await apiJson<typeof importPreview>('/insumos/importar/previa', { method: 'POST', body: fd });
                    setImportPreview(prev);
                  } catch (err) {
                    toast.error(err);
                  }
                }}
              />
            </label>
          </div>

          {importPreview && (
            <div className="space-y-3">
              <NoteBox tone="info">
                Novos: <strong>{importPreview.resumo.novo}</strong> · Duplicados:{' '}
                <strong>{importPreview.resumo.duplicado}</strong> · Erros:{' '}
                <strong>{importPreview.resumo.erro}</strong>
              </NoteBox>
              <div className="max-h-60 overflow-y-auto rounded-lg border border-border divide-y divide-border-soft text-[0.8125rem]">
                {importPreview.linhas.map((l) => (
                  <div key={l.linha} className="px-3 py-2 flex items-center justify-between gap-2">
                    <span>
                      <span className="font-mono text-fg-muted">L{l.linha}</span> · <strong>{l.nome}</strong>
                    </span>
                    <Badge tone={l.status === 'novo' ? 'success' : l.status === 'erro' ? 'danger' : 'warning'}>
                      {l.status}
                    </Badge>
                  </div>
                ))}
              </div>
              <Button
                variant="primary"
                disabled={importPreview.resumo.novo === 0}
                onClick={async () => {
                  const novos = importPreview.linhas.filter((l) => l.status === 'novo').map((l) => l.dados);
                  try {
                    await apiJson('/insumos/importar', { method: 'POST', body: { itens: novos } });
                    toast.success(`${novos.length} insumo(s) importado(s)!`);
                    setImportOpen(false);
                    setImportPreview(null);
                    invalidateInsumos();
                  } catch (err) {
                    toast.error(err);
                  }
                }}
              >
                Confirmar importação ({importPreview.resumo.novo} novos)
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
