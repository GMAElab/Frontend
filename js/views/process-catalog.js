(function () {
    const abrirFormularioLegado = window.openProcessModal;
    let abrirNovoAoCarregar = false;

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
            const catalogo = frame.contentWindow.LEQM;
            if (catalogo && abrirNovoAoCarregar) {
                abrirNovoAoCarregar = false;
                catalogo.openNewProcess();
            }
        });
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
