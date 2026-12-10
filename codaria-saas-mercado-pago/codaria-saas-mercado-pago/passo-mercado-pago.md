# Cobrança via Mercado Pago — passo a passo

Guia para aplicar manualmente o pacote de cobrança do codaria-saas.
Nada aqui vai para o GitHub sozinho: você copia os arquivos, roda os
comandos e testa. O pacote foi validado num clone do repo no commit
`509ba35`: lint limpo, `tsc` limpo, **134/134 testes** (100 existentes +
34 novos) e `pnpm build` com 26 páginas, incluindo `/dashboard/cobranca`
e `/api/mercadopago/webhook`. O SDK instalado na validação foi o
`mercadopago@3.7.0`.

## Como funciona (resumo)

São dois tipos de cobrança, e só um deles é manual:

1. **Mensalidade** — valor fixo definido na contratação (plano + módulos),
   gerada **automaticamente** a cada ciclo. Quando o dono abre a página
   `/dashboard/cobranca` e não há cobrança do ciclo, o sistema cria a
   cobrança do mês. Vencimento no dia da contratação (aniversário mensal).
   O cliente paga na página de cobrança ou pelo link.
2. **Implementação** — taxa única de implantação, valor **variável** por
   cliente. Você gera no `/admin`, por cliente, com valor, vencimento e
   descrição editáveis. Ao gerar, o sistema cria a cobrança e o link de
   pagamento do Mercado Pago; você copia o link e **envia manualmente ao
   cliente (ex.: WhatsApp)**. O sistema não envia nada sozinho.

**Total mensal** = preço do plano + R$ 49,00 se o WhatsApp estiver ativo
+ R$ 230,00 se o banco for compartilhado (só nos raros casos
compartilhados; o padrão é dedicado, e o custo do banco é do cliente).

| Plano | Valor |
| --- | --- |
| Essencial | R$ 200,00/mês |
| Profissional | R$ 350,00/mês |
| WhatsApp (módulo avulso) | R$ 49,00/mês |
| Acréscimo DB compartilhado | R$ 230,00/mês |

**Método de cobrança** (definido na contratação em `/admin`, alterável
depois): `manual` (Pix/cartão todo mês, via Checkout Pro) ou
`recorrente` (assinatura no cartão, via preapproval do Mercado Pago).

**Atraso:** banner de "mensalidade atrasada" na cobrança; acesso ao
dashboard **bloqueado após 15 dias de atraso** da mensalidade (não da
implementação). O bloqueio vale pelo ciclo do calendário, mesmo que o
dono nunca tenha aberto a página de cobrança. O número de dias é a
constante `OVERDUE_BLOCK_DAYS` em `src/lib/billing.ts` — mude o número
lá se quiser outro prazo.

**Webhook:** `POST /api/mercadopago/webhook` verifica a assinatura
`x-signature` (HMAC com `MERCADO_PAGO_WEBHOOK_SECRET`), busca o
pagamento na API do Mercado Pago para confirmar status aprovado e valor,
e dá baixa na cobrança. É idempotente: a mesma notificação pode chegar
mais de uma vez sem duplicar a baixa. Se o pagamento for recusado, a
cobrança fica como "Falhou" (manual) ou vira uma cobrança pendente do
ciclo (recorrente), para o cliente pagar manualmente e o bloqueio
funcionar. O webhook responde 200 mesmo quando o processamento falha,
para o Mercado Pago não ficar reenviando para sempre — o erro vai para
o log do servidor.

## Pré-requisitos

- Conta no Mercado Pago (a sua, de pessoa física ou jurídica — a mesma
  que vai receber os pagamentos).
- O repo local ou o Codespace com o codaria-saas no commit `509ba35`.
- Para testar o webhook: a URL pública do Codespaces. Para clientes
  reais: o deploy na Vercel (tarefa 47, adiada) vira pré-requisito,
  porque o Mercado Pago precisa alcançar o webhook numa URL pública.

