/* ==========================================================================
 * Catálogo de processos do SGCI. Processos, equipamentos e linhas de pesquisa
 * são lidos e gravados pela API; o estado em memória serve apenas à interface.
 * ========================================================================== */
'use strict';

/* ==========================================================================
 * 1. Domínio
 * ========================================================================== */

/** Etapas padrão para novos processos; registros existentes preservam sua etapa. */
const STAGES = Object.freeze([
  { ordem: 1, nome: 'Precursores & Preparo' },
  { ordem: 2, nome: 'Síntese' },
  { ordem: 3, nome: 'Purificação & Secagem' },
  { ordem: 4, nome: 'Caracterização' },
  { ordem: 5, nome: 'Aplicação & Testes' },
]);

/** Status de maturidade (indicador de gestão / inovação). `slug` → classe CSS. */
const STATUS = Object.freeze([
  { value: 'Padronizado (POP)', slug: 'pop',  kpi: 'padronizados' },
  { value: 'Em Otimização',     slug: 'otim', kpi: 'em otimização' },
  { value: 'Gargalo',           slug: 'garg', kpi: 'gargalo(s)' },
]);
const DEFAULT_NEW_STATUS = 'Em Otimização';

const TAG_PALETTE = ['var(--text-muted)'];

const ALL = '__all';
const API_PAGE_SIZE = 500;
const MAX_API_RECORDS = 20000;
let equipmentDirectory = [];
let remoteSnapshots = new Map();
let serverTagNames = new Set();
let persistQueue = Promise.resolve();
let catalogReady = false;

function buildSeed() {
  return { version: 2, seq: 0, tags: [], processos: [], execucoes: [] };
}

const Store = {
  load: buildSeed,
  save: scheduleRemoteSave,
  reset: buildSeed,
};

/* ==========================================================================
 * 4. Estado de UI + utilitários
 * ========================================================================== */
let db = Store.load();

/** Estado efêmero de interface (não persistido). */
const ui = {
  status: ALL,        // status de maturidade
  query: '',          // busca instantânea
  openId: null,       // processo aberto no drawer
  creatingTag: false, // input inline de "+ Nova linha/tag" visível
  selectedIds: new Set(),
};

let lastRemoved = null; // suporte a "Desfazer" ao remover tarefa
let flowchartCandidates = [];
let flowchartDecisions = [];
let currentRunId = null;

const $ = (sel, root = document) => root.querySelector(sel);
const els = {
  pageCount: $('#page-count'),
  overviewStats: $('#overview-stats'),
  tagTools: $('#tag-tools'),
  statusSelect: $('#status-select'),
  search: $('#search-input'),
  resultBar: $('#result-bar'),
  selectionBar: $('#selection-bar'),
  board: $('#process-board'),
  printExport: $('#print-export'),
  exportCsvOption: $('#export-csv-option'),
  printBoardOption: $('#print-board-option'),
  exportFlowchartOption: $('#export-flowchart-option'),
  exportSvgOption: $('#export-svg-option'),
  exportSelectedJsonOption: $('#export-selected-json-option'),
  drawer: $('#process-drawer'),
  drawerContent: $('#drawer-content'),
  modal: $('#process-modal'),
  form: $('#process-form'),
  formTodas: $('#f-todas'),
  formSteps: $('#f-passos-list'),
  flowchartModal: $('#flowchart-modal'),
  flowchartProcess: $('#flowchart-process-select'),
  flowchartDecisions: $('#flowchart-decisions'),
  runModal: $('#run-modal'),
  runContent: $('#run-content'),
  toast: $('#toast'),
};
const themeColor = token => getComputedStyle(document.documentElement).getPropertyValue(token).trim() || 'currentColor';

/** Escapa texto para inserção segura em HTML. */
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
/** Normaliza para busca: sem acentos, minúsculas. */
function normalize(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
const has = (text, nq) => normalize(text).includes(nq);
const pad = n => String(n).padStart(2, '0');
const uid = prefix => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const statusSlug = v => (STATUS.find(s => s.value === v) || STATUS[0]).slug;
const splitParams = s => String(s || '').split(';').map(x => x.trim()).filter(Boolean);
function taskEquipmentSummary(task) {
  if (task.equipamentos && task.equipamentos.length) return task.equipamentos.join('; ');
  if (task.sem_equipamento) return 'Não se aplica';
  return 'Não informado — confirmar antes de executar';
}
const getProcess = id => db.processos.find(p => p.id === id);
const tagColor = name => (db.tags.find(t => t.nome === name) || {}).cor || 'var(--text-muted)';
const isTyping = el => Boolean(el && el.closest && el.closest('input, textarea, select, [contenteditable="true"]'));

function setConnectionLabel(message, failed = false) {
  const label = document.querySelector('.topbar-note');
  if (!label) return;
  label.innerHTML = `<span class="online-dot${failed ? ' is-offline' : ''}"></span>${esc(message)}`;
}

function syncThemeFromParent() {
  try {
    const parentDocument = window.parent.document;
    const applyAppearance = () => {
      const theme = parentDocument.documentElement.dataset.theme;
      if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
      const density = parentDocument.documentElement.dataset.densidade;
      if (density === 'bancada') document.documentElement.dataset.densidade = density;
      else delete document.documentElement.dataset.densidade;
    };
    applyAppearance();
    new MutationObserver(applyAppearance).observe(parentDocument.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-densidade'],
    });
  } catch (error) {
    // The catalog can also be opened as a standalone page on a different origin.
  }
}

async function fetchApiJson(endpoint, options) {
  const response = await window.api.fetchProtected(endpoint, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload && payload.detail;
    throw new Error(typeof detail === 'string' ? detail : `Falha da API (${response.status}).`);
  }
  return payload;
}

async function fetchAllApiRecords(endpoint) {
  const records = [];
  let total = null;
  for (let skip = 0; skip < MAX_API_RECORDS; skip += API_PAGE_SIZE) {
    const response = await window.api.fetchProtected(`${endpoint}?skip=${skip}&limit=${API_PAGE_SIZE}`);
    const page = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = page && page.detail;
      throw new Error(typeof detail === 'string' ? detail : `Falha da API (${response.status}).`);
    }
    if (!Array.isArray(page)) throw new Error(`Resposta inválida ao carregar ${endpoint}.`);
    records.push(...page);
    const totalHeader = response.headers.get('X-Total-Count');
    total = totalHeader === null ? Number.NaN : Number(totalHeader);
    if (page.length < API_PAGE_SIZE || (Number.isFinite(total) && records.length >= total)) break;
  }
  if (records.length >= MAX_API_RECORDS && (!Number.isFinite(total) || total > MAX_API_RECORDS)) {
    throw new Error('O catálogo excede o limite de carregamento. Refine a consulta na API.');
  }
  return records;
}

function equipmentLabel(equipment) {
  return equipment.label || equipment.nome;
}

function equipmentIdsForNames(names) {
  const ids = [];
  for (const name of names || []) {
    const item = equipmentDirectory.find(equipment => equipment.label === name)
      || (equipmentDirectory.filter(equipment => normalize(equipment.nome) === normalize(name)).length === 1
        ? equipmentDirectory.find(equipment => normalize(equipment.nome) === normalize(name))
        : null);
    if (!item) throw new Error(`O equipamento “${name}” não foi encontrado na API. Atualize os dados e tente novamente.`);
    ids.push(item.id);
  }
  return [...new Set(ids)];
}

function equipmentNamesForIds(ids) {
  return (ids || []).map(id => {
    const equipment = equipmentDirectory.find(item => Number(item.id) === Number(id));
    return equipment ? equipment.label : `Equipamento #${id}`;
  });
}

function normalizeTask(task, index) {
  const legacySeed = JSON.stringify({
    titulo: task.titulo || '',
    instrucao_tecnica: task.instrucao_tecnica || '',
    parametros_criticos: task.parametros_criticos || [],
  });
  let legacyHash = 2166136261;
  for (let charIndex = 0; charIndex < legacySeed.length; charIndex += 1) {
    legacyHash ^= legacySeed.charCodeAt(charIndex);
    legacyHash = Math.imul(legacyHash, 16777619);
  }
  const equipmentIds = Array.isArray(task.equipamento_ids) ? task.equipamento_ids : [];
  const names = equipmentIds.length
    ? equipmentNamesForIds(equipmentIds)
    : Array.isArray(task.equipamentos) ? task.equipamentos.map(String) : [];
  return {
    id: String(task.id || `legacy-${(legacyHash >>> 0).toString(36)}`),
    ordem: Number(task.ordem) || index + 1,
    titulo: String(task.titulo || ''),
    instrucao_tecnica: String(task.instrucao_tecnica || ''),
    parametros_criticos: Array.isArray(task.parametros_criticos) ? task.parametros_criticos.map(String) : [],
    duracao_estimada: String(task.duracao_estimada || ''),
    equipamentos: names,
    equipamento_ids: equipmentIds.map(Number),
    sem_equipamento: Boolean(task.sem_equipamento),
    concluida_exemplo: Boolean(task.concluida_exemplo),
  };
}

function mapApiProcess(record) {
  const protocol = record.protocolo && typeof record.protocolo === 'object' ? record.protocolo : {};
  const equipments = Array.isArray(record.equipamentos) ? record.equipamentos : [];
  const protocolIds = Array.isArray(protocol.equipamento_ids) ? protocol.equipamento_ids.map(Number) : [];
  const linkedNames = [...new Set([
    ...equipments.map(item => equipmentDirectory.find(entry => Number(entry.id) === Number(item.id))?.label || item.nome),
    ...equipmentNamesForIds(protocolIds),
  ])];
  const processId = String(record.id);
  const tasks = Array.isArray(protocol.tarefas) ? protocol.tarefas.map(normalizeTask) : [];
  const runs = Array.isArray(protocol.execucoes) ? protocol.execucoes : [];

  return {
    id: processId,
    apiId: Number(record.id),
    codigo: String(protocol.codigo || `PRC-${String(record.id).padStart(3, '0')}`),
    titulo: String(record.nome_processo || 'Processo sem nome'),
    resumo_resultado: String(protocol.resumo_resultado || record.visao_geral || record.objetivo_fase || ''),
    todas_linhas: Boolean(protocol.todas_linhas),
    materiais: Array.isArray(protocol.materiais) ? protocol.materiais.map(String) : [],
    etapa: String(protocol.etapa || 'Não classificada'),
    status_maturidade: STATUS.some(item => item.value === protocol.status_maturidade)
      ? protocol.status_maturidade
      : DEFAULT_NEW_STATUS,
    responsavel: String(protocol.responsavel || record.responsavel || ''),
    tempo_estimado: String(protocol.tempo_estimado || ''),
    equipamentos_vinculados: linkedNames,
    tarefas: tasks,
    execucoes: runs.map(run => ({ ...run, processId })),
    criado_em: record.data_registro || '',
    atualizado_em: '',
    legado: {
      status: String(record.status || ''),
      responsavel: String(record.responsavel || ''),
      objetivo_fase: String(record.objetivo_fase || ''),
      visao_geral: String(record.visao_geral || ''),
      objetivos: String(record.objetivos || ''),
      equipe: String(record.equipe || ''),
      escopo: String(record.escopo || ''),
      definicao_processos: String(record.definicao_processos || ''),
      fluxograma_url: String(record.fluxograma_url || ''),
      detalhamento_etapas: String(record.detalhamento_etapas || ''),
      indicadores_desempenho: String(record.indicadores_desempenho || ''),
      melhorias_sugeridas: String(record.melhorias_sugeridas || ''),
      licoes_aprendidas: String(record.licoes_aprendidas || ''),
      anexos_url: String(record.anexos_url || ''),
      imagem_url: String(record.imagem_url || ''),
    },
  };
}

function protocolFor(process) {
  return {
    version: 1,
    schema_version: 2,
    codigo: process.codigo,
    equipamento_ids: equipmentIdsForProcess(process),
    etapa: process.etapa,
    status_maturidade: process.status_maturidade,
    todas_linhas: Boolean(process.todas_linhas),
    materiais: process.todas_linhas ? [] : [...new Set(process.materiais)],
    resumo_resultado: process.resumo_resultado || '',
    tempo_estimado: process.tempo_estimado || '',
    responsavel: process.responsavel || '',
    tarefas: process.tarefas.map(task => ({
      id: task.id,
      ordem: task.ordem,
      titulo: task.titulo,
      instrucao_tecnica: task.instrucao_tecnica || '',
      parametros_criticos: task.parametros_criticos || [],
      duracao_estimada: task.duracao_estimada || '',
      equipamento_ids: task.equipamento_ids && task.equipamento_ids.length
        ? task.equipamento_ids
        : equipmentIdsForNames(task.equipamentos || []),
      sem_equipamento: Boolean(task.sem_equipamento),
      concluida_exemplo: Boolean(task.concluida_exemplo),
    })),
    execucoes: db.execucoes.filter(run => String(run.processId) === String(process.id)),
  };
}

function equipmentIdsForProcess(process) {
  const ids = equipmentIdsForNames([...new Set(process.equipamentos_vinculados || [])]);
  process.tarefas.forEach(task => {
    if (task.equipamento_ids && task.equipamento_ids.length) ids.push(...task.equipamento_ids);
    else ids.push(...equipmentIdsForNames(task.equipamentos || []));
  });
  return [...new Set(ids)];
}

function processSignature(process) {
  return JSON.stringify({
    protocolo: protocolFor(process),
    equipamento_ids: equipmentIdsForProcess(process),
  });
}

