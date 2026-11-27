"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Rodape } from "@/components/Rodape";
import { ResumoDia } from "@/components/ResumoDia";
import styles from "../configuracoes/configuracoes.module.css";

function Conteudo() {
  const router = useRouter();
  const dia = useSearchParams().get("dia") ?? undefined;
  return (
    <ResumoDia
      diaInicial={dia}
      aoMudarDia={(novo) => router.replace(`/resumo?dia=${novo}`)}
    />
  );
}

export default function PaginaResumo() {
  return (
    <div className={styles.pagina}>
      <main className={styles.principal}>
        <Link href="/" className={styles.voltar}>
          <ArrowLeft aria-hidden="true" size={20} />
          Voltar ao painel
        </Link>
        <Suspense fallback={<p>Carregando</p>}>
          <Conteudo />
        </Suspense>
      </main>
      <Rodape />
    </div>
  );
}
