export type Status = 'preparacao' | 'espera' | 'entregue' | 'cancelado'
export type Acao = 'pronto' | 'entregue' | 'cancelar'

export interface ItemPedido {
  saborId: number
  nomeSabor: string
  quantidade: number
}

/** Datas em ISO 8601. */
export interface Pedido {
  id: string
  cliente: string
  status: Status
  criadoEm: string
  prontoEm: string | null
  finalizadoEm: string | null
  observacao: string | null
  itens: ItemPedido[]
}

export interface Contadores {
  preparacao: number
  espera: number
  entregue: number
  cancelado: number
}

export interface PainelResposta {
  agora: string
  tempoMaxMin: number
  ativos: Pedido[]
  finalizadosHoje: Pedido[]
  contadores: Contadores
}

export interface ResumoDia {
  dia: string // AAAA-MM-DD
  hoje: string // dia de serviço atual, para a tela desativar "próximo"
  anotados: number // pedidos com criado_em no intervalo
  entregues: number
  cancelados: number
  emAndamento: number // preparacao + espera
  espetinhosVendidos: number // soma das quantidades dos entregues
  tempoMedioEsperaMs: number | null // média de finalizado_em - criado_em dos entregues; null sem entregas
  porSabor: { nome: string; quantidade: number }[] // entregues, por nome_sabor, quantidade desc, nome asc
}

export interface Sabor {
  id: number
  nome: string
  ativo: boolean
  ordem: number
}
