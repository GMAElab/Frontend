(function () {
    const abrirFormularioLegado = window.openProcessModal;
    let abrirNovoAoCarregar = false;

    function ajustarAlturaDoCatalogo() {
        const frame = document.getElementById('process-catalog-frame');
        const conteudo = document.getElementById('dynamic-content');
        if (!frame || !conteudo) return;

        const viewportVisual = window.visualViewport;
        const alturaViewport = viewportVisual?.height || document.documentElement.clientHeight;
        const deslocamentoViewport = viewportVisual?.offsetTop || 0;
        const paddingInferior = Number.parseFloat(window.getComputedStyle(conteudo).paddingBottom) || 0;
        const topoFrame = frame.getBoundingClientRect().top;
        frame.style.height = `${Math.max(0, alturaViewport + deslocamentoViewport - topoFrame - paddingInferior)}px`;
    }

    window.addEventListener('resize', ajustarAlturaDoCatalogo, { passive: true });
    window.visualViewport?.addEventListener('resize', ajustarAlturaDoCatalogo, { passive: true });

    function renderizarCatalogo() {
        const conteudo = document.getElementById('dynamic-content');
        if (!conteudo) return;

        conteudo.innerHTML = `
            <iframe
                id="process-catalog-frame"
                class="process-catalog-frame"
                src="process-catalog.html"
                title="Catálogo de processos e rotas laboratoriais"
                loading="eager"
            ></iframe>`;

        const frame = document.getElementById('process-catalog-frame');
        frame.addEventListener('load', () => {
            ajustarAlturaDoCatalogo();
            const catalogo = frame.contentWindow.LEQM;
            if (catalogo && abrirNovoAoCarregar) {
                abrirNovoAoCarregar = false;
                catalogo.openNewProcess();
            }
        });
        requestAnimationFrame(ajustarAlturaDoCatalogo);
    }

    document.addEventListener('viewChanged', event => {
        if (event.detail.view === 'processes') renderizarCatalogo();
    });

    window.openProcessModal = function (id = null) {
        if (id !== null && typeof abrirFormularioLegado === 'function') {
            return abrirFormularioLegado(id);
        }

        const frame = document.getElementById('process-catalog-frame');
        if (frame && frame.contentWindow.LEQM) {
            return frame.contentWindow.LEQM.openNewProcess();
        }

        abrirNovoAoCarregar = true;
        if (!frame) return window.UI.switchView('processes');
        return null;
    };
})();
