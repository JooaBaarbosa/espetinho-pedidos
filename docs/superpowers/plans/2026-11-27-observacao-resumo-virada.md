# Observação, resumo do dia e virada às 05:00: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dia de serviço que vira às 05:00, campo de observação no pedido e tela de resumo do dia com navegação entre dias.

**Architecture:** Regras de data puras em `src/lib/regras.ts`; observação como coluna nova em `pedidos` fluindo por schema Zod, repositório e componentes existentes; resumo agregado em SQL (`src/db/resumo.ts`) servido por `GET /api/resumo` e exibido numa página cliente `/resumo`.

**Tech Stack:** o do projeto (Next 16.4.6, React 19.3.1, TypeScript 6.0.3, Drizzle 0.45.4, pg, Zod 4.6.7, lucide-react 1.79.0, Vitest 5.1.1, Playwright 1.65.1). Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-11-27-observacao-resumo-virada-design.md` (base: `docs/superpowers/specs/2026-11-24-pedidos-espetinho-design.md`)

## Global Constraints

- Nenhuma dependência nova; versões do `package.json` intocadas.
- Todo comando `pnpm` roda em Docker: `docker compose run --rm node pnpm <script>` (`$DC`). Postgres em `docker compose up -d db` (porta 5433 no host).
- Teste focado: `$DC pnpm exec vitest run --project unit <arquivo>` / `--project db <arquivo>`.
- `HORA_VIRADA = 5`, fuso `America/Sao_Paulo`, datas de dia no formato `AAAA-MM-DD`.
- Observação: opcional, `trim`, vazio vira `null`, máximo 140, mensagem exata "Observação com no máximo 140 caracteres".
- Textos da interface em português, sem travessões (— ou –), sem emojis; ícones do lucide (`MessageSquareText`, `ChartColumn`, setas) ou da marca.
- Sem botão pílula; fundo brasa cheio só em cartão atrasado; `prefers-reduced-motion` respeitado.
- Toda chamada nova de API passa pelo helper de `src/lib/api.ts` (timeout de 8 s, 401 vira `SessaoExpirada`, `ErroApi` com mensagem do servidor).
- Saída de testes limpa (sem avisos). Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Pedido anotado às 04:59 e entregue às 05:10**: some de "Finalizados hoje" do novo dia? Não: conta pela finalização, então aparece no dia novo; no resumo conta no dia anterior (anotação). Teste na Task 1 (listarPainel) e Task 4 (resumoDoDia).
2. **Observação com quebras de linha, só espaços ou 141 caracteres colada no campo**: espaços viram `null`, 141 é recusado com a mensagem; quebras de linha são preservadas e exibidas. Testes nas Tasks 2 e 3.
3. **Data digitada no futuro ou inválida no campo de data / na URL (`/resumo?dia=2026-02-30`)**: a rota responde 400 "Data inválida"; a tela mostra o erro e oferece "Hoje"; datas futuras ficam bloqueadas pelo `max` e, se vierem pela URL, a tela volta para hoje. Testes nas Tasks 4 e 5.
4. **Sabor renomeado depois das vendas**: o resumo agrupa pelo nome gravado no pedido (`nome_sabor`). Teste na Task 4.
5. **Virada de mês/ano** (`diaDeServico` em 01/01 às 03:00 → 31/12 do ano anterior; seta "Dia anterior" em 01/03 → 28/02 ou 29/02): Testes nas Tasks 1 e 5.

---

### Task 1: Dia de serviço com virada às 05:00

**Files:**
- Modify: `src/lib/regras.ts` (substituir `inicioDoDiaSP`), `src/db/pedidos.ts` (`listarPainel`)
- Test: `tests/unit/regras.test.ts`, `tests/db/pedidos.test.ts`

**Interfaces:**
- Produces (`regras.ts`): `HORA_VIRADA = 5`; `diaDeServico(agora: Date): string`; `intervaloDoDia(dia: string): { inicio: Date; fim: Date }`; `inicioDoDiaServico(agora: Date): Date`; `somarDias(dia: string, n: number): string`; `diaValido(dia: string): boolean`. `inicioDoDiaSP` deixa de existir.

- [ ] **Step 1: Testes que falham** (`regras.test.ts`, substituindo os de `inicioDoDiaSP`):
  - `diaDeServico(new Date('2026-11-28T07:59:00Z'))` → `'2026-11-27'` (04:59 SP); `('2026-11-28T08:00:00Z')` → `'2026-11-28'`; `('2026-11-28T02:30:00Z')` (23:30 do dia 27) → `'2026-11-27'`; `('2027-01-01T06:00:00Z')` (03:00 de 01/01) → `'2026-12-31'`.
  - `intervaloDoDia('2026-11-27')` → `{ inicio: 2026-11-27T08:00:00.000Z, fim: 2026-11-28T08:00:00.000Z }`.
  - `inicioDoDiaServico(new Date('2026-11-28T07:59:00Z'))` → `2026-11-27T08:00:00.000Z`.
  - `somarDias('2026-03-01', -1)` → `'2026-02-28'`; `('2028-03-01', -1)` → `'2028-02-29'`; `('2026-12-31', 1)` → `'2027-01-01'`.
  - `diaValido('2026-11-27')` true; `'2026-02-30'`, `'27/11/2026'`, `''` false.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar. `intervaloDoDia` reaproveita `offsetSP` (05:00 local como UTC menos o offset, com as duas passadas atuais); `somarDias` por `Date.UTC` e `toISOString().slice(0,10)`; `diaValido` por regex `^\d{4}-\d{2}-\d{2}$` + ida e volta por `Date.UTC`.
- [ ] **Step 4:** `listarPainel` usa `inicioDoDiaServico(agora)`. Teste novo em `pedidos.test.ts`: pedido entregue em `2026-11-28T07:30:00Z` (04:30 SP) aparece em `finalizadosHoje` com agora `07:50Z` e **não** aparece com agora `08:10Z`; pedido entregue em `08:10Z` aparece com agora `08:20Z` (Review Focus 1). Ajustar os testes antigos de virada à meia-noite para a nova regra.
- [ ] **Step 5:** Unit + db → PASS; lint, typecheck. Commit `feat: dia de serviço vira às 05:00`.

### Task 2: Observação nos dados e na API

**Files:**
- Modify: `src/db/schema.ts`, `src/lib/tipos.ts`, `src/lib/regras.ts` (`novoPedidoSchema`), `src/db/pedidos.ts` (`criarPedido`, montagem do `Pedido`)
- Create: `drizzle/0002_*.sql` (gerada por `$DC pnpm db:generate`)
- Test: `tests/unit/regras.test.ts`, `tests/db/pedidos.test.ts`, `tests/db/api.test.ts`

**Interfaces:**
- Produces: `Pedido.observacao: string | null`; `NovoPedido.observacao?: string | null` (o schema normaliza para `string | null`); coluna `pedidos.observacao text null`.

- [ ] **Step 1: Testes que falham:**
  - schema: `observacao: '  sem cebola  '` → `'sem cebola'`; `'   '` → `null`; ausente → `null`; 140 caracteres passa; 141 falha com "Observação com no máximo 140 caracteres"; `'sem cebola\nbem passado'` mantém a quebra (Review Focus 2).
  - db: `criarPedido` com observação → `listarPainel` devolve a mesma `observacao`; sem observação → `null`.
  - api: `POST /api/pedidos` com observação de 141 → 400 com a mensagem.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Coluna + migração gerada (conferir o SQL: `ALTER TABLE "pedidos" ADD COLUMN "observacao" text;`), tipos, schema (`.optional().transform(...)` resultando em `string | null`), gravação e leitura.
- [ ] **Step 4:** Unit + db → PASS; lint, typecheck. Commit `feat: observação no pedido (dados e API)`.

### Task 3: Observação na interface

**Files:**
- Modify: `src/components/FormNovoPedido.tsx` (+ CSS), `src/components/CartaoPedido.tsx` (+ CSS), `src/components/Finalizados.tsx` (+ CSS), `src/app/privacidade/page.tsx`
- Test: `tests/unit/FormNovoPedido.test.tsx`, `tests/unit/CartaoPedido.test.tsx`, um teste de `Finalizados` (criar `tests/unit/Finalizados.test.tsx` se não existir)

**Interfaces:**
- Consumes: `Pedido.observacao`, `NovoPedido.observacao` (Task 2).

- [ ] **Step 1: Testes que falham:**
  - Form: campo com rótulo "Observação (opcional)" e `placeholder` "Ex.: sem cebola, bem passado"; digitar "sem cebola" mostra "10/140"; enviar inclui `observacao: 'sem cebola'`; sem digitar, envia `observacao: null` ou omite (o schema normaliza); `maxLength` 140; o texto é mantido em "Tentar de novo".
  - Cartão: pedido com `observacao: 'sem cebola\nbem passado'` mostra o texto (as duas linhas visíveis, `white-space: pre-line`); com `observacao: null` não renderiza o bloco; no cartão atrasado o bloco continua presente.
  - Finalizados: mostra a observação quando houver.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar conforme spec seção 4 (textarea 2 linhas entre sabores e total; bloco com `MessageSquareText`, negrito, fundo `--papel-escuro`, borda esquerda `--cobre`; no atrasado fundo `rgba(0,0,0,0.18)` e texto `--papel`; quebra de linha, nunca corta). Privacidade: incluir "observações do pedido" na lista de dados guardados.
- [ ] **Step 4:** Unit → PASS; lint, typecheck, build. Commit `feat: observação no formulário e no cartão`.

### Task 4: Resumo do dia (dados e rota)

**Files:**
- Create: `src/db/resumo.ts`, `src/app/api/resumo/route.ts`
- Modify: `src/lib/tipos.ts` (`ResumoDia`), `src/lib/api.ts` (`buscarResumo`)
- Test: `tests/db/resumo.test.ts`, `tests/db/api.test.ts`, `tests/unit/api.test.ts`

**Interfaces:**
- Consumes: `diaDeServico`, `intervaloDoDia`, `diaValido` (Task 1).
- Produces: `interface ResumoDia` exatamente como a spec seção 5.1; `resumoDoDia(db: Db, dia: string, agora: Date): Promise<ResumoDia>`; `GET /api/resumo?dia=` (`force-dynamic`, `Cache-Control: no-store`, 400 `{erro:'Data inválida'}`); `buscarResumo(dia?: string): Promise<ResumoDia>` no cliente.

- [ ] **Step 1: Testes que falham** (`resumo.test.ts`, agora fixo `2026-11-28T03:00:00Z` = 28/11 00:00 SP, ainda dia de serviço `2026-11-27`; pedidos A a D criados entre `2026-11-27T08:00Z` e o agora):
  - Pedidos criados no dia 27: A (Carne×2 + Frango×1) entregue após 10 min; B (Carne×1) entregue após 20 min; C (Coração×3) cancelado; D (Frango×1) em preparação. → `anotados 4, entregues 2, cancelados 1, emAndamento 1, espetinhosVendidos 4, tempoMedioEsperaMs 900000, porSabor [{Carne,3},{Frango,1}]`, `dia '2026-11-27'`, `hoje '2026-11-27'`.
  - Pedido criado em `2026-11-28T06:00:00Z` (03:00 SP do dia 28) entra no resumo de `'2026-11-27'` e não no de `'2026-11-28'` (Review Focus 1).
  - Dia sem pedidos → zeros, `tempoMedioEsperaMs null`, `porSabor []`.
  - Sabor renomeado depois da venda: `porSabor` mostra o nome antigo (Review Focus 4).
  - Empate de quantidade ordena por nome asc.
  - Rota: sem `dia` usa o dia de serviço atual; `dia=2026-02-30` → 400 "Data inválida" (Review Focus 3); header `no-store`.
  - Cliente: `buscarResumo('2026-11-27')` chama `/api/resumo?dia=2026-11-27`; sem argumento chama `/api/resumo`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar com duas consultas agregadas (`count(*) filter (where status = ...)`, `avg(extract(epoch from finalizado_em - criado_em))` dos entregues em ms arredondado; `sum(quantidade)` por `nome_sabor` dos entregues), filtro `criado_em >= inicio and criado_em < fim`.
- [ ] **Step 4:** Unit + db → PASS; lint, typecheck. Commit `feat: resumo do dia agregado no banco`.

### Task 5: Tela de resumo do dia

**Files:**
- Create: `src/app/resumo/page.tsx`, `src/components/ResumoDia.tsx` (+ `ResumoDia.module.css`)
- Modify: `src/components/Topo.tsx` (+ CSS) (botão "Resumo do dia")
- Test: `tests/unit/ResumoDia.test.tsx`, `tests/unit/Topo.test.tsx` (criar se não existir)

**Interfaces:**
- Consumes: `buscarResumo`, `ResumoDia`, `somarDias`, `diaValido`, `formatarCronometro`.
- Produces: `<ResumoDia diaInicial?: string buscar?={(dia?: string) => Promise<ResumoDia>} />` (padrão `buscarResumo`); a página lê `?dia=` com `useSearchParams` (dentro de `Suspense`) e mantém a URL atualizada com `router.replace`.

- [ ] **Step 1: Testes que falham** (`buscar` mockado):
  - Mostra título "RESUMO DO DIA", a data por extenso ("sexta, 27/11/2026"), e os seis cartões com os valores do mock (Pedidos anotados 4, Entregues 2, Cancelados 1, Em andamento 1, Espetinhos vendidos 4, Tempo médio de espera "15:00") e a lista "Vendidos por sabor" na ordem recebida.
  - `tempoMedioEsperaMs: null` → "Sem entregas".
  - Dia com `anotados: 0` → "Nenhum pedido neste dia".
  - "Dia anterior" chama `buscar('2026-11-26')`; em `dia === hoje`, "Próximo dia" está desativado; "Hoje" chama `buscar` com o dia de hoje; o campo de data tem `max` = hoje.
  - `diaInicial` inválido ou futuro (Review Focus 3) → busca o dia de hoje.
  - Virada de mês: em `2026-03-01`, "Dia anterior" chama `buscar('2026-02-28')` (Review Focus 5).
  - `buscar` rejeitando com erro de rede → "Não foi possível carregar o resumo." e "Tentar de novo"; `ErroApi` 400 → mostra a mensagem do servidor e o botão "Hoje".
  - Topo: link "Resumo do dia" com `href="/resumo"`; o texto continua como nome acessível quando visualmente escondido.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar conforme spec seção 5.3 (cartões no estilo dos contadores, números em Oswald, link "Voltar ao painel", botão "Atualizar", `SessaoExpirada` → `router.replace('/entrar')`). Data por extenso com `Intl.DateTimeFormat('pt-BR', { weekday:'long', day:'2-digit', month:'2-digit', year:'numeric', timeZone:'UTC' })` sobre `Date.UTC` do dia, ajustando para "sexta, 27/11/2026".
- [ ] **Step 4:** Unit → PASS; lint, typecheck, build (rota `/resumo` listada). Commit `feat: tela de resumo do dia`.

### Task 6: Ponta a ponta, capturas e documentação

**Files:**
- Modify: `tests/e2e/fluxo.spec.ts`, `tests/e2e/telas.spec.ts`, `README.md`, `docs/superpowers/specs/2026-11-24-pedidos-espetinho-design.md` (nota apontando para a nova spec nas seções de dia e escopo)

- [ ] **Step 1:** `fluxo.spec.ts`: anotar "Bia" com Carne×2 e observação "sem cebola" → cartão mostra "sem cebola"; Pronto, Entregue; abrir "Resumo do dia" → Pedidos anotados ≥ 1, Entregues ≥ 1, "Carne" na lista (usar o banco limpo do `beforeEach`, então valores exatos: 1 e 1).
- [ ] **Step 2:** `telas.spec.ts`: capturas de `/resumo` (com dados) e do painel com um cartão com observação (inclusive atrasado) em 390x844 e 1024x768; manter a checagem de texto cortado.
- [ ] **Step 3:** `docker compose rm -sf app-e2e` e rodar o e2e documentado no README → PASS. Ler as capturas e conferir com a spec; corrigir CSS se houver defeito real.
- [ ] **Step 4:** README: seção curta do resumo do dia e da virada às 05:00. Spec v1: nota "dia de serviço vira às 05:00, ver spec 2026-11-27". Sem travessões.
- [ ] **Step 5:** Verificação final: lint, typecheck, unit, db, e2e → tudo verde. Commit `test: e2e e capturas de observação e resumo; docs`.
