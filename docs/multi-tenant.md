# Decisão de multi-tenant

## O modelo (marco 2, 2026-12-07)

Um **tenant** é um estabelecimento — uma filial (barbearia ou salão).
Um dono pode ter **várias filiais com o mesmo nome**: cada filial é um
tenant próprio, e o vínculo entre o usuário e cada filial vive na tabela
`memberships`:

```
users ──< memberships >── tenants
          (user_id, tenant_id, role)
```

- `memberships.role` é `"owner"` (dono — criou a filial) ou `"member"`
  (funcionário com acesso ao estabelecimento).
- O par `(user_id, tenant_id)` é único: um usuário não tem dois vínculos
  com a mesma filial.
- Todas as tabelas de negócio (serviços, profissionais, clientes,
  agendamentos, e as que vierem depois) têm sua própria coluna
  `tenant_id`, e toda consulta filtra por ela — é isso que isola os dados
  de uma filial dos outros.

## Por que mudou (marco 1 → marco 2)

No marco 1 o vínculo era uma coluna direta, `users.tenant_id` — um
usuário, um estabelecimento. Era o modelo mais simples, e na época o caso
de várias filiais ainda não existia. O Lucas decidiu então que um dono
pode ter várias filiais com o mesmo nome, então o modelo precisou mudar
**antes** das tabelas de negócio: trocar a coluna por uma tabela de
vínculos depois que os módulos existissem seria uma migração bem maior.

A migração `0002` faz a troca sem perder dados: quem tinha
`users.tenant_id` vira um vínculo `"owner"` em `memberships`, e só depois
a coluna é removida.

## A sessão carrega o tenant atual

O cookie de sessão é `userId.tenantId.exp` assinado com HMAC-SHA256 — o
formato não mudou desde o marco 1, então **ninguém é deslogado** pela
mudança: sessões antigas continuam válidas, e o tenant que elas carregam
era o único vínculo do usuário.

O que mudou é o significado: `tenantId` agora é o tenant *selecionado*
no seletor da sidebar, um dos vínculos do usuário. A verdade está nos
vínculos, não no cookie:

- `getCurrentTenant()` lê o tenant da sessão e confere se ele ainda é um
  vínculo do usuário; se não for, resolve o primeiro vínculo.
- `getUserTenants()` lista todos os vínculos (com o papel em cada um).
- `switchTenant()` confere o vínculo, reemite o cookie com o novo tenant
  atual e volta para o dashboard.

## Onboarding de estabelecimento

Usuário sem nenhum vínculo cai no `/onboarding` ao entrar no dashboard:
cria a primeira filial (nome, slug, telefone e endereço opcionais) e vira
`"owner"` dela. Quem já tem filiais pode criar outras pelo mesmo fluxo
(link "Nova filial" na sidebar).

## O que ainda falta (não inventar antes da hora)

- Não existe convite de funcionário: hoje só o dono cria a filial e vira
  `"owner"`. Adicionar membros a uma filial é um passo futuro.
- Não existe verificação em cada consulta de que o `tenantId` da sessão
  bate com o dono do registro além do filtro por `tenant_id`: cada query
  deve filtrar por `tenant_id` e nunca confiar em id vindo da URL sem
  conferir o tenant — as actions de CRUD fazem isso conferindo o registro
  antes de alterar ou excluir.
