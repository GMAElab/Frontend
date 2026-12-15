const adminState = {
    module: 'overview',
    userTab: 'pending',
    userPage: 1,
    userQuery: '',
    userRole: 'todos',
    userStatus: 'todos',
    auditPage: 1,
    auditQuery: '',
    auditAction: 'todos',
    auditTable: 'todos',
};
window.adminState = adminState;

document.addEventListener('viewChanged', (event) => {
    if (event.detail.view === 'admin') routerAdmin();
});

function adminUser() {
    try {
        return JSON.parse(localStorage.getItem('user_data') || '{}');
    } catch {
        return {};
    }
}

function routerAdmin() {
    const user = adminUser();
    if (user.role !== 'admin') {
        document.getElementById('dynamic-content').innerHTML = `
            <header class="page-head">
                <div>
                    <p class="eyebrow">acesso restrito</p>
                    <h1>Administração</h1>
                    <p class="lede">Esta área é exclusiva para administradores do sistema.</p>
                </div>
            </header>`;
        return;
    }
    renderAdminPanel();
}

function renderAdminPanel() {
    const container = document.getElementById('dynamic-content');
    const user = adminUser();
    const moduleGroups = [
        ['Trabalho', [
            ['overview', 'activity', 'Visão geral', 'Estado do sistema e prioridades'],
            ['users', 'users', 'Usuários', 'Acessos, papéis e contas'],
        ]],
        ['Laboratório', [
            ['lab', 'microscope', 'Laboratório', 'Equipamentos e POPs'],
        ]],
        ['Pesquisa', [
            ['pd', 'flask', 'P&D', 'Processos e planejamento'],
            ['audit', 'shield', 'Auditoria', 'Histórico e responsabilidades'],
            ['security', 'lock', 'Segurança', 'Políticas e proteção'],
        ]],
    ];

    container.innerHTML = `
        <div class="admin-console">
            <header class="page-head fade-in">
                <div>
                    <p class="eyebrow">centro de governança</p>
                    <h1>Administração</h1>
                    <p class="lede">Controle acessos, acompanhe o sistema e preserve a trilha de decisões.</p>
                </div>
            </header>

            ${!user.is_2fa_enabled ? `
                <section class="admin-security-banner" role="alert">
                    <span class="admin-banner-icon">${window.Icon('lock', { size: 22 })}</span>
                    <div>
                        <h3>Ative a autenticação em duas etapas</h3>
                        <p>Contas administrativas ficam bloqueadas para operações sensíveis até concluir esta configuração.</p>
                    </div>
                    <button type="button" class="btn btn-primary" onclick="abrirSetup2FA()">Configurar 2FA</button>
                </section>` : ''}

            <div class="admin-workbench">
                <aside class="admin-module-rail" aria-label="Módulos administrativos">
                    <div class="admin-module-rail-head">
                        <span>Área administrativa</span>
                        <strong>6 módulos</strong>
                    </div>
                    <nav class="admin-nav">
                        ${moduleGroups.map(([groupName, modules]) => `
                            <section class="admin-nav-group" aria-labelledby="admin-group-${groupName.toLowerCase()}">
                                <h2 class="admin-nav-group-title" id="admin-group-${groupName.toLowerCase()}">${groupName}</h2>
                                <div class="admin-nav-items">
                                    ${modules.map(([key, icon, label, description]) => `
                                        <button type="button" data-admin-module="${key}" class="${adminState.module === key ? 'active' : ''}">
                                            <span class="admin-nav-icon">${window.Icon(icon, { size: 17 })}</span>
                                            <span class="admin-nav-copy">
                                                <strong>${label}</strong>
                                                <small>${description}</small>
                                            </span>
                                            <span class="admin-nav-arrow">${window.Icon('arrow-right', { size: 14 })}</span>
                                        </button>`).join('')}
                                </div>
                            </section>`).join('')}
                    </nav>
                    <div class="admin-module-rail-foot">
                        <span>Ambiente</span>
                        <strong>Governança ativa</strong>
                    </div>
                </aside>
                <div class="admin-module-stage" id="admin-module-area"></div>
            </div>
        </div>`;

    container.querySelectorAll('[data-admin-module]').forEach((button) => {
        button.addEventListener('click', () => openAdminModule(button.dataset.adminModule));
    });

    openAdminModule(adminState.module || 'overview');
}

window.openAdminModule = function(module) {
    const area = document.getElementById('admin-module-area');
    if (!area) return;

    adminState.module = module;
    document.querySelectorAll('[data-admin-module]').forEach((button) => {
        button.classList.toggle('active', button.dataset.adminModule === module);
    });

    if (module === 'overview') loadAdminOverview(area);
    else if (module === 'users') renderUsersModule(area);
    else if (module === 'lab') renderLabModule(area);
    else if (module === 'pd') renderPdModule(area);
    else if (module === 'audit') renderAuditModule(area);
    else if (module === 'security') renderSecurityModule(area);
};

async function adminJson(endpoint, options = {}) {
    const response = await window.api.fetchProtected(endpoint, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || 'Não foi possível concluir esta operação.');
    return data;
}

function formatAdminDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function adminError(container, message) {
    container.innerHTML = window.UI.errorState(message || 'Não foi possível carregar os dados.');
}

