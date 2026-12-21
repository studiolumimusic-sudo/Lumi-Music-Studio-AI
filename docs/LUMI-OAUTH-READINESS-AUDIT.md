# Auditoria de prontidão OAuth — Lumi Music

**Data:** 2026-12-20  
**Escopo:** leitura estática do Worker e das migrações na branch `architecture/lumi-studio-music-bridge`.  
**Estado:** auditoria concluída; fundação criptográfica e esquema OAuth adicionados na branch. Endpoints e fluxo de autorização ainda não implementados. Nenhuma alteração de produção foi feita.

## Resultado

A autenticação atual do Lumi Music não deve ser reutilizada como credencial de integração entre aplicações. É necessário emitir credenciais OAuth próprias, vinculadas ao cliente Lumi Studio, com scopes, expiração e revogação independentes.

## O que existe hoje

- O Worker autentica operações de música, conta e administração por sessões Lumi Music.
- Sessões são tokens opacos aleatórios de 32 bytes; apenas o SHA-256 é armazenado em D1.
- Sessões têm validade deslizante de 30 dias; a versão de autenticação do Owner pode invalidar sessões antigas.
- O Owner e clientes usam a tabela de sessões de conta; o Owner é ainda validado pelo papel e pelo identificador fixo da conta.
- A senha partilhada do estúdio é aceite apenas em `POST /api/auth/check`; não é uma credencial aceitável para OAuth.
- O Worker exige sessão Lumi Music nas rotas `/api/music/*`, `/api/account/*` e `/api/admin/*`. Um bearer OAuth não é atualmente reconhecido nessas rotas.
- A base D1 já contém contas, papéis, sessões, convites, créditos e registos de idempotência.

## Riscos se tentarmos ligar as aplicações diretamente

1. Reutilizar a sessão Lumi Music no Lumi Studio daria ao Studio os mesmos privilégios e duração de uma sessão interativa, sem isolamento de scopes.
2. Reutilizar a senha partilhada exporia um segredo de autenticação de Owner ao segundo produto.
3. Tratar CORS ou o cabeçalho Origin como autenticação permitiria chamadas por clientes não-browser.
4. Devolver URLs do fornecedor ou aceitar URLs arbitrárias no endpoint de importação criaria risco de exposição de ficheiros e SSRF.
5. Não vincular o código de autorização a client_id, redirect_uri, PKCE e uso único permitiria interceptação ou replay.

## Desenho exigido para OAuth

- Cliente OAuth confidencial para o backend Lumi Studio; não registar o browser como cliente confidencial.
- Authorization Code com PKCE S256, state anti-CSRF e redirect URI HTTPS exata previamente registada.
- Código de autorização aleatório, de uso único, curta duração e armazenado apenas como hash.
- Vincular cada código a client_id, account_id, redirect_uri, code_challenge, scopes e expiração.
- Troca de código apenas no backend, com validação integral de PKCE e consumo atómico do código.
- Access token de curta duração, opaco e armazenado apenas como hash; validar cliente, conta, scopes, expiração e revogação em cada pedido.
- Refresh token rotativo, de uso único e armazenado como hash; detetar reutilização e revogar a família de tokens.
- Revogação por utilizador e por cliente, com encerramento imediato da autorização.
- Consentimento explícito e apresentação de scopes legíveis; não solicitar administração, faturação ou gestão de créditos.
- Rate limit independente para authorize, token e revoke; respostas sem cache; logs sem tokens/códigos.
- Rotas OAuth dedicadas, separadas do login interativo e das sessões de Owner/cliente.

## Dados necessários antes de ativar um cliente

A inspeção da conta Cloudflare encontrou o projeto Pages `lumi-studio`, mas a configuração devolvida não identificou repositório Git associado. O preview mais recente foi criado por trigger ad hoc e não expôs um commit hash. A instalação GitHub ligada também não revelou um repositório Lumi Studio sob a conta proprietária consultada.

Por isso, não criar ainda um registo OAuth com valores fictícios. Antes de habilitar o cliente, confirmar:

1. Repositório e backend efetivamente usados pelo Lumi Studio.
2. Domínio oficial de produção do Lumi Studio.
3. Redirect URI de callback HTTPS implementado no backend do Studio.
4. Origem de produção e ambiente de teste, para allowlist separada.
5. Identidade do cliente OAuth e armazenamento seguro do client secret no backend.

## Próxima implementação isolada

Depois de confirmar os dados acima, implementar em branch/PR:

1. Migração D1 aditiva para clientes OAuth, códigos, access tokens, refresh-token families e concessões/revogação.
2. Módulo de autorização com hashing, PKCE S256, expiração e consumo atómico.
3. Endpoints `/api/integrations/v1/oauth/authorize`, `/token` e `/revoke`.
4. Middleware de autenticação OAuth que produza um principal separado da sessão Lumi Music e imponha scopes.
5. Testes para PKCE inválido, redirect URI incompatível, state, replay, token expirado, refresh reutilizado, revogação, scopes insuficientes e isolamento Owner/cliente.
6. Só depois, endpoints de geração, consulta e transferência de faixas com autorização por conta e escopo.

## Limites desta auditoria

- Leitura estática; não foi executada uma avaliação de penetração.
- Não foram criados client IDs/secrets nem emitidos tokens reais.
- Não foi aplicada nenhuma migration no D1 remoto.
- Não foram alteradas configurações Cloudflare, secrets, domínios ou deployments.
- Não foi feita geração ou transferência de áudio paga.
- Esta auditoria não altera a regra existente: o fluxo Sonic padrão continua a produzir duas músicas por pedido, inclusive para Owner.

## Atualização de implementação — fundação isolada

Após a auditoria, foi adicionada à mesma branch uma fundação técnica reutilizável, sem ativar cliente externo:

- `worker/src/oauth-security.js`: geração de segredos opacos de 256 bits, validação estrita de client IDs, normalização de scopes permitidos, comparação literal de redirect URIs HTTPS já canonicalizadas, geração/verificação de PKCE S256, hash SHA-256 de segredos e parser estrito de Bearer token.
- `cloud-worker/migrations/0007_lumi_oauth_foundation.sql`: esquema aditivo para clientes OAuth, códigos de autorização, access tokens, famílias/refresh tokens e concessões/revogação.
- `worker/test/oauth-security.test.js`: testes unitários das primitivas acima.
- `package.json`: o verificador de sintaxe inclui agora o novo módulo.

**Importante:** isto ainda não é um servidor OAuth funcional. As rotas authorize/token/revoke, consentimento, consumo atómico de códigos, rotação e deteção de replay de refresh tokens, middleware de scopes e endpoints de música ainda não foram implementados. A migration 0007 não foi aplicada a nenhum banco. Não foi criado cliente OAuth, client secret ou redirect URI.

A validação inicial identificou um defeito na expressão regular Base64URL: 118 testes passaram e 4 falharam. O defeito foi corrigido. No commit `bb261a9606874420efb200213d34dce169e916d0`, o workflow `Lumi quality checks` concluiu com sucesso: verificação de sintaxe e 122 testes passaram. O teste de segurança contra API implantada foi ignorado pelo workflow; não houve teste de integração OAuth real.
