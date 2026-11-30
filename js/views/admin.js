// ==========================================
// GUARDA DE ACESSO (SOMENTE ADMIN)
// ==========================================
document.addEventListener('viewChanged', (e) => {
    if (e.detail.view === 'admin') routerAdmin();
});

function routerAdmin() {
    const userString = localStorage.getItem('user_data');
    if (!userString) return;
    const user = JSON.parse(userString);
    if (user.role !== 'admin') {
        document.getElementById('dynamic-content').innerHTML = `
            <header class="page-head">
                <div>
                    <p class="eyebrow">acesso restrito</p>
                    <h1>Administração</h1>
                    <p class="lede">Esta área é exclusiva para administradores do sistema.</p>
                </div>
            </header>
        `;
        return;
    }
    renderAdminPanel();
}

// ==========================================
// 1. TELA PRINCIPAL
// ==========================================
function renderAdminPanel() {
    const container = document.getElementById('dynamic-content');
    const modulos = [
        { acao: "openAdminModule('users')", icon: 'users', titulo: 'Usuários', desc: 'Pedidos de cadastro, cargos, senhas e bloqueios.' },
        { acao: "openAdminModule('lab')", icon: 'microscope', titulo: 'Laboratório', desc: 'Equipamentos e POPs cadastrados.' },
        { acao: "openAdminModule('pd')", icon: 'flask', titulo: 'P&amp;D e planejamento', desc: 'Processos e tópicos de pesquisa.' },
        { acao: "openAdminModule('audit')", icon: 'shield', titulo: 'Auditoria', desc: 'Quem alterou o quê, e quando.' },
        { acao: 'abrirSetup2FA()', icon: 'lock', titulo: 'Verificação em duas etapas', desc: 'Proteja a sua conta com um aplicativo Autenticador.' },
    ];

    container.innerHTML = `
        <header class="page-head fade-in">
            <div>
                <p class="eyebrow">sistema</p>
                <h1>Administração</h1>
                <p class="lede">Governança de acessos, ativos laboratoriais, processos de P&amp;D e trilha de auditoria.</p>
            </div>
        </header>

        <ul class="index-list fade-in" id="admin-index">
            ${modulos.map((m, i) => `
                <li>
                    <button type="button" class="index-row" onclick="${m.acao}">
                        <span class="n">${String(i + 1).padStart(2, '0')}</span>
                        <span class="ic">${window.Icon(m.icon, { size: 15 })}</span>
                        <span class="t">${m.titulo}</span>
                        <span class="d">${m.desc}</span>
                        <span class="go">${window.Icon('arrow-right', { size: 16 })}</span>
                    </button>
                </li>
            `).join('')}
        </ul>

        <div id="admin-module-area"></div>`;
}
// ==========================================
// 2. ROTEADOR DE MÓDULOS
// ==========================================
window.openAdminModule = function(module) {
    const area = document.getElementById('admin-module-area');

    let title = 'Gestão';
    if (module === 'users') title = 'Gestão de Usuários';
    else if (module === 'lab') title = 'Gestão do Laboratório';
    else if (module === 'pd') title = 'Gestão de P&D';
    else if (module === 'audit') title = 'Logs de Auditoria';

    const indice = document.getElementById('admin-index');
    if (indice) indice.classList.add('hidden');

    area.innerHTML = `
        <div class="section-head fade-in">
            <h3 class="module-title">${title}</h3>
            <button class="link-btn muted" onclick="renderAdminPanel()">${window.Icon('arrow-left', { size: 14 })} Todos os módulos</button>
        </div>
        <div id="module-subcontent" class="fade-in"></div>
    `;

    const sub = document.getElementById('module-subcontent');

    if (module === 'users') {
        sub.innerHTML = `
            <div class="tabs">
                <button class="tab-btn" id="tab-pending" onclick="switchUserTab('pending')">Pedidos pendentes</button>
                <button class="tab-btn" id="tab-active" onclick="switchUserTab('active')">Usuários</button>
            </div>
            <div id="users-container"></div>`;
        switchUserTab('pending');
    }
    else if (module === 'lab') {
        sub.innerHTML = `
            <div class="tabs">
                <button class="tab-btn" id="tab-eq" onclick="switchLabTab('eq')">Equipamentos</button>
                <button class="tab-btn" id="tab-pop" onclick="switchLabTab('pop')">POPs</button>
            </div>
            <div id="lab-container"></div>`;
        switchLabTab('eq');
    }
    else if (module === 'pd') {
        sub.innerHTML = `
            <div class="tabs">
                <button class="tab-btn" id="tab-proc" onclick="switchPdTab('proc')">Processos</button>
                <button class="tab-btn" id="tab-pta" onclick="switchPdTab('pta')">Tópicos de pesquisa</button>
            </div>
            <div id="pd-container"></div>`;
        switchPdTab('proc');
    }
    else if (module === 'audit') {
        sub.innerHTML = `
            <p class="note">Estes registros são permanentes. O histórico de auditoria não pode ser editado nem apagado.</p>
            <div id="audit-container"></div>`;
        loadAuditLogs(document.getElementById('audit-container'));
    }
};
// ==========================================
// 3. MÓDULO: USUÁRIOS
// ==========================================
window.switchUserTab = function(tab) {
    document.getElementById('tab-pending').classList.toggle('active', tab === 'pending');
    document.getElementById('tab-active').classList.toggle('active', tab === 'active');
    const container = document.getElementById('users-container');

    if (tab === 'pending') loadPendingRequests(container);
    else loadActiveUsers(container);
};

