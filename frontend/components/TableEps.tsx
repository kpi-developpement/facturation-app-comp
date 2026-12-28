"use client";
import { api } from "@/lib/api";
import { categorie, euros, nombre, NOM_SOURCE, SOURCES } from "@/lib/format";
import type { Eps, PageEps } from "@/lib/types";
import { CelluleSource } from "./CelluleSource";
import { ListeVirtuelle } from "./ListeVirtuelle";

export type FiltreEps = Partial<Record<"q" | "type" | "periode" | "categorie" | "source" | "avecMontant" | "montantMin" | "tri", string>>;

export function TableEps({ filtre, ouvert, ouvrir }: { filtre: FiltreEps; ouvert: string | null; ouvrir: (eps: string) => void }) {
  return (
    <ListeVirtuelle<Eps, PageEps>
      nom="EPS"
      filtre={filtre}
      charger={(page) => api("POST", `/api/eps?page=${page}`, filtre)}
      cle={(e) => e.eps + e.type}
      ouverte={(e) => e.eps === ouvert}
      ouvrir={(e) => ouvrir(e.eps)}
      resume={(p) => <><b>{nombre(p.nbEps)}</b> EPS{p.montant ? <>, {euros(p.montant)} concernés</> : null}</>}
      entetes={
        <>
          <div role="columnheader">EPS</div>
          <div role="columnheader">Type</div>
          {SOURCES.map((s) => <div role="columnheader" key={s} className={`source-${s}`}>{NOM_SOURCE[s]}</div>)}
          <div role="columnheader">Anomalies</div>
          <div role="columnheader" className="n">Montant concerné</div>
        </>
      }
      cellules={(e) => (
        <>
          <div role="cell"><button type="button" className="eps">{e.eps}</button></div>
          <div role="cell">{e.type}</div>
          {SOURCES.map((s) => <CelluleSource key={s} e={e} source={s} />)}
          <div role="cell" className="etiquettes" title={e.detail ?? undefined}>
            {e.anomalies.map((a) => <span key={a} className={`etiquette ton-${categorie(a).ton}`}>{categorie(a).court}</span>)}
          </div>
          <div role="cell" className="n">{euros(e.valeur)}</div>
        </>
      )}
    />
  );
}