## Passo 1 — Criar o app e as credenciais de TESTE no Mercado Pago

1. Entre em https://www.mercadopago.com.br/developers/panel/app e faça
   login com a sua conta do Mercado Pago.
2. Clique em **Criar aplicação** (ou "Create app"). Dê um nome, por
   exemplo `Codaria SaaS`.
3. Dentro do app, vá em **Credenciais** e selecione **Credenciais de
   teste**. Anote o **Access Token de teste** (começa com `TEST-`).
4. Crie um **usuário de teste vendedor** e um **usuário de teste
   comprador** em
   https://www.mercadopago.com.br/developers/panel/test-users
   (botão "Criar usuário de teste"). Anote o e-mail do comprador de
   teste — você vai usá-lo como e-mail do dono do cliente de teste.
   O código de 6 dígitos para logar como usuário de teste são os
   últimos 6 dígitos do ID do usuário de teste.
5. Se a criação de preferência devolver erro 403 com o token `TEST-`,
   crie as credenciais dentro da conta do usuário de teste vendedor e
   use o token dele (começa com `APP_USR-`) para testar — ele não move
   dinheiro de verdade.

Não use as credenciais de produção agora. Primeiro testa tudo, depois
troca (Passo 8).

## Passo 2 — Registrar as variáveis de ambiente

Adicione no `.env.local` (local) e nos **Secrets do Codespaces**
(nomes iguais, valores iguais — nunca gere novos valores para
`DATABASE_URL`, `SESSION_SECRET` e `ENCRYPTION_KEY`):

```bash
APP_URL="http://localhost:3000"
MERCADO_PAGO_ACCESS_TOKEN="TEST-..."
MERCADO_PAGO_WEBHOOK_SECRET="..."
```

- `APP_URL`: em local é `http://localhost:3000`. No Codespaces, é a URL
  encaminhada da porta 3000 (aba **Ports**, copie a URL da linha do
  3000). Na Vercel, é o domínio do deploy.
- `MERCADO_PAGO_ACCESS_TOKEN`: o token de teste do Passo 1.
- `MERCADO_PAGO_WEBHOOK_SECRET`: o segredo do webhook, que você copia
  no Passo 3. Sem ele, o webhook rejeita todas as notificações.
- O checkout (a volta do pagamento) funciona em localhost, porque é o
  navegador que redireciona. O **webhook não funciona em localhost** —
  o Mercado Pago precisa de URL pública. Por isso o teste do webhook é
  no Codespaces (ou na Vercel).

No Codespaces, depois de registrar os Secrets, reinicie o codespace
(ou o terminal) para as variáveis valerem.

## Passo 3 — Configurar o webhook no painel do Mercado Pago

1. No app criado no Passo 1, vá em **Webhooks** (ou "Notificações").
2. Cadastre a URL do webhook:
   - Para testar no Codespaces: `https://<sua-url-do-codespace>/api/mercadopago/webhook`
     (a mesma URL da porta 3000, sem porta no endereço).
   - Para produção: `https://<seu-dominio-vercel>/api/mercadopago/webhook`.
3. Se o painel pedir os eventos, habilite **pagamentos** e
   **assinaturas** (subscription / preapproval).
4. Copie a **chave secreta** (secret key) mostrada na configuração do
   webhook e cole em `MERCADO_PAGO_WEBHOOK_SECRET` (Passo 2). Cada
   ambiente (teste e produção) tem o seu segredo — ao trocar para
   produção, troque o segredo também.
5. Salve. O painel pode ter um botão de teste/simulação de notificação;
   use-o depois do Passo 7 para confirmar que o endpoint responde 200.

## Passo 4 — Instalar o SDK do Mercado Pago

Na raiz do repo (local ou Codespaces):

```bash
pnpm add mercadopago
```

Valide com `pnpm list mercadopago` — a versão usada na validação deste
pacote foi a `3.7.0`. Rode `pnpm install` se o `pnpm-lock.yaml` pedir.

