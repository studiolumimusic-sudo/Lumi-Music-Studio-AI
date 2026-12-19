# Lumi Music Studio AI — auditoria inicial de segurança

**Escopo desta revisão:** leitura estática do backend Cloudflare Worker, autenticação/contas, ledger de créditos e adaptador MusicAPI. Nenhuma rota do Worker foi chamada; nenhuma geração, consulta de saldo ou operação de pós-processamento foi executada.

**Estado:** auditoria parcial. Este documento registra evidências verificadas no código e itens que ainda exigem inspeção ou correção. Não é certificação de segurança nem autorização para lançamento público.

## Resumo executivo

O backend já implementa controles úteis: sessões individuais de clientes armazenadas por hash no D1, senhas derivadas com PBKDF2-HMAC-SHA-256 (210.000 iterações), expiração de sessão, revogação de sessões de clientes, aprovação de contas, separação de rotas administrativas, reserva idempotente de créditos Lumi e verificação de titularidade ao consultar tarefas de clientes.

Ainda existem bloqueadores e riscos que devem ser resolvidos antes de disponibilizar geração ou processamento pago ao público.

## Achados confirmados

### S1 — Sessão do proprietário passou a ser persistida e versionada
**Severidade: alta — correção de código adicionada, migração ainda pendente**

O Owner agora usa sessão opaca persistida por hash, com expiração e revogação individual. A migração aditiva `0003_owner_session_auth_version.sql` adiciona `auth_version`; o Worker compara essa versão com `LUMI_OWNER_AUTH_VERSION`. Incrementar a variável ao trocar `LUMI_ACCESS_PASSWORD` invalida todas as sessões Owner anteriores sem revogar sessões de clientes. O login falha fechado se a migração 0003 não estiver aplicada.

**Pendência:** migration 0003 ainda não foi aplicada no D1 de produção e o Worker não foi implantado. A correção não deve ser considerada ativa em produção até migração, configuração e deploy aprovados.

### S2 — Rate limiter falha aberto em parte do código
**Severidade: alta, dependente da configuração de produção**

A função `allowRateLimit()` retorna `true` quando `CREATE_RATE_LIMITER` não está configurado. Além disso, alguns caminhos chamam `env.CREATE_RATE_LIMITER.limit()` diretamente, o que pode causar erro interno quando o binding falta. O arquivo `worker/wrangler.toml` declara o binding e um limite de rajada, mas a configuração real implantada não foi verificada.

**Correção recomendada:** falhar fechado em operações sensíveis se o limitador não estiver disponível; aplicar limites distintos a login, registo, autenticação compartilhada, geração, polling e pós-processamento; validar a configuração no deploy e nos testes.

### S3 — Geração do proprietário pode chamar o fornecedor sem reserva/ledger Lumi
**Severidade: alta para controle financeiro**

O fluxo de geração reserva créditos Lumi e usa idempotência para clientes. Para o proprietário, a reserva não é feita: a chamada segue diretamente para `engines.generate()`, protegida apenas pelo rate limiter por IP. Como o adaptador MusicAPI efetua uma chamada real em `POST /sonic/create`, uma ação do proprietário pode consumir créditos do fornecedor sem passar pelo ledger Lumi.

**Correção recomendada:** implementar um mecanismo explícito de autorização de custo também para o proprietário (por exemplo, confirmação de custo e idempotency key persistente), sem tratar o plano interno como custo zero do fornecedor. Nunca executar geração durante testes automatizados.

### S4 — Pós-processamento pago disponível apenas ao proprietário, mas sem trilha de autorização financeira no Lumi
**Severidade: alta para controle financeiro**

As rotas de stems/download/WAV exigem sessão de proprietário e validam formato e `clip_id`, mas chamam diretamente o fornecedor. Não foi identificado, neste fluxo, ledger de custo Lumi nem autorização explícita vinculada à operação. Os valores documentados no README são referências, não confirmação atual do fornecedor.

**Correção recomendada:** manter essas rotas desativadas até existir catálogo de custos atualizado, confirmação explícita por ação, idempotência, trilha de auditoria e proteção contra repetição.

### S5 — CORS não substitui autenticação
**Severidade: bloqueador de lançamento público**

