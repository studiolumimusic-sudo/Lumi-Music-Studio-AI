# Lumi Music Studio AI — auditoria de segurança e direitos

**Revisão:** 2026-12-19  
**Branch principal:** `main`  
**PRs integrados:** #57 (autenticação e idempotência), #58 (papéis e Central de Direitos), #59 (entrada Owner oculta).

## Resumo executivo

A aplicação mantém uma conta Owner ativa e ainda não tem contas de clientes registadas. A autenticação é validada no backend; o acesso Owner usa sessão opaca, persistida por hash, com expiração, revogação e versão. Os clientes usam credenciais individuais e contas aprovadas. A biblioteca em nuvem filtra os registos pelo identificador da conta autenticada.

A entrada normal mostra o acesso do utilizador. O formulário Owner fica oculto e só é apresentado quando o proprietário abre o endereço com o parâmetro `?owner=1`. Esse parâmetro controla apenas a apresentação da interface: não substitui a senha nem a validação da sessão Owner no servidor.

## Contas e banco de dados de produção

- D1 `lumi-music-cloud`: migrações `0002_lumi_accounts_and_billing`, `0003_owner_session_auth_version` e `0004_owner_generation_requests` aplicadas e verificadas.
- A tabela `lumi_accounts` restringe os papéis a `owner` e `customer`; o plano Owner está associado ao papel Owner.
- Consulta de produção em 2026-12-19: uma conta Owner ativa (`lumi-owner-v1`), zero contas de cliente, uma sessão Owner ativa e zero sessões de clientes ativas.
- O Worker principal aceita explicitamente apenas os papéis `owner` e `customer`; qualquer papel inesperado falha fechado.
- As rotas administrativas exigem papel Owner. A alteração de senha de cliente rejeita a sessão Owner.
- A senha Owner e a chave do fornecedor permanecem como bindings secretos no Cloudflare; os seus valores não foram lidos nem copiados para o repositório.

## Isolamento da biblioteca e dados

- O Cloud Worker verifica a sessão através do Service Binding do Worker principal e valida que o papel devolvido é `owner` ou `customer`.
- Projetos, ideias, exclusões e tombstones são filtrados pelo identificador autenticado em `owner_id`.
- Testes automatizados cobrem leitura por conta, colisões de IDs, exclusão entre contas, limites de corpo e rejeição de papéis inválidos.
- O frontend separa armazenamento local por conta e protege operações assíncronas contra resultados atrasados após troca de sessão.
- Limite residual: não foi feito um teste dinâmico com duas contas reais de clientes, porque ainda não existem contas de clientes em produção.

## Workers de produção

- `lumi-music-api`: versão 28 implantada a 100%, com validação explícita de papéis.
- `lumi-music-cloud-api`: versão 11 implantada a 100%, com validação do papel no serviço de biblioteca.
- Os bindings produtivos existentes foram preservados: D1, service binding, rate limiter, variáveis públicas e secrets.
- GitHub Actions run #253 passou após os deploys, incluindo sintaxe, testes automatizados e smoke test dos limites de segurança em produção.
- Nenhuma geração, consulta de saldo do fornecedor ou operação paga foi executada durante esta etapa.

## Entrada Owner e clientes

- A entrada principal apresenta login de utilizador e registo apenas por convite.
- O formulário Owner fica oculto por padrão e só aparece com `?owner=1`.
- A autorização real continua no backend: o parâmetro de URL não concede privilégios.
- A criação de contas exige convite válido, e-mail correspondente e aprovação do proprietário.
- A base de dados ainda não contém clientes.

## Central de Direitos, Privacidade e Uso Responsável

A central pública `/legal/` e a área interna do estúdio disponibilizam leitura e download de:
- Termos de utilização.
- Guia de direitos autorais e conteúdo gerado por IA.
- Aviso de privacidade e proteção de dados.
- Modelo de autorização de voz, imagem e interpretação.
- Regras de utilização responsável.

**Limite legal importante:** estes textos são uma base operacional inicial, não aconselhamento jurídico nem garantia de conformidade. Antes da abertura comercial, é necessário rever os documentos com profissional habilitado, confirmar a entidade jurídica responsável, bases legais, prazos de conservação, subprocessadores, transferências internacionais, canais de exercício de direitos e condições comerciais do fornecedor de IA.

## Publicação e privacidade

- O repositório GitHub continua público e os ficheiros estáticos servidos pelo GitHub Pages podem ser consultados sem autenticação.
- A autenticação protege as operações da API e os dados da biblioteca; não oculta o HTML, JavaScript, CSS nem os documentos legais públicos.
- Não foi alterada a visibilidade do repositório nem migrada a hospedagem estática para uma origem com autenticação server-side.
- Não foram identificados ficheiros `.env` no inventário de caminhos do repositório. Isto não substitui uma auditoria independente de segredos e histórico Git.

## PWA e testes

- A PWA mantém instalação pelo Safari e funcionamento pelo navegador no computador.
- O Service Worker foi atualizado para `lumi-shell-v4`, invalidando o cache anterior e permitindo obter a nova interface.
- O utilizador confirmou que a experiência no iPhone funciona; a verificação física mais recente não foi repetida por esta auditoria.
- GitHub Actions run #253: sintaxe, testes automatizados e smoke test de produção concluídos com sucesso.
- GitHub Actions run #255: sintaxe e testes automatizados concluídos com sucesso para a alteração da entrada Owner/cache PWA.
- Acessibilidade, segurança e compatibilidade devem continuar a ser reavaliadas quando forem introduzidos novos módulos.