async function loadRemoteCatalog() {
  const [processes, equipments, lines] = await Promise.all([
    fetchAllApiRecords('/processes/'),
    fetchAllApiRecords('/equipments/'),
    fetchAllApiRecords('/process-lines/'),
  ]);
  const sortedEquipments = equipments
    .filter(item => Number.isInteger(Number(item.id)) && item.nome)
    .map(item => ({ ...item, id: Number(item.id) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.id - b.id);
  equipmentDirectory = sortedEquipments.map(item => ({
    ...item,
    label: sortedEquipments.filter(entry => normalize(entry.nome) === normalize(item.nome)).length > 1
      ? `${item.nome} (ID ${item.id})`
      : item.nome,
  }));

  db = {
    version: 2,
    seq: 0,
    tags: lines.map(line => ({ id: String(line.id), nome: line.nome, cor: 'var(--text-muted)' })),
    processos: processes.map(mapApiProcess),
    execucoes: [],
  };
  serverTagNames = new Set(db.tags.map(tag => normalize(tag.nome)));
  db.execucoes = db.processos.flatMap(process => process.execucoes);
  db.processos.forEach(process => {
    const sequence = Number(process.codigo.match(/\d+$/)?.[0]);
    if (Number.isFinite(sequence)) db.seq = Math.max(db.seq, sequence);
    process.materiais.forEach(name => {
      if (!db.tags.some(tag => normalize(tag.nome) === normalize(name))) {
        db.tags.push({ id: uid('tag'), nome: name, cor: 'var(--text-muted)' });
      }
    });
    remoteSnapshots.set(process.id, processSignature(process));
  });
}

function replaceProcessId(process, apiRecord) {
  const oldId = process.id;
  const newId = String(apiRecord.id);
  process.id = newId;
  process.apiId = Number(apiRecord.id);
  process.codigo = String(apiRecord.protocolo?.codigo || `PRC-${String(apiRecord.id).padStart(3, '0')}`);
  process.execucoes.forEach(run => { run.processId = newId; });
  db.execucoes.forEach(run => { if (String(run.processId) === oldId) run.processId = newId; });
  if (ui.openId === oldId) ui.openId = newId;
  if (ui.selectedIds.delete(oldId)) ui.selectedIds.add(newId);
  remoteSnapshots.delete(oldId);
}

async function persistProcess(process) {
  for (const name of process.materiais) {
    if (serverTagNames.has(normalize(name))) continue;
    const line = await fetchApiJson('/process-lines/', {
      method: 'POST',
      body: JSON.stringify({ nome: name }),
    });
    serverTagNames.add(normalize(line.nome));
    if (!db.tags.some(tag => normalize(tag.nome) === normalize(line.nome))) {
      db.tags.push({ id: String(line.id), nome: line.nome, cor: 'var(--text-muted)' });
    }
  }
  const equipmentIds = equipmentIdsForProcess(process);
  const protocol = protocolFor(process);
  const creating = !Number.isInteger(process.apiId);
  const payload = creating
    ? {
        nome_processo: process.titulo,
        responsavel: process.responsavel || null,
        visao_geral: process.resumo_resultado || null,
        status: 'em_andamento',
        equipamento_ids: equipmentIds,
        protocolo: protocol,
      }
    : { equipamento_ids: equipmentIds, protocolo: protocol };
  const record = await fetchApiJson(creating ? '/processes/' : `/processes/${process.apiId}`, {
    method: creating ? 'POST' : 'PUT',
    body: JSON.stringify(payload),
  });
  if (creating) {
    replaceProcessId(process, record);
    renderAll();
  }
  remoteSnapshots.set(process.id, processSignature(process));
}

function scheduleRemoteSave(data) {
  setConnectionLabel('Sincronizando com a API…');
  persistQueue = persistQueue.catch(() => {}).then(async () => {
    for (const process of [...data.processos]) {
      const signature = processSignature(process);
      if (remoteSnapshots.get(process.id) === signature) continue;
      await persistProcess(process);
    }
    setConnectionLabel('Sincronizado com a API');
  });
  persistQueue.catch(error => {
    console.error('[Processos] Falha ao sincronizar com a API:', error);
    setConnectionLabel('Falha na sincronização', true);
    toast(`Alterações não sincronizadas: ${error.message}`);
  });
}

async function initializeCatalog() {
  catalogReady = false;
  setConnectionLabel('Sincronizando com a API…');
  try {
    remoteSnapshots = new Map();
    await loadRemoteCatalog();
  } catch (error) {
    console.error('[Processos] Falha ao carregar o catálogo:', error);
    if (els.board) {
      els.board.innerHTML = `<div class="empty-state"><h3>Não foi possível carregar os processos</h3><p>${esc(error.message)}. Verifique a conexão e tente atualizar.</p></div>`;
    }
    setConnectionLabel('API indisponível', true);
    return false;
  }

  catalogReady = true;
  try {
    renderAll();
  } catch (error) {
    catalogReady = false;
    console.error('[Processos] Falha ao renderizar o catálogo:', error);
    if (els.board) {
      els.board.innerHTML = '<div class="empty-state"><h3>Não foi possível exibir os processos</h3><p>Os dados foram carregados, mas houve um erro ao montar a tela. Consulte o console para mais detalhes.</p></div>';
    }
    setConnectionLabel('Falha ao exibir o catálogo', true);
    return false;
  }
  setConnectionLabel('Sincronizado com a API');
  return true;
}

/**
 * Destaca ocorrências da busca preservando o texto original (com acentos).
 * Mapeia cada unidade do texto normalizado de volta ao caractere de origem.
 */
function highlight(text, query) {
  const q = normalize(String(query || '').trim());
  if (!q) return esc(text);
  const chars = [...String(text ?? '')];
  let norm = '';
  const map = [];
  chars.forEach((c, i) => {
    const n = normalize(c);
    for (let k = 0; k < n.length; k++) { norm += n[k]; map.push(i); }
  });
  let out = '', last = 0, from = 0, idx;
  while ((idx = norm.indexOf(q, from)) !== -1) {
    const s = map[idx];
    const e = map[idx + q.length - 1] + 1;
    if (s >= last) {
      out += esc(chars.slice(last, s).join('')) + '<mark>' + esc(chars.slice(s, e).join('')) + '</mark>';
      last = e;
    }
    from = idx + q.length;
  }
  return out + esc(chars.slice(last).join(''));
}

/** Trecho curto em torno da ocorrência (para instruções longas). */
function snippet(text, nq, before = 28, after = 48) {
  const i = normalize(text).indexOf(nq);
  if (i < 0) return text;
  const start = Math.max(0, i - before);
  const end = Math.min(text.length, i + nq.length + after);
  return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}

/* ==========================================================================
 * 5. Seletores
 * ========================================================================== */
const matchStatus = p => ui.status === ALL || p.status_maturidade === ui.status;
const matchQuery = p => !ui.query.trim() || findMatch(p, normalize(ui.query.trim())) !== null;

/**
 * Onde a busca encontrou o termo. Retorna null se não encontrou.
 * `label` + `text` alimentam a dica "encontrado em…" na lista.
 */
function findMatch(p, nq) {
  if (has(p.titulo, nq) || has(p.codigo, nq) || has(p.resumo_resultado, nq)) return { field: 'head' };
  for (const eq of p.equipamentos_vinculados) if (has(eq, nq)) return { label: 'Equipamento', text: eq };
  for (const m of p.materiais) if (has(m, nq)) return { label: 'Linha', text: m };
  if (p.todas_linhas && has('todas as linhas', nq)) return { label: 'Linha', text: 'Todas as linhas' };
  if (has(p.responsavel, nq)) return { label: 'Responsável', text: p.responsavel };
  for (const t of p.tarefas) {
    const passo = `Passo ${pad(t.ordem)}`;
    if (has(t.titulo, nq)) return { label: passo, text: t.titulo };
    if (t.duracao_estimada && has(t.duracao_estimada, nq)) return { label: `${passo} · duração`, text: t.duracao_estimada };
    for (const prm of t.parametros_criticos) if (has(prm, nq)) return { label: `${passo} · parâmetro`, text: prm };
    for (const equipment of (t.equipamentos || [])) if (has(equipment, nq)) return { label: `${passo} · equipamento`, text: equipment };
    if (has(t.instrucao_tecnica, nq)) return { label: `${passo} · instrução`, text: snippet(t.instrucao_tecnica, nq) };
  }
  return null;
}

function filteredProcesses() {
  return db.processos
    .filter(p => matchStatus(p) && matchQuery(p))
    .sort((a, b) => a.codigo.localeCompare(b.codigo));
}

function selectedProcesses() {
  return db.processos
    .filter(p => ui.selectedIds.has(p.id))
    .sort((a, b) => a.codigo.localeCompare(b.codigo));
}

function exportProcesses() {
  return ui.selectedIds.size ? selectedProcesses() : filteredProcesses();
}

/* ==========================================================================
 * 6. Renderização
 * ========================================================================== */
function renderAll() {
  const list = filteredProcesses();
  els.pageCount.textContent = `${db.processos.length} processos`;
  renderOverviewStats();
  renderTagTools();
  renderStatusFilter();
  renderResultBar(list);
  renderSelectionBar(list);
  renderExportOptions(list);
  renderBoard(list);
  if (ui.openId) renderDrawer();
}

function tagChip(name, extra = '') {
  return `<span class="chip" data-tag="${esc(name)}"><span class="dot" style="--dot:${tagColor(name)}"></span>${esc(name)}${extra}</span>`;
}

const ALL_LINES_CHIP = '<span class="chip chip-all" title="Vale para todas as linhas de pesquisa"><span class="dot-all"></span>Todas as linhas</span>';
const lineChips = p => (p.todas_linhas ? ALL_LINES_CHIP : p.materiais.map(m => tagChip(m)).join(''));

function statusBadge(value) {
  return `<span class="status status--${statusSlug(value)}"><span class="status-dot"></span>${esc(value)}</span>`;
}

function renderTagTools() {
  if (!els.tagTools) return;

  els.tagTools.innerHTML = ui.creatingTag
    ? `<form class="tag-create" data-form="create-tag">
         <input class="input" name="tag" data-role="new-tag-input" placeholder="Nome da linha (Enter para criar)" autocomplete="off" aria-label="Nome da nova linha ou tag">
       </form>`
    : `<button type="button" class="tab-add" data-action="start-create-tag">Adicionar linha</button>`;

  if (ui.creatingTag) els.tagTools.querySelector('[data-role="new-tag-input"]').focus();
}

function renderOverviewStats() {
  const stepCount = db.processos.reduce((sum, process) => sum + process.tarefas.length, 0);
  const standardized = db.processos.filter(process => process.status_maturidade === 'Padronizado (POP)').length;
  const inProgress = db.processos.filter(process => process.status_maturidade !== 'Padronizado (POP)').length;
  const metrics = [
    { value: db.processos.length, label: 'processos cadastrados' },
    { value: stepCount, label: 'passos documentados' },
    { value: standardized, label: 'padronizados' },
    { value: inProgress, label: 'em acompanhamento' },
  ];
  els.overviewStats.innerHTML = metrics.map(metric => `
    <div class="overview-stat">
      <strong class="mono">${metric.value}</strong>
      <span>${metric.label}</span>
    </div>`).join('');
}

/** Filtro de maturidade com contagens que respeitam a busca. */
function renderStatusFilter() {
  if (!els.statusSelect) return;

  const base = db.processos.filter(matchQuery);
  const options = [{ value: ALL, label: 'Todos' }, ...STATUS.map(s => ({ value: s.value, label: s.value }))];
  els.statusSelect.innerHTML = options.map(o => {
    const n = o.value === ALL ? base.length : base.filter(p => p.status_maturidade === o.value).length;
    return `<option value="${esc(o.value)}" ${ui.status === o.value ? 'selected' : ''}>${esc(o.label)} (${n})</option>`;
  }).join('');
}

function renderResultBar(list) {
  const parts = [];
  if (ui.status !== ALL) parts.push(`status <b>${esc(ui.status)}</b>`);
  if (ui.query.trim()) parts.push(`busca <b class="mono">“${esc(ui.query.trim())}”</b>`);
  els.resultBar.innerHTML = parts.length
    ? `<span><b class="mono">${list.length}</b>/${db.processos.length} processos · ${parts.join(' · ')}</span>
       <button type="button" class="link-btn" data-action="clear-filters">Limpar filtros</button>`
    : '';
}

function renderSelectionBar(list) {
  const selectedVisible = list.filter(p => ui.selectedIds.has(p.id)).length;
  const allVisibleSelected = list.length > 0 && selectedVisible === list.length;
  const count = ui.selectedIds.size;
  const selectedLabel = `${count} ${count === 1 ? 'processo selecionado' : 'processos selecionados'}`;
  const visibleLabel = `${selectedVisible} neste filtro`;
  const selectVisibleLabel = list.length === 1
    ? 'Selecionar processo visível'
    : `Selecionar todos os ${list.length} processos visíveis`;

  els.selectionBar.innerHTML = `
    <label class="selection-select-all">
      <input type="checkbox" data-role="select-visible" aria-label="${selectVisibleLabel}"
             ${allVisibleSelected ? 'checked' : ''} ${list.length ? '' : 'disabled'}>
      ${list.length ? selectVisibleLabel : 'Nenhum processo visível para selecionar'}
    </label>
    <span class="selection-count">${count ? `${selectedLabel} · ${visibleLabel}` : 'Nenhum processo selecionado'}</span>
    ${count ? '<button type="button" class="link-btn selection-clear" data-action="clear-selection">Limpar seleção</button>' : ''}`;

  const selectVisible = els.selectionBar.querySelector('[data-role="select-visible"]');
  selectVisible.indeterminate = selectedVisible > 0 && selectedVisible < list.length;
}

function renderExportOptions(list) {
  const count = ui.selectedIds.size || list.length;
  const target = ui.selectedIds.size
    ? `selecionados (${ui.selectedIds.size})`
    : `resultados visíveis (${list.length})`;
  const hasSelection = ui.selectedIds.size > 0;
  const flowchartTarget = hasSelection
    ? `um dos selecionados (${ui.selectedIds.size})`
    : `um dos resultados visíveis (${list.length})`;

  els.exportCsvOption.textContent = `Planilha CSV + registros · ${target}`;
  els.printBoardOption.textContent = `Relatório PDF + registros · ${target}`;
  els.exportFlowchartOption.textContent = `Fluxograma SVG + resumo de execuções · ${flowchartTarget}`;
  els.exportSvgOption.textContent = `Ficha SVG + registros · ${target}`;
  els.exportSelectedJsonOption.textContent = `JSON + registros · ${hasSelection ? `selecionados (${ui.selectedIds.size})` : 'selecionados (0)'}`;
  els.exportCsvOption.disabled = count === 0;
  els.printBoardOption.disabled = count === 0;
  els.exportFlowchartOption.disabled = count === 0;
  els.exportSvgOption.disabled = count === 0;
  els.exportSelectedJsonOption.disabled = !hasSelection;
}

/** Visão principal: processos agrupados pelas etapas, ocultando etapas vazias. */
function renderBoard(list) {
  if (!list.length) { els.board.innerHTML = emptyState(); return; }
  const q = ui.query.trim();
  const stages = [...STAGES];
  if (list.some(process => !stages.some(stage => stage.nome === process.etapa))) {
    stages.push({ ordem: stages.length + 1, nome: 'Não classificada' });
  }
  list.map(process => process.etapa).filter(Boolean).forEach(name => {
    if (!stages.some(stage => stage.nome === name)) stages.push({ ordem: stages.length + 1, nome });
  });

  els.board.innerHTML = stages.map((stage, index) => {
    const items = list.filter(p => p.etapa === stage.nome);
    if (!items.length) return '';
    return `<section class="stage" id="stage-${index + 1}" data-stage="${index + 1}" aria-labelledby="stage-title-${index + 1}">
      <header class="stage-head">
        <span class="stage-index">${pad(index + 1)}</span>
        <div class="stage-heading">
          <h2 class="stage-title" id="stage-title-${index + 1}">${esc(stage.nome)}</h2>
          <span class="stage-count">${items.length} ${items.length === 1 ? 'processo' : 'processos'}</span>
        </div>
        <span class="stage-rule" aria-hidden="true"></span>
      </header>
      <div class="process-columns" aria-hidden="true">
        <span></span><span>Processo</span><span>Linhas de pesquisa</span><span>Maturidade</span><span>Passos / tempo</span><span></span>
      </div>
      <div class="process-list">${items.map(p => processRow(p, q)).join('')}</div>
    </section>`;
  }).join('');
}

function processRow(p, q) {
  const total = p.tarefas.length;
  const done = p.tarefas.filter(t => t.concluida_exemplo).length;
  const match = q ? findMatch(p, normalize(q)) : null;
  const shared = !p.todas_linhas && p.materiais.length > 1
    ? `<span class="shared mono" title="Um único processo servindo várias linhas — sem duplicação">⇄ compartilhado · ${p.materiais.length} linhas</span>`
    : '';
  const hint = match && match.label
    ? `<p class="match-hint"><span class="match-label mono">${esc(match.label)}</span><span>${highlight(match.text, q)}</span></p>`
    : '';

  const selected = ui.selectedIds.has(p.id);
  return `<article class="process ${ui.openId === p.id ? 'is-open' : ''} ${selected ? 'is-selected' : ''}" tabindex="0"
             data-action="open-process" data-process-id="${p.id}" aria-label="${esc(p.codigo)} ${esc(p.titulo)}">
    <label class="process-select">
      <input type="checkbox" data-role="process-select" data-process-id="${esc(p.id)}"
             aria-label="Selecionar ${esc(p.codigo)} ${esc(p.titulo)}" ${selected ? 'checked' : ''}>
      <span class="process-checkmark" aria-hidden="true"></span>
    </label>
    <div class="process-main">
      <div class="process-head">
        <span class="code mono">${highlight(p.codigo, q)}</span>
        <h3 class="process-title">${highlight(p.titulo, q)}</h3>
      </div>
      <p class="process-summary">${highlight(p.resumo_resultado, q)}</p>
      ${hint}
    </div>
    <div class="process-tags">
      <span class="mobile-meta-label">LINHA</span>
      ${lineChips(p)}${shared}
    </div>
    <div class="process-status">
      <span class="mobile-meta-label">MATURIDADE</span>
      ${statusBadge(p.status_maturidade)}
    </div>
    <dl class="process-meta">
      <div><dt>Passos</dt><dd class="mono">${total}</dd></div>
      <div><dt>Tempo total</dt><dd class="mono">${esc(p.tempo_estimado || '—')}</dd></div>
      ${done ? `<div class="mini-progress" title="${done}/${total} passos marcados na simulação de bancada"><span style="width:${Math.round(done / total * 100)}%"></span></div>` : ''}
    </dl>
    <span class="process-open-indicator" aria-hidden="true">
      <svg viewBox="0 0 20 20" fill="none"><path d="m8 5 5 5-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </span>
  </article>`;
}

function emptyState() {
  return `<div class="empty">
    <h3>Nenhum processo corresponde aos filtros</h3>
    <p>A busca considera título, código, equipamentos, responsável e o conteúdo das tarefas (incluindo equipamento por passo).</p>
    <div class="empty-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="clear-filters">Limpar filtros</button></div>
  </div>`;
}

/* ---------- Drawer ---------- */
function runDate(value) {
  return value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
}

function processRuns(processId) {
  return db.execucoes
    .filter(run => run.processId === processId)
    .slice()
    .sort((a, b) => new Date(a.startedAt) - new Date(b.startedAt));
}

function runStatusLabel(run) {
  return run.status === 'completed' ? 'Concluída' : run.status === 'interrupted' ? 'Interrompida' : 'Em andamento';
}

function visitStatusLabel(visit) {
  return visit.status === 'completed' ? 'concluída' : visit.status === 'deviation' ? 'desvio registrado' : 'em andamento';
}

function executionRecordLines(run, process) {
  const snapshot = run.process || {};
  const lines = [
    `Execução ${run.id} · ${runDate(run.startedAt)}`,
    `Protocolo: ${snapshot.titulo || process.titulo} · ${snapshot.etapa || process.etapa} · ${snapshot.statusMaturidade || 'maturidade não informada'}`,
    `Versão: ${runDate(snapshot.atualizadoEm)} · Linhas: ${(snapshot.linhasPesquisa || []).join(', ') || 'não informadas'} · Responsável: ${snapshot.responsavelProtocolo || 'não informado'}`,
    `Resultado esperado: ${snapshot.resultadoEsperado || 'não informado'} · Tempo previsto: ${snapshot.tempoEstimado || 'não informado'} · Equipamentos previstos: ${(snapshot.equipamentos || []).join(', ') || 'não informados'}`,
    `Status: ${runStatusLabel(run)} · Operador: ${run.operator || 'não informado'} · Amostra/lote: ${run.sampleId || 'não informado'}`,
    `Início: ${runDate(run.startedAt)} · Fim: ${runDate(run.finishedAt)} · Insumos/lotes: ${run.inputLots || 'não informados'} · Equipamentos usados: ${run.equipmentUsed || 'não informados'}`,
    `Resultado final: ${run.finalResult || 'não informado'}`,
  ];
  (run.steps || []).forEach(step => {
    lines.push(`${pad(step.ordem)} · ${step.titulo}${step.duracao_estimada ? ` · Previsto: ${step.duracao_estimada}` : ''}`);
    lines.push(`Equipamento(s) do passo: ${taskEquipmentSummary(step)}`);
    if (step.parametros_criticos && step.parametros_criticos.length) lines.push(`Parâmetros críticos: ${step.parametros_criticos.join('; ')}`);
    if (step.instrucao_tecnica) lines.push(`Instrução: ${step.instrucao_tecnica}`);
    const visits = step.visits || [];
    if (!visits.length) {
      lines.push('Ainda não iniciado');
      return;
    }
    visits.forEach((visit, index) => {
      lines.push(`Tentativa ${index + 1} · ${visitStatusLabel(visit)} · ${runDate(visit.startedAt)}–${runDate(visit.finishedAt)} · ${visit.actualDuration ? `Tempo real ${visit.actualDuration} · ` : ''}${visit.observation || 'Sem observações registradas'}`);
    });
  });
  (run.deviations || []).forEach(deviation => {
    const source = run.steps && run.steps[deviation.fromIndex];
    const target = deviation.toIndex === null ? null : run.steps && run.steps[deviation.toIndex];
    lines.push(`Desvio ${source ? pad(source.ordem) : deviation.fromIndex + 1} → ${target ? pad(target.ordem) : 'interrompido'} · ${runDate(deviation.recordedAt)} · ${deviation.operator}: ${deviation.reason}`);
  });
  return lines;
}

function printableRunHistory(p) {
  const runs = processRuns(p.id);
  if (!runs.length) {
    return `<section class="print-executions"><h3>Registros de execução</h3><p>Nenhuma execução registrada para este processo.</p></section>`;
  }
  return `<section class="print-executions">
    <h3>Registros de execução · ${runs.length}</h3>
    ${runs.map(run => {
      const steps = (run.steps || []).map(step => {
        const visits = (step.visits || []).map((visit, index) => `
          <div class="print-run-visit">
            <strong>Tentativa ${index + 1} · ${visitStatusLabel(visit)}</strong>
            <span>Início: ${runDate(visit.startedAt)} · Fim: ${runDate(visit.finishedAt)}${visit.actualDuration ? ` · Tempo real: ${esc(visit.actualDuration)}` : ''}</span>
            <p>${visit.observation ? esc(visit.observation) : 'Sem observações registradas.'}</p>
          </div>`).join('') || '<p>Sem tentativas registradas.</p>';
        return `<li>
          <strong>Passo ${pad(step.ordem)} · ${esc(step.titulo)}</strong>
          <p><b>Equipamento(s) do passo:</b> ${esc(taskEquipmentSummary(step))}</p>
          ${step.parametros_criticos && step.parametros_criticos.length ? `<p><b>Parâmetros do protocolo:</b> ${esc(step.parametros_criticos.join('; '))}</p>` : ''}
          ${step.instrucao_tecnica ? `<p><b>Instrução do protocolo:</b> ${esc(step.instrucao_tecnica)}</p>` : ''}
          ${visits}
        </li>`;
      }).join('');
      const deviations = (run.deviations || []).map(deviation => {
        const source = run.steps[deviation.fromIndex];
        const target = deviation.toIndex === null ? null : run.steps[deviation.toIndex];
        const from = source ? `Passo ${pad(source.ordem)} · ${esc(source.titulo)}` : `Passo ${deviation.fromIndex + 1}`;
        const to = target ? `Passo ${pad(target.ordem)} · ${esc(target.titulo)}` : 'Execução interrompida';
        return `<li><b>${from} → ${to}</b> · ${runDate(deviation.recordedAt)} · ${esc(deviation.operator)}<p>${esc(deviation.reason)}</p></li>`;
      }).join('');
      const snapshot = run.process || {};
      return `<article class="print-run">
        <h4>${esc(snapshot.codigo || p.codigo)} · Execução ${esc(run.id)}</h4>
        <p><b>Protocolo executado:</b> ${esc(snapshot.titulo || p.titulo)} · ${esc(snapshot.etapa || p.etapa)} · ${esc(snapshot.statusMaturidade || 'maturidade não informada')}</p>
        <p><b>Resultado esperado:</b> ${esc(snapshot.resultadoEsperado || 'não informado')} · <b>Linhas:</b> ${esc((snapshot.linhasPesquisa || []).join(', ') || 'não informadas')}</p>
        <p><b>Responsável pelo protocolo:</b> ${esc(snapshot.responsavelProtocolo || 'não informado')} · <b>Tempo previsto:</b> ${esc(snapshot.tempoEstimado || 'não informado')} · <b>Equipamentos previstos:</b> ${esc((snapshot.equipamentos || []).join(', ') || 'não informados')}</p>
        <p><b>Status:</b> ${runStatusLabel(run)} · <b>Executado por:</b> ${esc(run.operator || 'não informado')} · <b>Amostra/lote:</b> ${esc(run.sampleId || 'não informado')}</p>
        <p><b>Início:</b> ${runDate(run.startedAt)} · <b>Fim:</b> ${runDate(run.finishedAt)} · <b>Versão do protocolo:</b> ${runDate(snapshot.atualizadoEm)}</p>
        <p><b>Insumos/lotes:</b> ${esc(run.inputLots || 'não informados')} · <b>Equipamentos usados:</b> ${esc(run.equipmentUsed || 'não informados')}</p>
        ${run.finalResult ? `<p><b>Resultado final:</b> ${esc(run.finalResult)}</p>` : '<p><b>Resultado final:</b> não informado</p>'}
        <h5>Etapas e tentativas</h5><ol>${steps || '<li>O snapshot não contém passos.</li>'}</ol>
        ${deviations ? `<h5>Desvios e retrabalhos</h5><ul>${deviations}</ul>` : '<p><b>Desvios:</b> nenhum registrado.</p>'}
      </article>`;
    }).join('')}
  </section>`;
}

function renderExecutionSection(p) {
  const runs = processRuns(p.id).reverse();
  const recentRuns = runs.slice(0, 5);
  const runRows = recentRuns.map(run => {
    const active = run.status === 'active';
    const completed = run.status === 'completed';
    const completedSteps = (run.steps || []).filter(step =>
      (step.visits || []).some(visit => visit.status === 'completed')).length;
    const totalSteps = (run.steps || []).length;
    const status = runStatusLabel(run);
    return `<article class="run-record">
      <div class="run-record-main">
        <span class="run-status ${active ? 'is-active' : completed ? 'is-complete' : 'is-interrupted'}">${status}</span>
        <strong>${esc(run.operator || 'Operador não informado')}</strong>
        <span>${esc(run.sampleId || 'Sem amostra/lote')} · ${runDate(run.startedAt)}</span>
        ${active ? `<span class="mono">${completedSteps}/${totalSteps} passos concluídos</span>` : ''}
      </div>
      <button type="button" class="btn btn-secondary btn-sm" data-action="${active ? 'resume-run' : 'view-run'}" data-run-id="${esc(run.id)}">
        ${active ? 'Continuar' : 'Ver registro'}
      </button>
    </article>`;
  }).join('');

  return `<section class="drawer-section" aria-label="Execuções do laboratório">
    <div class="section-head run-section-head">
      <div>
        <h3 class="section-label">Execução guiada</h3>
        <span class="mono muted">${runs.length} ${runs.length === 1 ? 'registro' : 'registros'}</span>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-action="start-run" data-process-id="${esc(p.id)}" ${p.tarefas.length ? '' : 'disabled'}>
        Iniciar execução
      </button>
    </div>
    <p class="run-section-note">Registre quem executou, a amostra, observações e eventuais retrabalhos. O histórico é sincronizado com a API.</p>
    <div class="run-history">${runRows || '<p class="timeline-empty">Nenhuma execução registrada para este processo.</p>'}</div>
  </section>`;
}

function renderLegacyDetails(process) {
  const fields = [
    ['Status anterior', process.legado.status],
    ['Objetivo da fase', process.legado.objetivo_fase],
    ['Visão geral', process.legado.visao_geral],
    ['Objetivos', process.legado.objetivos],
    ['Equipe', process.legado.equipe],
    ['Escopo', process.legado.escopo],
    ['Definição do processo', process.legado.definicao_processos],
    ['Etapas registradas anteriormente', process.legado.detalhamento_etapas],
    ['Indicadores', process.legado.indicadores_desempenho],
    ['Melhorias sugeridas', process.legado.melhorias_sugeridas],
    ['Lições aprendidas', process.legado.licoes_aprendidas],
    ['Fluxograma', process.legado.fluxograma_url],
    ['Anexos', process.legado.anexos_url],
  ].filter(([, value]) => value);
  if (!fields.length) return '';

  return `<section class="drawer-section legacy-section" aria-label="Dados anteriores do processo">
    <h3 class="section-label">Dados existentes do processo</h3>
    <dl class="legacy-fields">${fields.map(([label, value]) => `
      <div><dt>${esc(label)}</dt><dd class="pre-wrap">${esc(value)}</dd></div>`).join('')}
    </dl>
  </section>`;
}

function renderDrawer() {
  const p = getProcess(ui.openId);
  if (!p) { closeDrawer(); return; }

  // Preserva scroll e foco entre re-renderizações (ex.: ao marcar um checkbox).
  const scroller = els.drawerContent;
  const prevScroll = scroller.scrollTop;
  const active = document.activeElement;
  const focusKey = active && scroller.contains(active) ? active.dataset.focusKey : null;

  const total = p.tarefas.length;
  const done = p.tarefas.filter(t => t.concluida_exemplo).length;
  const pct = total ? Math.round(done / total * 100) : 0;
  const stage = STAGES.find(s => s.nome === p.etapa);
  const q = ui.query.trim();
  const linkable = db.tags.filter(t => !p.materiais.includes(t.nome));

  scroller.innerHTML = `
    <header class="drawer-head">
      <div class="drawer-topline">
        <span class="mono">${esc(p.codigo)}</span><span class="sep">/</span>
        <span class="mono">${pad(stage ? stage.ordem : 0)} ${esc(p.etapa)}</span>
        <div class="drawer-head-actions">
          <details class="export-menu drawer-export-menu">
            <summary class="btn btn-secondary btn-sm" aria-label="Exportar este processo">
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3v9m0 0 3-3m-3 3L7 9M4 13v3h12v-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              Exportar
            </summary>
            <div class="export-options" aria-label="Formatos para este processo">
              <button type="button" data-action="export-process-pdf">Relatório completo · PDF</button>
              <button type="button" data-action="export-process-csv">Dados e registros · CSV</button>
              <button type="button" data-action="export-process-flowchart">Fluxograma · SVG + resumo</button>
              <button type="button" data-action="export-process-svg">Ficha completa · SVG</button>
              <button type="button" data-action="export-process-json">Backup completo · JSON</button>
            </div>
          </details>
          <button type="button" class="icon-btn drawer-close" data-action="close-drawer" data-focus-key="close" aria-label="Fechar painel">×</button>
        </div>
      </div>
      <h2 class="drawer-title" id="drawer-title">${esc(p.titulo)}</h2>

      <div class="drawer-props">
        <label class="prop">
          <span class="prop-label">Status de maturidade</span>
          <span class="status-select-wrap status--${statusSlug(p.status_maturidade)}">
            <span class="status-dot"></span>
            <select data-role="status-select" data-focus-key="status" aria-label="Alterar status de maturidade">
              ${STATUS.map(s => `<option value="${esc(s.value)}" ${s.value === p.status_maturidade ? 'selected' : ''}>${esc(s.value)}</option>`).join('')}
            </select>
          </span>
        </label>
        <div class="prop"><span class="prop-label">Responsável</span><span class="prop-value">${esc(p.responsavel || '—')}</span></div>
        <div class="prop"><span class="prop-label">Tempo estimado</span><span class="prop-value mono">${esc(p.tempo_estimado || '—')}</span></div>
      </div>

      <div class="exec">
        <div class="exec-row">
          <span class="prop-label">Simulação de bancada</span>
          <span class="exec-count mono">${done}/${total} passos · ${pct}%</span>
          ${done ? '<button type="button" class="link-btn" data-action="reset-progress" data-focus-key="reset-progress">zerar</button>' : ''}
        </div>
        <div class="progress ${pct === 100 ? 'is-complete' : ''}" role="progressbar" aria-label="Progresso da execução" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
          <span style="width:${pct}%"></span>
        </div>
      </div>
    </header>

    <section class="drawer-section" aria-label="Vínculos">
      <div class="section-head">
        <h3 class="section-label">Linhas de pesquisa</h3>
        <label class="switch">
          <input type="checkbox" data-role="scope-toggle" data-focus-key="scope" ${p.todas_linhas ? 'checked' : ''}>
          <span class="switch-ui" aria-hidden="true"></span>Todas as linhas
        </label>
      </div>
      ${p.todas_linhas
        ? '<p class="scope-note">Vale para todas as linhas de pesquisa, inclusive as criadas depois.</p>'
        : `<div class="chip-row">
        ${p.materiais.map(m => tagChip(m, `<button type="button" class="chip-x" data-action="unlink-tag" data-tag="${esc(m)}" aria-label="Desvincular ${esc(m)}">×</button>`)).join('')}
        <form class="chip-add" data-form="link-tag">
          <input class="input" name="tag" list="tag-options" placeholder="+ vincular linha" data-focus-key="link-tag" autocomplete="off" aria-label="Vincular linha de pesquisa">
          <datalist id="tag-options">${linkable.map(t => `<option value="${esc(t.nome)}"></option>`).join('')}</datalist>
        </form>
      </div>`}
      <h3 class="section-label section-label--spaced">Equipamentos gerais vinculados</h3>
      <p class="hint">A atribuição de equipamento por passo aparece na sequência abaixo.</p>
      <div class="chip-row">
        ${p.equipamentos_vinculados.length
          ? p.equipamentos_vinculados.map(e => `<span class="chip chip-equip mono">${highlight(e, q)}</span>`).join('')
          : '<span class="muted">Nenhum equipamento vinculado.</span>'}
      </div>
    </section>

    <section class="drawer-section" aria-label="Resultado esperado">
      <h3 class="section-label">Resultado esperado / objetivo</h3>
      <div class="objective">${p.resumo_resultado ? highlight(p.resumo_resultado, q) : '<span class="muted">Sem descrição.</span>'}</div>
    </section>

    ${renderLegacyDetails(p)}
    ${renderExecutionSection(p)}

    <section class="drawer-section" aria-label="Linha cronológica">
      <div class="section-head">
        <h3 class="section-label">Linha cronológica</h3>
        <span class="mono muted">Tempo total · ${esc(p.tempo_estimado || 'não informado')}</span>
      </div>
      ${total
        ? `<ol class="timeline">${p.tarefas.map(t => `
            <li class="timeline-item">
              <span class="timeline-step">${pad(t.ordem)} · ${highlight(t.titulo, q)}</span>
              <span class="timeline-duration">${t.duracao_estimada ? `Duração estimada · ${esc(t.duracao_estimada)}` : 'Duração não informada'}</span>
            </li>`).join('')}</ol>`
        : '<p class="timeline-empty">Adicione passos para montar a linha cronológica.</p>'}
    </section>

    <section class="drawer-section" aria-label="Tarefas do POP">
      <div class="section-head">
        <h3 class="section-label">Sequência de tarefas · POP</h3>
        <span class="mono muted">${total} ${total === 1 ? 'passo' : 'passos'}</span>
      </div>
      <ol class="tasks">
        ${total ? p.tarefas.map(t => taskItem(t, q)).join('') : '<li class="tasks-empty">Nenhum passo cadastrado ainda.</li>'}
      </ol>

      <form class="add-task" data-form="add-task">
        <div class="add-task-head">
          <span>+ Adicionar tarefa / passo</span>
          <span class="mono muted">#${pad(total + 1)}</span>
        </div>
        <div class="add-task-grid">
          <input class="input" name="titulo" placeholder="Título do passo" data-focus-key="add-titulo" autocomplete="off" aria-label="Título do novo passo">
          <input class="input mono" name="duracao" placeholder="Duração: 15 min" data-focus-key="add-duration" autocomplete="off" aria-label="Duração estimada do novo passo">
          <input class="input mono" name="parametros" placeholder="Parâmetros: 3000 rpm; 15 min" data-focus-key="add-params" autocomplete="off" aria-label="Parâmetros críticos separados por ponto e vírgula">
        </div>
        <div class="prop-field">
          ${renderEquipmentChecklist('equipamentos')}
          <span class="hint">Selecione todos os equipamentos usados neste passo ou marque “Não se aplica”.</span>
          <span class="field-error" data-equipment-error hidden>Selecione ao menos um equipamento ou marque “Não se aplica”.</span>
        </div>
        <textarea class="input" name="instrucao" rows="2" placeholder="Instrução técnica (opcional)" data-focus-key="add-instr" aria-label="Instrução técnica"></textarea>
        <div class="add-task-foot">
          <span class="hint">Separe parâmetros com “;” — a vírgula fica livre para decimais (0,1 M).</span>
          <button type="submit" class="btn btn-secondary btn-sm">Adicionar passo</button>
        </div>
      </form>
    </section>`;

  scroller.scrollTop = prevScroll;
  if (focusKey) {
    const target = scroller.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`);
    if (target) target.focus({ preventScroll: true });
  }
}

function taskItem(t, q) {
  const nq = normalize(q);
  const isMatch = q && [t.titulo, t.instrucao_tecnica, t.duracao_estimada, ...t.parametros_criticos, ...(t.equipamentos || [])].some(s => has(s, nq));
  return `<li class="task ${t.concluida_exemplo ? 'is-done' : ''} ${isMatch ? 'is-match' : ''}" data-task-id="${t.id}">
    <label class="check">
      <input type="checkbox" data-role="task-check" data-task-id="${t.id}" data-focus-key="chk-${t.id}"
             ${t.concluida_exemplo ? 'checked' : ''} aria-label="Marcar passo ${t.ordem} como executado">
      <span class="check-box" aria-hidden="true"></span>
    </label>
    <div class="task-body">
      <div class="task-head">
        <span class="task-num mono">${pad(t.ordem)}</span>
        <h4 class="task-title">${highlight(t.titulo, q)}</h4>
        <button type="button" class="icon-btn icon-btn-sm task-remove" data-action="remove-task" data-task-id="${t.id}" aria-label="Remover passo ${t.ordem}">×</button>
      </div>
      ${t.duracao_estimada || t.parametros_criticos.length ? `<div class="params">
        ${t.duracao_estimada ? `<span class="param mono">Duração · ${esc(t.duracao_estimada)}</span>` : ''}
        ${t.parametros_criticos.map(x => `<span class="param mono">${highlight(x, q)}</span>`).join('')}
      </div>` : ''}
      <p class="task-equipment ${t.equipamentos && t.equipamentos.length || t.sem_equipamento ? '' : 'task-equipment--missing'}">
        <strong>Equipamento do passo:</strong> ${highlight(taskEquipmentSummary(t), q)}
      </p>
      ${t.instrucao_tecnica ? `<p class="task-instr">${highlight(t.instrucao_tecnica, q)}</p>` : ''}
    </div>
  </li>`;
}

function getRun(id) {
  return db.execucoes.find(run => run.id === id);
}

function createRunVisit() {
  return {
    startedAt: new Date().toISOString(),
    finishedAt: null,
    status: 'active',
    observation: '',
    actualDuration: '',
  };
}

function ensureRunVisit(run, stepIndex) {
  const step = run.steps[stepIndex];
  if (!Array.isArray(step.visits)) step.visits = [];
  let visit = step.visits[step.visits.length - 1];
  if (!visit || visit.status !== 'active') {
    visit = createRunVisit();
    step.visits.push(visit);
  }
  return visit;
}

function completedRunStepCount(run) {
  return run.steps.filter(step =>
    (step.visits || []).some(visit => visit.status === 'completed')).length;
}

function executionSnapshot(p) {
  return {
    codigo: p.codigo,
    titulo: p.titulo,
    etapa: p.etapa,
    linhasPesquisa: p.todas_linhas ? ['Todas as linhas'] : [...p.materiais],
    statusMaturidade: p.status_maturidade,
    responsavelProtocolo: p.responsavel || '',
    atualizadoEm: p.atualizado_em || '',
    resultadoEsperado: p.resumo_resultado || '',
    tempoEstimado: p.tempo_estimado || '',
    equipamentos: [...p.equipamentos_vinculados],
    tarefas: p.tarefas.map(task => ({
      id: task.id,
      ordem: task.ordem,
      titulo: task.titulo,
      instrucao_tecnica: task.instrucao_tecnica || '',
      parametros_criticos: [...task.parametros_criticos],
      duracao_estimada: task.duracao_estimada || '',
      equipamentos: [...(task.equipamentos || [])],
      sem_equipamento: Boolean(task.sem_equipamento),
    })),
  };
}

function openRunSetup(processId) {
  const p = getProcess(processId);
  if (!p || !p.tarefas.length) {
    toast('Adicione passos ao processo antes de iniciar uma execução');
    return;
  }
  currentRunId = null;
  els.runContent.innerHTML = `
    <header class="modal-head">
      <div>
        <span class="modal-kicker mono">${esc(p.codigo)} · Nova execução</span>
        <h2 class="run-modal-title">${esc(p.titulo)}</h2>
      </div>
      <button type="button" class="icon-btn" data-action="close-run-modal" aria-label="Fechar">×</button>
    </header>
    <div class="modal-body">
      <div class="run-context-card">
        <span class="prop-label">Resultado esperado</span>
        <p>${esc(p.resumo_resultado || 'Não informado no protocolo.')}</p>
        <span class="mono muted">${esc(p.etapa)} · ${p.tarefas.length} passos · ${esc(p.tempo_estimado || 'tempo não informado')}</span>
      </div>
      <div class="prop-grid">
        <label class="prop-field">
          <span class="prop-label">Executado por <b aria-hidden="true">*</b></span>
          <input class="input" id="run-operator" maxlength="100" autocomplete="name" placeholder="Seu nome">
        </label>
        <label class="prop-field">
          <span class="prop-label">Amostra / lote</span>
          <input class="input" id="run-sample" maxlength="120" placeholder="Identificador (se aplicável)">
        </label>
      </div>
      <label class="prop-field">
        <span class="prop-label">Lotes de insumos utilizados</span>
        <input class="input" id="run-input-lots" maxlength="300" placeholder="Ex.: reagente A lote 123; membrana lote 456">
      </label>
      <label class="prop-field">
        <span class="prop-label">Equipamentos / identificadores</span>
        <input class="input" id="run-equipment" maxlength="300" placeholder="Registre os equipamentos efetivamente utilizados">
      </label>
      <p class="run-storage-note">O registro será salvo no sistema. O protocolo e seus passos serão copiados para o relatório desta execução.</p>
      <p class="field-error" id="run-setup-error" role="alert" hidden></p>
    </div>
    <footer class="modal-foot">
      <span class="hint">Campos com * são obrigatórios</span>
      <div>
        <button type="button" class="btn btn-ghost" data-action="close-run-modal">Cancelar</button>
        <button type="button" class="btn btn-primary" data-action="confirm-start-run">Iniciar execução</button>
      </div>
    </footer>
    <div id="run-setup" data-process-id="${esc(p.id)}" hidden></div>`;
  els.runModal.showModal();
  $('#run-operator', els.runContent).focus();
}

function confirmStartRun() {
  const setup = $('#run-setup', els.runContent);
  const p = setup && getProcess(setup.dataset.processId);
  const operatorInput = $('#run-operator', els.runContent);
  const operator = operatorInput ? operatorInput.value.trim() : '';
  if (!p || !operator) {
    $('#run-setup-error', els.runContent).textContent = 'Informe quem está executando o processo.';
    $('#run-setup-error', els.runContent).hidden = false;
    if (operatorInput) operatorInput.focus();
    return;
  }

  const snapshot = executionSnapshot(p);
  const run = {
    id: uid('run'),
    processId: p.id,
    process: snapshot,
    operator,
    sampleId: $('#run-sample', els.runContent).value.trim(),
    inputLots: $('#run-input-lots', els.runContent).value.trim(),
    equipmentUsed: $('#run-equipment', els.runContent).value.trim(),
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    finishedAt: null,
    status: 'active',
    currentStepIndex: 0,
    finalResult: '',
    steps: snapshot.tarefas.map(task => ({ ...task, visits: [] })),
    deviations: [],
  };
  db.execucoes.push(run);
  currentRunId = run.id;
  ensureRunVisit(run, 0);
  Store.save(db);
  if (ui.openId === p.id) renderDrawer();
  renderRunStep(run);
}

function saveCurrentRunDraft(run) {
  if (!run || run.status !== 'active') return false;
  const observation = $('#run-observation', els.runContent);
  if (!observation) return false;
  const step = run.steps[run.currentStepIndex];
  const visit = ensureRunVisit(run, run.currentStepIndex);
  visit.observation = observation.value;
  const duration = $('#run-actual-duration', els.runContent);
  if (duration) visit.actualDuration = duration.value.trim();
  const finalResult = $('#run-final-result', els.runContent);
  if (finalResult) run.finalResult = finalResult.value;
  run.updatedAt = new Date().toISOString();
  Store.save(db);
  return true;
}

function renderRunStep(run) {
  const stepIndex = run.currentStepIndex;
  const step = run.steps[stepIndex];
  if (!step) {
    renderRunReport(run);
    return;
  }
  const visit = ensureRunVisit(run, stepIndex);
  const completed = completedRunStepCount(run);
  const total = run.steps.length;
  const percent = total ? Math.round(completed / total * 100) : 0;
  const lastStep = stepIndex === total - 1;
  const parameters = step.parametros_criticos.length
    ? `<ul class="run-parameters">${step.parametros_criticos.map(value => `<li>${esc(value)}</li>`).join('')}</ul>`
    : '<p class="muted">Nenhum parâmetro crítico cadastrado.</p>';
  const instruction = step.instrucao_tecnica
    ? `<p class="run-instruction">${esc(step.instrucao_tecnica)}</p>`
    : '<p class="run-missing-instruction">Este passo não tem instrução técnica cadastrada. Confirme o procedimento com a equipe antes de executá-lo e complete o protocolo.</p>';

  els.runContent.innerHTML = `
    <header class="modal-head">
      <div>
        <span class="modal-kicker mono">${esc(run.process.codigo)} · Execução guiada</span>
        <h2 class="run-modal-title">${esc(run.process.titulo)}</h2>
      </div>
      <button type="button" class="icon-btn" data-action="close-run-modal" aria-label="Salvar rascunho e fechar">×</button>
    </header>
    <div class="modal-body">
      <div class="run-context-line">
        <span><b>Executado por:</b> ${esc(run.operator)}</span>
        <span><b>Amostra/lote:</b> ${esc(run.sampleId || 'não informado')}</span>
      </div>
      <div class="run-progress-block">
        <div class="run-progress-label">
          <strong>Passo ${pad(step.ordem)} de ${pad(total)} · ${completed}/${total} concluídos</strong>
          <span class="mono">${percent}%</span>
        </div>
        <div class="progress ${percent === 100 ? 'is-complete' : ''}" role="progressbar" aria-label="Progresso desta execução" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
          <span style="width:${percent}%"></span>
        </div>
      </div>
      <article class="run-step-card">
        <div class="run-step-kicker">ETAPA ${pad(step.ordem)} · TENTATIVA ${step.visits.length}</div>
        <h3>${esc(step.titulo)}</h3>
        ${step.duracao_estimada ? `<p class="run-estimate">Duração de referência · ${esc(step.duracao_estimada)}</p>` : ''}
        <div class="run-equipment-block">
          <span class="prop-label">Equipamento(s) previsto(s) para este passo</span>
          ${step.equipamentos && step.equipamentos.length
            ? `<ul class="run-parameters">${step.equipamentos.map(equipment => `<li>${esc(equipment)}</li>`).join('')}</ul>`
            : step.sem_equipamento
              ? '<p class="run-equipment-none">Não se aplica equipamento específico a este passo.</p>'
              : '<p class="run-missing-equipment" role="note">Equipamento não documentado. Não suponha qual usar; confirme com a pessoa responsável antes de executar.</p>'}
        </div>
        ${instruction}
        <div class="run-parameter-block">
          <span class="prop-label">Parâmetros críticos</span>
          ${parameters}
        </div>
      </article>
      <label class="prop-field">
        <span class="prop-label">Observações e valores obtidos</span>
        <textarea class="input run-textarea" id="run-observation" maxlength="4000" placeholder="Registre valores com unidade, observações e qualquer diferença em relação ao esperado.">${esc(visit.observation || '')}</textarea>
      </label>
      <label class="prop-field run-duration-field">
        <span class="prop-label">Tempo real gasto neste passo</span>
        <input class="input" id="run-actual-duration" maxlength="80" placeholder="Ex.: 25 min" value="${esc(visit.actualDuration || '')}">
      </label>
      ${lastStep ? `<label class="prop-field">
        <span class="prop-label">Resultado final obtido</span>
        <textarea class="input run-textarea" id="run-final-result" maxlength="2000" placeholder="Resultado, unidade e conclusão da execução.">${esc(run.finalResult || '')}</textarea>
      </label>` : ''}
      ${run.inputLots ? `<p class="run-storage-note"><b>Insumos/lotes:</b> ${esc(run.inputLots)}</p>` : ''}
      ${run.equipmentUsed ? `<p class="run-storage-note"><b>Equipamentos:</b> ${esc(run.equipmentUsed)}</p>` : ''}
    </div>
    <footer class="modal-foot run-modal-foot">
      <button type="button" class="btn btn-ghost" data-action="run-open-deviation">Registrar desvio / retrabalho</button>
      <div>
        <button type="button" class="btn btn-secondary" data-action="run-save-draft">Salvar rascunho</button>
        <button type="button" class="btn btn-primary" data-action="run-complete-step">${lastStep ? 'Concluir execução' : 'Concluir passo e avançar'}</button>
      </div>
    </footer>`;
}

function renderRunDeviation(run) {
  const step = run.steps[run.currentStepIndex];
  els.runContent.innerHTML = `
    <header class="modal-head">
      <div>
        <span class="modal-kicker mono">${esc(run.process.codigo)} · Registro de desvio</span>
        <h2 class="run-modal-title">O que aconteceu?</h2>
      </div>
      <button type="button" class="icon-btn" data-action="close-run-modal" aria-label="Salvar rascunho e fechar">×</button>
    </header>
    <div class="modal-body">
      <div class="run-context-card">
        <span class="prop-label">Passo atual · ${pad(step.ordem)}</span>
        <p><strong>${esc(step.titulo)}</strong></p>
        <span class="mono muted">A tentativa atual e as observações serão preservadas no histórico.</span>
      </div>
      <label class="prop-field">
        <span class="prop-label">Descreva o desvio e o que foi observado *</span>
        <textarea class="input run-textarea" id="run-deviation-reason" maxlength="2000" placeholder="O que ocorreu? Qual resultado foi observado?"></textarea>
      </label>
      <label class="prop-field">
        <span class="prop-label">Próxima ação</span>
        <select class="input" id="run-deviation-target">
          ${run.steps.map((target, index) => `<option value="${index}" ${index === run.currentStepIndex ? 'selected' : ''}>Repetir / continuar no passo ${pad(target.ordem)} · ${esc(target.titulo)}</option>`).join('')}
          <option value="interrupt">Interromper e solicitar revisão da equipe</option>
        </select>
      </label>
      <p class="run-storage-note">Se voltar a uma etapa anterior, o sistema registra a tentativa e o motivo. Etapas não são executadas automaticamente.</p>
      <p class="field-error" id="run-deviation-error" role="alert" hidden></p>
    </div>
    <footer class="modal-foot">
      <button type="button" class="btn btn-ghost" data-action="run-cancel-deviation">Cancelar</button>
      <div><button type="button" class="btn btn-primary" data-action="run-submit-deviation">Salvar desvio e continuar</button></div>
    </footer>`;
}

function renderRunReport(run) {
  const completed = run.status === 'completed';
  const interrupted = run.status === 'interrupted';
  const status = completed ? 'Concluída' : interrupted ? 'Interrompida · revisão solicitada' : 'Em andamento';
  const steps = run.steps.map(step => {
    const visits = (step.visits || []).map((visit, index) => `
      <div class="run-visit">
        <strong>Tentativa ${index + 1} · ${visit.status === 'completed' ? 'concluída' : visit.status === 'deviation' ? 'desvio registrado' : 'em andamento'}</strong>
        ${visit.observation ? `<p>${esc(visit.observation)}</p>` : '<p class="muted">Sem observações registradas.</p>'}
        ${visit.actualDuration ? `<span class="mono muted">Tempo real · ${esc(visit.actualDuration)}</span>` : ''}
      </div>`).join('') || '<p class="muted">Ainda não iniciado.</p>';
    return `<article class="run-report-step">
      <h3>Passo ${pad(step.ordem)} · ${esc(step.titulo)}</h3>
      <p class="run-report-equipment"><b>Equipamento(s) do passo:</b> ${esc(taskEquipmentSummary(step))}</p>
      ${visits}
    </article>`;
  }).join('');
  const deviations = run.deviations.length
    ? `<section class="run-report-section"><h3>Desvios e retrabalhos</h3>
        ${run.deviations.map(deviation => `<article class="run-deviation-record">
          <strong>${pad(run.steps[deviation.fromIndex].ordem)} → ${deviation.toIndex === null ? 'interrompido' : pad(run.steps[deviation.toIndex].ordem)}</strong>
          <span>${runDate(deviation.recordedAt)} · ${esc(deviation.operator)}</span>
          <p>${esc(deviation.reason)}</p>
        </article>`).join('')}
      </section>`
    : '';

  els.runContent.innerHTML = `
    <header class="modal-head">
      <div>
        <span class="modal-kicker mono">${esc(run.process.codigo)} · Registro da execução</span>
        <h2 class="run-modal-title">${esc(run.process.titulo)}</h2>
      </div>
      <button type="button" class="icon-btn" data-action="close-run-modal" aria-label="Fechar">×</button>
    </header>
    <div class="modal-body">
      <div class="run-report-summary">
        <span class="run-status ${completed ? 'is-complete' : interrupted ? 'is-interrupted' : 'is-active'}">${status}</span>
        <p><b>Executado por:</b> ${esc(run.operator)} · <b>Amostra/lote:</b> ${esc(run.sampleId || 'não informado')}</p>
        <p><b>Início:</b> ${runDate(run.startedAt)} · <b>Fim:</b> ${runDate(run.finishedAt)}</p>
        <p><b>Etapa / maturidade:</b> ${esc(run.process.etapa)} · ${esc(run.process.statusMaturidade || 'não informado')} · <b>Protocolo atualizado:</b> ${runDate(run.process.atualizadoEm)}</p>
        <p><b>Linhas de pesquisa:</b> ${esc(run.process.linhasPesquisa.join(', ') || 'não informadas')} · <b>Responsável pelo protocolo:</b> ${esc(run.process.responsavelProtocolo || 'não informado')}</p>
        ${run.process.resultadoEsperado ? `<p><b>Resultado esperado:</b> ${esc(run.process.resultadoEsperado)}</p>` : ''}
        ${run.inputLots ? `<p><b>Insumos/lotes:</b> ${esc(run.inputLots)}</p>` : ''}
        ${run.equipmentUsed ? `<p><b>Equipamentos:</b> ${esc(run.equipmentUsed)}</p>` : ''}
        ${run.finalResult ? `<p><b>Resultado final:</b> ${esc(run.finalResult)}</p>` : ''}
      </div>
      <section class="run-report-section"><h3>Histórico por passo</h3>${steps}</section>
      ${deviations}
    </div>
    <footer class="modal-foot">
      <span class="hint">Registro no sistema · ${run.steps.length} passos · ${run.deviations.length} desvios</span>
      <div>
        <button type="button" class="btn btn-secondary" data-action="export-run" data-run-id="${esc(run.id)}">Exportar relatório JSON</button>
        <button type="button" class="btn btn-ghost" data-action="close-run-modal">Fechar</button>
      </div>
    </footer>`;
}

function openExecution(runId) {
  const run = getRun(runId);
  if (!run) return;
  currentRunId = run.id;
  if (run.status === 'active') {
    ensureRunVisit(run, run.currentStepIndex);
    renderRunStep(run);
  } else {
    renderRunReport(run);
  }
  if (!els.runModal.open) els.runModal.showModal();
}

function closeRunModal() {
  const run = getRun(currentRunId);
  if (run && run.status === 'active') saveCurrentRunDraft(run);
  els.runModal.close();
  currentRunId = null;
}

function completeCurrentRunStep() {
  const run = getRun(currentRunId);
  if (!run || run.status !== 'active') return;
  saveCurrentRunDraft(run);
  const step = run.steps[run.currentStepIndex];
  const visit = ensureRunVisit(run, run.currentStepIndex);
  visit.status = 'completed';
  visit.finishedAt = new Date().toISOString();
  if (run.currentStepIndex === run.steps.length - 1) {
    run.status = 'completed';
    run.finishedAt = visit.finishedAt;
  } else {
    run.currentStepIndex += 1;
    ensureRunVisit(run, run.currentStepIndex);
  }
  run.updatedAt = new Date().toISOString();
  Store.save(db);
  if (ui.openId === run.processId) renderDrawer();
  if (run.status === 'completed') {
    renderRunReport(run);
    toast(`${run.process.codigo}: execução concluída e registrada`);
  } else {
    renderRunStep(run);
    toast(`Passo ${pad(step.ordem)} registrado`);
  }
}

function submitRunDeviation() {
  const run = getRun(currentRunId);
  if (!run || run.status !== 'active') return;
  const reasonInput = $('#run-deviation-reason', els.runContent);
  const targetInput = $('#run-deviation-target', els.runContent);
  const reason = reasonInput ? reasonInput.value.trim() : '';
  if (!reason) {
    const error = $('#run-deviation-error', els.runContent);
    error.textContent = 'Descreva o desvio observado antes de continuar.';
    error.hidden = false;
    if (reasonInput) reasonInput.focus();
    return;
  }

  const fromIndex = run.currentStepIndex;
  const currentVisit = ensureRunVisit(run, fromIndex);
  currentVisit.status = 'deviation';
  currentVisit.finishedAt = new Date().toISOString();
  const target = targetInput.value;
  const toIndex = target === 'interrupt' ? null : Number(target);
  run.deviations.push({
    fromIndex,
    toIndex,
    reason,
    operator: run.operator,
    recordedAt: new Date().toISOString(),
  });
  run.updatedAt = new Date().toISOString();

  if (toIndex === null || !Number.isInteger(toIndex) || !run.steps[toIndex]) {
    run.status = 'interrupted';
    run.finishedAt = new Date().toISOString();
    Store.save(db);
    if (ui.openId === run.processId) renderDrawer();
    renderRunReport(run);
    toast('Execução interrompida e encaminhada para revisão');
    return;
  }

  run.currentStepIndex = toIndex;
  ensureRunVisit(run, toIndex);
  Store.save(db);
  if (ui.openId === run.processId) renderDrawer();
  renderRunStep(run);
  toast(`Desvio registrado: retorno ao passo ${pad(run.steps[toIndex].ordem)}`);
}

function exportRun(runId) {
  const run = getRun(runId);
  if (!run) return;
  const safeCode = run.process.codigo.replace(/[^a-z0-9-]/gi, '');
  downloadFile(
    `leqm-execucao-${safeCode}-${run.id}.json`,
    JSON.stringify(run, null, 2),
    'application/json;charset=utf-8',
  );
  toast('Relatório da execução exportado');
}

function openDrawer(id) {
  if (!getProcess(id)) return;
  const switching = ui.openId !== id;
  ui.openId = id;
  els.drawer.classList.add('is-open');
  els.drawer.setAttribute('aria-hidden', 'false');
  document.body.classList.add('drawer-open');
  if (switching) els.drawerContent.scrollTop = 0;
  renderDrawer();
  // Atualiza só o destaque da linha aberta (evita re-render completo do board)
  els.board.querySelectorAll('.process').forEach(el => el.classList.toggle('is-open', el.dataset.processId === id));
}

function closeDrawer() {
  const id = ui.openId;
  ui.openId = null;
  els.drawer.classList.remove('is-open');
  els.drawer.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('drawer-open');
  els.board.querySelectorAll('.process.is-open').forEach(el => el.classList.remove('is-open'));
  const row = id && els.board.querySelector(`[data-process-id="${CSS.escape(id)}"]`);
  if (row) row.focus({ preventScroll: true });
}

/* ---------- Toast ---------- */
let toastTimer;
function toast(message, action) {
  els.toast.innerHTML = `<span>${esc(message)}</span>` +
    (action ? `<button type="button" class="toast-action" data-action="${esc(action.action)}">${esc(action.label)}</button>` : '');
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), action ? 5000 : 2400);
}

/* ==========================================================================
 * 7. Mutations — cada uma altera `db`, persiste e re-renderiza.
 * ========================================================================== */
function commit() {
  Store.save(db);
  renderAll();
}
function touch(p) { p.atualizado_em = new Date().toISOString(); }
function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Retorna o nome canônico da tag, criando-a se não existir (case/acento-insensível). */
function ensureTag(raw) {
  const name = String(raw).trim().replace(/\s+/g, ' ');
  const existing = db.tags.find(t => normalize(t.nome) === normalize(name));
  if (existing) return existing.nome;
  db.tags.push({ id: uid('tag'), nome: name, cor: TAG_PALETTE[db.tags.length % TAG_PALETTE.length] });
  return name;
}

function makeTask(ordem, titulo, parametros_criticos, instrucao_tecnica, duracao_estimada = '', equipamentos = [], sem_equipamento = false) {
  return { id: uid('tsk'), ordem, titulo, instrucao_tecnica, parametros_criticos, duracao_estimada, equipamentos, sem_equipamento, concluida_exemplo: false };
}

const renumber = p => p.tarefas.forEach((t, i) => { t.ordem = i + 1; });

const actions = {
  async createTag(name) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const existing = db.tags.find(tag => normalize(tag.nome) === normalize(trimmed));
    ui.creatingTag = false;
    renderTagTools();
    if (existing) {
      toast(`A linha “${existing.nome}” já existia`);
      return;
    }
    try {
      const line = await fetchApiJson('/process-lines/', {
        method: 'POST',
        body: JSON.stringify({ nome: trimmed }),
      });
      serverTagNames.add(normalize(line.nome));
      db.tags.push({ id: String(line.id), nome: line.nome, cor: 'var(--text-muted)' });
      toast(`Linha “${line.nome}” criada`);
    } catch (error) {
      console.error('[Processos] Falha ao criar linha de pesquisa:', error);
      toast(`Não foi possível criar a linha: ${error.message}`);
    }
  },

  setStatus(p, value) {
    const prev = p.status_maturidade;
    if (prev === value) return;
    p.status_maturidade = value;
    touch(p);
    commit();
    toast(`${p.codigo}: ${prev} → ${value}`);
  },

  toggleTask(p, taskId, checked) {
    const t = p.tarefas.find(x => x.id === taskId);
    if (!t) return;
    t.concluida_exemplo = checked;
    commit();
    const done = p.tarefas.filter(x => x.concluida_exemplo).length;
    if (checked && done === p.tarefas.length) toast(`${p.codigo}: execução simulada concluída`);
  },

  resetProgress(p) {
    p.tarefas.forEach(t => { t.concluida_exemplo = false; });
    commit();
  },

  addTask(p, { titulo, parametros, instrucao, duracao, equipamentos, sem_equipamento }) {
    p.tarefas.push(makeTask(p.tarefas.length + 1, titulo, splitParams(parametros), instrucao, duracao, equipamentos, sem_equipamento));
    touch(p);
    commit();
  },

  removeTask(p, taskId) {
    const index = p.tarefas.findIndex(t => t.id === taskId);
    if (index < 0) return;
    const [task] = p.tarefas.splice(index, 1);
    renumber(p);
    touch(p);
    lastRemoved = { processId: p.id, task, index };
    commit();
    toast(`Passo “${task.titulo}” removido`, { label: 'Desfazer', action: 'undo-remove-task' });
  },

  undoRemoveTask() {
    if (!lastRemoved) return;
    const p = getProcess(lastRemoved.processId);
    if (p) {
      p.tarefas.splice(lastRemoved.index, 0, lastRemoved.task);
      renumber(p);
      commit();
      toast('Passo restaurado');
    }
    lastRemoved = null;
  },

  linkTag(p, name) {
    if (!name.trim()) return;
    const canonical = ensureTag(name);
    if (!p.materiais.includes(canonical)) {
      p.materiais.push(canonical);
      touch(p);
    }
    commit();
    toast(`${p.codigo} agora também aparece em “${canonical}”`);
  },

  setScope(p, todas) {
    p.todas_linhas = todas;
    if (todas) {
      p.materiais = [];
    }
    touch(p);
    commit();
    toast(todas ? `${p.codigo} agora vale para todas as linhas` : `${p.codigo}: escolha as linhas específicas`);
    if (!todas && !p.materiais.length) {
      const input = els.drawerContent.querySelector('[data-focus-key="link-tag"]');
      if (input) input.focus({ preventScroll: true });
    }
  },

  unlinkTag(p, name) {
    if (p.materiais.length <= 1) {
      toast('Mantenha ao menos uma linha ou ative “Todas as linhas”');
      return;
    }
    p.materiais = p.materiais.filter(m => m !== name);
    touch(p);
    commit();
  },

  resetData() {
    return this.refreshData();
  },

  async refreshData() {
    const dirty = db.processos.some(process => remoteSnapshots.get(process.id) !== processSignature(process));
    if (dirty && !window.confirm('Há alterações aguardando sincronização. Atualizar agora e enviar essas alterações à API?')) return;
    try {
      await persistQueue;
      closeDrawer();
      if (await initializeCatalog()) toast('Catálogo atualizado a partir da API');
    } catch (error) {
      toast(`Não foi possível atualizar o catálogo: ${error.message}`);
    }
  },

  exportJson() {
    downloadFile(`leqm-processos-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(db, null, 2), 'application/json;charset=utf-8');
    toast('Backup JSON exportado');
  },

  exportSelectedJson() {
    const list = selectedProcesses();
    if (!list.length) return;
    const tags = db.tags.filter(tag => list.some(p => !p.todas_linhas && p.materiais.includes(tag.nome)));
    const processIds = new Set(list.map(p => p.id));
    const execucoes = db.execucoes.filter(run => processIds.has(run.processId));
    const data = { version: db.version, seq: db.seq, tags, processos: list, execucoes };
    downloadFile(`leqm-processos-selecionados-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
    toast(`${list.length} ${list.length === 1 ? 'processo selecionado exportado' : 'processos selecionados exportados'} para JSON`);
  },

  exportProcessJson(p) {
    const tags = db.tags.filter(tag => !p.todas_linhas && p.materiais.includes(tag.nome));
    const execucoes = db.execucoes.filter(run => run.processId === p.id);
    const data = { version: db.version, seq: db.seq, tags, processos: [p], execucoes };
    downloadFile(`leqm-processo-${p.codigo}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
    toast(`Dados de ${p.codigo} exportados para JSON`);
  },

  exportCsv(processes = exportProcesses(), individual = false) {
    const list = processes;
    if (!list.length) return;
    const headers = [
      'Tipo de registro', 'Código', 'Processo', 'Etapa', 'Maturidade', 'Linhas de pesquisa',
      'Resultado esperado', 'Responsável pelo protocolo', 'Tempo estimado', 'Equipamentos do protocolo',
      'ID da execução', 'Status da execução', 'Executado por', 'Amostra/lote', 'Insumos/lotes',
      'Equipamentos utilizados', 'Início da execução', 'Fim da execução', 'Versão do protocolo', 'Resultado final',
      'Ordem do passo', 'Passo', 'Equipamento(s) designado(s) ao passo', 'Duração estimada', 'Parâmetros críticos', 'Instrução técnica', 'Concluído na simulação',
      'Tentativa', 'Status da tentativa', 'Início da tentativa', 'Fim da tentativa', 'Duração real', 'Observação',
      'Origem do desvio', 'Destino do desvio', 'Motivo do desvio', 'Data do desvio', 'Responsável pelo desvio',
    ];
    const cell = value => {
      const text = String(value ?? '');
      const safe = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const processFields = (p, snapshot) => {
      const source = snapshot || p;
      return [
        source.codigo || p.codigo, source.titulo || p.titulo, source.etapa || p.etapa,
        source.statusMaturidade || source.status_maturidade,
        source.linhasPesquisa ? source.linhasPesquisa.join(', ') : source.todas_linhas ? 'Todas as linhas' : source.materiais.join(', '),
        source.resultadoEsperado || source.resumo_resultado,
        source.responsavelProtocolo || source.responsavel,
        source.tempoEstimado || source.tempo_estimado,
        (source.equipamentos || source.equipamentos_vinculados || []).join(', '),
      ];
    };
    const runFields = run => run ? [
      run.id, runStatusLabel(run), run.operator, run.sampleId, run.inputLots, run.equipmentUsed,
      run.startedAt, run.finishedAt, run.process && run.process.atualizadoEm, run.finalResult,
    ] : Array(10).fill('');
    const taskFields = task => task ? [
      task.ordem, task.titulo, taskEquipmentSummary(task), task.duracao_estimada, (task.parametros_criticos || []).join('; '),
      task.instrucao_tecnica, task.concluida_exemplo == null ? '' : task.concluida_exemplo ? 'Sim' : 'Não',
    ] : Array(7).fill('');
    const visitFields = (visit, attempt) => visit ? [
      attempt, visitStatusLabel(visit), visit.startedAt, visit.finishedAt, visit.actualDuration, visit.observation,
    ] : Array(6).fill('');
    const deviationFields = (run, deviation) => {
      if (!deviation) return Array(5).fill('');
      const source = run.steps[deviation.fromIndex];
      const target = deviation.toIndex === null ? null : run.steps[deviation.toIndex];
      return [
        source ? `${pad(source.ordem)} · ${source.titulo}` : `Passo ${deviation.fromIndex + 1}`,
        target ? `${pad(target.ordem)} · ${target.titulo}` : 'Execução interrompida',
        deviation.reason, deviation.recordedAt, deviation.operator,
      ];
    };
    const makeRow = (type, p, run = null, task = null, visit = null, attempt = '', deviation = null) => [
      type, ...processFields(p, run && run.process), ...runFields(run), ...taskFields(task),
      ...visitFields(visit, attempt), ...deviationFields(run, deviation),
    ];
    const rows = list.flatMap(p => {
      const protocolRows = p.tarefas.length
        ? p.tarefas.map(task => makeRow('Passo do protocolo', p, null, task))
        : [makeRow('Processo', p)];
      const runs = processRuns(p.id);
      if (!runs.length) return [...protocolRows, makeRow('Sem registros de execução', p)];
      const runRows = runs.flatMap(run => {
        const summary = [makeRow('Execução', p, run)];
        const stepRows = (run.steps || []).flatMap(step => {
          const visits = step.visits || [];
          return visits.length
            ? visits.map((visit, index) => makeRow('Tentativa de execução', p, run, step, visit, index + 1))
            : [makeRow('Passo da execução', p, run, step)];
        });
        const deviationRows = (run.deviations || []).map(deviation =>
          makeRow('Desvio/retrabalho', p, run, null, null, '', deviation));
        return [...summary, ...stepRows, ...deviationRows];
      });
      return [...protocolRows, ...runRows];
    });
    const csv = '\uFEFF' + [headers, ...rows].map(row => row.map(cell).join(';')).join('\r\n');
    const scope = individual ? `processo-${list[0].codigo}` : ui.selectedIds.size ? 'selecionados' : 'visiveis';
    const filename = individual
      ? `leqm-${scope}-${new Date().toISOString().slice(0, 10)}.csv`
      : `leqm-processos-${scope}-${new Date().toISOString().slice(0, 10)}.csv`;
    downloadFile(filename, csv, 'text/csv;charset=utf-8');
    toast(`${list.length} ${list.length === 1 ? 'processo exportado' : 'processos exportados'} para CSV`);
  },

  printBoard(processes = exportProcesses(), individual = false) {
    const list = processes;
    if (!list.length) return;
    els.printExport.innerHTML = `
      <header class="print-head">
        <h1>${individual ? `Processo ${esc(list[0].codigo)}` : 'Processos &amp; Rotas Tecnológicas'}</h1>
        <p>${list.length} ${list.length === 1 ? 'processo' : 'processos'} · ${individual ? esc(list[0].codigo) : ui.selectedIds.size ? 'selecionados' : 'resultados visíveis'} · ${new Date().toLocaleDateString('pt-BR')}</p>
      </header>
      ${list.map(p => `
        <article class="print-process">
          <h2>${esc(p.codigo)} · ${esc(p.titulo)}</h2>
          <p><strong>Etapa:</strong> ${esc(p.etapa)} · <strong>Status:</strong> ${esc(p.status_maturidade)}</p>
          <p><strong>Linhas:</strong> ${esc(p.todas_linhas ? 'Todas as linhas' : p.materiais.join(', '))}</p>
          ${p.resumo_resultado ? `<p><strong>Resultado esperado:</strong> ${esc(p.resumo_resultado)}</p>` : ''}
          <p><strong>Responsável:</strong> ${esc(p.responsavel || '—')} · <strong>Tempo:</strong> ${esc(p.tempo_estimado || '—')}</p>
          ${p.equipamentos_vinculados.length ? `<p><strong>Equipamentos:</strong> ${esc(p.equipamentos_vinculados.join(', '))}</p>` : ''}
          <ol>${p.tarefas.map(t => `
            <li>
              <strong>${esc(t.titulo)}</strong>
              <p><strong>Equipamento(s) deste passo:</strong> ${esc(taskEquipmentSummary(t))}</p>
              ${t.duracao_estimada ? `<p><strong>Duração estimada:</strong> ${esc(t.duracao_estimada)}</p>` : ''}
              ${t.parametros_criticos.length ? `<p><strong>Parâmetros:</strong> ${esc(t.parametros_criticos.join('; '))}</p>` : ''}
              ${t.instrucao_tecnica ? `<p>${esc(t.instrucao_tecnica)}</p>` : ''}
            </li>`).join('')}
          </ol>
        </article>${printableRunHistory(p)}`).join('')}`;
    window.print();
  },

  exportSvg(processes = exportProcesses(), individual = false) {
    const list = processes;
    if (!list.length) {
      toast('Não há processos para exportar');
      return;
    }

    const xml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
    }[c]));
    const wrap = (value, limit) => {
      const words = String(value || '').split(/\s+/).filter(Boolean);
      const lines = [];
      let line = '';
      words.forEach(word => {
        const next = line ? `${line} ${word}` : word;
        if (next.length > limit && line) { lines.push(line); line = word; }
        else line = next;
      });
      if (line) lines.push(line);
      return lines;
    };

    const elements = [];
    let y = 52;
    const width = 1120;
    const heading = individual ? `Ficha do processo · ${list[0].codigo}` : 'Processos & Rotas Tecnológicas';
    elements.push(`<text x="40" y="${y}" font-family="Arial,sans-serif" font-size="24" font-weight="700" fill="${themeColor('--text-primary')}">${xml(heading)}</text>`);
    y += 25;
    elements.push(`<text x="40" y="${y}" font-family="Arial,sans-serif" font-size="12" fill="${themeColor('--text-secondary')}">${list.length} ${list.length === 1 ? 'processo' : 'processos'} · exportado em ${new Date().toLocaleDateString('pt-BR')}</text>`);
    y += 30;

    STAGES.forEach(stage => {
      const processes = list.filter(p => p.etapa === stage.nome);
      if (!processes.length) return;
      elements.push(`<text x="40" y="${y + 17}" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="${themeColor('--text-primary')}">${xml(stage.nome)}</text>`);
      elements.push(`<line x1="40" y1="${y + 25}" x2="${width}" y2="${y + 25}" stroke="${themeColor('--border-subtle')}"/>`);
      y += 40;

      processes.forEach(p => {
        const summaryLines = wrap(p.resumo_resultado || 'Sem resultado esperado informado.', 145).slice(0, 2);
        const taskLines = p.tarefas.length
          ? p.tarefas.flatMap(t => wrap(`${pad(t.ordem)}. ${t.titulo} · Equipamento(s): ${taskEquipmentSummary(t)}${t.duracao_estimada ? ` · ${t.duracao_estimada}` : ''}${t.parametros_criticos.length ? ` · ${t.parametros_criticos.join('; ')}` : ''}`, 130))
          : ['Nenhum passo cadastrado'];
        const cardHeight = 58 + summaryLines.length * 17 + taskLines.length * 18;
        elements.push(`<rect x="40" y="${y}" width="${width}" height="${cardHeight}" rx="5" fill="${themeColor('--bg-surface')}" stroke="${themeColor('--border-subtle')}"/>`);
        elements.push(`<text x="56" y="${y + 23}" font-family="Arial,sans-serif" font-size="10" fill="${themeColor('--text-muted')}">${xml(p.codigo)}</text>`);
        elements.push(`<text x="124" y="${y + 23}" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="${themeColor('--text-primary')}">${xml(p.titulo)}</text>`);
        elements.push(`<text x="${width - 16}" y="${y + 23}" text-anchor="end" font-family="Arial,sans-serif" font-size="11" fill="${themeColor('--text-secondary')}">${xml(p.status_maturidade)}</text>`);
        let lineY = y + 43;
        summaryLines.forEach(line => {
          elements.push(`<text x="56" y="${lineY}" font-family="Arial,sans-serif" font-size="11" fill="${themeColor('--text-secondary')}">${xml(line)}</text>`);
          lineY += 17;
        });
        taskLines.forEach(line => {
          elements.push(`<text x="56" y="${lineY}" font-family="Arial,sans-serif" font-size="10" fill="${themeColor('--text-secondary')}">${xml(line)}</text>`);
          lineY += 18;
        });
        y += cardHeight + 10;

        const runs = processRuns(p.id);
        const recordLines = runs.length
          ? runs.flatMap(run => executionRecordLines(run, p).flatMap(line => wrap(line, 145)))
          : ['Nenhuma execução registrada para este processo.'];
        const recordHeight = 38 + recordLines.length * 16;
        elements.push(`<rect x="40" y="${y}" width="${width}" height="${recordHeight}" rx="5" fill="${themeColor('--bg-inset')}" stroke="${themeColor('--border-subtle')}"/>`);
        elements.push(`<text x="56" y="${y + 22}" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="${themeColor('--text-primary')}">Registros de execução · ${runs.length}</text>`);
        recordLines.forEach((line, index) => {
          elements.push(`<text x="56" y="${y + 40 + index * 16}" font-family="Arial,sans-serif" font-size="10" fill="${themeColor('--text-secondary')}">${xml(line)}</text>`);
        });
        y += recordHeight + 10;
      });
      y += 8;
    });

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${y}" viewBox="0 0 ${width} ${y}"><rect width="100%" height="100%" fill="${themeColor('--bg-canvas')}"/>${elements.join('')}</svg>`;
    const scope = individual ? `processo-${list[0].codigo}` : ui.selectedIds.size ? 'selecionados' : 'visiveis';
    downloadFile(`leqm-rotas-${scope}-${new Date().toISOString().slice(0, 10)}.svg`, svg, 'image/svg+xml;charset=utf-8');
    toast(`${list.length} processos exportados para SVG`);
  },

  toggleSelection(id, checked) {
    if (checked) ui.selectedIds.add(id);
    else ui.selectedIds.delete(id);
    renderAll();
    const checkbox = els.board.querySelector(`[data-role="process-select"][data-process-id="${CSS.escape(id)}"]`);
    if (checkbox) checkbox.focus({ preventScroll: true });
  },

  toggleVisibleSelection(checked) {
    filteredProcesses().forEach(p => {
      if (checked) ui.selectedIds.add(p.id);
      else ui.selectedIds.delete(p.id);
    });
    renderAll();
    const checkbox = els.selectionBar.querySelector('[data-role="select-visible"]');
    if (checkbox) checkbox.focus({ preventScroll: true });
  },

  clearSelection() {
    ui.selectedIds.clear();
    renderAll();
  },

  clearFilters() {
    Object.assign(ui, { status: ALL, query: '' });
    els.search.value = '';
    renderAll();
  },
};

