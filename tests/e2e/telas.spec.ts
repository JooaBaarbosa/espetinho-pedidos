import { expect, test, type Locator, type Page } from "@playwright/test";
import { inicioDoDiaServico } from "../../src/lib/regras";
import { cartao, entrar, noBanco, reiniciarBanco } from "./apoio";

/**
 * Capturas das telas principais em celular e tablet para conferência visual
 * (salvas em test-results/screenshots/, fora do git). Também garante que nenhuma
 * tela rola na horizontal e que nenhum texto visível sai cortado.
 */
const LARGURAS = [
  { nome: "390", width: 390, height: 844 },
  { nome: "768", width: 768, height: 1024 },
  // 900 e 1000: em volta do ponto em que o topo passa a ter uma linha só.
  { nome: "900", width: 900, height: 768 },
  { nome: "1000", width: 1000, height: 768 },
  { nome: "1024", width: 1024, height: 768 },
];

const PASTA = "test-results/screenshots";

/** Observação no limite de 140 caracteres e sem espaços: só quebra se o cartão forçar. */
const OBSERVACAO_LONGA = "bempassado".repeat(14);
const OBSERVACAO_DUAS_LINHAS = "sem cebola\nmolho à parte";

type Caixa = { x: number; y: number; width: number; height: number };

async function semRolagemHorizontal(page: Page) {
  const { rolagem, largura } = await page.evaluate(() => ({
    rolagem: document.documentElement.scrollWidth,
    largura: document.documentElement.clientWidth,
  }));
  expect(rolagem).toBeLessThanOrEqual(largura);
}

/**
 * Textos cortados dentro de `area`: elementos visíveis cujo conteúdo passa da própria
 * largura. Ignora os textos escondidos só para leitor de tela (1 px de largura).
 */
async function textosCortados(area: Locator): Promise<string[]> {
  return area.evaluateAll((raizes) =>
    raizes.flatMap((raiz) =>
      [raiz, ...Array.from(raiz.querySelectorAll("*"))]
        .filter((el) => el instanceof HTMLElement && el.getBoundingClientRect().width > 1)
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.textContent ?? ""),
    ),
  );
}

async function caixa(alvo: Locator): Promise<Caixa> {
  const c = await alvo.boundingBox();
  if (!c) throw new Error("elemento sem caixa na tela");
  return c;
}

function sobrepoe(a: Caixa, b: Caixa): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function capturar(page: Page, nome: string) {
  await semRolagemHorizontal(page);
  await page.screenshot({ path: `${PASTA}/${nome}.png`, fullPage: true });
}

/** Minutos de atraso esperados no cartão do João (definidos no `beforeEach`). */
let atrasoJoao = 5;

test.beforeEach(async () => {
  test.setTimeout(180_000);
  await reiniciarBanco();
  // Pedidos de demonstração, todos dentro do dia de serviço atual (que vira às 05:00):
  // João anotado há até 20 min e atrasado, Maria há até 2 min e no prazo, e Pedro já
  // entregue, para o resumo do dia ter números e sabores. Normalmente João tem 20 min com
  // o tempo máximo padrão de 15 (atrasado 5 min). Logo depois da virada os tempos encolhem
  // para caber no dia, e o tempo máximo baixa junto para o João continuar atrasado.
  let decorridoMin = (Date.now() - inicioDoDiaServico(new Date()).getTime()) / 60_000;
  if (decorridoMin < 2.1) {
    // Na virada exata ninguém pode estar atrasado: espera o dia ter 2 minutos.
    await new Promise((r) => setTimeout(r, (2.1 - decorridoMin) * 60_000));
    decorridoMin = 2.1;
  }
  const joaoMin = Math.min(20, Math.floor(decorridoMin));
  const tempoMax = joaoMin >= 6 ? joaoMin - 5 : 1;
  atrasoJoao = joaoMin - tempoMax;
  const mariaMin = tempoMax >= 3 ? 2 : 0;
  const pedroMin = Math.min(10, joaoMin);
  const antes = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  await noBanco("UPDATE config SET tempo_max_min = $1", [tempoMax]);
  await noBanco(
    `INSERT INTO pedidos (id, cliente, criado_em, status, pronto_em, finalizado_em) VALUES
      ('00000000-0000-4000-8000-000000000001', 'João', $1, 'preparacao', null, null),
      ('00000000-0000-4000-8000-000000000002', 'Maria Eduarda', $2, 'preparacao', null, null),
      ('00000000-0000-4000-8000-000000000003', 'Pedro', $3, 'entregue', $4, $5)`,
    [antes(joaoMin), antes(mariaMin), antes(pedroMin), antes(pedroMin * 0.6), antes(pedroMin * 0.4)],
  );
  await noBanco(`
    INSERT INTO itens_pedido (pedido_id, sabor_id, nome_sabor, quantidade) VALUES
      ('00000000-0000-4000-8000-000000000001', 1, 'Carne', 3),
      ('00000000-0000-4000-8000-000000000001', 7, 'Coração', 2),
      ('00000000-0000-4000-8000-000000000002', 2, 'Frango', 1),
      ('00000000-0000-4000-8000-000000000002', 6, 'Kafta com queijo', 2),
      ('00000000-0000-4000-8000-000000000003', 1, 'Carne', 2),
      ('00000000-0000-4000-8000-000000000003', 6, 'Kafta com queijo', 1);
  `);
  await noBanco(
    `UPDATE pedidos SET observacao = CASE id
       WHEN '00000000-0000-4000-8000-000000000001' THEN $1
       WHEN '00000000-0000-4000-8000-000000000002' THEN $2
       ELSE 'sem sal' END`,
    [OBSERVACAO_LONGA, OBSERVACAO_DUAS_LINHAS],
  );
});