async function loadPendingRequests(container) {
    container.innerHTML = window.UI.loading();
    try {
        const res = await window.api.fetchProtected('/admin/pedidos-cadastro');
        if (!res.ok) throw new Error("Erro na API");
        const requests = await res.json();

        if (requests.length === 0) {
            container.innerHTML = window.UI.emptyState({ title: 'Nenhum pedido pendente', description: 'Novos cadastros aparecerão aqui para aprovação.' });
            return;
        }

        let html = '<div class="entries">';
        requests.forEach(req => {
            html += `
                <article class="entry request-row">
                    <div>
                        <h4 class="entry-title">${window.escapeHTML(req.nome)}</h4>
                        <p class="meta">${window.escapeHTML(req.email)}</p>
                    </div>
                    <div class="cluster">
                        <select id="role-${req.id}" class="form-control" aria-label="Cargo">
                            <option value="pesquisador">Pesquisador</option>
                            <option value="tecnico">Técnico</option>
                            <option value="coordenador">Coordenador</option>
                            <option value="admin">Administrador</option>
                        </select>
                        <button class="btn btn-primary btn-sm" onclick="handleApproval(${req.id}, true)">Aprovar</button>
                        <button class="link-btn danger" onclick="handleApproval(${req.id}, false)">Rejeitar</button>
                    </div>
                </article>`;
        });
        container.innerHTML = html + '</div>';
    } catch (err) { container.innerHTML = window.UI.errorState('Erro ao carregar pedidos.'); }
}

window.handleApproval = async (id, isApproved) => {
    const ok = await window.UI.confirm(
        isApproved ? "O usuário passará a ter acesso ao sistema com o cargo selecionado." : "O pedido de cadastro será descartado.",
        { title: isApproved ? 'Aprovar usuário?' : 'Rejeitar pedido?', danger: !isApproved }
    );
    if (!ok) return;

    const stepUpToken = await window.api.confirmStepUp({
        title: isApproved ? 'Confirme para aprovar' : 'Confirme para rejeitar',
        message: isApproved
            ? 'Você está concedendo acesso ao sistema a um novo usuário.'
            : 'Você está descartando esta solicitação de cadastro.'
    });
    if (!stepUpToken) return;

    try {
        const endpoint = isApproved ? `/aprovar-registro/${id}` : `/rejeitar-registro/${id}`;
        const opts = {
            method: 'POST',
            headers: { 'X-Step-Up-Token': stepUpToken }
        };
        if (isApproved) {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify({ role_atribuida: document.getElementById(`role-${id}`).value });
        }
        const res = await window.api.fetchProtected(endpoint, opts);
        if (res.ok) {
            window.UI.showToast(isApproved ? "Usuário aprovado." : "Pedido rejeitado.", "success");
            switchUserTab('pending');
        } else window.UI.showToast("Erro na operação", "error");
    } catch (err) { window.UI.showToast("Falha na rede.", "error"); }
};

