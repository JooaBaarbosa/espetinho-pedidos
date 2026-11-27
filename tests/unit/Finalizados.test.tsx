import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Finalizados } from "@/components/Finalizados";
import type { Pedido } from "@/lib/tipos";

afterEach(cleanup);

function pedido(observacao: string | null): Pedido {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    cliente: "Ana",
    status: "entregue",
    criadoEm: "2026-11-27T15:00:00.000Z",
    prontoEm: "2026-11-27T15:08:00.000Z",
    finalizadoEm: "2026-11-27T15:10:00.000Z",
    observacao,
    itens: [{ saborId: 1, nomeSabor: "Carne", quantidade: 2 }],
  };
}

describe("Finalizados", () => {
  it("mostra a observação do pedido quando houver", () => {
    render(<Finalizados pedidos={[pedido("sem cebola")]} />);
    expect(screen.getByTestId("observacao-finalizado")).toHaveTextContent("sem cebola");
  });

  it("sem observação não mostra a linha", () => {
    render(<Finalizados pedidos={[pedido(null)]} />);
    expect(screen.queryByTestId("observacao-finalizado")).not.toBeInTheDocument();
  });
});