async function loadAdminOverview(container) {
    container.innerHTML = window.UI.loading();
    try {
        const data = await adminJson('/admin/resumo');
        const users = data.usuarios;
        const riskCount = users.admins_sem_2fa + users.senhas_temporarias + users.emails_pendentes;
        const integrations = Object.entries(data.saude.integracoes);

        container.innerHTML = `
            <section class="admin-section-head">
                <div>
                    <h2>Estado do sistema</h2>
                    <p>Indicadores operacionais e itens que precisam de atenção.</p>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" onclick="openAdminModule('overview')">
                    ${window.Icon('refresh-cw', { size: 14 })} Atualizar
                </button>
            </section>

            <div class="admin-kpis">
                <div class="admin-kpi"><strong>${users.ativos}</strong><span>contas ativas</span></div>
                <div class="admin-kpi ${users.pedidos_pendentes ? 'is-risk' : ''}"><strong>${users.pedidos_pendentes}</strong><span>cadastros aguardando</span></div>
                <div class="admin-kpi"><strong>${users.admins}</strong><span>administradores ativos</span></div>
                <div class="admin-kpi ${riskCount ? 'is-risk' : ''}"><strong>${riskCount}</strong><span>riscos de acesso</span></div>
            </div>

            <div class="admin-grid">
                <section class="admin-panel">
                    <div class="admin-panel-title">
                        <h3>Próximas ações</h3>
                        <span>prioridade operacional</span>
                    </div>
                    <ul class="admin-action-list">
                        ${overviewAction(
                            users.pedidos_pendentes,
                            'Revisar cadastros',
                            `${users.pedidos_pendentes} solicitação(ões) aguardam decisão.`,
                            "openAdminModule('users'); switchUserTab('pending')",
                            'users',
                        )}
                        ${overviewAction(
                            users.admins_sem_2fa,
                            'Corrigir proteção administrativa',
                            `${users.admins_sem_2fa} administrador(es) ainda não ativaram 2FA.`,
                            "openAdminModule('users'); switchUserTab('active')",
                            'lock',
                        )}
                        ${overviewAction(
                            users.senhas_temporarias,
                            'Acompanhar trocas de senha',
                            `${users.senhas_temporarias} conta(s) aguardam senha definitiva.`,
                            "openAdminModule('users'); switchUserTab('active')",
                            'key',
                        )}
                        ${overviewAction(
                            users.emails_pendentes,
                            'Confirmar e-mails',
                            `${users.emails_pendentes} conta(s) ainda não confirmaram o endereço.`,
                            "openAdminModule('users'); switchUserTab('active')",
                            'inbox',
                        )}
                    </ul>
                </section>

                <section class="admin-panel">
                    <div class="admin-panel-title">
                        <h3>Dependências</h3>
                        <span>configuração detectada</span>
                    </div>
                    <ul class="admin-health-list">
                        <li><span class="health-name">API</span><span class="health-state">operacional</span></li>
                        <li><span class="health-name">Banco de dados</span><span class="health-state">operacional</span></li>
                        ${integrations.map(([key, configured]) => `
                            <li>
                                <span class="health-name">${integrationLabel(key)}</span>
                                <span class="health-state ${configured ? '' : 'is-off'}">${configured ? 'configurada' : 'não configurada'}</span>
                            </li>`).join('')}
                    </ul>
                </section>
            </div>

            <section class="admin-panel">
                <div class="admin-panel-title">
                    <h3>Eventos recentes</h3>
                    <button type="button" class="link-btn" onclick="openAdminModule('audit')">Ver auditoria ${window.Icon('arrow-right', { size: 14 })}</button>
                </div>
                ${data.eventos_recentes.length ? `
                    <ul class="admin-event-list">
                        ${data.eventos_recentes.map((event) => `
                            <li>
                                <div class="admin-event-copy">
                                    <strong>${window.escapeHTML(event.action)} · ${window.escapeHTML(event.table_name)}</strong>
                                    <span>registro ${window.escapeHTML(event.record_id)} · ${formatAdminDate(event.timestamp)}</span>
                                </div>
                                <span class="badge badge-accent">auditado</span>
                            </li>`).join('')}
                    </ul>` : '<p class="text-muted">Nenhum evento administrativo registrado.</p>'}
            </section>`;
    } catch (error) {
        adminError(container, error.message);
    }
}

function overviewAction(count, title, description, action, icon) {
    if (!count) {
        return `<li><div class="admin-action-copy"><strong>${title}</strong><span>Nenhuma pendência.</span></div><span class="badge badge-success">ok</span></li>`;
    }
    return `
        <li>
            <div class="admin-action-copy"><strong>${window.Icon(icon, { size: 14 })} ${title}</strong><span>${description}</span></div>
            <button type="button" class="link-btn" onclick="${action}">Abrir</button>
        </li>`;
}

function integrationLabel(key) {
    return { email: 'E-mail', storage: 'Armazenamento', rspace: 'RSpace', ia: 'IA' }[key] || key;
}

function renderUsersModule(container) {
    container.innerHTML = `
        <section class="admin-section-head">
            <div>
                <h2>Gestão de usuários</h2>
                <p>Aprove acessos, ajuste papéis e responda a incidentes de conta.</p>
            </div>
        </section>
        <div class="tabs">
            <button type="button" class="tab-btn" id="tab-pending" onclick="switchUserTab('pending')">Pedidos pendentes</button>
            <button type="button" class="tab-btn" id="tab-active" onclick="switchUserTab('active')">Usuários</button>
        </div>
        <div id="users-container"></div>`;
    switchUserTab(adminState.userTab);
}

window.switchUserTab = function(tab) {
    adminState.userTab = tab;
    const pending = document.getElementById('tab-pending');
    const active = document.getElementById('tab-active');
    if (pending) pending.classList.toggle('active', tab === 'pending');
    if (active) active.classList.toggle('active', tab === 'active');
    const container = document.getElementById('users-container');
    if (!container) return;
    if (tab === 'pending') loadPendingRequests(container);
    else loadActiveUsers(container);
};

async function loadPendingRequests(container) {
    container.innerHTML = window.UI.loading();
    try {
        const requests = await adminJson('/admin/pedidos-cadastro');
        if (!requests.length) {
            container.innerHTML = window.UI.emptyState({
                title: 'Nenhum pedido pendente',
                description: 'Novos cadastros aparecerão aqui para aprovação.',
            });
            return;
        }

        container.innerHTML = `
            <div class="entries">
                ${requests.map((request) => `
                    <article class="entry request-row">
                        <div>
                            <h4 class="entry-title">${window.escapeHTML(request.nome)}</h4>
                            <p class="meta">${window.escapeHTML(request.email)}</p>
                        </div>
                        <div class="cluster">
                            <select id="role-${request.id}" class="form-control" aria-label="Cargo do usuário">
                                ${['pesquisador', 'tecnico', 'coordenador', 'admin'].map((role) => `
                                    <option value="${role}" ${request.requested_role === role ? 'selected' : ''}>${roleLabel(role)}</option>`).join('')}
                            </select>
                            <button type="button" class="btn btn-primary btn-sm" onclick="handleApproval(${request.id}, true)">Aprovar</button>
                            <button type="button" class="link-btn danger" onclick="handleApproval(${request.id}, false)">Rejeitar</button>
                        </div>
                    </article>`).join('')}
            </div>`;
    } catch (error) {
        adminError(container, error.message);
    }
}