O Worker verifica a origem exata do navegador e exige Bearer token para rotas de conta, administração e música. Isso é positivo, mas clientes fora do navegador podem forjar o cabeçalho Origin. O README do Worker já alerta corretamente para isso.

**Correção recomendada:** manter autenticação e autorização server-side em todas as rotas; aplicar rate limiting server-side; não usar CORS como barreira de acesso; validar a configuração real de produção antes de habilitar chamadas pagas.

### S6 — Limites e validação do adaptador não são uniformes entre motores
**Severidade: média**

O registry valida o formato geral do adaptador e o tipo básico do payload, mas a validação específica de cada fornecedor fica no handler/adapter. O adaptador MusicAPI aceita qualquer objeto como payload e encaminha-o diretamente ao fornecedor. O Worker atual constrói um payload permitido antes de chamar o adaptador, mas essa fronteira deve continuar encapsulada para impedir que futuras rotas ou motores contornem a validação.

**Correção recomendada:** validar schemas por capability/engine dentro do adaptador ou num contrato comum; permitir apenas campos conhecidos; limitar tamanho e tipos; normalizar erros sem expor dados sensíveis.

### S7 — Consulta de tarefa de cliente tem controle de titularidade
**Resultado positivo**

Antes de consultar o fornecedor, a rota de tarefa procura uma cobrança associada ao `account_id` autenticado e exige correspondência do `engine_id`. Isso reduz o risco de um cliente consultar tarefas de outra conta. Deve ser preservado e coberto por testes de isolamento.

### S8 — Contas e credenciais
**Resultado positivo com ressalvas**

- Senhas de clientes não são armazenadas em texto puro; é usado PBKDF2 com salt aleatório.
- Tokens opacos de clientes são armazenados como hash SHA-256.
- Sessões têm validade de oito horas e podem ser revogadas.
- Registos exigem convite ligado ao e-mail e começam pendentes.
- Rotas administrativas exigem papel owner.
- Suspensão de cliente revoga as sessões existentes.

**Ações adicionais:** testar concorrência/uso único de convites, revogação após suspensão, alteração de senha e tentativas de login; confirmar proteção contra abuso e monitorização de falhas.

## Arquivos, biblioteca e armazenamento local — ainda não auditados

A leitura desta etapa não cobriu os módulos frontend responsáveis por localStorage, IndexedDB, gravações, importação/exportação, backup/restore, Service Worker e cache. Portanto, não se pode afirmar ainda que os ficheiros e bibliotecas estejam isolados corretamente entre contas ou protegidos contra exposição em dispositivo compartilhado.

A próxima revisão deve verificar:
- chaves de armazenamento namespaced por conta e limpeza ao sair/trocar de conta;
- isolamento entre utilizadores em IndexedDB, histórico, favoritos, gravações e backups;
- validação de tipo MIME, tamanho, extensão e conteúdo dos ficheiros importados;
- nomes de ficheiro seguros e prevenção de path traversal em qualquer upload futuro;
- URLs temporárias/revogáveis para áudio e ausência de dados privados em caches públicos;
- Service Worker sem cache de respostas autenticadas ou conteúdo pessoal;
- backup/restore com validação de esquema, limites e confirmação de substituição;
- ausência de tokens, letras privadas e metadados sensíveis em logs.

## Segredos, logs e configuração de produção — verificação pendente

O código referencia `MUSICAPI_KEY` e `LUMI_ACCESS_PASSWORD` como secrets do Worker, e o arquivo `wrangler.toml` não contém essas chaves. Isso não comprova que os secrets estejam configurados corretamente no ambiente implantado nem que não tenham sido expostos historicamente.

Antes do lançamento:
- confirmar secrets apenas no painel seguro do Cloudflare, sem copiar valores para issues, logs ou commits;
- confirmar D1 e rate limiter ligados ao ambiente correto;
- revisar logs/observability para não registrar Authorization, tokens, letras completas ou URLs privadas;
- confirmar HTTPS, origem de produção e política de cache;
- revisar dependências e permissões de deploy.

## Plano de correção prioritário

- A migração `0003_owner_session_auth_version.sql` e a comparação da versão Owner foram adicionadas à branch de segurança. O schema de produção ainda não foi alterado; o login Owner ficará indisponível após a adoção do código até a migração ser aplicada.

