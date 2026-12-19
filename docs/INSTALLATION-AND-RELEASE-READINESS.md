# Lumi Music Studio AI — instalação e prontidão de lançamento

## Objetivo

O Lumi será distribuído primeiro como Progressive Web App (PWA), com uma única aplicação responsiva para iPhone, Android e computador. A PWA pode ser instalada a partir do navegador e aberta em modo de aplicação, sem passar pela App Store ou Play Store.

A distribuição por PWA não exige gerar um ficheiro IPA nem manter aplicações separadas para cada plataforma.

## Instalação no iPhone

Quando a versão web estiver publicada num endereço HTTPS estável:

1. Abrir o endereço do Lumi no Safari.
2. Tocar em Partilhar.
3. Escolher Adicionar à Tela de Início.
4. Confirmar o nome Lumi Studio e tocar em Adicionar.
5. Abrir o ícone do Lumi no ecrã inicial.

O manifesto deve manter `display: standalone`, nome curto, ícones adequados e escopo coerente com o caminho publicado. O HTML deve manter `viewport-fit=cover` e os metadados Apple. O Service Worker deve continuar a armazenar apenas o shell estático e nunca respostas autenticadas, dados de conta, chamadas API ou mídia cross-origin.

## Instalação em Android

Abrir o endereço HTTPS no Chrome ou navegador compatível e usar Instalar aplicação / Adicionar ao ecrã inicial. A disponibilidade e o texto exato da opção variam conforme o navegador.

## Instalação em computador

Abrir o endereço HTTPS num navegador compatível (por exemplo, Chrome ou Edge) e usar o ícone/opção Instalar aplicação na barra de endereço ou no menu do navegador.

## Requisitos antes de disponibilizar o instalador web

- Publicar o frontend numa origem HTTPS estável e confirmar o caminho-base da aplicação.
- Confirmar que o manifesto, os ícones PNG/SVG e o Service Worker respondem sem 404.
- Confirmar que o Service Worker é servido com escopo correto e atualiza a versão do shell.
- Testar instalação, abertura em modo standalone, atualização e remoção em iPhone real, Android real e computador.
- Testar navegação offline apenas para o shell; indicar claramente que login, sincronização e operações de servidor precisam de conexão.
- Confirmar que não há cache de respostas autenticadas, dados pessoais ou mídia remota.
- Verificar acessibilidade, safe areas, teclado virtual, orientação, zoom, contraste e alvos de toque.

## Limites desta distribuição

- A PWA é a via de instalação recomendada nesta fase; não é um IPA nativo assinado.
- Não é possível instalar uma PWA diretamente a partir de um ficheiro ZIP local: primeiro é necessário publicar a aplicação num endereço HTTPS.
- Não usar links de preview públicos como distribuição permanente.
- Não publicar produção nem alterar DNS, domínio, contas, secrets ou recursos Cloudflare sem validação apropriada.

## Três áreas deliberadamente reservadas para a etapa final

1. Cartões de crédito, pagamentos e qualquer integração financeira.
2. Geração real de música e chamadas que possam consumir créditos do fornecedor.
3. Geração, emissão ou exportação final de documentos.

Até essa etapa, os testes devem usar mocks, dados fictícios e verificações locais. Nenhum teste automatizado deve consultar saldo, criar música, executar stems/download/WAV pagos ou emitir documentos reais.

## Compatibilidade e qualidade

A interface deve permanecer utilizável em iPhone 11 e modelos posteriores, outros iPhones, Android e desktops. A mesma base PWA deve adaptar layout, navegação, formulários, painéis e áudio ao tamanho do ecrã. Testes automatizados não substituem validação física nos aparelhos.

## Estado técnico registado em 2026-12-19

- O repositório já contém `manifest.webmanifest`, metadados Apple no HTML, ícones e `sw.js`.
- O Service Worker observado faz cache do shell estático e ignora POST, API e mídia cross-origin.
- A instalação final ainda depende de publicação HTTPS e testes reais nos dispositivos.
- O GitHub Actions run #173 passou no commit `d2aba03e19f0bd7d59f83a5e5b506f479b1c3d04`.
- Inspeção read-only da configuração Workers Builds confirmou: a configuração de produção usa `root_directory = worker`, mas a configuração de Preview da branch `security/audit-accounts-files-engines` usa `root_directory = /` e `deploy_command = npx wrangler preview`. Os builds recentes de Preview falharam com essa raiz incorreta; o build mais recente estava em inicialização durante a inspeção.
- A configuração do Worker principal referencia o D1 de produção e não define um `preview_id` próprio; o Worker de biblioteca também referencia o mesmo D1 e usa um Service Binding para `lumi-music-api`. A API Cloudflare não encontrou configuração Workers Builds associada ao Worker `lumi-music-cloud-api`.
- Não alterei configuração remota nem implantei Preview. Corrigir apenas a raiz para `worker` poderia fazer a prévia usar dados/serviço de produção; antes disso é obrigatório preparar D1 e autenticação de Preview isolados, além de configurar a build do Worker de biblioteca.
- O PR #57 permanece draft e não foi mesclado.

Este documento é um plano de instalação e critérios de aceitação, não uma declaração de que a publicação ou os testes físicos já foram concluídos.

## Interface de instalação adicionada

A tela inicial de acesso agora apresenta uma secção “Instalar o aplicativo”. Em navegadores compatíveis com o evento de instalação, o botão chama o fluxo nativo de instalação; no iPhone, apresenta as instruções de Safari/Partilhar/Adicionar à Tela de Início. A interface não tenta criar um IPA nem promete instalação local antes de existir uma origem HTTPS publicada. A alteração aguarda a execução de CI no commit atual.


## Versão de sessão Owner

- A migração aditiva `cloud-worker/migrations/0003_owner_session_auth_version.sql` adiciona `auth_version` às sessões existentes com valor inicial 1.
- O Worker exige o marcador da migração 0003 para criar sessão Owner e compara a versão persistida com `LUMI_OWNER_AUTH_VERSION` em cada autenticação.
- Ao rodar a senha Owner, incrementar a variável de versão no mesmo release invalida as sessões Owner antigas sem tocar nas sessões de clientes.
- A migração ainda não foi aplicada ao D1 de produção; não fazer deploy do código antes de aplicar e verificar a migração.

## Segurança de backup local

A restauração de músicas permite `audioUrl` vazio quando a cópia de áudio está incluída no próprio backup, valida URLs remotos como HTTPS, restringe os MIME types de áudio aceitos e normaliza nomes para remover separadores de caminho e caracteres de controlo. A exportação/importação continua limitada por tamanho e quantidade. A alteração de código foi validada no GitHub Actions run #183: sintaxe e testes automatizados passaram; smoke test de produção foi ignorado no evento pull_request.


## Barreira temporária de custo — 2026-12-19

A API e a interface mantêm desativadas a consulta de créditos do fornecedor, a geração musical real e as operações pagas de stems/download/WAV. O Worker aplica um bloqueio incondicional (HTTP 423) antes de qualquer consulta de saldo, reserva de créditos ou chamada ao fornecedor. Não existe variável de ambiente para ativar essas rotas nesta fase. A barreira vale para Owner e contas de cliente e só deve ser removida na etapa final, após revisão de custos e autorização explícita.
