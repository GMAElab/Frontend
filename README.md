# SGCI LEQM Hub · Frontend (Bancada 2.0)

> Portal do **Sistema de Gestão do Conhecimento e Informação** do laboratório **LEQM**, construído em **React + TypeScript + Vite + Tailwind CSS v4 + Radix UI + TanStack Query** sobre o Design System **Bancada 2.0**.

* **Portal:** https://sgci-hub.vercel.app
* **API:** [GMAElab/API](https://github.com/GMAElab/API) · documentação em https://api-hzrz.onrender.com/docs

---

## Stack e Arquitetura

- **React 19 + TypeScript + Vite 6** com *code-splitting* automático por módulo (`React.lazy`).
- **Design System Bancada 2.0** (`src/styles/bancada.css` + `src/components/ui/`):
  - Chão mineral (`#F1F2EF`), folha branca (`#FFFFFF`), grafite (`#111412`), sinal laranja (`#E8590C`) e tipografia `Geist` / `Geist Mono`.
  - Tema **Claro e Escuro** (100% WCAG AA, sem cores hardcoded).
  - **Modo Bancada 2.0** em `rem`, escalando uniformemente todos os módulos com alvos de toque ≥ 44×44px para uso com luvas e tablets.
  - **Responsividade Lab-First**: `AdaptiveTable` (tabela no desktop → cards estruturados no mobile), Slide-Over Drawers em vez de modais empilhados e Agenda em visão Dia/Lista automática no celular.
- **Proxy Same-Origin (`/api`)**: `vite.config.ts` (dev) e `vercel.json` (produção) encaminham `/api/*` para a API FastAPI no Render, eliminando bloqueios de cookies de terceiros no Safari, Brave e guia anônima.
- **Deep-Linking Real**: rotas semânticas (`/tarefas/:id`, `/equipamentos/:id`, `/agenda/:equipmentId`, `/insumos/:id`, `/pops/:codigo`, `/processos/:id`, `/licoes/:id`, `/admin/:modulo`) com redirecionamento retrocompatível para links antigos (`verificar-email.html`, `dashboard.html`).

---

## Como rodar localmente

```bash
npm install
npm run dev
```

O portal abre em `http://localhost:5500` com proxy `/api` automático para a API configurada em `VITE_API_TARGET` (padrão: `https://api-hzrz.onrender.com`).

### Scripts úteis

```bash
npm run typecheck   # Verificação estrita TypeScript (tsc --noEmit)
npm run build       # Typecheck + build otimizado de produção em dist/
npm run preview     # Preview local do build de produção
```

---

## Estrutura do projeto

```text
Frontend/
├── index.html                 # Entrada Vite + bootstrap anti-FOUC (tema/densidade)
├── vercel.json                # Proxy /api, fallback SPA e headers CSP
├── vite.config.ts             # Vite + Tailwind v4 + proxy /api + manualChunks
├── public/favicon.svg
└── src/
    ├── styles/bancada.css     # Tokens Bancada 2.0 (Claro, Escuro e Modo Bancada)
    ├── types/api.ts           # Contratos TypeScript da API FastAPI
    ├── lib/
    │   ├── api.ts             # Cliente HTTP same-origin (/api, CSRF, 401 reauth, step-up)
    │   ├── cn.ts              # Utilitário Tailwind merge
    │   └── format.ts          # Datas, YouTube, compressão de imagens e erros legíveis
    ├── hooks/useDraft.ts      # Auto-save de rascunho com limpeza no logout
    ├── contexts/
    │   ├── ThemeContext.tsx   # Tema claro/escuro + Modo Bancada
    │   └── AuthContext.tsx    # Sessão, 2FA, troca obrigatória, reauth e step-up
    ├── components/
    │   ├── ui/                # Button, Badge, Input, Modal, Drawer, Tabs, Combobox, AdaptiveTable, Toast, Confirm
    │   └── layout/            # AppShell, CommandPalette (Ctrl+K), NotificationBell
    └── pages/
        ├── AuthPages.tsx      # Login, 2FA, Convidado OTP, Recuperação, Registro e Verificação
        ├── HomePage.tsx       # Painel acionável (todos perfis) + agenda unificada
        ├── TarefasPage.tsx    # Lista/Quadro + filtros + Drawer com comentários/mídia
        ├── EquipamentosPage.tsx # Inventário + filtro de status + Dossiê em Drawer
        ├── AgendaPage.tsx     # Calendário semanal (desktop) + modo Dia (mobile) + bloqueios
        ├── InsumosPage.tsx    # Tabela enxuta + Drawer GHS/Lotes + Wizard 4 etapas + relatórios
        ├── PopsPage.tsx       # Editor 3 abas + IA PDF + leitor editorial + .docx
        ├── ProcessosPage.tsx  # Catálogo nativo (sem iframe) + CRUD + execução guiada + SVG
        ├── PtaPage.tsx        # Split-view pesquisador + coordenação modular + síntese IA
        ├── LicoesPage.tsx     # Feed escaneável + detalhe + 3 etapas + exportação Bancada
        ├── ArtigosPage.tsx    # Busca Scopus/OpenAlex preservada + lista salva + DOI
        ├── RSpacePage.tsx     # RSpace ELN humanizado (4 abas + Comboboxes + multi-campo)
        └── AdminPage.tsx      # Rail persistente + usuários + auditoria com diff visual
```
