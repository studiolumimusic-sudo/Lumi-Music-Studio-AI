# Lumi Music Studio AI — instalação e prontidão de lançamento

**Revisão:** 2026-12-19  
**Branch principal:** `main` — revisão após PRs #58 e #59  
**PR #57:** integrado no commit `500b632f36a0a1b5e3d4326c18550c561310c6a6`.

## Distribuição e instalação

O formato previsto é uma Progressive Web App (PWA), responsiva para iPhone, Android e computador. A PWA pode ser instalada sem App Store/Play Store, mas exige um endereço HTTPS estável. Não existe um IPA nativo assinado nesta entrega.

No iPhone, depois da publicação HTTPS: abrir no Safari → Partilhar → Adicionar à Tela de Início → Adicionar. Em Android e desktop, usar a opção de instalação do navegador compatível.

## Estado já implementado

- Interface responsiva com safe areas, navegação móvel, foco visível, alvos de toque e suporte a `prefers-reduced-motion`.
- Manifesto PWA, ícones, metadados Apple e Service Worker com cache restrito a assets estáticos same-origin; chamadas API e mídia cross-origin não são armazenadas.
- Autenticação Owner por sessão opaca persistida por hash, revogável, com expiração e versão.
- Isolamento de contas na biblioteca cloud, backups e operações de dados.
- Rate limiting fail-closed e limites de tamanho/métodos nas rotas cloud.
- Geração musical Owner implementada no backend: exige consentimento explícito do custo do fornecedor por pedido, reserva persistente de idempotência em D1 e proteção contra pedidos duplicados.
- Contas de cliente ainda não podem gerar música; a geração disponível nesta fase é restrita ao proprietário.

## Produção — verificação em 2026-12-19

- D1 `lumi-music-cloud`: migrações `0002_lumi_accounts_and_billing`, `0003_owner_session_auth_version` e `0004_owner_generation_requests` aplicadas e verificadas.
- A coluna `auth_version`, a tabela `lumi_owner_generation_requests` e o índice por conta/data foram confirmados no schema.
- Worker `lumi-music-api`: versão 28 implantada a 100%.
- Worker `lumi-music-cloud-api`: versão 11 implantada a 100%.
- Os bindings produtivos existentes, incluindo D1, rate limiter, service binding e secrets, foram preservados durante a publicação.
- GitHub Actions run #253: sintaxe, testes automatizados e smoke test dos limites de segurança em produção concluídos com sucesso.
- GitHub Actions run #255: sintaxe e testes automatizados concluídos com sucesso para a entrada Owner e atualização do cache PWA.
- GitHub Actions run #258: validação documental concluída com sucesso.
- Nenhuma geração real, consulta de saldo do fornecedor, chamada paga ou consumo de créditos foi executado.

## Etapas ainda necessárias antes de entregar o aplicativo instalado