## Passo 5 — Copiar os arquivos

Copie cada arquivo da pasta do pacote para o caminho indicado
(sobrescrevendo os existentes). Arquivos novos são os marcados com
**novo**.

| Arquivo do pacote | Destino no repo |
| --- | --- |
| `src/db/schema.ts` | `src/db/schema.ts` |
| `src/lib/billing.ts` **(novo)** | `src/lib/billing.ts` |
| `src/lib/billing.test.ts` **(novo)** | `src/lib/billing.test.ts` |
| `src/lib/mercadopago.ts` **(novo)** | `src/lib/mercadopago.ts` |
| `src/lib/mercadopago.test.ts` **(novo)** | `src/lib/mercadopago.test.ts` |
| `src/lib/admin.ts` | `src/lib/admin.ts` |
| `src/proxy.ts` | `src/proxy.ts` |
| `src/components/dashboard-shell.tsx` | `src/components/dashboard-shell.tsx` |
| `src/app/(dashboard)/layout.tsx` | `src/app/(dashboard)/layout.tsx` |
| `src/app/(dashboard)/dashboard/cobranca/page.tsx` **(novo)** | `src/app/(dashboard)/dashboard/cobranca/page.tsx` |
| `src/app/(dashboard)/dashboard/cobranca/actions.ts` **(novo)** | `src/app/(dashboard)/dashboard/cobranca/actions.ts` |
| `src/app/(dashboard)/dashboard/cobranca/billing-actions.tsx` **(novo)** | `src/app/(dashboard)/dashboard/cobranca/billing-actions.tsx` |
| `src/app/api/mercadopago/webhook/route.ts` **(novo)** | `src/app/api/mercadopago/webhook/route.ts` |
| `src/app/admin/actions.ts` | `src/app/admin/actions.ts` |
| `src/app/admin/form.tsx` | `src/app/admin/form.tsx` |
| `src/app/admin/client-list.tsx` | `src/app/admin/client-list.tsx` |
| `src/app/admin/implementation-charge-form.tsx` **(novo)** | `src/app/admin/implementation-charge-form.tsx` |
| `.env.example` | `.env.example` |
| `drizzle/0014_glossy_plazm.sql` **(novo)** | `drizzle/0014_glossy_plazm.sql` |
| `drizzle/meta/0014_snapshot.json` **(novo)** | `drizzle/meta/0014_snapshot.json` |
| `drizzle/meta/_journal.json` | `drizzle/meta/_journal.json` |

Sobre o `.env.example`: o arquivo atual no GitHub tem `DATABASE_URL` e
`SESSION_SECRET` preenchidos com valores (o GitHub mostra como
"redacted"). A versão entregue deixa os valores vazios, porque é um
arquivo de exemplo. Se aqueles valores forem credenciais reais, **troque
a senha no Neon e o segredo de sessão**, porque eles estão commitados no
repositório. O `.env.example` entregue também inclui `ENCRYPTION_KEY`,
`NEON_API_KEY`, `NEON_PROJECT_ID`, `APP_URL`,
`MERCADO_PAGO_ACCESS_TOKEN` e `MERCADO_PAGO_WEBHOOK_SECRET`.

## Passo 6 — Aplicar a migration 0014

A migration `0014_glossy_plazm` cria a tabela `billing_payments` e
adiciona ao `tenants`: `plan`, `whatsapp_enabled`, `billing_method` e
`mercado_pago_preapproval_id`. Ela foi gerada com `drizzle-kit generate`
a partir do schema final.

1. Copie os 3 arquivos da pasta `drizzle/` do pacote (tabela do Passo 5).
   O `_journal.json` deve ser substituído inteiro — ele contém todas as
   entradas até a 0014.