async function loadActiveUsers(container) {
    container.innerHTML = window.UI.loading();
    try {
        const res = await window.api.fetchProtected('/admin/usuarios');
        if (!res.ok) throw new Error("Erro na API");
        const users = await res.json();
        users.sort((a, b) => a.nome.localeCompare(b.nome));

        const meuId = (JSON.parse(localStorage.getItem('user_data') || '{}')).id;

        let html = '<div class="table-container"><table class="data-table">';
        html += '<thead><tr><th>ID</th><th>Nome</th><th>E-mail</th><th>Cargo</th><th>RSpace</th><th>Status</th><th class="end">Ações</th></tr></thead><tbody>';

        users.forEach(u => {
            const isActive = (u.is_active === 1 || u.is_active === true);
            const isSelf = u.id === meuId;
            const statusBadge = isActive
                ? '<span class="badge badge-success">ativo</span>'
                : '<span class="badge badge-danger">bloqueado</span>';
            const rspaceBadge = u.has_rspace_key
                ? '<span class="badge badge-accent" title="Possui chave pessoal cifrada vinculada">chave pessoal</span>'
                : '<span class="badge" title="Usa a chave compartilhada com carimbo de autoria">híbrido (.env)</span>';

            const nomeAttr = window.escapeHTML(u.nome);
            const userId = Number(u.id);
            const temChave = u.has_rspace_key ? '1' : '0';
            let btn = '';
            if (!isActive) {
                btn = `<div class="row-actions"><button type="button" class="link-btn" data-user-action="ver" data-user-id="${userId}">Ver</button></div>`;
            } else {
                // Dados do usuário vão em atributos data-* (nunca interpolados em onclick) para evitar XSS.
                btn = `
                    <div class="row-actions">
                        <button type="button" class="link-btn" data-user-action="editar" data-user-id="${userId}">Editar</button>
                        <button type="button" class="link-btn" data-user-action="rspace" data-user-id="${userId}" data-user-name="${nomeAttr}" data-has-rspace="${temChave}">Chave RSpace</button>
                        <button type="button" class="link-btn muted" data-user-action="reset-senha" data-user-id="${userId}" data-user-name="${nomeAttr}">Nova senha</button>
                        <button type="button" class="link-btn muted" title="Para quando a pessoa perdeu o celular do Autenticador" data-user-action="reset-2fa" data-user-id="${userId}" data-user-name="${nomeAttr}">Resetar 2FA</button>
                        ${!isSelf ? `<button type="button" class="link-btn danger" data-user-action="bloquear" data-user-id="${userId}">Bloquear</button>` : ''}
                    </div>
                `;
            }

            html += `<tr class="${!isActive ? 'is-dimmed' : ''}">
                <td class="num">${u.id}</td>
                <td>${window.UI?.avatar ? window.UI.avatar(u.nome, { strong: true }) : `<strong>${window.escapeHTML(u.nome)}</strong>`}</td>
                <td>${window.escapeHTML(u.email)}</td>
                <td><span class="resource-chip">${window.escapeHTML(u.role)}</span></td>
                <td>${rspaceBadge}</td>
                <td>${statusBadge}</td>
                <td>${btn}</td>
            </tr>`;
        });
        container.innerHTML = html + '</tbody></table></div>';

        const tabela = container.querySelector('.data-table');
        if (tabela) {
            tabela.addEventListener('click', (e) => {
                const botao = e.target.closest('button[data-user-action]');
                if (!botao) return;
                const acao = botao.dataset.userAction;
                const userId = Number(botao.dataset.userId);
                const nome = botao.dataset.userName || '';
                if (acao === 'ver' || acao === 'editar') {
                    openDeepView('usuarios', userId, 'Usuário');
                } else if (acao === 'rspace') {
                    window.configurarRSpaceUsuario(userId, nome, botao.dataset.hasRspace === '1');
                } else if (acao === 'reset-senha') {
                    window.resetUserPassword(userId, nome);
                } else if (acao === 'reset-2fa') {
                    window.resetUser2FA(userId, nome);
                } else if (acao === 'bloquear') {
                    adminDelete('usuarios', userId, 'active');
                }
            });
        }
    } catch (err) { container.innerHTML = window.UI.errorState('Erro ao carregar usuários.'); }
}

