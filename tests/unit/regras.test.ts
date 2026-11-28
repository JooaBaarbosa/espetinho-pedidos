import { describe, expect, it } from 'vitest'
import {
  contarPedidos,
  estaAtrasado,
  formatarCronometro,
  diaDeServico,
  diaValido,
  inicioDoDiaServico,
  intervaloDoDia,
  somarDias,
  minutosAtraso,
  msDecorridos,
  novoPedidoSchema,
  proximoStatus,
  resumoItens,
  totalEspetinhos,
} from '@/lib/regras'
import type { ItemPedido, Pedido } from '@/lib/tipos'

const criado = '2026-11-24T20:00:00Z'
const em = (hhmmss: string) => new Date(`2026-11-24T${hhmmss}Z`)

describe('proximoStatus', () => {
  it('permite as transicoes validas', () => {
    expect(proximoStatus('preparacao', 'pronto')).toBe('espera')
    expect(proximoStatus('espera', 'entregue')).toBe('entregue')
    expect(proximoStatus('preparacao', 'cancelar')).toBe('cancelado')
    expect(proximoStatus('espera', 'cancelar')).toBe('cancelado')
  })
  it('recusa as invalidas', () => {
    expect(proximoStatus('preparacao', 'entregue')).toBeNull()
    expect(proximoStatus('espera', 'pronto')).toBeNull()
    expect(proximoStatus('entregue', 'cancelar')).toBeNull()
    expect(proximoStatus('cancelado', 'pronto')).toBeNull()
  })
})

describe('atraso', () => {
  it('igual ao maximo nao atrasa', () => {
    expect(estaAtrasado({ status: 'preparacao', criadoEm: criado }, em('20:15:00'), 15)).toBe(false)
  })
  it('passou do maximo atrasa', () => {
    expect(estaAtrasado({ status: 'preparacao', criadoEm: criado }, em('20:15:01'), 15)).toBe(true)
  })
  it('entregue nunca atrasa, espera atrasa', () => {
    expect(estaAtrasado({ status: 'entregue', criadoEm: criado }, em('21:00:00'), 15)).toBe(false)
    expect(estaAtrasado({ status: 'espera', criadoEm: criado }, em('21:00:00'), 15)).toBe(true)
  })
  it('minutosAtraso arredonda para baixo', () => {
    expect(minutosAtraso({ status: 'preparacao', criadoEm: criado }, em('20:19:59'), 15)).toBe(4)
  })
  it('minutosAtraso e 0 quando nao atrasado', () => {
    expect(minutosAtraso({ status: 'preparacao', criadoEm: criado }, em('20:10:00'), 15)).toBe(0)
    expect(minutosAtraso({ status: 'entregue', criadoEm: criado }, em('21:00:00'), 15)).toBe(0)
  })
})

describe('msDecorridos', () => {
  it('nunca e negativo', () => {
    expect(msDecorridos('2026-11-24T21:00:00Z', em('20:00:00'))).toBe(0)
  })
  it('calcula a diferenca', () => {
    expect(msDecorridos(criado, em('20:01:00'))).toBe(60_000)
  })
})

describe('formatarCronometro', () => {
  it('formata mm:ss e h:mm:ss', () => {
    expect(formatarCronometro(0)).toBe('00:00')
    expect(formatarCronometro(65_000)).toBe('01:05')
    expect(formatarCronometro(3_600_000)).toBe('1:00:00')
    expect(formatarCronometro(3_725_000)).toBe('1:02:05')
  })
})

describe('dia de servico (virada as 05:00)', () => {
  it('diaDeServico respeita a virada das 05:00 em SP', () => {
    expect(diaDeServico(new Date('2026-11-28T07:59:00Z'))).toBe('2026-11-27')
    expect(diaDeServico(new Date('2026-11-28T08:00:00Z'))).toBe('2026-11-28')
    expect(diaDeServico(new Date('2026-11-28T02:30:00Z'))).toBe('2026-11-27')
  })
  it('diaDeServico volta para o ano anterior antes das 05:00 de 01/01', () => {
    expect(diaDeServico(new Date('2027-01-01T06:00:00Z'))).toBe('2026-12-31')
  })
  it('intervaloDoDia vai de 05:00 a 05:00 do dia seguinte', () => {
    const { inicio, fim } = intervaloDoDia('2026-11-27')
    expect(inicio.toISOString()).toBe('2026-11-27T08:00:00.000Z')
    expect(fim.toISOString()).toBe('2026-11-28T08:00:00.000Z')
  })
  it('inicioDoDiaServico devolve as 05:00 do dia de servico', () => {
    expect(inicioDoDiaServico(new Date('2026-11-28T07:59:00Z')).toISOString()).toBe('2026-11-27T08:00:00.000Z')
    expect(inicioDoDiaServico(new Date('2026-11-28T08:00:00Z')).toISOString()).toBe('2026-11-28T08:00:00.000Z')
  })
})