- O workflow GitHub Pages (run #94) concluiu build e deploy do frontend. A página estática é servida pelo GitHub Pages; o formulário de acesso limita a entrada na interface e a API exige sessão autenticada. Isto não torna os ficheiros HTML/JavaScript privados: o código estático continua publicamente acessível.
- A origem CORS atualmente configurada é `https://studiolumimusic-sudo.github.io`; confirmar a URL final e o caminho-base do projeto no Safari e validar as chamadas frontend → API e frontend → Cloud Worker.
- Fazer smoke test autenticado do catálogo e do fluxo de criação sem enviar uma geração real; o teste de geração com o fornecedor só poderá ocorrer com consentimento específico para o custo.
- Testar instalação, abertura standalone, atualização, orientação, teclado, safe areas e comportamento offline num iPhone 11 real e num computador.
- Confirmar que a recuperação de sessão, logout, biblioteca, backup/restore e sincronização funcionam no dispositivo final.

## Limites mantidos

1. Cartões, pagamentos e integrações financeiras permanecem reservados.
2. Emissão e exportação final de documentos permanecem reservadas.
3. Consulta de saldo do fornecedor e operações pagas de stems/download/WAV continuam bloqueadas até validação própria de custo, idempotência e reconciliação.
4. Não publicar o repositório nem alterar a sua visibilidade sem uma decisão específica; o código-fonte continua no repositório GitHub atual.

## Critérios de aceitação restantes

- [x] Frontend publicado por GitHub Pages em HTTPS (build e deploy concluídos); a privacidade dos assets estáticos não é garantida.
- [ ] Se for exigida privacidade também para os ficheiros do frontend, migrar para uma origem com autenticação server-side antes de distribuir o endereço.
- [ ] CORS e caminho-base confirmados no dispositivo final.
- [ ] Testes autenticados de catálogo e sessão concluídos.
- [ ] Instalação e atualização verificadas no iPhone 11 e desktop.
- [ ] Revisão final de privacidade, licenças, direitos autorais, imagem/voz e termos dos fornecedores.
- [ ] Cartões/pagamentos e documentos finais ativados apenas nas respetivas etapas.

**Estado operacional:** backend de produção atualizado, migrações verificadas e frontend publicado por GitHub Pages. O acesso às operações continua protegido por sessão; os assets estáticos não são privados. A validação física da versão mais recente da interface no iPhone ainda precisa ser repetida pelo utilizador; o funcionamento em desktop permanece suportado.


## Reforço de acesso e Central de Direitos — trabalho em preparação

- A entrada do cliente passa a ser a opção visível principal; o formulário Owner fica recolhido numa secção própria e continua funcional para o proprietário.
- O backend principal passa a aceitar apenas os papéis explícitos `owner` e `customer`; qualquer papel inesperado falha fechado.
- O Cloud Worker valida também o papel devolvido pelo serviço central de autenticação antes de consultar a biblioteca.
- A biblioteca cloud mantém o isolamento por `owner_id`; os testes existentes verificam que cada conta só lê e altera os seus próprios registos.
- A Central de Direitos, Privacidade e Uso Responsável é disponibilizada na entrada e dentro do estúdio, com documentos de termos, direitos autorais/IA, privacidade, consentimento de voz/imagem e uso responsável, todos descarregáveis.
- Os textos legais são uma versão operacional inicial, não parecer jurídico. A revisão profissional e a confirmação dos dados formais do operador, prazos de conservação e fornecedores continuam obrigatórias antes da abertura comercial a clientes.
- O repositório e os assets estáticos continuam públicos; esta alteração não promete ocultar HTML/JavaScript nem muda a visibilidade do GitHub.


## Atualização após PRs #58 e #59 — 2026-12-19

- PR #58 integrado: entrada de cliente em primeiro plano, validação explícita de papéis no Worker principal e no Cloud Worker, Central de Direitos e testes de segurança.
- PR #59 integrado: formulário Owner oculto na entrada comum; abrir o Lumi com `?owner=1` para revelar o acesso do proprietário. A autenticação no backend continua obrigatória.
- Central pública de direitos disponível em `/legal/`, também ligada na tela de entrada e dentro do estúdio. Os cinco documentos estão disponíveis para leitura e download.
- Service Worker atualizado para cache `lumi-shell-v4`, para que a PWA descarte a versão anterior do shell.
- Workers de produção: API principal versão 28 e Cloud API versão 11, ambas implantadas a 100% com os bindings existentes preservados.
- CI run #253 passou com smoke test de produção; CI run #255 passou com sintaxe e testes automatizados para a alteração da entrada Owner e cache PWA.
- Consulta de leitura em D1: uma conta Owner ativa, zero clientes e zero sessões de clientes ativas.
- O utilizador confirmou o funcionamento da interface no iPhone. A navegação exata e a atualização do cache podem exigir recarregar a PWA após a publicação.

## Limites que permanecem

- O repositório e os ficheiros estáticos continuam públicos; não houve alteração de visibilidade nem migração para hospedagem estática privada.
- Os documentos legais são uma base operacional inicial e exigem revisão profissional antes da abertura comercial.
- Cartões, pagamentos, checkout, documentos administrativos e exportação final continuam fora do escopo desta entrega.
- Geração de música para clientes e operações pagas de stems/download/WAV continuam desativadas; não foram consumidos créditos nesta etapa.


## Consolidação da etapa principal — 2026-12-19

- A versão de produção documentada nesta revisão é a API principal v28 e a Cloud API v11, ambas implantadas a 100%; os bindings e secrets existentes foram preservados.
- A rota de consulta de créditos do fornecedor responde com bloqueio explícito (`423 COST_REVIEW_REQUIRED`) antes de qualquer chamada ao fornecedor.
- A rota de geração para clientes responde com bloqueio explícito (`423 CUSTOMER_GENERATION_PAUSED`); clientes não conseguem iniciar geração nesta fase.
- As operações de stems, download e WAV respondem com bloqueio explícito (`423 COST_REVIEW_REQUIRED`).
- A geração Owner permanece implementada, mas exige consentimento explícito de custo por pedido, chave de idempotência válida e reserva persistente em D1 antes de contactar o fornecedor.
- A validação CI mais recente no commit principal passou: verificação de sintaxe, testes automatizados e smoke test das fronteiras de segurança da API.
- Não foram executadas consultas de saldo, gerações pagas nem consumo de créditos nesta revisão.
- Permanecem fora desta fase: cartões, checkout, pagamentos, integrações financeiras, emissão/exportação administrativa, ativação da geração para clientes e operações pagas avançadas.
- Antes da abertura comercial, continuam obrigatórias a revisão jurídica dos textos, confirmação dos termos/licenças dos fornecedores e testes reais de instalação/atualização da versão publicada no dispositivo final.


## Atualização após PR #61 — geração de clientes com créditos Lumi

Esta secção substitui as afirmações anteriores deste documento que diziam que a geração de clientes e a leitura do saldo Lumi estavam desativadas.

- Clientes autenticados podem consultar exclusivamente o saldo interno Lumi da própria conta. Esta rota não consulta saldo do fornecedor.
- Clientes podem gerar música com créditos Lumi suficientes. O backend reserva os créditos de forma idempotente antes de chamar o motor, associa a tarefa à conta e mantém os mecanismos existentes de devolução/regularização em falhas.
- Saldo insuficiente impede a chamada ao fornecedor.
- Owner continua sem consulta automática do saldo do fornecedor; a geração Owner exige confirmação explícita do custo por pedido e reserva persistente de idempotência.
- As operações cobradas diretamente pelo fornecedor — stems, download e WAV avançado — continuam bloqueadas e ocultas na interface até revisão específica de custo, idempotência e reconciliação.
- Cartões, pagamentos, checkout, documentos administrativos e exportações finais permanecem fora desta etapa.
- Nenhuma geração real nem consulta de saldo do fornecedor foi executada durante a implementação e os testes automatizados usam respostas simuladas.

Importante para produção: a geração de clientes só funcionará para contas com convite, aprovação e créditos Lumi atribuídos pelo Owner. A existência da funcionalidade não significa que existam clientes ativos ou saldo atribuído neste momento. A primeira geração real deve ser feita apenas após confirmação consciente de que o fornecedor tem créditos suficientes e de que o custo por geração está aceite.
\n\n## Atualização após integração de stems — 2026-12-19\n\nEsta atualização substitui a secção anterior que mantinha stems bloqueados.\n\n- Separação básica de voz/instrumental está integrada pelo endpoint MusicAPI `/sonic/stems/basic`, com custo atual documentado de 30 créditos.\n- Separação avançada multi-faixas está integrada pelo endpoint `/sonic/stems/full`, com custo atual documentado de 75 créditos.\n- Clientes autenticados pagam os mesmos valores em créditos Lumi internos, reservados antes da chamada e associados à tarefa da própria conta. Saldo insuficiente impede a chamada. O polling usa a rota autenticada de tarefas; falhas confirmadas devolvem os créditos.\n- Owner precisa confirmar expressamente o custo em cada pedido; a chave de idempotência e a reserva persistente em D1 impedem repetição acidental.\n- Se a ligação ao fornecedor falhar sem confirmação do resultado, a reserva fica retida por segurança e a interface avisa para não repetir o pedido.\n- Downloads MP3/WAV e exportações finais do fornecedor continuam bloqueados para a etapa final.\n- Referências de custo verificadas: https://musicapi.ai/pricing e https://musicapi.ai/docs/guides/output-endpoints. Os preços podem mudar; rever antes de alterar os custos Lumi.\n- Os testes usam respostas simuladas. Não foi executada separação real nem consumidos créditos do fornecedor nesta implementação.\n

## Isolamento de áudio por conta

A migração 0005 cria o registo de clip IDs associados à conta cliente que concluiu a tarefa de geração. A rota de stems valida esse vínculo antes de chamar o fornecedor. Os clips de outra conta, sem registo ou ainda não sincronizados são rejeitados. A associação é gravada quando a consulta autenticada da tarefa confirma a conclusão da geração.


## Consulta de saldo do fornecedor — atualização 2026-12-19

O Owner pode agora consultar manualmente o saldo do fornecedor MusicAPI através da rota autenticada de leitura. A consulta usa GET /api/v1/get-credits, mostra créditos de subscrição e extra e não inicia geração, separação, download nem consome créditos. A geração e os stems continuam a exigir confirmação explícita do custo por pedido para Owner; a consulta de saldo não substitui esse consentimento.
