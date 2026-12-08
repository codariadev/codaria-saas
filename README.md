# Codaria SaaS

Plataforma SaaS multi-tenant para gestão de barbearias e salões de beleza.

Multi-tenant SaaS platform for barbershop and salon management.

## Sobre / About

**PT:** O Codaria SaaS centraliza agendamento, clientes, profissionais,
serviços, estoque, financeiro, comissões e relatórios em um único produto,
com os dados isolados por estabelecimento.

**EN:** Codaria SaaS centralizes scheduling, clients, staff, services,
inventory, finance, commissions, and reports in a single product, with data
isolated per establishment.

## Status

Versão atual: `0.1.0` — em desenvolvimento.

| Módulo | Status |
| --- | --- |
| Autenticação (login, sessão, troca de senha no primeiro acesso) | ✅ Pronto |
| Proteção de rotas (middleware + layout) | ✅ Pronto |
| Dashboard | 🚧 Em andamento |
| Multi-tenant (estabelecimentos) | 🚧 Em andamento |
| Agendamento online | ⏳ Planejado |
| Clientes, profissionais e serviços | ⏳ Planejado |
| Financeiro, comissões e relatórios | ⏳ Planejado |
| Integração WhatsApp | ⏳ Planejado |

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS v4 + shadcn/ui + lucide-react
- PostgreSQL (Neon) + Drizzle ORM
- Autenticação própria (bcrypt + sessão em cookie assinado)

## Desenvolvimento / Development

### Requisitos

- Node.js 20+
- pnpm
- Banco PostgreSQL (ex.: Neon)

### Setup

```bash
pnpm install
cp .env.example .env   # preencha DATABASE_URL e SESSION_SECRET
pnpm db:push           # aplica as migrations
pnpm db:seed           # cria o usuário inicial (opcional)
pnpm dev
```

Acesse http://localhost:3000 e faça login. No primeiro acesso, a troca
de senha é obrigatória.

### Scripts

```bash
pnpm dev       # ambiente de desenvolvimento
pnpm build     # build de produção
pnpm lint      # lint
pnpm db:push   # aplica as migrations no banco
```

## Estrutura / Structure

```
src/
  app/          # rotas (login, dashboard)
  components/   # componentes (ui = shadcn)
  lib/          # auth, sessão, banco
  db/           # schema e migrations (Drizzle)
```

## Autor / Author

[Lucas Eduardo Alves](https://github.com/codariadev) ·
[Portfólio](https://codariadev.vercel.app)
