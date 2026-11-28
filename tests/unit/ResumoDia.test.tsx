import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResumoDia } from "@/components/ResumoDia";
import { ErroApi, SessaoExpirada } from "@/lib/api";
import type { ResumoDia as Dados } from "@/lib/tipos";

const roteador = { replace: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => roteador }));

function dados(parcial: Partial<Dados> = {}): Dados {
  return {
    dia: "2026-11-27",
    hoje: "2026-11-27",
    anotados: 4,
    entregues: 2,
    cancelados: 1,
    emAndamento: 1,
    espetinhosVendidos: 4,
    tempoMedioEsperaMs: 15 * 60_000,
    porSabor: [
      { nome: "Carne", quantidade: 3 },
      { nome: "Frango", quantidade: 1 },
    ],
    ...parcial,
  };
}

function mockBuscar(base: Partial<Dados> = {}) {
  return vi.fn((dia?: string) => Promise.resolve(dados({ ...base, dia: dia ?? "2026-11-27" })));
}

function cartao(rotulo: string): HTMLElement {
  return screen.getByText(rotulo).closest("li") as HTMLElement;
}

beforeEach(() => {
  // Meio-dia em SP (15:00 UTC) de 27/11/2026: dia de serviço 2026-11-27.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-27T15:00:00Z"));
  roteador.replace.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ResumoDia", () => {
  it("mostra título, data por extenso, os seis cartões e a lista por sabor", async () => {
    render(<ResumoDia buscar={mockBuscar()} />);
    expect(screen.getByRole("heading", { name: "RESUMO DO DIA" })).toBeInTheDocument();
    expect(screen.getByText("sexta, 27/11/2026")).toBeInTheDocument();
    expect(await screen.findByText("Pedidos anotados")).toBeInTheDocument();
    expect(within(cartao("Pedidos anotados")).getByText("4")).toBeInTheDocument();
    expect(within(cartao("Entregues")).getByText("2")).toBeInTheDocument();
    expect(within(cartao("Cancelados")).getByText("1")).toBeInTheDocument();
    expect(within(cartao("Em andamento")).getByText("1")).toBeInTheDocument();
    expect(within(cartao("Espetinhos vendidos")).getByText("4")).toBeInTheDocument();
    expect(within(cartao("Tempo médio de espera")).getByText("15:00")).toBeInTheDocument();
    const lista = screen.getByRole("list", { name: "Vendidos por sabor" });
    const itens = within(lista).getAllByRole("listitem");
    expect(itens[0]).toHaveTextContent("Carne");
    expect(itens[0]).toHaveTextContent("3");
    expect(itens[1]).toHaveTextContent("Frango");
  });

  it("sem entregas mostra 'Sem entregas' no tempo médio", async () => {
    render(<ResumoDia buscar={mockBuscar({ tempoMedioEsperaMs: null, entregues: 0 })} />);
    expect(await screen.findByText("Sem entregas")).toBeInTheDocument();
  });

  it("dia sem pedidos mostra 'Nenhum pedido neste dia'", async () => {
    render(<ResumoDia buscar={mockBuscar({ anotados: 0, porSabor: [] })} />);
    expect(await screen.findByText("Nenhum pedido neste dia")).toBeInTheDocument();
    expect(screen.queryByText("Pedidos anotados")).not.toBeInTheDocument();
  });

  it("Dia anterior busca o dia anterior; Próximo dia fica desativado em hoje", async () => {
    const buscar = mockBuscar();
    const aoMudarDia = vi.fn();
    render(<ResumoDia buscar={buscar} aoMudarDia={aoMudarDia} />);
    await screen.findByText("Pedidos anotados");
    expect(screen.getByRole("button", { name: "Próximo dia" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Dia anterior" }));
    await waitFor(() => expect(buscar).toHaveBeenLastCalledWith("2026-11-26"));
    expect(aoMudarDia).toHaveBeenLastCalledWith("2026-11-26");
    expect(screen.getByRole("button", { name: "Próximo dia" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Próximo dia" }));
    await waitFor(() => expect(buscar).toHaveBeenLastCalledWith("2026-11-27"));
  });

  it("Hoje busca o dia de hoje e o campo de data tem max = hoje", async () => {
    const buscar = mockBuscar();
    render(<ResumoDia buscar={buscar} diaInicial="2026-11-20" />);
    await waitFor(() => expect(buscar).toHaveBeenCalledWith("2026-11-20"));
    const campo = screen.getByLabelText("Data");
    expect(campo).toHaveAttribute("max", "2026-11-27");
    expect(campo).toHaveValue("2026-11-20");
    await userEvent.click(screen.getByRole("button", { name: "Hoje" }));
    await waitFor(() => expect(buscar).toHaveBeenLastCalledWith("2026-11-27"));
  });

  it.each(["2026-02-30", "lixo", "2026-12-01"])("diaInicial %s volta para hoje", async (inicial) => {
    const buscar = mockBuscar();
    render(<ResumoDia buscar={buscar} diaInicial={inicial} />);
    await waitFor(() => expect(buscar).toHaveBeenCalledWith("2026-11-27"));
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it("virada de mês: em 2026-03-01 o Dia anterior busca 2026-02-28", async () => {
    const buscar = mockBuscar();
    render(<ResumoDia buscar={buscar} diaInicial="2026-03-01" />);
    await screen.findByText("Pedidos anotados");
    await userEvent.click(screen.getByRole("button", { name: "Dia anterior" }));
    await waitFor(() => expect(buscar).toHaveBeenLastCalledWith("2026-02-28"));
  });

  it("erro de rede mostra mensagem e Tentar de novo, que busca de novo", async () => {
    const buscar = vi.fn().mockRejectedValueOnce(new TypeError("fetch")).mockResolvedValue(dados());
    render(<ResumoDia buscar={buscar} />);
    expect(await screen.findByText("Não foi possível carregar o resumo.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Pedidos anotados")).toBeInTheDocument();
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("ErroApi 500 trata como erro de rede e permite tentar de novo", async () => {
    const buscar = vi.fn().mockRejectedValueOnce(new ErroApi("Erro interno", 500)).mockResolvedValue(dados());
    render(<ResumoDia buscar={buscar} />);
    expect(await screen.findByText("Não foi possível carregar o resumo.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Pedidos anotados")).toBeInTheDocument();
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("explica a regra de contagem do dia", async () => {
    render(<ResumoDia buscar={mockBuscar()} />);
    expect(
      await screen.findByText("Conta os pedidos anotados entre 05:00 deste dia e 05:00 do dia seguinte."),
    ).toBeInTheDocument();
  });

  it("ErroApi 400 mostra a mensagem do servidor e o botão Hoje", async () => {
    render(<ResumoDia buscar={vi.fn().mockRejectedValue(new ErroApi("Data inválida", 400))} />);
    expect(await screen.findByText("Data inválida")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hoje" })).toBeInTheDocument();
  });

  it("sessão expirada vai para /entrar", async () => {
    render(<ResumoDia buscar={vi.fn().mockRejectedValue(new SessaoExpirada())} />);
    await waitFor(() => expect(roteador.replace).toHaveBeenCalledWith("/entrar"));
  });

  it("resposta atrasada de um dia antigo não sobrescreve o dia atual", async () => {
    let resolverLento!: (d: Dados) => void;
    const buscar = vi
      .fn()
      .mockReturnValueOnce(new Promise<Dados>((r) => (resolverLento = r)))
      .mockResolvedValueOnce(dados({ dia: "2026-11-26", anotados: 9 }));
    render(<ResumoDia buscar={buscar} />);
    await userEvent.click(screen.getByRole("button", { name: "Dia anterior" }));
    expect(await screen.findByText("9")).toBeInTheDocument();
    await act(async () => {
      resolverLento(dados({ anotados: 7 }));
    });
    expect(screen.queryByText("7")).not.toBeInTheDocument();
    expect(screen.getByText("9")).toBeInTheDocument();
  });

  it("limpar o campo de data não busca de novo e mantém o dia", async () => {
    const buscar = mockBuscar();
    render(<ResumoDia buscar={buscar} />);
    await screen.findByText("Pedidos anotados");
    const campo = screen.getByLabelText("Data");
    fireEvent.change(campo, { target: { value: "" } });
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(campo).toHaveValue("2026-11-27");
    expect(screen.getByText("sexta, 27/11/2026")).toBeInTheDocument();
  });
});