function roleLabel(role) {
    return {
        pesquisador: 'Pesquisador',
        tecnico: 'Técnico',
        coordenador: 'Coordenador',
        admin: 'Administrador',
    }[role] || role;
}

window.handleApproval = async function(id, approved) {
    const confirmed = await window.UI.confirm(
        approved ? 'O usuário terá acesso com o cargo selecionado.' : 'A solicitação será descartada.',
        { title: approved ? 'Aprovar usuário?' : 'Rejeitar pedido?', danger: !approved },
    );
    if (!confirmed) return;

    const stepUpToken = await window.api.confirmStepUp({
        title: approved ? 'Confirme para aprovar' : 'Confirme para rejeitar',
        message: approved ? 'Você está concedendo acesso ao sistema.' : 'Você está descartando uma solicitação.',
    });
    if (!stepUpToken) return;

    try {
        const options = {
            method: 'POST',
            headers: { 'X-Step-Up-Token': stepUpToken },
        };
        if (approved) {
            options.headers['Content-Type'] = 'application/json';
            options.body = JSON.stringify({ role_atribuida: document.getElementById(`role-${id}`).value });
        }
        await adminJson(approved ? `/aprovar-registro/${id}` : `/rejeitar-registro/${id}`, options);
        window.UI.showToast(approved ? 'Usuário aprovado.' : 'Pedido rejeitado.', 'success');
        switchUserTab('pending');
    } catch (error) {
        window.UI.showToast(error.message, 'error');
    }
};

async function loadActiveUsers(container) {
    container.innerHTML = window.UI.loading();
    const params = new URLSearchParams({
        q: adminState.userQuery,
        role: adminState.userRole,
        status: adminState.userStatus,
        page: adminState.userPage,
        limit: '25',
    });
    try {
        const data = await adminJson(`/admin/usuarios/paginado?${params}`);
        container.innerHTML = `
            <div class="admin-toolbar">
                <div class="input-group admin-toolbar-search">
                    <label for="admin-user-search">Buscar usuário</label>
                    <input id="admin-user-search" class="form-control" type="search" value="${window.escapeHTML(adminState.userQuery)}" placeholder="Nome, e-mail ou ID">
                </div>
                <div class="input-group">
                    <label for="admin-user-role">Cargo</label>
                    <select id="admin-user-role" class="form-control">
                        ${['todos', 'pesquisador', 'tecnico', 'coordenador', 'admin'].map((role) => `
                            <option value="${role}" ${adminState.userRole === role ? 'selected' : ''}>${role === 'todos' ? 'Todos os cargos' : roleLabel(role)}</option>`).join('')}
                    </select>
                </div>
                <div class="input-group">
                    <label for="admin-user-status">Status</label>
                    <select id="admin-user-status" class="form-control">
                        ${[['todos', 'Todos'], ['ativo', 'Ativos'], ['bloqueado', 'Bloqueados']].map(([value, label]) => `
                            <option value="${value}" ${adminState.userStatus === value ? 'selected' : ''}>${label}</option>`).join('')}
                    </select>
                </div>
                <button type="button" class="btn btn-secondary" id="admin-user-clear">Limpar filtros</button>
            </div>

            <div class="admin-table-wrap">
                ${data.items.length ? renderUsersTable(data.items) : window.UI.emptyState({ title: 'Nenhum usuário encontrado', description: 'Ajuste os filtros para ampliar a busca.' })}
            </div>
            ${renderPagination(data, 'user')}
        `;

        const search = document.getElementById('admin-user-search');
        let timer;
        search.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                adminState.userQuery = search.value.trim();
                adminState.userPage = 1;
                loadActiveUsers(container);
            }, 350);
        });
        document.getElementById('admin-user-role').addEventListener('change', (event) => {
            adminState.userRole = event.target.value;
            adminState.userPage = 1;
            loadActiveUsers(container);
        });
        document.getElementById('admin-user-status').addEventListener('change', (event) => {
            adminState.userStatus = event.target.value;
            adminState.userPage = 1;
            loadActiveUsers(container);
        });
        document.getElementById('admin-user-clear').addEventListener('click', () => {
            adminState.userQuery = '';
            adminState.userRole = 'todos';
            adminState.userStatus = 'todos';
            adminState.userPage = 1;
            loadActiveUsers(container);
        });
    } catch (error) {
        adminError(container, error.message);
    }
}

