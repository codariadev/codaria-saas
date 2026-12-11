# Changelog

Todas as mudanças relevantes do Codaria SaaS são registradas aqui, da mais recente para a mais antiga.

A versão segue o padrão SemVer (MAJOR.MINOR.PATCH) e a fonte única é o campo `version` do `package.json`:

- **PATCH** (1.0.1): correção de bug e ajuste de estilo, sem mudar comportamento.
- **MINOR** (1.1.0): módulo ou funcionalidade nova, sem quebrar o que já existe.
- **MAJOR** (2.0.0): mudança que quebra comportamento ou exige ação do cliente.

Quando uma versão trouxer migration de banco, ela é registrada na entrada da versão, porque cliente com banco dedicado precisa sincronizar o banco dele pelo botão Sincronizar banco no `/admin`.

## [1.0.0] - 2026-12-11

Primeira versão vendável, em produção.

### Incluído

- Multi-tenant com filiais: um dono, vários estabelecimentos sob o mesmo nome, dados isolados por filial.
- Agendamento online com visão do dia e da semana, edição, cancelamento e proteção contra horário sobreposto.
- Cadastros de clientes, profissionais e serviços, com profissional atendendo em mais de uma filial e dono também lançável como profissional.
- Produtos com estoque e PDV: venda avulsa, venda a partir do agendamento, cliente por pesquisa com agendamentos pendentes e baixa de estoque na finalização.
- Financeiro com receitas, despesas, caixa do dia e comissão por profissional ou serviço, em taxa única ou fixa mais adicional.
- Relatórios de faturamento e comissões a pagar.
- Planos Essencial e Profissional com limites aplicados, e módulos ligados por cliente: Agendamento, Financeiro, Produtos e PDV, WhatsApp.
- Modo recepcionista com senha do dono: agenda, clientes, PDV e caixa do dia, com o restante bloqueado no servidor.
- Cobrança da mensalidade via Mercado Pago, manual com Pix e cartão à vista ou recorrente no cartão, com prazo, multa, juros e bloqueio por atraso. Taxa de implementação com parcelamento limitado a 3x.
- Painel `/admin` do CodariaDev: clientes, planos, módulos, cobrança e edição de cobrança pendente com perdão de multa e juros.
- Banco dedicado por cliente como padrão, com conexão criptografada e sincronização de migrations pelo painel.
- Paginação nas listas principais, cache de navegação e consultas memoizadas para navegação rápida mesmo com base grande.
