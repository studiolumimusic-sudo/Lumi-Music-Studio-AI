# Lumi Music ↔ Lumi Studio — integração entre produtos

**Estado:** contrato técnico e fundação OAuth implementados parcialmente na branch de trabalho; sem registo do cliente Lumi Studio, migração remota ou publicação.
**Revisão:** 2026-12-20

## 1. Objetivo e princípios

Permitir que, dentro do Lumi Studio, o utilizador ligue voluntariamente a sua conta Lumi Music, solicite a criação de uma música, acompanhe o processamento, pré-escute os resultados e importe uma faixa para a biblioteca/timeline do projeto audiovisual.

Os produtos continuam independentes. Não fundir contas, sessões, bibliotecas, créditos, planos, preferências ou históricos. Cada produto deve continuar utilizável sem o outro.

## 2. Contas e autorização

Não partilhar passwords nem reutilizar tokens de sessão de um produto no outro.

Fluxo recomendado:
1. No Lumi Studio, escolher “Ligar Lumi Music”.
2. Iniciar OAuth 2.1 Authorization Code com PKCE S256 e parâmetro state anti-CSRF.
3. Autenticar no domínio oficial Lumi Music e apresentar os acessos solicitados.
4. Emitir código de autorização de uso único, curto e vinculado ao cliente OAuth e ao redirect URI exato.
5. O backend do Lumi Studio troca o código por access token curto. Refresh token rotativo, se necessário, deve ficar cifrado no servidor, nunca em localStorage.
6. Permitir consultar e revogar a ligação.

Escopos mínimos propostos:
- profile:read — identificação mínima da conta ligada;
- music:generate — submeter pedidos de geração;
- music:tasks:read — consultar tarefas autorizadas;
- music:library:read — listar faixas acessíveis;
- music:download — transferir uma faixa autorizada.

Escopos independentes e opcionais. Não pedir administração, faturação ou gestão de créditos para importar áudio. A revogação invalida tokens e futuras operações.

## 3. API de integração — contrato proposto

Prefixo sugerido: /api/integrations/v1. Os caminhos abaixo são alvo de implementação, não rotas já existentes.

| Método | Rota proposta | Finalidade |
|---|---|---|
| GET | /oauth/authorize | Iniciar autorização e consentimento |
| POST | /oauth/token | Trocar código por token |
| POST | /oauth/revoke | Revogar token/conexão |
| GET | /me | Confirmar conta e escopos |
| POST | /music/generations | Criar pedido idempotente |
| GET | /music/generations/{id} | Consultar estado e resultados |
| GET | /music/tracks/{id} | Consultar metadados de faixa |
| POST | /music/tracks/{id}/download | Solicitar transferência autorizada |

Todas as rotas exigem TLS, autenticação, validação de escopo, rate limit e respostas sem cache. A geração exige idempotency key. Nunca aceitar URLs arbitrárias para fazer proxy ou descarregar ficheiros.

### Pedido de geração proposto

    {
      "project_reference": "id-opcional-do-projeto",
      "title": "Tema do projeto",
      "mode": "description",
      "description": "Descrição musical",
      "lyrics": null,
      "tags": ["cinematic", "orchestral"],
      "language": "pt",
      "instrumental": true,
      "vocal_gender": null
    }

A API valida o esquema e mapeia internamente os campos para o motor. Nunca confiar no custo, papel, conta, número de saídas ou privilégios de motor enviados pelo browser.

Resposta inicial: 202 Accepted, com ID de tarefa, estado queued/processing e URL relativa de consulta. Não devolver chaves do fornecedor nem tokens internos.

### Estado e resultados

A consulta deve devolver estado normalizado (queued, processing, completed, failed, unknown), ID Lumi, metadados/resultados autorizados, duração/formato/tamanho quando conhecidos, erro público seguro e política de retenção dos links.

O Lumi Studio deve retomar a consulta após fechar/reabrir o projeto, sem submeter outra geração. Polling autenticado é suficiente para a primeira versão; webhook assinado pode vir depois.

## 4. Custos, créditos e regra Owner