/* ==========================================================================
 * 8. Modal "Novo processo" + TagInput
 * ========================================================================== */

/**
 * Campo de multi-seleção com criação de tags na hora.
 * Enter ou vírgula confirmam; ↑/↓ navegam sugestões; Backspace remove a última.
 */
function createTagInput(root, { getOptions, colorFor = null, placeholder = '' }) {
  let values = [];
  let current = [];
  let activeIndex = -1;

  root.innerHTML = `
    <div class="taginput-field">
      <span class="taginput-chips"></span>
      <input class="taginput-input" type="text" autocomplete="off" aria-autocomplete="list" placeholder="${esc(placeholder)}">
    </div>
    <ul class="taginput-menu" role="listbox" hidden></ul>`;

  const field = root.querySelector('.taginput-field');
  const chips = root.querySelector('.taginput-chips');
  const input = root.querySelector('.taginput-input');
  const menu = root.querySelector('.taginput-menu');
  const label = root.getAttribute('aria-labelledby');
  if (label) input.setAttribute('aria-labelledby', label);

  const known = text => getOptions().find(o => normalize(o) === normalize(text));
  const selected = text => values.some(v => normalize(v) === normalize(text));
  const dot = name => (colorFor ? `<span class="dot" style="--dot:${colorFor(name)}"></span>` : '');

  function add(raw) {
    const text = String(raw).trim().replace(/\s+/g, ' ');
    if (!text) return;
    const name = known(text) || text;
    if (!selected(name)) values.push(name);
    input.value = '';
    activeIndex = -1;
    root.classList.remove('has-error');
    renderChips();
    renderMenu(true);
  }

  function remove(i) {
    values.splice(i, 1);
    renderChips();
    renderMenu(document.activeElement === input);
  }

  function renderChips() {
    chips.innerHTML = values.map((v, i) => {
      const isNew = !known(v);
      return `<span class="chip ${isNew ? 'chip-new' : ''}">${dot(v)}${esc(v)}${isNew ? '<em class="chip-flag mono">nova</em>' : ''}<button type="button" class="chip-x" data-remove="${i}" aria-label="Remover ${esc(v)}">×</button></span>`;
    }).join('');
    input.placeholder = values.length ? '' : placeholder;
  }

  function computeItems() {
    const typed = input.value.trim();
    const nq = normalize(typed);
    const items = getOptions()
      .filter(o => !selected(o) && (!nq || normalize(o).includes(nq)))
      .map(o => ({ type: 'opt', value: o }));
    if (typed && !known(typed) && !selected(typed)) items.push({ type: 'new', value: typed });
    return items;
  }

  function renderMenu(open) {
    current = computeItems();
    if (!open || !current.length) { menu.hidden = true; return; }
    if (activeIndex >= current.length) activeIndex = current.length - 1;
    menu.innerHTML = current.map((it, i) =>
      `<li role="option" aria-selected="${i === activeIndex}" class="taginput-option ${i === activeIndex ? 'is-active' : ''} ${it.type === 'new' ? 'is-new' : ''}" data-index="${i}">
        ${it.type === 'new' ? `<span class="mono">+</span> Criar “${esc(it.value)}”` : `${dot(it.value)}${esc(it.value)}`}
      </li>`).join('');
    menu.hidden = false;
  }

  input.addEventListener('focus', () => renderMenu(true));
  input.addEventListener('blur', () => setTimeout(() => { menu.hidden = true; }, 120));
  input.addEventListener('input', () => { activeIndex = input.value.trim() ? 0 : -1; renderMenu(true); });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (activeIndex >= 0 && current[activeIndex]) add(current[activeIndex].value);
      else add(input.value);
    } else if (e.key === 'Backspace' && !input.value && values.length) {
      remove(values.length - 1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = Math.min(activeIndex + 1, current.length - 1);
      renderMenu(true);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = Math.max(activeIndex - 1, 0);
      renderMenu(true);
    } else if (e.key === 'Escape' && !menu.hidden) {
      e.preventDefault(); // não fecha o <dialog>, só o menu
      e.stopPropagation();
      menu.hidden = true;
    }
  });
  menu.addEventListener('mousedown', e => {
    const li = e.target.closest('[data-index]');
    if (!li) return;
    e.preventDefault();
    add(current[Number(li.dataset.index)].value);
  });
  chips.addEventListener('click', e => {
    const btn = e.target.closest('[data-remove]');
    if (btn) { remove(Number(btn.dataset.remove)); input.focus(); }
  });
  field.addEventListener('mousedown', e => {
    if (e.target === field) { e.preventDefault(); input.focus(); }
  });

  return {
    get values() { return [...values]; },
    setValues(v) { values = [...v]; input.value = ''; root.classList.remove('has-error'); renderChips(); },
    flush() { if (input.value.trim()) add(input.value); },
    focus() { input.focus(); },
  };
}

