# Lumi Music Studio AI — instalação e prontidão de lançamento

**Revisão:** 2026-12-19  
**Branch de trabalho:** \`security/audit-accounts-files-engines\`  
**PR #57:** aberto, draft e não mesclado.

## Distribuição prevista

O Lumi será distribuído primeiro como Progressive Web App (PWA): uma aplicação web responsiva para iPhone, Android e computador. Não é necessário publicar na App Store ou Play Store para instalar uma PWA, mas é obrigatório publicar a aplicação num endereço HTTPS estável.

A PWA não é um IPA nativo assinado. Não existe nesta fase um ficheiro IPA para instalação direta.

## Instalação no iPhone

Depois da publicação HTTPS aprovada:

1. Abrir o endereço do Lumi no Safari.
2. Tocar em Partilhar.
3. Escolher Adicionar à Tela de Início.
4. Confirmar o nome Lumi Studio e tocar em Adicionar.
5. Abrir o ícone no ecrã inicial.

## Instalação em Android

Depois da publicação HTTPS, abrir o endereço num navegador compatível, normalmente Chrome, e usar Instalar aplicação ou Adicionar ao ecrã inicial. A opção disponível depende do navegador e dos critérios de instalação.

## Instalação em computador

Abrir o endereço HTTPS num navegador compatível, como Chrome ou Edge, e usar a opção Instalar aplicação no menu ou na barra de endereço.

## Estado técnico verificado na branch

- \`index.html\` inclui viewport com \`viewport-fit=cover\`, metadados Apple, manifesto e registo do Service Worker.
- \`manifest.webmanifest\` usa caminhos relativos, nome Lumi Studio e modo \`standalone\`.
- Os ícones declarados no manifesto existem na branch: PNG 192×192 e SVG escalável. O Apple touch icon PNG também existe.
- \`sw.js\` usa cache versionado, restringe pedidos armazenados a GET same-origin e ignora pedidos API e mídia cross-origin.
- A interface tem safe areas, navegação móvel, alvos de toque, foco visível e suporte a \`prefers-reduced-motion\`.
- O botão de instalação apresenta o prompt nativo quando o navegador emite `beforeinstallprompt`, trata a escolha do utilizador e confirma a instalação por `appinstalled`; no iPhone, apresenta as instruções de Safari (Partilhar → Adicionar à Tela de Início), pois o Safari iOS não usa o mesmo prompt Chromium.
- O script de verificação estática valida sintaxe do JavaScript inline, manifesto, existência dos ícones, metadados de instalação, prompt/estado de instalação, instruções iPhone, Service Worker e requisitos móveis básicos.
- GitHub Actions run #228 passou no head \`7532d7c903d72527be1ae7b31cb0a4533909dbc9\`: validação de sintaxe e testes automatizados concluídos com sucesso. O smoke test de produção foi ignorado por ser pull_request.

## O que ainda não foi validado

- A versão atual da branch ainda não foi publicada num endereço HTTPS estável.
- Não foi testada instalação, atualização, abertura standalone, remoção ou comportamento offline em iPhone real, Android real ou computador.
- Não foi feita validação física específica no iPhone 11.
- A presença de ícone 192×192 e SVG não substitui a verificação dos critérios de instalação de cada navegador; confirmar os requisitos atuais do Chrome/Android antes de anunciar instalação suportada.
- A navegação offline deve servir apenas o shell estático. Login, sincronização e operações de servidor precisam de conexão.
- Testes automatizados não substituem inspeção de teclado virtual, orientação, zoom, safe areas, contraste, acessibilidade e alvos de toque em aparelhos reais.

## Bloqueador de Preview Cloudflare

A configuração de Workers Builds observada para a Preview usa \`root_directory = /\`, enquanto a configuração de produção usa \`root_directory = worker\`; os builds recentes de Preview falharam. O Worker principal referencia o D1 de produção sem um \`preview_id\` separado. O Cloud Worker também referencia o mesmo D1 e usa Service Binding para o Worker principal. Não foi encontrada configuração Workers Builds própria para o Worker cloud.

Não corrigir apenas a raiz de build para \`worker\`: isso pode ligar uma Preview aos recursos de produção. Antes de qualquer Preview, é necessário preparar D1 e autenticação isolados, configurar os dois Workers e verificar que nenhum secret, banco ou binding produtivo é reutilizado. Como medida temporária, os Preview builds do Worker principal e o auto-build desta branch foram desativados na configuração Workers Builds; produção, bindings e D1 permaneceram inalterados. O detalhe e a validação dessa pausa constam na secção abaixo.

## Migração e release

A migração \`cloud-worker/migrations/0003_owner_session_auth_version.sql\` foi criada para adicionar \`auth_version\` às sessões Owner. A inspeção read-only confirmou a migração 0002 aplicada no D1 de produção; a 0003 ainda não foi aplicada. O Worker que exige a coluna não deve ser implantado antes da aplicação e verificação coordenadas da migração.

Não fazer deploy de produção, alterar DNS/domínio, secrets, banco D1 ou configuração Cloudflare sem revisão e autorização operacional explícita.

## Três áreas reservadas para a etapa final

1. Cartões de crédito, pagamentos e integrações financeiras.
2. Geração real de música e chamadas que possam consumir créditos do fornecedor.
3. Geração, emissão e exportação final de documentos.

Até essa etapa, usar apenas mocks, dados fictícios e verificações locais. Não consultar saldo do fornecedor, gerar música, executar stems/download/WAV pagos ou emitir documentos reais.

## Critérios de aceitação antes de lançamento

- [ ] Ambiente Preview isolado de produção para os dois Workers.
- [ ] Migração 0003 aplicada e verificada num procedimento autorizado.
- [ ] Build e testes de Preview concluídos sem acesso a dados ou secrets produtivos.
- [ ] Frontend publicado numa origem HTTPS estável e com caminho-base confirmado.
- [ ] Manifesto, ícones e Service Worker respondem sem 404 e com escopo correto.
- [ ] Instalação e atualização testadas em iPhone 11, Android e computador.
- [ ] Troca de conta, logout, backup/restore e sincronização testados em contas separadas.
- [ ] Revisão de privacidade, licenças, direitos autorais, imagem/voz e termos dos fornecedores concluída.
- [ ] Operações financeiras, geração e documentos só ativadas na etapa final, com autorização explícita.

**Estado operacional:** PR #57 continua draft, aberto e não mesclado. Não houve deploy, alteração D1, alteração de secrets ou chamada à MusicAPI.

## Proteção temporária dos builds de Preview — 2026-12-19

A inspeção read-only da configuração Cloudflare confirmou que o Worker principal estava com Preview builds habilitados, mas a configuração de build da branch de segurança apontava para a raiz \`/\`, enquanto a configuração de produção usa \`worker\`. A configuração do Cloud Worker não tem Workers Builds próprios e os dois serviços usam bindings de produção no ambiente principal. O Cloudflare API também mostrou que os últimos builds da branch falharam antes de gerar um Preview novo.

Para impedir novas tentativas de build/deploy com a configuração incompleta, os Preview builds do Worker principal foram temporariamente desabilitados na configuração de Workers Builds e o auto-build da Preview da branch \`security/audit-accounts-files-engines\` foi desligado. A configuração de produção, o Worker ativo, os bindings de produção e o D1 não foram alterados. O Cloud Worker já estava com Preview builds desabilitados.

Esta é uma pausa de segurança, não a solução final de staging. Antes de reativar Preview, criar e verificar um D1 separado, disponibilizar um Worker de autenticação de staging dedicado, apontar os dois Workers de Preview para recursos exclusivamente de staging e validar que nenhuma chamada ou credencial alcança produção. O Preview antigo não deve ser usado para testes com dados reais enquanto essa verificação não estiver concluída.