- A geração acionada no Lumi Studio é contabilizada na conta Lumi Music ligada.
- O Lumi Studio não cria uma carteira paralela nem duplica créditos.
- Owner e clientes seguem a mesma quantidade padrão de resultados do motor selecionado; no fluxo Sonic atual, isso significa duas músicas por pedido. Não existe regra especial de uma única saída para Owner. O Owner não paga créditos internos Lumi, mas custos externos continuam sujeitos a consentimento explícito.
- Custos externos de fornecedor/API continuam a exigir consentimento explícito por pedido para Owner. A integração não pode contornar essa confirmação.
- Clientes seguem os planos, créditos e quantidade de saídas efetivamente definidos no backend Lumi Music.
- Quantidade de saídas é regra de servidor por papel/conta; nunca confiar no browser.
- Repetições por timeout reutilizam a mesma idempotency key e recuperam a tarefa existente.
- Falhas ambíguas ficam reconciliáveis; não incentivar repetição imediata de pedido possivelmente aceite pelo fornecedor.

## 5. Importação e transferência de áudio

1. Lumi Studio solicita acesso ao ficheiro de uma faixa que a conta ligada pode consultar.
2. Lumi Music valida token, escopo, propriedade e estado concluído.
3. Lumi Music cria link assinado de curta duração/uso limitado ou transmite por rota autenticada com limites.
4. Lumi Studio transfere para o armazenamento do projeto e verifica MIME, tamanho e integridade.
5. O projeto guarda cópia privada/local e metadados de origem; não depende indefinidamente de link externo expirável.

Não expor URL do fornecedor, credenciais, tokens de tarefa ou links permanentes. Não criar proxy de URL arbitrária: isso gera risco de SSRF. Restringir a transferência a IDs de faixas confirmadas pela Lumi Music e a hosts/objetos aprovados.

Importar primeiro o formato efetivamente disponibilizado pelo fornecedor. A API Sonic já documenta MP3/M4A/WAV; a transferência para Lumi Studio ainda exige uma rota autenticada própria, validação de MIME/tamanho e armazenamento no projeto.

## 6. Segurança e privacidade

- Clientes OAuth registados individualmente e redirect URIs exatos, sem wildcards.
- PKCE S256, state anti-CSRF, códigos de uso único e expiração curta.
- Access tokens curtos, escopos mínimos, rotação e revogação.
- Segredos apenas em secrets do backend, nunca em frontend, repositório ou browser storage.
- IDs de conta Lumi Music e Lumi Studio separados; tabela de ligação opaca, sem presumir IDs iguais.
- Toda consulta de tarefa, faixa e download confirma propriedade pela conta autenticada.
- Rate limits por utilizador, cliente OAuth e IP; limites de tamanho/duração.
- Logs sem letras completas, passwords, tokens, links assinados ou dados privados desnecessários.
- Consentimento claro sobre dados transmitidos, finalidade, retenção e revogação.
- CORS é defesa adicional, não substitui autenticação/autorização.
- Antes de lançamento comercial: rever LGPD, contratos de fornecedores, direitos de uso e termos de exportação com assessoria adequada.

## 7. Experiência no Lumi Studio

Na área de áudio/mídia:
- “Ligar Lumi Music” quando desconectado;
- estado da conexão e “Desligar” quando conectado;
- “Criar música com Lumi Music”;
- formulário contextual de descrição/letra, idioma, estilo, instrumental/vocal e título;
- confirmação de custo/consentimento quando aplicável;
- fila e estado visíveis sem bloquear o projeto;
- resultados com pré-escuta, metadados e “Importar para este projeto”;
- progresso/cancelamento seguro e aviso de erro;
- áudio importado no media bin/timeline, editável como qualquer outro áudio.

Explicar que a geração ocorre na Lumi Music e que conta, plano e créditos continuam nessa plataforma.

## 8. Fases e critérios de aceitação

### Fase A — preparação, sem chamadas pagas
- [x] Identificar autenticação individual, papéis, idempotência e isolamento por conta já existentes na Lumi Music.
- [x] Identificar que o catálogo atual usa sessão Lumi Music e não oferece OAuth para aplicações externas.
- [x] Confirmar endpoint oficial de download Sonic e implementar o fluxo de exportação na branch de trabalho (sem deploy).
- [ ] Registar o cliente OAuth Lumi Studio e redirect URIs oficiais.
- [ ] Confirmar repositório, domínio e backend ativos do Lumi Studio.

### Fase B — autorização
- [x] Implementar fundação Authorization Code + PKCE, troca e revogação na branch (sem deploy).\n- [x] Criar página de login/consentimento em `oauth-consent.html` e `oauth-consent.js`; aguarda validação automatizada e registo do cliente real.\n- [ ] Ligar a página ao domínio oficial publicado e registar cliente/redirect URI reais.
- [ ] Testar tokens expirados/revogados, escopos insuficientes, replay e redirect URI inválido.
- [ ] Confirmar que a ligação não mistura sessões nem dados entre contas.

