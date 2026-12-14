(function () {
    const API = '/lessons/';
    const LIMIT = 20;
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
                </header>

                <section class="lessons-capture" aria-labelledby="lessons-form-title">
                    <div class="lessons-capture-head">
                        <div>
                            <h2 id="lessons-form-title">Uma observação útil para a equipe</h2>
                            <p>Leva poucos minutos. O registro fica disponível para as pessoas do laboratório.</p>
                        </div>
                    </div>
                    <form id="lessons-form" class="lessons-form">
                        <div class="input-group">
                            <label for="lesson-title">Título</label>
                            <input class="form-control" id="lesson-title" name="titulo" required minlength="4" maxlength="140" placeholder="Ex.: Aguardar estabilização térmica antes da leitura">
                        </div>
                        <div class="input-group">
                            <label for="lesson-category">Assunto</label>
                            <select class="form-control" id="lesson-category" name="categoria">${categoryOptions}</select>
                        </div>
                        <div class="input-group lesson-wide">
                            <label for="lesson-context">O que aconteceu?</label>
                            <textarea class="form-control" id="lesson-context" name="contexto" required minlength="10" maxlength="3000" rows="3" placeholder="Descreva a situação de forma objetiva."></textarea>
                        </div>
                        <div class="input-group lesson-wide">
                            <label for="lesson-learning">O que aprendemos?</label>
                            <textarea class="form-control" id="lesson-learning" name="aprendizado" required minlength="10" maxlength="3000" rows="3" placeholder="Registre a descoberta, a causa ou o cuidado que vale compartilhar."></textarea>
                        </div>
                        <div class="input-group lesson-wide">
                            <label for="lesson-action">O que recomenda fazer na próxima vez? <span class="text-muted">(opcional)</span></label>
                            <textarea class="form-control" id="lesson-action" name="acao_recomendada" maxlength="1500" rows="2" placeholder="Uma ação concreta ajuda a transformar a observação em melhoria."></textarea>
                        </div>
                        <div class="input-group">
                            <label for="lesson-date">Data em que aconteceu</label>
                            <input class="form-control" id="lesson-date" name="data_ocorrencia" type="date" required>
                        </div>
                        <div class="input-group">
                            <label for="lesson-tags">Palavras-chave <span class="text-muted">(separadas por vírgula)</span></label>
                            <input class="form-control" id="lesson-tags" name="tags" maxlength="240" placeholder="ex.: preparação, repetibilidade">
                        </div>
                        <div class="input-group">
                            <label for="lesson-process">Processo relacionado <span class="text-muted">(opcional)</span></label>
                            <select class="form-control" id="lesson-process"><option value="">Nenhum processo</option></select>
                        </div>
                        <div class="input-group">
                            <label for="lesson-equipment">Equipamento relacionado <span class="text-muted">(opcional)</span></label>
                            <select class="form-control" id="lesson-equipment"><option value="">Nenhum equipamento</option></select>
                        </div>
                        <div class="lessons-form-actions">
                            <button type="submit" class="btn btn-primary" id="lesson-submit">Registrar lição</button>
                            <button type="button" class="btn btn-secondary hidden" id="lesson-cancel-edit">Cancelar edição</button>
                            <span id="lesson-form-feedback" class="text-muted" role="status" aria-live="polite"></span>
                        </div>
                    </form>
                </section>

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
        const podeEditar = item.autor_id === currentUser.id || eGestor();
        const actions = [];
        if (podeEditar && !item.arquivada_em) {
            actions.push(`<button type="button" class="link-btn" data-lesson-action="edit" data-lesson-id="${item.id}">Editar</button>`);
            actions.push(`<button type="button" class="link-btn danger" data-lesson-action="archive" data-lesson-id="${item.id}">Arquivar</button>`);
        } else if (eGestor() && item.arquivada_em) {
            actions.push(`<button type="button" class="link-btn" data-lesson-action="restore" data-lesson-id="${item.id}">Restaurar</button>`);
        }
        const links = [
            item.processo_nome ? `<span class="badge">Processo: ${esc(item.processo_nome)}</span>` : '',
            item.equipamento_nome ? `<span class="badge">Equipamento: ${esc(item.equipamento_nome)}</span>` : '',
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
            if (!append) feed.innerHTML = '';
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

    function limparFormulario() {
        const form = document.getElementById('lessons-form');
        form.reset();
        document.getElementById('lesson-date').value = dataHoje();
        document.getElementById('lessons-form-title').textContent = 'Uma observação útil para a equipe';
        document.getElementById('lesson-submit').textContent = 'Registrar lição';
        document.getElementById('lesson-cancel-edit').classList.add('hidden');
        document.getElementById('lesson-form-feedback').textContent = '';
        editandoId = null;
    }

    async function enviarFormulario(event) {
        event.preventDefault();
        const form = event.currentTarget;
        if (!form.reportValidity()) return;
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
            window.UI.showToast(editandoId ? 'Lição atualizada.' : 'Lição registrada.', 'success');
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
        editandoId = item.id;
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
        document.getElementById('lesson-cancel-edit').classList.remove('hidden');
        document.getElementById('lesson-title').focus();
        document.querySelector('.lessons-capture').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    async function executarAcao(button) {
        const id = Number(button.dataset.lessonId);
        const action = button.dataset.lessonAction;
        if (!Number.isInteger(id) || id < 1) return;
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
        currentUser = usuarioAtual();
        offset = 0;
        total = 0;
        consulta = '';
        categoria = '';
        incluiArquivadas = false;
        editandoId = null;
        template();
        document.getElementById('lesson-date').value = dataHoje();
        referenciasCarregadas = Promise.all([
            carregarOpcoes('lesson-process', '/processes/?limit=500', 'nome_processo', 'processos'),
            carregarOpcoes('lesson-equipment', '/equipments/?limit=500', 'nome', 'equipamentos'),
        ]);
        document.getElementById('lessons-form').addEventListener('submit', enviarFormulario);
        document.getElementById('lesson-cancel-edit').addEventListener('click', limparFormulario);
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
