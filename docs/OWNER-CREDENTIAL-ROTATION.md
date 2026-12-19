# Rotação segura da credencial Owner

## Estado

A sessão Owner é opaca, armazenada por hash no D1, expira e pode ser revogada no logout. A credencial compartilhada `LUMI_ACCESS_PASSWORD` é um secret do Worker e não pode ser lida pelo código da aplicação. Por isso, a rotação do secret e a revogação das sessões Owner são duas ações operacionais coordenadas.

## Procedimento obrigatório

1. Preparar uma nova senha Owner forte e única, sem a enviar por chat, issue, commit ou log.
2. No Cloudflare Dashboard, abrir o Worker `lumi-music-api` e substituir o secret `LUMI_ACCESS_PASSWORD` pelo novo valor. Não colocar o valor em `wrangler.toml` nem em variáveis versionadas.
3. Imediatamente depois, executar no D1 `lumi-music-cloud` a instrução abaixo, pela ferramenta SQL segura do Cloudflare:

```sql
UPDATE lumi_account_sessions
SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE account_id = 'lumi-owner-v1'
  AND revoked_at IS NULL;
```

4. Confirmar apenas o número de linhas afetadas. Não consultar nem exportar hashes de tokens.
5. Fazer login novamente com a nova senha e verificar que a sessão anterior já não funciona.
6. Guardar a nova senha num gestor de palavras-passe; nunca a guardar no repositório.

## Limitações

- A alteração do secret, isoladamente, não revoga tokens Owner já emitidos: a etapa SQL acima é obrigatória.
- O procedimento não altera nem revoga sessões de clientes.
- A instrução é direcionada exclusivamente à conta Owner e preserva o histórico de sessões.
- Não executar esta rotação agora: este documento é um procedimento de operação, não autorização para mudar credenciais de produção.

## Evidência de schema

A inspeção read-only de D1 em 2026-12-19 confirmou a existência de `lumi_accounts`, `lumi_account_sessions` e a migração `0002_lumi_accounts_and_billing`. O schema atual ainda não possui uma coluna de versão de autenticação; por isso, o mecanismo correto disponível hoje é revogar as sessões Owner persistidas após a rotação do secret.