### Fase C — criação e acompanhamento
- [ ] Criar endpoints de geração e estado com escopos e idempotência.
- [ ] Aplicar regras Owner/cliente no servidor.
- [ ] Testar com mocks; não executar geração real até aprovação explícita do custo externo.

### Fase D — importação
- [ ] Implementar transferência segura por ID de faixa e autorização.
- [ ] Testar ficheiros inválidos, links expirados, MIME incorreto, limites e isolamento.
- [ ] Importar para projeto de teste e confirmar reprodução, edição e persistência.

### Fase E — multiplataforma
- [ ] Testar iPhone/Safari/PWA, Android, desktop e navegadores suportados.
- [ ] Testar reconexão, revogação, sessão expirada, rede interrompida e recuperação de tarefa.
- [ ] Revisão de segurança, privacidade, termos e custos antes de produção.

## 9. Dependências e limites atuais

- O repositório GitHub conectado e auditado nesta etapa é o da Lumi Music. A pesquisa da instalação GitHub atualmente ligada não encontrou um repositório Lumi Studio acessível.
- O projeto Cloudflare Pages chamado lumi-studio existe. A leitura do projeto mostra produção na branch main e um preview recente da branch foundation-alpha, publicado por trigger ad_hoc sem commit hash; a configuração consultada não expõe uma ligação Git nem Pages Functions. É necessário localizar/confirmar o repositório-fonte e a forma de publicação antes de integrar código.
- O backend Lumi Music usa sessão própria e ainda não possui o servidor OAuth descrito acima.
- A rota atual de geração é interna à Lumi Music, não uma API pública de integração.
- O endpoint de exportação MP3/WAV foi implementado na branch `architecture/lumi-studio-music-bridge`, mas depende da aplicação da migração D1 `0006_lumi_audio_download_requests`; não foi publicado nem ativado em produção.
- Este documento não significa que as aplicações já estejam ligadas. Define o contrato seguro para implementação quando backend e repositório Lumi Studio forem confirmados.

## 10. Decisão de arquitetura

Manter duas aplicações e duas identidades independentes, conectadas por autorização explícita e API com escopos mínimos. Lumi Studio pode iniciar geração e importar a faixa; Lumi Music continua autoridade sobre conta, permissões, motor, custos, créditos, tarefas e direitos de acesso ao áudio.

## 11. Política de quantidade de músicas para Owner

**Decisão atualizada em 2026-12-20:** a regra especial de uma única música por pedido para a conta Owner foi cancelada pelo utilizador. Owner deve continuar a receber as duas músicas normalmente geradas pelo motor Sonic, tal como definido no fluxo padrão. Não encaminhar Owner automaticamente para Producer, não reduzir resultados, não introduzir ocultação de segunda faixa nem alterar a experiência de clientes por causa dessa regra cancelada.

A comparação de custos e características entre Sonic e Producer deixa de ser requisito para cumprir uma saída única. Outros motores só poderão ser considerados por motivos independentes (qualidade, funcionalidades ou escolha explícita do utilizador), sem alterar a quantidade de resultados acordada.

## 12. Descoberta sobre exportação Sonic MP3/WAV (2026-12-20)

A documentação atual do endpoint Sonic `POST /api/v1/sonic/download` confirma:
- recebe `clip_id` e `formats` (mp3, m4a e/ou wav);
- custa 2 créditos do fornecedor por chamada, independentemente de pedir um ou vários formatos;
- responde 202 enquanto prepara os ficheiros, sem cobrar; repetir a mesma chamada após 202 é gratuito;
- responde 200 com `data.files[]`, contendo `format` e `file_url`;
- os ficheiros são servidos pela CDN do fornecedor e a documentação diz que os URLs são estáveis;
- clips antigos podem deixar de estar disponíveis para download.

**Implicação para a implementação:** não é necessário inventar conversão de áudio no browser. O adapter Sonic deve implementar a operação oficial de download e o backend deve acompanhar a tarefa, validar a propriedade do clip e devolver apenas formatos/links autorizados. Para evitar cobranças surpresa, a UI deve mostrar que MP3+WAV juntos custam os mesmos 2 créditos externos e recolher consentimento explícito quando aplicável antes de iniciar. A operação deve ser idempotente e não aceitar URLs arbitrárias.

