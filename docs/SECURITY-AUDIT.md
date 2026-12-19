# Lumi Music Studio AI — auditoria de segurança e estado atual

**Data da revisão:** 2026-12-19  
**Branch:** \`security/audit-accounts-files-engines\`  
**PR:** #57 — aberto, draft e não mesclado.

## Escopo e limites

Esta auditoria cobre leitura estática do frontend, autenticação, sessões, armazenamento local, IndexedDB, backups, biblioteca em nuvem, Worker principal, Cloud Worker, migrações SQL e testes automatizados.

Não é certificação independente nem prova de segurança em produção. Não foram executados testes físicos, pentest externo, teste dinâmico entre duas contas reais ou smoke test contra APIs implantadas. Nenhuma chamada à MusicAPI, consulta de saldo, geração, stems, download/WAV, operação financeira, alteração de secrets, migração D1 ou deploy foi executada nesta etapa.

## Controles implementados na branch

### Autenticação e sessões

- Contas de clientes usam senhas derivadas com PBKDF2-HMAC-SHA-256 e salt aleatório; tokens opacos são guardados no D1 apenas como hash SHA-256.
- Sessões expiram e podem ser revogadas no logout; suspensão de conta revoga sessões existentes.
- O Owner usa a conta fixa \`lumi-owner-v1\` e sessões opacas persistidas por hash, com expiração e revogação.
- A migração aditiva \`0003_owner_session_auth_version.sql\` adiciona \`auth_version\`; incrementar \`LUMI_OWNER_AUTH_VERSION\` na rotação da senha invalida sessões Owner antigas.
- Login Owner falha fechado se os marcadores de migração 0002 e 0003 não estiverem presentes.
- O rate limiter central falha fechado se o binding estiver ausente, não tiver o método \`limit\`, lançar erro ou não retornar explicitamente \`success: true\`.

### Geração musical do proprietário e operações externas pagas

- A geração real do Owner foi liberada no código da branch: a rota exige sessão Owner válida, motor ativo, limite de frequência, chave de pedido e `provider_cost_consent: true`.
- O frontend só envia esse consentimento depois de uma confirmação explícita do utilizador que informa o motor e o custo configurado. Para Owner, não consulta o saldo do fornecedor antes de gerar; o endpoint de consulta de créditos permanece HTTP 423.
- Contas de cliente continuam sem geração e recebem HTTP 423 antes de qualquer reserva ou chamada externa.
- Stems, download e WAV continuam bloqueados em HTTP 423, assim como consultas de saldo. Cartões/pagamentos e documentos continuam fora desta alteração.
- Testes automatizados usam um `fetch` simulado para provar que o Owner só alcança o adaptador após consentimento; nenhum pedido real foi enviado à MusicAPI.
- A migração `0004_owner_generation_requests.sql` cria um registo D1 durável e único por conta/chave, reservado antes da chamada ao fornecedor; respostas ambíguas ficam marcadas como `unknown` e não são repetidas automaticamente. A interface conserva a mesma chave na sessão após falhas ambíguas. A migração 0004 ainda NÃO foi aplicada à D1 de produção; sem ela a geração falha fechada com HTTP 503.

### Isolamento local e assíncrono entre contas

- Dados de projetos, ideias e músicas usam namespace de conta; o espaço Owner preserva chaves legadas globais para compatibilidade.
- O IndexedDB associa registos a \`accountId\` e \`storageKey\`; gravação, listagem e exclusão recebem a identidade da conta de origem.
- Operações assíncronas capturam conta/token antes de aguardar IndexedDB, rede ou leitura de ficheiros e descartam resultados atrasados quando a sessão muda.
- A restauração da biblioteca usa versão de operação para descartar resultados antigos após troca de conta.
- A cópia local de áudio gerado mantém a conta de origem e não atualiza a biblioteca da conta que entrou depois.
- Exportação/importação de backup verifica a conta/token de origem, preserva módulos de voz, mixer e músicas geradas, mantém referências a áudio local e faz rollback na namespace de origem.
- O importador limita tamanho/quantidade, valida Base64, restringe MIME types, normaliza nomes e exige HTTPS para URLs remotas; URL vazio é permitido quando a cópia local está incorporada no backup.

### Biblioteca em nuvem

- O Cloud Worker valida a sessão através do Service Binding para o Worker de autenticação principal.
- Leitura, escrita, exclusão e tombstones são filtrados por \`owner_id\` autenticado e tipo de documento.
- Colisões de IDs não permitem sobrescrever documentos de outra conta; exclusões de uma conta não removem documentos de outra.
- O corpo de POST é limitado durante a leitura do stream a 150 KB; GET/POST só são aceites na rota de coleção e DELETE exige ID válido na rota de item.

### PWA, cache e interface móvel

- O HTML inclui viewport com \`viewport-fit=cover\`, metadados Apple, manifesto e registo do Service Worker.
- O manifesto usa caminhos relativos e modo \`standalone\`; os ícones declarados foram verificados no repositório.
- O Service Worker usa cache versionado, restringe-se a GET same-origin e não armazena API, pedidos autenticados ou mídia cross-origin.
- A interface inclui safe areas, alvos de toque, foco visível e regras para \`prefers-reduced-motion\`.
- O CI executa verificações estáticas de sintaxe, manifesto, ícones, metadados de instalação, Service Worker e acessibilidade móvel básica.

## Riscos residuais e validações necessárias

### R1 — Armazenamento local Owner não é cifrado
O Owner mantém compatibilidade com chaves legadas globais no perfil do navegador. O logout não é uma fronteira criptográfica: alguém com acesso ao mesmo perfil desbloqueado pode potencialmente ler dados locais. Em dispositivos partilhados, terminar sessão e proteger o perfil do sistema continuam essenciais. Considerar opção de limpeza local e/ou cifragem local com desenho de gestão de chaves apropriado.

### R2 — Payload da biblioteca cloud é JSON genérico
O servidor valida propriedade, tipo geral e tamanho, mas não aplica ainda um schema profundo e versionado para cada campo de projetos/ideias. Definir schemas por versão, limites de profundidade/campos e rejeição de propriedades inesperadas antes de ampliar a utilização pública.

### R3 — MIME e metadados de áudio são fornecidos pelo backup
O importador restringe MIME e normaliza nomes, mas esses metadados não provam o conteúdo real do ficheiro. Não executar conteúdo importado; tratar ficheiros como dados, validar reprodução com APIs de áudio e manter limites de tamanho.

### R4 — URLs remotas de áudio podem expirar
URLs HTTPS de áudio podem permanecer na biblioteca e nos backups. A duração e a política de acesso dependem do fornecedor e não foram verificadas nesta fase. Tratar os URLs como privados, não os expor em logs e confirmar direitos/licenças e expiração antes do lançamento.

### R5 — Falta validação dinâmica em dispositivos e com contas reais
Os testes automatizados e mocks não substituem testes em iPhone, Android, desktop, navegadores reais, múltiplas abas e duas contas independentes. Verificar troca de conta, logout, concorrência, importação de backups malformados, sincronização e recuperação de falhas antes do lançamento.

### R6 — Ambiente de Preview Cloudflare não está isolado
A configuração de Preview observada usa raiz de build diferente da produção e os builds recentes falharam. A configuração atual do Worker principal e do Cloud Worker referencia o D1 de produção; o Cloud Worker também usa Service Binding para autenticação de produção. Corrigir apenas a raiz do build poderia ligar a Preview a recursos produtivos. É necessário preparar D1 e autenticação de Preview isolados e configurar os dois Workers antes de qualquer build/deploy de Preview.

### R7 — Migração Owner 0003 ainda não aplicada
A inspeção read-only confirmou migração 0002 aplicada no D1 de produção, mas 0003 ainda não aplicada. Não implantar o Worker que exige a nova coluna até aplicar e verificar a migração num procedimento autorizado e coordenado.

### R8 — Configuração e segredos de produção não foram validados
O código declara os bindings esperados, mas esta auditoria não confirma valores de secrets, permissões, logs ou configuração real do ambiente implantado. Nunca copiar segredos para código, chat, issues ou logs. Rever observabilidade para impedir registo de tokens, Authorization, letras privadas e URLs sensíveis.

## Validação automatizada

- GitHub Actions run #218 passou no commit \`d101255655e7cdcda41d200a7f4ca34a9fc61183\`: sintaxe e 80 testes automatizados passaram; smoke test de produção foi ignorado por ser pull_request.
- GitHub Actions run #219 passou no commit documental \`1a1971ebbe23d335660a6f2598132f9418a0b9d1\`.
- GitHub Actions run #221 passou no head atual \`e9f6b2a1e56ddea453dc82855e32ef3c35951839\`: verificação de sintaxe e 80 testes passaram, incluindo os novos checks estáticos de PWA e mobile. O smoke test de produção foi ignorado por ser pull_request.
- Os testes da biblioteca cloud cobrem leitura por proprietário, colisão de IDs, exclusão entre contas, limite de corpo e rotas estritas.
- Os testes de sessão Owner cobrem criação, revogação, conta seed e invalidação por versão.

## Próximos passos seguros

1. Manter o PR #57 aberto e draft até concluir revisão e resolver os bloqueadores de Preview/produção.
2. Preparar ambiente Preview isolado, sem D1, Service Binding ou secrets de produção.
3. Planear migração 0003 e release do Worker em sequência coordenada; não aplicar agora sem autorização operacional explícita.
4. Realizar testes físicos da PWA em iPhone 11, Android e desktop após publicação HTTPS aprovada.
5. Manter as operações de custo bloqueadas até a etapa final.

## Duas áreas reservadas para a etapa final

1. Cartões de crédito, pagamentos e integrações financeiras.
2. Geração, emissão e exportação final de documentos.

A geração musical do proprietário está implementada na branch e protegida por confirmação explícita por pedido e reserva de idempotência em D1. A ativação em produção continua pendente de validação CI da última revisão e da aplicação coordenada das migrações 0003 e 0004. Nenhuma geração real, consulta de saldo, operação paga, alteração de D1, alteração de secrets ou deploy foi executado. O PR permanece draft, aberto e não mesclado.

## Configuração Cloudflare observada e contenção de Preview — 2026-12-19

A leitura da configuração implantada confirmou que o Worker principal e o Cloud Worker apontam o binding \`LUMI_DB\` para o D1 de produção; o Cloud Worker usa Service Binding \`MAIN_AUTH\` para o Worker principal em ambiente \`production\`. A inspeção da tabela \`lumi_schema_migrations\` confirmou apenas \`0002_lumi_accounts_and_billing\`; a migração 0003 ainda não consta como aplicada. As consultas foram somente SELECT/PRAGMA e não escreveram dados.

A configuração Workers Builds do Worker principal tinha Preview builds habilitados, com raiz de Preview \`/\` e raiz de produção \`worker\`. A Preview da branch de segurança estava com auto-build ativo e os últimos builds falharam antes de implantar. O Cloud Worker não tem configuração própria de Workers Builds e os seus Preview builds estão desabilitados.

**Contenção aplicada:** Preview builds globais do Worker principal foram temporariamente desabilitados e o auto-build da Preview da branch de segurança foi desligado. Isto altera apenas a configuração de CI/Preview do Cloudflare; não altera código, deploy, tráfego de produção, secrets, bindings produtivos ou D1. A Preview antiga pode continuar acessível e não deve ser usada para testes com dados reais. Reativar apenas depois de provisionar e validar recursos de staging isolados para ambos os Workers.


## Inventário read-only de recursos de staging — 2026-12-19

Uma nova listagem read-only da conta Cloudflare encontrou somente o D1 `lumi-music-cloud` e os Workers `lumi-music-api` e `lumi-music-cloud-api`; não foi encontrado D1 ou Worker dedicado de staging. Portanto, ainda não existe ambiente isolado disponível para validar migrações e autenticação fora de produção.

Não criei recursos: a conta/plano e os possíveis custos de provisionamento não foram confirmados, e o requisito do projeto é não gastar dinheiro. A próxima etapa de staging permanece bloqueada até existir confirmação de que os recursos necessários são gratuitos e permitidos, ou uma decisão explícita sobre custos. Não reutilizar o D1 de produção para staging.

A alteração mais recente de PWA foi validada pelo GitHub Actions run #226 no commit `5b4135ac55570c56c7ae51ac0f0ef81b33b983e1`: sintaxe e 80 testes passaram, incluindo verificações de prompt nativo de instalação e instruções iPhone. O smoke test de produção foi ignorado por ser execução de pull_request.

## Requisito adicional — privacidade do aplicativo Owner

A verificação do repositório confirmou que `Lumi-Music-Studio-AI` está atualmente com visibilidade **public** no GitHub. Isso significa que o código-fonte do repositório pode ser consultado publicamente; não significa, por si só, que exista uma versão web publicada. Não alterar a visibilidade do repositório sem decisão explícita do proprietário. Segredos, tokens e dados pessoais nunca devem ser gravados no código ou em commits.

A tela `accessGate` do frontend é uma barreira de interface no navegador, não um controle de privacidade da hospedagem. Qualquer pessoa que alcance uma origem pública ainda pode solicitar os ficheiros estáticos diretamente. Portanto, ela não satisfaz sozinha o requisito de disponibilização privada para um único utilizador.

**Arquitetura indicada para a primeira distribuição privada:** servir o frontend como Workers Static Assets num Worker dedicado à aplicação e proteger esse Worker com Cloudflare Access, usando uma política Allow restrita ao endereço de e-mail confirmado pelo proprietário. A documentação atual da Cloudflare permite proteger um Worker diretamente, inclusive o endereço `workers.dev`, antes de a requisição chegar ao Worker. Manter também a autenticação Lumi existente nas APIs; Access não substitui sessões Owner, isolamento por conta nem autorização de cada endpoint.

Antes da publicação, validar que o Worker de frontend, todos os endereços alternativos e URLs de Preview estão protegidos; não deixar uma rota pública equivalente. Ajustar `ALLOWED_ORIGIN` dos Workers de API para a origem privada final, validar CORS e confirmar que as chamadas do frontend para as APIs continuam funcionais após o fluxo de autenticação Access. Não confiar apenas na tela de senha ou em esconder links.

**Estado:** ainda não existe projeto Pages nem origem privada de frontend confirmada. Esta recomendação é de arquitetura/documentação; não foi criado Worker de frontend, política Access, domínio, DNS ou deploy nesta revisão.

### Estado atual do Cloudflare Access

A verificação read-only dos endpoints de Access retornou HTTP 403 com o código `access.api.error.not_enabled`: o Access ainda não está habilitado nesta conta. Portanto, a proteção de hospedagem recomendada ainda não existe e não foi possível listar aplicações ou políticas Access. A ativação inicial deve ser feita no painel Cloudflare pelo proprietário; depois disso, reverificar aplicações/políticas e configurar uma regra Allow de menor privilégio antes de publicar o frontend privado. Nenhuma ativação ou política foi criada por esta auditoria.


### Bloqueio de ativação do Cloudflare Access por perfil de faturação — 2026-12-19

Durante a configuração manual do plano Zero Trust Free no painel, a interface solicitou endereço de cobrança e, na etapa seguinte, dados de cartão, apesar de exibir US$ 0/mês. O proprietário interrompeu o fluxo antes de inserir ou autorizar qualquer cartão; nenhum método de pagamento foi adicionado por esta etapa.

A página oficial de planos confirma que o plano Zero Trust Free custa US$ 0 e inclui controles de acesso para até 50 utilizadores. Contudo, a nota oficial do changelog Cloudflare sobre a inscrição de Zero Trust para proteger um Worker informa que a conta precisa de e-mail verificado e de um perfil de faturação existente com método de pagamento registado. Assim, a exigência observada é compatível com o processo atual de inscrição, mesmo sem uma mensalidade do plano Free. Isto não autoriza presumir que não possa existir cobrança por outros produtos ou uso fora de limites gratuitos.

**Decisão de segurança/custos:** não inserir cartão, não aceitar plano pago, não criar assinatura e não tentar contornar a exigência com dados de pagamento de terceiros. A ativação do Access fica bloqueada enquanto o proprietário não decidir conscientemente se pretende adicionar um método de pagamento à conta. O requisito de manter o Lumi privado continua válido.

**Alternativa técnica a avaliar sem Access:** servir o frontend por um Worker dedicado com verificação de sessão/autorização no próprio Worker antes de entregar qualquer asset estático, sem publicar uma origem estática alternativa desprotegida. Esta alternativa exige desenho e testes específicos para não expor assets por outro hostname, preview ou URL de origem; não foi implementada nem implantada nesta etapa. Manter a autenticação independente nas APIs e as três áreas reservadas bloqueadas.
