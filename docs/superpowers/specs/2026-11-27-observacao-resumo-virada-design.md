# Observação, resumo do dia e virada às 05:00: design

Data: 2026-11-27
Status: aprovado em conversa; aguardando revisão desta especificação escrita.
Base: `docs/superpowers/specs/2026-11-24-pedidos-espetinho-design.md` (v1). Esta especificação só descreve o que muda.

## 1. Objetivo

O carrinho funciona de madrugada. O dono quer:

1. anotar uma **observação** no pedido (ex.: "sem cebola") e vê-la no cartão;
2. um **resumo do dia** com quantidades de pedidos e de espetinhos, inclusive de dias anteriores;
3. que o **dia vire às 05:00**, e não à meia-noite.

Sem deploy nesta etapa. Trabalho na branch `feat/v1` (PR #1).

## 2. Decisões

| Tema | Decisão |
|---|---|
| Dia de serviço | 05:00 até 04:59 do dia seguinte, fuso `America/Sao_Paulo`; constante `HORA_VIRADA = 5`, sem tela de configuração |
| Contadores Entregue/Cancelado e aba Finalizados | Continuam por `finalizado_em`, agora dentro do dia de serviço atual |
| Resumo | Por `criado_em` dentro do dia de serviço escolhido |
| Observação | Opcional, até 140 caracteres, sem edição depois de anotar |
| Resumo, conteúdo | Totais (A) e quantidade por sabor (B), com navegação entre dias (D). Gráfico por hora fica para depois |
| Resumo, navegação | Setas dia anterior/próximo, campo de data e botão "Hoje" |
| Resumo, cálculo | Agregação no banco (SQL) servida por rota própria |

## 3. Virada às 05:00

Em `src/lib/regras.ts`:

- `HORA_VIRADA = 5`.
- `diaDeServico(agora: Date): string` devolve a data `AAAA-MM-DD` do dia de serviço: a data local de São Paulo de `agora`, menos um dia se a hora local for menor que 5.
- `intervaloDoDia(dia: string): { inicio: Date; fim: Date }` devolve `[05:00 do dia, 05:00 do dia seguinte)` como instantes UTC, derivando o offset de São Paulo via `Intl` (como o `inicioDoDiaSP` atual).
- `inicioDoDiaServico(agora: Date): Date` = `intervaloDoDia(diaDeServico(agora)).inicio`.
- `inicioDoDiaSP` é removida; `listarPainel` passa a usar `inicioDoDiaServico`.

Exemplos (São Paulo, UTC-3):

| `agora` local | `diaDeServico` | Início do dia |
|---|---|---|
| 28/11 04:59 | 2026-11-27 | 27/11 05:00 (08:00Z) |
| 28/11 05:00 | 2026-11-28 | 28/11 05:00 (08:00Z) |
| 27/11 23:30 | 2026-11-27 | 27/11 05:00 (08:00Z) |

## 4. Observação

**Dados:** coluna `observacao text null` em `pedidos` (migração `0002`). `Pedido` ganha `observacao: string | null`.

**Validação** (`novoPedidoSchema`): `observacao` opcional; aplica `trim`; vazio vira `null`; máximo 140 caracteres com a mensagem "Observação com no máximo 140 caracteres". Sem travessões.

**Formulário de novo pedido:** campo de texto de várias linhas (`textarea`, 2 linhas, `maxLength` 140) depois da lista de sabores e antes do total, com rótulo "Observação (opcional)", exemplo "Ex.: sem cebola, bem passado" e contador "N/140". Enviado junto do pedido; mantido em reenvio, como o resto do formulário.

**Cartão do pedido:** se houver observação, um bloco logo abaixo dos itens, com ícone `MessageSquareText` (lucide), texto em negrito, fundo `--papel-escuro` e borda à esquerda `--cobre`. No cartão atrasado (fundo brasa), o bloco usa fundo `rgba(0,0,0,0.18)` e texto `--papel`, mantendo contraste. O texto quebra linha, nunca corta.

**Finalizados:** observação em uma linha menor abaixo do resumo dos itens.

**Privacidade:** a lista de dados guardados passa a incluir "observações do pedido".

## 5. Resumo do dia

### 5.1 Rota

`GET /api/resumo?dia=AAAA-MM-DD` (exige sessão, como as outras rotas; `Cache-Control: no-store`).

- Sem `dia`: usa `diaDeServico(new Date())`.
- `dia` inválido (formato ou data inexistente): `400 {erro:'Data inválida'}`.
- Resposta:

```ts
interface ResumoDia {
  dia: string                 // AAAA-MM-DD
  hoje: string                // dia de serviço atual, para a tela desativar "próximo"
  anotados: number            // pedidos com criado_em no intervalo
  entregues: number
  cancelados: number
  emAndamento: number         // preparacao + espera
  espetinhosVendidos: number  // soma das quantidades dos entregues
  tempoMedioEsperaMs: number | null  // média de finalizado_em - criado_em dos entregues; null sem entregas
  porSabor: { nome: string; quantidade: number }[]  // entregues, por nome_sabor, quantidade desc, nome asc
}
```

### 5.2 Repositório

`src/db/resumo.ts`: `resumoDoDia(db, dia: string, agora: Date): Promise<ResumoDia>`, com duas consultas agregadas (contagens/tempo médio por status; soma por `nome_sabor` dos entregues) filtradas por `criado_em >= inicio AND criado_em < fim`.

### 5.3 Tela `/resumo`

- Acesso: botão "Resumo do dia" no topo do painel (ícone `ChartColumn` do lucide); abaixo de 460 px só o ícone, com o texto como nome acessível. Na tela de resumo, link "Voltar ao painel".
- Cabeçalho: título "RESUMO DO DIA", data por extenso ("sexta, 27/11/2026"), setas "Dia anterior" e "Próximo dia" (desativada quando `dia === hoje`), campo `input type="date"` (máximo = `hoje`) e botão "Hoje".
- Cartões: Pedidos anotados, Entregues, Cancelados, Em andamento, Espetinhos vendidos, Tempo médio de espera (`formatarCronometro`; "Sem entregas" quando `null`).
- Lista "Vendidos por sabor": nome e quantidade, na ordem da API.
- Dia sem pedidos: "Nenhum pedido neste dia" no lugar dos cartões e da lista.
- Carrega ao abrir, ao trocar de dia e no botão "Atualizar". Sem consulta periódica.
- A data escolhida vai para a URL (`/resumo?dia=AAAA-MM-DD`), para voltar e recarregar no mesmo dia.
- Erros: rede ou timeout mostra "Não foi possível carregar o resumo." com "Tentar de novo"; sessão expirada vai para `/entrar`.
- Visual: identidade Brasamiga, números grandes (Oswald), cartões como os contadores do painel, sem gráficos.

## 6. Testes

- **Unitários:** `diaDeServico` e `intervaloDoDia` nos limites da tabela da seção 3 e na troca de mês/ano; `novoPedidoSchema` com observação (trim, vazio → null, 140 passa, 141 falha); `FormNovoPedido` envia a observação e mostra o contador; `CartaoPedido` mostra a observação (inclusive atrasado); tela de resumo (navegação, próximo desativado em hoje, vazio, erro).
- **Banco:** observação gravada e devolvida por `listarPainel`; `resumoDoDia` com pedidos entregues, cancelados e em andamento, por sabor, tempo médio, dia vazio, e pedido anotado às 03:00 contando no dia anterior; `listarPainel` com a virada às 05:00 (finalizado às 04:30 sai de "hoje" às 05:00).
- **Rota:** `GET /api/resumo` sem `dia`, com `dia` válido e com `dia` inválido.
- **Ponta a ponta:** anotar pedido com observação, ver no cartão, entregar, abrir o resumo e conferir 1 anotado, 1 entregue e o sabor.
- **Capturas:** resumo e cartão com observação em 390 px e 1024 px.

## 7. Fora do escopo

Gráfico de pedidos por hora; editar observação; horário de virada configurável na tela; exportar o resumo; deploy.