function renderUsersTable(users) {
    const current = adminUser();
    return `
        <div class="table-container">
            <table class="data-table">
                <thead><tr><th>Usuário</th><th>Cargo</th><th>Segurança</th><th>Status</th><th class="end">Ações</th></tr></thead>
                <tbody>
                    ${users.map((user) => {
                        const active = user.is_active === 1;
                        const isSelf = user.id === current.id;
                        const displayEmail = user.blocked_email || user.email;
                        const securityBadges = [
                            user.is_2fa_enabled ? '<span class="badge badge-success">2FA ativo</span>' : '<span class="badge badge-danger">2FA ausente</span>',
                            user.must_change_password ? '<span class="badge badge-warning">senha temporária</span>' : '',
                            !user.email_verified ? '<span class="badge badge-warning">e-mail pendente</span>' : '',
                        ].filter(Boolean).join(' ');
                        return `
                            <tr class="${active ? '' : 'is-dimmed'}">
                                <td>
                                    <div class="admin-user-identity">
                                        ${window.UI.avatar(user.nome, { strong: true })}
                                        <div><strong>${window.escapeHTML(user.nome)}</strong><span>${window.escapeHTML(displayEmail)}</span></div>
                                    </div>
                                </td>
                                <td><span class="resource-chip">${roleLabel(user.role)}</span></td>
                                <td>${securityBadges}</td>
                                <td><span class="badge ${active ? 'badge-success' : 'badge-danger'}">${active ? 'ativo' : 'bloqueado'}</span></td>
                                <td>
                                    <div class="row-actions">
                                        <button type="button" class="link-btn" onclick="openDeepView('usuarios', ${user.id}, 'Usuário')">Editar</button>
                                        ${active ? `
                                            <button type="button" class="link-btn" onclick="configurarRSpaceUsuario(${user.id}, '${escapeJs(user.nome)}', ${!!user.has_rspace_key})">RSpace</button>
                                            ${!isSelf ? `<button type="button" class="link-btn" onclick="resetUserPassword(${user.id}, '${escapeJs(user.nome)}')">Nova senha</button>` : ''}
                                            <button type="button" class="link-btn" onclick="resetUser2FA(${user.id}, '${escapeJs(user.nome)}')">Resetar 2FA</button>
                                            ${!isSelf ? `<button type="button" class="link-btn" onclick="revokeUserSessions(${user.id}, '${escapeJs(user.nome)}')">Revogar sessões</button>` : ''}
                                            ${!isSelf ? `<button type="button" class="link-btn danger" onclick="blockUser(${user.id}, '${escapeJs(user.nome)}')">Bloquear</button>` : ''}
                                        ` : `
                                            <button type="button" class="link-btn" onclick="reactivateUser(${user.id}, '${escapeJs(user.nome)}')">Reativar</button>`}
                                    </div>
                                </td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>`;
}

function escapeJs(value) {
    return String(value)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n');
}

function renderPagination(data, kind) {
    const pageKey = kind === 'user' ? 'userPage' : 'auditPage';
    const load = kind === 'user' ? 'loadActiveUsers(document.getElementById("users-container"))' : 'loadAuditLogs(document.getElementById("audit-container"))';
    return `
        <div class="admin-pagination">
            <span>${data.total} registro(s) · página ${data.page} de ${Math.max(data.pages, 1)}</span>
            <div class="cluster">
                <button type="button" class="btn btn-secondary btn-sm" ${data.page <= 1 ? 'disabled' : ''} onclick="adminState.${pageKey}--; ${load}">
                    ${window.Icon('chevron-left', { size: 14 })} Anterior
                </button>
                <button type="button" class="btn btn-secondary btn-sm" ${data.page >= data.pages ? 'disabled' : ''} onclick="adminState.${pageKey}++; ${load}">
                    Próxima ${window.Icon('chevron-right', { size: 14 })}
                </button>
            </div>
        </div>`;
}

async function askAdminReason({ title, message, required = true }) {
    const modalId = 'admin-reason-modal';
    document.getElementById(modalId)?.remove();
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.id = modalId;
        modal.className = 'modal-overlay is-open is-top admin-reason-modal';
        modal.innerHTML = `
            <div class="modal-content modal-md">
                <div class="modal-header">
                    <div><p class="eyebrow">registro administrativo</p><h3>${window.escapeHTML(title)}</h3></div>
                    ${window.UI.closeButton(`document.getElementById('${modalId}')?.remove()`)}
                </div>
                <p class="dialog-text">${window.escapeHTML(message)}</p>
                <div class="input-group">
                    <label for="admin-reason-text">Justificativa${required ? ' obrigatória' : ' (opcional)'}</label>
                    <textarea id="admin-reason-text" class="form-control" maxlength="500" placeholder="Descreva o motivo desta ação"></textarea>
                    <span class="help">A justificativa será incluída na auditoria.</span>
                </div>
                <p id="admin-reason-error" class="form-error"></p>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" id="admin-reason-cancel">Cancelar</button>
                    <button type="button" class="btn btn-primary" id="admin-reason-confirm">Continuar</button>
                </div>
            </div>`;
        document.body.appendChild(modal);
        const textarea = modal.querySelector('textarea');
        textarea.focus();
        modal.querySelector('#admin-reason-cancel').onclick = () => {
            modal.remove();
            resolve(null);
        };
        modal.querySelector('#admin-reason-confirm').onclick = () => {
            const reason = textarea.value.trim();
            if (required && reason.length < 3) {
                modal.querySelector('#admin-reason-error').textContent = 'Informe uma justificativa com pelo menos 3 caracteres.';
                return;
            }
            modal.remove();
            resolve(reason);
        };
    });
}

async function confirmedAdminAction({ endpoint, method, title, message, reasonRequired = true, successMessage, body = {} }) {
    const reason = await askAdminReason({ title, message, required: reasonRequired });
    if (reason === null) return false;
    const stepUpToken = await window.api.confirmStepUp({ title, message });
    if (!stepUpToken) return false;
    try {
        const data = await adminJson(endpoint, {
            method,
            headers: { 'X-Step-Up-Token': stepUpToken, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...body, motivo: reason || undefined }),
        });
        window.UI.showToast(successMessage, 'success');
        return data;
    } catch (error) {
        window.UI.showToast(error.message, 'error');
        return false;
    }
}

window.blockUser = async function(id, name) {
    const confirmed = await confirmedAdminAction({
        endpoint: `/admin/usuarios/${id}`,
        method: 'DELETE',
        title: `Bloquear ${name}?`,
        message: 'A conta perderá acesso imediatamente e todas as sessões serão encerradas.',
        successMessage: 'Usuário bloqueado.',
    });
    if (confirmed) switchUserTab('active');
};

window.reactivateUser = async function(id, name) {
    const confirmed = await confirmedAdminAction({
        endpoint: `/admin/usuarios/${id}/reativar`,
        method: 'POST',
        title: `Reativar ${name}?`,
        message: 'O e-mail original será restaurado e a conta poderá acessar o sistema novamente.',
        successMessage: 'Usuário reativado.',
    });
    if (confirmed) switchUserTab('active');
};

window.revokeUserSessions = async function(id, name) {
    const confirmed = await confirmedAdminAction({
        endpoint: `/admin/usuarios/${id}/revogar-sessoes`,
        method: 'POST',
        title: `Revogar sessões de ${name}?`,
        message: 'Todas as sessões atuais serão encerradas. A pessoa precisará entrar novamente.',
        successMessage: 'Sessões revogadas.',
    });
    if (confirmed) switchUserTab('active');
};

window.resetUser2FA = async function(id, name) {
    const confirmed = await confirmedAdminAction({
        endpoint: `/admin/usuarios/${id}/resetar-2fa`,
        method: 'POST',
        title: `Resetar 2FA de ${name}?`,
        message: 'A segunda etapa será removida e a pessoa precisará configurá-la novamente.',
        successMessage: '2FA resetado.',
    });
    if (confirmed) switchUserTab('active');
};

window.resetUserPassword = async function(id, name) {
    const result = await confirmedAdminAction({
        endpoint: `/admin/usuarios/${id}/resetar-senha`,
        method: 'POST',
        title: `Redefinir senha de ${name}?`,
        message: 'A senha atual será invalidada e uma senha temporária será gerada.',
        reasonRequired: false,
        successMessage: 'Senha temporária criada.',
    });
    if (!result) return;
    window.mostrarSenhaTemporaria(name, result.senha_temporaria);
};

window.mostrarSenhaTemporaria = function(name, password) {
    const modalId = 'senha-temp-modal';
    document.getElementById(modalId)?.remove();
    const modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'modal-overlay is-locked';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content modal-sm">
            <div class="modal-header"><h3>Senha redefinida</h3></div>
            <p class="dialog-text">Repasse esta senha a <strong>${window.escapeHTML(name)}</strong> por canal seguro. Ela aparece somente agora.</p>
            <div class="secret-box"><code id="senha-temp-valor">${window.escapeHTML(password)}</code></div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" onclick="navigator.clipboard.writeText(document.getElementById('senha-temp-valor').textContent); window.UI.showToast('Senha copiada.', 'success')">Copiar</button>
                <button type="button" class="btn btn-primary" onclick="document.getElementById('${modalId}').remove()">Concluído</button>
            </div>
        </div>`;
    document.body.appendChild(modal);
};

