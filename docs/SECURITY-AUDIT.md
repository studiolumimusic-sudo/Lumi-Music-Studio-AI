# Lumi Music Studio AI — auditoria inicial de segurança

**Escopo desta revisão:** leitura estática do backend Cloudflare Worker, autenticação/contas, ledger de créditos e adaptador MusicAPI. Nenhuma rota do Worker foi chamada; nenhuma geração, consulta de saldo ou operação de pós-processamento foi executada.

**Estado:** auditoria parcial. Este documento registra evidências verificadas no código e itens que ainda exigem inspeção ou correção. Não é certificação de segurança nem autorização para lançamento público.

## Resumo executivo

O backend já implementa controles úteis: sessões individuais de clientes armazenadas por hash no D1, senhas derivadas com PBKDF2-HMAC-SHA-256 (210.000 iterações), expiração de sessão, revogação de sessões de clientes, aprovação de contas, separação de rotas administrativas, reserva idempotente de créditos Lumi e verificação de titularidade ao consultar tarefas de clientes.

Ainda existem bloqueadores e riscos que devem ser resolvidos antes de disponibilizar geração ou processamento pago ao público.

## Achados confirmados

### S1 — Sessão do proprietário não é revogável individualmente
**Severidade: alta**

O caminho de autenticação do proprietário cria um token HMAC stateless de oito horas com `LUMI_ACCESS_PASSWORD`. `resolveRequestAccount()` valida esse token sem consultar uma sessão persistida. A rota de logout revoga sessões de clientes no D1, mas não invalida o token do proprietário. Portanto, um token de proprietário copiado/roubado pode continuar válido até expirar ou até a senha compartilhada ser alterada.

**Correção recomendada:** substituir o token stateless por sessão opaca persistida (hash no D1), com expiração, revogação, rotação e logout efetivo. Se a migração não for imediata, tratar o token de proprietário como credencial de alto impacto e não considerar logout como revogação.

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
