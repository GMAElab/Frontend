# SGCI LEQM Hub · Frontend

> Portal do **Sistema de Gestão do Conhecimento e Informação** do laboratório **LEQM**. Reúne em um só lugar os equipamentos e a agenda de uso, os insumos químicos com conformidade às normas, os processos de P&D, os POPs, o planejamento mensal, as tarefas da equipe, a busca de artigos e a integração com o caderno eletrônico RSpace.

* **Portal:** https://sgci-hub.vercel.app
* **API (outro repositório):** [GMAElab/API](https://github.com/GMAElab/API) · documentação das rotas em https://api-hzrz.onrender.com/docs

---

## Sumário

1. [Visão geral](#visão-geral)
2. [Módulos e funcionalidades](#módulos-e-funcionalidades)
3. [Perfis de acesso](#perfis-de-acesso)
4. [Segurança](#segurança)
5. [Experiência de uso e acessibilidade](#experiência-de-uso-e-acessibilidade)
6. [Rotinas automáticas](#rotinas-automáticas)
7. [Tecnologias](#tecnologias)
8. [Como rodar no seu computador](#como-rodar-no-seu-computador)
9. [Deploy](#deploy)
10. [Estrutura do projeto](#estrutura-do-projeto)

---

## Visão geral

| Grupo do menu | Tela | Para que serve |
| --- | --- | --- |
| — | **Início** | Painel do gestor ou do colaborador, com o que precisa de atenção |
| Trabalho | **Tarefas** | Atribuir, acompanhar, revisar e arquivar tarefas da equipe |
| Trabalho | **Planejamento mensal** | Relato mensal por tópico (PTA), aprovação e síntese por IA |
| Trabalho | **Processos de P&D** | Catálogo de processos e rotas laboratoriais, integrado aos cadastros da API |
| Pesquisa | **Lições aprendidas** | Registro compartilhado de aprendizados, recomendações e contexto de processos/equipamentos |
| Laboratório | **Equipamentos** | Inventário de ativos e **agenda de uso** (calendário) |
| Laboratório | **Insumos** | Reagentes, EPIs e vidrarias por lote, com GHS, FDS, NR-20 e produtos controlados |
| Laboratório | **POPs** | Procedimentos com controle de revisões, Word e geração por IA |
| Pesquisa | **Artigos** | Busca científica (Scopus + OpenAlex) e lista pessoal |
| Pesquisa | **RSpace ELN** *(Beta)* | Caderno eletrônico e inventário de amostras do RSpace |
| — | **Administração** | Usuários, pedidos de cadastro, auditoria e lembretes |

---

## Módulos e funcionalidades

### Acesso e conta
* **Cadastro com aprovação:** o pedido feito em `registro.html` entra em uma fila; a conta só é criada quando um administrador aprova e o usuário confirma o e-mail por um link válido por 48 horas (`verificar-email.html`). O link pode ser reenviado.
* **Login com 2FA opcional:** verificação em 2 etapas por aplicativo autenticador (TOTP), com 5 códigos de backup de uso único.
* **Recuperação de senha sem administrador:** quem tem 2FA ativo redefine a senha sozinho com o código do aplicativo ou um código de backup.
* **Troca obrigatória de senha:** após uma redefinição feita pelo administrador, o próximo login exige uma senha nova.
* **Acesso como convidado:** pesquisadores externos entram pela aba **Convidado** do login, informando nome e e-mail e confirmando um código de 6 dígitos enviado por e-mail. O convidado vê apenas **Equipamentos e Agendamentos**; nenhuma outra tela ou rota fica disponível para ele.

### Tela inicial
* **Painel do gestor** (técnicos, coordenadores e administradores): tarefas atrasadas e aguardando revisão, carga e desempenho de cada pessoa e quem ainda não enviou o relato do mês.
* **Painel do colaborador:** as próprias tarefas em aberto e o aviso de relato pendente.
* **Sino de notificações** na barra superior e bloco **"Precisa de você"**, alimentados pelo resumo do painel. Os itens do menu mostram contadores do que está pendente.

### Equipamentos
* **Cadastro de ativos** com especificações técnicas, links para manuais, anexos e vídeo de treinamento do YouTube embutido.
* **Vínculos:** o detalhe do equipamento lista os POPs e os processos ligados a ele.
* **Busca e paginação no servidor**, 20 itens por página.
* **Aviso de duplicidade:** ao cadastrar, o sistema mostra registros com nome parecido.

### Processos de P&D
* **Catálogo e execução guiada** integrados aos processos e equipamentos já cadastrados na API; o catálogo não mantém uma cópia local desses registros. Os dados existentes de Planejamento, Execução, Resultados/Anexos, parâmetros, indicadores e lições aprendidas permanecem no processo.
* **Protocolos e linhas de pesquisa** são salvos no mesmo registro do processo e na API de linhas de pesquisa. Equipamentos do processo e das etapas são vinculados pelos IDs reais do inventário.
* **Execuções** mantêm um retrato do protocolo usado, para preservar o histórico mesmo quando o protocolo é alterado.
* **Linha do tempo** continua integrada aos documentos vinculados do RSpace.

### Agendamento de equipamentos
* **Calendário semanal e mensal**, com reservas de um dia ou de vários dias seguidos e linha do "agora".
* **Regras do laboratório aplicadas na API:** expediente de segunda a quinta das 9h às 17h e sexta das 8h às 12h (horário de Brasília); duração mínima de 30 minutos e máxima de 30 dias; equipamentos inativos, em manutenção ou quebrados não aceitam reserva.
* **Sem reserva sobreposta:** o banco impede dois agendamentos confirmados no mesmo equipamento e horário (restrição de exclusão GiST no PostgreSQL, com trava de linha como reserva).
* **Bloqueios de calendário:** os gestores bloqueiam datas (feriados, manutenção) para um equipamento ou para todos, em lote, e removem bloqueios em lote.
* **Minhas reservas:** cada pessoa, membro ou convidado, remarca e cancela as próprias reservas.
* **Relato de uso:** ao terminar, o usuário registra atividades, resultado, observações e a condição do equipamento (normal, atenção ou problema).
* **E-mails aos gestores** a cada reserva, remarcação, cancelamento e relato de uso.

### Insumos
Controle de reagentes, EPIs, vidrarias e utilidades, adequado às normas **NR-26 / NBR 14725:2023, NR-06, NR-20** e à **Portaria MJSP 204/2022** (Polícia Federal).

* **Produto × lote:** cada produto tem lotes próprios com saldo, validade, local e certificado. As saídas consomem primeiro o lote que vence antes; a validade após aberto também é considerada.
* **Movimentações:** entrada, saída, descarte (com destino do resíduo) e reporte de problema (acabou, embalagem danificada, vencido, saldo não confere), com histórico completo de quem fez e quando.
* **Locais de armazenagem** cadastrados pelos gestores, com o volume de inflamáveis guardado em cada um.
* **GHS e FDS:** pictogramas, palavra de advertência, frases H e P (com sugestão automática a partir das frases H), validação do número CAS, revisão e data da FDS e conferência de português e NBR 14725. A FDS e os certificados ficam em um bucket **privado** do Supabase e só abrem por link assinado e temporário.
* **EPIs (NR-06):** número e validade do CA, tipo de proteção e tamanho.
* **NR-20 e armazenagem:** ponto de fulgor, enquadramento de inflamáveis, grupos de compatibilidade química, temperatura, proteção contra luz e umidade, atmosfera inerte.
* **Avisos com justificativa:** incompatibilidade química, excesso de inflamáveis no local ou teste de peróxido vencido geram aviso; para seguir, a pessoa justifica e os gestores recebem um e-mail.
* **Formadores de peróxido:** intervalo de teste por produto e data do último teste por lote.
* **Produtos controlados:** reconhecimento automático pelo nome dos itens das listas I a VII da Polícia Federal (com tabela de sinônimos mantida pelos gestores), além de marcação de controle pela Anvisa (listas A1 a F4) e pelo Exército. **Produto controlado não tem saída registrada até ser revisado.**
* **Revisão técnica pelos gestores:** o usuário comum faz o cadastro mínimo; os campos técnicos e a revisão são dos gestores, que recebem um e-mail por evento (com prioridade para possíveis controlados) e usam o filtro "Pendentes de revisão".
* **Estoque mínimo:** ao chegar no mínimo, os gestores recebem um aviso (que só volta a disparar depois de uma reposição).
* **Rótulo de frasco fracionado** para impressão, com identificação, pictogramas, palavra de advertência e frases de perigo.
* **Importação e exportação:** importação de planilha (`.xlsx` ou `.csv`) com modelo para baixar e **prévia antes de gravar**; exportação do estoque em Excel.
* **Relatórios para conformidade:** inventário de produtos químicos para o PGR, inventário NR-20 de inflamáveis e movimentação mensal de controlados (base para o SIPROQUIM).

### POPs
* **Criação e edição** com código próprio, anexos e equipamento vinculado.
* **Controle de revisões:** alterar o conteúdo exige descrever a mudança e escolher revisão menor (1.0 → 1.1) ou maior (1.0 → 2.0); as versões anteriores ficam no histórico e podem ser reabertas.
* **Exportação em Word** (`.docx`) no modelo oficial do laboratório.
* **Geração por IA:** envio do manual do equipamento em PDF (até 15 MB) para o Google Gemini gerar um rascunho do POP.

### Planejamento mensal (PTA)
* **Tópicos do ano** com membros e meses de vigência, definidos pela coordenação.
* **Relato mensal por tópico** com percentual de avanço; salvar um ou vários tópicos de uma vez, como rascunho ou para aprovação. Cada relato guarda o histórico de versões e aceita notas.
* **Aprovação pela coordenação:** aprovar, devolver com comentário, aprovar em lote e desfazer uma avaliação.
* **Cobrança de relatos:** um clique envia e-mail a quem ainda não relatou (no máximo um por pessoa por dia).
* **Síntese por IA** dos relatos aprovados de cada tópico, editável antes de salvar.
* **Visão do ano** e **PTA unificado da equipe**.
* **Exportação e importação de histórico** em Excel, no mesmo formato.
* **Importar do RSpace** os experimentos do mês para o relato.

### Tarefas
* **Atribuição** por técnicos, coordenadores e administradores, com prazo, prioridade, responsáveis, tags e processo de P&D vinculado.
* **Acompanhamento:** progresso, comentários com foto ou vídeo curto (até 30 MB), envio para revisão, devolução, conclusão e reabertura.
* **Conclusão com registro:** resultado, desfecho (atingido, parcial, não atingido, inconclusivo) e lições aprendidas.
* **Acervo:** as tarefas concluídas ficam disponíveis para todos, com filtro por desfecho e por tag.
* **E-mails** de atribuição, revisão e devolução.

### Lições aprendidas
* **Registro rápido e compartilhado** de observações quase diárias, com contexto, aprendizado, recomendação, categoria, data e palavras-chave.
* **Busca e filtro por assunto**, com vínculo opcional a um processo de P&D ou equipamento.
* **Autoria e histórico preservados:** cada pessoa edita e arquiva as próprias lições; coordenação e administração podem moderar e restaurar registros arquivados.
* **Evidências opcionais:** até 8 imagens, vídeos ou arquivos por lição, visualizados em uma janela de detalhes. As exportações para impressão/PDF, PNG ou JPG incluem as imagens; vídeos e outros arquivos aparecem identificados pelo nome e podem ser baixados na janela de detalhes.

### Artigos
* **Busca científica unificada** nas bases **Scopus** e **OpenAlex**, com remoção de duplicados por DOI e título, filtro por ano e ordenação. Busca direta por DOI.
* **Lista pessoal** de artigos salvos.

### RSpace ELN & Inventory *(Beta)*
* **Credenciais:** status da conexão, teste ao vivo e API Key pessoal **cifrada** no banco (ou a chave institucional do servidor). O administrador pode configurar ou remover a chave de um usuário.
* **Documentos (ELN):** busca simples e avançada (`AND`/`OR`), leitura com HTML sanitizado, criação (em branco ou a partir de formulário), edição e exclusão.
* **Integração com o SGCI:** enviar um Processo de P&D ou um POP para o RSpace como documento estruturado; vincular um documento à linha do tempo de um processo; importar experimentos do mês no PTA.
* **Pastas e cadernos:** navegação pela árvore do Workspace, criação e exclusão de pastas (`FOLDER`) e cadernos (`NOTEBOOK`).
* **Galeria:** listagem, upload validado, download e anexação a campos de documentos.
* **Formulários:** consulta, criação, publicação e despublicação.
* **Inventário:** amostras, subamostras, recipientes, modelos de amostra e busca por código de barras.
* **Grupos e compartilhamento** com permissão `READ` ou `EDIT`.
* **Auditoria, exportação e Word:** trilha de atividade do RSpace, exportação em lote (HTML/XML/PDF) com progresso em tempo real e importação de `.docx`.

### Administração *(só administradores)*
* **Pedidos de cadastro:** aprovar ou rejeitar.
* **Usuários:** mudar o tipo de usuário, redefinir senha ou 2FA e remover contas. Remover desativa a conta: o acesso é bloqueado e o histórico da pessoa é mantido. As ações sensíveis pedem a senha do administrador de novo.
* **Histórico (auditoria):** consulta de todas as criações, alterações e exclusões registradas pelo sistema.
* **Lembretes:** disparo manual da rotina de lembretes por e-mail.

---

## Perfis de acesso

As permissões são conferidas **na API**, em cada rota; o frontend só esconde o que a pessoa não pode usar.

| Perfil | O que pode fazer |
| --- | --- |
| **Convidado** | Ver equipamentos, agendar, remarcar e cancelar as próprias reservas e registrar o relato de uso. Sessão de 4 horas. |
| **Pesquisador** | Usar as telas do dia a dia, preencher o planejamento mensal, atualizar as tarefas que recebeu e fazer o cadastro mínimo e as movimentações de insumos. |
| **Técnico** | Também cria e atribui tarefas, vê as tarefas de toda a equipe, bloqueia datas no calendário e preenche e revisa os dados técnicos de insumos. |
| **Coordenador** | Também aprova ou devolve relatos do planejamento mensal, gera sínteses e cobra relatos pendentes. |
| **Administrador** | Tudo. É o único que apaga registros e gerencia usuários. |

---

## Segurança

### Autenticação e sessão
* **Sessão em cookie `HttpOnly`, `Secure` e `SameSite=None`:** o token JWT (HS256) nunca fica acessível ao JavaScript, o que protege a sessão contra roubo por XSS. Duração de 8 horas para membros e 4 horas para convidados.
* **Proteção CSRF:** cada login gera um token aleatório gravado dentro do JWT; toda requisição que altera dados precisa enviar o mesmo valor no header `X-CSRF-Token` (tratado em `js/api.js`). Sem ele, a API responde 403.
* **Senhas com bcrypt** e política mínima: 8 caracteres, com maiúscula, minúscula, número e símbolo.
* **2FA por TOTP:** o segredo é **cifrado em repouso** no banco (Fernet), o mesmo código não pode ser reutilizado dentro da janela de validade (anti-replay) e os códigos de backup ficam guardados como hash e valem uma vez só.
* **Token intermediário no login com 2FA:** a senha correta gera apenas um token de pré-autenticação, que não dá acesso a nenhuma rota.
* **Reautenticação do administrador (step-up):** aprovar cadastro e redefinir senha ou 2FA de alguém exigem confirmar a senha de novo; o token dessa confirmação é de uso único e curta duração.
* **Contas bloqueadas por padrão:** cadastro só vira conta após aprovação do administrador e confirmação do e-mail; contas desativadas não entram.
* **Convidados por código de e-mail (OTP):** código de 6 dígitos guardado como hash, válido por 10 minutos e uma única vez, com intervalo de 60 segundos entre pedidos e no máximo 5 tentativas. E-mails de membros não podem entrar como convidado. O token de convidado tem escopo restrito e é recusado em qualquer rota fora de equipamentos e agendamentos.

### Proteção da API
* **Controle de acesso por perfil** em cada rota (`check_roles`), com o administrador acima de todos.
* **Limite de requisições (rate limit)** por IP no login, no 2FA, na recuperação de senha, no cadastro, nos códigos de convidado e em todas as rotas do RSpace.
* **CORS restrito** aos endereços do portal autorizados.
* **Headers de segurança** em todas as respostas: `Content-Security-Policy`, `Strict-Transport-Security` (HSTS), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` e `Permissions-Policy` (câmera, microfone e localização desligados).
* **Erros sem vazamento:** falhas inesperadas voltam como uma mensagem genérica, sem detalhes internos.
* **Validação de entrada** com Pydantic em todas as rotas, com limpeza de tags HTML nos campos de texto e listas fechadas de valores (perfis, status, categorias, unidades).
* **Comparação em tempo constante** do token da rotina automática de lembretes.

### Arquivos
* **Lista de extensões permitidas** por tipo de envio e **validação do conteúdo real (magic bytes)**: um executável renomeado para `.pdf` é recusado.
* **Bloqueio de executáveis** (Windows, Linux e macOS) e de XML com `DOCTYPE`/`ENTITY` (proteção contra XXE).
* **Leitura em blocos com limite de tamanho** (imagens 10 MB, documentos 15 MB, vídeos 30 MB, planilhas 10 MB), que interrompe o envio antes de esgotar a memória do servidor.
* **Nome de arquivo saneado** contra *path traversal* (`../`).
* **Documentos sensíveis em bucket privado** (FDS e certificados de insumos), abertos apenas por link assinado e temporário para quem está logado.

### Integração RSpace
* **API Key pessoal cifrada** com chave derivada por PBKDF2-HMAC-SHA256 (200.000 iterações) e MultiFernet, que permite trocar a chave de cifragem sem perder as já salvas. Chaves em texto puro são recusadas.
* **Proteção contra SSRF e DNS rebinding:** só hosts autorizados são aceitos, e endereços que resolvem para IPs privados ou internos são bloqueados.
* **HTML do RSpace sanitizado** antes de ser exibido ou enviado, contra XSS.

### Frontend
* **Content-Security-Policy na Vercel** (`vercel.json`): scripts, estilos, fontes e conexões só das origens necessárias; `object-src 'none'`, `frame-ancestors 'self'`, `form-action 'self'` e iframes locais e do YouTube.
* **Headers da Vercel:** `X-Frame-Options: SAMEORIGIN` e `frame-ancestors 'self'` permitem apenas a incorporação pelo próprio portal, usada pelo catálogo de processos; `nosniff`, `Referrer-Policy` e `Permissions-Policy` permanecem ativos.
* **Dados do usuário escapados** antes de entrar na tela (uso de `textContent` e funções de escape), contra XSS.
* **Rascunhos separados por pessoa** no navegador e apagados após o envio bem-sucedido.

### Auditoria, dados e monitoramento
* **Trilha de auditoria** (`audit_logs`): criações, alterações, exclusões, aprovações e cobranças, com autor e dados antes e depois.
* **Backup diário do banco**, comprimido e **cifrado com AES-256** antes de ser guardado.
* **Varredura automática de vulnerabilidades** a cada push e todo domingo: Bandit (análise estática do Python), Semgrep (`p/security-audit`) e OWASP ZAP (teste dinâmico da API).
* **Segredos fora do código:** chaves e senhas ficam nas variáveis de ambiente do servidor.
* **Monitoramento de saúde:** a rota `/health` confere a API e o banco; a Better Stack avisa quando algum dos dois cai.

---

## Experiência de uso e acessibilidade

* **Paleta de comandos:** `Ctrl/⌘ + K` busca uma tela ou cria um registro.
* **Atalhos:** `/` foca a busca da lista; `G` seguido de uma letra navega: `G I` início, `G T` tarefas, `G M` planejamento, `G P` processos, `G E` equipamentos, `G N` insumos, `G O` POPs, `G A` artigos, `G R` RSpace, `G D` administração.
* **Endereço por tela** (`#tarefas`): recarregar a página não volta ao início.
* **Proteção contra perda de dados** (`js/salvaguardas.js`):
  * fechar um modal com `Esc` ou trocar de tela com texto não salvo pede confirmação;
  * formulários longos guardam rascunho no navegador por 7 dias e oferecem restaurar ao reabrir;
  * o botão de envio fica travado (`aria-busy`) até a resposta chegar, evitando registros duplicados;
  * erros aparecem ao lado do campo inválido e mensagens técnicas da API são traduzidas.
* **Acessibilidade:** modais anunciados como diálogo, com foco no primeiro campo e retorno ao ponto de origem; linhas clicáveis funcionam com Tab + Enter; contraste mínimo de 4,5:1 nos dois temas.
* **Modo bancada:** amplia letras e botões para tablet, uso com luvas ou leitura a distância.
* **Tema claro e escuro**, guardado no navegador (`sgci-theme-v3`).

---

## Rotinas automáticas

Rodam no Github Actions do repositório da API:

| Rotina | Quando | O que faz |
| --- | --- | --- |
| **Lembretes** | Todo dia, 08h (Brasília) | E-mail para tarefas atrasadas ou vencendo em 48h, relato mensal pendente (a partir do dia 25) e, às segundas, resumo semanal ao gestor. No máximo um e-mail de cada tipo por pessoa por dia. |
| **Backup** | Todo dia, 00h (Brasília) | `pg_dump` do banco, comprimido e cifrado, guardado por 14 dias. |
| **Segurança** | A cada push e aos domingos | Bandit, Semgrep e OWASP ZAP. |

---

## Tecnologias

**Frontend** (este repositório): HTML, CSS e JavaScript puros, sem dependências, sem instalação e sem etapa de build.

* **SPA (Single Page Application):** troca de telas sem recarregar a página, via `UI.switchView`.
* **JavaScript moderno:** `async/await`, módulos no escopo global (`window`) e comunicação por `CustomEvents`.
* **Design system "Bancada":** tokens em `tokens.css` (cores, bordas, raios, sombras), tipografia Geist e Geist Mono, espaçamento em escala de 4 px. Folha branca sobre chão cinza, sem cards. Cor só quando significa algo: grafite para ação e seleção, laranja para atenção e foco, verde = concluído, azul = em andamento, vermelho = atraso ou erro, roxo = em revisão. Regras completas em `.claude/skills/design-system-enforcer/SKILL.md`.

**API** ([GMAElab/API](https://github.com/GMAElab/API)): FastAPI (Python 3.11), PostgreSQL no Supabase com SQLAlchemy, Supabase Storage, JWT, bcrypt, pyotp, cryptography, slowapi, Google Gemini, Scopus e OpenAlex, python-docx e openpyxl.

**Hospedagem:** Vercel (frontend), Render (API), Supabase (banco e arquivos), Better Stack (monitoramento).

---

## Como rodar no seu computador

```bash
git clone https://github.com/GMAElab/Frontend.git
```

Abra a pasta no VS Code, clique com o botão direito em `index.html` e escolha **Open with Live Server**. O portal abre em `http://127.0.0.1:5500`.

* Use a porta **5500** (padrão do Live Server). A API só aceita requisições de endereços autorizados, e essa porta já está na lista.
* Mesmo rodando localmente, o frontend conversa com a **API e o banco de produção**. O que for cadastrado ou apagado nos testes acontece nos dados reais.
* O endereço da API fica na primeira linha de `js/api.js` (`API_URL`) e também em `verificar-email.html`. Para usar uma API local, troque nesses 2 lugares e desfaça antes do commit.
* O login não funciona em guia anônima nem em navegadores que bloqueiam cookies de terceiros (Safari, Brave).
* Ao editar um CSS, aumente o número `?v=` do link desse arquivo nos HTML, para o navegador não usar a versão antiga em cache.

---

## Deploy

O frontend está hospedado na **Vercel**. Todo commit na branch `main` gera um novo deploy automaticamente, em poucos minutos. Não existe ambiente de teste separado: o que entra na `main` vai direto para o ar.

Se um deploy der problema, abra o projeto na Vercel, vá em **Deployments** e promova um deploy anterior para produção.

Os headers de segurança e a política de conteúdo (CSP) do portal ficam em `vercel.json`. Se o portal passar a carregar algo de um domínio novo (fonte, script, API), inclua esse domínio na CSP, senão o navegador bloqueia.

---

## Estrutura do projeto

```text
/
├── index.html            # Login, 2FA, recuperação de senha e acesso de convidado
├── registro.html         # Pedido de cadastro
├── verificar-email.html  # Confirmação de e-mail
├── dashboard.html        # Estrutura principal (menu, barra superior e modais)
├── tokens.css            # Tokens do design system (cores, bordas, raios, sombras)
├── vercel.json           # Headers de segurança, CSP e redirecionamento /api
├── css/
│   ├── global.css        # Resets e tipografia
│   ├── layout.css        # Menu lateral, folha de conteúdo, barra superior e login
│   ├── components.css    # Modais, tabelas, botões, formulários e estados
│   ├── calendario.css    # Calendário de agendamentos
│   ├── insumos.css       # Tela de insumos e rótulo de frasco
│   └── pta.css           # Planejamento mensal
└── js/
    ├── api.js            # Comunicação com a API (cookie, CSRF, erros)
    ├── auth.js           # Login, 2FA, recuperação de senha e convidado
    ├── register.js       # Pedido de cadastro
    ├── ui.js             # Roteador de telas, DOM e avisos (toasts)
    ├── shell.js          # Tema, modo bancada, paleta de comandos, atalhos e contadores do menu
    ├── notificacoes.js   # Sino e bloco "Precisa de você"
    ├── salvaguardas.js   # Rascunhos, envio duplicado, foco dos modais e validação
    ├── listagem.js       # Tabela com busca, filtros e paginação
    ├── vinculos.js       # Opções de equipamentos e pessoas para filtros e formulários
    ├── dashboard.js      # Inicialização e regras por perfil (incluindo convidado)
    └── views/
        ├── inicio.js       # Painel do gestor e do colaborador
        ├── equipments.js   # Inventário de equipamentos
        ├── agendamentos.js # Calendário, reservas, bloqueios e relato de uso
        ├── insumos.js      # Insumos, lotes, GHS/FDS, controlados, relatórios e rótulo
        ├── processes.js    # Processos de P&D
        ├── pops.js         # POPs, revisões, Word e IA
        ├── pta.js          # Planejamento mensal
        ├── tarefas.js      # Tarefas e acervo
        ├── articles.js     # Busca e lista de artigos
        ├── rspace.js       # RSpace ELN & Inventory
        └── admin.js        # Usuários, cadastros, auditoria e lembretes
```