window.configurarRSpaceUsuario = function (userId, nome, temChave) {
    const modalId = 'admin-rspace-user-modal';
    document.getElementById(modalId)?.remove();

    const modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'modal-overlay is-open';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content modal-md">
            <div class="modal-header">
                <div>
                    <p class="eyebrow">rspace eln · vínculo por usuário</p>
                    <h3>Chave RSpace de ${window.escapeHTML(nome)}</h3>
                </div>
                ${window.UI.closeButton(`document.getElementById('${modalId}')?.remove()`)}
            </div>
            <form id="form-admin-rspace-user">
                <p class="dialog-text mb-md">
                    Vincule a API Key individual de <strong>${window.escapeHTML(nome)}</strong> para que o sistema troque automaticamente para a conta dele(a) no RSpace sempre que fizer login no SGCI.
                </p>
                <div class="input-group">
                    <label for="adm-rspace-key">API Key do RSpace de ${window.escapeHTML(nome)}</label>
                    <input type="password" id="adm-rspace-key" required minlength="6" placeholder="Cole a API Key gerada no RSpace do usuário" autocomplete="off">
                </div>
                <div class="input-group">
                    <label for="adm-rspace-url">Servidor RSpace</label>
                    <input type="url" id="adm-rspace-url" value="https://community.researchspace.com" required>
                </div>
                <div class="modal-footer split">
                    ${temChave
                        ? `<button type="button" class="btn btn-danger-outline" id="btn-adm-rspace-del">Remover chave pessoal</button>`
                        : `<span></span>`}
                    <div class="cluster">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('${modalId}')?.remove()">Cancelar</button>
                        <button type="submit" class="btn btn-primary" id="btn-adm-rspace-save">Testar e vincular</button>
                    </div>
                </div>
            </form>
        </div>`;
    document.body.appendChild(modal);

    const btnDel = document.getElementById('btn-adm-rspace-del');
    if (btnDel) {
        btnDel.onclick = async () => {
            const ok = await window.UI.confirm(`Remover a chave pessoal de ${nome}? Ele(a) voltará para o modo híbrido (chave compartilhada com carimbo de autoria).`, { danger: true });
            if (!ok) return;
            const stepUpToken = await window.api.confirmStepUp({
                title: 'Confirme para remover a chave RSpace',
                message: `Você está removendo a API Key pessoal do RSpace de ${nome}.`,
            });
            if (!stepUpToken) return;
            const res = await window.api.fetchProtected(`/rspace/admin/users/${userId}/config`, {
                method: 'DELETE',
                headers: { 'X-Step-Up-Token': stepUpToken },
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                window.UI.showToast(`Chave pessoal de ${nome} removida.`, 'info');
                modal.remove();
                switchUserTab('active');
            } else {
                window.UI.showToast(data.detail || 'Erro ao remover chave.', 'error');
            }
        };
    }

    document.getElementById('form-admin-rspace-user').onsubmit = async (e) => {
        e.preventDefault();
        const stepUpToken = await window.api.confirmStepUp({
            title: 'Confirme para vincular chave RSpace',
            message: `Você está configurando a API Key pessoal do RSpace de ${nome}.`,
        });
        if (!stepUpToken) return;

        const btn = document.getElementById('btn-adm-rspace-save');
        btn.disabled = true;
        btn.textContent = 'Validando no RSpace...';
        try {
            const res = await window.api.fetchProtected(`/rspace/admin/users/${userId}/config`, {
                method: 'PUT',
                headers: { 'X-Step-Up-Token': stepUpToken },
                body: JSON.stringify({
                    api_key: document.getElementById('adm-rspace-key').value.trim(),
                    base_url: document.getElementById('adm-rspace-url').value.trim(),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || 'Falha ao validar API Key no RSpace.');
            window.UI.showToast(`Chave RSpace vinculada a ${nome}! (${data.total_documentos ?? 0} docs acessíveis)`, 'success');
            modal.remove();
            switchUserTab('active');
        } catch (err) {
            window.UI.showToast(err.message || 'Erro ao salvar chave.', 'error');
            btn.disabled = false;
            btn.textContent = 'Testar e vincular';
        }
    };
};

window.resetUser2FA = async (userId, nome) => {
    const ok = await window.UI.confirm(
        `O 2FA de ${nome} será desativado. Use isso quando a pessoa perdeu o celular do Autenticador e esgotou os códigos de backup — ela poderá configurar o 2FA de novo após o próximo login.`,
        { title: 'Resetar 2FA?', danger: true, confirmText: 'Resetar 2FA' }
    );
    if (!ok) return;

    const stepUpToken = await window.api.confirmStepUp({ title: 'Confirme para resetar o 2FA', message: `Você está removendo a segunda camada de segurança de ${nome}.` });
    if (!stepUpToken) return;

    try {
        const res = await window.api.fetchProtected(`/admin/usuarios/${userId}/resetar-2fa`, { method: 'POST', headers: { 'X-Step-Up-Token': stepUpToken } });
        if (res.ok) {
            window.UI.showToast("2FA resetado com sucesso.", "success");
        } else {
            window.UI.showToast("Erro ao resetar o 2FA.", "error");
        }
    } catch (err) {
        window.UI.showToast("Falha na rede.", "error");
    }
};

window.resetUserPassword = async (userId, nome) => {
    const ok = await window.UI.confirm(
        `Uma nova senha temporária será gerada para ${nome}. A senha atual dele(a) deixará de funcionar imediatamente.`,
        { title: 'Redefinir senha?', danger: true, confirmText: 'Redefinir' }
    );
    if (!ok) return;

    const stepUpToken = await window.api.confirmStepUp({ title: 'Confirme para redefinir a senha', message: `Você está gerando uma nova senha para ${nome}.` });
    if (!stepUpToken) return;

    try {
        const res = await window.api.fetchProtected(`/admin/usuarios/${userId}/resetar-senha`, { method: 'POST', headers: { 'X-Step-Up-Token': stepUpToken } });
        if (res.ok) {
            const data = await res.json();
            window.mostrarSenhaTemporaria(nome, data.senha_temporaria);
        } else {
            const data = await res.json().catch(() => ({}));
            window.UI.showToast(data.detail || "Erro ao redefinir a senha.", "error");
        }
    } catch (err) {
        window.UI.showToast("Falha na rede.", "error");
    }
};

window.mostrarSenhaTemporaria = function(nome, senha) {
    const modalId = 'senha-temp-modal';
    const old = document.getElementById(modalId);
    if (old) old.remove();

    const modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'modal-overlay is-locked';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content modal-sm">
            <div class="modal-header"><h3>Senha redefinida</h3></div>
            <p class="dialog-text">Repasse esta senha a <strong>${window.escapeHTML(nome)}</strong> por um canal seguro. Ela aparece só desta vez.</p>
            <div class="secret-box">
                <code id="senha-temp-valor">${window.escapeHTML(senha)}</code>
                <button class="btn btn-secondary btn-sm" onclick="navigator.clipboard.writeText(document.getElementById('senha-temp-valor').textContent); window.UI.showToast('Senha copiada.', 'success');">Copiar</button>
            </div>
            <div class="modal-footer">
                <button class="btn btn-primary" onclick="document.getElementById('${modalId}').remove()">Já anotei</button>
            </div>
        </div>`;
    document.body.appendChild(modal);
};

