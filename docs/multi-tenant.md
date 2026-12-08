# Decisão de multi-tenant

## O modelo

Um **tenant** é um estabelecimento (barbearia ou salão). Cada usuário
pertence a **um** tenant, pela coluna `users.tenant_id` (chave estrangeira
para `tenants.id`). Todas as tabelas de negócio que vierem depois
(agendamentos, clientes, serviços, profissionais, estoque, financeiro)
terão sua própria coluna `tenant_id`, e toda consulta filtra por ela — é
isso que isola os dados de um estabelecimento dos outros.

## Por que não uma tabela de vínculos já de início?

A alternativa seria uma tabela `memberships(user_id, tenant_id)`, que
permite um usuário em vários estabelecimentos. Hoje não existe esse caso:
cada usuário trabalha em um só lugar. Começar com a coluna direta é mais
simples de escrever, ler e consultar. Quando surgir o caso multi-
estabelecimento, a migração é trocar a coluna por essa tabela — o resto do
código (sessão com `tenantId`, `getCurrentTenant()`) já está preparado,
porque o tenant é resolvido num só lugar.

## A sessão carrega o tenant

O cookie de sessão é `userId.tenantId.exp` assinado com HMAC-SHA256. O
tenant viaja no token para não precisar buscar o usuário no banco a cada
requisição só para saber o estabelecimento. Tokens antigos, no formato
`userId.exp`, continuam válidos e são lidos com `tenantId: null`.

## O que ainda falta (não inventar antes da hora)

- `users.tenant_id` é **nulo de propósito**: usuários criados antes do
  multi-tenant ainda não têm estabelecimento. O fluxo de cadastro de
  estabelecimento — criar o tenant e vincular o usuário — ainda não
  existe e é o próximo passo antes de qualquer módulo de negócio.
- Não existe ainda verificação em cada consulta de que o `tenantId` da
  sessão bate com o dono do registro: hoje só há a tabela `users`. Quando
  as tabelas de negócio chegarem, cada query deve filtrar por
  `tenant_id` e nunca confiar em id vindo da URL sem conferir o tenant.