A branch desta PR implementa a rota `POST /api/music/download` com: verificação de clip pertencente à conta para clientes; consentimento individual do Owner para os 2 créditos externos; débito único de 2 créditos Lumi para clientes; chave idempotente por conta; repetição da mesma operação após HTTP 202 sem novo débito; cache do resultado concluído; validação de HTTPS e dos formatos pedidos; devolução de ficheiros MP3/WAV. A UI oferece a ação MP3+WAV e repete a consulta a cada 25 segundos, respeitando o limite de chamadas. A migração D1 `0006_lumi_audio_download_requests` foi criada, mas ainda não foi aplicada ao banco. Os testes automatizados de sintaxe e a suíte completa passaram no GitHub Actions para o commit `ca5cf5970411f17edee445ba47851ff9f12e20a`. Nenhum download real ou chamada paga foi efetuado; não houve deploy. Para integração com Lumi Studio, será necessária uma rota OAuth dedicada que não exponha links do fornecedor diretamente.


## 13. Estado da exportação MP3/WAV na branch de implementação

- Endpoint interno: `POST /api/music/download`.
- Clientes: 2 créditos Lumi por pedido, descontados uma única vez; a conta deve possuir o clip.
- Owner: sem débito interno; confirmação explícita dos 2 créditos externos em cada pedido.
- MP3 e WAV podem ser solicitados juntos por uma única chamada, pelo mesmo custo externo.
- HTTP 202: o estado fica pendente; a repetição da mesma chave de idempotência não volta a debitar créditos.
- HTTP 200: devolve apenas ficheiros nos formatos pedidos, com URLs HTTPS recebidos do fornecedor.
- Falha de rede ou estado ambíguo: a operação fica bloqueada para reconciliação, sem incentivar nova cobrança.
- Migração `cloud-worker/migrations/0006_lumi_audio_download_requests.sql` criada; aplicação no D1 e deploy permanecem pendentes de aprovação e janela de publicação.
- A suíte `npm run check` e `npm test` passou no GitHub Actions para o commit `ca5cf5970411f17edee445ba47851ff9f12e20a`; alterações posteriores de documentação não modificam o runtime.
- A implementação atual destina-se ao frontend Lumi Music. A futura ligação OAuth Lumi Studio deverá ter endpoint de transferência separado, autorização por escopo e validação adicional de ficheiro/projeto.


## 14. Transferência segura OAuth de áudio (2026-12-21)

- `POST /api/integrations/v1/music/tracks/{id}/download` exige scope `music:download`, propriedade da faixa na conta ligada, formatos MP3/M4A/WAV e chave idempotente. Cliente reserva 2 créditos Lumi uma vez; Owner confirma expressamente o custo externo por operação.
- HTTP 202 mantém a mesma reserva e deve ser repetido com a mesma chave; a resposta concluída fornece apenas URLs relativas do próprio Lumi.
- `GET /api/integrations/v1/music/downloads/{request_id}/{format}` consulta a operação pela conta OAuth e faz streaming do ficheiro pelo Worker, sem revelar a URL do fornecedor.
- A transferência falha fechada até configurar `MUSICAPI_CDN_HOSTS` com os hosts CDN exatos, separados por vírgulas. Não há wildcard de domínio nem redirecionamentos seguidos; isso evita transformar o Worker num proxy aberto/SSRF.
- Não há URLs arbitrárias fornecidas pelo cliente, nem acesso a pedidos de exportação de outra conta.
- Nenhuma exportação real foi iniciada; migration 0006 continua não aplicada remotamente.

## 13. Recursos OAuth de leitura e geração (2026-12-21)

A etapa inclui:
- POST `/api/integrations/v1/music/generations` — recebe descrição ou letra, valida campos, fixa internamente o motor Sonic e a versão do modelo, exige `music:generate` e chave idempotente. Não aceita account_id, role, custo, modelo, privilégios ou quantidade de resultados do cliente.
- Clientes reservam créditos Lumi internos antes da chamada; Owner exige consentimento explícito do custo externo por pedido e reserva idempotente. Não foi realizada nenhuma chamada real durante o desenvolvimento.
- A resposta inicial é 202 Accepted com ID de tarefa e URL relativa de consulta. A regra padrão do Sonic de duas músicas por pedido permanece sem override.
- GET `/api/integrations/v1/music/library`, GET `/music/tracks/{id}` e GET `/music/generations/{id}` validam ownership por conta e scopes separados.
- As rotas de recursos OAuth rejeitam Origin de browser, aplicam rate limit e respondem sem cache.