// ==========================================
// 4. MÓDULO: LABORATÓRIO E P&D
// ==========================================
window.switchLabTab = function(tab) {
    document.getElementById('tab-eq').classList.toggle('active', tab === 'eq');
    document.getElementById('tab-pop').classList.toggle('active', tab === 'pop');
    const container = document.getElementById('lab-container');
    if (tab === 'eq') loadAdminEquipments(container); else loadAdminPops(container);
};

window.switchPdTab = function(tab) {
    document.getElementById('tab-proc').classList.toggle('active', tab === 'proc');
    document.getElementById('tab-pta').classList.toggle('active', tab === 'pta');
    const container = document.getElementById('pd-container');
    if (tab === 'proc') loadAdminProcesses(container); else loadAdminPtaTopics(container);
};

function loadAdminEquipments(container) {
    window.listagemAtual = window.Listagem.criar({
        alvo: container,
        endpoint: '/equipments/',
        placeholder: 'Buscar equipamento',
        cabecalho: '<th>ID</th><th>Equipamento</th><th class="end">Ações</th>',
        vazio: { title: 'Nenhum equipamento cadastrado' },
        erro: 'Erro ao carregar equipamentos.',
        renderLinha: (e) => `<tr><td class="num">${e.id}</td><td>${window.escapeHTML(e.nome)}</td>
            <td><div class="row-actions">
                <button class="link-btn" onclick="openDeepView('equipments', ${e.id}, 'Equipamento')">Editar</button>
                <button class="link-btn danger" onclick="adminDelete('equipments', ${e.id}, 'eq')">Excluir</button>
            </div></td></tr>`
    });
}

function loadAdminPops(container) {
    window.listagemAtual = window.Listagem.criar({
        alvo: container,
        endpoint: '/pops/',
        placeholder: 'Buscar POP por código, título ou conteúdo',
        cabecalho: '<th>Código</th><th>Título</th><th class="end">Ações</th>',
        vazio: { title: 'Nenhum POP disponível' },
        erro: 'Erro ao carregar POPs.',
        renderLinha: (p) => `<tr><td class="code">${window.escapeHTML(p.codigo)}</td><td>${window.escapeHTML(p.titulo)}</td>
            <td><div class="row-actions">
                <button class="link-btn" data-id="${window.escapeHTML(p.codigo)}" onclick="window.openPopModal(this.dataset.id)">Editar</button>
                <button class="link-btn danger" data-id="${window.escapeHTML(p.codigo)}" onclick="adminDelete('pops', this.dataset.id, 'pop')">Excluir</button>
            </div></td></tr>`
    });
}

function loadAdminProcesses(container) {
    window.listagemAtual = window.Listagem.criar({
        alvo: container,
        endpoint: '/processes/',
        placeholder: 'Buscar processo',
        cabecalho: '<th>ID</th><th>Processo</th><th class="end">Ações</th>',
        vazio: { title: 'Nenhum processo cadastrado' },
        erro: 'Erro ao carregar processos.',
        renderLinha: (p) => `<tr><td class="num">${p.id}</td><td>${window.escapeHTML(p.nome_processo)}</td>
            <td><div class="row-actions">
                <button class="link-btn" onclick="window.openProcessModal(${p.id})">Editar</button>
                <button class="link-btn danger" onclick="adminDelete('processes', ${p.id}, 'proc')">Excluir</button>
            </div></td></tr>`
    });
}