describe('somarDias', () => {
  it('atravessa fim de mes, ano bissexto e ano', () => {
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28')
    expect(somarDias('2028-03-01', -1)).toBe('2028-02-29')
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('diaValido', () => {
  it('aceita datas reais e recusa o resto', () => {
    expect(diaValido('2026-11-27')).toBe(true)
    expect(diaValido('2026-02-30')).toBe(false)
    expect(diaValido('27/11/2026')).toBe(false)
    expect(diaValido('')).toBe(false)
  })
})

const pedido = (status: Pedido['status']): Pedido => ({
  id: crypto.randomUUID(),
  cliente: 'X',
  status,
  criadoEm: criado,
  prontoEm: null,
  finalizadoEm: null,
  observacao: null,
  itens: [],
})

describe('contarPedidos', () => {
  it('conta por status', () => {
    const ativos = [pedido('preparacao'), pedido('preparacao'), pedido('espera')]
    const fin = [pedido('entregue'), pedido('entregue'), pedido('entregue'), pedido('cancelado')]
    expect(contarPedidos(ativos, fin)).toEqual({ preparacao: 2, espera: 1, entregue: 3, cancelado: 1 })
  })
})

describe('novoPedidoSchema', () => {
  const base = {
    id: '3f2b8c1e-9d4a-4b6e-8a7c-1d2e3f4a5b6c',
    cliente: 'Maria',
    itens: [{ saborId: 1, quantidade: 2 }],
  }
  const msgs = (v: unknown) => {
    const r = novoPedidoSchema.safeParse(v)
    return r.success ? [] : r.error.issues.map((i) => i.message)
  }

  it('apara o cliente', () => {
    const r = novoPedidoSchema.parse({ ...base, cliente: '  João  ' })
    expect(r.cliente).toBe('João')
  })
  it('cliente vazio falha', () => {
    expect(msgs({ ...base, cliente: '   ' })).toContain('Informe o nome do cliente')
  })
  it('limite de 40 caracteres', () => {
    expect(msgs({ ...base, cliente: 'a'.repeat(41) })).toContain('Nome do cliente com no máximo 40 caracteres')
    expect(novoPedidoSchema.safeParse({ ...base, cliente: 'a'.repeat(40) }).success).toBe(true)
  })
  it('itens vazios falha', () => {
    expect(msgs({ ...base, itens: [] })).toContain('Escolha pelo menos um sabor')
  })
  it('quantidade de 1 a 50', () => {
    for (const q of [0, 51]) {
      expect(msgs({ ...base, itens: [{ saborId: 1, quantidade: q }] })).toContain('Quantidade deve ser de 1 a 50')
    }
    for (const q of [1, 50]) {
      expect(novoPedidoSchema.safeParse({ ...base, itens: [{ saborId: 1, quantidade: q }] }).success).toBe(true)
    }
  })
  it('sabor repetido falha', () => {
    const itens = [
      { saborId: 1, quantidade: 1 },
      { saborId: 1, quantidade: 2 },
    ]
    expect(msgs({ ...base, itens })).toContain('Sabor repetido no pedido')
  })
  describe('observacao', () => {
    it('apara os espacos', () => {
      expect(novoPedidoSchema.parse({ ...base, observacao: '  sem cebola  ' }).observacao).toBe('sem cebola')
    })
    it('so espacos vira null', () => {
      expect(novoPedidoSchema.parse({ ...base, observacao: '   ' }).observacao).toBeNull()
    })
    it('ausente ou null vira null', () => {
      expect(novoPedidoSchema.parse(base).observacao).toBeNull()
      expect(novoPedidoSchema.parse({ ...base, observacao: null }).observacao).toBeNull()
    })
    it('140 caracteres passa e 141 falha', () => {
      expect(novoPedidoSchema.safeParse({ ...base, observacao: 'a'.repeat(140) }).success).toBe(true)
      expect(msgs({ ...base, observacao: 'a'.repeat(141) })).toContain('Observação com no máximo 140 caracteres')
    })
    it('limita quebras de linha consecutivas a uma linha em branco', () => {
      const obs = (v: string) => novoPedidoSchema.parse({ ...base, observacao: v }).observacao
      expect(obs('a\n\n\n\nb')).toBe('a\n\nb')
      expect(obs('a\nb')).toBe('a\nb')
      expect(obs('a\n\nb')).toBe('a\n\nb')
      expect(obs('a\r\n\r\n\r\nb')).toBe('a\n\nb')
    })
    it('mantem a quebra de linha', () => {
      expect(novoPedidoSchema.parse({ ...base, observacao: 'sem cebola\nbem passado' }).observacao).toBe(
        'sem cebola\nbem passado',
      )
    })
  })
  it('id nao uuid falha', () => {
    expect(msgs({ ...base, id: 'abc' })).toContain('Identificador do pedido inválido')
  })
})

describe('resumo de itens', () => {
  const itens: ItemPedido[] = [
    { saborId: 1, nomeSabor: 'Carne', quantidade: 2 },
    { saborId: 2, nomeSabor: 'Frango', quantidade: 1 },
  ]
  it('resume e soma', () => {
    expect(resumoItens(itens)).toBe('2 Carne · 1 Frango')
    expect(totalEspetinhos(itens)).toBe(3)
  })
})
