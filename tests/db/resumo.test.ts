import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { getDb } from '@/db'
import { aplicarAcao, criarPedido } from '@/db/pedidos'
import { resumoDoDia } from '@/db/resumo'
import { editarSabor, listarSabores } from '@/db/sabores'

const db = getDb(process.env.DATABASE_URL_TEST!)
// 28/11 00:00 em São Paulo: ainda é o dia de serviço 2026-11-27.
const AGORA = new Date('2026-11-28T03:00:00Z')
const MIN = 60_000

async function sabor(nome: string) {
  const todos = await listarSabores(db)
  return todos.find((s) => s.nome === nome)!.id
}

async function criar(criadoEm: string, itens: [string, number][]) {
  const id = randomUUID()
  await criarPedido(
    db,
    {
      id,
      cliente: 'João',
      observacao: null,
      itens: await Promise.all(itens.map(async ([n, q]) => ({ saborId: await sabor(n), quantidade: q }))),
    },
    new Date(criadoEm),
  )
  return id
}

async function entregar(id: string, criadoEm: string, minutos: number) {
  const fim = new Date(new Date(criadoEm).getTime() + minutos * MIN)
  await aplicarAcao(db, id, 'pronto', fim)
  await aplicarAcao(db, id, 'entregue', fim)
}

describe('resumoDoDia', () => {
  it('agrega anotados, status, espetinhos, tempo médio e sabores', async () => {
    const t = '2026-11-27T20:00:00Z'
    const a = await criar(t, [['Carne', 2], ['Frango', 1]])
    await entregar(a, t, 10)
    const b = await criar(t, [['Carne', 1]])
    await entregar(b, t, 20)
    const c = await criar(t, [['Coração', 3]])
    await aplicarAcao(db, c, 'cancelar', AGORA)
    await criar(t, [['Frango', 1]])

    expect(await resumoDoDia(db, '2026-11-27', AGORA)).toEqual({
      dia: '2026-11-27',
      hoje: '2026-11-27',
      anotados: 4,
      entregues: 2,
      cancelados: 1,
      emAndamento: 1,
      espetinhosVendidos: 4,
      tempoMedioEsperaMs: 900000,
      porSabor: [
        { nome: 'Carne', quantidade: 3 },
        { nome: 'Frango', quantidade: 1 },
      ],
    })
  })

  it('pedido das 03:00 do dia 28 entra no dia 27 e não no dia 28', async () => {
    await criar('2026-11-28T06:00:00Z', [['Carne', 1]])
    const agora = new Date('2026-11-28T07:00:00Z')
    expect((await resumoDoDia(db, '2026-11-27', agora)).anotados).toBe(1)
    expect((await resumoDoDia(db, '2026-11-28', agora)).anotados).toBe(0)
  })

  it('dia sem pedidos devolve zeros', async () => {
    expect(await resumoDoDia(db, '2026-11-20', AGORA)).toEqual({
      dia: '2026-11-20',
      hoje: '2026-11-27',
      anotados: 0,
      entregues: 0,
      cancelados: 0,
      emAndamento: 0,
      espetinhosVendidos: 0,
      tempoMedioEsperaMs: null,
      porSabor: [],
    })
  })

  it('sabor renomeado depois da venda aparece com o nome antigo', async () => {
    const t = '2026-11-27T20:00:00Z'
    const id = await criar(t, [['Carne', 2]])
    await entregar(id, t, 5)
    await editarSabor(db, await sabor('Carne'), { nome: 'Picanha' })
    expect((await resumoDoDia(db, '2026-11-27', AGORA)).porSabor).toEqual([{ nome: 'Carne', quantidade: 2 }])
  })

  it('empate de quantidade ordena por nome', async () => {
    const t = '2026-11-27T20:00:00Z'
    const id = await criar(t, [['Frango', 2], ['Carne', 2]])
    await entregar(id, t, 5)
    expect((await resumoDoDia(db, '2026-11-27', AGORA)).porSabor).toEqual([
      { nome: 'Carne', quantidade: 2 },
      { nome: 'Frango', quantidade: 2 },
    ])
  })
})