async function loadAdminPtaTopics(container) {
    container.innerHTML = window.UI.loading();
    try {
        const res = await window.api.fetchProtected('/pta/topicos');
        const tops = await res.json();
        const topicosUnicos = [];
        const titulosVistos = new Set();

        tops.forEach(t => {
            if (!titulosVistos.has(t.titulo)) {
                topicosUnicos.push(t);
                titulosVistos.add(t.titulo);
            }
        });

        if (topicosUnicos.length === 0) {
            container.innerHTML = window.UI.emptyState({ title: 'Nenhum tópico PTA cadastrado' });
            return;
        }

        let html = '<div class="table-container"><table class="data-table"><thead><tr><th>Ano</th><th>Previsão</th><th>Tópico</th><th class="end">Ações</th></tr></thead><tbody>';
        topicosUnicos.forEach(t => {
            const anoCurto = String(t.ano || '').slice(-2);
            const ini = String(t.mes_inicio || 1).padStart(2, '0');
            const prazoStr = t.mes_fim
                ? `<span class="mono">${ini}/${anoCurto} → ${String(t.mes_fim).padStart(2, '0')}/${anoCurto}</span>`
                : '<span class="text-faint">Sem prazo</span>';
            html += `<tr><td class="num">${t.ano}</td><td>${prazoStr}</td><td>${window.escapeHTML(t.titulo)}</td>
            <td><div class="row-actions">
                <button class="link-btn" onclick="openDeepView('pta/topicos', ${t.id}, 'Tópico PTA')">Editar</button>
                <button class="link-btn danger" onclick="adminDelete('pta/topicos', ${t.id}, 'pta')">Excluir</button>
            </div></td></tr>`;
        });
        container.innerHTML = html + '</tbody></table></div>';
    } catch (err) {
        container.innerHTML = window.UI.errorState('Erro ao carregar tópicos PTA.');
    }
}

// ==========================================
// 5. LOGS
// ==========================================
async function loadAuditLogs(container) {
    container.innerHTML = window.UI.loading();
    try {
        const res = await window.api.fetchProtected('/admin/logs');
        if (!res.ok) throw new Error("Erro ao buscar logs");
        const logs = await res.json();

        if (logs.length === 0) {
            container.innerHTML = window.UI.emptyState({ title: 'Nenhum evento registrado ainda' });
            return;
        }

        window.currentAuditLogs = logs;

        let html = '<div class="table-container"><table class="data-table">';
        html += '<thead><tr><th>Data e hora</th><th>Usuário</th><th>Ação</th><th>Módulo</th><th>Registro</th><th class="end">Detalhes</th></tr></thead><tbody>';

        logs.forEach((log, index) => {
            const dataFormatada = new Date(log.timestamp).toLocaleString('pt-BR');
            const isDelete = (log.action === "DELETE" || log.action === "SOFT_DELETE" || log.action === "BLOCK_USER");
            const isUpdate = log.action === "UPDATE";
            const corClasse = isDelete ? 'badge-danger' : isUpdate ? 'badge-accent' : 'badge-success';

            html += `<tr>
                <td class="num">${dataFormatada}</td>
                <td class="num">#${log.admin_id}</td>
                <td><span class="badge ${corClasse}">${window.escapeHTML(log.action)}</span></td>
                <td class="code">${window.escapeHTML(log.table_name)}</td>
                <td class="num">${window.escapeHTML(log.record_id)}</td>
                <td><div class="row-actions"><button class="link-btn" onclick="viewLogPayload(${index})">Ver</button></div></td>
            </tr>`;
        });
        container.innerHTML = html + '</tbody></table></div>';
    } catch (err) {
        container.innerHTML = window.UI.errorState('Falha ao carregar o log.');
    }
}

window.viewLogPayload = function(index) {
    const log = window.currentAuditLogs[index];
    if (!log) return;

    const oldData = log.old_data ? JSON.stringify(log.old_data, null, 2) : "Sem dados";
    const newData = log.new_data ? JSON.stringify(log.new_data, null, 2) : "Sem dados";

    const modalId = 'log-payload-modal';
    const old = document.getElementById(modalId);
    if (old) old.remove();

    const modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'modal-overlay';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content modal-md">
            <div class="modal-header">
                <div>
                    <p class="eyebrow">${window.escapeHTML(log.action)} · ${window.escapeHTML(log.table_name)} · ${window.escapeHTML(log.record_id)}</p>
                    <h3>Detalhes do evento</h3>
                </div>
                ${window.UI.closeButton(`document.getElementById('${modalId}').remove()`)}
            </div>
            <div class="stack">
                <div>
                    <p class="label">Antes</p>
                    <pre>${window.escapeHTML(oldData)}</pre>
                </div>
                <div>
                    <p class="label">Depois</p>
                    <pre>${window.escapeHTML(newData)}</pre>
                </div>
            </div>
        </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
};

// ==========================================
// 6. Edição dos Dados
// ==========================================
const CAMPOS_IGNORADOS_DEEP_VIEW = new Set([
    'senha', 'id', 'descricao', 'anexo_dados', 'anexo_meta',
    'equipamentos', 'membros', 'data_registro', 'data_criacao',
    'equipamento_nome', 'created_at', 'responsavel_id', 'equipamento_id'
]);

window.closeDeepView = function() {
    document.getElementById('deep-view-modal').style.display = 'none';
}

