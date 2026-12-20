# Lumi Sophisticated — reconstrução limpa

## Objetivo
Reconstruir a experiência sofisticada da Lumi Music Studio AI a partir da versão estável, preservando os conceitos aprovados e descartando a implementação avançada que causou regressões de acesso/login.

## Regras de segurança
- Esta branch é isolada. A branch `main` permanece como produção estável.
- Não copiar os componentes/scripts da implementação avançada problemática.
- Não alterar autenticação, sessão, armazenamento de contas ou autorização sem testes específicos.
- Não apagar nem migrar músicas, utilizadores, créditos, assinaturas ou histórico.
- Não executar geração real, consumir créditos ou acionar provedores pagos durante testes.
- Não alterar regras comerciais existentes: créditos pagos acumulam; créditos promocionais podem ter regras próprias; Owner gera uma única versão por pedido e clientes mantêm as opções dos seus planos.
- Respeitar direitos autorais, privacidade, consentimento e licenças de provedores.

## Conceito de produto a preservar
1. Identidade Lumi: acabamento premium, escuro, dourado e elegante.
2. Home com espaço de player persistente e ações de reprodução/baixar.
3. Áreas próprias: Criar, My Music, Voice, Mixer e demais ferramentas existentes.
4. Cada área com linguagem visual/visuals próprios, sem sacrificar desempenho ou acessibilidade.
5. Informações secundárias recolhidas por padrão; controles e campos essenciais permanecem visíveis.
6. Experiência mobile-first, com atenção especial ao Safari/iPhone e aos campos de login.
7. Estado de reprodução consistente entre navegação e biblioteca.
8. Créditos, planos e permissões transparentes.

## Estado inicial da reconstrução
- [x] Criar branch isolada a partir do snapshot estável.
- [x] Documentar conceitos, limites de segurança e critérios de aceitação.
- [x] Criar camada visual nova, sem copiar o script da experiência avançada anterior.
- [x] Garantir ativação visual apenas depois de o gate de autenticação desaparecer.
- [ ] Validar automaticamente e testar manualmente o login em dispositivos móveis.
- [ ] Reconstruir e integrar os módulos seguintes por etapas.

## Estratégia de implementação
### Fase 0 — Base e inventário
- Partir do snapshot estável atual.
- Mapear DOM, estilos, scripts, autenticação, APIs, workers e testes.
- Registrar os contratos de interface e os fluxos críticos antes de desenhar novas camadas.

### Fase 1 — Fundação visual isolada
- Criar tokens e componentes visuais novos, sem sobrepor o login.
- Definir layout responsivo, navegação e estados de foco/teclado.
- Validar que o gate de acesso continua utilizável em viewport móvel.

### Fase 2 — Shell e navegação
- Implementar navegação e estrutura das áreas de forma incremental.
- Garantir que o player persistente não cubra conteúdo nem controles.
- Preservar IDs/contratos necessários às integrações existentes.

### Fase 3 — Player e biblioteca
- Integrar o player com a fonte real de faixas já existente.
- Testar play/pause, seek, mudança de faixa, estado vazio, erro e download.
- Não simular sucesso de reprodução quando o áudio não está disponível.

### Fase 4 — Ferramentas e criação
- Integrar Criar, Voice, Mixer e ferramentas existentes uma por vez.
- Usar mocks/stubs em testes; nenhum pedido pago real.
- Testar acessibilidade, validação e persistência de estado.

### Fase 5 — Verificação e liberação
- Testes automatizados, análise de console/erros, fluxos de login e regressão mobile.
- Deploy de preview e teste manual em Safari antes de qualquer promoção.
- Só propor merge em `main` depois de todos os critérios passarem.

## Critérios de aceitação obrigatórios
- O site abre e o login aparece sem camadas cobrindo os campos.
- E-mail e senha aceitam foco, digitação, colagem e submissão em mobile.
- Navegação entre áreas não perde sessão nem bloqueia controles.
- Player não cobre login, formulários ou conteúdo.
- Funcionalidades não anunciam sucesso sem confirmação real do serviço.
- Créditos e dados persistentes não são alterados pelos testes.
- Testes automatizados e build/deploy de preview concluem com sucesso.

## Regra de lançamento
A reconstrução permanece nesta branch até estar validada. A produção não será substituída por uma versão apenas visual ou parcialmente funcional.
