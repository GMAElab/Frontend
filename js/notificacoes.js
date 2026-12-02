// ==========================================
// NOTIFICAÇÕES: sino da barra superior + contadores do menu
// Fonte: /painel/resumo (o mesmo resumo da tela inicial). Os avisos são
// montados aqui e reutilizados pela tela inicial ("Precisa de você").
// "Visto" fica guardado neste navegador: o número no sino conta só o que
// ainda não foi aberto; ao abrir o painel, tudo passa a "visto".
// ==========================================
(function () {
    const esc = (valor) => window.escapeHTML(valor);
    const CHAVE_VISTAS = 'sgci-notificacoes-vistas';
    const INTERVALO_MS = 5 * 60 * 1000;

    const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

    const usuario = () => {
        try { return JSON.parse(localStorage.getItem('user_data') || '{}'); } catch (e) { return {}; }
    };
    const ehConvidado = () => usuario().role === 'guest' || !!usuario().is_guest;

    // ==========================================
    // AVISOS — cada um: { tag, tom, titulo, texto, view, acao }
    // tom: warning (atenção) · danger (atrasado) · brand (aguarda você) · ok (em dia)
    // ==========================================
    function avisosDoColaborador(eu) {
        const avisos = [];
        if (eu.relata_no_mes && !eu.relato_do_mes_enviado) {
            avisos.push({ tag: 'Relato mensal', tom: 'warning', titulo: `Registre seu PTA de ${esc(eu.mes_nome)}`,
                texto: 'Seu PTA ainda não foi enviado. Informe o avanço de cada tópico de pesquisa.',
                view: 'pta', acao: 'Registrar PTA' });
        }
        if (eu.relatos_devolvidos > 0) {
            avisos.push({ tag: 'PTA mensal', tom: 'danger', titulo: `${plural(eu.relatos_devolvidos, 'PTA devolvido', 'PTAs devolvidos')} para ajuste`,
                texto: 'A coordenação pediu ajustes no seu planejamento mensal. Veja o motivo e reenvie.',
                view: 'pta', acao: 'Corrigir PTA' });
        }
        if (eu.atrasadas > 0) {
            avisos.push({ tag: 'Tarefas', tom: 'danger', titulo: `Você tem ${plural(eu.atrasadas, 'tarefa atrasada', 'tarefas atrasadas')}`,
                texto: 'Atualize o andamento ou combine um novo prazo com a coordenação.',
                view: 'tarefas', acao: 'Abrir tarefas' });
        }
        if (!avisos.length) {
            avisos.push({ tag: 'Em dia', tom: 'ok', titulo: 'Tudo em dia por aqui',
                texto: 'Nenhum PTA pendente nem tarefa atrasada. Confira os POPs e a agenda dos equipamentos antes da próxima rotina de bancada.',
                view: 'equipments', acao: 'Ver equipamentos' });
        }
        return avisos;
    }

    function avisosDoGestor(resumo) {
        const avisos = [];
        const relatos = resumo.equipe.relatos;
        const ptaAnual = resumo.equipe.pta_anual;
        const tarefas = resumo.equipe.tarefas;
        if (resumo.cadastros_pendentes > 0) {
            avisos.push({ tag: 'Cadastro', tom: 'warning', titulo: `${plural(resumo.cadastros_pendentes, 'pedido', 'pedidos')} de cadastro aguardando aprovação`,
                texto: 'Revise os pedidos para liberar o acesso de novos membros ao portal.',
                view: 'admin', acao: 'Abrir administração' });
        }
        if (relatos.aguardando_avaliacao > 0) {
            avisos.push({ tag: 'PTAs', tom: 'brand', titulo: `${plural(relatos.aguardando_avaliacao, 'PTA aguarda', 'PTAs aguardam')} sua avaliação`,
                texto: `PTA de ${esc(relatos.mes_nome)} enviados pela equipe.`,
                view: 'pta', acao: 'Avaliar PTAs' });
        }
        if (resumo.papel === 'admin' && ptaAnual && ptaAnual.atrasados_qtd > 0) {
            avisos.push({ tag: 'PTA anual', tom: 'danger', titulo: `${plural(ptaAnual.atrasados_qtd, 'tópico', 'tópicos')} do planejamento anual com prazo vencido`,
                texto: 'Tópicos com previsão encerrada e avanço abaixo de 100%. Veja quais e combine a revisão com os responsáveis.',
                view: 'pta', acao: 'Ver planejamento' });
        }
        if (tarefas.atrasadas > 0) {
            avisos.push({ tag: 'Tarefas', tom: 'danger', titulo: `${plural(tarefas.atrasadas, 'tarefa atrasada', 'tarefas atrasadas')} na equipe`,
                texto: 'Abra a lista para ver quem está com entregas vencidas e redistribuir se for preciso.',
                view: 'tarefas', acao: 'Abrir tarefas' });
        }
        if (!avisos.length) {
            avisos.push({ tag: 'Em dia', tom: 'ok', titulo: 'Equipe em dia',
                texto: 'Nenhum pedido de cadastro, PTA ou tarefa atrasada aguardando você.',
                view: 'tarefas', acao: 'Abrir tarefas' });
        }
        return avisos;
    }

    const avisosDe = (resumo) => (resumo.gestor ? avisosDoGestor(resumo) : avisosDoColaborador(resumo.eu || {}));
    const pendentes = (avisos) => avisos.filter(a => a.tom !== 'ok');
    const chaveDoAviso = (a) => `${a.tag}|${a.titulo}`;

    // ==========================================
    // "VISTO" (guardado neste navegador)
    // ==========================================
    function lerVistas() {
        try { return new Set(JSON.parse(localStorage.getItem(CHAVE_VISTAS) || '[]')); } catch (e) { return new Set(); }
    }
    function guardarVistas(chaves) {
        try { localStorage.setItem(CHAVE_VISTAS, JSON.stringify(Array.from(chaves))); } catch (e) { /* bloqueado */ }
    }

    // ==========================================
    // ESTADO E DESENHO
    // ==========================================
    const estado = { avisos: [], atualizadoEm: null, erro: false };

    function contadoresDoMenu(resumo) {
        const contar = window.Shell?.definirContador;
        if (!contar) return;
        if (resumo.gestor) {
            contar('tarefas', resumo.equipe?.tarefas?.atrasadas || 0);
            contar('pta', resumo.equipe?.relatos?.aguardando_avaliacao || 0);
        } else {
            const eu = resumo.eu || {};
            contar('tarefas', eu.atrasadas || 0);
            contar('pta', (eu.relata_no_mes && !eu.relato_do_mes_enviado ? 1 : 0) + (eu.relatos_devolvidos || 0));
        }
    }

    function desenharSino() {
        const btn = document.getElementById('btn-notificacoes');
        const badge = document.getElementById('notif-badge');
        if (!btn || !badge) return;
        const vistas = lerVistas();
        const novos = pendentes(estado.avisos).filter(a => !vistas.has(chaveDoAviso(a))).length;
        badge.hidden = novos === 0;
        badge.textContent = novos > 9 ? '9+' : String(novos);
        btn.setAttribute('aria-label', novos ? `Notificações: ${novos} nova${novos > 1 ? 's' : ''}` : 'Notificações');
    }

    function desenharPainel() {
        const lista = document.getElementById('notif-lista');
        const rodape = document.getElementById('notif-sync');
        if (!lista) return;

        if (rodape) {
            rodape.textContent = estado.atualizadoEm
                ? `Atualizado às ${estado.atualizadoEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
                : '';
        }

        if (estado.erro) {
            lista.innerHTML = `<li class="notif-empty"><strong>Não foi possível carregar.</strong><span>Verifique a conexão e tente atualizar.</span></li>`;
            return;
        }
        if (!estado.atualizadoEm) {
            lista.innerHTML = `<li class="notif-empty">${window.UI?.loading ? window.UI.loading('Carregando') : 'Carregando…'}</li>`;
            return;
        }

        const vistas = lerVistas();
        const itens = pendentes(estado.avisos);
        if (!itens.length) {
            lista.innerHTML = `<li class="notif-empty"><strong>Nada novo por aqui.</strong><span>Quando algo precisar de você, aparece neste sino.</span></li>`;
            return;
        }

        lista.innerHTML = itens.map(a => {
            const novo = !vistas.has(chaveDoAviso(a));
            return `
                <li class="notif-item${novo ? ' is-new' : ''}">
                    <span class="attn-dot is-${a.tom}" aria-hidden="true"></span>
                    <div class="notif-body">
                        <span class="notif-title">${a.titulo}</span>
                        <span class="notif-text">${a.texto}</span>
                        <span class="notif-meta">${esc(a.tag)}${novo ? ' · <span class="notif-new">novo</span>' : ''}</span>
                    </div>
                    <button type="button" class="link-btn" data-notif-ir="${esc(a.view)}">${a.acao}</button>
                </li>`;
        }).join('');
    }

    // Recebe um resumo já carregado (tela inicial) ou busca um novo
    function aplicar(resumo) {
        estado.avisos = avisosDe(resumo);
        estado.atualizadoEm = new Date();
        estado.erro = false;
        contadoresDoMenu(resumo);
        desenharSino();
        if (painelAberto()) desenharPainel();
    }

    async function atualizar() {
        if (ehConvidado() || !window.api?.fetchProtected) return;
        try {
            const res = await window.api.fetchProtected('/painel/resumo');
            if (!res.ok) throw new Error('falha');
            aplicar(await res.json());
        } catch (e) {
            estado.erro = true;
            if (painelAberto()) desenharPainel();
        }
    }

    // ==========================================
    // PAINEL (abre abaixo do sino)
    // ==========================================
    const painelEl = () => document.getElementById('notif-painel');
    const painelAberto = () => painelEl() && !painelEl().hidden;

    function abrir() {
        const painel = painelEl();
        const btn = document.getElementById('btn-notificacoes');
        if (!painel || !btn) return;
        desenharPainel();
        painel.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        painel.querySelector('button, [href]')?.focus();
        // Abrir conta como "ver": o número do sino zera
        const vistas = lerVistas();
        pendentes(estado.avisos).forEach(a => vistas.add(chaveDoAviso(a)));
        guardarVistas(vistas);
        desenharSino();
    }

    function fechar(devolverFoco) {
        const painel = painelEl();
        const btn = document.getElementById('btn-notificacoes');
        if (!painel || painel.hidden) return;
        painel.hidden = true;
        btn?.setAttribute('aria-expanded', 'false');
        if (devolverFoco) btn?.focus();
    }

    document.addEventListener('DOMContentLoaded', () => {
        const btn = document.getElementById('btn-notificacoes');
        const painel = painelEl();
        if (!btn || !painel) return;

        btn.addEventListener('click', () => (painelAberto() ? fechar(false) : abrir()));
        painel.addEventListener('click', (e) => {
            const ir = e.target.closest('[data-notif-ir]');
            if (ir) {
                fechar(false);
                window.UI?.switchView(ir.dataset.notifIr);
            }
            if (e.target.closest('[data-notif-atualizar]')) atualizar();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && painelAberto()) { e.stopPropagation(); fechar(true); }
        });
        document.addEventListener('mousedown', (e) => {
            if (painelAberto() && !e.target.closest('#notif')) fechar(false);
        });
        document.addEventListener('viewChanged', () => fechar(false));

        atualizar();
        setInterval(() => { if (!document.hidden) atualizar(); }, INTERVALO_MS);
    });

    window.Notificacoes = { avisosDoColaborador, avisosDoGestor, aplicar, atualizar };
})();