window.openDeepView = async function(route, id, entityName) {
    const modal = document.getElementById('deep-view-modal');
    const body = document.getElementById('dv-body');
    const saveBtn = document.getElementById('dv-save-btn');

    const displayId = typeof id === 'string' ? id : `#${id}`;
    document.getElementById('dv-title').innerText = `${entityName} ${displayId}`;
    body.innerHTML = window.UI.loading();
    modal.style.display = 'flex';

    try {
        let data;
        if (route === 'usuarios') {
            const res = await window.api.fetchProtected(`/admin/${route}/${id}`);
            if (!res.ok) throw new Error("Erro ao buscar detalhes.");
            data = await res.json();
        } else if (route === 'pops') {
            const res = await window.api.fetchProtected(`/pops/${encodeURIComponent(id)}`);
            if (!res.ok) throw new Error("Erro ao buscar detalhes do POP.");
            data = await res.json();
        } else if (route === 'equipments') {
            const res = await window.api.fetchProtected(`/equipments/${id}`);
            if (!res.ok) throw new Error("Erro ao buscar detalhes do equipamento.");
            data = await res.json();
        } else if (route === 'processes') {
            const res = await window.api.fetchProtected(`/processes/${id}`);
            if (!res.ok) throw new Error("Erro ao buscar detalhes do processo.");
            data = await res.json();
        } else if (route === 'pta/topicos') {
            const res = await window.api.fetchProtected('/pta/topicos');
            if (!res.ok) throw new Error("Erro ao buscar tópicos PTA.");
            const topics = await res.json();
            data = topics.find(item => item.id === id);
            if (!data) throw new Error("Tópico não encontrado.");
        } else {
            throw new Error("Rota desconhecida.");
        }

        const tradutorDeRotulos = {
            "nome": "Nome",
            "email": "E-mail",
            "description": "Descrição",
            "video_url": "Link do YouTube",
            "manual_url": "Link do Manual",
            "status": "Status",
            "titulo": "Título",
            "ano": "Ano",
            "mes_inicio": "Mês de início",
            "mes_fim": "Previsão de término (mês)",
            "is_active": "Conta ativa",
            "role": "Cargo"
        };

        const nomesMeses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

        let html = '';
        for (const [key, value] of Object.entries(data)) {
            if (CAMPOS_IGNORADOS_DEEP_VIEW.has(key)) continue;
            if (typeof value === 'object' && value !== null) continue;

            const labelAmigavel = tradutorDeRotulos[key] || key;

            if (key === 'mes_inicio' || key === 'mes_fim') {
                const valNum = value ? parseInt(value, 10) : (key === 'mes_inicio' ? 1 : '');
                html += `
                    <div class="input-group">
                        <label for="dv-input-${key}">${labelAmigavel}</label>
                        <select id="dv-input-${key}" class="form-control">
                            ${key === 'mes_fim' ? `<option value="" ${!valNum ? 'selected' : ''}>Sem prazo definido</option>` : ''}
                            ${nomesMeses.map((m, idx) => `<option value="${idx + 1}" ${valNum === idx + 1 ? 'selected' : ''}>${String(idx + 1).padStart(2, '0')} · ${m}</option>`).join('')}
                        </select>
                    </div>
                `;
                continue;
            }

            if (key === 'role') {
                const papeis = ['pesquisador', 'tecnico', 'coordenador', 'admin'];
                html += `
                    <div class="input-group">
                        <label for="dv-input-${key}">${labelAmigavel}</label>
                        <select id="dv-input-${key}" class="form-control">
                            ${papeis.map(p => `<option value="${p}" ${value === p ? 'selected' : ''}>${p}</option>`).join('')}
                        </select>
                    </div>
                `;
                continue;
            }

            if (key === 'is_active') {
                const marcado = value === 1 || value === true || value === '1';
                html += `
                    <div class="input-group">
                        <label class="check-inline">
                            <input type="checkbox" id="dv-input-${key}" ${marcado ? 'checked' : ''}>
                            ${labelAmigavel}
                        </label>
                    </div>
                `;
                continue;
            }

            const safeValue = window.escapeHTML(value !== null && value !== undefined ? String(value) : '');

            html += `
                <div class="input-group">
                    <label for="dv-input-${key}">${labelAmigavel}</label>
                    <input type="${key === 'ano' ? 'number' : 'text'}" id="dv-input-${key}" class="form-control" value="${safeValue}">
                </div>
            `;
        }

        if (html.trim() === '') {
            html = '<p class="text-muted">Não há campos editáveis disponíveis para este registro.</p>';
            saveBtn.style.display = 'none';
        } else {
            saveBtn.style.display = 'inline-flex';
        }

        body.innerHTML = html;
        saveBtn.onclick = () => saveDeepView(route, id, data);
    } catch (err) {
        body.innerHTML = window.UI.errorState(err.message || 'Erro ao conectar com o banco de dados.');
        saveBtn.style.display = 'none';
    }
}