function renderLabModule(container) {
    container.innerHTML = `
        <section class="admin-section-head">
            <div><h2>Laboratório</h2><p>Inventário técnico e procedimentos operacionais.</p></div>
        </section>
        <div class="tabs">
            <button type="button" class="tab-btn" id="tab-eq" onclick="switchLabTab('eq')">Equipamentos</button>
            <button type="button" class="tab-btn" id="tab-pop" onclick="switchLabTab('pop')">POPs</button>
        </div>
        <div id="lab-container"></div>`;
    switchLabTab('eq');
}

window.switchLabTab = function(tab) {
    document.getElementById('tab-eq')?.classList.toggle('active', tab === 'eq');
    document.getElementById('tab-pop')?.classList.toggle('active', tab === 'pop');
    const container = document.getElementById('lab-container');
    if (!container) return;
    if (tab === 'eq') loadAdminEquipments(container);
    else loadAdminPops(container);
};

function loadAdminEquipments(container) {
    window.listagemAtual = window.Listagem.criar({
        alvo: container,
        endpoint: '/equipments/',
        placeholder: 'Buscar equipamento',
        cabecalho: '<th>ID</th><th>Equipamento</th><th class="end">Ações</th>',
        vazio: { title: 'Nenhum equipamento cadastrado' },
        erro: 'Erro ao carregar equipamentos.',
        renderLinha: (item) => `
            <tr><td class="num">${item.id}</td><td>${window.escapeHTML(item.nome)}</td>
            <td><div class="row-actions">
                <button type="button" class="link-btn" onclick="openDeepView('equipments', ${item.id}, 'Equipamento')">Editar</button>
                <button type="button" class="link-btn danger" onclick="adminDelete('equipments', ${item.id}, 'eq')">Excluir</button>
            </div></td></tr>`,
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
        renderLinha: (item) => `
            <tr><td class="code">${window.escapeHTML(item.codigo)}</td><td>${window.escapeHTML(item.titulo)}</td>
            <td><div class="row-actions">
                <button type="button" class="link-btn" onclick="openPopModal('${escapeJs(item.codigo)}')">Editar</button>
                <button type="button" class="link-btn danger" onclick="adminDelete('pops', '${escapeJs(item.codigo)}', 'pop')">Excluir</button>
            </div></td></tr>`,
    });
}

function renderPdModule(container) {
    container.innerHTML = `
        <section class="admin-section-head">
            <div><h2>P&D e planejamento</h2><p>Estrutura dos processos e tópicos de pesquisa.</p></div>
        </section>
        <div class="tabs">
            <button type="button" class="tab-btn" id="tab-proc" onclick="switchPdTab('proc')">Processos</button>
            <button type="button" class="tab-btn" id="tab-pta" onclick="switchPdTab('pta')">Tópicos de pesquisa</button>
        </div>
        <div id="pd-container"></div>`;
    switchPdTab('proc');
}

window.switchPdTab = function(tab) {
    document.getElementById('tab-proc')?.classList.toggle('active', tab === 'proc');
    document.getElementById('tab-pta')?.classList.toggle('active', tab === 'pta');
    const container = document.getElementById('pd-container');
    if (!container) return;
    if (tab === 'proc') loadAdminProcesses(container);
    else loadAdminPtaTopics(container);
};

function loadAdminProcesses(container) {
    window.listagemAtual = window.Listagem.criar({
        alvo: container,
        endpoint: '/processes/',
        placeholder: 'Buscar processo',
        cabecalho: '<th>ID</th><th>Processo</th><th class="end">Ações</th>',
        vazio: { title: 'Nenhum processo cadastrado' },
        erro: 'Erro ao carregar processos.',
        renderLinha: (item) => `
            <tr><td class="num">${item.id}</td><td>${window.escapeHTML(item.nome_processo)}</td>
            <td><div class="row-actions">
                <button type="button" class="link-btn" onclick="openProcessModal(${item.id})">Editar</button>
                <button type="button" class="link-btn danger" onclick="adminDelete('processes', ${item.id}, 'proc')">Excluir</button>
            </div></td></tr>`,
    });
}

async function loadAdminPtaTopics(container) {
    container.innerHTML = window.UI.loading();
    try {
        const topics = await adminJson('/pta/topicos');
        const unique = Array.from(new Map(topics.map((topic) => [topic.titulo, topic])).values());
        if (!unique.length) {
            container.innerHTML = window.UI.emptyState({ title: 'Nenhum tópico cadastrado' });
            return;
        }
        container.innerHTML = `
            <div class="table-container"><table class="data-table">
                <thead><tr><th>Ano</th><th>Prazo</th><th>Tópico</th><th class="end">Ações</th></tr></thead>
                <tbody>${unique.map((topic) => {
                    const year = String(topic.ano || '').slice(-2);
                    const start = String(topic.mes_inicio || 1).padStart(2, '0');
                    const deadline = topic.mes_fim ? `${start}/${year} → ${String(topic.mes_fim).padStart(2, '0')}/${year}` : 'Sem prazo';
                    return `<tr><td class="num">${topic.ano}</td><td class="mono">${deadline}</td><td>${window.escapeHTML(topic.titulo)}</td>
                        <td><div class="row-actions">
                            <button type="button" class="link-btn" onclick="openDeepView('pta/topicos', ${topic.id}, 'Tópico PTA')">Editar</button>
                            <button type="button" class="link-btn danger" onclick="adminDelete('pta/topicos', ${topic.id}, 'pta')">Excluir</button>
                        </div></td></tr>`;
                }).join('')}</tbody>
            </table></div>`;
    } catch (error) {
        adminError(container, error.message);
    }
}