const allEquipment = () => equipmentDirectory.map(equipment => equipment.label);

function renderEquipmentChecklist(name, selected = [], noneSelected = false) {
  const options = allEquipment().map(equipment => `
    <label class="equipment-option">
      <input type="checkbox" name="${esc(name)}" value="${esc(equipment)}" data-equipment-option ${selected.includes(equipment) ? 'checked' : ''}>
      <span>${esc(equipment)}</span>
    </label>`).join('');
  return `<fieldset class="equipment-picker" data-equipment-checklist>
    <legend class="prop-label">Equipamento(s) deste passo</legend>
    <div class="equipment-options">${options || '<p class="hint">Nenhum equipamento cadastrado nos processos.</p>'}</div>
    <label class="equipment-none">
      <input type="checkbox" name="sem_equipamento" value="true" data-equipment-none ${noneSelected ? 'checked' : ''}>
      <span>Não se aplica</span>
    </label>
  </fieldset>`;
}

const materiaisInput = createTagInput($('#f-materiais'), {
  getOptions: () => db.tags.map(t => t.nome),
  colorFor: tagColor,
  placeholder: 'Buscar ou criar linha/material…',
});
const equipInput = createTagInput($('#f-equip'), {
  getOptions: allEquipment,
  placeholder: 'Ex.: Centrífuga, Potenciostato…',
});

