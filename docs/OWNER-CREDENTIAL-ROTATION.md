# Rotação segura da credencial Owner

## Estado

A sessão Owner é opaca, armazenada por hash no D1, expira e pode ser revogada no logout. A credencial compartilhada `LUMI_ACCESS_PASSWORD` é um secret do Worker e não pode ser lida pelo código da aplicação. Por isso, a rotação do secret e a revogação das sessões Owner são duas ações operacionais coordenadas.

## Procedimento obrigatório

1. Preparar uma nova senha Owner forte e única, sem a enviar por chat, issue, commit ou log.
2. Substituir o secret `LUMI_ACCESS_PASSWORD` pelo novo valor no Worker de produção. Não colocar o valor em `wrangler.toml`, código, issue ou log.
3. Incrementar `LUMI_OWNER_AUTH_VERSION` (por exemplo, de `1` para `2`) na configuração versionada do Worker e implantar a versão aprovada. O valor não é secreto; a senha continua sendo secret.
4. A migração `0003_owner_session_auth_version.sql` precisa estar aplicada antes de ativar o código que exige `auth_version`. A migração adiciona a coluna com valor inicial 1, preservando sessões atuais até que a versão seja incrementada.
5. Confirmar por teste de autenticação que sessões da versão anterior recebem 401 e que uma nova sessão criada com a nova senha funciona.
6. Guardar a nova senha num gestor de palavras-passe; nunca a guardar no repositório.

## Limitações

- A rotação invalida sessões Owner anteriores pela comparação entre `lumi_account_sessions.auth_version` e `LUMI_OWNER_AUTH_VERSION`; sessões de clientes permanecem intactas.
- O valor da versão deve ser incrementado em toda rotação de senha. Reutilizar a versão anterior não invalida sessões.
- A migração é aditiva e mantém as sessões existentes na versão 1 até a rotação.
- Não executar esta rotação agora: este documento é um procedimento operacional, não autorização para mudar credenciais de produção.

## Evidência de schema

A inspeção read-only de D1 em 2026-12-19 confirmou as tabelas `lumi_accounts`, `lumi_account_sessions` e a migração `0002_lumi_accounts_and_billing`. A migração aditiva `0003_owner_session_auth_version.sql` foi criada no repositório, mas ainda não foi aplicada ao D1 de produção. O login Owner falha fechado até a migração estar aplicada.