2. Para cada cliente existente, clique em **Sincronizar banco** no
   `/admin`. O botão faz o baseline do diário e aplica as migrations no
   banco do cliente (dedicado) ou no banco de controle (compartilhado).
   Espere a mensagem de sucesso antes de ir para o próximo cliente.
3. Clientes dedicados novos recebem a tabela automaticamente na criação,
   porque o `migrateTenantDb` roda na criação do cliente.
4. Não rode `db:push` para aplicar esta migration — o botão
   **Sincronizar banco** é o caminho certo, porque ele registra o
   baseline antes de migrar.

## Passo 7 — Testar com credenciais de teste

### 7.1 Criar um cliente de teste

1. No `/admin`, crie um cliente de teste:
   - Nome: um nome fictício, ex.: `Salão Teste`.
   - E-mail do dono: o **e-mail do usuário de teste comprador** criado
     no Passo 1 (o pagador precisa ser um usuário de teste, diferente
     do vendedor).
   - Plano: Essencial. Método: **Manual**. Banco: dedicado-novo ou
     compartilhado (tanto faz para o teste).
2. Anote a senha temporária gerada e faça login como o dono do cliente
   de teste (troque a senha no primeiro acesso).

### 7.2 Mensalidade manual (Pix/cartão)

1. Logado como o dono do cliente de teste, abra **Cobrança** no menu.
   A mensalidade do ciclo deve aparecer como pendente (ela é gerada
   quando a página abre). O total deve ser R$ 200,00 (Essencial, sem
   WhatsApp, banco dedicado).
2. Clique em **Pagar no Mercado Pago**. O checkout abre numa aba.
   **Use uma janela anônima logada como o usuário de teste comprador**
   (não dá para comprar de você mesmo).
3. Pague com o cartão de teste Visa:
   - Número: `4235 6477 2802 5682`
   - Validade: `11/30`
   - CVV: `123`
   - Nome: `APRO` (o nome define o resultado: `APRO` aprova)
   - CPF: `12345678909`
   - Alternativa Mastercard: `5031 4332 1540 6351`, mesmos CVV, validade
     e CPF.
4. Depois de aprovado, você volta para `/dashboard/cobranca` com o
   aviso de pagamento aprovado. Aguarde alguns segundos e recarregue:
   a cobrança deve aparecer como **Paga** no histórico. Se não mudar,
   o webhook não chegou — veja o item 7.5.
5. Teste o Pix também: no checkout, escolha Pix e complete o fluxo
   como o usuário de teste. Em modo teste o Pix é simulado e aprova.
6. Teste o erro: pague com o nome `OTHE` (rejeitado) e confira que a
   cobrança volta a aparecer como pendente/falhou e pode ser paga de
   novo.

### 7.3 Cobrança de implementação

1. No `/admin`, na linha do cliente de teste, clique em **Cobrança de
   implementação**.
2. Digite um valor (ex.: `350,00`), confira o vencimento sugerido
   (aniversário da contratação) e a descrição, e clique em **Gerar
   cobrança e link de pagamento**.
3. Copie o link mostrado. Abra o link numa janela anônima logada como
   o usuário de teste comprador e pague com o cartão Visa de teste.
4. Confira que a cobrança de implementação aparece como paga no
   histórico do cliente de teste e que o link não foi enviado a ninguém
   sozinho — o envio é manual, por você.

### 7.4 Recorrente (assinatura)

1. No `/admin`, edite o cliente de teste e troque o método para
   **Recorrente**. Salve.
2. Logado como o dono, abra **Cobrança** e clique em **Autorizar
   assinatura no cartão**. Autorize no Mercado Pago com o usuário de
   teste comprador e um cartão de teste.
3. Volte para a Cobrança: deve aparecer **Assinatura ativa**.
4. O pagamento da assinatura cai via webhook (o Mercado Pago cobra no
   vencimento). Para validar o fluxo sem esperar um mês, cancele a
   assinatura no botão **Cancelar assinatura** e confira que ela some
   da página.