## Limites mantidos fora desta etapa

1. Cartões, pagamentos, checkout e integrações financeiras.
2. Emissão, documentação administrativa e exportação final.
3. Consulta de saldo do fornecedor e operações pagas de stems/download/WAV, ainda bloqueadas até validação de custo, idempotência e reconciliação.
4. Geração para contas de cliente, ainda desativada nesta fase.
5. Privacidade integral dos ficheiros estáticos: continua pendente e não é condição para a autenticação das APIs, mas deve ser resolvida antes de uma distribuição que exija ocultar o código ou a interface.

## Riscos residuais

- Dados Owner locais no navegador não são cifrados por uma chave independente; proteger o perfil e o dispositivo continua essencial.
- Os payloads de projetos e ideias ainda usam JSON genérico; schemas profundos e versionados devem ser reforçados antes de ampliar a base de utilizadores.
- Links externos de áudio podem expirar segundo a política do fornecedor.
- Testes automatizados e smoke tests não substituem pentest independente, teste dinâmico entre contas reais ou revisão jurídica.
- A disponibilidade e retenção de dados nos fornecedores externos dependem dos contratos e políticas desses fornecedores.

**Conclusão:** autenticação, separação por papel, isolamento da biblioteca e orientações públicas de direitos foram reforçados e testados. O site estático e o repositório continuam públicos. Cartões, pagamentos e documentos administrativos permanecem intencionalmente fora do escopo.


## Atualização após PR #61 — fronteiras de geração e créditos

Esta secção prevalece sobre as referências anteriores que indicavam que a geração de clientes e a consulta de saldo Lumi estavam desativadas.

- A rota de créditos permite ao cliente autenticado consultar apenas o saldo da sua própria conta no livro-razão Lumi (source: lumi). Não chama a API do fornecedor.
- A geração de clientes está habilitada com reserva de créditos Lumi antes da chamada ao fornecedor, chave de idempotência, associação da tarefa à conta e devolução/regularização de créditos conforme os estados de falha/conclusão já implementados.
- Saldo insuficiente é rejeitado antes de qualquer chamada ao fornecedor.
- A consulta de saldo do fornecedor continua bloqueada para Owner até a etapa de revisão de custos.
- A geração Owner continua protegida por consentimento explícito por pedido e reserva persistente de idempotência em D1.
- Stems, download e processamento avançado pagos continuam bloqueados; os respetivos controlos foram retirados da interface ativa nesta etapa.
- Testes automatizados simulam o fornecedor; não foi realizada geração paga, consulta de saldo do fornecedor nem consumo real de créditos.
- As contas de cliente continuam dependentes de convite, aprovação e concessão manual de créditos pelo Owner. A ativação da rota não cria clientes nem lhes atribui saldo.
\n\n## Atualização após integração de stems — 2026-12-19\n\nEsta atualização substitui a secção anterior que mantinha stems bloqueados.\n\n- Separação básica de voz/instrumental está integrada pelo endpoint MusicAPI `/sonic/stems/basic`, com custo atual documentado de 30 créditos.\n- Separação avançada multi-faixas está integrada pelo endpoint `/sonic/stems/full`, com custo atual documentado de 75 créditos.\n- Clientes autenticados pagam os mesmos valores em créditos Lumi internos, reservados antes da chamada e associados à tarefa da própria conta. Saldo insuficiente impede a chamada. O polling usa a rota autenticada de tarefas; falhas confirmadas devolvem os créditos.\n- Owner precisa confirmar expressamente o custo em cada pedido; a chave de idempotência e a reserva persistente em D1 impedem repetição acidental.\n- Se a ligação ao fornecedor falhar sem confirmação do resultado, a reserva fica retida por segurança e a interface avisa para não repetir o pedido.\n- Downloads MP3/WAV e exportações finais do fornecedor continuam bloqueados para a etapa final.\n- Referências de custo verificadas: https://musicapi.ai/pricing e https://musicapi.ai/docs/guides/output-endpoints. Os preços podem mudar; rever antes de alterar os custos Lumi.\n- Os testes usam respostas simuladas. Não foi executada separação real nem consumidos créditos do fornecedor nesta implementação.\n

## Isolamento de áudio por conta

A migração 0005 cria o registo de clip IDs associados à conta cliente que concluiu a tarefa de geração. A rota de stems valida esse vínculo antes de chamar o fornecedor. Os clips de outra conta, sem registo ou ainda não sincronizados são rejeitados. A associação é gravada quando a consulta autenticada da tarefa confirma a conclusão da geração.


## Consulta de saldo do fornecedor — atualização 2026-12-19

O Owner pode agora consultar manualmente o saldo do fornecedor MusicAPI através da rota autenticada de leitura. A consulta usa GET /api/v1/get-credits, mostra créditos de subscrição e extra e não inicia geração, separação, download nem consome créditos. A geração e os stems continuam a exigir confirmação explícita do custo por pedido para Owner; a consulta de saldo não substitui esse consentimento.