function setFieldError(key, message) {
  const err = $(`#err-${key}`);
  err.hidden = !message;
  err.textContent = message || '';
  if (key === 'titulo') $('#f-titulo').classList.toggle('has-error', Boolean(message));
  if (key === 'materiais') $('#f-materiais').classList.toggle('has-error', Boolean(message));
}

/** Liga/desliga o campo de tags conforme o switch "Todas as linhas". */
function syncScopeField() {
  const todas = els.formTodas.checked;
  $('#f-materiais').hidden = todas;
  $('#f-todas-note').hidden = !todas;
  if (todas) setFieldError('materiais', '');
}

function refreshFormSteps() {
  const rows = [...els.formSteps.querySelectorAll('.creation-step')];
  rows.forEach((row, index) => {
    row.querySelector('.creation-step-title').textContent = `Passo ${pad(index + 1)}`;
    row.querySelector('[data-action="move-form-step"][data-direction="-1"]').disabled = index === 0;
    row.querySelector('[data-action="move-form-step"][data-direction="1"]').disabled = index === rows.length - 1;
    row.dataset.stepIndex = index;
  });
}

function addFormStep(focus = true) {
  const row = document.createElement('section');
  row.className = 'creation-step';
  row.innerHTML = `
    <div class="creation-step-head">
      <span class="creation-step-title"></span>
      <div class="creation-step-actions">
        <button type="button" class="icon-btn" data-action="move-form-step" data-direction="-1" aria-label="Mover passo para cima" title="Mover para cima">↑</button>
        <button type="button" class="icon-btn" data-action="move-form-step" data-direction="1" aria-label="Mover passo para baixo" title="Mover para baixo">↓</button>
        <button type="button" class="icon-btn" data-action="remove-form-step" aria-label="Remover passo" title="Remover passo">×</button>
      </div>
    </div>
    <div class="creation-step-fields">
      <label class="prop-field">
        <span class="prop-label">Título do passo</span>
        <input class="input" data-step-field="title" maxlength="160" placeholder="Ex.: Preparar a amostra" autocomplete="off">
        <span class="field-error" data-step-error hidden>Informe um título para este passo ou remova-o.</span>
      </label>
      <div class="prop-field">
        ${renderEquipmentChecklist('equipamentos')}
        <span class="hint">Obrigatório para reprodutibilidade. Selecione todos os equipamentos usados neste passo ou marque “Não se aplica”.</span>
        <span class="field-error" data-step-equipment-error hidden>Selecione ao menos um equipamento ou marque “Não se aplica”.</span>
      </div>
      <div class="prop-grid">
        <label class="prop-field">
          <span class="prop-label">Duração estimada <span class="muted">(opcional)</span></span>
          <input class="input mono" data-step-field="duration" maxlength="60" placeholder="Ex.: 15 min" autocomplete="off">
        </label>
        <label class="prop-field">
          <span class="prop-label">Parâmetros <span class="muted">(opcional)</span></span>
          <input class="input mono" data-step-field="parameters" placeholder="Separe por ponto e vírgula" autocomplete="off">
        </label>
      </div>
      <label class="prop-field">
        <span class="prop-label">Instrução <span class="muted">(opcional)</span></span>
        <textarea class="input" data-step-field="instruction" rows="2" placeholder="Instruções técnicas para executar o passo"></textarea>
      </label>
    </div>`;
  els.formSteps.appendChild(row);
  refreshFormSteps();
  if (focus) row.querySelector('[data-step-field="title"]').focus();
}