5. Trocar o plano, o WhatsApp ou o método de um cliente com assinatura
   ativa **cancela a assinatura** no Mercado Pago — o dono precisa
   autorizar de novo na página de cobrança, já com o novo valor. Isso
   acontece porque o valor da assinatura é fixo no momento da
   autorização.

### 7.5 Confirmar que o webhook chegou

1. Depois de um pagamento de teste, confira no log do servidor
   (terminal do `pnpm dev` ou logs do Codespaces/Vercel) que não há
   erro de webhook. Erros aparecem como "Falha ao processar webhook
   do Mercado Pago".
2. No painel do app do Mercado Pago, em **Webhooks**, use o teste /
   simulação de notificação e confira que o endpoint responde 200.
3. Se a cobrança não virou "Paga" depois do pagamento aprovado:
   confira se a URL do webhook cadastrada é a URL pública correta, se
   o `MERCADO_PAGO_WEBHOOK_SECRET` é o segredo daquele ambiente e se o
   `MERCADO_PAGO_ACCESS_TOKEN` é o token de teste certo. O webhook
   rejeita (401) qualquer notificação com assinatura inválida.

### 7.6 Testar o bloqueio por atraso

1. No banco de controle (Neon, SQL Editor), descubra o id do cliente
   de teste:
   ```sql
   select id, slug from tenants;
   ```
2. Com o id copiado, atrase a mensalidade pendente dele em 20 dias:
   ```sql
   update billing_payments
   set due_date = now() - interval '20 days'
   where tenant_id = '<cole-aqui-o-id-do-cliente>'
     and kind = 'monthly'
     and status = 'pending';
   ```
3. Logado como o dono do cliente de teste, tente abrir o Dashboard ou
   qualquer página do sistema: você deve cair em `/dashboard/cobranca`
   com o aviso de mensalidade atrasada há 20 dias.
4. Pague a mensalidade (Passo 7.2) e confira que o acesso volta.
5. Para desfazer o teste sem pagar, volte o vencimento para o dia
   original com:
   ```sql
   update billing_payments
   set due_date = now()
   where tenant_id = '<cole-aqui-o-id-do-cliente>'
     and kind = 'monthly'
     and status = 'pending';
   ```

### 7.7 Rodar lint, tipos e testes

Na raiz do repo:

```bash
pnpm lint
pnpm test
pnpm build
```

Esperado: lint sem erros, **134 testes passando** e build com 26
páginas. Se o `pnpm build` reclamar de tipos velhos em `.next`
(arquivos de páginas apagadas), rode `rm -rf .next && pnpm build` de
novo. O `tsc --noEmit` direto pode reclamar de `LayoutProps` em
`src/app/layout.tsx` antes do primeiro build — isso some depois do
`pnpm build`, porque o Next gera os tipos; não é erro do pacote.

## Passo 8 — Ir para produção

Só depois que o Passo 7 passar inteiro:

1. No painel do app do Mercado Pago, vá em **Credenciais** e selecione
   **Credenciais de produção**. Anote o **Access Token de produção**.
2. Cadastre a URL de produção do webhook no painel do app
   (`https://<seu-dominio-vercel>/api/mercadopago/webhook`) e copie o
   **segredo de produção** (é diferente do de teste).
3. Atualize as variáveis no **Vercel** (Production) e nos Secrets do
   Codespaces, se for o caso:
   ```bash
   APP_URL="https://<seu-dominio-vercel>"
   MERCADO_PAGO_ACCESS_TOKEN="<token-de-producao>"
   MERCADO_PAGO_WEBHOOK_SECRET="<segredo-de-producao>"
   ```
4. Faça o deploy na Vercel (tarefa 47) e repita o teste 7.2 com um
   pagamento real de valor baixo (ex.: uma cobrança de implementação
   de R$ 1,00 para você mesmo, como cliente de teste) para confirmar
   que o dinheiro cai e o webhook dá baixa.