function renderAuditModule(container) {
    container.innerHTML = `
        <section class="admin-section-head">
            <div><h2>Auditoria</h2><p>Quem alterou o quê, quando e a partir de qual sessão.</p></div>
            <button type="button" class="btn btn-secondary btn-sm" onclick="exportAuditCsv()">${window.Icon('download', { size: 14 })} Exportar página</button>
        </section>
        <div class="admin-toolbar admin-audit-filters">
            <div class="input-group admin-toolbar-search">
                <label for="admin-audit-search">Buscar</label>
                <input id="admin-audit-search" class="form-control" type="search" value="${window.escapeHTML(adminState.auditQuery)}" placeholder="Usuário, ação ou módulo">
            </div>
            <div class="input-group">
                <label for="admin-audit-action">Ação</label>
                <select id="admin-audit-action" class="form-control">
                    ${['todos', 'CRIADO', 'UPDATE', 'DELETE', 'BLOCK_USER', 'REACTIVATE_USER', 'RESET_SENHA', 'RESET_2FA', 'REVOKE_SESSIONS', 'LOGIN', 'LOGIN_FAILED', 'LOGIN_2FA_FAILED', '2FA_ENABLED'].map((action) => `<option value="${action}" ${adminState.auditAction === action ? 'selected' : ''}>${action === 'todos' ? 'Todas' : action.replaceAll('_', ' ')}</option>`).join('')}
                </select>
            </div>
            <div class="input-group">
                <label for="admin-audit-table">Módulo</label>
                <select id="admin-audit-table" class="form-control">
                    ${['todos', 'usuarios', 'equipamentos', 'pops', 'processos', 'pta_topicos', 'insumos', 'rspace'].map((table) => `<option value="${table}" ${adminState.auditTable === table ? 'selected' : ''}>${table === 'todos' ? 'Todos' : table.replaceAll('_', ' ')}</option>`).join('')}
                </select>
            </div>
            <button type="button" class="btn btn-secondary" id="admin-audit-clear">Limpar filtros</button>
        </div>
        <div id="audit-container"></div>`;
    loadAuditLogs(document.getElementById('audit-container'));
}

async function loadAuditLogs(container) {
    container.innerHTML = window.UI.loading();
    const params = new URLSearchParams({
        q: adminState.auditQuery,
        action: adminState.auditAction,
        table_name: adminState.auditTable,
        page: adminState.auditPage,
        limit: '50',
    });
    try {
        const data = await adminJson(`/admin/logs/paginado?${params}`);
        container.innerHTML = `
            ${data.items.length ? `
                <div class="admin-table-wrap table-container">
                    <table class="data-table">
                        <thead><tr><th>Data</th><th>Usuário</th><th>Ação</th><th>Módulo</th><th>Registro</th><th class="end">Detalhes</th></tr></thead>
                        <tbody>${data.items.map((log, index) => `
                            <tr>
                                <td class="num">${formatAdminDate(log.timestamp)}</td>
                                <td>${window.escapeHTML(log.admin_name)}</td>
                                <td><span class="badge ${auditBadge(log.action)}">${window.escapeHTML(log.action)}</span></td>
                                <td class="code">${window.escapeHTML(log.table_name)}</td>
                                <td class="num">${window.escapeHTML(log.record_id)}</td>
                                <td><button type="button" class="link-btn" onclick="viewAdminLog(${index})">Ver</button></td>
                            </tr>`).join('')}</tbody>
                    </table>
                </div>` : window.UI.emptyState({ title: 'Nenhum evento encontrado', description: 'Altere os filtros para ampliar a consulta.' })}
            ${renderPagination(data, 'audit')}`;
        window.currentAuditLogs = data.items;

        const search = document.getElementById('admin-audit-search');
        let timer;
        search.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                adminState.auditQuery = search.value.trim();
                adminState.auditPage = 1;
                loadAuditLogs(container);
            }, 350);
        });
        document.getElementById('admin-audit-action').addEventListener('change', (event) => {
            adminState.auditAction = event.target.value;
            adminState.auditPage = 1;
            loadAuditLogs(container);
        });
        document.getElementById('admin-audit-table').addEventListener('change', (event) => {
            adminState.auditTable = event.target.value;
            adminState.auditPage = 1;
            loadAuditLogs(container);
        });
        document.getElementById('admin-audit-clear').addEventListener('click', () => {
            adminState.auditQuery = '';
            adminState.auditAction = 'todos';
            adminState.auditTable = 'todos';
            adminState.auditPage = 1;
            loadAuditLogs(container);
        });
    } catch (error) {
        adminError(container, error.message);
    }
}

function auditBadge(action) {
    if (['DELETE', 'BLOCK_USER', 'RESET_2FA'].includes(action)) return 'badge-danger';
    if (['UPDATE', 'REVOKE_SESSIONS'].includes(action)) return 'badge-accent';
    return 'badge-success';
}

window.viewAdminLog = function(index) {
    const log = window.currentAuditLogs[index];
    if (!log) return;
    const modalId = 'admin-log-modal';
    document.getElementById(modalId)?.remove();
    const modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'modal-overlay is-open is-top';
    modal.innerHTML = `
        <div class="modal-content modal-lg">
            <div class="modal-header">
                <div><p class="eyebrow">${window.escapeHTML(log.action)} · ${window.escapeHTML(log.table_name)}</p><h3>Detalhes do evento</h3></div>
                ${window.UI.closeButton(`document.getElementById('${modalId}').remove()`)}
            </div>
            <div class="stack">
                <p class="meta">${window.escapeHTML(log.admin_name)} · ${formatAdminDate(log.timestamp)} · ${window.escapeHTML(log.ip_address || 'IP não registrado')}</p>
                <p class="meta">${window.escapeHTML(log.user_agent || 'Cliente não registrado')}</p>
                <div><p class="label">Antes</p><pre>${window.escapeHTML(JSON.stringify(log.old_data || {}, null, 2))}</pre></div>
                <div><p class="label">Depois</p><pre>${window.escapeHTML(JSON.stringify(log.new_data || {}, null, 2))}</pre></div>
            </div>
        </div>`;
    document.body.appendChild(modal);
};

