import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Topo } from "@/components/Topo";

afterEach(cleanup);

describe("Topo", () => {
  it("tem o link Resumo do dia para /resumo, com o texto como nome acessível", () => {
    render(
      <Topo contadores={null} atrasadosPreparacao={0} atrasadosEspera={0} onNovoPedido={vi.fn()} />,
    );
    expect(screen.getByRole("link", { name: "Resumo do dia" })).toHaveAttribute("href", "/resumo");
  });
});