5. Troque as credenciais de teste pelas de produção em todos os
   lugares — não misture token de teste com webhook de produção (a
   assinatura não vai bater).

## Passo 9 — Operação no dia a dia

- **Novo cliente:** crie no `/admin` com plano, método e WhatsApp já
  definidos. A primeira mensalidade vence um mês depois da contratação,
  no mesmo dia. A cobrança de implementação (se combinada) é gerada
  separada, pelo botão **Cobrança de implementação**.
- **Cliente atrasou:** ele vê o banner na Cobrança; com 15 dias de
  atraso, o dashboard dele bloqueia até pagar. Você acompanha na
  tabela do `/admin` (coluna Cobrança) e pode gerar um link novo de
  pagamento pela página de cobrança dele, se precisar.
- **Cliente trocou de plano ou de método:** edite no `/admin`. Se ele
  tinha assinatura recorrente, ela é cancelada e ele precisa autorizar
  de novo na Cobrança com o novo valor.
- **Filiais:** plano, método e WhatsApp são por filial (cada filial é
  um tenant). Mantenha o mesmo plano nas filiais do mesmo cliente.
- **Tarifa do Mercado Pago:** o Mercado Pago cobra uma tarifa por
  pagamento (varia por método e parcelamento) e ela sai do seu lado.
  Confira a tarifa vigente no painel do Mercado Pago antes de fechar
  o preço final com o cliente.
- **Webhook falhou:** o Mercado Pago reenvia a notificação por ~24h
  quando a resposta não é 200. Se a baixa não aconteceu, confira o log
  do servidor e, se preciso, reenvie a notificação pelo painel do app.

## Checklist final

- [ ] App criado no Mercado Pago e credenciais de teste anotadas.
- [ ] `APP_URL`, `MERCADO_PAGO_ACCESS_TOKEN` e
      `MERCADO_PAGO_WEBHOOK_SECRET` registrados (local/Codespaces).
- [ ] Webhook cadastrado no painel do Mercado Pago (teste).
- [ ] `pnpm add mercadopago` rodado.
- [ ] Arquivos copiados (tabela do Passo 5).
- [ ] Migration 0014 aplicada via **Sincronizar banco** em cada cliente.
- [ ] Mensalidade manual paga com cartão de teste e baixada via webhook.
- [ ] Pix de teste pago e baixado.
- [ ] Cobrança de implementação gerada e paga via link.
- [ ] Assinatura recorrente autorizada e cancelada em teste.
- [ ] Bloqueio após 15 dias de atraso testado.
- [ ] `pnpm lint`, `pnpm test` (134 testes) e `pnpm build` verdes.
- [ ] Credenciais de produção trocadas e teste real de valor baixo feito.

## Observações e pendências (não feitas neste pacote)

- O texto do modo de banco no formulário do `/admin` ainda diz que o
  compartilhado "É o padrão" — o padrão agora é o dedicado. Fica como
  ajuste de texto pendente, fora deste pacote.
- Os limites de funcionários/filiais do plano Profissional ainda não
  foram definidos — o plano hoje só muda o preço da mensalidade.
- O bloqueio por atraso para clientes **recorrentes** depende de a
  cobrança do ciclo existir como pendente: quando o pagamento da
  assinatura falha, o webhook cria a cobrança pendente do ciclo, e o
  bloqueio passa a valer. Se o Mercado Pago cancelar a assinatura, o
  dono precisa autorizar de novo; acompanhe esses casos no painel do
  Mercado Pago.
- Não foi testado com banco de dados ao vivo (não havia Postgres neste
  ambiente): a migration foi gerada com `drizzle-kit generate` e o
  botão **Sincronizar banco** aplica no banco real. Teste o Passo 6
  num cliente de teste antes de sincronizar os clientes reais.
- Não foi testado pagamento real com dinheiro de verdade — só com
  credenciais e cartões de teste. Faça o teste de valor baixo do Passo 8
  antes de cobrar o primeiro cliente real.
