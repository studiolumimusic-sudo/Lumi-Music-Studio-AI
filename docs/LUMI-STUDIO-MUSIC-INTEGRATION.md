# Lumi Music ↔ Lumi Studio — integração entre produtos

**Estado:** proposta técnica / contrato de integração; ainda não implementado.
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
- Owner mantém a regra especial da Lumi Music: uma única versão/áudio por pedido e sem cobrança interna Lumi.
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

Importar primeiro o formato efetivamente disponibilizado pelo fornecedor. MP3/WAV, conversão, sample rate e bit depth só podem ser anunciados após confirmação do endpoint real e testes. A exportação MP3/WAV atual da Lumi Music continua pendente.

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
- [x] Identificar que download/exportação MP3/WAV permanece bloqueado/pendente.
- [ ] Registar o cliente OAuth Lumi Studio e redirect URIs oficiais.
- [ ] Confirmar repositório, domínio e backend ativos do Lumi Studio.

### Fase B — autorização
- [ ] Implementar consentimento, Authorization Code + PKCE, troca e revogação.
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
- Exportação final MP3/WAV continua pendente e bloqueada na rota atual.
- Este documento não significa que as aplicações já estejam ligadas. Define o contrato seguro para implementação quando backend e repositório Lumi Studio forem confirmados.

## 10. Decisão de arquitetura

Manter duas aplicações e duas identidades independentes, conectadas por autorização explícita e API com escopos mínimos. Lumi Studio pode iniciar geração e importar a faixa; Lumi Music continua autoridade sobre conta, permissões, motor, custos, créditos, tarefas e direitos de acesso ao áudio.

## 11. Atualização da avaliação de motores Owner (2026-12-20)

A documentação atual do fornecedor confirma:
- Sonic create: 20 créditos por tarefa e 2 músicas por pedido.
- Producer (Google Lyria 3 Pro): 12 créditos por tarefa e 1 música por pedido.
- Producer disponibiliza criação e consulta de tarefa; a exportação MP3/WAV do Producer é uma operação separada de 2 créditos.
- Producer usa os campos `sound` e `lyrics`; não oferece um campo formal equivalente a `vocal_gender`. A documentação também informa que `make_instrumental` é ignorado; para instrumental é necessário instruir explicitamente “instrumental, no vocals” no prompt.
- A API Sonic atual não documenta um parâmetro que reduza a saída a uma faixa.

**Recomendação técnica provisória:** manter Sonic como motor padrão dos clientes, preservando a entrega de duas opções; usar Producer como motor Owner para cumprir uma música por pedido, se os testes de qualidade e adequação musical forem aprovados. O backend deve aplicar a escolha Owner no servidor e a interface deve explicar eventuais limitações de controlo vocal do Producer. Nunca confiar no engine_id enviado pelo browser para contornar a regra de papel.

**Custos:** a tarifa pública documentada é 12 créditos do fornecedor por geração Producer e 2 créditos adicionais por tarefa de download/exportação. A regra Owner de não pagar créditos internos Lumi não elimina custos do fornecedor; cada operação externa continua sujeita ao consentimento explícito antes de ser enviada.

**Não executado:** não foi feita nenhuma geração real, download pago, alteração de credenciais ou chamada de API de produção. A recomendação acima baseia-se na documentação do fornecedor e precisa de validação de qualidade com autorização explícita para consumir créditos. Fontes consultadas: Producer API Overview (https://docs.musicapi.ai/producer-api-overview) e Credits Usage Guide (https://docs.musicapi.ai/credits-usage-guide).

## 12. Descoberta sobre exportação Sonic MP3/WAV (2026-12-20)

A documentação atual do endpoint Sonic `POST /api/v1/sonic/download` confirma:
- recebe `clip_id` e `formats` (mp3, m4a e/ou wav);
- custa 2 créditos do fornecedor por chamada, independentemente de pedir um ou vários formatos;
- responde 202 enquanto prepara os ficheiros, sem cobrar; repetir a mesma chamada após 202 é gratuito;
- responde 200 com `data.files[]`, contendo `format` e `file_url`;
- os ficheiros são servidos pela CDN do fornecedor e a documentação diz que os URLs são estáveis;
- clips antigos podem deixar de estar disponíveis para download.

**Implicação para a implementação:** não é necessário inventar conversão de áudio no browser. O adapter Sonic deve implementar a operação oficial de download e o backend deve acompanhar a tarefa, validar a propriedade do clip e devolver apenas formatos/links autorizados. Para evitar cobranças surpresa, a UI deve mostrar que MP3+WAV juntos custam os mesmos 2 créditos externos e recolher consentimento explícito quando aplicável antes de iniciar. A operação deve ser idempotente e não aceitar URLs arbitrárias.

A rota Lumi `/api/music/download` continua atualmente bloqueada com HTTP 423; esta descoberta técnica não altera a produção nem ativa o endpoint. Nenhum download real foi solicitado. Fonte: https://docs.musicapi.ai/download.
