"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { categorie, euros, nombre, NOM_SOURCE, SOURCES } from "@/lib/format";
import type { PageEps } from "@/lib/types";
import { CelluleSource } from "./CelluleSource";
import { Erreur, Vide } from "./Etat";

const PAGE = 100;
const HAUTEUR = 48;
export type FiltreEps = Partial<Record<"q" | "type" | "periode" | "categorie" | "source" | "avecMontant" | "montantMin" | "tri", string>>;

export function TableEps({ filtre, ouvert, ouvrir }: { filtre: FiltreEps; ouvert: string | null; ouvrir: (eps: string) => void }) {
  const cadre = useRef<HTMLDivElement>(null);
  const r = useInfiniteQuery({
    queryKey: ["eps", filtre],
    queryFn: ({ pageParam }) => api<PageEps>("POST", `/api/eps?page=${pageParam}`, filtre),
    initialPageParam: 0,
    getNextPageParam: (derniere, pages) => (derniere.lignes.length === PAGE ? pages.length : undefined),
  });
  const lignes = r.data?.pages.flatMap((p) => p.lignes) ?? [];
  const total = r.data?.pages[0].total ?? 0;

  const v = useVirtualizer({ count: lignes.length, getScrollElement: () => cadre.current, estimateSize: () => HAUTEUR, overscan: 12 });
  const visibles = v.getVirtualItems();
  const fin = visibles.at(-1)?.index ?? 0;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = r;
  useEffect(() => {
    if (fin > lignes.length - 40 && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [fin, lignes.length, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const cle = JSON.stringify(filtre);
  useEffect(() => { cadre.current?.scrollTo({ top: 0 }); }, [cle]);

  if (r.error) return <Erreur erreur={r.error} refaire={() => r.refetch()} />;
  if (r.isPending) return <div className="attente" role="status">Chargement des EPS…</div>;
  if (!total) return <Vide titre="Aucun EPS avec ces filtres">Enlève un filtre, ou vérifie le numéro cherché.</Vide>;

  return (
    <>
      <p className="compte" role="status">
        <b>{nombre(r.data.pages[0].nbEps)}</b> EPS{r.data.pages[0].montant ? <>, {euros(r.data.pages[0].montant)} concernés</> : null}
      </p>
      <div className="grille" ref={cadre} role="table" aria-rowcount={total + 1} tabIndex={0} aria-label="EPS">
        <div role="row" className="rang tete">
          <div role="columnheader">EPS</div>
          <div role="columnheader">Type</div>
          {SOURCES.map((s) => <div role="columnheader" key={s} className={`source-${s}`}>{NOM_SOURCE[s]}</div>)}
          <div role="columnheader">Anomalies</div>
          <div role="columnheader" className="n">Montant concerné</div>
        </div>
        <div role="rowgroup" style={{ height: v.getTotalSize(), position: "relative" }}>
          {visibles.map((i) => {
            const e = lignes[i.index];
            return (
              <div key={e.eps + e.type} role="row" aria-rowindex={i.index + 2} className={`rang ${ouvert === e.eps ? "ouvert" : ""}`}
                style={{ position: "absolute", top: 0, left: 0, right: 0, height: i.size, transform: `translateY(${i.start}px)` }}
                onClick={() => ouvrir(e.eps)}>
                <div role="cell"><button type="button" className="eps">{e.eps}</button></div>
                <div role="cell">{e.type}</div>
                {SOURCES.map((s) => <CelluleSource key={s} e={e} source={s} />)}
                <div role="cell" className="etiquettes" title={e.detail ?? undefined}>
                  {e.anomalies.map((a) => <span key={a} className={`etiquette ton-${categorie(a).ton}`}>{categorie(a).court}</span>)}
                </div>
                <div role="cell" className="n">{euros(e.valeur)}</div>
              </div>
            );
          })}
        </div>
        {isFetchingNextPage && <div className="suite" role="status">Suite…</div>}
      </div>
    </>
  );
}
