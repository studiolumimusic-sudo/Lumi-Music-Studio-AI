# Lumi Music Studio AI — Roadmap oficial

**Marca:** Lumi Music Studio AI  
**Assinatura:** Where purpose meets melody  
**Visual:** preto/grafite e dourado; prioridade para iPhone 11, com layout responsivo para computador e Android.

## Objetivo
Construir um estúdio musical digital com geração de músicas, ferramentas vocais, separação de faixas, mixagem e biblioteca.

## Regras fundamentais
- A chave MusicAPI fica exclusivamente em segredo do backend (`MUSICAPI_KEY`).
- Nunca colocar chaves em HTML, JavaScript do navegador, arquivos públicos ou commits.
- Desenvolver numa branch separada; preservar a versão publicada até validar a nova.
- Não marcar ferramentas como funcionais antes de integrar e testar.
- Usar vozes de terceiros somente com autorização.

## Módulos planejados
1. **Music Creator / Music Engine:** criação por descrição ou letra própria, título, estilo, idioma, tipo vocal e seleção de modelo.
2. **Voice Lab:** personas vocais autorizadas, vozes masculinas/femininas, duetos e harmonias conforme suporte efetivo da API.
3. **Stem Studio:** separação vocal/instrumental e stems avançados.
4. **Show Mode:** objetivo de produzir cinco entregas alinhadas: Full Mix; Instrumental; Voz principal + backing vocals; Voz principal isolada; Backing vocals isolados. A viabilidade exata será validada com stems disponíveis e processamento adicional, sem prometer saídas não fornecidas.
5. **Studio Mixer:** edição, efeitos, mixagem e masterização, conforme motor e APIs integrados.
6. **My Music:** biblioteca, histórico, favoritos, versões e metadados.
7. **Exportação:** MP3/WAV conforme endpoints disponíveis.
8. **Contas e créditos:** autenticação, limites, saldo e planos numa fase posterior.
9. **Idiomas:** português e inglês primeiro; espanhol, francês, chinês e árabe em etapas posteriores.

## Arquitetura
- Frontend web/PWA responsivo.
- Backend intermediário (Cloudflare Worker planejado) para chamadas autenticadas à MusicAPI.
- Segredo configurado no painel do provedor de backend, nunca no GitHub.
- Fluxo assíncrono: iniciar geração, receber task ID, consultar status, apresentar áudio.
- Persistência de biblioteca será planejada depois da primeira integração real.

## Ordem de execução
1. Auditoria e correção da estrutura atual/PWA.
2. Backend seguro e configuração de segredo.
3. Geração musical e consulta de tarefas.
4. Reprodução, biblioteca e exportação.
5. Personas vocais e recursos de voz.
6. Stems e validação do Show Mode.
7. Mixer e ferramentas avançadas.
8. Testes no iPhone 11; depois idiomas, contas e modelo comercial.

## MusicAPI — integração inicial
- Base: `https://api.musicapi.ai`
- Criar: `POST /api/v1/sonic/create`
- Consultar: `GET /api/v1/sonic/task/{task_id}`
- Autorização: Bearer token no backend.
- Modos: letra própria (`custom_mode: true`) e descrição (`custom_mode: false`).
- O serviço é assíncrono; consultar até estado final.
- Valores de créditos e disponibilidade de modelos devem ser lidos na documentação/conta atual, pois podem variar e há páginas da documentação com informações divergentes.

## Critérios de conclusão
Cada etapa precisa de integração real, tratamento de erros e teste no dispositivo-alvo. A chave nunca pode aparecer no código público.


## Estado consolidado — 2026-12-19

A roadmap acima descreve a visão original. O estado atual dos módulos está documentado abaixo e prevalece sobre as fases antigas:

- Music Creator: integrado ao MusicAPI Sonic; criação por letra ou descrição, catálogo de motor e consulta assíncrona de tarefas.
- Geração para Owner: ativa com confirmação explícita do custo por pedido e registo idempotente persistente.
- Geração para clientes: ativa no backend e na interface com reserva de créditos Lumi por conta, saldo insuficiente bloqueado antes da chamada e associação da tarefa à conta. Clientes dependem de convite, aprovação e saldo concedido pelo Owner.
- Voice Lab: gravação/importação e reprodução local; não inclui clonagem nem síntese de voz de terceiros.
- Editor de áudio e Mixer: ferramentas locais gratuitas para recorte, volume, fades, pré-visualização e mixagem WAV com limites de memória/duração. A validação prática final no iPhone continua pendente.
- My Music: projetos, ideias, músicas guardadas, biblioteca local/cloud e backup/recuperação.
- Central de Direitos: documentos operacionais públicos disponíveis; revisão jurídica profissional ainda necessária antes da abertura comercial.
- Stem Studio, Show Mode e processamento avançado cobrado pelo fornecedor: não ativos nesta etapa; requerem integração, consentimento de custo, idempotência e reconciliação.
- Cartões, pagamentos, checkout, documentos administrativos e exportações finais: reservados para a última etapa, conforme decisão do proprietário.
- PWA: publicada em GitHub Pages e responsiva para iPhone e computador; não é uma aplicação nativa da App Store.

Não foram executadas gerações reais, consultas de saldo do fornecedor nem consumidos créditos durante esta atualização.
\n\n## Atualização após integração de stems — 2026-12-19\n\nEsta atualização substitui a secção anterior que mantinha stems bloqueados.\n\n- Separação básica de voz/instrumental está integrada pelo endpoint MusicAPI `/sonic/stems/basic`, com custo atual documentado de 30 créditos.\n- Separação avançada multi-faixas está integrada pelo endpoint `/sonic/stems/full`, com custo atual documentado de 75 créditos.\n- Clientes autenticados pagam os mesmos valores em créditos Lumi internos, reservados antes da chamada e associados à tarefa da própria conta. Saldo insuficiente impede a chamada. O polling usa a rota autenticada de tarefas; falhas confirmadas devolvem os créditos.\n- Owner precisa confirmar expressamente o custo em cada pedido; a chave de idempotência e a reserva persistente em D1 impedem repetição acidental.\n- Se a ligação ao fornecedor falhar sem confirmação do resultado, a reserva fica retida por segurança e a interface avisa para não repetir o pedido.\n- Downloads MP3/WAV e exportações finais do fornecedor continuam bloqueados para a etapa final.\n- Referências de custo verificadas: https://musicapi.ai/pricing e https://musicapi.ai/docs/guides/output-endpoints. Os preços podem mudar; rever antes de alterar os custos Lumi.\n- Os testes usam respostas simuladas. Não foi executada separação real nem consumidos créditos do fornecedor nesta implementação.\n

## Consulta de saldo do fornecedor — atualização 2026-12-19

O Owner pode agora consultar manualmente o saldo do fornecedor MusicAPI através da rota autenticada de leitura. A consulta usa GET /api/v1/get-credits, mostra créditos de subscrição e extra e não inicia geração, separação, download nem consome créditos. A geração e os stems continuam a exigir confirmação explícita do custo por pedido para Owner; a consulta de saldo não substitui esse consentimento.