window.exportAuditCsv = function() {
    const logs = window.currentAuditLogs || [];
    if (!logs.length) {
        window.UI.showToast('Não há eventos nesta página para exportar.', 'warning');
        return;
    }
    const rows = [
        ['Data', 'Usuário', 'Ação', 'Módulo', 'Registro', 'IP'],
        ...logs.map((log) => [log.timestamp, log.admin_name, log.action, log.table_name, log.record_id, log.ip_address || '']),
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `auditoria-sgci-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
};

function renderSecurityModule(container) {
    const user = adminUser();
    container.innerHTML = `
        <section class="admin-section-head">
            <div><h2>Política de segurança</h2><p>Controles ativos para proteger contas administrativas.</p></div>
        </section>
        <div class="admin-grid">
            <section class="admin-panel">
                <div class="admin-panel-title"><h3>Controles aplicados</h3><span>servidor</span></div>
                <ul class="admin-health-list">
                    <li><span class="health-name">2FA obrigatório para administração</span><span class="health-state">${user.is_2fa_enabled ? 'ativo' : 'pendente'}</span></li>
                    <li><span class="health-name">Confirmação reforçada em ações críticas</span><span class="health-state">ativo</span></li>
                    <li><span class="health-name">Tokens de ação de uso único</span><span class="health-state">ativo</span></li>
                    <li><span class="health-name">Proteção do último administrador</span><span class="health-state">ativo</span></li>
                    <li><span class="health-name">Revogação imediata de sessões</span><span class="health-state">ativo</span></li>
                </ul>
            </section>
            <section class="admin-panel">
                <div class="admin-panel-title"><h3>Sua conta</h3><span>${window.escapeHTML(user.email || '')}</span></div>
                <p class="dialog-text">A autenticação em duas etapas protege o acesso administrativo mesmo quando a senha é comprometida.</p>
                ${user.is_2fa_enabled
                    ? '<span class="badge badge-success">2FA ativo</span>'
                    : '<button type="button" class="btn btn-primary" onclick="abrirSetup2FA()">Configurar 2FA</button>'}
            </section>
        </div>`;
}

window.configurarRSpaceUsuario = function(userId, name, hasKey) {
    const modalId = 'admin-rspace-user-modal';
    document.getElementById(modalId)?.remove();
    const modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'modal-overlay is-open';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content modal-md">
            <div class="modal-header"><div><p class="eyebrow">RSpace ELN</p><h3>Chave de ${window.escapeHTML(name)}</h3></div>${window.UI.closeButton(`document.getElementById('${modalId}')?.remove()`)}</div>
            <form id="form-admin-rspace-user">
                <p class="dialog-text">Vincule uma API Key pessoal para que o sistema use a conta correta do usuário no RSpace.</p>
                <div class="input-group"><label for="adm-rspace-key">API Key</label><input type="password" id="adm-rspace-key" class="form-control" required minlength="6" autocomplete="off"></div>
                <div class="input-group"><label for="adm-rspace-url">Servidor RSpace</label><input type="url" id="adm-rspace-url" class="form-control" value="https://community.researchspace.com" required></div>
                <div class="modal-footer split">
                    ${hasKey ? '<button type="button" class="btn btn-danger-outline" id="btn-adm-rspace-del">Remover chave</button>' : '<span></span>'}
                    <div class="cluster"><button type="button" class="btn btn-secondary" onclick="document.getElementById('${modalId}').remove()">Cancelar</button><button type="submit" class="btn btn-primary">Testar e vincular</button></div>
                </div>
            </form>
        </div>`;
    document.body.appendChild(modal);

    const deleteButton = document.getElementById('btn-adm-rspace-del');
    if (deleteButton) {
        deleteButton.onclick = async () => {
            const confirmed = await confirmedAdminAction({
                endpoint: `/rspace/admin/users/${userId}/config`,
                method: 'DELETE',
                title: `Remover chave de ${name}?`,
                message: 'A conta voltará ao modo compartilhado do RSpace.',
                successMessage: 'Chave RSpace removida.',
            });
            if (confirmed) {
                modal.remove();
                switchUserTab('active');
            }
        };
    }

    document.getElementById('form-admin-rspace-user').onsubmit = async (event) => {
        event.preventDefault();
        const reason = await askAdminReason({
            title: 'Justifique a vinculação',
            message: `Você está alterando a credencial pessoal do RSpace de ${name}.`,
        });
        if (reason === null) return;
        const stepUpToken = await window.api.confirmStepUp({
            title: 'Confirme para vincular a chave RSpace',
            message: `Você está configurando a API Key pessoal de ${name}.`,
        });
        if (!stepUpToken) return;
        try {
            const data = await adminJson(`/rspace/admin/users/${userId}/config`, {
                method: 'PUT',
                headers: { 'X-Step-Up-Token': stepUpToken, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    api_key: document.getElementById('adm-rspace-key').value.trim(),
                    base_url: document.getElementById('adm-rspace-url').value.trim(),
                    motivo: reason,
                }),
            });
            window.UI.showToast(`Chave vinculada (${data.total_documentos ?? 0} documentos acessíveis).`, 'success');
            modal.remove();
            switchUserTab('active');
        } catch (error) {
            window.UI.showToast(error.message, 'error');
        }
    };
};

const CAMPOS_IGNORADOS_DEEP_VIEW = new Set([
    'senha', 'id', 'descricao', 'anexo_dados', 'anexo_meta', 'equipamentos', 'membros',
    'data_registro', 'data_criacao', 'equipamento_nome', 'created_at', 'responsavel_id',
    'equipamento_id', 'is_active', 'is_2fa_enabled', 'email_verified', 'must_change_password',
    'blocked_email',
]);

window.closeDeepView = function() {
    document.getElementById('deep-view-modal').style.display = 'none';
};

