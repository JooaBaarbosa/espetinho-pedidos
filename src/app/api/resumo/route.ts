import { getDb } from '@/db'
import { resumoDoDia } from '@/db/resumo'
import { diaDeServico, diaValido } from '@/lib/regras'
import { erro, json, tratarErro } from '../responder'

export const dynamic = 'force-dynamic'

export async function GET(req: Request): Promise<Response> {
  try {
    const agora = new Date()
    const dia = new URL(req.url).searchParams.get('dia') ?? diaDeServico(agora)
    if (!diaValido(dia)) return erro('Data inválida', 400)
    return json(await resumoDoDia(getDb(), dia, agora), 200, { 'Cache-Control': 'no-store' })
  } catch (e) {
    return tratarErro(e)
  }
}