1. Persistir e revogar sessões do proprietário; tornar logout efetivo.
2. Falhar fechado quando o rate limiter não estiver configurado.
3. Proteger geração e pós-processamento do proprietário com confirmação de custo, idempotência e trilha de auditoria.
4. Completar a revisão do frontend, armazenamento local, arquivos, backups e Service Worker.
5. Adicionar testes automatizados de isolamento entre contas, autorização, replay/idempotência, revogação, rate limiting e validação de payload.
6. Só depois fazer revisão de configuração implantada e, na etapa final, teste real explicitamente autorizado pelo proprietário.

## Política de testes sem custo

- Não chamar `POST /api/music/create`.
- Não chamar endpoints de stems, download ou WAV.
- Não consultar saldo do fornecedor nesta etapa.
- Usar mocks/stubs de `fetch` para testes do adaptador.
- Testes de integração devem falhar se tentarem alcançar o host real do fornecedor.
- Qualquer teste real fica reservado à etapa final, após confirmação de custo, saldo e autorização explícita.


## Revisão complementar do frontend, arquivos e biblioteca em nuvem

A leitura estática de `index.html`, `sw.js` e `cloud-worker/src/index.js` confirmou os seguintes pontos:

### Controles positivos observados
- O token de sessão do navegador é guardado em `sessionStorage`, não em `localStorage`; ao sair, o frontend tenta chamar logout, limpa o token da sessão e recarrega a aplicação.
- Projetos, ideias e músicas guardadas usam funções de armazenamento local que acrescentam o identificador da conta à chave. A conta owner mantém as chaves legadas sem sufixo, compatibilidade que precisa ser preservada com cuidado.
- O IndexedDB guarda áudios com `accountId` e `storageKey = accountId::id`; listagem filtra pela conta ativa e remoção verifica a propriedade do registo.
- A migração do IndexedDB atribui registos antigos sem `accountId` ao espaço owner, em vez de os expor automaticamente às novas contas.
- A biblioteca em nuvem valida a sessão chamando o serviço de autenticação principal e filtra documentos e exclusões pelo identificador da conta autenticada.
- O Service Worker não armazena em cache pedidos POST, chamadas API nem mídia cross-origin; o cache é destinado ao shell estático da aplicação.
- A importação de backup limita tamanho global, quantidade de registos, tamanho de áudio e valida a codificação Base64 antes de gravar. A exportação também aplica limites de tamanho.

### F1 — Espaço local do proprietário usa chaves legadas globais
**Severidade: média, risco de privacidade em dispositivos partilhados**

O espaço owner usa chaves locais sem sufixo, enquanto contas de clientes usam sufixo de conta. A migração do IndexedDB atribui corretamente áudios antigos ao owner, mas os dados owner legados em localStorage continuam no mesmo perfil de navegador. Isto é coerente com a compatibilidade atual, mas significa que qualquer pessoa com acesso ao perfil desbloqueado do navegador pode ler os dados locais; o logout não é uma fronteira criptográfica de proteção do dispositivo.

**Correção recomendada:** documentar que o armazenamento local não é cifrado nem protegido contra outros utilizadores do mesmo perfil do dispositivo; oferecer limpeza opcional ao sair em dispositivos partilhados e considerar criptografia local com chave derivada de segredo do utilizador, sem guardar essa chave junto dos dados.

### F2 — Importação de backup confia em metadados de arquivo e aceita MIME informado pelo backup
**Severidade: média**

A importação verifica formato, Base64, tamanho e módulos permitidos, mas o tipo MIME e nomes são fornecidos pelo próprio JSON. Como os blobs permanecem locais e não são executados como código, o risco é limitado, porém a interface pode apresentar metadados enganosos ou conteúdo não esperado.

**Correção recomendada:** normalizar nomes para texto simples, restringir MIME a uma lista explícita de tipos de áudio aceitos, validar consistência de extensão/tipo quando possível e não usar nome/MIME como prova de segurança do conteúdo.

### F3 — Biblioteca em nuvem armazena payload JSON genérico
**Severidade: média, exige validação de esquema**