window.openDeepView = async function(route, id, entityName) {
    const modal = document.getElementById('deep-view-modal');
    const body = document.getElementById('dv-body');
    const saveButton = document.getElementById('dv-save-btn');
    document.getElementById('dv-title').innerText = `${entityName} ${typeof id === 'string' ? id : `#${id}`}`;
    body.innerHTML = window.UI.loading();
    modal.style.display = 'flex';

    try {
        let data;
        if (route === 'usuarios') data = await adminJson(`/admin/${route}/${id}`);
        else if (route === 'pops') data = await adminJson(`/pops/${encodeURIComponent(id)}`);
        else if (route === 'equipments') data = await adminJson(`/equipments/${id}`);
        else if (route === 'processes') data = await adminJson(`/processes/${id}`);
        else if (route === 'pta/topicos') {
            const topics = await adminJson('/pta/topicos');
            data = topics.find((item) => item.id === id);
            if (!data) throw new Error('Tópico não encontrado.');
        } else throw new Error('Rota desconhecida.');

        const labels = {
            nome: 'Nome', email: 'E-mail', description: 'Descrição', video_url: 'Link do YouTube',
            manual_url: 'Link do manual', status: 'Status', titulo: 'Título', ano: 'Ano',
            mes_inicio: 'Mês de início', mes_fim: 'Previsão de término', role: 'Cargo',
        };
        const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
        let html = '';

        for (const [key, value] of Object.entries(data)) {
            if (CAMPOS_IGNORADOS_DEEP_VIEW.has(key) || (typeof value === 'object' && value !== null)) continue;
            if (key === 'mes_inicio' || key === 'mes_fim') {
                const selected = value ? Number(value) : (key === 'mes_inicio' ? 1 : '');
                html += `
                    <div class="input-group"><label for="dv-input-${key}">${labels[key] || key}</label>
                    <select id="dv-input-${key}" class="form-control">
                        ${key === 'mes_fim' ? `<option value="" ${!selected ? 'selected' : ''}>Sem prazo definido</option>` : ''}
                        ${months.map((month, index) => `<option value="${index + 1}" ${selected === index + 1 ? 'selected' : ''}>${String(index + 1).padStart(2, '0')} · ${month}</option>`).join('')}
                    </select></div>`;
                continue;
            }
            if (key === 'role') {
                html += `
                    <div class="input-group"><label for="dv-input-role">Cargo</label>
                    <select id="dv-input-role" class="form-control">
                        ${['pesquisador', 'tecnico', 'coordenador', 'admin'].map((role) => `<option value="${role}" ${value === role ? 'selected' : ''}>${roleLabel(role)}</option>`).join('')}
                    </select></div>`;
                continue;
            }
            html += `
                <div class="input-group"><label for="dv-input-${key}">${labels[key] || key}</label>
                <input id="dv-input-${key}" class="form-control" type="${key === 'ano' ? 'number' : 'text'}" value="${window.escapeHTML(value ?? '')}">
                </div>`;
        }

        body.innerHTML = html || '<p class="text-muted">Não há campos editáveis disponíveis.</p>';
        saveButton.style.display = html ? 'inline-flex' : 'none';
        saveButton.onclick = () => saveDeepView(route, id, data);
    } catch (error) {
        body.innerHTML = window.UI.errorState(error.message);
        saveButton.style.display = 'none';
    }
};

async function saveDeepView(route, id, originalData) {
    const payload = {};
    for (const [key, originalValue] of Object.entries(originalData)) {
        if (CAMPOS_IGNORADOS_DEEP_VIEW.has(key) || (typeof originalValue === 'object' && originalValue !== null)) continue;
        const input = document.getElementById(`dv-input-${key}`);
        if (!input) continue;
        if (key === 'ano') payload[key] = parseInt(input.value, 10) || originalValue;
        else if (key === 'mes_inicio' || key === 'mes_fim') payload[key] = input.value ? parseInt(input.value, 10) : null;
        else payload[key] = input.value;
    }

    let stepUpToken = null;
    let reason = null;
    if (route === 'usuarios') {
        reason = await askAdminReason({
            title: 'Justifique a alteração',
            message: 'A mudança será registrada na auditoria junto com o responsável.',
        });
        if (reason === null) return;
        stepUpToken = await window.api.confirmStepUp({
            title: 'Confirme para salvar',
            message: 'Você está alterando dados de acesso ou privilégios.',
        });
        if (!stepUpToken) return;
    }

    const saveButton = document.getElementById('dv-save-btn');
    saveButton.disabled = true;
    try {
        const endpoint = route === 'usuarios' ? `/admin/${route}/${id}`
            : route === 'pops' ? `/pops/${encodeURIComponent(id)}`
            : route === 'equipments' ? `/equipments/${id}`
            : route === 'processes' ? `/processes/${id}`
            : `/pta/topicos/${id}`;
        await adminJson(endpoint, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                ...(stepUpToken ? { 'X-Step-Up-Token': stepUpToken } : {}),
            },
            body: JSON.stringify({ ...payload, ...(reason ? { motivo: reason } : {}) }),
        });
        window.UI.showToast('Dados atualizados.', 'success');
        closeDeepView();
        if (route === 'usuarios') switchUserTab('active');
        else if (route === 'equipments') switchLabTab('eq');
        else if (route === 'pops') switchLabTab('pop');
        else if (route === 'processes') switchPdTab('proc');
        else switchPdTab('pta');
    } catch (error) {
        window.UI.showToast(error.message, 'error');
    } finally {
        saveButton.disabled = false;
    }
}

window.adminDelete = async function(route, id, tabToReload) {
    if (!id) return;
    if (route === 'usuarios') {
        const user = (window.currentAdminUsers || []).find((item) => item.id === id);
        await blockUser(id, user?.nome || `Usuário #${id}`);
        return;
    }

    const reason = await askAdminReason({
        title: 'Excluir registro?',
        message: `O registro [${id}] será excluído permanentemente.`,
    });
    if (reason === null) return;
    const stepUpToken = await window.api.confirmStepUp({
        title: 'Confirme para excluir',
        message: `Você está excluindo permanentemente o registro [${id}].`,
    });
    if (!stepUpToken) return;

    const endpoint = route === 'equipments' ? `/equipments/admin/${id}`
        : route === 'pops' ? `/pops/admin/${encodeURIComponent(id)}`
        : route === 'processes' ? `/processes/admin/${id}`
        : `/pta/admin/topicos/${id}`;
    try {
        await adminJson(endpoint, {
            method: 'DELETE',
            headers: { 'X-Step-Up-Token': stepUpToken, 'Content-Type': 'application/json' },
            body: JSON.stringify({ motivo: reason }),
        });
        window.UI.showToast('Registro excluído.', 'success');
        if (route === 'equipments' || route === 'pops') switchLabTab(tabToReload);
        else switchPdTab(tabToReload);
    } catch (error) {
        window.UI.showToast(error.message, 'error');
    }
};
