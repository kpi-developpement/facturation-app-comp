"use client";
import { api } from "@/lib/api";
import { euros, pluriel } from "@/lib/format";
import type { Intervention, PageInterventions } from "@/lib/types";
import { ListeVirtuelle } from "./ListeVirtuelle";

export type FiltreInterventions = Partial<Record<"q" | "type" | "statut" | "periode" | "gringotts" | "montant" | "tri", string>>;

const periodes = (p: string[]) => (p.length > 2 ? `${p[0]} et ${p.length - 1} autres` : p.join(", "));

export function TableInterventions({ filtre, titre, ouvert, ouvrir }: {
  filtre: FiltreInterventions; titre: string; ouvert: string | null; ouvrir: (eps: string) => void;
}) {
  return (
    <ListeVirtuelle<Intervention, PageInterventions>
      nom={titre}
      classe="grille-interventions"
      filtre={filtre}
      charger={(page) => api("POST", `/api/interventions?page=${page}`, filtre)}
      cle={(i) => i.eps}
      ouverte={(i) => i.eps === ouvert}
      ouvrir={(i) => ouvrir(i.eps)}
      resume={(p) => <><b>{titre}</b> : {pluriel(p.total, "intervention")}{p.montant ? `, ${euros(p.montant)}` : ""}</>}
      entetes={
        <>
          <div role="columnheader">EPS</div>
          <div role="columnheader">Type</div>
          <div role="columnheader">Période</div>
          <div role="columnheader" className="source-GRINGOTTS">Gringotts</div>
          <div role="columnheader" className="source-KYNTUS">Technow</div>
        </>
      }
      cellules={(i) => (
        <>
          <div role="cell"><button type="button" className="eps">{i.eps}</button></div>
          <div role="cell">{i.types.join(", ")}</div>
          <div role="cell" className="retenue"><b>{i.periode}</b><span className={i.origine === "TECHNOW" ? "source-KYNTUS" : "source-GRINGOTTS"}>selon {i.origine === "TECHNOW" ? "Technow" : "Gringotts"}</span></div>
          <div role="cell" className={`cellule source-GRINGOTTS ${{ TROUVE: i.gPeriodes.length > 1 ? "double" : "", ABSENT: "coupe", SANS_FICHIER: "sans" }[i.gringotts]}`}>
            <i className="brin" aria-hidden="true" />
            {i.gringotts === "TROUVE"
              ? <><span className="montant">{i.gTotal == null ? "sans montant" : euros(i.gTotal)}</span><span className="periode">{periodes(i.gPeriodes)}</span></>
              : <span className="mot">{i.gringotts === "ABSENT" ? "Absent de Gringotts" : "Pas de fichier"}</span>}
          </div>
          <div role="cell" className={`cellule source-KYNTUS ${i.kNb > 1 ? "double" : ""}`}>
            <i className="brin" aria-hidden="true" />
            <span className="montant">{i.kTotal == null ? "sans montant" : euros(i.kTotal)}</span>
            <span className="periode">{periodes(i.kPeriodes)}{i.kNb > 1 && <b> ×{i.kNb}</b>}</span>
          </div>
        </>
      )}
    />
  );
}