function moveFormStep(index, direction) {
  const rows = [...els.formSteps.querySelectorAll('.creation-step')];
  const targetIndex = index + direction;
  if (!rows[index] || !rows[targetIndex]) return;
  if (direction < 0) rows[index].parentNode.insertBefore(rows[index], rows[targetIndex]);
  else rows[index].parentNode.insertBefore(rows[targetIndex], rows[index]);
  refreshFormSteps();
  rows[index].querySelector('[data-step-field="title"]').focus();
}

function removeFormStep(index) {
  const rows = [...els.formSteps.querySelectorAll('.creation-step')];
  if (!rows[index]) return;
  rows[index].remove();
  refreshFormSteps();
}

function collectFormSteps() {
  const rows = [...els.formSteps.querySelectorAll('.creation-step')];
  const collected = rows.map(row => {
    const value = field => row.querySelector(`[data-step-field="${field}"]`).value.trim();
    return {
      row,
      titulo: value('title'),
      equipamentos: [...row.querySelectorAll('[data-equipment-option]:checked')].map(option => option.value),
      semEquipamento: row.querySelector('[data-equipment-none]').checked,
      duracao: value('duration'),
      parametros: value('parameters'),
      instrucao: value('instruction'),
    };
  });

  rows.forEach(row => {
    row.querySelector('[data-step-error]').hidden = true;
    row.querySelector('[data-step-equipment-error]').hidden = true;
  });
  const missingTitle = collected.find(step =>
    !step.titulo && (step.equipamentos.length || step.semEquipamento || step.duracao || step.parametros || step.instrucao));
  if (missingTitle) {
    missingTitle.row.querySelector('[data-step-error]').hidden = false;
    missingTitle.row.querySelector('[data-step-field="title"]').focus();
    return null;
  }
  const missingEquipment = collected.find(step => {
    if (!step.titulo) return false;
    return !step.equipamentos.length && !step.semEquipamento;
  });
  if (missingEquipment) {
    missingEquipment.row.querySelector('[data-step-equipment-error]').hidden = false;
    missingEquipment.row.querySelector('[data-equipment-option], [data-equipment-none]').focus();
    return null;
  }

  return collected
    .filter(step => step.titulo)
    .map((step, index) => {
      return makeTask(index + 1, step.titulo, splitParams(step.parametros), step.instrucao, step.duracao, step.equipamentos, step.semEquipamento);
    });
}

