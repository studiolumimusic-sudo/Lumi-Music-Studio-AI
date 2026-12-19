# Lumi — arquitetura de contas, privilégios e créditos

## Objetivo
Separar o acesso do proprietário das contas de clientes sem interromper a autenticação legada nem ativar cobranças antes da hora.

## Modelo de identidade
- A conta proprietária tem identificador estável `lumi-owner-v1`, papel `owner` e plano interno `owner`.
- A conta proprietária recebe isenção de créditos internos do Lumi. Isso **não** elimina o custo cobrado pelo motor externo por cada geração.
- Cada cliente terá uma conta individual, com dados, sessões, plano e saldo próprios.
- O papel `owner` nunca será escolhido pelo formulário de registo nem poderá ser atribuído por um utilizador comum.
- A autenticação atual por senha partilhada continua preservada durante a migração. A senha atual não deve ser alterada como parte desta etapa.

## Segurança prevista para a ativação de contas
- Registo de clientes por convite até existir verificação de e-mail e recuperação de conta confiáveis.
- Senhas de clientes armazenadas somente como hash PBKDF2 com salt aleatório e custo configurável; nunca em texto simples.
- Sessões opacas de alta entropia, armazenadas apenas como hash no D1, com expiração e revogação.
- Verificação de autorização no servidor em cada operação. O navegador nunca decide papel, plano, saldo ou isenção.
- Limites de tentativas de login, tamanho de pedidos e proteção contra enumeração de e-mails.
- Dados da biblioteca e histórico isolados por identificador de conta.

## Planos e créditos
- O plano `owner` é interno e ilimitado em créditos Lumi.
- O plano `free` pode ser usado como base de entrada, com limites a definir antes da abertura pública.
- Os planos `creator` e `studio` ficam em rascunho, sem preços, checkout ou cobranças ativadas.
- O livro-razão `lumi_credit_ledger` é a fonte de verdade para créditos Lumi. Cada movimento exige chave de idempotência.
- Saldo e custo do fornecedor (MusicAPI ou outro motor) são conceitos separados. Uma geração só poderá ser iniciada se a política da conta permitir e houver cobertura de custo do fornecedor.
- Eventos de pagamento devem ser verificados no servidor, processados uma única vez e nunca aceites a partir de uma confirmação enviada pelo navegador.

## Migração e compatibilidade
- A migração é aditiva: cria tabelas de contas, sessões, convites, planos, subscrições e livro-razão.
- A linha de proprietário é criada com o identificador já usado pela biblioteca atual, preservando a associação dos dados existentes.
- Nenhuma conta de cliente é criada automaticamente e nenhum pagamento ou pedido MusicAPI é executado por esta migração.
- A autenticação individual, a interface administrativa e a integração de pagamentos só serão ativadas depois de implementar e testar as rotas e a autorização ponta a ponta.

## Estado desta etapa
Fundação de dados preparada. Não declarar contas individuais, registo, cobrança ou isenção de geração como ativos até as rotas de autenticação, o isolamento por conta, a autorização de geração e os testes de integração estarem concluídos.