O Cloud Worker vincula cada documento a `owner_id` autenticado e restringe leitura, atualização e exclusão por proprietário, conta e tipo. Contudo, o payload é um objeto JSON genérico com limite de tamanho, sem validação profunda do esquema de projetos/ideias no servidor.

**Correção recomendada:** definir schemas versionados por tipo de documento, limitar profundidade/quantidade de campos e rejeitar campos sensíveis inesperados. Preservar o isolamento por `owner_id` como regra obrigatória.

### F4 — URLs de áudio remotas persistidas na biblioteca
**Severidade: média, depende da política do fornecedor**

A biblioteca de músicas pode manter um `audioUrl` HTTPS remoto até que o utilizador guarde uma cópia local. O endereço fica no armazenamento local/backup e pode ser sincronizado como parte dos dados da música. Não foi possível confirmar nesta leitura a duração, expiração ou política de acesso desses URLs no fornecedor.

**Correção recomendada:** tratar URLs como dados potencialmente privados, não os incluir em logs públicos, não os tornar públicos, e priorizar download local quando o fornecedor e a licença permitirem. Confirmar a política de expiração do fornecedor antes do lançamento.

### Conclusão do escopo frontend
Os mecanismos observados dão uma boa base de isolamento entre contas no uso normal da aplicação, mas não equivalem a criptografia local nem protegem dados de um perfil de navegador comprometido/partilhado. A revisão continua estática: não foram feitos testes dinâmicos de troca de contas, concorrência de abas, importação de backups malformados ou isolamento real entre dois utilizadores.


## Correção aplicada nesta etapa

### Rate limiting — falha fechada
**Estado: implementado na branch de segurança**

A função central `allowRateLimit()` agora nega a operação se o binding `CREATE_RATE_LIMITER` estiver ausente, não tiver o método esperado, lançar erro ou não retornar explicitamente `success: true`. Os caminhos de autenticação por senha compartilhada, geração e pós-processamento passaram a usar a função central, assim como login e registo de clientes.

Foi adicionado `worker/src/rate-limit.test.js` com testes unitários para binding ausente, método ausente, exceção, decisão negativa e sucesso explícito.

**Limite da validação:** os testes automatizados ainda precisam ser executados pelo CI no PR; não foi feito deploy nem teste contra o Worker de produção.

## Bloqueadores ainda abertos

- A sessão do proprietário continua sendo um token HMAC stateless; logout não revoga token já emitido. A correção exige uma migração de sessão persistida/revogável e mudança coordenada no fluxo de login/verify/logout.
- O caminho de geração do proprietário continua sem reserva persistente/idempotente no ledger Lumi. Não habilitar geração real do proprietário até que exista um fluxo de autorização de custo e proteção contra repetição.
- Stems/download/WAV do proprietário continuam sem ledger e sem autorização de custo registrada. Manter desativados na operação real até implementar controle equivalente.
- O rate limiter é agora fail-closed no código, mas a configuração implantada ainda precisa ser verificada por CI/deploy sem executar rotas pagas.

A política permanece: testes de motor usam mocks; nenhuma chamada à MusicAPI é permitida durante esta fase.


## Resultado do CI após a correção do rate limiter

O GitHub Actions executou o workflow **Lumi quality checks**, run `50451071072`, no commit `457452f38bbd1bf2f8214cea6d546d27b6c087cb`.

- Verificação de sintaxe JavaScript: sucesso.
- Testes automatizados (`npm test`): sucesso.
- Smoke test contra API implantada: ignorado porque o evento foi `pull_request`; não foi executado teste dinâmico de produção.

Este resultado valida o CI do PR, mas não substitui a revisão dos bloqueadores listados acima nem prova que as configurações de produção estejam corretas.

## Etapa seguinte — base reutilizável para sessões do proprietário

Foi adicionada em `worker/src/account-auth.js` uma camada explícita de helpers para criar, resolver e revogar sessões do proprietário. Ela reutiliza a tabela `lumi_account_sessions`, que já armazena apenas o hash SHA-256 do token, a conta associada, a expiração e a data de revogação. A identidade owner `lumi-owner-v1` já é criada pela migração `0002_lumi_accounts_and_billing`, portanto não foi criada uma tabela redundante nem uma migração nova.