async function saveDeepView(route, id, originalData) {
    const payload = {};
    const saveBtn = document.getElementById('dv-save-btn');

    for (const [key, origVal] of Object.entries(originalData)) {
        if (CAMPOS_IGNORADOS_DEEP_VIEW.has(key)) continue;
        if (typeof origVal === 'object' && origVal !== null) continue;
        const input = document.getElementById(`dv-input-${key}`);
        if (!input) continue;
        if (key === 'is_active') {
            payload[key] = input.checked ? 1 : 0;
        } else if (key === 'ano') {
            payload[key] = parseInt(input.value, 10) || origVal;
        } else if (key === 'mes_inicio' || key === 'mes_fim') {
            payload[key] = input.value ? parseInt(input.value, 10) : null;
        } else {
            payload[key] = input.value;
        }
    }

    let stepUpToken = null;
    if (route === 'usuarios') {
        stepUpToken = await window.api.confirmStepUp({ title: 'Confirme para salvar', message: 'Você está alterando dados de acesso de um usuário, incluindo possivelmente o cargo/permissão dele.' });
        if (!stepUpToken) return;
    }

    saveBtn.disabled = true;

    try {
        let endpoint;
        if (route === 'usuarios') endpoint = `/admin/${route}/${id}`;
        else if (route === 'pops') endpoint = `/pops/${encodeURIComponent(id)}`;
        else if (route === 'equipments') endpoint = `/equipments/${id}`;
        else if (route === 'processes') endpoint = `/processes/${id}`;
        else if (route === 'pta/topicos') endpoint = `/pta/topicos/${id}`;
        else throw new Error('Rota desconhecida.');

        const res = await window.api.fetchProtected(endpoint, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {})
            },
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            window.UI.showToast("Dados atualizados com sucesso!", "success");
            closeDeepView();
            const naAdmin = !!document.getElementById('module-subcontent');
            if (!naAdmin) {
                const viewAtual = document.querySelector('.nav-item.active');
                if (viewAtual) window.UI.switchView(viewAtual.getAttribute('data-view'));
            }
            else if (route === 'usuarios') switchUserTab('active');
            else if (route === 'equipments') switchLabTab('eq');
            else if (route === 'pops') switchLabTab('pop');
            else if (route === 'processes') switchPdTab('proc');
            else if (route === 'pta/topicos') switchPdTab('pta');
        } else {
            const errData = await res.json().catch(() => ({}));
            window.UI.showToast(errData.detail || "Erro ao salvar.", "error");
        }
    } catch (err) {
        window.UI.showToast(err.message || "Falha na conexão.", "error");
    } finally {
        saveBtn.disabled = false;
    }
}

// ==========================================
// 7. EXCLUSÃO E BLOQUEIO
// ==========================================
window.adminDelete = async (route, id, tabToReload) => {
    if (!id) return;

    const isUser = route === 'usuarios';
    const ok = await window.UI.confirm(
        isUser
            ? `O usuário [ID: ${id}] não poderá mais acessar o sistema. O histórico dele será mantido.`
            : `Você está prestes a excluir permanentemente o item [${id}]. Essa ação não pode ser desfeita.`,
        { title: isUser ? 'Bloquear usuário?' : 'Excluir item?', danger: true, confirmText: isUser ? 'Bloquear' : 'Excluir' }
    );
    if (!ok) return;

    const stepUpToken = await window.api.confirmStepUp({
        title: isUser ? 'Confirme para bloquear' : 'Confirme para excluir',
        message: isUser
            ? 'Você está revogando o acesso deste usuário ao sistema.'
            : `Você está excluindo permanentemente o registro [${id}].`
    });
    if (!stepUpToken) return;

    let endpoint = '';
    if (route === 'usuarios') endpoint = `/admin/usuarios/${id}`;
    else if (route === 'equipments') endpoint = `/equipments/admin/${id}`;
    else if (route === 'pops') endpoint = `/pops/admin/${encodeURIComponent(id)}`;
    else if (route === 'processes') endpoint = `/processes/admin/${id}`;
    else if (route === 'pta/topicos') endpoint = `/pta/admin/topicos/${id}`;

    try {
        const res = await window.api.fetchProtected(endpoint, {
            method: 'DELETE',
            headers: { 'X-Step-Up-Token': stepUpToken }
        });

        if (res.ok) {
            window.UI.showToast("Ação realizada com sucesso.", "success");
            if (route === 'usuarios') switchUserTab(tabToReload);
            else if (route === 'equipments' || route === 'pops') switchLabTab(tabToReload);
            else if (route === 'processes' || route === 'pta/topicos') switchPdTab(tabToReload);
        } else {
            const data = await res.json();
            window.UI.showToast(data.detail || "Erro ao excluir o item.", "error");
        }
    } catch (error) {
        window.UI.showToast("Erro de comunicação com o servidor.", "error");
        console.error("Erro no adminDelete:", error);
    }
}
