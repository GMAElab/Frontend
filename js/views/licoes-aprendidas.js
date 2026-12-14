(function () {
    const API = '/lessons/';
    const LIMIT = 20;
    const MAX_ANEXOS = 8;
    const EXTENSOES_IMAGEM = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp']);
    const EXTENSOES_VIDEO = new Set(['mp4', 'mov', 'webm']);
    const EXTENSOES_ARQUIVO = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'json', 'xml', 'zip']);
    const ETAPAS = ['lesson-step-context', 'lesson-step-learning', 'lesson-step-application'];
    const CATEGORIAS = [
        ['processo', 'Processo'],
        ['equipamento', 'Equipamento'],
        ['seguranca', 'Segurança'],
        ['qualidade', 'Qualidade'],
        ['comunicacao', 'Comunicação'],
        ['organizacao', 'Organização'],
        ['outro', 'Outro'],
    ];
    const esc = (value) => window.escapeHTML(value == null ? '' : String(value));

    let offset = 0;
    let total = 0;
    let consulta = '';
    let categoria = '';
    let incluiArquivadas = false;
    let buscaTimer = null;
    let referenciasCarregadas = Promise.resolve();
    let currentUser = {};
    let editandoId = null;
    let carregando = false;
    let carregarNovamente = false;
    let etapaAtual = 0;
    let anexosExistentes = 0;
    let licoesCarregadas = new Map();
    let detalheSelecionado = null;
    let detalheOrigem = null;
    let anexosDetalhe = [];
    let pedidoDetalhe = 0;

    function usuarioAtual() {
        try { return JSON.parse(localStorage.getItem('user_data') || '{}'); }
        catch (error) { return {}; }
    }

    function eGestor() {
        return ['admin', 'coordenador'].includes(currentUser.role);
    }

    function dataHoje() {
        const agora = new Date();
        return new Date(agora.getTime() - agora.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    }

    function dataLegivel(value) {
        if (!value) return 'Data não informada';
        const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
        return Number.isNaN(date.getTime()) ? 'Data não informada' : date.toLocaleDateString('pt-BR', { dateStyle: 'medium' });
    }

    function categoryLabel(value) {
        return CATEGORIAS.find(([key]) => key === value)?.[1] || 'Outro';
    }

    function template() {
        const categoryOptions = CATEGORIAS.map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
        document.getElementById('dynamic-content').innerHTML = `
            <div class="lessons-page">
                <header class="page-head">
                    <div>
                        <h1>Lições aprendidas</h1>
                        <p class="lede">Registre o que aconteceu, o que mudou no nosso entendimento e o que pode ajudar na próxima vez.</p>
                    </div>
                    <button type="button" class="btn btn-primary" id="lesson-new">
                        <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                        Nova lição
                    </button>
                </header>

                <div class="modal-overlay" id="lesson-modal" aria-hidden="true">
                    <section class="modal-content modal-lg lessons-modal" role="dialog" aria-modal="true" aria-labelledby="lessons-form-title">
                        <header class="modal-header">
                            <div>
                                <h3 id="lessons-form-title">Nova lição aprendida</h3>
                                <p class="lesson-modal-description">Organize o registro em contexto, aprendizado e aplicação.</p>
                            </div>
                            <button type="button" class="modal-close" id="lesson-close" aria-label="Fechar">
                                <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"><line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/></svg>
                            </button>
                        </header>

                        <nav class="tabs-nav lesson-tabs" role="tablist" aria-label="Etapas da lição aprendida">
                            <button type="button" class="tab-btn lesson-tab-btn active" id="lesson-tab-context" role="tab" aria-selected="true" aria-controls="lesson-step-context" data-step="0"><span class="mono">1</span>Contexto</button>
                            <button type="button" class="tab-btn lesson-tab-btn" id="lesson-tab-learning" role="tab" aria-selected="false" aria-controls="lesson-step-learning" data-step="1"><span class="mono">2</span>Aprendizado</button>
                            <button type="button" class="tab-btn lesson-tab-btn" id="lesson-tab-application" role="tab" aria-selected="false" aria-controls="lesson-step-application" data-step="2"><span class="mono">3</span>Aplicação</button>
                        </nav>

                        <form id="lessons-form" class="lessons-form">
                            <div id="lesson-step-context" class="tab-content" role="tabpanel" aria-labelledby="lesson-tab-context">
                                <div class="field-grid">
                                    <div class="input-group">
                                        <label for="lesson-title">Título</label>
                                        <input class="form-control" id="lesson-title" name="titulo" required minlength="4" maxlength="140" placeholder="Ex.: Aguardar estabilização térmica antes da leitura">
                                    </div>
                                    <div class="input-group">
                                        <label for="lesson-category">Assunto</label>
                                        <select class="form-control" id="lesson-category" name="categoria">${categoryOptions}</select>
                                    </div>
                                    <div class="input-group">
                                        <label for="lesson-date">Data em que aconteceu</label>
                                        <input class="form-control" id="lesson-date" name="data_ocorrencia" type="date" required>
                                    </div>
                                    <div class="input-group span-2">
                                        <label for="lesson-context">O que aconteceu?</label>
                                        <textarea class="form-control" id="lesson-context" name="contexto" required minlength="10" maxlength="3000" rows="4" placeholder="Descreva a situação de forma objetiva."></textarea>
                                    </div>
                                </div>
                            </div>

                            <div id="lesson-step-learning" class="tab-content hidden" role="tabpanel" aria-labelledby="lesson-tab-learning">
                                <div class="field-grid">
                                    <div class="input-group span-2">
                                        <label for="lesson-learning">O que aprendemos?</label>
                                        <textarea class="form-control" id="lesson-learning" name="aprendizado" required minlength="10" maxlength="3000" rows="5" placeholder="Registre a descoberta, a causa ou o cuidado que vale compartilhar."></textarea>
                                    </div>
                                    <div class="input-group span-2">
                                        <label for="lesson-action">O que recomenda fazer na próxima vez? <span class="text-muted">(opcional)</span></label>
                                        <textarea class="form-control" id="lesson-action" name="acao_recomendada" maxlength="1500" rows="4" placeholder="Uma ação concreta ajuda a transformar a observação em melhoria."></textarea>
                                    </div>
                                </div>
                            </div>

                            <div id="lesson-step-application" class="tab-content hidden" role="tabpanel" aria-labelledby="lesson-tab-application">
                                <div class="field-grid">
                                    <div class="input-group">
                                        <label for="lesson-process">Processo relacionado <span class="text-muted">(opcional)</span></label>
                                        <select class="form-control" id="lesson-process"><option value="">Nenhum processo</option></select>
                                    </div>
                                    <div class="input-group">
                                        <label for="lesson-equipment">Equipamento relacionado <span class="text-muted">(opcional)</span></label>
                                        <select class="form-control" id="lesson-equipment"><option value="">Nenhum equipamento</option></select>
                                    </div>
                                    <div class="input-group span-2">
                                        <label for="lesson-tags">Palavras-chave <span class="text-muted">(separadas por vírgula)</span></label>
                                        <input class="form-control" id="lesson-tags" name="tags" maxlength="240" placeholder="ex.: preparação, repetibilidade">
                                    </div>
                                    <div class="input-group span-2">
                                        <label for="lesson-files">Arquivos de apoio <span class="text-muted">(opcional)</span></label>
                                        <input class="form-control" id="lesson-files" type="file" multiple accept=".png,.jpg,.jpeg,.gif,.webp,.mp4,.mov,.webm,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.json,.xml,.zip">
                                        <span class="help">Até 8 anexos por lição. Imagens: 10 MB; vídeos: 30 MB; documentos e dados: 15 MB cada.</span>
                                        <div id="lesson-file-list" class="lesson-file-list" aria-live="polite"></div>
                                    </div>
                                </div>
                            </div>

                            <div class="modal-footer split lesson-modal-footer">
                                <span id="lesson-form-feedback" class="text-muted" role="status" aria-live="polite"></span>
                                <div class="lesson-modal-actions">
                                    <button type="button" class="btn btn-secondary" id="lesson-cancel">Cancelar</button>
                                    <button type="button" class="btn btn-secondary hidden" id="lesson-previous">Anterior</button>
                                    <button type="button" class="btn btn-secondary" id="lesson-next">Continuar</button>
                                    <button type="submit" class="btn btn-primary hidden" id="lesson-submit">Registrar lição</button>
                                </div>
                            </div>
                        </form>
                    </section>
                </div>

                <div class="modal-overlay" id="lesson-detail-modal" aria-hidden="true">
                    <section class="modal-content modal-lg lessons-detail-modal" role="dialog" aria-modal="true" aria-labelledby="lesson-detail-title">
                        <header class="modal-header">
                            <div>
                                <p class="eyebrow">Lição aprendida</p>
                                <h3 id="lesson-detail-title"></h3>
                            </div>
                            <button type="button" class="modal-close" id="lesson-detail-close" aria-label="Fechar detalhes">
                                <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"><line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/></svg>
                            </button>
                        </header>
                        <div id="lesson-detail-body" class="lesson-detail-body"></div>
                        <div class="lesson-export-actions" aria-label="Exportar lição">
                            <button type="button" class="btn btn-secondary btn-sm" data-lesson-export="pdf">Imprimir / salvar PDF</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-lesson-export="png">Baixar PNG</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-lesson-export="jpg">Baixar JPG</button>
                        </div>
                        <p class="lesson-export-note">As imagens anexadas aparecem na exportação. Outros arquivos são listados pelo nome e podem ser baixados nesta janela.</p>
                        <footer class="modal-footer split lesson-detail-footer">
                            <span id="lesson-detail-status" class="text-muted" role="status" aria-live="polite"></span>
                            <div class="lesson-modal-actions">
                                <button type="button" class="btn btn-secondary hidden" id="lesson-detail-edit">Editar lição</button>
                                <button type="button" class="btn btn-secondary" id="lesson-detail-close-bottom">Fechar</button>
                            </div>
                        </footer>
                    </section>
                </div>

                <section aria-label="Lições registradas">
                    <div class="lessons-controls">
                        <input type="search" class="form-control" id="lesson-search" aria-label="Buscar lições" placeholder="Buscar por título ou conteúdo">
                        <select class="form-control" id="lesson-filter-category" aria-label="Filtrar por assunto">
                            <option value="">Todos os assuntos</option>${categoryOptions}
                        </select>
                        ${eGestor() ? `<label class="lessons-archive-toggle"><input type="checkbox" id="lesson-show-archived"> Mostrar arquivadas</label>` : ''}
                    </div>
                    <p class="text-muted" id="lesson-result-count" aria-live="polite"></p>
                    <div class="lessons-feed" id="lessons-feed" aria-live="polite"></div>
                    <button type="button" class="btn btn-secondary lessons-more hidden" id="lessons-more">Carregar mais</button>
                </section>
            </div>`;
    }

    function construirCard(item) {
        licoesCarregadas.set(item.id, item);
        const quantidadeAnexos = Number(item.anexos_count) || 0;
        const podeEditar = item.autor_id === currentUser.id || eGestor();
        const actions = [`<button type="button" class="link-btn" data-lesson-action="details" data-lesson-id="${item.id}">Detalhes</button>`];
        if (podeEditar && !item.arquivada_em) {
            actions.push(`<button type="button" class="link-btn" data-lesson-action="edit" data-lesson-id="${item.id}">Editar</button>`);
            actions.push(`<button type="button" class="link-btn danger" data-lesson-action="archive" data-lesson-id="${item.id}">Arquivar</button>`);
        } else if (eGestor() && item.arquivada_em) {
            actions.push(`<button type="button" class="link-btn" data-lesson-action="restore" data-lesson-id="${item.id}">Restaurar</button>`);
        }
        const links = [
            item.processo_nome ? `<span class="badge">Processo: ${esc(item.processo_nome)}</span>` : '',
            item.equipamento_nome ? `<span class="badge">Equipamento: ${esc(item.equipamento_nome)}</span>` : '',
            quantidadeAnexos ? `<span class="badge">${quantidadeAnexos} ${quantidadeAnexos === 1 ? 'anexo' : 'anexos'}</span>` : '',
            item.arquivada_em ? '<span class="badge badge-warning">Arquivada</span>' : '',
        ].filter(Boolean).join('');
        const tags = Array.isArray(item.tags) ? item.tags.map(tag => `<span class="badge badge-tag">${esc(tag)}</span>`).join('') : '';

        return `<article class="lesson-entry">
            <time class="lesson-entry-date" datetime="${esc(item.data_ocorrencia)}">${esc(dataLegivel(item.data_ocorrencia))}</time>
            <div class="lesson-entry-content">
                <div class="lesson-entry-top">
                    <div>
                        <h3>${esc(item.titulo)}</h3>
                        <div class="lesson-entry-meta"><span class="badge">${esc(categoryLabel(item.categoria))}</span><span>${esc(item.autor_nome || 'Pessoa do laboratório')}</span></div>
                    </div>
                    <div class="lesson-entry-actions">${actions.join('')}</div>
                </div>
                ${links ? `<div class="lesson-entry-links">${links}</div>` : ''}
                <section class="lesson-entry-section"><h4>O que aconteceu</h4><p>${esc(item.contexto)}</p></section>
                <section class="lesson-entry-section"><h4>O que aprendemos</h4><p>${esc(item.aprendizado)}</p></section>
                ${item.acao_recomendada ? `<section class="lesson-entry-section"><h4>Recomendação</h4><p>${esc(item.acao_recomendada)}</p></section>` : ''}
                ${tags ? `<div class="lesson-entry-tags">${tags}</div>` : ''}
            </div>
        </article>`;
    }

    function renderizarVazio() {
        const feed = document.getElementById('lessons-feed');
        if (consulta || categoria || incluiArquivadas) {
            feed.innerHTML = window.UI.emptyState({ title: 'Nenhuma lição encontrada', description: 'Tente outra busca ou escolha um assunto diferente.' });
        } else {
            feed.innerHTML = window.UI.emptyState({ title: 'Ainda não há lições registradas', description: 'Registre uma descoberta, um cuidado ou algo que a equipe possa fazer melhor na próxima vez.' });
        }
    }

    async function carregar(append) {
        const feed = document.getElementById('lessons-feed');
        if (!feed) return;
        if (carregando) {
            if (!append) carregarNovamente = true;
            return;
        }
        carregando = true;
        if (!append) {
            offset = 0;
            feed.innerHTML = window.UI.loading('Carregando lições');
        }
        const params = new URLSearchParams({ skip: String(offset), limit: String(LIMIT) });
        if (consulta) params.set('q', consulta);
        if (categoria) params.set('categoria', categoria);
        if (incluiArquivadas) params.set('inclui_arquivadas', 'true');
        try {
            const response = await window.api.fetchProtected(`${API}?${params.toString()}`);
            if (!response.ok) throw new Error(`Não foi possível carregar as lições (${response.status}).`);
            const items = await response.json();
            total = Number(response.headers.get('X-Total-Count') || items.length);
            if (!append) {
                feed.innerHTML = '';
                licoesCarregadas = new Map();
            }
            if (!items.length && !offset) renderizarVazio();
            else feed.insertAdjacentHTML('beforeend', items.map(construirCard).join(''));
            offset += items.length;
            document.getElementById('lesson-result-count').textContent = `${total} ${total === 1 ? 'lição' : 'lições'}`;
            document.getElementById('lessons-more').classList.toggle('hidden', offset >= total);
        } catch (error) {
            if (!append) feed.innerHTML = window.UI.errorState(error.message || 'Não foi possível carregar as lições.');
            window.UI.showToast(error.message || 'Falha ao carregar as lições.', 'error');
        } finally {
            carregando = false;
            if (carregarNovamente) {
                carregarNovamente = false;
                carregar(false);
            }
        }
    }

    async function carregarOpcoes(selectId, endpoint, nomeCampo, descricao) {
        try {
            const response = await window.api.fetchProtected(endpoint);
            if (!response.ok) throw new Error(`Não foi possível carregar ${descricao} (${response.status}).`);
            const items = await response.json();
            const select = document.getElementById(selectId);
            if (!select) return;
            const options = items.map((item) => {
                const nome = item[nomeCampo] || item.nome || `Registro ${item.id}`;
                return `<option value="${Number(item.id)}">${esc(nome)}</option>`;
            }).join('');
            select.insertAdjacentHTML('beforeend', options);
        } catch (error) {
            window.UI.showToast(error.message || `Não foi possível carregar ${descricao}.`, 'warning');
        }
    }

    function tamanhoLegivel(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        return bytes >= 1024 * 1024
            ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
            : `${Math.round(bytes / 1024)} KB`;
    }

    function validarSelecaoArquivos() {
        const input = document.getElementById('lesson-files');
        const lista = document.getElementById('lesson-file-list');
        const files = Array.from(input.files || []);
        const erros = [];

        if (files.length + anexosExistentes > MAX_ANEXOS) {
            erros.push(`Cada lição aceita até ${MAX_ANEXOS} anexos.`);
        }
        files.forEach((file) => {
            const extensao = (file.name.split('.').pop() || '').toLowerCase();
            let limite = 15 * 1024 * 1024;
            if (EXTENSOES_IMAGEM.has(extensao)) limite = 10 * 1024 * 1024;
            else if (EXTENSOES_VIDEO.has(extensao)) limite = 30 * 1024 * 1024;
            else if (!EXTENSOES_ARQUIVO.has(extensao)) {
                erros.push(`${file.name}: formato não permitido.`);
                return;
            }
            if (file.size > limite) {
                erros.push(`${file.name}: excede o limite de ${tamanhoLegivel(limite)}.`);
            }
        });

        if (erros.length) {
            input.value = '';
            lista.innerHTML = '';
            window.UI.showToast(erros.join(' '), 'warning');
            return;
        }

        lista.innerHTML = files.map((file) =>
            `<span class="lesson-file-chip">${esc(file.name)} <span>${tamanhoLegivel(file.size)}</span></span>`
        ).join('');
    }

    async function enviarArquivosSelecionados(licaoId) {
        const input = document.getElementById('lesson-files');
        const files = Array.from(input.files || []);
        const falhas = [];
        let enviados = 0;

        for (const file of files) {
            const formData = new FormData();
            formData.append('file', file);
            try {
                const response = await window.api.fetchProtected(`${API}${licaoId}/attachments`, {
                    method: 'POST',
                    body: formData,
                });
                if (!response.ok) {
                    const data = await response.json().catch(() => ({}));
                    throw new Error(data.detail || `Falha no envio (${response.status}).`);
                }
                enviados += 1;
            } catch (error) {
                falhas.push(`${file.name}: ${error.message || 'falha no envio'}`);
            }
        }

        input.value = '';
        document.getElementById('lesson-file-list').innerHTML = '';
        return { enviados, falhas };
    }

    function payloadForm() {
        return {
            titulo: document.getElementById('lesson-title').value.trim(),
            categoria: document.getElementById('lesson-category').value,
            contexto: document.getElementById('lesson-context').value.trim(),
            aprendizado: document.getElementById('lesson-learning').value.trim(),
            acao_recomendada: document.getElementById('lesson-action').value.trim() || null,
            data_ocorrencia: document.getElementById('lesson-date').value,
            tags: document.getElementById('lesson-tags').value.split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 8),
            processo_id: document.getElementById('lesson-process').value ? Number(document.getElementById('lesson-process').value) : null,
            equipamento_id: document.getElementById('lesson-equipment').value ? Number(document.getElementById('lesson-equipment').value) : null,
        };
    }

    function urlHttpSegura(value) {
        if (!value) return null;
        try {
            const url = new URL(value, window.location.origin);
            return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
        } catch (error) {
            return null;
        }
    }

    function htmlAnexo(anexo, podeRemover) {
        const url = urlHttpSegura(anexo.url);
        const nome = esc(anexo.nome_arquivo);
        const tamanho = tamanhoLegivel(Number(anexo.tamanho_bytes) || 0);
        const remover = podeRemover
            ? `<button type="button" class="link-btn danger" data-remove-attachment="${Number(anexo.id)}">Remover</button>`
            : '';

        if (!url) {
            return `<article class="lesson-attachment"><p>Não foi possível gerar um link seguro para ${nome}.</p>${remover}</article>`;
        }
        let preview = `<a class="lesson-attachment-file" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${nome}</a>`;
        if (anexo.tipo === 'imagem') {
            preview = `<a class="lesson-attachment-preview" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(url)}" alt="${nome}" loading="lazy"></a>`;
        } else if (anexo.tipo === 'video') {
            preview = `<video class="lesson-attachment-video" controls preload="metadata"><source src="${esc(url)}" type="${esc(anexo.content_type)}">Seu navegador não consegue reproduzir este vídeo.</video>`;
        }
        return `<article class="lesson-attachment">
            ${preview}
            <div class="lesson-attachment-meta"><span>${nome}</span><span>${tamanho}</span>${remover}</div>
        </article>`;
    }

    function renderizarDetalhe(item) {
        const podeEditar = !item.arquivada_em && (item.autor_id === currentUser.id || eGestor());
        const vinculos = [
            item.processo_nome ? `<div><dt>Processo</dt><dd>${esc(item.processo_nome)}</dd></div>` : '',
            item.equipamento_nome ? `<div><dt>Equipamento</dt><dd>${esc(item.equipamento_nome)}</dd></div>` : '',
        ].filter(Boolean).join('');
        const tags = Array.isArray(item.tags) && item.tags.length
            ? item.tags.map(tag => `<span class="badge badge-tag">${esc(tag)}</span>`).join('')
            : '<span class="text-muted">Sem palavras-chave</span>';
        const anexos = anexosDetalhe.length
            ? anexosDetalhe.map(anexo => htmlAnexo(anexo, podeEditar)).join('')
            : '<p class="text-muted">Nenhum arquivo foi anexado.</p>';

        document.getElementById('lesson-detail-title').textContent = item.titulo;
        document.getElementById('lesson-detail-edit').classList.toggle('hidden', !podeEditar);
        document.getElementById('lesson-detail-body').innerHTML = `
            <div class="lesson-detail-meta">
                <span class="badge">${esc(categoryLabel(item.categoria))}</span>
                <span>${esc(dataLegivel(item.data_ocorrencia))}</span>
                <span>Registrada por ${esc(item.autor_nome || 'Pessoa do laboratório')}</span>
                ${item.arquivada_em ? '<span class="badge badge-warning">Arquivada</span>' : ''}
            </div>
            <section class="lesson-detail-section"><h4>O que aconteceu</h4><p>${esc(item.contexto)}</p></section>
            <section class="lesson-detail-section"><h4>O que aprendemos</h4><p>${esc(item.aprendizado)}</p></section>
            ${item.acao_recomendada ? `<section class="lesson-detail-section"><h4>Recomendação</h4><p>${esc(item.acao_recomendada)}</p></section>` : ''}
            ${vinculos ? `<dl class="lesson-detail-links">${vinculos}</dl>` : ''}
            <div class="lesson-entry-tags">${tags}</div>
            <section class="lesson-detail-section">
                <h4>Arquivos de apoio <span class="text-muted">(${anexosDetalhe.length})</span></h4>
                <div class="lesson-attachments">${anexos}</div>
            </section>`;
        document.getElementById('lesson-detail-status').textContent = '';
    }

    async function abrirDetalhe(item) {
        const requisicao = ++pedidoDetalhe;
        const modal = document.getElementById('lesson-detail-modal');
        if (!modal.classList.contains('is-open')) detalheOrigem = document.activeElement;
        detalheSelecionado = item;
        anexosDetalhe = [];
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        document.getElementById('lesson-detail-title').textContent = item.titulo;
        document.getElementById('lesson-detail-edit').classList.add('hidden');
        document.getElementById('lesson-detail-body').innerHTML = window.UI.loading('Carregando detalhes');

        try {
            const response = await window.api.fetchProtected(`${API}${item.id}/attachments`);
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.detail || 'Não foi possível carregar os arquivos da lição.');
            }
            const anexos = await response.json();
            if (requisicao !== pedidoDetalhe) return;
            anexosDetalhe = anexos;
            renderizarDetalhe(item);
        } catch (error) {
            if (requisicao !== pedidoDetalhe) return;
            const body = document.getElementById('lesson-detail-body');
            body.textContent = error.message || 'Não foi possível carregar os detalhes.';
            document.getElementById('lesson-detail-status').textContent = 'Tente abrir os detalhes novamente.';
            window.UI.showToast(error.message || 'Não foi possível carregar os detalhes.', 'error');
        }
    }

    function fecharDetalhe(restaurarFoco) {
        pedidoDetalhe += 1;
        const modal = document.getElementById('lesson-detail-modal');
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        detalheSelecionado = null;
        anexosDetalhe = [];
        if (restaurarFoco !== false && detalheOrigem && detalheOrigem.isConnected) detalheOrigem.focus();
        detalheOrigem = null;
    }

    async function removerAnexoDetalhe(anexoId) {
        if (!detalheSelecionado) return;
        const item = detalheSelecionado;
        const confirmado = await window.UI.confirm('Este arquivo será removido permanentemente da lição.', {
            title: 'Remover anexo?',
            danger: true,
            confirmText: 'Remover',
        });
        if (!confirmado || !detalheSelecionado || detalheSelecionado.id !== item.id) return;

        try {
            const response = await window.api.fetchProtected(
                `${API}${detalheSelecionado.id}/attachments/${anexoId}`,
                { method: 'DELETE' }
            );
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.detail || 'Não foi possível remover o arquivo.');
            }
            window.UI.showToast('Anexo removido.', 'success');
            await abrirDetalhe(item);
            await carregar(false);
        } catch (error) {
            window.UI.showToast(error.message || 'Não foi possível remover o arquivo.', 'error');
        }
    }

    async function carregarImagensExportacao(item, anexos) {
        const imagens = [];
        try {
            for (const anexo of anexos.filter(itemAnexo => itemAnexo.tipo === 'imagem')) {
                const response = await window.api.fetchProtected(
                    `${API}${item.id}/attachments/${anexo.id}/content`
                );
                if (!response.ok) {
                    const data = await response.json().catch(() => ({}));
                    throw new Error(data.detail || `Não foi possível carregar ${anexo.nome_arquivo}.`);
                }
                const blob = await response.blob();
                if (!blob.type.startsWith('image/')) {
                    throw new Error(`O arquivo ${anexo.nome_arquivo} não é uma imagem válida.`);
                }
                const url = URL.createObjectURL(blob);
                const image = new Image();
                imagens.push({ anexo, image, url });
                const carregamento = new Promise((resolve, reject) => {
                    image.onload = resolve;
                    image.onerror = () => reject(new Error(`Não foi possível abrir ${anexo.nome_arquivo}.`));
                });
                image.src = url;
                await carregamento;
            }
            return imagens;
        } catch (error) {
            imagens.forEach(imagem => URL.revokeObjectURL(imagem.url));
            throw error;
        }
    }

    function liberarImagensExportacao(imagens) {
        imagens.forEach(imagem => URL.revokeObjectURL(imagem.url));
    }

    async function exportarPdf(item, anexos) {
        const popup = window.open('', '_blank');
        if (!popup) throw new Error('O navegador bloqueou a nova janela. Permita pop-ups para imprimir ou salvar em PDF.');
        let imagens = [];
        try {
            imagens = await carregarImagensExportacao(item, anexos);
            const imagensHtml = imagens.length
                ? imagens.map(({ anexo, url }) => `
                    <figure class="evidence">
                        <img src="${esc(url)}" alt="${esc(anexo.nome_arquivo)}">
                        <figcaption>${esc(anexo.nome_arquivo)}</figcaption>
                    </figure>`).join('')
                : '<p class="muted">Nenhuma imagem anexada.</p>';
            const outrosAnexos = anexos.filter(anexo => anexo.tipo !== 'imagem');
            const listaOutrosAnexos = outrosAnexos.length
                ? `<ul>${outrosAnexos.map(anexo => `<li>${esc(anexo.nome_arquivo)} — ${esc(anexo.tipo)}</li>`).join('')}</ul>`
                : '<p class="muted">Nenhum outro arquivo anexado.</p>';
            const vinculos = [
                item.processo_nome ? `<p><strong>Processo relacionado:</strong> ${esc(item.processo_nome)}</p>` : '',
                item.equipamento_nome ? `<p><strong>Equipamento relacionado:</strong> ${esc(item.equipamento_nome)}</p>` : '',
            ].filter(Boolean).join('');
            popup.document.open();
            popup.document.write(`<!doctype html>
                <html lang="pt-BR">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1">
                    <title>${esc(item.titulo)}</title>
                    <style>
                        @page { size: A4; margin: 16mm; }
                        * { box-sizing: border-box; }
                        body { margin: 0; color: #172522; background: #fff; font: 15px/1.6 Arial, sans-serif; }
                        main { max-width: 780px; margin: 28px auto; }
                        header { padding-bottom: 18px; border-bottom: 3px solid #246a60; }
                        .brand { margin: 0 0 8px; color: #246a60; font-size: 12px; font-weight: 700; }
                        h1 { margin: 0; font-size: 30px; line-height: 1.2; overflow-wrap: anywhere; }
                        h2 { margin: 0 0 8px; font-size: 16px; line-height: 1.35; }
                        p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
                        .meta { margin-top: 10px; color: #52615c; font-size: 12px; }
                        .section { margin-top: 22px; break-inside: avoid; }
                        .section p { padding-left: 12px; border-left: 2px solid #d5e2de; }
                        .evidence { margin: 14px 0 22px; padding: 12px; border: 1px solid #d5ddda; border-radius: 6px; break-inside: avoid; }
                        .evidence img { display: block; width: auto; max-width: 100%; max-height: 230mm; height: auto; margin: 0 auto; object-fit: contain; }
                        .evidence figcaption { margin-top: 8px; color: #52615c; font-size: 12px; overflow-wrap: anywhere; }
                        .muted, li { color: #52615c; }
                        ul { margin: 0; padding-left: 22px; overflow-wrap: anywhere; }
                        .note { margin-top: 24px; padding-top: 12px; border-top: 1px solid #d5ddda; color: #52615c; font-size: 12px; }
                        .print { margin-bottom: 22px; padding: 10px 14px; border: 0; border-radius: 6px; color: white; background: #246a60; font: inherit; cursor: pointer; }
                        @media print { .print { display: none; } main { margin: 0; } }
                    </style>
                </head>
                <body><main>
                    <button class="print" type="button">Imprimir / salvar como PDF</button>
                    <header>
                        <p class="brand">SGCI · LIÇÕES APRENDIDAS</p>
                        <h1>${esc(item.titulo)}</h1>
                        <p class="meta">${esc(categoryLabel(item.categoria))} | ${esc(dataLegivel(item.data_ocorrencia))} | ${esc(item.autor_nome || 'Pessoa do laboratório')}</p>
                    </header>
                    <section class="section"><h2>O que aconteceu</h2><p>${esc(item.contexto)}</p></section>
                    <section class="section"><h2>O que aprendemos</h2><p>${esc(item.aprendizado)}</p></section>
                    ${item.acao_recomendada ? `<section class="section"><h2>Recomendação</h2><p>${esc(item.acao_recomendada)}</p></section>` : ''}
                    ${vinculos ? `<section class="section"><h2>Vínculos</h2>${vinculos}</section>` : ''}
                    <section class="section"><h2>Palavras-chave</h2><p>${esc(Array.isArray(item.tags) && item.tags.length ? item.tags.join(', ') : 'Nenhuma')}</p></section>
                    <section class="section"><h2>Imagens anexadas</h2>${imagensHtml}</section>
                    <section class="section"><h2>Outros arquivos</h2>${listaOutrosAnexos}</section>
                    <p class="note">As imagens foram incluídas neste resumo. Para acessar os demais arquivos, baixe-os pela janela de detalhes do portal.</p>
                </main></body></html>`);
            popup.document.close();
                popup.document.querySelector('.print').addEventListener('click', () => popup.print());
            popup.addEventListener('pagehide', () => liberarImagensExportacao(imagens), { once: true });
                popup.opener = null;
            popup.focus();
        } catch (error) {
            popup.close();
            liberarImagensExportacao(imagens);
            throw error;
        }
    }

    function quebrarTexto(ctx, texto, largura, fonte) {
        ctx.font = fonte;
        const linhas = [];
        String(texto || '—').split(/\r?\n/).forEach((paragrafo) => {
            if (!paragrafo.trim()) {
                linhas.push('');
                return;
            }
            let linha = '';
            paragrafo.split(/\s+/).forEach((palavra) => {
                const partes = [];
                let parte = '';
                Array.from(palavra).forEach((caractere) => {
                    if (parte && ctx.measureText(parte + caractere).width > largura) {
                        partes.push(parte);
                        parte = '';
                    }
                    parte += caractere;
                });
                if (parte) partes.push(parte);
                partes.forEach((trecho) => {
                    const tentativa = linha ? `${linha} ${trecho}` : trecho;
                    if (ctx.measureText(tentativa).width > largura && linha) {
                        linhas.push(linha);
                        linha = trecho;
                    } else {
                        linha = tentativa;
                    }
                });
            });
            if (linha) linhas.push(linha);
        });
        return linhas.length ? linhas : ['—'];
    }

    async function exportarImagem(item, anexos, formato) {
        const imagens = await carregarImagensExportacao(item, anexos);
        try {
            await document.fonts.ready;
            const canvas = document.createElement('canvas');
            const largura = 1200;
            const margem = 84;
            const larguraTexto = largura - margem * 2;
            canvas.width = largura;
            let ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Este navegador não permite criar a imagem.');

            const fonteTitulo = '600 46px Geist, Arial, sans-serif';
            const fonteMeta = '400 22px Geist, Arial, sans-serif';
            const fonteRotulo = '600 23px Geist, Arial, sans-serif';
            const fonteTexto = '400 26px Geist, Arial, sans-serif';
            const titulo = quebrarTexto(ctx, item.titulo, larguraTexto, fonteTitulo);
            const meta = quebrarTexto(
                ctx,
                `${categoryLabel(item.categoria)} | ${dataLegivel(item.data_ocorrencia)} | ${item.autor_nome || 'Pessoa do laboratório'}`,
                larguraTexto,
                fonteMeta
            );
            const outrosAnexos = anexos.filter(anexo => anexo.tipo !== 'imagem');
            const blocos = [
                ['O que aconteceu', item.contexto],
                ['O que aprendemos', item.aprendizado],
                ...(item.acao_recomendada ? [['Recomendação', item.acao_recomendada]] : []),
                ['Vínculos', [
                    item.processo_nome ? `Processo: ${item.processo_nome}` : '',
                    item.equipamento_nome ? `Equipamento: ${item.equipamento_nome}` : '',
                ].filter(Boolean).join(' | ') || 'Sem vínculos relacionados.'],
                ['Palavras-chave', Array.isArray(item.tags) && item.tags.length ? item.tags.join(', ') : 'Nenhuma'],
                ['Outros arquivos', outrosAnexos.length
                    ? outrosAnexos.map(anexo => `${anexo.nome_arquivo} (${anexo.tipo})`).join(', ')
                    : 'Nenhum outro arquivo anexado.'],
            ].map(([rotulo, texto]) => ({
                rotulo,
                linhas: quebrarTexto(ctx, texto, larguraTexto, fonteTexto),
            }));
            const imagensDimensionadas = imagens.map(({ anexo, image }) => {
                const escala = Math.min(larguraTexto / image.naturalWidth, 850 / image.naturalHeight, 1);
                return {
                    anexo,
                    image,
                    largura: image.naturalWidth * escala,
                    altura: image.naturalHeight * escala,
                    legenda: quebrarTexto(ctx, anexo.nome_arquivo, larguraTexto - 32, fonteMeta),
                };
            });

            let altura = margem + titulo.length * 58 + 28 + meta.length * 32 + 40;
            blocos.forEach((bloco) => { altura += 34 + bloco.linhas.length * 39 + 28; });
            if (imagensDimensionadas.length) {
                altura += 40;
                imagensDimensionadas.forEach((imagem) => {
                    altura += 28 + imagem.legenda.length * 30 + imagem.altura + 36;
                });
            }
            altura += margem;
            canvas.height = altura;
            ctx = canvas.getContext('2d');

            const corTexto = '#172522';
            const corSuave = '#52615c';
            const corMarca = '#246a60';
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, largura, altura);

            let y = margem;
            ctx.fillStyle = corMarca;
            ctx.fillRect(margem - 20, y, 6, 48);
            ctx.fillStyle = corTexto;
            ctx.font = fonteTitulo;
            titulo.forEach((linha) => { ctx.fillText(linha, margem, y + 42); y += 58; });
            y += 14;
            ctx.fillStyle = corSuave;
            ctx.font = fonteMeta;
            meta.forEach((linha) => { ctx.fillText(linha, margem, y + 22); y += 32; });
            y += 14;
            ctx.fillStyle = corMarca;
            ctx.fillRect(margem, y, larguraTexto, 3);
            y += 26;

            blocos.forEach((bloco) => {
                ctx.fillStyle = corMarca;
                ctx.fillRect(margem, y, 4, 25);
                ctx.fillStyle = corTexto;
                ctx.font = fonteRotulo;
                ctx.fillText(bloco.rotulo, margem + 16, y + 21);
                y += 34;
                ctx.fillStyle = corTexto;
                ctx.font = fonteTexto;
                for (const linha of bloco.linhas) {
                    ctx.fillText(linha, margem, y + 26);
                    y += 39;
                }
                y += 28;
            });

            if (imagensDimensionadas.length) {
                ctx.fillStyle = corMarca;
                ctx.fillRect(margem, y, 4, 25);
                ctx.fillStyle = corTexto;
                ctx.font = fonteRotulo;
                ctx.fillText('Imagens anexadas', margem + 16, y + 21);
                y += 40;
                imagensDimensionadas.forEach((imagem) => {
                    ctx.font = fonteMeta;
                    ctx.fillStyle = corSuave;
                    imagem.legenda.forEach((linha) => {
                        ctx.fillText(linha, margem, y + 20);
                        y += 30;
                    });
                    y += 6;
                    ctx.strokeStyle = '#d5ddda';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(margem, y, larguraTexto, imagem.altura + 20);
                    ctx.drawImage(
                        imagem.image,
                        margem + (larguraTexto - imagem.largura) / 2,
                        y + 10,
                        imagem.largura,
                        imagem.altura
                    );
                    y += imagem.altura + 36;
                });
            }

            ctx.fillStyle = corSuave;
            ctx.font = fonteMeta;
            ctx.fillText('SGCI | Lições aprendidas', margem, altura - 30);
            const mime = formato === 'png' ? 'image/png' : 'image/jpeg';
            const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.92));
            if (!blob) throw new Error(`Não foi possível gerar a imagem ${formato.toUpperCase()}.`);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            const nome = String(item.titulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
            link.href = url;
            link.download = `${nome || `licao-${item.id}`}.${formato}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } finally {
            liberarImagensExportacao(imagens);
        }
    }

    function limparFormulario() {
        const form = document.getElementById('lessons-form');
        form.reset();
        document.getElementById('lesson-date').value = dataHoje();
        document.getElementById('lessons-form-title').textContent = 'Nova lição aprendida';
        document.getElementById('lesson-submit').textContent = 'Registrar lição';
        document.getElementById('lesson-form-feedback').textContent = '';
        document.getElementById('lesson-file-list').innerHTML = '';
        anexosExistentes = 0;
        editandoId = null;
        ativarEtapa(0);
        const modal = document.getElementById('lesson-modal');
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        document.getElementById('lesson-new').focus();
    }

    function ativarEtapa(indice) {
        etapaAtual = Math.max(0, Math.min(indice, ETAPAS.length - 1));
        ETAPAS.forEach((id, index) => {
            const painel = document.getElementById(id);
            const botao = document.querySelector(`.lesson-tab-btn[data-step="${index}"]`);
            painel.classList.toggle('hidden', index !== etapaAtual);
            botao.classList.toggle('active', index === etapaAtual);
            botao.setAttribute('aria-selected', String(index === etapaAtual));
        });
        document.getElementById('lesson-previous').classList.toggle('hidden', etapaAtual === 0);
        document.getElementById('lesson-next').classList.toggle('hidden', etapaAtual === ETAPAS.length - 1);
        document.getElementById('lesson-submit').classList.toggle('hidden', etapaAtual !== ETAPAS.length - 1);
    }

    function validarEtapa(indice) {
        const painel = document.getElementById(ETAPAS[indice]);
        const invalido = painel.querySelector(':invalid');
        if (!invalido) return true;
        invalido.reportValidity();
        invalido.focus();
        return false;
    }

    function navegarParaEtapa(indice) {
        if (indice > etapaAtual) {
            for (let atual = etapaAtual; atual < indice; atual += 1) {
                ativarEtapa(atual);
                if (!validarEtapa(atual)) return false;
            }
        }
        ativarEtapa(indice);
        return true;
    }

    function validarFormulario() {
        for (let indice = 0; indice < ETAPAS.length; indice += 1) {
            ativarEtapa(indice);
            if (!validarEtapa(indice)) return false;
        }
        return true;
    }

    function abrirModal() {
        const modal = document.getElementById('lesson-modal');
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        document.getElementById('lesson-title').focus();
    }

    async function enviarFormulario(event) {
        event.preventDefault();
        if (!validarFormulario()) return;
        const button = document.getElementById('lesson-submit');
        button.disabled = true;
        document.getElementById('lesson-form-feedback').textContent = editandoId ? 'Salvando alterações…' : 'Registrando…';
        try {
            const response = await window.api.fetchProtected(editandoId ? `${API}${editandoId}` : API, {
                method: editandoId ? 'PUT' : 'POST',
                body: JSON.stringify(payloadForm()),
            });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.detail || 'Não foi possível salvar a lição.');
            }
            const salva = await response.json();
            const resultadoAnexos = await enviarArquivosSelecionados(salva.id);
            if (resultadoAnexos.falhas.length) {
                editandoId = salva.id;
                anexosExistentes = (Number(salva.anexos_count) || 0) + resultadoAnexos.enviados;
                document.getElementById('lessons-form-title').textContent = 'Editar lição aprendida';
                document.getElementById('lesson-submit').textContent = 'Salvar alterações';
                const mensagem = `Lição salva. Não foi possível enviar: ${resultadoAnexos.falhas.join('; ')}. Selecione novamente os arquivos que falharam.`;
                document.getElementById('lesson-form-feedback').textContent = mensagem;
                window.UI.showToast('A lição foi salva, mas alguns anexos não foram enviados.', 'warning');
                await carregar(false);
                return;
            }
            const mensagemSucesso = resultadoAnexos.enviados
                ? (editandoId ? 'Lição e anexos atualizados.' : 'Lição e anexos registrados.')
                : (editandoId ? 'Lição atualizada.' : 'Lição registrada.');
            window.UI.showToast(mensagemSucesso, 'success');
            limparFormulario();
            await carregar(false);
        } catch (error) {
            document.getElementById('lesson-form-feedback').textContent = error.message || 'Falha ao salvar.';
        } finally {
            button.disabled = false;
        }
    }

    async function preencherEdicao(item) {
        await referenciasCarregadas;
        limparFormulario();
        editandoId = item.id;
        anexosExistentes = Number(item.anexos_count) || 0;
        document.getElementById('lesson-title').value = item.titulo || '';
        document.getElementById('lesson-category').value = item.categoria || 'outro';
        document.getElementById('lesson-context').value = item.contexto || '';
        document.getElementById('lesson-learning').value = item.aprendizado || '';
        document.getElementById('lesson-action').value = item.acao_recomendada || '';
        document.getElementById('lesson-date').value = String(item.data_ocorrencia || '').slice(0, 10);
        document.getElementById('lesson-tags').value = Array.isArray(item.tags) ? item.tags.join(', ') : '';
        document.getElementById('lesson-process').value = item.processo_id ? String(item.processo_id) : '';
        document.getElementById('lesson-equipment').value = item.equipamento_id ? String(item.equipamento_id) : '';
        document.getElementById('lessons-form-title').textContent = 'Editar lição aprendida';
        document.getElementById('lesson-submit').textContent = 'Salvar alterações';
        ativarEtapa(0);
        abrirModal();
    }

    async function executarAcao(button) {
        const id = Number(button.dataset.lessonId);
        const action = button.dataset.lessonAction;
        if (!Number.isInteger(id) || id < 1) return;
        if (action === 'details') {
            const item = licoesCarregadas.get(id);
            if (item) abrirDetalhe(item);
            else window.UI.showToast('Atualize a lista e tente abrir a lição novamente.', 'warning');
            return;
        }
        if (action === 'edit') {
            try {
                const response = await window.api.fetchProtected(`${API}${id}`);
                if (!response.ok) throw new Error('Não foi possível abrir esta lição para edição.');
                await preencherEdicao(await response.json());
            } catch (error) {
                window.UI.showToast(error.message, 'error');
            }
            return;
        }
        if (action === 'archive') {
            const confirmado = await window.UI.confirm('A lição será retirada da lista principal, mas poderá ser restaurada pela coordenação.', { title: 'Arquivar esta lição?', danger: true, confirmText: 'Arquivar' });
            if (!confirmado) return;
        }
        const endpoint = action === 'restore' ? `${API}${id}/restaurar` : `${API}${id}`;
        const method = action === 'archive' ? 'DELETE' : 'POST';
        try {
            const response = await window.api.fetchProtected(endpoint, { method });
            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.detail || 'Não foi possível atualizar a lição.');
            }
            window.UI.showToast(action === 'restore' ? 'Lição restaurada.' : 'Lição arquivada.', 'success');
            await carregar(false);
        } catch (error) {
            window.UI.showToast(error.message, 'error');
        }
    }

    function inicializar() {
        clearTimeout(buscaTimer);
        buscaTimer = null;
        document.body.style.overflow = '';
        currentUser = usuarioAtual();
        offset = 0;
        total = 0;
        consulta = '';
        categoria = '';
        incluiArquivadas = false;
        editandoId = null;
        etapaAtual = 0;
        template();
        document.getElementById('lesson-date').value = dataHoje();
        referenciasCarregadas = Promise.all([
            carregarOpcoes('lesson-process', '/processes/?limit=500', 'nome_processo', 'processos'),
            carregarOpcoes('lesson-equipment', '/equipments/?limit=500', 'nome', 'equipamentos'),
        ]);
        document.getElementById('lesson-new').addEventListener('click', () => {
            limparFormulario();
            abrirModal();
        });
        document.getElementById('lesson-files').addEventListener('change', validarSelecaoArquivos);
        document.getElementById('lesson-close').addEventListener('click', limparFormulario);
        document.getElementById('lesson-cancel').addEventListener('click', limparFormulario);
        document.getElementById('lesson-previous').addEventListener('click', () => ativarEtapa(etapaAtual - 1));
        document.getElementById('lesson-next').addEventListener('click', () => navegarParaEtapa(etapaAtual + 1));
        document.querySelectorAll('.lesson-tab-btn').forEach((button) => {
            button.addEventListener('click', () => navegarParaEtapa(Number(button.dataset.step)));
        });
        const modal = document.getElementById('lesson-modal');
        modal.addEventListener('click', (event) => {
            if (event.target === modal) limparFormulario();
        });
        modal.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && modal.classList.contains('is-open')) limparFormulario();
        });
        const detailModal = document.getElementById('lesson-detail-modal');
        document.getElementById('lesson-detail-close').addEventListener('click', () => fecharDetalhe());
        document.getElementById('lesson-detail-close-bottom').addEventListener('click', () => fecharDetalhe());
        document.getElementById('lesson-detail-edit').addEventListener('click', () => {
            const item = detalheSelecionado;
            if (!item) return;
            fecharDetalhe(false);
            preencherEdicao(item);
        });
        detailModal.addEventListener('click', async (event) => {
            if (event.target === detailModal) {
                fecharDetalhe();
                return;
            }
            const removeButton = event.target.closest('[data-remove-attachment]');
            if (removeButton) {
                removerAnexoDetalhe(Number(removeButton.dataset.removeAttachment));
                return;
            }
            const exportButton = event.target.closest('[data-lesson-export]');
            if (!exportButton || !detalheSelecionado) return;
            const format = exportButton.dataset.lessonExport;
            exportButton.disabled = true;
            try {
                if (format === 'pdf') {
                    await exportarPdf(detalheSelecionado, anexosDetalhe);
                } else {
                    await exportarImagem(detalheSelecionado, anexosDetalhe, format);
                    window.UI.showToast(`${format.toUpperCase()} baixado.`, 'success');
                }
            } catch (error) {
                window.UI.showToast(error.message || 'Não foi possível exportar a lição.', 'error');
            } finally {
                exportButton.disabled = false;
            }
        });
        detailModal.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && detailModal.classList.contains('is-open')) fecharDetalhe();
        });
        document.getElementById('lessons-form').addEventListener('submit', enviarFormulario);
        document.getElementById('lessons-feed').addEventListener('click', (event) => {
            const button = event.target.closest('[data-lesson-action]');
            if (button) executarAcao(button);
        });
        document.getElementById('lessons-more').addEventListener('click', () => carregar(true));
        document.getElementById('lesson-search').addEventListener('input', (event) => {
            clearTimeout(buscaTimer);
            buscaTimer = setTimeout(() => {
                consulta = event.target.value.trim();
                carregar(false);
            }, 250);
        });
        document.getElementById('lesson-filter-category').addEventListener('change', (event) => {
            categoria = event.target.value;
            carregar(false);
        });
        const archiveToggle = document.getElementById('lesson-show-archived');
        if (archiveToggle) archiveToggle.addEventListener('change', (event) => {
            incluiArquivadas = event.target.checked;
            carregar(false);
        });
        carregar(false);
    }

    document.addEventListener('viewChanged', (event) => {
        if (event.detail.view === 'lessons') inicializar();
    });
})();