function selectedFlowchartProcess() {
  return getProcess(els.flowchartProcess.value);
}

function flowTargetFromInput(value) {
  const target = value.trim().toLowerCase();
  if (target === 'fim') return 'end';
  return /^\d+$/.test(target) ? String(Number(target) - 1) : target;
}

function isValidFlowTarget(target, taskCount) {
  return target === 'end' || (/^\d+$/.test(target) && Number(target) >= 0 && Number(target) < taskCount);
}

function syncFlowchartDecisions() {
  els.flowchartDecisions.querySelectorAll('.flow-decision').forEach(row => {
    const decision = flowchartDecisions[Number(row.dataset.decisionIndex)];
    if (!decision) return;
    decision.question = row.querySelector('[data-flow-field="question"]').value;
    decision.location = Number(row.querySelector('[data-flow-field="location"]').value);
    decision.yesTarget = flowTargetFromInput(row.querySelector('[data-flow-field="yes"]').value);
    decision.noTarget = flowTargetFromInput(row.querySelector('[data-flow-field="no"]').value);
  });
}

function renderFlowchartDecisions() {
  const p = selectedFlowchartProcess();
  const error = $('#flowchart-error');
  error.hidden = true;
  if (!p) {
    els.flowchartDecisions.innerHTML = '<p class="timeline-empty">Nenhum processo disponível.</p>';
    return;
  }
  if (!flowchartDecisions.length) {
    els.flowchartDecisions.innerHTML = '<p class="timeline-empty">Sem decisões. O fluxograma seguirá os passos em sequência.</p>';
    return;
  }

  els.flowchartDecisions.innerHTML = flowchartDecisions.map((decision, decisionIndex) => {
    const usedLocations = flowchartDecisions
      .filter((_, index) => index !== decisionIndex)
      .map(item => item.location);
    const locations = p.tarefas.map((task, index) => ({
      value: index,
      label: index === 0
        ? `Antes do primeiro passo (${pad(task.ordem)} · ${task.titulo})`
        : `Após passo ${pad(p.tarefas[index - 1].ordem)} · antes de ${pad(task.ordem)}`,
    })).filter(location => !usedLocations.includes(location.value));
    const targetListId = `flow-targets-${decisionIndex}`;
    const targetOptions = p.tarefas.map((task, index) =>
      `<option value="${index + 1}" label="Passo ${pad(task.ordem)} · ${esc(task.titulo)}"></option>`
    ).join('') + '<option value="fim" label="Concluir processo"></option>';
    const targetInputValue = target => target === 'end'
      ? 'fim'
      : /^\d+$/.test(target) ? String(Number(target) + 1) : target;

    return `<article class="flow-decision" data-decision-index="${decisionIndex}">
      <header class="flow-decision-head">
        <span class="flow-decision-title">Decisão ${pad(decisionIndex + 1)}</span>
        <button type="button" class="icon-btn" data-action="remove-flow-decision" data-decision-index="${decisionIndex}" aria-label="Remover decisão" title="Remover decisão">×</button>
      </header>
      <label class="prop-field">
        <span class="prop-label">Posição no processo</span>
        <select class="input" data-flow-field="location">
          ${locations.map(location => `<option value="${location.value}" ${location.value === decision.location ? 'selected' : ''}>${esc(location.label)}</option>`).join('')}
        </select>
      </label>
      <label class="prop-field">
        <span class="prop-label">Pergunta da decisão</span>
        <input class="input" data-flow-field="question" maxlength="160" value="${esc(decision.question)}" placeholder="Ex.: A amostra atingiu o critério de qualidade?">
      </label>
      <div class="flow-decision-routes">
        <label class="flow-route">
          <span class="flow-route-label">Se Sim → destino</span>
          <input class="input" data-flow-field="yes" list="${targetListId}" value="${esc(targetInputValue(decision.yesTarget))}" placeholder="Nº do passo ou fim" aria-label="Destino se Sim">
        </label>
        <label class="flow-route">
          <span class="flow-route-label">Se Não → destino</span>
          <input class="input" data-flow-field="no" list="${targetListId}" value="${esc(targetInputValue(decision.noTarget))}" placeholder="Nº do passo ou fim" aria-label="Destino se Não">
        </label>
      </div>
      <datalist id="${targetListId}">${targetOptions}</datalist>
    </article>`;
  }).join('');
}

function openFlowchartModal(processId = null) {
  flowchartCandidates = processId ? [getProcess(processId)].filter(Boolean) : exportProcesses();
  if (!flowchartCandidates.length) {
    toast('Não há processos disponíveis para exportar');
    return;
  }
  flowchartDecisions = [];
  els.flowchartProcess.innerHTML = flowchartCandidates.map(p =>
    `<option value="${esc(p.id)}">${esc(p.codigo)} · ${esc(p.titulo)}</option>`
  ).join('');
  renderFlowchartDecisions();
  els.flowchartModal.showModal();
}

function addFlowDecision() {
  syncFlowchartDecisions();
  const p = selectedFlowchartProcess();
  if (!p || !p.tarefas.length) {
    $('#flowchart-error').textContent = 'Adicione ao menos um passo ao processo antes de inserir uma decisão.';
    $('#flowchart-error').hidden = false;
    return;
  }
  const used = flowchartDecisions.map(decision => decision.location);
  const location = p.tarefas.findIndex((_, index) => !used.includes(index));
  if (location < 0) {
    $('#flowchart-error').textContent = 'Já existe uma decisão em cada posição disponível.';
    $('#flowchart-error').hidden = false;
    return;
  }
  flowchartDecisions.push({
    id: uid('decision'),
    location,
    question: '',
    yesTarget: String(location),
    noTarget: location + 1 < p.tarefas.length ? String(location + 1) : 'end',
  });
  renderFlowchartDecisions();
  const newQuestion = els.flowchartDecisions.querySelector(`[data-decision-index="${flowchartDecisions.length - 1}"] [data-flow-field="question"]`);
  if (newQuestion) newQuestion.focus();
}