Foram implementados na branch endpoints backend-to-backend com scopes específicos:
- GET `/api/integrations/v1/music/library` — lista apenas clips associados à conta autorizada.
- GET `/api/integrations/v1/music/tracks/{id}` — consulta metadados mínimos de uma faixa que pertença à conta.
- GET `/api/integrations/v1/music/generations/{id}` — consulta tarefas existentes apenas quando o ID está associado à conta; Owner e cliente usam tabelas de propriedade separadas.
- As rotas rejeitam chamadas com Origin de browser, validam token, grant, cliente e scope em cada pedido, aplicam rate limit e respondem sem cache.
- Não devolvem URLs do fornecedor nem aceitam IDs de conta, papel ou privilégios enviados no body.
- Foram adicionados testes unitários para isolamento por conta, papel, validação de identificadores e limite da listagem.

**Ainda não implementado:** POST de geração via OAuth, transferência/download OAuth e associação automática dos resultados do Owner à biblioteca. Nenhuma chamada paga foi executada e nenhum deploy/migration remota foi feito.

## 13. Implementação OAuth em branch (2026-12-21)

Foi adicionada à branch `architecture/lumi-studio-music-bridge` uma página independente de autorização:
- `oauth-consent.html`: interface responsiva com identidade visual Lumi, identificação da aplicação, explicação das permissões e ações explícitas para autorizar/negar.
- `oauth-consent.js`: aceita apenas pedidos com state válido, PKCE S256 e parâmetros obrigatórios; permite autenticação Owner ou Cliente usando os endpoints de sessão existentes; verifica a sessão antes de carregar os detalhes da aplicação; obtém nome e scopes validados pelo backend; só envia `consent_granted: true` quando a pessoa seleciona Autorizar.
- A negação retorna `error=access_denied` e o mesmo `state` para o redirect URI que o backend validou. O frontend não constrói o destino a partir de um URL arbitrário.
- A sessão permanece no armazenamento local já utilizado pela Lumi Music; passwords não são guardadas nem enviadas à aplicação cliente.
- O script da página foi incluído na verificação de sintaxe do projeto.

**Limitações ainda abertas:** não existe cliente OAuth Lumi Studio ativo nem redirect URI real confirmado; a página ainda não pode completar uma ligação de produção. O fluxo depende de o domínio publicado da Lumi Music estar na origem permitida pelo Worker. A migração 0007 continua sem aplicação remota. A geração, tarefas, biblioteca e transferência via OAuth continuam por implementar.


## 15. Verificação do projeto Lumi Studio no Cloudflare (2026-12-21)

Foi feita uma leitura somente de metadados do Cloudflare Pages e uma pesquisa nos repositórios GitHub acessíveis à instalação ligada.

**O que foi confirmado:**
- Existe um projeto Pages chamado `lumi-studio`, com subdomínio `lumi-studio-12r.pages.dev`.
- A implantação de produção consultada é um deploy manual (`ad_hoc`) na branch indicada como `main`, sem hash de commit e sem informação de repositório de origem.
- A implantação de preview mais recente também é `ad_hoc`, identificada como `foundation-alpha`, igualmente sem hash de commit.
- O projeto Pages consultado indica `uses_functions: false`; portanto, não há evidência nessa configuração de um backend Pages Functions ativo.
- A pesquisa dos repositórios instalados/localizáveis encontrou o repositório Lumi Music, mas não encontrou um repositório do Lumi Studio associado à conta/instalação disponível.

**Consequência técnica:**
- Não foi possível inspecionar o código-fonte, a arquitetura da timeline, o media bin, a autenticação ou o armazenamento do Lumi Studio.
- Não foram criados callback OAuth, armazenamento de tokens, rotas backend do Studio nem importador para a timeline. Implementá-los sem o código-fonte e sem o domínio/callback oficial seria especulativo e inseguro.
- O domínio Pages acima é um endereço confirmado do projeto, mas ainda não foi confirmado como domínio final aprovado para o OAuth. Não registar redirect URI nem criar client secret com base apenas nessa descoberta.
- A ligação entre aplicações permanece desativada. A API OAuth no lado Lumi Music continua em branch, e as migrations 0006/0007 não foram aplicadas remotamente.
- Nenhuma configuração, variável, secret, migration, publicação ou recurso Cloudflare foi alterado nesta verificação.

**Próximo passo técnico quando o código do Studio estiver acessível:** ligar o repositório correto à integração de trabalho, mapear a arquitetura real do editor e implementar callback server-side com PKCE, armazenamento cifrado/servidor dos tokens, refresh/revogação, importação de áudio com validação de MIME/tamanho/integridade e criação de asset real na biblioteca/timeline. Até lá, manter o PR em draft e não publicar.