Também foi adicionado `worker/test/owner-session.test.js` com testes para criação/identidade da sessão, logout com revogação e falha fechada quando a conta owner não está disponível.

**Importante: esta etapa ainda é apenas a base de implementação.** O Worker principal ainda precisa ser ligado a esses helpers no fluxo de login, verificação e logout; até essa integração, o token HMAC stateless legado continua ativo e o achado S1 permanece aberto. O teste novo ainda não tem resultado de CI associado ao commit atual. Não considerar a sessão owner corrigida nem fazer deploy com base apenas nestes helpers.

A próxima alteração deverá integrar o fluxo completo, atualizar os testes do Worker para sessões D1 e só então considerar S1 resolvido. Nenhuma chamada ao fornecedor, consulta de saldo ou geração foi feita nesta etapa.

## Integração de sessão owner — fluxo real do Worker

**Estado: integrada na branch; aguarda CI final e confirmação de configuração D1 em produção.**

O Worker deixou de emitir/aceitar o token HMAC stateless do proprietário. O fluxo foi alterado para:
- /api/auth/check: após validar a senha compartilhada, exige a migração D1 0002_lumi_accounts_and_billing e cria sessão opaca para lumi-owner-v1;
- /api/auth/verify e rotas protegidas: resolvem a sessão pelo hash armazenado em lumi_account_sessions, verificando expiração, revogação e estado ativo da conta;
- /api/auth/logout: revoga a sessão owner atual no D1, tal como já fazia para sessões de cliente;
- se D1 ou o marcador de migração não estiver disponível, o login owner falha fechado e não emite token alternativo.

O token em texto puro é devolvido apenas no login e o banco recebe somente o hash SHA-256. A resposta expiresAt mantém o formato Unix em segundos usado pelo frontend.

Foram adaptados os testes do Worker para D1 mockado e adicionado teste de integração de rota cobrindo login, verify, logout e rejeição imediata do token revogado. Os testes isolados dos helpers cobrem também identidade owner e falha fechada quando a conta seed não existe.

**Limitações que continuam:** a rotação da senha compartilhada não tem ainda uma versão de autenticação persistida que revogue automaticamente todas as sessões owner emitidas anteriormente. A sessão atual é revogável via logout, mas a mudança da senha deve ser tratada como etapa de hardening separada antes de considerar S1 totalmente encerrado. A configuração e migração D1 implantadas não foram inspecionadas nem alteradas nesta etapa.

A execução de CI mais recente após esta integração ainda precisa concluir. O smoke test de produção continua fora do escopo; nenhuma rota de geração, consulta de saldo ou pós-processamento foi chamada.

## Bloqueio preventivo das operações pagas do proprietário

**Estado: implementado na branch de segurança; aguarda CI.**

Enquanto não existir autorização explícita e persistida do custo do fornecedor, chave de idempotência, ledger de auditoria e reconciliação/refund, o Worker agora bloqueia a geração do proprietário antes de chamar o adaptador e bloqueia stems/download/WAV antes de qualquer pedido ao fornecedor. A resposta usa o código OWNER_COST_APPROVAL_REQUIRED. As contas de cliente continuam sujeitas aos seus próprios controles de crédito Lumi.

Os testes foram ajustados para provar que as rotas owner de geração e pós-processamento retornam 403 e não chamam fetch externo. Os testes usam tokens/sessões e fetch simulados; não houve qualquer chamada real à MusicAPI nem consulta de saldo.

Este bloqueio é deliberado e temporário: não representa a implementação final do fluxo de consentimento/custo, mas impede consumo acidental de créditos do fornecedor enquanto o Lumi não tem mecanismo financeiro adequado. Não remover o bloqueio até concluir e testar esse mecanismo.

## CI da proteção de operações pagas do proprietário