function createFlowchartSvg(p, decisions) {
  const xml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  }[character]));
  const wrap = (value, limit) => {
    const words = String(value || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    words.forEach(word => {
      const characters = Array.from(word);
      if (characters.length > limit) {
        if (line) { lines.push(line); line = ''; }
        while (characters.length > limit) lines.push(characters.splice(0, limit).join(''));
        line = characters.join('');
        return;
      }
      const next = line ? `${line} ${word}` : word;
      if (next.length > limit && line) { lines.push(line); line = word; }
      else line = next;
    });
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  };
  const decisionAt = new Map(decisions.map(decision => [decision.location, decision]));
  const nodes = [{ id: 'start', type: 'terminal', label: 'Início', height: 58 }];
  p.tarefas.forEach((task, index) => {
    const decision = decisionAt.get(index);
    if (decision) nodes.push({
      id: `decision-${decision.id}`,
      type: 'decision',
      decision,
      questionLines: wrap(decision.question, 30),
      height: Math.max(132, 60 + wrap(decision.question, 30).length * 15),
    });
    const titleLines = wrap(`${pad(task.ordem)} · ${task.titulo}`, 45);
    const details = [`Equipamento(s) · ${taskEquipmentSummary(task)}`];
    if (task.duracao_estimada) details.push(`Duração estimada · ${task.duracao_estimada}`);
    if (task.parametros_criticos.length) details.push(`Parâmetros · ${task.parametros_criticos.join('; ')}`);
    const detailLines = details.flatMap(detail => wrap(detail, 55));
    nodes.push({
      id: `task-${index}`,
      type: 'task',
      task,
      titleLines,
      detailLines,
      height: Math.max(82, 60 + titleLines.length * 17 + detailLines.length * 15),
    });
  });
  nodes.push({ id: 'end', type: 'terminal', label: 'Fim do processo', height: 58 });

  const centerX = 560;
  const cardX = 350;
  const cardWidth = 420;
  const gap = 48;
  let nextY = 158;
  nodes.forEach(node => {
    node.y = nextY;
    node.centerY = nextY + node.height / 2;
    nextY += node.height + gap;
  });
  const nodeById = new Map(nodes.map(node => [node.id, node]));
  const edges = [];
  const firstNode = nodes[1];
  if (firstNode) edges.push({ from: nodes[0], to: firstNode });
  p.tarefas.forEach((task, index) => {
    const source = nodeById.get(`task-${index}`);
    const target = decisionAt.has(index + 1)
      ? nodeById.get(`decision-${decisionAt.get(index + 1).id}`)
      : nodeById.get(index + 1 < p.tarefas.length ? `task-${index + 1}` : 'end');
    if (source && target) edges.push({ from: source, to: target });
  });

  const runs = processRuns(p.id);
  const completedRuns = runs.filter(run => run.status === 'completed').length;
  const interruptedRuns = runs.filter(run => run.status === 'interrupted').length;
  const runSummary = runs.length
    ? `${runs.length} ${runs.length === 1 ? 'registro' : 'registros'} · ${completedRuns} ${completedRuns === 1 ? 'concluída' : 'concluídas'} · ${interruptedRuns} ${interruptedRuns === 1 ? 'interrompida' : 'interrompidas'}`
    : 'Nenhuma execução registrada';
  const recordLines = runs.length
    ? runs.flatMap(run => executionRecordLines(run, p).flatMap(line => wrap(line, 118)))
    : ['Nenhuma execução registrada para este processo.'];
  const recordsY = nextY + 16;
  const recordsHeight = 48 + recordLines.length * 16;
  const height = recordsY + recordsHeight + 20;
  const elements = [
    `<title>${xml(p.codigo)} · ${xml(p.titulo)} · fluxograma</title>`,
    `<desc>Fluxograma sequencial com ${p.tarefas.length} passos, ${decisions.length} decisões e ${runs.length} registros de execução.</desc>`,
    `<defs><marker id="arrow" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 z" fill="${themeColor('--text-secondary')}"/></marker></defs>`,
    `<rect width="1120" height="${height}" fill="${themeColor('--bg-canvas')}"/>`,
    `<text x="48" y="46" font-family="Arial,sans-serif" font-size="12" font-weight="700" letter-spacing="1.5" fill="${themeColor('--text-muted')}">LEQM · FLUXOGRAMA DE PROCESSO</text>`,
    `<text x="48" y="76" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="${themeColor('--text-primary')}">${xml(p.codigo)} · ${xml(p.titulo)}</text>`,
    `<text x="48" y="100" font-family="Arial,sans-serif" font-size="12" fill="${themeColor('--text-secondary')}">${xml(p.etapa)} · Exportado em ${new Date().toLocaleDateString('pt-BR')}</text>`,
    `<text x="48" y="122" font-family="Arial,sans-serif" font-size="11" fill="${themeColor('--text-secondary')}">Histórico de execuções: ${xml(runSummary)}</text>`,
  ];

  edges.forEach(({ from, to }) => {
    elements.push(`<path d="M${centerX} ${from.y + from.height} V${to.y}" fill="none" stroke="${themeColor('--border-strong')}" stroke-width="1.6" marker-end="url(#arrow)"/>`);
  });

  decisions.forEach(decision => {
    const node = nodeById.get(`decision-${decision.id}`);
    if (!node) return;
    [['yesTarget', 'Sim', -1], ['noTarget', 'Não', 1]].forEach(([field, label, side]) => {
      const target = decision[field] === 'end' ? nodeById.get('end') : nodeById.get(`task-${decision[field]}`);
      if (!target) return;
      const laneX = side < 0 ? 112 : 1008;
      const sourceX = centerX + side * 136;
      const targetX = side < 0 ? cardX : cardX + cardWidth;
      const targetY = target.y - 12;
      elements.push(`<path d="M${sourceX} ${node.centerY} H${laneX} V${targetY} H${targetX} V${target.y}" fill="none" stroke="${themeColor('--border-strong')}" stroke-width="1.6" marker-end="url(#arrow)"/>`);
      elements.push(`<text x="${laneX + (side < 0 ? 9 : -9)}" y="${node.centerY - 9}" text-anchor="${side < 0 ? 'start' : 'end'}" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="${themeColor('--text-secondary')}">${label}</text>`);
    });
  });

  nodes.forEach(node => {
    if (node.type === 'terminal') {
      const x = centerX - 132;
      elements.push(`<rect x="${x}" y="${node.y}" width="264" height="${node.height}" rx="28" fill="${themeColor('--bg-subtle')}" stroke="${themeColor('--border-strong')}" stroke-width="1.5"/>`);
      elements.push(`<text x="${centerX}" y="${node.centerY + 5}" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="${themeColor('--text-primary')}">${xml(node.label)}</text>`);
    } else if (node.type === 'task') {
      elements.push(`<rect x="${cardX}" y="${node.y}" width="${cardWidth}" height="${node.height}" rx="8" fill="${themeColor('--bg-surface')}" stroke="${themeColor('--border-subtle')}" stroke-width="1.4"/>`);
      elements.push(`<text x="${cardX + 18}" y="${node.y + 21}" font-family="Arial,sans-serif" font-size="10" font-weight="700" letter-spacing="0.8" fill="${themeColor('--text-muted')}">PASSO ${pad(node.task.ordem)}</text>`);
      let textY = node.y + 43;
      node.titleLines.forEach(line => {
        elements.push(`<text x="${cardX + 18}" y="${textY}" font-family="Arial,sans-serif" font-size="13" font-weight="700" fill="${themeColor('--text-primary')}">${xml(line)}</text>`);
        textY += 17;
      });
      node.detailLines.forEach(line => {
        elements.push(`<text x="${cardX + 18}" y="${textY}" font-family="Arial,sans-serif" font-size="10.5" fill="${themeColor('--text-secondary')}">${xml(line)}</text>`);
        textY += 15;
      });
    } else {
      const halfWidth = 138;
      const halfHeight = node.height / 2;
      const points = `${centerX},${node.y} ${centerX + halfWidth},${node.centerY} ${centerX},${node.y + node.height} ${centerX - halfWidth},${node.centerY}`;
      elements.push(`<polygon points="${points}" fill="${themeColor('--warning-bg')}" stroke="${themeColor('--warning-border')}" stroke-width="1.6"/>`);
      elements.push(`<text x="${centerX}" y="${node.y + 26}" text-anchor="middle" font-family="Arial,sans-serif" font-size="9" font-weight="700" letter-spacing="0.8" fill="${themeColor('--warning-text')}">DECISÃO</text>`);
      const questionY = node.y + 49;
      elements.push(`<text x="${centerX}" y="${questionY}" text-anchor="middle" font-family="Arial,sans-serif" font-size="11.5" font-weight="600" fill="${themeColor('--text-primary')}">${node.questionLines.map((line, index) => `<tspan x="${centerX}" dy="${index ? 15 : 0}">${xml(line)}</tspan>`).join('')}</text>`);
    }
  });

  elements.push(`<line x1="48" y1="${recordsY}" x2="1072" y2="${recordsY}" stroke="${themeColor('--border-subtle')}"/>`);
  elements.push(`<text x="48" y="${recordsY + 23}" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="${themeColor('--text-primary')}">Registros de execução · ${runs.length}</text>`);
  recordLines.forEach((line, index) => {
    elements.push(`<text x="48" y="${recordsY + 44 + index * 16}" font-family="Arial,sans-serif" font-size="9.5" fill="${themeColor('--text-secondary')}">${xml(line)}</text>`);
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="${height}" viewBox="0 0 1120 ${height}">${elements.join('')}</svg>`;
}

function downloadFlowchart() {
  syncFlowchartDecisions();
  const p = selectedFlowchartProcess();
  const error = $('#flowchart-error');
  error.hidden = true;
  if (!p) {
    error.textContent = 'Selecione um processo para exportar.';
    error.hidden = false;
    return;
  }
  const invalid = flowchartDecisions.find(decision =>
    !decision.question.trim()
    || !isValidFlowTarget(decision.yesTarget, p.tarefas.length)
    || !isValidFlowTarget(decision.noTarget, p.tarefas.length)
    || decision.yesTarget === decision.noTarget);
  if (invalid) {
    const hasInvalidTarget = !isValidFlowTarget(invalid.yesTarget, p.tarefas.length)
      || !isValidFlowTarget(invalid.noTarget, p.tarefas.length);
    error.textContent = !invalid.question.trim()
      ? 'Preencha a pergunta de cada decisão.'
      : hasInvalidTarget
        ? `Informe um passo entre 1 e ${p.tarefas.length}, ou “fim”, para cada destino.`
        : 'Escolha destinos diferentes para as saídas Sim e Não.';
    error.hidden = false;
    const invalidIndex = flowchartDecisions.indexOf(invalid);
    const invalidTargetField = !isValidFlowTarget(invalid.yesTarget, p.tarefas.length) ? 'yes' : 'no';
    const field = !invalid.question.trim() ? 'question' : hasInvalidTarget ? invalidTargetField : 'no';
    const input = els.flowchartDecisions.querySelector(`[data-decision-index="${invalidIndex}"] [data-flow-field="${field}"]`);
    if (input) input.focus();
    return;
  }
  const svg = createFlowchartSvg(p, flowchartDecisions);
  downloadFile(`leqm-fluxograma-${p.codigo}.svg`, svg, 'image/svg+xml;charset=utf-8');
  els.flowchartModal.close();
  toast(`Fluxograma de ${p.codigo} exportado para SVG`);
}

function openModal() {
  if (!catalogReady) {
    toast('Aguarde a sincronização com a API antes de criar um processo.');
    return;
  }
  els.form.reset();
  els.formSteps.innerHTML = '';
  addFormStep(false);
  $('#f-etapa').innerHTML = STAGES.map(s => `<option value="${esc(s.nome)}">${pad(s.ordem)} · ${esc(s.nome)}</option>`).join('');
  $('#f-status').innerHTML = STATUS.map(s => `<option value="${esc(s.value)}" ${s.value === DEFAULT_NEW_STATUS ? 'selected' : ''}>${esc(s.value)}</option>`).join('');
  materiaisInput.setValues([]);
  equipInput.setValues([]);
  els.form.querySelector('details.more').open = false;
  syncScopeField();
  setFieldError('titulo', '');
  setFieldError('materiais', '');
  $('#f-code-preview').textContent = `Novo processo · PRC-${String(db.seq + 1).padStart(3, '0')}`;
  els.modal.showModal();
  $('#f-titulo').focus();
}

function closeModal() { els.modal.close(); }

function submitProcessForm() {
  materiaisInput.flush();
  equipInput.flush();
  const fd = new FormData(els.form);
  const titulo = String(fd.get('titulo') || '').trim();
  const todas = els.formTodas.checked;
  const materiais = todas ? [] : materiaisInput.values;

  setFieldError('titulo', titulo ? '' : 'Informe o título do processo.');
  setFieldError('materiais', todas || materiais.length ? '' : 'Escolha ao menos uma linha (ou crie uma digitando o nome), ou ative “Todas as linhas”.');
  if (!titulo) { $('#f-titulo').focus(); return; }
  if (!todas && !materiais.length) { materiaisInput.focus(); return; }

  const tarefas = collectFormSteps();
  if (!tarefas) return;

  db.seq += 1;
  const now = new Date().toISOString();
  const codigo = `PRC-${String(db.seq).padStart(3, '0')}`;
  const processo = {
    id: uid('prc'),
    codigo,
    titulo,
    resumo_resultado: String(fd.get('resumo_resultado') || '').trim(),
    todas_linhas: todas,
    materiais: materiais.map(ensureTag), // cria tags novas aqui
    etapa: String(fd.get('etapa')),
    status_maturidade: String(fd.get('status') || DEFAULT_NEW_STATUS),
    responsavel: String(fd.get('responsavel') || '').trim(),
    tempo_estimado: String(fd.get('tempo_estimado') || '').trim(),
    equipamentos_vinculados: equipInput.values,
    tarefas,
    execucoes: [],
    legado: {
      status: 'em_andamento',
      responsavel: '',
      objetivo_fase: '',
      visao_geral: '',
      objetivos: '',
      equipe: '',
      escopo: '',
      definicao_processos: '',
      fluxograma_url: '',
      detalhamento_etapas: '',
      indicadores_desempenho: '',
      melhorias_sugeridas: '',
      licoes_aprendidas: '',
      anexos_url: '',
      imagem_url: '',
    },
    criado_em: now,
    atualizado_em: now,
  };
  db.processos.push(processo);

  // Garante que o processo recém-criado fique visível com os filtros atuais.
  if (ui.status !== ALL && ui.status !== processo.status_maturidade) ui.status = ALL;
  ui.query = '';
  els.search.value = '';

  closeModal();
  commit();
  openDrawer(processo.id);
  const row = els.board.querySelector(`[data-process-id="${CSS.escape(processo.id)}"]`);
  if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  toast(`${codigo} criado em ${processo.etapa}`);
}

/* ==========================================================================
 * 9. Eventos (delegação) e inicialização
 * ========================================================================== */
function withDrawerProcess(exporter) {
  const p = getProcess(ui.openId);
  if (!p) {
    toast('Abra um processo para exportá-lo.');
    return;
  }
  exporter(p);
}

const clickHandlers = {
  'start-create-tag': () => { ui.creatingTag = true; renderTagTools(); },
  'open-process': el => openDrawer(el.dataset.processId),
  'close-drawer': () => closeDrawer(),
  'new-process': () => openModal(),
  'close-modal': () => closeModal(),
  'add-form-step': () => addFormStep(),
  'move-form-step': el => moveFormStep(
    Number(el.closest('.creation-step').dataset.stepIndex),
    Number(el.dataset.direction),
  ),
  'remove-form-step': el => removeFormStep(Number(el.closest('.creation-step').dataset.stepIndex)),
  'export-flowchart': () => openFlowchartModal(),
  'export-process-pdf': () => withDrawerProcess(p => actions.printBoard([p], true)),
  'export-process-csv': () => withDrawerProcess(p => actions.exportCsv([p], true)),
  'export-process-flowchart': () => withDrawerProcess(p => openFlowchartModal(p.id)),
  'export-process-svg': () => withDrawerProcess(p => actions.exportSvg([p], true)),
  'export-process-json': () => withDrawerProcess(p => actions.exportProcessJson(p)),
  'close-flowchart-modal': () => els.flowchartModal.close(),
  'add-flow-decision': () => addFlowDecision(),
  'start-run': el => openRunSetup(el.dataset.processId),
  'confirm-start-run': () => confirmStartRun(),
  'resume-run': el => openExecution(el.dataset.runId),
  'view-run': el => openExecution(el.dataset.runId),
  'close-run-modal': () => closeRunModal(),
  'run-save-draft': () => {
    const run = getRun(currentRunId);
    if (saveCurrentRunDraft(run)) toast('Rascunho salvo nesta execução');
  },
  'run-complete-step': () => completeCurrentRunStep(),
  'run-open-deviation': () => {
    const run = getRun(currentRunId);
    if (!run || run.status !== 'active') return;
    saveCurrentRunDraft(run);
    renderRunDeviation(run);
  },
  'run-cancel-deviation': () => {
    const run = getRun(currentRunId);
    if (run && run.status === 'active') renderRunStep(run);
  },
  'run-submit-deviation': () => submitRunDeviation(),
  'export-run': el => exportRun(el.dataset.runId),
  'remove-flow-decision': el => {
    syncFlowchartDecisions();
    flowchartDecisions.splice(Number(el.dataset.decisionIndex), 1);
    renderFlowchartDecisions();
  },
  'download-flowchart': () => downloadFlowchart(),
  'reset-progress': () => actions.resetProgress(getProcess(ui.openId)),
  'remove-task': el => actions.removeTask(getProcess(ui.openId), el.dataset.taskId),
  'undo-remove-task': () => actions.undoRemoveTask(),
  'unlink-tag': el => actions.unlinkTag(getProcess(ui.openId), el.dataset.tag),
  'clear-filters': () => actions.clearFilters(),
  'refresh-data': () => actions.refreshData(),
  'export-json': () => actions.exportJson(),
  'export-selected-json': () => actions.exportSelectedJson(),
  'export-csv': () => actions.exportCsv(),
  'print-board': () => actions.printBoard(),
  'export-svg': () => actions.exportSvg(),
  'clear-selection': () => actions.clearSelection(),
};

document.addEventListener('click', e => {
  if (e.target.closest('[data-role="process-select"]')) return;
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const handler = clickHandlers[el.dataset.action];
  if (handler) {
    handler(el, e);
    const menu = el.closest('.export-menu');
    if (menu) menu.open = false;
  }
});

els.runModal.addEventListener('cancel', () => {
  const run = getRun(currentRunId);
  if (run && run.status === 'active') saveCurrentRunDraft(run);
});
els.runModal.addEventListener('close', () => { currentRunId = null; });

document.addEventListener('submit', e => {
  const form = e.target;
  const kind = form.dataset.form;
  if (!kind) return;
  e.preventDefault();
  const p = getProcess(ui.openId);

  if (kind === 'create-tag') {
    actions.createTag(String(new FormData(form).get('tag') || ''));
  } else if (kind === 'link-tag' && p) {
    actions.linkTag(p, String(new FormData(form).get('tag') || ''));
  } else if (kind === 'add-task' && p) {
    const fd = new FormData(form);
    const titulo = String(fd.get('titulo') || '').trim();
    if (!titulo) { form.querySelector('[name="titulo"]').focus(); return; }
    const equipamentos = [...form.querySelectorAll('[data-equipment-option]:checked')].map(option => option.value);
    const semEquipamento = form.querySelector('[data-equipment-none]').checked;
    if (!equipamentos.length && !semEquipamento) {
      form.querySelector('[data-equipment-error]').hidden = false;
      form.querySelector('[data-equipment-option], [data-equipment-none]').focus();
      return;
    }
    actions.addTask(p, {
      titulo,
      parametros: fd.get('parametros'),
      instrucao: String(fd.get('instrucao') || '').trim(),
      duracao: String(fd.get('duracao') || '').trim(),
      equipamentos,
      sem_equipamento: semEquipamento,
    });
    const fresh = els.drawerContent.querySelector('[data-focus-key="add-titulo"]');
    if (fresh) fresh.focus({ preventScroll: true });
  } else if (kind === 'process-form') {
    submitProcessForm();
  }
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.matches('[data-equipment-option], [data-equipment-none]')) {
    const checklist = el.closest('[data-equipment-checklist]');
    const none = checklist.querySelector('[data-equipment-none]');
    if (el.matches('[data-equipment-none]') && el.checked) {
      checklist.querySelectorAll('[data-equipment-option]').forEach(option => { option.checked = false; });
    } else if (el.checked) {
      none.checked = false;
    }
    const field = checklist.closest('.prop-field');
    const error = field && field.querySelector('[data-equipment-error], [data-step-equipment-error]');
    if (error && (none.checked || checklist.querySelector('[data-equipment-option]:checked'))) error.hidden = true;
    return;
  }
  if (el.matches('[data-role="process-select"]')) {
    actions.toggleSelection(el.dataset.processId, el.checked);
    return;
  }
  if (el.matches('[data-role="select-visible"]')) {
    actions.toggleVisibleSelection(el.checked);
    return;
  }
  if (el === els.flowchartProcess) {
    flowchartDecisions = [];
    renderFlowchartDecisions();
    return;
  }
  if (el.matches('[data-flow-field="location"]')) {
    syncFlowchartDecisions();
    const row = el.closest('.flow-decision');
    const decision = flowchartDecisions[Number(row.dataset.decisionIndex)];
    decision.location = Number(el.value);
    renderFlowchartDecisions();
    return;
  }
  if (el.matches('[data-flow-field="yes"], [data-flow-field="no"]')) {
    syncFlowchartDecisions();
    return;
  }
  if (el === els.statusSelect) { ui.status = el.value; renderAll(); return; }
  if (el === els.formTodas) { syncScopeField(); return; }
  const p = getProcess(ui.openId);
  if (!p) return;
  if (el.matches('[data-role="status-select"]')) actions.setStatus(p, el.value);
  else if (el.matches('[data-role="scope-toggle"]')) actions.setScope(p, el.checked);
  else if (el.matches('[data-role="task-check"]')) actions.toggleTask(p, el.dataset.taskId, el.checked);
});

els.search.addEventListener('input', () => {
  ui.query = els.search.value;
  renderAll();
});

document.addEventListener('keydown', e => {
  const t = e.target;

  // Input inline de nova tag: Esc cancela
  if (t.matches && t.matches('[data-role="new-tag-input"]') && e.key === 'Escape') {
    ui.creatingTag = false;
    renderTagTools();
    return;
  }

  // Modal: Ctrl/⌘+Enter cria; Enter em inputs não submete sem querer
  if (els.modal.open && e.key === 'Enter') {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); els.form.requestSubmit(); return; }
    if (t.tagName === 'INPUT') e.preventDefault();
    return;
  }
  if (els.modal.open || els.flowchartModal.open) return;

  if (e.key === '/' && !isTyping(t)) {
    e.preventDefault();
    els.search.focus();
    els.search.select();
  } else if (e.key === 'Escape') {
    if (t === els.search && els.search.value) {
      els.search.value = '';
      ui.query = '';
      renderAll();
    } else if (ui.openId) {
      closeDrawer();
    }
  } else if ((e.key === 'Enter' || e.key === ' ') && t.matches && t.matches('.process')) {
    e.preventDefault();
    openDrawer(t.dataset.processId);
  }
});

// Fecha o input de nova tag ao sair dele vazio
document.addEventListener('focusout', e => {
  if (e.target.matches && e.target.matches('[data-role="new-tag-input"]') && !e.target.value.trim()) {
    setTimeout(() => { if (ui.creatingTag) { ui.creatingTag = false; renderTagTools(); } }, 100);
  }
});

// Clique no backdrop do <dialog> fecha o modal
els.modal.addEventListener('click', e => { if (e.target === els.modal) closeModal(); });
els.flowchartModal.addEventListener('click', e => { if (e.target === els.flowchartModal) els.flowchartModal.close(); });
window.addEventListener('afterprint', () => { els.printExport.innerHTML = ''; });

// Acesso pelo console para depuração / integração futura
window.LEQM = {
  get db() { return db; },
  Store,
  actions,
  openDrawer,
  openNewProcess: openModal,
};

syncThemeFromParent();
initializeCatalog();
