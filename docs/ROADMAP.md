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