O GitHub Actions executou o workflow Lumi quality checks, run 50452319484 (#170), no commit 86aea9c741f2e6375a120d5df4d7d9cf97013dc8.

- Verificação de sintaxe JavaScript: sucesso.
- Testes automatizados: sucesso.
- Smoke test da API implantada: ignorado no evento pull_request.

Depois desse resultado foi feita uma limpeza pequena para remover o código de pós-processamento que ficou inalcançável enquanto o bloqueio preventivo está ativo (commit 938f2aafd4e6c0df3f331e9a33d58bac7b7fd686). Essa última limpeza ainda não tem execução de CI associada; portanto, o resultado #170 valida a lógica de bloqueio e os testes, mas não o commit final exato.


## Correção complementar de backup local

A revisão do importador encontrou um caso funcional: músicas guardadas apenas como ficheiro local podem ter `audioUrl` vazio; o importador anterior exigia URL HTTPS mesmo quando a faixa já estava incorporada no backup, rejeitando o próprio backup exportado. A importação agora aceita URL vazio para referências com cópia local, continua a exigir HTTPS quando um URL remoto está presente, limita tipos MIME de áudio a uma lista permitida e normaliza nomes de ficheiros para remover separadores de caminho e caracteres de controlo. A verificação estática do frontend também exige estes guardrails. A alteração foi validada no GitHub Actions run #183: sintaxe e testes automatizados passaram. O smoke test de produção foi ignorado no evento pull_request; não foram usados dados pessoais ou ficheiros reais.


## Bloqueio global de operações com custo — 2026-12-19

- O Worker aplica uma barreira incondicional e devolve HTTP 423 antes de consultar saldo do fornecedor, reservar créditos Lumi ou enviar geração/pós-processamento. Não existe variável de ambiente capaz de ativar esses fluxos nesta fase.
- A barreira cobre `GET /api/music/credits`, `POST /api/music/create` e as rotas pagas de stems/download/WAV, para Owner e clientes.
- O frontend não consulta automaticamente o saldo ao entrar, trocar de motor ou abrir a biblioteca; os fluxos de geração e pós-processamento permanecem inativos porque a consulta de saldo devolve `null` sem rede.
- A barreira só deve ser removida durante a etapa final, após revisão de custos e autorização explícita.
- Os testes verificam que as rotas bloqueadas não chamam o fornecedor.

## Isolamento da biblioteca em nuvem — validação automatizada

- Foram acrescentados testes para confirmar que GET só devolve documentos do proprietário autenticado, colisões de IDs não permitem sobrescrever documentos de outra conta e uma conta não consegue apagar o documento de outra.
- Também se verifica a normalização de IDs inválidos e a rejeição de payloads acima do limite.
- GitHub Actions run #201 passou no head `7ea96df`: sintaxe e os 80 testes automatizados passaram; smoke test de produção foi ignorado por ser pull_request.


## Isolamento assíncrono entre contas — 2026-12-19

- As operações de IndexedDB capturam o identificador da conta antes de aguardar a abertura da base; gravação, listagem e exclusão não mudam de proprietário se a sessão mudar durante a operação.
- A restauração da biblioteca de áudio usa um contador de versão e descarta resultados atrasados de uma sessão anterior, evitando que a interface mostre gravações da conta anterior após a troca.
- A cópia local de áudio gerado mantém a conta de origem capturada antes do download e cancela a atualização da biblioteca se a sessão mudar.
- A sincronização cloud e a exportação/importação de backups verificam identidade e token da sessão após operações assíncronas. Os backups agora preservam também as cópias locais de áudio gerado e os respetivos IDs de referência.
- Os testes estáticos de integridade verificam as barreiras de conta e o suporte a áudio gerado nos backups. A validação CI do head com estas alterações está pendente.

- O endpoint da biblioteca em nuvem agora limita o corpo do pedido durante a leitura do stream (150 KB), em vez de carregar primeiro um corpo arbitrariamente grande em memória. GET/POST só são aceites na rota de coleção; DELETE exige um ID válido na rota de item.
- GitHub Actions run #214 passou no commit `9cc36e9`: sintaxe e os 80 testes automatizados passaram, incluindo os novos casos de limites de corpo e rotas estritas.

- A importação de backups agora faz rollback de localStorage na namespace da conta de origem mesmo que a sessão mude enquanto a gravação IndexedDB termina; assim, o rollback não toca na biblioteca da conta que entrou depois.
- GitHub Actions run #218 passou no head `d101255`: sintaxe e os 80 testes automatizados passaram. O smoke test contra API implantada foi ignorado por ser pull_request.
