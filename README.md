# Codaria SaaS

Plataforma SaaS multi-tenant para gestão de barbearias e salões de beleza.

Multi-tenant SaaS platform for barbershop and salon management.

## Sobre / About

**PT:** O Codaria SaaS centraliza agendamento, clientes, profissionais,
serviços, estoque, financeiro, comissões e relatórios em um único produto,
com os dados isolados por estabelecimento. Um dono pode ter várias filiais
com o mesmo nome, e cada cliente pode usar o banco compartilhado ou o seu
próprio banco de dados.

**EN:** Codaria SaaS centralizes scheduling, clients, staff, services,
inventory, finance, commissions, and reports in a single product, with data
isolated per establishment. One owner can have several branches under the
same business name, and each client can use the shared database or their
own database.

## Status

Versão atual: `0.1.0` — em desenvolvimento.

| Módulo | Status |
| --- | --- |
| Autenticação (login, sessão, troca de senha no primeiro acesso) | ✅ Pronto |
| Proteção de rotas (middleware + layout) | ✅ Pronto |
| Multi-tenant (filiais por dono, troca de filial) | ✅ Pronto |
| Clientes, profissionais e serviços (CRUD) | ✅ Pronto |
| Agendamento online (validação de conflito) | ✅ Pronto |
| Dashboard com métricas reais | ✅ Pronto |
| Painel admin (`/admin`, banco por cliente, excluir cliente) | ✅ Pronto |
| Financeiro, comissões e relatórios | ⏳ Planejado |
| Integração WhatsApp | ⏳ Planejado |
| Deploy (Vercel) | ⏳ Planejado |
| Rate limiting no login | ⏳ Planejado |
| Testes automatizados + CI | ⏳ Planejado |

## Arquitetura

O sistema tem dois planos:

- **Banco de controle** (o `DATABASE_URL` do `.env`): guarda `users`,
  `tenants` e `memberships` — login, vínculos e o cadastro dos clientes.
- **Banco do cliente**: guarda os dados de negócio (profissionais,
  serviços, clientes, agendamentos). A função `getTenantDb(tenant)`
  devolve o banco certo para cada filial.

Cada filial tem um modo de banco (`db_mode`):

| Modo | Onde ficam os dados de negócio |
| --- | --- |
| Compartilhado | No banco de controle, separado por `tenant_id` |
| Dedicado — criar novo | Num banco Neon novo, criado pela API do Neon |
| Dedicado — conexão existente | Num banco passado pelo cliente (a conexão fica guardada criptografada) |

Regras que valem para o modo dedicado:

- As filiais do mesmo cliente precisam usar a **mesma conexão** para
  um profissional aparecer em todas elas.
- A linha do tenant precisa existir no banco do cliente (as tabelas de
  negócio têm chave estrangeira para `tenants(id)`). Ela é criada
  automaticamente ao criar o cliente; para clientes criados antes
  dessa correção, rode `pnpm seed-tenant-db <tenant-id>`.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS v4 + shadcn/ui + Base UI + lucide-react
- PostgreSQL (Neon) + Drizzle ORM
- Autenticação própria (bcrypt + sessão em cookie assinado)
- Criptografia AES-256-GCM para as conexões dos clientes dedicados

## Desenvolvimento / Development

### Requisitos

- Node.js 20+
- pnpm
- Banco PostgreSQL (ex.: Neon)

### Setup

```bash
pnpm install
cp .env.example .env   # preencha DATABASE_URL e SESSION_SECRET
pnpm db:push           # aplica as migrations no banco de controle
pnpm create-user <email> <senha> [nome]   # cria o primeiro usuário
pnpm dev
```

Acesse http://localhost:3000 e faça login. No primeiro acesso, a troca
de senha é obrigatória.

### Variáveis de ambiente

| Variável | Obrigatória | Para quê |
| --- | --- | --- |
| `DATABASE_URL` | Sim | Banco de controle (Neon) |
| `SESSION_SECRET` | Sim | Assinar o cookie de sessão (`openssl rand -hex 32`) |
| `ENCRYPTION_KEY` | Só com cliente dedicado | Criptografar a conexão do cliente (`openssl rand -hex 32`) |
| `NEON_API_KEY` | Só com "dedicado — criar novo" | Criar o banco no Neon pela API |
| `NEON_PROJECT_ID` | Só com "dedicado — criar novo" | Projeto Neon onde o banco é criado |

Os scripts (`create-user`, `make-admin`, `seed-tenant-db`) rodam com
`tsx`, que não lê o `.env` como o Next lê. Se as variáveis estiverem
só no `.env.local`, rode com o arquivo explícito:

```bash
pnpm tsx --env-file=.env.local src/scripts/make-admin.ts <email>
```

### Scripts

```bash
pnpm dev             # ambiente de desenvolvimento
pnpm build           # build de produção
pnpm start           # servidor de produção
pnpm lint            # lint
pnpm db:generate     # gera uma migration a partir do schema
pnpm db:push         # aplica as migrations no banco de controle
pnpm create-user <email> <senha> [nome]   # cria um usuário
pnpm make-admin <email>                   # marca um usuário como admin
pnpm seed-tenant-db <tenant-id>           # semeia a linha do tenant no banco do cliente
```

### Painel admin

O admin (`/admin`) é uma tela única, fora do layout do dashboard:

- Lista de clientes agrupados por negócio, com as filiais dentro.
- Criar e editar cliente/filial em modal.
- Escolher o modo do banco na criação (compartilhado ou dedicado).
- Excluir uma filial (e todos os dados dela) com confirmação em dois
  cliques. O usuário dono não é apagado.

Para ativar o acesso admin:

```bash
pnpm make-admin <email>
```

O login do admin cai direto no `/admin`. O admin não tem acesso às
telas dos donos.

## Estrutura / Structure

```
src/
  app/
    login/                 # login + troca de senha no primeiro acesso
    onboarding/            # criação da primeira filial
    (dashboard)/
      dashboard/           # dashboard, agendamentos, clientes, profissionais, serviços
      actions.ts           # troca de filial
    admin/                 # painel admin (lista + form em modal)
    api/auth/limpar-sessao/ # limpa a sessão quando o usuário não existe mais
  components/
    ui/                    # shadcn + Base UI (button, card, input, dialog...)
    dashboard-shell.tsx    # sidebar, seletor de filial
  lib/
    auth.ts                # senha, sessão, tenants do usuário
    admin.ts               # listagem e guarda do admin
    encryption.ts          # AES-256-GCM (conexões dos clientes)
    tenant-db.ts           # getTenantDb — o banco certo por filial
    neon.ts                # teste de conexão, migrations e provisionamento
    professionals.ts       # profissionais visíveis por filial
    appointments.ts        # listagem de agendamentos
    tenants.ts             # tenants
  db/
    schema.ts              # Drizzle — users, tenants, memberships, negócio
    index.ts               # client do banco de controle
  scripts/
    create-user.ts         # cria usuário
    make-admin.ts          # marca admin
    seed-tenant-db.ts      # semeia o tenant no banco do cliente
drizzle/                   # migrations
```

## Autor / Author

[Lucas Eduardo Alves](https://github.com/codariadev) ·
[Portfólio](https://codariadev.vercel.app)
