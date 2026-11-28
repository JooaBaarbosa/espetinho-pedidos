import { and, gte, lt, sql } from 'drizzle-orm'
import { diaDeServico, intervaloDoDia } from '@/lib/regras'
import type { ResumoDia } from '@/lib/tipos'
import type { Db } from '.'
import { itensPedido, pedidos } from './schema'

/** Resumo dos pedidos anotados no dia de serviço `dia` (AAAA-MM-DD); `agora` define `hoje`. */
export async function resumoDoDia(db: Db, dia: string, agora: Date): Promise<ResumoDia> {
  const { inicio, fim } = intervaloDoDia(dia)
  const noDia = and(gte(pedidos.criadoEm, inicio), lt(pedidos.criadoEm, fim))

  const [[totais], porSabor] = await Promise.all([
    db
      .select({
        anotados: sql<string>`count(*)`,
        entregues: sql<string>`count(*) filter (where ${pedidos.status} = 'entregue')`,
        cancelados: sql<string>`count(*) filter (where ${pedidos.status} = 'cancelado')`,
        emAndamento: sql<string>`count(*) filter (where ${pedidos.status} in ('preparacao', 'espera'))`,
        tempoMedioMs: sql<
          string | null
        >`avg(extract(epoch from ${pedidos.finalizadoEm} - ${pedidos.criadoEm}) * 1000) filter (where ${pedidos.status} = 'entregue')`,
      })
      .from(pedidos)
      .where(noDia),
    db
      .select({
        nome: itensPedido.nomeSabor,
        quantidade: sql<string>`sum(${itensPedido.quantidade})`,
      })
      .from(itensPedido)
      .innerJoin(pedidos, sql`${pedidos.id} = ${itensPedido.pedidoId}`)
      .where(and(noDia, sql`${pedidos.status} = 'entregue'`))
      .groupBy(itensPedido.nomeSabor)
      .orderBy(sql`sum(${itensPedido.quantidade}) desc`, itensPedido.nomeSabor),
  ])

  const lista = porSabor.map((s) => ({ nome: s.nome, quantidade: Number(s.quantidade) }))
  return {
    dia,
    hoje: diaDeServico(agora),
    anotados: Number(totais!.anotados),
    entregues: Number(totais!.entregues),
    cancelados: Number(totais!.cancelados),
    emAndamento: Number(totais!.emAndamento),
    espetinhosVendidos: lista.reduce((soma, s) => soma + s.quantidade, 0),
    tempoMedioEsperaMs: totais!.tempoMedioMs === null ? null : Math.round(Number(totais!.tempoMedioMs)),
    porSabor: lista,
  }
}
