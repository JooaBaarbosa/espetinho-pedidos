"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { buscarResumo, ErroApi, SessaoExpirada } from "@/lib/api";
import { diaDeServico, diaValido, formatarCronometro, somarDias } from "@/lib/regras";
import type { ResumoDia as Dados } from "@/lib/tipos";
import styles from "./ResumoDia.module.css";

type Props = {
  diaInicial?: string;
  buscar?: (dia?: string) => Promise<Dados>;
  /** Avisa a página para manter a URL em sincronia (`/resumo?dia=...`). */
  aoMudarDia?: (dia: string) => void;
};

const MSG_REDE = "Não foi possível carregar o resumo.";

/** "2026-11-27" vira "sexta, 27/11/2026". */
function dataPorExtenso(dia: string): string {
  const [ano, mes, d] = dia.split("-").map(Number) as [number, number, number];
  const texto = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(ano, mes - 1, d)));
  // "sexta-feira, 27/11/2026" vira "sexta, 27/11/2026".
  return texto.replace("-feira", "");
}

type Erro = { mensagem: string; doServidor: boolean };

export function ResumoDia({ diaInicial, buscar = buscarResumo, aoMudarDia }: Props) {
  const router = useRouter();
  const [hoje, setHoje] = useState(() => diaDeServico(new Date()));
  const [dia, setDia] = useState(() => {
    const h = diaDeServico(new Date());
    return diaInicial && diaValido(diaInicial) && diaInicial <= h ? diaInicial : h;
  });
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<Erro | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const ultimaBusca = useRef(0);

  useEffect(() => {
    const numero = ++ultimaBusca.current;
    const atual = () => numero === ultimaBusca.current;
    buscar(dia)
      .then((resumo) => {
        if (!atual()) return;
        setDados(resumo);
        setHoje(resumo.hoje);
      })
      .catch((e: unknown) => {
        if (!atual()) return;
        if (e instanceof SessaoExpirada) {
          router.replace("/entrar");
          return;
        }
        setErro(
          e instanceof ErroApi && e.status < 500
            ? { mensagem: e.message, doServidor: true }
            : { mensagem: MSG_REDE, doServidor: false },
        );
      });
  }, [dia, tentativa, buscar, router]);

  function irPara(novo: string) {
    if (novo === dia) {
      recarregar();
      return;
    }
    setDados(null);
    setErro(null);
    setDia(novo);
    aoMudarDia?.(novo);
  }

  function recarregar() {
    setDados(null);
    setErro(null);
    setTentativa((n) => n + 1);
  }

  const noFuturo = dia >= hoje;
  const vazio = dados !== null && dados.anotados === 0;

  return (
    <section className={styles.resumo} aria-labelledby="titulo-resumo">
      <h1 id="titulo-resumo" className={styles.titulo}>
        RESUMO DO DIA
      </h1>
      <p className={styles.data} aria-live="polite">
        {dataPorExtenso(dia)}
      </p>
      <p className={styles.regra}>
        Conta os pedidos anotados entre 05:00 deste dia e 05:00 do dia seguinte.
      </p>

      <div className={styles.navegacao}>
        <button
          type="button"
          className={styles.seta}
          aria-label="Dia anterior"
          onClick={() => irPara(somarDias(dia, -1))}
        >
          <ChevronLeft aria-hidden="true" size={22} />
        </button>
        <button
          type="button"
          className={styles.seta}
          aria-label="Próximo dia"
          disabled={noFuturo}
          onClick={() => irPara(somarDias(dia, 1))}
        >
          <ChevronRight aria-hidden="true" size={22} />
        </button>
        <label className={styles.campo}>
          <span className={styles.campoRotulo}>Data</span>
          <input
            type="date"
            className={styles.entrada}
            value={dia}
            max={hoje}
            onChange={(e) => {
              const v = e.target.value;
              if (diaValido(v) && v <= hoje) irPara(v);
            }}
          />
        </label>
        <button type="button" className={styles.botao} onClick={() => irPara(hoje)}>
          Hoje
        </button>
        <button type="button" className={styles.botao} onClick={recarregar}>
          <RefreshCw aria-hidden="true" size={18} />
          Atualizar
        </button>
      </div>

      {erro && (
        <div className={styles.erro} role="alert">
          <p>{erro.mensagem}</p>
          {!erro.doServidor && (
            <button type="button" className={styles.botao} onClick={recarregar}>
              Tentar de novo
            </button>
          )}
        </div>
      )}
      {!erro && dados === null && <p className={styles.carregando}>Carregando</p>}

      {vazio && <p className={styles.vazio}>Nenhum pedido neste dia</p>}

      {dados && !vazio && (
        <>
          <ul className={styles.cartoes} aria-label="Números do dia">
            <Cartao rotulo="Pedidos anotados" valor={dados.anotados} />
            <Cartao rotulo="Entregues" valor={dados.entregues} />
            <Cartao rotulo="Cancelados" valor={dados.cancelados} />
            <Cartao rotulo="Em andamento" valor={dados.emAndamento} />
            <Cartao rotulo="Espetinhos vendidos" valor={dados.espetinhosVendidos} />
            <Cartao
              rotulo="Tempo médio de espera"
              valor={
                dados.tempoMedioEsperaMs === null
                  ? "Sem entregas"
                  : formatarCronometro(dados.tempoMedioEsperaMs)
              }
              texto={dados.tempoMedioEsperaMs === null}
            />
          </ul>

          <h2 className={styles.subtitulo}>Vendidos por sabor</h2>
          {dados.porSabor.length === 0 ? (
            <p className={styles.vazioSabor}>Nenhum espetinho entregue neste dia</p>
          ) : (
            <ul className={styles.sabores} aria-label="Vendidos por sabor">
              {dados.porSabor.map((s) => (
                <li key={s.nome} className={styles.sabor}>
                  <span>{s.nome}</span>
                  <span className={styles.quantidade}>{s.quantidade}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Cartao({ rotulo, valor, texto }: { rotulo: string; valor: number | string; texto?: boolean }) {
  return (
    <li className={styles.cartao}>
      <span className={styles.rotulo}>{rotulo}</span>
      <span className={texto ? `${styles.numero} ${styles.numeroTexto}` : styles.numero}>{valor}</span>
    </li>
  );
}