for (const { nome, width, height } of LARGURAS) {
  test(`telas em ${nome} px`, async ({ page, browser }) => {
    await page.setViewportSize({ width, height });

    const anonimo = await browser.newContext({ viewport: { width, height } });
    const telaEntrar = await anonimo.newPage();
    await telaEntrar.goto("/entrar");
    await expect(telaEntrar.getByLabel("Senha")).toBeVisible();
    await capturar(telaEntrar, `entrar-${nome}`);
    await anonimo.close();

    await entrar(page);
    await expect(page.getByRole("heading", { name: "PEDIDOS" })).toBeInViewport();
    const joao = cartao(page, "preparacao", "JOÃO");
    const maria = cartao(page, "preparacao", "MARIA EDUARDA");
    await expect(joao).toContainText(`ATRASADO ${atrasoJoao} MIN`);
    await expect(joao.getByTestId("observacao")).toHaveText(OBSERVACAO_LONGA);
    await expect(maria.getByTestId("observacao")).toHaveText(OBSERVACAO_DUAS_LINHAS);

    // Topo: contadores e botões (Novo pedido, Resumo do dia, Configurações) sem texto
    // cortado, sem se sobrepor e dentro da tela.
    expect(await textosCortados(page.getByRole("banner"))).toEqual([]);
    const caixaContadores = await caixa(page.getByRole("list", { name: "Resumo dos pedidos" }));
    const caixaMarca = await caixa(page.getByRole("heading", { name: "PEDIDOS" }));
    for (const botao of [
      page.getByRole("button", { name: "Novo pedido" }),
      page.getByRole("link", { name: "Resumo do dia" }),
      page.getByRole("link", { name: "Configurações" }),
    ]) {
      const c = await caixa(botao);
      expect(sobrepoe(caixaContadores, c)).toBe(false);
      expect(sobrepoe(caixaMarca, c)).toBe(false);
      expect(c.x + c.width).toBeLessThanOrEqual(width);
    }

    // As observações quebram dentro do cartão, sem passar da borda.
    for (const c of [joao, maria]) {
      expect(await textosCortados(c)).toEqual([]);
      const caixaCartao = await caixa(c);
      const caixaObs = await caixa(c.getByTestId("observacao"));
      expect(caixaObs.x + caixaObs.width).toBeLessThanOrEqual(caixaCartao.x + caixaCartao.width);
    }
    await expect(page.locator("#secao-finalizados").getByTestId("observacao-finalizado")).toHaveText(
      "sem sal",
    );
    await capturar(page, `painel-${nome}`);
    await joao.screenshot({ path: `${PASTA}/cartao-atrasado-${nome}.png` });

    await page.getByRole("button", { name: "Novo pedido" }).click();
    const dialogo = page.getByRole("dialog", { name: "Novo pedido" });
    await dialogo.getByLabel("Nome do cliente").fill("Ana");
    await dialogo.getByRole("checkbox", { name: "Carne", exact: true }).check();
    await dialogo.getByRole("button", { name: "Aumentar Carne", exact: true }).click();
    await dialogo.getByLabel("Observação (opcional)").fill("sem cebola, bem passado");
    await expect(dialogo.getByText("23/140")).toBeVisible();
    await semRolagemHorizontal(page);
    expect(await textosCortados(dialogo)).toEqual([]);
    await dialogo.getByLabel("Nome do cliente").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${PASTA}/novo-pedido-${nome}.png` });
    await dialogo.getByLabel("Observação (opcional)").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${PASTA}/novo-pedido-observacao-${nome}.png` });
    await dialogo.getByRole("button", { name: "Fechar" }).click();

    await page.getByRole("link", { name: "Resumo do dia" }).click();
    await expect(page.getByRole("heading", { name: "RESUMO DO DIA" })).toBeVisible();
    const anotados = page
      .getByRole("list", { name: "Números do dia" })
      .getByRole("listitem")
      .filter({ hasText: "Pedidos anotados" });
    await expect(anotados.getByText(/^\d+$/)).toHaveText("3");
    await expect(page.getByRole("list", { name: "Vendidos por sabor" })).toContainText("Carne");
    expect(await textosCortados(page.getByRole("main"))).toEqual([]);
    await capturar(page, `resumo-${nome}`);

    await page.getByRole("button", { name: "Dia anterior" }).click();
    await expect(page.getByText("Nenhum pedido neste dia")).toBeVisible();
    expect(await textosCortados(page.getByRole("main"))).toEqual([]);
    await capturar(page, `resumo-vazio-${nome}`);

    await page.goto("/configuracoes");
    await expect(page.getByRole("button", { name: "Salvar" })).toBeVisible();
    await capturar(page, `configuracoes-${nome}`);
  });
}
